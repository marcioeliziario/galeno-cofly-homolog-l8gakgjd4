// Galeno IA — hook das FERRAMENTAS AUTORIZADAS (v0.0.169; fix json v0.0.209).
//
// v0.0.209 — correção da prova 3 real (HTTP 400 "Proposta sem local
// definido"): dados_json/conflito agora são gravados como STRING JSON
// explícita (JSON.stringify). Na JSVM, gravar objeto JS cru em campo json
// serializa como "[object Object]" (goja); o JSON.parse do leitor em
// galeno_ia_confirmar.js falhava → dados={} → local_id vazio → 400 na
// etapa 5. Padrão já usado pelos demais hooks (admin_painel_convites,
// galeno_whatsapp). Nenhuma validação da confirmação foi alterada.
//
// O agente nativo "galeno-ia" (migração 9008) decide QUANDO consultar; estas
// rotas são os caminhos AUTORIZADOS de consulta/escrita-pendente, com a
// identidade SEMPRE resolvida da sessão autenticada (e.auth.id) — nunca do
// corpo da mensagem. Nenhuma rota aceita user_id/owner do modelo.
//
// Rotas (todas $apis.requireAuth()):
//   GET  /backend/v1/galeno-ia/locais?q=        → locais do usuário (places)
//   GET  /backend/v1/galeno-ia/plantoes?de=&ate=&status= → plantões (shifts)
//   POST /backend/v1/galeno-ia/preparar-proposta → prévia + checagem de
//        duplicidade (mesmo filtro do shift_antidup) + proposta persistida
//        (coleção galeno_propostas, migração 9009) — NÃO grava em shifts.
//
// IMPORTANTE (JSVM): callbacks rodam em pool separado — TODA a lógica vai
// INLINE dentro de cada callback (sem funções auxiliares top-level).
// Sem require()/globalThis entre hooks, sem crypto.subtle/Intl;
// $security.randomString não existe (gerador inline dentro do callback).
//
// Contrato de confirmação (docs/PLANO-GALENO-IA.md §8): a proposta tem id
// único, owner obrigatório (= auth.id), validade, dedup por chave única e
// auditoria; a EXECUÇÃO (gravação em shifts) fica para a rodada do par
// previsao_*/confirmar_* — o botão no app nasce desabilitado.

/// <reference path="../pb_data/types.d.ts" />

// ---------- locais do usuário ----------
routerAdd(
  'GET',
  '/backend/v1/galeno-ia/locais',
  (e) => {
    if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
    const info = e.requestInfo()
    const q = ((info.query && info.query.q) || '').toString().trim().toLowerCase()

    // Lista COMPLETA (correção Fase A Etapa 1): pagina em lotes de 500 — a
    // JSVM não expõe totalCount confiável (limit=1), então a parada é
    // lote.length < TAM. Antes o limite 100 escondia locais do usuário a
    // partir do 101º (bug relatado na homologação).
    //
    // NOTA JSVM (fix homologação 21/11): lower()/upper() NÃO existem em
    // expressões de filtro (invalid filter expression: unknown function
    // "lower"). O filtro `q` case-insensitive é aplicado em JS, comparando
    // nome.toLowerCase() com q (que já está em minúsculas aqui).
    const filtro = 'owner = {:owner}'
    const TAM = 500
    const lista = []
    for (let off = 0; ; off += TAM) {
      const lote = $app.findRecordsByFilter('places', filtro, 'nome', TAM, off, {
        owner: e.auth.id,
      })
      for (let j = 0; j < lote.length; j++) lista.push(lote[j])
      if (lote.length < TAM) break
    }

    const casados = []
    for (let k = 0; k < lista.length; k++) {
      if (!q || lista[k].getString('nome').toLowerCase().indexOf(q) >= 0) {
        casados.push(lista[k])
      }
    }

    const out = []
    for (let i = 0; i < casados.length; i++) {
      out.push({
        id: casados[i].id,
        nome: casados[i].getString('nome'),
        cor: casados[i].getString('cor') || '',
      })
    }
    return e.json(200, { locais: out })
  },
  $apis.requireAuth(),
)

