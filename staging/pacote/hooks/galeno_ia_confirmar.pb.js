// Galeno IA — hook da CONFIRMAÇÃO (etapa 2): gravação REAL de plantões.
//
// v0.0.211 — INSTRUMENTAÇÃO DE CARGA + correção de leitura de dados_json:
//   (a) marcador de versão no top-level do arquivo, logado NA CARGA do hook
//       ("[galeno-ia-confirmar] versao v0.0.211 carregada"), para provar nos
//       logs de hooks qual build está em execução após cada deploy (a prova 3
//       real de 00:01 obteve o erro ANTIGO "Proposta sem local definido." —
//       com ponto final — de uma versão anterior ao leitor JSON.parse);
//   (b) leitura de dados_json trocada de proposta.get('dados_json') para
//       getString('dados_json') + JSON.parse defensivo: na JSVM, .get() em
//       campo json devolve os BYTES crus (array de números) — mesmo quando a
//       gravação foi feita com JSON.stringify, tornando o typeof bruto ===
//       'string' falso e dados = {} (local_id vazio → 400). getString()
//       devolve a string JSON gravada e o parse segue o padrão v0.0.209.
//       Nenhuma validação ou gravação foi alterada.
//
// Rotas (ambas $apis.requireAuth(), identidade SEMPRE de e.auth.id):
//   POST /backend/v1/galeno-ia/confirmar-proposta  { proposta_id, codigo }
//     → valida e grava o plantão na coleção shifts (owner = e.auth.id),
//       marca a proposta como confirmada e registra auditoria.
//   POST /backend/v1/galeno-ia/cancelar-proposta   { proposta_id }
//     → marca a proposta como cancelada (só o dono, só se ativa).
//
// Ordem das validações (todas antes de qualquer gravação):
//   1. proposta existe, é do tipo plantao_avulso e pertence a e.auth.id;
//   2. estado = 'ativa' (recusa confirmada/expirada/cancelada);
//   3. validade não expirada (valida_ate > agora);
//   4. código confere (proposta_id SEM código correto = 403 — o app é quem
//      chama; o texto do modelo não autoriza nada);
//   5. local (place_id dos dados_json) existe e pertence ao usuário;
//   6. datas/horários válidos e coerentes (formatos, valor > 0);
//   7. duplicidade — MESMO filtro do shift_antidup (owner + data ~ +
//      hora_inicio + place_id); conflito → 409 com o detalhe p/ o diálogo;
//      MESMO filtro rodado DENTRO da transação de gravação (idempotência).
//
// IDEMPOTÊNCIA: a checagem de estado + duplicidade roda dentro da MESMA
// transação do save (e de novo imediatamente antes do save). Duas confirmações
// simultâneas: a segunda vê estado 'confirmada' (ou o plantão já criado) e
// devolve o RESULTADO ORIGINAL sem duplicar — nunca dois plantões.
//
// Auditoria: a própria proposta carrega executada/executada_em/shift_id
// (coleção galeno_propostas, migração 9009) — é o registro de auditoria.
//
// Restrições JSVM respeitadas: lógica 100% INLINE nos callbacks (sem
// require/globalThis entre hooks), e.request.url é propriedade string,
// $security.randomString não existe, Record.getFloat para numbers.

/// <reference path="../pb_data/types.d.ts" />

// MARCADOR DE VERSÃO — v0.0.229. Na JSVM do PocketBase, callbacks (rotas,
// cron, hooks) executam num POOL DE VM SEPARADO: identificadores top-level
// (const/função) NÃO são visíveis dentro deles (ReferenceError no deploy).
// Por isso o valor da versão é repetido INLINE em cada callback abaixo
// (log de carga top-level, rota de status e corpo do confirmar). Atualize
// os três pontos juntos a cada rodada.
console.log('[galeno-ia-confirmar] versao v0.0.229 carregada')

