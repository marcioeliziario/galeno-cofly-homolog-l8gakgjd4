/// <reference path="../pb_data/types.d.ts" />
// Galeno IA — CANAL B WhatsApp (Central MJ Digital) — rota serviço-a-serviço.
//
// POST /backend/v1/galeno-ia/whatsapp
//
// Recebe mensagens encaminhadas pela Central MJ Digital e valida o vínculo
// número→conta. A resposta por IA neste canal está indisponível.
// A rota mantém a auditoria, a idempotência e o controle de frequência.
//
// Autenticação serviço-a-serviço (contrato §2 do plano):
//   - HMAC-SHA256 do corpo (JSON canonizado de forma DETERMINÍSTICA —
//     chaves ordenadas recursivamente, sem espaços; ambos os lados assinam
//     e enviam EXATAMENTE essa string), headers:
//       X-Galeno-Signature    hex minúsculo de 64 posições;
//       X-Galeno-Timestamp    segundos desde epoch;
//       X-Galeno-Nonce        string aleatória (≥ 8 chars);
//       X-Galeno-Prova-Token  OPCIONAL — token de homologação semeado em
//         app_config (migração 9017); NÃO autentica nada: só carimba
//         prova=true na auditoria (passo 7 abaixo).
//     string assinada = timestamp + '.' + nonce + '.' + corpo.
//     Segredo compartilhado NUNCA exposto (app_config server-side; quando
//     $secrets.get voltar a injetar env nova, GALENO_WA_HMAC_KEY prevalece).
//   - validade temporal: |agora - timestamp| <= 300 s.
//   - replay: (timestamp, nonce) já visto é recusado (INSERT com
//     message_id sintético "nonce:<ts>:<nonce>"; a UNIQUE recusa o 2º).
//   - idempotência de MENSAGEM por message_id (UNIQUE idx_galeno_wa_msgid):
//     repetida devolve o estado registrado, sem retransmitir respostas antigas.
//   - rate-limit por número (app_config galeno_wa_rl_<digits>, janela 60 s,
//     máx 6 msgs — §2.6 do plano; chaves próprias, sem colidir com 'cad:*').
//   - fail-closed em TUDO: segredo ausente, canal desativado, corpo inválido,
//     vínculo ausente/revogado/conta suspensa → erro genérico, sem dados.
//
// Identidade: NUNCA vem do corpo/modelo/cliente. O corpo traz
// whatsapp_numero (E.164) e message_id; a rota resolve o user_id REAL no
// vínculo ativo (galeno_whatsapp_vinculos). Sem vínculo → 403 genérico.
//
// Restrições JSVM respeitadas (memória do projeto): TODA a lógica vive
// DENTRO do callback (declarações de nível de topo não são visíveis nos
// callbacks — hook scoping); funções puras INLINE (sem require entre hooks);
// e.request.url é propriedade; sem $security.randomString;
// $security.hs256 disponível; sem crypto.subtle; Record.set de string em
// UPDATE pode falhar silenciosamente — escritas críticas via SQL bruto +
// releitura de confirmação; findRecordsByFilter sem totalCount confiável.
//
// NÃO modifica: galeno_ia.js, galeno_ia_tools.js, galeno_ia_confirmar.js,
// galeno_ia_cofly.js, webhook do Nosso Combinado, Cofly.

