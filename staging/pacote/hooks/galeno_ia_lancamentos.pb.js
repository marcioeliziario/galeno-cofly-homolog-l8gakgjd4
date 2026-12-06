// Galeno IA — FASE O2: cadastro de receitas/despesas por linguagem natural.
//
// Rotas (todas $apis.requireAuth(), identidade SEMPRE de e.auth.id):
//   GET  /backend/v1/galeno-ia/lancamento-contexto?tipo=gasto|ganho
//        → categorias ATIVAS do usuário com kind coerente + compromissos
//          pendentes (cashflow_items) + séries recorrentes (leitura; nunca
//          cria categoria).
//   POST /backend/v1/galeno-ia/preparar-lancamento
//        { valor, descricao, data, tipo_entry, category_id, forma_pagamento?,
//          obs?, recorrente?, vinculo_compromisso_id? }
//        → prévia gravada em galeno_propostas (tipo lancamento_criacao),
//          checa duplicatas (entries do owner: mesma data, valor próximo,
//          descrição semelhante) e NÃO grava em entries. Confirmação é feita
//          por /confirmar-lancamento (abaixo), transacional.
//   POST /backend/v1/galeno-ia/confirmar-lancamento { proposta_id, codigo }
//        → grava 1 registro em entries (owner = e.auth.id), idempotente por
//          proposta; cancelar continua na rota /cancelar-proposta (agnóstica).
//
// JSVM: lógica INLINE nos callbacks, getString para json, sem lower()/upper()
// em filtro (case-insensitive em JS), findRecordsByFilter sem totalCount.
/// <reference path="../pb_data/types.d.ts" />

// MARCADOR DE VERSÃO — logado NA CARGA do hook (prova de build nos logs).
console.log('[galeno-ia-lancamentos] versao O2 (v0.0.222-r4) carregada')

// ---------- contexto (categorias + compromissos pendentes) ----------
routerAdd(
  'GET',
  '/backend/v1/galeno-ia/lancamento-contexto',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuário não autenticado')
    const query = e.requestInfo().query || {}
    const tipo = (query.tipo || '').toString().trim()
    // aceita o vocabulário do app (receita/despesa) E o das categorias
    // (ganho/gasto); desconhecido = sem filtro de kind.
    let kind = ''
    if (tipo === 'ganho' || tipo === 'receita') kind = 'ganho'
    else if (tipo === 'gasto' || tipo === 'despesa') kind = 'gasto'

    // ---- categorias ativas do dono (kind coerente quando informado) ----
    let filtroCat = 'owner = {:owner} && ativo = true'
    if (kind) filtroCat += " && kind = '" + kind + "'"
    const cats = $app.findRecordsByFilter('categories', filtroCat, 'ordem', 200, 0, {
      owner: e.auth.id,
    })
    const categorias = []
    for (let i = 0; i < cats.length; i++) {
      categorias.push({
        id: cats[i].id,
        nome: cats[i].getString('nome'),
        kind: cats[i].getString('kind'),
        grupo: cats[i].getString('grupo'),
      })
    }

    // ---- compromissos pendentes (para reconhecer gasto de obrigação) ----
    // NO schema REAL os compromissos são cashflow_items (situacao: pendente,
    // parcial, liquidado, cancelado, vencido) — a coleção "compromissos" não
    // existe. Pendente = não liquidado e não cancelado.
    const compromissos = []
    let comps = []
    try {
      comps = $app.findRecordsByFilter(
        'cashflow_items',
        "owner = {:owner} && status != 'pago' && status != 'cancelado' && situacao != 'liquidado' && situacao != 'cancelado'",
        '-created',
        100,
        0,
        { owner: e.auth.id },
      )
    } catch (_) {
      comps = []
    }
    for (let i = 0; i < comps.length && compromissos.length < 40; i++) {
      const c = comps[i]
      const valor = c.getFloat('valor') || 0
      compromissos.push({
        id: c.id,
        descricao: c.getString('descricao'),
        situacao: c.getString('situacao') || c.getString('status'),
        valor_previsto: valor,
        vencimento: (c.getString('vencimento') || '').slice(0, 10),
      })
    }

    // ---- séries recorrentes (cashflow_recurrences ativas) ----
    const series = []
    let recs = []
    try {
      recs = $app.findRecordsByFilter(
        'cashflow_recurrences',
        'owner = {:owner} && ativo = true',
        '-created',
        100,
        0,
        { owner: e.auth.id },
      )
    } catch (_) {
      recs = []
    }
    for (let i = 0; i < recs.length && series.length < 40; i++) {
      const r = recs[i]
      series.push({
        id: r.id,
        descricao: r.getString('descricao'),
        valor: Number(r.getString('valor')) || 0,
        tipo: r.getString('tipo'),
      })
    }

    return e.json(200, { categorias: categorias, compromissos: compromissos, series: series })
  },
  $apis.requireAuth(),
)