// ROTA DE STATUS (prova de carga): sem auth, sem efeitos, sem tocar em dados
// — devolve a versão do build e LOGA a versão nos hooks, provando que ESTE
// arquivo é o que está em execução no runtime.
routerAdd('GET', '/backend/v1/galeno-ia/confirmar-proposta/status', (e) => {
  const VERSAO_BUILD = 'v0.0.229'
  console.log('[galeno-ia-confirmar] build ' + VERSAO_BUILD + ' em execucao (status)')
  return e.json(200, { rota: 'confirmar-proposta', build: VERSAO_BUILD })
})

routerAdd(
  'POST',
  '/backend/v1/galeno-ia/confirmar-proposta',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) throw new UnauthorizedError('Usuário não autenticado')

    const body = e.requestInfo().body || {}
    const propostaId = (body.proposta_id || '').toString().trim()
    const codigo = (body.codigo || '').toString().trim()

    if (!propostaId) throw new BadRequestError('proposta_id é obrigatório')
    if (!codigo) throw new BadRequestError('Código de confirmação obrigatório')

    // ---- 1/2. proposta existe e pertence ao usuário autenticado ----
    let proposta
    try {
      proposta = $app.findRecordById('galeno_propostas', propostaId)
    } catch (_) {
      throw new NotFoundError('Proposta não encontrada')
    }
    if (proposta.getString('owner') !== e.auth.id) {
      // Nunca revelar existência: trata como não encontrada.
      throw new NotFoundError('Proposta não encontrada')
    }
    if (proposta.getString('tipo') !== 'plantao_avulso') {
      throw new BadRequestError('Tipo de proposta desconhecido')
    }

    // O retorno idempotente tambem exige codigo valido: apenas o ID da
    // proposta nao concede acesso ao resultado de uma operacao anterior.
    if (codigo !== proposta.getString('codigo')) {
      throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
    }

    // ---- idempotência rápida (fora da transação): já confirmada? ----
    if (proposta.getString('estado') === 'confirmada' || proposta.getBool('executada')) {
      const shiftId = proposta.getString('shift_id')
      let shift = null
      if (shiftId) {
        try {
          const s = $app.findRecordById('shifts', shiftId)
          if (s.getString('owner') === auth.id) {
            shift = {
              id: s.id,
              data: (s.getString('data') || '').split(' ')[0].split('T')[0],
              hora_inicio: (s.getString('hora_inicio') || '').slice(0, 5),
              hora_fim: (s.getString('hora_fim') || '').slice(0, 5),
              horas: s.getFloat('horas'),
              valor: s.getFloat('valor'),
              status: s.getString('status'),
            }
          }
        } catch (_) {}
      }
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta proposta já foi confirmada antes — o plantão não foi duplicado.',
        shift: shift,
        proposta: { id: proposta.id, estado: proposta.getString('estado') },
      })
    }

    // ---- 2. estado = ativa (recusa expirada/cancelada) ----
    const estado = proposta.getString('estado')
    if (estado === 'cancelada') {
      throw new BadRequestError('Esta proposta foi cancelada e não pode ser confirmada.')
    }
    if (estado === 'expirada') {
      throw new BadRequestError('Esta proposta expirou. Peça uma nova prévia ao Galeno IA.')
    }
    if (estado !== 'ativa') {
      throw new BadRequestError('Proposta não está ativa (estado: ' + estado + ').')
    }

    // ---- 3. validade ----
    const vence = Date.parse(proposta.getString('valida_ate').trim().replace(' ', 'T'))
    if (!Number.isFinite(vence) || vence <= Date.now()) {
      try {
        proposta.set('estado', 'expirada')
        $app.save(proposta)
      } catch (_) {}
      throw new BadRequestError('Esta proposta expirou. Peça uma nova prévia ao Galeno IA.')
    }

    // ---- 4. código confere (o modelo não tem este código) ----
    if (codigo !== proposta.getString('codigo')) {
      throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
    }

    // ---- dados da prévia gravados na proposta (fonte de verdade) ----
    // v0.0.211 — getString (não .get): campo json na JSVM devolve bytes crus
    // via .get(); getString devolve a STRING JSON gravada (padrão v0.0.209).
    let dados = {}
    try {
      const bruto = proposta.getString('dados_json') || ''
      dados = bruto ? JSON.parse(bruto) : {}
    } catch (_) {
      dados = {}
    }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) dados = {}
    const placeId = (dados.local_id || '').toString()
    const data = (dados.data || '').toString().trim()
    const horaInicio = (dados.hora_inicio || '').toString().trim()
    const horaFim = (dados.hora_fim || '').toString().trim()
    const valor = parseFloat(dados.valor)

    // ---- 5. local pertence ao usuário ----
    if (!placeId) throw new BadRequestError('Proposta sem local definido')
    let place = null
    try {
      place = $app.findRecordById('places', placeId)
    } catch (_) {
      place = null
    }
    if (!place || place.getString('owner') !== auth.id) {
      throw new BadRequestError('O local desta proposta não está mais disponível nos seus locais')
    }

    // ---- 6. datas/horários/valor coerentes ----
    const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '')
    const horaOk = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '')
    const horaParaMin = (s) => {
      const p = (s || '').split(':')
      return parseInt(p[0], 10) * 60 + parseInt(p[1], 10)
    }
    if (!isoOk(data)) throw new BadRequestError('Data da proposta inválida')
    if (!horaOk(horaInicio) || !horaOk(horaFim))
      throw new BadRequestError('Horários da proposta inválidos')
    if (!(valor > 0)) throw new BadRequestError('Valor da proposta inválido')

    // ---- 7. duplicidade (mesmo filtro do shift_antidup) — pré-checagem ----
    const filtroAntidup =
      "owner = '" +
      auth.id +
      "' && data ~ '" +
      data +
      "' && hora_inicio = '" +
      horaInicio +
      "' && place_id = '" +
      place.id +
      "'"
    const preCheck = $app.findRecordsByFilter('shifts', filtroAntidup, '-created', 20, 0)
    if (preCheck.length > 0) {
      const c = preCheck[0]
      return e.json(409, {
        conflito: {
          shift_id: c.id,
          data: (c.getString('data') || '').split(' ')[0].split('T')[0],
          hora_inicio: (c.getString('hora_inicio') || '').slice(0, 5),
          hora_fim: (c.getString('hora_fim') || '').slice(0, 5),
          status: c.getString('status'),
          valor: c.getFloat('valor'),
        },
        message: 'Já existe um plantão para este local em ' + data + ' às ' + horaInicio + '.',
      })
    }

    // ---- gravação em TRANSAÇÃO (revalida estado + duplicidade lá dentro) ----
    let shiftResultado = null
    $app.runInTransaction((txApp) => {
      // revalida o estado dentro da transação (duas confirmações simultâneas)
      let p2
      try {
        p2 = txApp.findRecordById('galeno_propostas', propostaId)
      } catch (_) {
        throw new BadRequestError('Proposta não encontrada')
      }
      if (p2.getString('owner') !== e.auth.id || p2.getString('tipo') !== 'plantao_avulso') {
        throw new NotFoundError('Proposta não encontrada')
      }
      if (codigo !== p2.getString('codigo')) {
        throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
      }
      if (p2.getString('estado') !== 'ativa') {
        // perdeu a corrida: devolve o resultado original, sem duplicar
        if (p2.getString('estado') === 'confirmada' && p2.getString('shift_id')) {
          shiftResultado = { id: p2.getString('shift_id'), repetido: true }
          return
        }
        throw new BadRequestError('Esta proposta não está mais ativa.')
      }

      // revalida duplicidade dentro da transação (mesmo filtro do antidup)
      const dentro = txApp.findRecordsByFilter('shifts', filtroAntidup, '-created', 20, 0)
      if (dentro.length > 0) {
        throw new BadRequestError(
          'Já existe um plantão para este local em ' + data + ' às ' + horaInicio + '.',
        )
      }

      const shiftsCol = txApp.findCollectionByNameOrId('shifts')
      const novo = new Record(shiftsCol)
      novo.set('owner', auth.id) // owner = usuário autenticado (guardas herdados)
      novo.set('place_id', place.id)
      novo.set('data', data)
      novo.set('hora_inicio', horaInicio)
      novo.set('hora_fim', horaFim)
      novo.set(
        'horas',
        parseFloat(dados.horas) ||
          Math.round(
            ((horaParaMin(horaFim) - horaParaMin(horaInicio) + 24 * 60) % (24 * 60)) * 100,
          ) / 100,
      )
      novo.set('valor', valor)
      novo.set('status', 'agendado')
      novo.set('obs', 'Cadastrado via Galeno IA (proposta ' + proposta.getString('codigo') + ')')

      txApp.save(novo) // hooks shift_antidup/shift_status_guard valem aqui também

      // marca a proposta: auditoria + estado confirmado (na MESMA transação)
      p2.set('estado', 'confirmada')
      p2.set('executada', true)
      p2.set('executada_em', new Date().toISOString())
      p2.set('shift_id', novo.id)
      txApp.save(p2)

      shiftResultado = { id: novo.id, repetido: false }
    })

    if (shiftResultado && shiftResultado.repetido) {
      // perdeu corrida p/ confirmação simultânea: resultado original, sem duplicar
      let shift = null
      try {
        const s = $app.findRecordById('shifts', shiftResultado.id)
        shift = {
          id: s.id,
          data: (s.getString('data') || '').split(' ')[0].split('T')[0],
          hora_inicio: (s.getString('hora_inicio') || '').slice(0, 5),
          hora_fim: (s.getString('hora_fim') || '').slice(0, 5),
          horas: s.getFloat('horas'),
          valor: s.getFloat('valor'),
          status: s.getString('status'),
        }
      } catch (_) {}
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta proposta já foi confirmada antes — o plantão não foi duplicado.',
        shift: shift,
        proposta: { id: propostaId, estado: 'confirmada' },
      })
    }

    return e.json(200, {
      success: true,
      repetido: false,
      message: 'Plantão cadastrado com sucesso.',
      shift: shiftResultado
        ? {
            id: shiftResultado.id,
            data: data,
            hora_inicio: horaInicio,
            hora_fim: horaFim,
            valor: valor,
            status: 'agendado',
          }
        : null,
      proposta: { id: propostaId, estado: 'confirmada' },
    })
  },
  $apis.requireAuth(),
)

// ---------- cancelar proposta (dono, só se ativa) ----------
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/cancelar-proposta',
  (e) => {
    const auth = e.auth
    if (!auth || !auth.id) throw new UnauthorizedError('Usuário não autenticado')

    const body = e.requestInfo().body || {}
    const propostaId = (body.proposta_id || '').toString().trim()
    if (!propostaId) throw new BadRequestError('proposta_id é obrigatório')

    let estado
    let cancelada = false
    $app.runInTransaction((tx) => {
      let proposta
      try {
        proposta = tx.findRecordById('galeno_propostas', propostaId)
      } catch (_) {
        throw new NotFoundError('Proposta não encontrada')
      }
      if (proposta.getString('owner') !== auth.id) {
        throw new NotFoundError('Proposta não encontrada')
      }
      estado = proposta.getString('estado')
      if (estado !== 'ativa') return

      estado = 'cancelada'
      proposta.set('estado', estado)
      tx.save(proposta)
      cancelada = true
    })
    return e.json(200, {
      success: true,
      message: cancelada
        ? 'Proposta cancelada — nada foi gravado.'
        : 'Proposta já estava no estado "' + estado + '".',
      proposta: { id: propostaId, estado },
    })
  },
  $apis.requireAuth(),
)
