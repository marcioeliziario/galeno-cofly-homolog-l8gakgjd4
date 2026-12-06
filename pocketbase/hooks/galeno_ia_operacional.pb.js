// Galeno IA — FASE O1: localizar, editar e excluir plantões por PROPOSTA.
//
// Rotas (todas $apis.requireAuth(), identidade SEMPRE de e.auth.id):
//   GET  /backend/v1/galeno-ia/plantoes-buscar?data=&local=&hora_inicio=
//        → plantões do usuário que casam com os filtros (local case-insensitive
//          em JS). Só leitura.
//   POST /backend/v1/galeno-ia/preparar-operacao
//        { op: 'editar'|'excluir', shift_id, campos?: {data,hora_inicio,hora_fim,valor,obs},
//          escopo?: 'esta'|'futuras' }
//        → prévia com valores ATUAIS e PROPOSTOS, gravada em galeno_propostas
//          (tipos plantao_edicao / plantao_exclusao, migração 9028). NÃO grava
//          em shifts. A confirmação é feita por /confirmar-proposta (hook
//          galeno_ia_confirmar.js), que revalida tudo dentro de transação.
//
// Escopo de recorrência: 'esta' (padrão) afeta só o plantão escolhido;
// 'futuras' afeta também os plantões da MESMA recurrence_id com data >= a do
// plantão escolhido. Em 'futuras' a data NÃO é deslocada nas outras
// ocorrências — só horários, valor e obs. Plantões pagos ou vinculados a
// lançamento/meta/repasse são pulados nas futuras (e recusados se for o alvo).
//
// JSVM: lógica INLINE em cada callback (sem helpers top-level), sem
// lower()/upper() em filtros (busca case-insensitive em JS), sem totalCount
// com limit=1, Record.getFloat para números, campo json gravado com
// JSON.stringify e lido com getString()+JSON.parse.

/// <reference path="../pb_data/types.d.ts" />

// ---------- localizar plantões ----------
routerAdd(
  'GET',
  '/backend/v1/galeno-ia/plantoes-buscar',
  (e) => {
    if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
    const query = e.requestInfo().query || {}
    const data = (query.data || '').toString().trim()
    const local = (query.local || '').toString().trim().toLowerCase()
    const horaIni = (query.hora_inicio || '').toString().trim()
    const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '')

    // nomes dos locais do usuário (paginado; parada em lote.length < TAM)
    const nomes = {}
    for (let off = 0; ; off += 500) {
      const lote = $app.findRecordsByFilter('places', 'owner = {:owner}', '', 500, off, {
        owner: e.auth.id,
      })
      for (let j = 0; j < lote.length; j++) nomes[lote[j].id] = lote[j].getString('nome')
      if (lote.length < 500) break
    }

    let filtro = 'owner = {:owner}'
    if (data && isoOk(data)) filtro += " && data ~ '" + data + "'"
    const lista = $app.findRecordsByFilter('shifts', filtro, '-data', 500, 0, {
      owner: e.auth.id,
    })

    const out = []
    for (let i = 0; i < lista.length && out.length < 20; i++) {
      const s = lista[i]
      const nome = nomes[s.getString('place_id')] || ''
      if (local && nome.toLowerCase().indexOf(local) < 0) continue
      const hi = (s.getString('hora_inicio') || '').slice(0, 5)
      if (horaIni && hi !== horaIni) continue
      out.push({
        id: s.id,
        data: (s.getString('data') || '').split(' ')[0].split('T')[0],
        hora_inicio: hi,
        hora_fim: (s.getString('hora_fim') || '').slice(0, 5),
        valor: s.getFloat('valor'),
        obs: s.getString('obs'),
        status: s.getString('status'),
        local: nome,
        recorrente: !!s.getString('recurrence_id'),
      })
    }
    return e.json(200, { plantoes: out })
  },
  $apis.requireAuth(),
)