// ---------- preparar lançamento (prévia persistida; NÃO grava em entries) ----------
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/preparar-lancamento',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuário não autenticado')
    const body = e.requestInfo().body || {}
    const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '')

    const valor = parseFloat(body.valor)
    if (!(valor > 0)) throw new BadRequestError('Valor do lançamento é obrigatório (> 0)')
    const descricao = (body.descricao || '').toString().trim()
    if (!descricao) throw new BadRequestError('Descrição é obrigatória')
    if (descricao.length > 200) throw new BadRequestError('Descrição muito longa (máximo 200)')
    const data = (body.data || '').toString().trim()
    if (!isoOk(data)) throw new BadRequestError('Data inválida (esperado AAAA-MM-DD)')
    const tipoEntry = (body.tipo_entry || '').toString().trim()
    if (tipoEntry !== 'previsto' && tipoEntry !== 'efetivado') {
      throw new BadRequestError('tipo_entry inválido (esperado previsto ou efetivado)')
    }
    const categoryId = (body.category_id || '').toString().trim()
    if (!categoryId) throw new BadRequestError('category_id é obrigatório — não criamos categoria')
    const forma = (body.forma_pagamento || '').toString().trim()
    if (forma.length > 50) throw new BadRequestError('Forma de pagamento muito longa (máx 50)')
    const obs = (body.obs || '').toString().trim()
    if (obs.length > 500) throw new BadRequestError('Observação muito longa (máximo 500)')
    const recorrente = !!body.recorrente
    const vinculo = (body.vinculo_compromisso_id || '').toString().trim()

    // ---- categoria: existe, é do DONO e kind coerente (nunca criamos) ----
    let cat = null
    try {
      cat = $app.findRecordById('categories', categoryId)
    } catch (_) {
      cat = null
    }
    if (!cat || cat.getString('owner') !== e.auth.id) {
      throw new BadRequestError('A categoria informada não pertence à sua conta')
    }
    const kindCat = cat.getString('kind')
    // kind esperado: ganho quando é receita, gasto quando é despesa — derivado
    // de "tipo_movimentacao" enviado pelo app (receita|despesa), não de tipo_entry.
    const tipoMov = (body.tipo_movimentacao || '').toString().trim()
    let kindOk
    if (tipoMov === 'receita') kindOk = kindCat === 'ganho'
    else if (tipoMov === 'despesa') kindOk = kindCat === 'gasto'
    else kindOk = true // sem tipo_movimentacao: só exige categoria do dono
    if (!kindOk) {
      throw new BadRequestError(
        'A categoria "' + cat.getString('nome') + '" não é compatível com o tipo de movimentação.',
      )
    }

    // ---- vínculo com compromisso (quando o gasto fecha uma obrigação) ----
    let compromissoVinc = null
    if (vinculo) {
      // aceita o id do ITEM do mês (cashflow_items) ou da SÉRIE
      // (cashflow_recurrences) — o agente pode emitir qualquer um dos dois.
      try {
        compromissoVinc = $app.findRecordById('cashflow_items', vinculo)
      } catch (_) {
        compromissoVinc = null
      }
      if (!compromissoVinc) {
        try {
          compromissoVinc = $app.findRecordById('cashflow_recurrences', vinculo)
        } catch (_) {
          compromissoVinc = null
        }
      }
      if (!compromissoVinc || compromissoVinc.getString('owner') !== e.auth.id) {
        throw new BadRequestError('O compromisso vinculado não pertence à sua conta')
      }
    }

    // ---- DUPLICATA: mesma data + valor próximo + descrição semelhante ----
    // NOTA (v0.0.222-r4): entries.data é DATE do PocketBase — é guardado com
    // componente de hora ("2099-05-10 00:00:00.000Z") e a IGUALDADE
    // `data = '2099-05-10'` NÃO casa com nada (comprovado na bateria r3:
    // p11 avisofalse|http200|e2). A comparação idêntica da prova p11 é feita
    // por RANGE [data 00:00, data+1dia) — ainda data IDÊNTICA (não janela
    // larga) e isolada por owner.
    const diaIni = data + ' 00:00:00'
    const diaFim = (function () {
      const p = data.split('-')
      const d = new Date(Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)))
      d.setUTCDate(d.getUTCDate() + 1)
      return d.toISOString().slice(0, 10) + ' 00:00:00'
    })()
    const norm = (s) =>
      (s || '')
        .toString()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    const descNorm = norm(descricao)
    const palavras = descNorm.split(' ').filter((p) => p.length >= 4)
    let duplicata = null
    let entradas = []
    try {
      entradas = $app.findRecordsByFilter(
        'entries',
        "owner = {:owner} && data >= '" + diaIni + "' && data < '" + diaFim + "'",
        '-created',
        100,
        0,
        { owner: e.auth.id },
      )
    } catch (_) {
      entradas = []
    }
    for (let i = 0; i < entradas.length; i++) {
      const en = entradas[i]
      const vEn = en.getFloat('valor')
      const mesmaData = (en.getString('data') || '').slice(0, 10) === data
      const valorProx = Math.abs(vEn - valor) < Math.max(0.01, valor * 0.005)
      const descEn = norm(en.getString('descricao'))
      let semelhante = descEn === descNorm
      if (!semelhante && palavras.length > 0) {
        let cont = 0
        for (let j = 0; j < palavras.length; j++) {
          if (descEn.indexOf(palavras[j]) >= 0) cont++
        }
        semelhante = cont >= Math.ceil(palavras.length / 2)
      }
      if (mesmaData && valorProx && semelhante) {
        duplicata = {
          entry_id: en.id,
          data: (en.getString('data') || '').slice(0, 10),
          valor: vEn,
          descricao: en.getString('descricao'),
        }
        break
      }
    }

    // ---- proposta persistida (contrato da confirmação) ----
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
    let suf = ''
    for (let i = 0; i < 12; i++) suf += abc.charAt(Math.floor(Math.random() * abc.length))
    const codigo = 'gp_' + suf
    const validaIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    const dados = {
      op: 'criar',
      valor: valor,
      descricao: descricao,
      data: data,
      tipo_entry: tipoEntry,
      tipo_movimentacao: tipoMov || (kindCat === 'ganho' ? 'receita' : 'despesa'),
      category_id: cat.id,
      category_nome: cat.getString('nome'),
      forma_pagamento: forma,
      obs: obs,
      recorrente: recorrente,
      vinculo_compromisso_id: compromissoVinc ? compromissoVinc.id : '',
      compromisso_descricao: compromissoVinc ? compromissoVinc.getString('descricao') : '',
      duplicata: duplicata,
      fonte: 'galeno_ia',
    }

    const proposta = new Record($app.findCollectionByNameOrId('galeno_propostas'))
    proposta.set('owner', e.auth.id)
    proposta.set('codigo', codigo)
    proposta.set('tipo', 'lancamento_criacao')
    proposta.set('estado', 'ativa')
    proposta.set('dados_json', JSON.stringify(dados))
    proposta.set('chave_dedup', 'lanc|' + e.auth.id + '|' + codigo)
    proposta.set('valida_ate', validaIso)
    proposta.set('executada', false)
    proposta.set('criado_via', 'galeno_operacional')
    $app.save(proposta)

    return e.json(200, {
      previa: dados,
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

// ---------- confirmar lançamento (grava 1 entry; TRANSAÇÃO) ----------
// Mesmas garantias: dono, estado ativa, validade, código, idempotência
// (repetido sem regravar), revalidação de categoria/valor dentro da transação.
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/confirmar-lancamento',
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
    if (proposta.getString('owner') !== e.auth.id)
      throw new NotFoundError('Proposta não encontrada')
    if (proposta.getString('tipo') !== 'lancamento_criacao') {
      throw new BadRequestError('Tipo de proposta desconhecido')
    }

    // O retorno idempotente tambem exige codigo valido: apenas o ID da
    // proposta nao concede acesso ao resultado de uma operacao anterior.
    if (codigo !== proposta.getString('codigo')) {
      throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
    }

    if (proposta.getString('estado') === 'confirmada' || proposta.getBool('executada')) {
      // a entry criada fica referenciada em dados_json.entry_id (shift_id é
      // relation p/ shifts e não aceita id de entries)
      let entryId = ''
      try {
        const dj = JSON.parse(proposta.getString('dados_json') || '{}')
        entryId = (dj.entry_id || '').toString()
      } catch (_) {
        entryId = ''
      }
      let entry = null
      if (entryId) {
        try {
          const en = $app.findRecordById('entries', entryId)
          if (en.getString('owner') !== e.auth.id) {
            throw new NotFoundError('Lançamento não encontrado')
          }
          entry = {
            id: en.id,
            descricao: en.getString('descricao'),
            valor: en.getFloat('valor'),
            data: (en.getString('data') || '').slice(0, 10),
            tipo: en.getString('tipo'),
          }
        } catch (_) {}
      }
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta proposta já foi confirmada antes — o lançamento não foi duplicado.',
        entry: entry,
        proposta: { id: proposta.id, estado: proposta.getString('estado') },
      })
    }
    const estado = proposta.getString('estado')
    if (estado === 'cancelada')
      throw new BadRequestError('Esta proposta foi cancelada e não pode ser confirmada.')
    if (estado === 'expirada')
      throw new BadRequestError('Esta proposta expirou. Peça uma nova prévia ao Galeno IA.')
    if (estado !== 'ativa')
      throw new BadRequestError('Proposta não está ativa (estado: ' + estado + ').')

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

    let dados = {}
    try {
      const bruto = proposta.getString('dados_json') || ''
      dados = bruto ? JSON.parse(bruto) : {}
    } catch (_) {
      dados = {}
    }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) dados = {}
    const valor = parseFloat(dados.valor)
    const descricao = (dados.descricao || '').toString().trim()
    const data = (dados.data || '').toString().trim()
    const tipoEntry = (dados.tipo_entry || '').toString().trim()
    const categoryId = (dados.category_id || '').toString().trim()
    const forma = (dados.forma_pagamento || '').toString().trim()
    const obs = (dados.obs || '').toString().trim()
    const recorrente = !!dados.recorrente
    const vinculo = (dados.vinculo_compromisso_id || '').toString().trim()

    if (!(valor > 0)) throw new BadRequestError('Valor do lançamento inválido')
    if (!descricao) throw new BadRequestError('Descrição do lançamento é obrigatória')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new BadRequestError('Data do lançamento inválida')
    if (tipoEntry !== 'previsto' && tipoEntry !== 'efetivado')
      throw new BadRequestError('Tipo de lançamento inválido')
    if (!categoryId) throw new BadRequestError('Categoria do lançamento é obrigatória')

    let resultado = null
    $app.runInTransaction((txApp) => {
      let p2
      try {
        p2 = txApp.findRecordById('galeno_propostas', propostaId)
      } catch (_) {
        throw new BadRequestError('Proposta não encontrada')
      }
      if (p2.getString('owner') !== e.auth.id || p2.getString('tipo') !== 'lancamento_criacao') {
        throw new NotFoundError('Proposta não encontrada')
      }
      if (codigo !== p2.getString('codigo')) {
        throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
      }
      if (p2.getString('estado') === 'confirmada') {
        let eidAnterior = ''
        try {
          const dj2 = JSON.parse(p2.getString('dados_json') || '{}')
          eidAnterior = (dj2.entry_id || '').toString()
        } catch (_) {
          eidAnterior = ''
        }
        resultado = { repetido: true, entry_id: eidAnterior }
        return
      }
      if (p2.getString('estado') !== 'ativa')
        throw new BadRequestError('Esta proposta não está mais ativa.')

      // revalida categoria: existe e é do DONO (dentro da transação)
      let cat
      try {
        cat = txApp.findRecordById('categories', categoryId)
      } catch (_) {
        throw new BadRequestError('A categoria deste lançamento não existe mais.')
      }
      if (cat.getString('owner') !== e.auth.id) {
        throw new BadRequestError('A categoria deste lançamento não pertence à sua conta.')
      }

      // revalida vínculo de compromisso, quando houver (item ou série)
      if (vinculo) {
        let comp = null
        try {
          comp = txApp.findRecordById('cashflow_items', vinculo)
        } catch (_) {
          comp = null
        }
        if (!comp) {
          try {
            comp = txApp.findRecordById('cashflow_recurrences', vinculo)
          } catch (_) {
            comp = null
          }
        }
        if (!comp || comp.getString('owner') !== e.auth.id) {
          throw new BadRequestError('O compromisso vinculado não pertence à sua conta.')
        }
      }

      // revalida duplicata dentro da transação (idempotência de conteúdo)
      // v0.0.222-r4: mesmo RANGE de data da prévia (igualdade `data = '…'`
      // não casa com o DATE do PocketBase — ver nota na preparação).
      const diaIniC = data + ' 00:00:00'
      const diaFimC = (function () {
        const pC = data.split('-')
        const dC = new Date(
          Date.UTC(parseInt(pC[0], 10), parseInt(pC[1], 10) - 1, parseInt(pC[2], 10)),
        )
        dC.setUTCDate(dC.getUTCDate() + 1)
        return dC.toISOString().slice(0, 10) + ' 00:00:00'
      })()
      const filtroDup = "owner = {:owner} && data >= '" + diaIniC + "' && data < '" + diaFimC + "'"
      let dups = []
      try {
        dups = txApp.findRecordsByFilter('entries', filtroDup, '-created', 50, 0, {
          owner: e.auth.id,
        })
      } catch (_) {
        dups = []
      }
      const norm = (s) =>
        (s || '')
          .toString()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9 ]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      const descNorm = norm(descricao)
      for (let i = 0; i < dups.length; i++) {
        const en = dups[i]
        const vEn = en.getFloat('valor')
        const valorProx = Math.abs(vEn - valor) < Math.max(0.01, valor * 0.005)
        const descEn = norm(en.getString('descricao'))
        if (valorProx && descEn === descNorm) {
          throw new BadRequestError(
            'Já existe um lançamento idêntico nesta data (valor ' +
              vEn.toFixed(2) +
              '). Nada foi gravado.',
          )
        }
      }

      const entriesCol = txApp.findCollectionByNameOrId('entries')
      const novo = new Record(entriesCol)
      novo.set('owner', e.auth.id)
      novo.set('tipo', tipoEntry)
      novo.set('category_id', categoryId)
      novo.set('descricao', descricao)
      novo.set('valor', valor)
      novo.set('data', data)
      novo.set('recorrente', recorrente)
      // obs composta: obs livre + forma de pagamento + vínculo (sem perder nada)
      const obsPartes = []
      if (obs) obsPartes.push(obs)
      if (forma) obsPartes.push('Forma de pagamento: ' + forma)
      if (vinculo) obsPartes.push('Compromisso: ' + vinculo)
      if (obsPartes.length > 0) novo.set('obs', obsPartes.join(' — '))

      txApp.save(novo)

      p2.set('estado', 'confirmada')
      p2.set('executada', true)
      p2.set('executada_em', new Date().toISOString())
      // referência da entry criada em dados_json.entry_id (shift_id é relation
      // p/ shifts — gravar id de entries nele quebraria o save)
      p2.set('dados_json', JSON.stringify(Object.assign({}, dados, { entry_id: novo.id })))
      txApp.save(p2)
      resultado = { repetido: false, entry_id: novo.id }
    })

    if (resultado && resultado.repetido) {
      let entry = null
      if (resultado.entry_id) {
        try {
          const en = $app.findRecordById('entries', resultado.entry_id)
          if (en.getString('owner') !== e.auth.id) {
            throw new NotFoundError('Lançamento não encontrado')
          }
          entry = {
            id: en.id,
            descricao: en.getString('descricao'),
            valor: en.getFloat('valor'),
            data: (en.getString('data') || '').slice(0, 10),
            tipo: en.getString('tipo'),
          }
        } catch (_) {}
      }
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta proposta já foi confirmada antes — o lançamento não foi duplicado.',
        entry: entry,
        proposta: { id: propostaId, estado: 'confirmada' },
      })
    }

    return e.json(200, {
      success: true,
      repetido: false,
      message: 'Lançamento registrado com sucesso.',
      entry: resultado
        ? {
            id: resultado.entry_id,
            descricao: descricao,
            valor: valor,
            data: data,
            tipo: tipoEntry,
          }
        : null,
      proposta: { id: propostaId, estado: 'confirmada' },
    })
  },
  $apis.requireAuth(),
)