// ---------- plantões do usuário (contrato compatível + metadados de completude) ----------
// Mantém {plantoes:[...]} para clientes existentes. Não interpreta erro de consulta
// como conjunto vazio. Consultas completas limitadas a 5000 registros; até 200
// detalhes por resposta, sem fingir que o restante não existe.
// O agente não determina owner, que vem exclusivamente de e.auth.id.
routerAdd(
  'GET',
  '/backend/v1/galeno-ia/plantoes',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuário não autenticado')
    const query = e.requestInfo().query || {}
    const de = (query.de || '').toString().trim()
    const ate = (query.ate || '').toString().trim()
    const status = (query.status || '').toString().trim()
    const isDia = (s) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
      const d = new Date(s + 'T00:00:00.000Z')
      return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
    }
    if ((de && !isDia(de)) || (ate && !isDia(ate)))
      throw new BadRequestError('Datas inválidas: informe AAAA-MM-DD')
    if (de && ate && de > ate) throw new BadRequestError('Data inicial posterior à final')
    if (status && !['agendado', 'realizado', 'pago', 'cedido'].includes(status))
      throw new BadRequestError('Status de plantão inválido')

    let filtro = 'owner = {:owner}'
    const params = { owner: e.auth.id }
    if (de) {
      filtro += ' && data >= {:inicio}'
      params.inicio = de + ' 00:00:00.000Z'
    }
    if (ate) {
      const diaSeguinte = new Date(ate + 'T00:00:00.000Z')
      diaSeguinte.setUTCDate(diaSeguinte.getUTCDate() + 1)
      filtro += ' && data < {:fim}'
      params.fim = diaSeguinte.toISOString().slice(0, 10) + ' 00:00:00.000Z'
    }
    if (status) {
      filtro += ' && status = {:status}'
      params.status = status
    }

    const TAM = 200
    const MAX_LOTES = 25
    const plantoes = []
    const porStatus = { agendado: 0, realizado: 0, pago: 0, cedido: 0 }
    let total = 0
    let valorTotal = 0
    let completo = false
    try {
      for (let offset = 0; offset < TAM * MAX_LOTES; offset += TAM) {
        const lote = $app.findRecordsByFilter('shifts', filtro, '-data', TAM, offset, params)
        for (let i = 0; i < lote.length; i++) {
          const s = lote[i]
          total++
          const valor = s.getFloat('valor')
          valorTotal += valor
          const st = s.getString('status')
          if (Object.prototype.hasOwnProperty.call(porStatus, st)) porStatus[st]++
          if (plantoes.length < TAM) {
            let local = ''
            try {
              const p = $app.findRecordById('places', s.getString('place_id'))
              // Proteção adicional para nomes de unidades pertencentes a outro dono.
              if (p.getString('owner') === e.auth.id) local = p.getString('nome')
            } catch (_) {}
            plantoes.push({
              id: s.id,
              data: (s.getString('data') || '').slice(0, 10),
              hora_inicio: (s.getString('hora_inicio') || '').slice(0, 5),
              hora_fim: (s.getString('hora_fim') || '').slice(0, 5),
              valor: valor,
              status: st,
              local: local,
            })
          }
        }
        if (lote.length < TAM) {
          completo = true
          break
        }
      }
    } catch (err) {
      console.error('galeno-ia falha consulta plantoes:', String(err))
      throw new ApiError(503, 'Não foi possível consultar seus plantões. Tente novamente.')
    }
    return e.json(200, {
      plantoes: plantoes,
      consulta: {
        estado: completo ? (total === 0 ? 'vazia' : 'completa') : 'parcial',
        completa: completo,
        total_registros_lidos: total,
        detalhes_retornados: plantoes.length,
        detalhes_completos: completo && total <= plantoes.length,
        valor_total_lido: Math.round(valorTotal * 100) / 100,
        por_status: porStatus,
        filtros: { de: de || null, ate: ate || null, status: status || null },
      },
    })
  },
  $apis.requireAuth(),
)