// ---------- preparar edição / exclusão (SEM gravação em shifts) ----------
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/preparar-operacao',
  (e) => {
    if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
    const body = e.requestInfo().body || {}

    const op = (body.op || '').toString().trim()
    if (op !== 'editar' && op !== 'excluir') {
      throw new BadRequestError('Operação inválida (esperado editar ou excluir)')
    }
    const shiftId = (body.shift_id || '').toString().trim()
    if (!shiftId) throw new BadRequestError('shift_id é obrigatório')
    const escopo = (body.escopo || 'esta').toString().trim()
    if (escopo !== 'esta' && escopo !== 'futuras') {
      throw new BadRequestError('Escopo inválido (esperado esta ou futuras)')
    }

    const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '')
    const horaOk = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '')
    const horaParaMin = (s) => {
      const p = (s || '').split(':')
      return parseInt(p[0], 10) * 60 + parseInt(p[1], 10)
    }
    const dataDe = (r) => (r.getString('data') || '').split(' ')[0].split('T')[0]
    const horaDe = (r, c) => (r.getString(c) || '').slice(0, 5)

    // ---- alvo: existe, é do usuário, não pago, sem vínculos financeiros ----
    let alvo
    try {
      alvo = $app.findRecordById('shifts', shiftId)
    } catch (_) {
      throw new NotFoundError('Plantão não encontrado')
    }
    if (alvo.getString('owner') !== e.auth.id) throw new NotFoundError('Plantão não encontrado')
    if (alvo.getString('status') === 'pago' || alvo.getString('pago_em')) {
      throw new BadRequestError('Plantão já pago: não pode ser alterado pelo Galeno IA.')
    }
    if (alvo.getString('entry_id') || alvo.getString('goal_id') || alvo.getString('cedido_para')) {
      throw new BadRequestError(
        'Plantão com lançamento, meta ou repasse vinculado: altere-o pela tela de Plantões.',
      )
    }
    let localNome = ''
    try {
      localNome = $app.findRecordById('places', alvo.getString('place_id')).getString('nome')
    } catch (_) {
      localNome = ''
    }

    const dataAtual = dataDe(alvo)
    const atual = {
      data: dataAtual,
      hora_inicio: horaDe(alvo, 'hora_inicio'),
      hora_fim: horaDe(alvo, 'hora_fim'),
      horas: alvo.getFloat('horas'),
      valor: alvo.getFloat('valor'),
      obs: alvo.getString('obs'),
    }

    // ---- proposto (só para edição) ----
    let proposto = null
    if (op === 'editar') {
      const campos = body.campos || {}
      const proximo = {
        data: atual.data,
        hora_inicio: atual.hora_inicio,
        hora_fim: atual.hora_fim,
        valor: atual.valor,
        obs: atual.obs,
      }
      let mudou = false
      if (campos.data !== undefined && campos.data !== null) {
        const d = campos.data.toString().trim()
        if (!isoOk(d)) throw new BadRequestError('Data inválida (esperado AAAA-MM-DD)')
        proximo.data = d
      }
      if (campos.hora_inicio !== undefined && campos.hora_inicio !== null) {
        const h = campos.hora_inicio.toString().trim()
        if (!horaOk(h)) throw new BadRequestError('Horário de início inválido (esperado HH:MM)')
        proximo.hora_inicio = h
      }
      if (campos.hora_fim !== undefined && campos.hora_fim !== null) {
        const h = campos.hora_fim.toString().trim()
        if (!horaOk(h)) throw new BadRequestError('Horário de fim inválido (esperado HH:MM)')
        proximo.hora_fim = h
      }
      if (campos.valor !== undefined && campos.valor !== null) {
        const v = parseFloat(campos.valor)
        if (!(v > 0)) throw new BadRequestError('Valor inválido')
        proximo.valor = v
      }
      if (campos.obs !== undefined && campos.obs !== null) {
        const o = campos.obs.toString()
        if (o.length > 500) throw new BadRequestError('Observação muito longa (máximo 500)')
        proximo.obs = o
      }
      for (const k of ['data', 'hora_inicio', 'hora_fim', 'valor', 'obs']) {
        if (proximo[k] !== atual[k]) mudou = true
      }
      if (!mudou) throw new BadRequestError('Nenhuma alteração informada para o plantão.')
      let minDur = horaParaMin(proximo.hora_fim) - horaParaMin(proximo.hora_inicio)
      if (minDur <= 0) minDur += 24 * 60
      proximo.horas = Math.round((minDur / 60) * 100) / 100
      proposto = proximo
    }

    // ---- recorrência ----
    const recorrente = !!alvo.getString('recurrence_id')
    if (escopo === 'futuras' && !recorrente) {
      throw new BadRequestError(
        'Este plantão não pertence a uma recorrência: use somente esta ocorrência.',
      )
    }

    const afetados = [
      {
        id: alvo.id,
        updated: alvo.getString('updated'),
        data: proposto ? proposto.data : dataAtual,
        hora_inicio: proposto ? proposto.hora_inicio : atual.hora_inicio,
        hora_fim: proposto ? proposto.hora_fim : atual.hora_fim,
        horas: proposto ? proposto.horas : atual.horas,
        valor: proposto ? proposto.valor : atual.valor,
        obs: proposto ? proposto.obs : atual.obs,
      },
    ]
    let futurosPulados = 0
    if (escopo === 'futuras') {
      const futuros = $app.findRecordsByFilter(
        'shifts',
        "owner = {:owner} && recurrence_id = {:rec} && data >= '" + dataAtual + "' && id != {:id}",
        'data',
        61,
        0,
        { owner: e.auth.id, rec: alvo.getString('recurrence_id'), id: alvo.id },
      )
      if (futuros.length > 60) {
        throw new BadRequestError(
          'Mais de 60 ocorrências futuras nesta recorrência: altere em partes pela tela de Plantões.',
        )
      }
      for (let i = 0; i < futuros.length; i++) {
        const f = futuros[i]
        if (
          f.getString('status') === 'pago' ||
          f.getString('pago_em') ||
          f.getString('entry_id') ||
          f.getString('goal_id') ||
          f.getString('cedido_para')
        ) {
          futurosPulados++
          continue
        }
        afetados.push({
          id: f.id,
          updated: f.getString('updated'),
          data: dataDe(f),
          hora_inicio: proposto ? proposto.hora_inicio : horaDe(f, 'hora_inicio'),
          hora_fim: proposto ? proposto.hora_fim : horaDe(f, 'hora_fim'),
          horas: proposto ? proposto.horas : f.getFloat('horas'),
          valor: proposto ? proposto.valor : f.getFloat('valor'),
          obs: proposto ? proposto.obs : f.getString('obs'),
        })
      }
    }

    // ---- proposta persistida (contrato da confirmação) ----
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
    let suf = ''
    for (let i = 0; i < 12; i++) suf += abc.charAt(Math.floor(Math.random() * abc.length))
    const codigo = 'gp_' + suf
    const tipo = op === 'editar' ? 'plantao_edicao' : 'plantao_exclusao'
    const validaIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

    const dados = {
      op: op,
      escopo: escopo,
      recorrente: recorrente,
      local: localNome,
      local_id: alvo.getString('place_id'),
      shift_id: alvo.id,
      atual: atual,
      proposto: proposto,
      afetados: afetados,
      futuros_pulados: futurosPulados,
    }

    const proposta = new Record($app.findCollectionByNameOrId('galeno_propostas'))
    proposta.set('owner', e.auth.id)
    proposta.set('codigo', codigo)
    proposta.set('tipo', tipo)
    proposta.set('estado', 'ativa')
    proposta.set('dados_json', JSON.stringify(dados))
    proposta.set('chave_dedup', 'op|' + op + '|' + alvo.id + '|' + codigo)
    proposta.set('valida_ate', validaIso)
    proposta.set('executada', false)
    proposta.set('criado_via', 'galeno_operacional')
    $app.save(proposta)

    return e.json(200, {
      previa: {
        tipo: tipo,
        op: op,
        local: localNome,
        local_id: alvo.getString('place_id'),
        data: dataAtual,
        escopo: escopo,
        recorrente: recorrente,
        futuros: afetados.length - 1,
        futuros_pulados: futurosPulados,
        atual: atual,
        proposto: proposto,
      },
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

// ---------- confirmar operação (editar/excluir), em TRANSAÇÃO ----------
// Mesmas garantias do confirmar-proposta: dono, estado ativa, validade,
// código, idempotência (2ª confirmação devolve repetido, sem regravar) e
// revalidação do campo `updated` de cada plantão afetado. Qualquer falha
// dentro da transação desfaz tudo (edição parcial é impossível).
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/confirmar-operacao',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuário não autenticado')
    const body = e.requestInfo().body || {}
    const propostaId = (body.proposta_id || '').toString().trim()
    const codigo = (body.codigo || '').toString().trim()
    if (!propostaId) throw new BadRequestError('proposta_id é obrigatório')
    if (!codigo) throw new BadRequestError('Código de confirmação obrigatório')

    let proposta
    try {
      proposta = $app.findRecordById('galeno_propostas', propostaId)
    } catch (_) {
      throw new NotFoundError('Proposta não encontrada')
    }
    if (proposta.getString('owner') !== e.auth.id) {
      throw new NotFoundError('Proposta não encontrada')
    }
    const tipo = proposta.getString('tipo')
    if (tipo !== 'plantao_edicao' && tipo !== 'plantao_exclusao') {
      throw new BadRequestError('Tipo de proposta desconhecido')
    }

    // Idempotência exige confirmação vinculada à proposta mesmo em replay.
    if (codigo !== proposta.getString('codigo')) {
      throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
    }
    if (proposta.getString('estado') === 'confirmada') {
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta operação já foi confirmada antes — nada foi alterado de novo.',
        proposta: { id: proposta.id, estado: 'confirmada' },
      })
    }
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

    const vence = Date.parse(proposta.getString('valida_ate').trim().replace(' ', 'T'))
    if (!Number.isFinite(vence) || vence <= Date.now()) {
      try {
        proposta.set('estado', 'expirada')
        $app.save(proposta)
      } catch (_) {}
      throw new BadRequestError('Esta proposta expirou. Peça uma nova prévia ao Galeno IA.')
    }

    if (codigo !== proposta.getString('codigo')) {
      throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
    }

    // dados_json: getString + JSON.parse (campo json não é lido com .get())
    let dados = {}
    try {
      const bruto = proposta.getString('dados_json') || ''
      dados = bruto ? JSON.parse(bruto) : {}
    } catch (_) {
      dados = {}
    }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) dados = {}
    const afetados = Array.isArray(dados.afetados) ? dados.afetados : []
    if (afetados.length === 0 || !dados.shift_id) {
      throw new BadRequestError('Proposta sem plantão definido.')
    }
    const proposto = dados.proposto || null
    const op = tipo === 'plantao_edicao' ? 'editar' : 'excluir'
    // A confirmação não pode ampliar o escopo que foi apresentado na prévia.
    if (body.escopo && body.escopo !== dados.escopo) {
      throw new BadRequestError('Escopo diferente da proposta autorizada.')
    }
    if ((dados.op || '') !== op || (dados.escopo !== 'esta' && dados.escopo !== 'futuras')) {
      throw new BadRequestError('Contrato da proposta de operação inválido.')
    }
    if (afetados.length > 61) {
      throw new BadRequestError('Número de plantões excede o limite de operação.')
    }

    let resultado = null
    $app.runInTransaction((txApp) => {
      // revalida o estado dentro da transação (confirmações simultâneas)
      let p2
      try {
        p2 = txApp.findRecordById('galeno_propostas', propostaId)
      } catch (_) {
        throw new BadRequestError('Proposta não encontrada')
      }
      if (p2.getString('owner') !== e.auth.id || p2.getString('tipo') !== tipo) {
        throw new NotFoundError('Proposta não encontrada')
      }
      if (p2.getString('codigo') !== codigo) {
        throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
      }
      if (p2.getString('estado') === 'confirmada') {
        resultado = { repetido: true }
        return
      }
      if (p2.getString('estado') !== 'ativa') {
        throw new BadRequestError('Esta proposta não está mais ativa.')
      }
      const venceTx = Date.parse(p2.getString('valida_ate').trim().replace(' ', 'T'))
      if (!Number.isFinite(venceTx) || venceTx <= Date.now()) {
        throw new BadRequestError('Proposta expirou. Peça uma nova prévia.')
      }

      // revalida cada plantão afetado: dono, não alterado desde a prévia
      for (let i = 0; i < afetados.length; i++) {
        const snap = afetados[i]
        let r
        try {
          r = txApp.findRecordById('shifts', snap.id)
        } catch (_) {
          throw new BadRequestError(
            'Um plantão desta operação não existe mais. Peça uma nova prévia.',
          )
        }
        if (r.getString('owner') !== e.auth.id) {
          throw new BadRequestError('Plantão não pertence à sua conta.')
        }
        if (r.getString('updated') !== snap.updated) {
          throw new BadRequestError(
            'O plantão foi alterado desde a prévia. Peça uma nova prévia ao Galeno IA.',
          )
        }
        if (
          r.getString('status') === 'pago' ||
          r.getString('pago_em') ||
          r.getString('entry_id') ||
          r.getString('goal_id') ||
          r.getString('cedido_para')
        ) {
          throw new BadRequestError(
            'Um plantão desta operação ficou pago ou vinculado. Operação cancelada.',
          )
        }
      }

      if (op === 'excluir') {
        for (let i = 0; i < afetados.length; i++) {
          const r = txApp.findRecordById('shifts', afetados[i].id)
          txApp.delete(r)
        }
      } else {
        for (let i = 0; i < afetados.length; i++) {
          const snap = afetados[i]
          const r = txApp.findRecordById('shifts', snap.id)
          r.set('data', snap.data)
          r.set('hora_inicio', snap.hora_inicio)
          r.set('hora_fim', snap.hora_fim)
          r.set('horas', snap.horas)
          r.set('valor', snap.valor)
          r.set('obs', snap.obs)
          txApp.save(r) // hooks de antidup/status valem aqui também
        }
      }

      p2.set('estado', 'confirmada')
      p2.set('executada', true)
      p2.set('executada_em', new Date().toISOString())
      if (op === 'editar') p2.set('shift_id', dados.shift_id)
      txApp.save(p2)
      resultado = { repetido: false }
    })

    if (resultado && resultado.repetido) {
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta operação já foi confirmada antes — nada foi alterado de novo.',
        proposta: { id: propostaId, estado: 'confirmada' },
      })
    }
    return e.json(200, {
      success: true,
      repetido: false,
      op: op,
      afetados: afetados.length,
      message:
        op === 'excluir' ? 'Plantão excluído com sucesso.' : 'Plantão atualizado com sucesso.',
      proposta: { id: propostaId, estado: 'confirmada' },
    })
  },
  $apis.requireAuth(),
)
