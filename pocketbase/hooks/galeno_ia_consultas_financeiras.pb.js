// Galeno IA - Fase A2: leitura financeira, estritamente read-only.
// Nao substitui os calculos oficiais de fluxo de caixa, metas e relatórios.
// Identidade vem de e.auth.id; o modulo e os campos sao de allowlist.
// JSVM do PocketBase: toda a logica e definida dentro do callback.
routerAdd(
  'GET',
  '/backend/v1/galeno-ia/consultar-financeiro',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuario nao autenticado')
    const q = e.requestInfo().query || {}
    const modulo = String(q.modulo || '').trim()
    const specs = {
      lancamentos: {
        collection: 'entries',
        date: 'data',
        fields: [
          'tipo',
          'descricao',
          'valor',
          'data',
          'category_id',
          'recorrente',
          'classificacao',
        ],
      },
      compromissos: {
        collection: 'cashflow_items',
        date: 'vencimento',
        fields: [
          'descricao',
          'valor',
          'tipo',
          'status',
          'situacao',
          'vencimento',
          'liquidado',
          'liquidado_em',
          'category_id',
          'recorrencia_id',
          'parcela_numero',
          'parcela_total',
        ],
      },
      pagamentos: {
        collection: 'cashflow_payments',
        date: 'data',
        fields: ['item_id', 'valor', 'data'],
      },
      metas: {
        collection: 'goals',
        date: 'prazo',
        fields: [
          'nome',
          'valor_alvo',
          'valor_atual',
          'prazo',
          'concluida',
          'prioridade',
          'estrategia',
          'valor_reservado_inicial',
        ],
      },
      aportes: {
        collection: 'goal_movements',
        date: 'data',
        fields: ['goal_id', 'tipo', 'origem', 'valor', 'data', 'natureza'],
      },
      categorias: {
        collection: 'categories',
        date: null,
        fields: ['nome', 'kind', 'grupo', 'ativo', 'ordem', 'classificacao_padrao'],
      },
      recorrencias_financeiras: {
        collection: 'cashflow_recurrences',
        date: null,
        fields: [
          'descricao',
          'valor',
          'tipo',
          'dia_vencimento',
          'ativo',
          'fim_em',
          'politica_vencimento',
          'category_id',
        ],
      },
      recorrencias_plantoes: {
        collection: 'recurrences',
        date: null,
        fields: ['place_id', 'inicio', 'fim', 'hora_inicio', 'hora_fim', 'valor', 'ativo', 'tipo'],
      },
      saldos_registrados: {
        collection: 'cashflow_balances',
        date: null,
        fields: ['mes', 'valor', 'data_referencia'],
      },
    }
    if (!Object.prototype.hasOwnProperty.call(specs, modulo))
      throw new BadRequestError('Modulo de consulta desconhecido')
    const spec = specs[modulo]
    const inicio = String(q.de || '').trim()
    const fim = String(q.ate || '').trim()
    const isDate = (s) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
      const d = new Date(s + 'T00:00:00.000Z')
      return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
    }
    if ((inicio && !isDate(inicio)) || (fim && !isDate(fim)))
      throw new BadRequestError('Datas invalidas (AAAA-MM-DD)')
    if (inicio && fim && inicio > fim) throw new BadRequestError('Periodo invalido')
    if ((inicio || fim) && !spec.date)
      throw new BadRequestError('Este modulo nao admite filtro de datas')
    // Zero e demais valores falsy informados explicitamente NAO significam default.
    // Parametros invalidos devem falhar antes de consultar o banco.
    const pagina =
      q.pagina === undefined || q.pagina === null || q.pagina === '' ? 1 : Number(q.pagina)
    const limite =
      q.limite === undefined || q.limite === null || q.limite === '' ? 50 : Number(q.limite)
    if (!Number.isInteger(pagina) || pagina < 1 || pagina > 100)
      throw new BadRequestError('Pagina invalida')
    if (!Number.isInteger(limite) || limite < 1 || limite > 100)
      throw new BadRequestError('Limite invalido: 1 a 100')
    const params = { owner: e.auth.id }
    let filter = 'owner = {:owner}'
    if (inicio) {
      filter += ' && ' + spec.date + ' >= {:de}'
      params.de = inicio + ' 00:00:00.000Z'
    }
    if (fim) {
      const diaPosterior = new Date(fim + 'T00:00:00.000Z')
      diaPosterior.setUTCDate(diaPosterior.getUTCDate() + 1)
      filter += ' && ' + spec.date + ' < {:ate}'
      params.ate = diaPosterior.toISOString().slice(0, 10) + ' 00:00:00.000Z'
    }
    let rows
    try {
      rows = $app.findRecordsByFilter(
        spec.collection,
        filter,
        '-created',
        limite + 1,
        (pagina - 1) * limite,
        params,
      )
    } catch (error) {
      console.error('galeno-ia A2 falha leitura:', modulo, String(error))
      throw new ApiError(503, 'Nao foi possivel consultar o modulo financeiro.')
    }
    const mais = rows.length > limite
    const lista = []
    for (let i = 0; i < rows.length && i < limite; i++) {
      const r = rows[i]
      const entry = { id: r.id }
      for (let j = 0; j < spec.fields.length; j++) {
        const name = spec.fields[j]
        if (
          [
            'valor',
            'liquidado',
            'valor_alvo',
            'valor_atual',
            'valor_reservado_inicial',
            'dia_vencimento',
            'parcela_numero',
            'parcela_total',
            'ordem',
          ].includes(name)
        )
          entry[name] = r.getFloat(name)
        else if (['ativo', 'concluida', 'recorrente'].includes(name)) entry[name] = r.getBool(name)
        else entry[name] = r.getString(name)
      }
      lista.push(entry)
    }
    return e.json(200, {
      modulo: modulo,
      registros: lista,
      consulta: {
        estado: lista.length ? 'pagina' : 'vazia',
        pagina: pagina,
        limite: limite,
        tem_proxima_pagina: mais,
        total_geral: null,
        periodo: { de: inicio || null, ate: fim || null },
        valores_sao_registros: true,
        totais_calculados: false,
        aviso:
          'Dados brutos autenticados. Para saldos, liquidacoes, previsoes e relatorios, usar servicos oficiais; nao somar registros sem reconciliar vinculos e pagamentos.',
      },
    })
  },
  $apis.requireAuth(),
)