// ---------- prévia + proposta (SEM gravação em shifts) ----------
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/preparar-proposta',
  (e) => {
    if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
    const body = e.requestInfo().body || {}

    const localNome = (body.local || '').toString().trim()
    const data = (body.data || '').toString().trim()
    const horaInicio = (body.hora_inicio || '').toString().trim()
    const horaFim = (body.hora_fim || '').toString().trim()
    const valor = parseFloat(body.valor)

    // ---- validação dura (a IA não valida; o backend valida) — inline ----
    const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '')
    const horaOk = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '')
    const horaParaMin = (s) => {
      const p = (s || '').split(':')
      return parseInt(p[0], 10) * 60 + parseInt(p[1], 10)
    }

    if (!localNome) throw new BadRequestError('Local é obrigatório')
    if (!isoOk(data)) throw new BadRequestError('Data inválida (esperado AAAA-MM-DD)')
    if (!horaOk(horaInicio) || !horaOk(horaFim))
      throw new BadRequestError('Horários inválidos (esperado HH:MM)')
    if (!(valor > 0)) throw new BadRequestError('Valor inválido')

    // local DEVE existir e pertencer ao usuário (nada de local inventado)
    // NOTA JSVM (fix homologação 21/11): lower()/upper() NÃO existem em
    // expressões de filtro (invalid filter expression: unknown function
    // "lower"). A busca case-insensitive é feita em JS: paginamos os places
    // do owner (lotes de 500, parada em lote.length < TAM pois totalCount
    // não é confiável na JSVM) e comparamos nome.toLowerCase().
    const alvoNome = localNome.toLowerCase()
    const TAM_P = 500
    const lugares = []
    for (let off = 0; lugares.length < 2; off += TAM_P) {
      const lote = $app.findRecordsByFilter('places', 'owner = {:owner}', '', TAM_P, off, {
        owner: e.auth.id,
      })
      for (let j = 0; j < lote.length; j++) {
        if (lote[j].getString('nome').toLowerCase() === alvoNome) lugares.push(lote[j])
      }
      if (lote.length < TAM_P) break
    }
    if (lugares.length === 0) {
      throw new NotFoundError('Local "' + localNome + '" não encontrado nos seus locais')
    }
    if (lugares.length > 1) {
      throw new BadRequestError('Mais de um local com este nome — especifique qual')
    }
    const place = lugares[0]

    // duração atravessando a meia-noite (dia de referência = o da ENTRADA)
    let minDur = horaParaMin(horaFim) - horaParaMin(horaInicio)
    if (minDur <= 0) minDur += 24 * 60
    const horas = Math.round((minDur / 60) * 100) / 100
    const noturno = minDur > 12 * 60 // >12h só acontece atravessando a meia-noite

    // ---- duplicidade: MESMA regra do shift_antidup ----
    // owner + place_id + data + hora_inicio (data ~ 'AAAA-MM-DD' como o hook)
    const conflitos = $app.findRecordsByFilter(
      'shifts',
      "owner = '" +
        e.auth.id +
        "' && data ~ '" +
        data +
        "' && hora_inicio = '" +
        horaInicio +
        "' && place_id = '" +
        place.id +
        "'",
      '-created',
      20,
      0,
    )
    let conflito = null
    if (conflitos.length > 0) {
      const c = conflitos[0]
      conflito = {
        shift_id: c.id,
        data: (c.getString('data') || '').split(' ')[0].split('T')[0],
        hora_inicio: (c.getString('hora_inicio') || '').slice(0, 5),
        hora_fim: (c.getString('hora_fim') || '').slice(0, 5),
        status: c.getString('status'),
        valor: c.getFloat('valor'),
      }
    }

    // ---- prévia estruturada ----
    const previa = {
      tipo: 'plantao_avulso',
      local: place.getString('nome'),
      local_id: place.id,
      data: data,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      horas: horas,
      noturno: noturno,
      valor: valor,
      status_previsto: 'agendado',
    }

    // ---- proposta persistida (contrato §8) — nada gravado em shifts ----
    // gerador de token inline ($security.randomString não existe na JSVM)
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
    let suf = ''
    for (let i = 0; i < 12; i++) suf += abc.charAt(Math.floor(Math.random() * abc.length))
    const codigo = 'gp_' + suf
    const chave = [place.id, data, horaInicio, valor.toFixed(2)].join('|')
    const agoraIso = new Date().toISOString()
    const validaIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

    // proteção contra repetição: devolve a proposta ATIVA vigente, se houver
    const existentes = $app.findRecordsByFilter(
      'galeno_propostas',
      "owner = '" + e.auth.id + "' && chave_dedup = '" + chave + "' && estado = 'ativa'",
      '-created',
      5,
      0,
    )
    if (existentes.length > 0) {
      const p = existentes[0]
      const validaAte = (p.getString('valida_ate') || '').slice(0, 16)
      if (validaAte > agoraIso.slice(0, 16)) {
        // v0.0.209 — dados_json/conflito são gravados como STRING JSON (ver
        // nota na gravação abaixo): ler com JSON.parse defensivo, caindo para
        // a prévia recém-montada se o registro antigo estiver ilegível.
        let previaRep = previa
        try {
          const brutoRep = p.get('dados_json')
          previaRep = typeof brutoRep === 'string' ? JSON.parse(brutoRep) : brutoRep || previa
        } catch (_) {
          previaRep = previa
        }
        let conflitoRep = null
        try {
          const brutoCf = p.get('conflito')
          conflitoRep = typeof brutoCf === 'string' ? JSON.parse(brutoCf) : brutoCf || null
        } catch (_) {
          conflitoRep = null
        }
        return e.json(200, {
          previa: previaRep,
          conflito: conflitoRep,
          proposta: {
            id: p.id,
            codigo: p.getString('codigo'),
            valida_ate: validaAte,
            repetida: true,
            estado: p.getString('estado'),
          },
          executado: false,
        })
      }
      // proposta vencida: marca expirada para abrir espaço à nova
      p.set('estado', 'expirada')
      $app.save(p)
    }

    const proposta = new Record($app.findCollectionByNameOrId('galeno_propostas'))
    proposta.set('owner', e.auth.id)
    proposta.set('codigo', codigo)
    proposta.set('tipo', 'plantao_avulso')
    proposta.set('estado', 'ativa')
    // v0.0.209 — correção da prova 3 real (HTTP 400 "Proposta sem local
    // definido"): gravar OBJETO JS em campo json na JSVM serializa como
    // "[object Object]" (goja); o JSON.parse do leitor em
    // galeno_ia_confirmar.js falhava → dados = {} → local_id vazio. Padrão
    // dos demais hooks do projeto (admin_painel_convites, galeno_whatsapp):
    // SEMPRE JSON.stringify explícito na escrita de campo json.
    proposta.set('dados_json', JSON.stringify(previa))
    proposta.set('chave_dedup', chave)
    proposta.set('valida_ate', validaIso)
    proposta.set('conflito', conflito ? JSON.stringify(conflito) : '')
    proposta.set('executada', false)
    proposta.set('criado_via', 'chat')
    $app.save(proposta)

    return e.json(200, {
      previa: previa,
      conflito: conflito,
      proposta: {
        id: proposta.id,
        codigo: codigo,
        valida_ate: validaIso.slice(0, 16),
        repetida: false,
        estado: 'ativa',
      },
      executado: false,
    })
  },
  $apis.requireAuth(),
)