routerAdd('POST', '/backend/v1/galeno-ia/whatsapp', (e) => {
  const t0 = new Date().getTime()

  // ---------- helpers (dentro do callback — scoping da JSVM) ----------
  const leConfig = (chave) => {
    try {
      const cfg = $app.findFirstRecordByFilter('app_config', 'chave = {:c}', { c: chave })
      if (cfg) return cfg.getString('valor')
    } catch (_) {}
    return ''
  }

  // Escrita SQL bruta + confirmação de releitura (defeito Record.set em UPDATE).
  const gravaConfig = (chave, valor) => {
    let ok = false
    let tent = 0
    while (!ok && tent < 2) {
      tent += 1
      try {
        // UPDATE é caminho rápido; chaves novas são criadas por INSERT
        // (v0.0.183: o UPDATE-only deixava galeno_wa_rl_* e
        // galeno_wa_prova_ate sem existir — rate-limit e janela de
        // homologação nunca aplicavam).
        $app
          .db()
          .newQuery('UPDATE app_config SET valor = {:v}, updated = {:u} WHERE chave = {:c}')
          .bind({ v: valor, u: new Date().toISOString().replace('T', ' ').slice(0, 19) + '.000Z' })
          .bind({ c: chave })
          .execute()
        ok = leConfig(chave) === valor
        if (!ok) {
          // chave não existe (ou UPDATE falhou): INSERT com id sintético
          let novo = null
          try {
            novo = new Record($app.findCollectionByNameOrId('app_config'))
            novo.set('chave', chave)
            novo.set('valor', valor)
            $app.save(novo)
            ok = leConfig(chave) === valor
          } catch (err2) {
            console.error('galeno-wa gravaConfig insert falhou p/ ' + chave + ':', err2)
            ok = false
          }
        }
      } catch (_) {
        ok = false
      }
    }
    return ok
  }

  // INSERT da linha de auditoria (Record em CREATE não sofre do defeito de
  // UPDATE; a UNIQUE idx_galeno_wa_msgid é a trava real de idempotência).
  const criaMensagem = (messageId, numero, origemApp, estado, userId, detalhe) => {
    try {
      const col = $app.findCollectionByNameOrId('galeno_whatsapp_recebidas')
      const r = new Record(col)
      // id NÃO é definido: o PocketBase gera no save() ($security.randomString
      // não existe nesta JSVM — memória v0.0.133)
      r.set('message_id', messageId)
      r.set('numero', numero || '')
      r.set('user_id', userId || '')
      r.set('origem_app', origemApp || '')
      r.set('modo', 'consulta')
      r.set('estado', estado)
      r.set('resposta', '')
      try {
        r.set('prova', !!(detalhe && detalhe.prova))
      } catch (_) {
        r.set('prova', false)
      }
      r.set('detalhe', JSON.stringify(detalhe || {}))
      $app.save(r)
      return r.id
    } catch (err) {
      console.error('galeno-wa criaMensagem falhou:', err)
      return ''
    }
  }

  // Busca por message_id SEM `sort` — a coleção galeno_whatsapp_recebidas não
  // tem as colunas autodate `created`/`updated` (o esquema real é o da
  // migração 9016, e a 9024 que as adicionaria NÃO é aplicada). Qualquer
  // `sort` por `-created` lança "no such column: created" e, dentro do
  // try/catch, o erro virava lista vazia — a idempotência ficava CEGA e o
  // processamento era repetido para a mesma mensagem. Como message_id é UNIQUE,
  // há no máximo uma linha: ordenar é desnecessário.
  const buscaPorMessageId = (messageId) => {
    try {
      return $app.findRecordsByFilter(
        'galeno_whatsapp_recebidas',
        "message_id = '" + messageId.replace(/'/g, "''") + "'",
        '',
        5,
        0,
      )
    } catch (err) {
      console.error('galeno-wa buscaPorMessageId falhou:', err)
      return []
    }
  }

  // UPDATE da linha da mensagem (INSERT já feito em criaMensagem). O 5º
  // parâmetro (userId) grava o uid REAL na coluna user_id quando informado —
  // a prova 10 lê esse campo da auditoria (v0.0.183).
  // v0.0.184: o SQL NÃO escreve mais `updated` — coluna inexistente no
  // esquema real (era a causa de "no such column: updated" em todo UPDATE
  // de estado da auditoria). Não se cria coluna nova: corrige-se a referência.
  const atualizaMensagem = (messageId, estado, resposta, detalhe, userId) => {
    try {
      const uid = (userId || '').toString()
      $app
        .db()
        .newQuery(
          'UPDATE galeno_whatsapp_recebidas SET estado = {:e}, resposta = {:r}, detalhe = {:d}, user_id = {:uid} WHERE message_id = {:m}',
        )
        .bind({
          e: estado,
          r: resposta || '',
          d: JSON.stringify(detalhe || {}),
          uid: uid,
          m: messageId,
        })
        .execute()
      let conf = []
      try {
        conf = $app.findRecordsByFilter(
          'galeno_whatsapp_recebidas',
          "message_id = '" + messageId.replace(/'/g, "''") + "' && estado = '" + estado + "'",
          '',
          1,
          0,
        )
      } catch (_) {
        conf = []
      }
      if (conf.length === 0)
        console.error('galeno-wa atualizaMensagem: sem confirmação de gravação')
    } catch (err) {
      console.error('galeno-wa atualizaMensagem falhou:', err)
    }
  }

  // ---------- 0. canal ativado? (fail-closed; "false" nesta etapa) ----------
  // v0.0.185 — JANELA DE HOMOLOGAÇÃO: com galeno_wa_ativa desligado, a rota
  // só continua se existir uma JANELA TEMPORÁRIA válida em app_config
  // (galeno_wa_prova_ate, ISO UTC aberta pela fatia 'liga' do hook de prova,
  // valem no máx. 30 min). A janela NÃO pode ser ativada por mensagem
  // externa nem por parâmetro do cliente: é gravada apenas pelo hook de
  // prova (que exige o token de app_config, migração 9017) e por migração.
  // A checagem é por COMPARAÇÃO DE DATAS — a janela expira sozinha mesmo
  // se a execução do 'liga' for interrompida (não depende de cron).
  // Sem janela, janela inválida (não-ISO) ou expirada → 403, mensagem atual.
  const ativa = leConfig('galeno_wa_ativa')
  if (ativa !== 'true') {
    // janela de homologação: presente + parseável ISO + não expirada
    let dentroDaJanela = false
    try {
      const brutoJanela = leConfig('galeno_wa_prova_ate')
      if (brutoJanela) {
        const tsProva = new Date(brutoJanela).getTime()
        // ISO parseável e FUTURA (agora < prova_ate) e não além de 30 min
        // (defesa extra: uma janela gravada com horizonte maior que 30 min
        // não estende a homologação — o corte é no horizonte, não no valor)
        if (
          !isNaN(tsProva) &&
          new Date().getTime() < tsProva &&
          tsProva - new Date().getTime() <= 30 * 60 * 1000
        ) {
          dentroDaJanela = true
        }
      }
    } catch (_) {
      dentroDaJanela = false
    }
    if (!dentroDaJanela) {
      throw new ForbiddenError('Canal WhatsApp não disponível')
    }
  }
  // Em modo homologação (flag desligada + janela válida) a rota é SOMENTE
  // LEITURA: nenhum caminho abaixo grava em shifts/entries/goals — a única
  // escrita permitida é a AUDITORIA (galeno_whatsapp_recebidas) e o
  // rate-limit em app_config. Garantido no passo 9 (v0.0.185).
  const modoHomologacao = ativa !== 'true'

  // ---------- 1. segredo do HMAC (fail-closed) ----------
  let segredo = ''
  try {
    const viaSecret = $secrets.get('GALENO_WA_HMAC_KEY')
    if (viaSecret) segredo = viaSecret
  } catch (_) {}
  if (!segredo) segredo = leConfig('galeno_wa_hmac_key')
  if (!segredo) {
    throw new ForbiddenError('Canal WhatsApp não configurado')
  }
  // token OPCIONAL de homologação (app_config; migração 9017) — não
  // autentica nada, só marca a auditoria como prova (v0.0.183 corrige a
  // condição inalcançável que esperava origem_app='prova_canalb').
  let tokenProva = ''
  try {
    tokenProva = leConfig('galeno_wa_prova_token')
  } catch (_) {
    tokenProva = ''
  }

  // ---------- 2. corpo bruto e headers ----------
  const info = e.requestInfo()
  // e.requestInfo().body traz o corpo já PARSEADO (não há acesso aos bytes
  // brutos nesta plataforma). Canonizamos de forma DETERMINÍSTICA — chaves
  // ordenadas recursivamente, sem espaços — e o remetente assina a MESMA
  // canonização (§2.0 do plano, v0.0.183). O formato do payload é fixo
  // (§2.0), portanto a canonização é estável entre remetentes do contrato.
  const canonicaliza = (v) => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v)
    if (Array.isArray(v)) {
      const itens = []
      for (let i = 0; i < v.length; i += 1) itens.push(canonicaliza(v[i]))
      return '[' + itens.join(',') + ']'
    }
    const chaves = Object.keys(v).sort()
    const pares = []
    for (let i = 0; i < chaves.length; i += 1) {
      pares.push(JSON.stringify(chaves[i]) + ':' + canonicaliza(v[chaves[i]]))
    }
    return '{' + pares.join(',') + '}'
  }
  let corpoBruto = ''
  try {
    corpoBruto = canonicaliza(info.body || {})
  } catch (_) {
    corpoBruto = ''
  }
  if (!corpoBruto || corpoBruto === '{}' || corpoBruto === 'null') {
    throw new BadRequestError('Corpo obrigatório')
  }
  const cab = (nome) => {
    try {
      if (e.request && e.request.header) {
        const v = e.request.header.get(nome)
        if (v) return String(v)
      }
    } catch (_) {}
    return ''
  }
  const assinatura = cab('X-Galeno-Signature')
  const timestamp = cab('X-Galeno-Timestamp')
  const nonce = cab('X-Galeno-Nonce')

  if (!assinatura || !timestamp || !nonce) {
    throw new UnauthorizedError('Requisição sem assinatura')
  }
  if (!/^[0-9a-f]{64}$/.test(assinatura)) {
    throw new UnauthorizedError('Requisição sem assinatura')
  }
  if (!/^\d{1,13}$/.test(timestamp)) {
    throw new UnauthorizedError('Requisição sem assinatura')
  }
  if (nonce.length < 8 || nonce.length > 128 || !/^[A-Za-z0-9_-]+$/.test(nonce)) {
    throw new UnauthorizedError('Requisição sem assinatura')
  }

  // ---------- 3. validade temporal (±300 s) ----------
  const agoraS = Math.floor(new Date().getTime() / 1000)
  const tsS = parseInt(timestamp, 10)
  if (isNaN(tsS) || Math.abs(agoraS - tsS) > 300) {
    throw new UnauthorizedError('Requisição expirada')
  }

  // ---------- 4. assinatura HMAC-SHA256 (comparação exata) ----------
  const base = timestamp + '.' + nonce + '.' + corpoBruto
  let esperada = ''
  try {
    esperada = $security.hs256(base, segredo)
  } catch (err) {
    console.error('galeno-wa hs256 falhou:', err)
    throw new ForbiddenError('Requisição rejeitada')
  }
  if (esperada !== assinatura) {
    throw new UnauthorizedError('Assinatura inválida')
  }

  // ---------- 5. proteção de replay (timestamp+nonce, uma única vez) ----------
  // A idempotência de MENSAGEM é o INSERT com UNIQUE idx_galeno_wa_msgid do
  // passo 7. Aqui só o REPLAY: INSERT com message_id sintético
  // "nonce:<ts>:<nonce>" — se a UNIQUE recusar, o nonce JÁ FOI usado → replay.
  // (v0.0.184: a deduplicação do passo 7 NÃO depende mais de coluna `created`,
  // que não existe neste esquema — a leitura volta a funcionar sem sort.)
  // marca de prova DESTE request: pelo token de homologação no header —
  // nunca por campo do corpo (que clientes externos escolheriam livremente)
  let provaAqui = false
  try {
    provaAqui = tokenProva !== '' && cab('X-Galeno-Prova-Token') === tokenProva
  } catch (_) {
    provaAqui = false
  }
  const nonceId = 'nonce:' + timestamp + ':' + nonce
  // NÃO há pré-conferência por message_id aqui: a deduplicação de MENSAGEM é
  // responsabilidade do passo 7 (devolve 200 duplicado:true — contrato), e a
  // de REPLAY é o INSERT do nonce abaixo (UNIQUE recusa o 2º → 401).
  const inseriuNonce = criaMensagem(nonceId, '', '', 'nonce', '', {
    tipo: 'nonce',
    ts: timestamp,
    prova: provaAqui,
  })
  if (!inseriuNonce) {
    throw new UnauthorizedError('Requisição repetida')
  }

  // ---------- 6. campos do contrato ----------
  const body = info.body || {}
  const origemApp = (body.origem_app || '').toString().trim()
  const versaoContrato = (body.versao_contrato || '').toString().trim()
  const messageId = (body.message_id || '').toString().trim()
  const numero = (body.whatsapp_numero || '').toString().trim()
  const mensagem = (body.mensagem || body.message || '').toString()

  if (origemApp !== 'central_mj') {
    throw new BadRequestError('Origem não reconhecida')
  }
  if (versaoContrato !== '1') {
    throw new BadRequestError('Versão de contrato não suportada')
  }
  if (!messageId || messageId.length > 200 || !/^[A-Za-z0-9_:-]+$/.test(messageId)) {
    throw new BadRequestError('message_id obrigatório')
  }
  if (!/^\+\d{10,15}$/.test(numero)) {
    throw new BadRequestError('whatsapp_numero inválido')
  }
  if (!mensagem.trim()) {
    throw new BadRequestError('Mensagem vazia')
  }
  if (mensagem.length > 4000) {
    throw new BadRequestError('Mensagem muito longa (máx. 4000 caracteres)')
  }

  // ---------- 7. idempotência por message_id (UNIQUE + releitura) ----------
  // v0.0.184: sem `sort` (a coleção não tem `created`) — antes o erro era
  // engolido e a deduplicação ficava cega, então a MESMA mensagem era processada
  // duas vezes. A trava primária é a UNIQUE idx_galeno_wa_msgid.
  let existente = buscaPorMessageId(messageId)
  if (existente.length > 0) {
    const rec = existente[0]
    // devolve o estado registrado sem ler resposta histórica
    return e.json(200, {
      duplicado: true,
      message_id: messageId,
      estado: rec.getString('estado') || 'processado',
      resposta: '',
    })
  }

  // marca recebida ANTES de qualquer trabalho
  // Marca de prova = PELO TOKEN de homologação no header (v0.0.183) — a
  // condição antiga (origem_app === 'prova_canalb') era inalcançável: o
  // check de origem do passo 6 só aceita 'central_mj'.
  //
  // v0.0.184 — GARANTIA DE IDEMPOTÊNCIA SOB CORRIDA: o INSERT é a trava
  // atômica (UNIQUE idx_galeno_wa_msgid). Se ele falhar, pode ser (a) uma
  // entrega simultânea da MESMA mensagem — que já foi lida como inexistente
  // no passo 7 e agora colidiu — ou (b) erro real de gravação. Nos dois
  // casos não se repete o processamento: em (a) devolve-se o resultado idempotente,
  // em (b) falha-se fechado. Antes o retorno era ignorado e as duas entregas
  // processavam a mesma mensagem.
  const inseriuMensagem = criaMensagem(messageId, numero, origemApp, 'recebida', '', {
    inicio: new Date().toISOString(),
    prova: provaAqui,
  })
  if (!inseriuMensagem) {
    const concorrente = buscaPorMessageId(messageId)
    if (concorrente.length > 0) {
      const rec = concorrente[0]
      return e.json(200, {
        duplicado: true,
        message_id: messageId,
        estado: rec.getString('estado') || 'processado',
        resposta: '',
      })
    }
    throw new BadRequestError('Não foi possível registrar a mensagem. Tente novamente.')
  }

  // ---------- 8. rate-limit por número (janela 60 s, máx 6) ----------
  const chaveRl = 'galeno_wa_rl_' + numero.replace(/[^0-9]/g, '')
  const agoraIso = new Date().toISOString()
  let contador = 0
  let janela = agoraIso
  const brutoRl = leConfig(chaveRl)
  if (brutoRl) {
    try {
      const o = JSON.parse(brutoRl)
      if (o && typeof o === 'object') {
        contador = parseInt(o.c, 10) || 0
        janela = (o.j || '').toString() || agoraIso
      }
    } catch (_) {}
  }
  const janelaTs = new Date(janela).getTime() || 0
  if (new Date(agoraIso).getTime() - janelaTs > 60000) {
    contador = 0
    janela = agoraIso
  }
  contador += 1
  if (contador > 6) {
    gravaConfig(chaveRl, JSON.stringify({ c: contador, j: janela }))
    atualizaMensagem(messageId, 'erro', '', { motivo: 'rate_limit' })
    throw new TooManyRequestsError('Muitas mensagens em pouco tempo. Aguarde um minuto.')
  }
  gravaConfig(chaveRl, JSON.stringify({ c: contador, j: janela }))

  // ---------- 9. vínculo ativo → user_id REAL (fail-closed) ----------
  // v0.0.184: SEM `sort`. galeno_whatsapp_vinculos também não tem `created`
  // (migração 9016: só user_id/numero/ativo/origem_app/vinculado_em/prova).
  // O `-created` lançava, o catch zerava a lista e TODO número caía em 403
  // "Número não autorizado" — inclusive o vínculo válido. numero é UNIQUE.
  let vinculos = []
  try {
    vinculos = $app.findRecordsByFilter(
      'galeno_whatsapp_vinculos',
      "numero = '" + numero.replace(/'/g, "''") + "' && ativo = true",
      '',
      5,
      0,
    )
  } catch (err) {
    console.error('galeno-wa consulta de vínculo falhou:', err)
    vinculos = []
  }
  if (vinculos.length === 0) {
    atualizaMensagem(messageId, 'erro', '', { motivo: 'sem_vinculo' })
    throw new ForbiddenError('Número não autorizado. Conecte sua conta no app Galeno.')
  }
  const vinculo = vinculos[0]
  // v0.0.185 — HOMOLOGAÇÃO (galeno_wa_ativa desligado + janela válida no
  // passo 0): aqui aceita EXCLUSIVAMENTE vínculos com prova=true (conta de
  // prova whatsapp-prova@galeno.test). Vínculo de conta REAL e vínculo de
  // prova REVOGADO (ativo=false nem chega aqui — o filtro acima só pega
  // ativo=true; o revogado cai em "sem vínculo ativo" → 403). A conta real
  // que aparecesse com vínculo ativo durante a homologação é RECUSADA.
  // user_id REAL resolve-se SEMPRE do vínculo autorizado — nunca do corpo
  // (que clientes externos escolheriam livremente).
  const emProva = vinculo.getBool('prova') === true
  if (modoHomologacao && !emProva) {
    atualizaMensagem(messageId, 'erro', '', { motivo: 'homologacao_recusa_vinculo_real' })
    throw new ForbiddenError('Número não autorizado. Conecte sua conta no app Galeno.')
  }
  // Com o canal LIGADO de verdade (galeno_wa_ativa='true'): vínculo de prova
  // só é aceito se a janela de homologação estiver aberta (chave
  // galeno_wa_prova_ate, ISO UTC, agora < prova_ate, máx. 30 min) — a rota de
  // prova que a abre exige o token de app_config (migração 9017). Produção
  // não roda as fatias de prova, logo a chave não existe lá e TODO vínculo
  // prova=true é recusado (fail-closed). Nunca por campo do corpo.
  if (emProva && !modoHomologacao) {
    let dentroDaJanelaProva = false
    try {
      const brutoJanela = leConfig('galeno_wa_prova_ate')
      if (brutoJanela) {
        const tsProva = new Date(brutoJanela).getTime()
        if (
          !isNaN(tsProva) &&
          new Date().getTime() < tsProva &&
          tsProva - new Date().getTime() <= 30 * 60 * 1000
        ) {
          dentroDaJanelaProva = true
        }
      }
    } catch (_) {
      dentroDaJanelaProva = false
    }
    if (!dentroDaJanelaProva) {
      atualizaMensagem(messageId, 'erro', '', { motivo: 'vinculo_prova_fora_de_homologacao' })
      throw new ForbiddenError('Número não autorizado. Conecte sua conta no app Galeno.')
    }
  }
  const userId = vinculo.getString('user_id') || ''
  if (!userId) {
    atualizaMensagem(messageId, 'erro', '', { motivo: 'vinculo_invalido' })
    throw new ForbiddenError('Número não autorizado. Conecte sua conta no app Galeno.')
  }

  // conta existe, ativa e não suspensa
  let usuario = null
  try {
    usuario = $app.findRecordById('users', userId)
  } catch (_) {
    usuario = null
  }
  if (!usuario) {
    atualizaMensagem(messageId, 'erro', '', { motivo: 'conta_ausente' })
    throw new ForbiddenError('Número não autorizado. Conecte sua conta no app Galeno.')
  }
  // beta_suspenso é trava global em app_config (v0.0.107): se suspensa, o
  // canal para por cima (fail-closed, sem expor dados).
  if (leConfig('beta_suspenso') === 'true') {
    atualizaMensagem(messageId, 'erro', '', { motivo: 'beta_suspenso' })
    throw new ForbiddenError('Serviço temporariamente indisponível.')
  }

  atualizaMensagem(
    messageId,
    'erro',
    '',
    {
      motivo: 'ia_whatsapp_indisponivel',
      latencia_ms: Date.now() - t0,
    },
    userId,
  )
  throw new ApiError(503, 'O assistente está indisponível neste canal. Use o chat no app Galeno.')
})
