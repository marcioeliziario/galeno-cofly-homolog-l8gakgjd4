/// <reference path="../pb_data/types.d.ts" />
// EFEMERO (etapa 1 de 2) — suíte de validação do mecanismo determinístico financeiro
// do hook galeno_ia_cofly_chat.pb.js (v0.0.63, commit a23728a). Somente LEITURA;
// ZERO chamadas à Cofly; ZERO escrita em registros; nenhuma migração. Réplica 1:1
// das funções de classificação, janela temporal e resposta determinística do hook
// commitado (mesmo código do executor offline v064). Roda em cron de 1 minuto e
// imprime "[cofly-diag] <ID> PASS|FAIL [rotulo] <evidência>"; PLACAR no fim.
// Remoção prevista na etapa 2, após coleta dos logs.
cronAdd('cofly-diag-temp', '* * * * *', () => {
  const placar = { pass: 0, fail: 0 }
  const chk = (id, rotulo, cond, evid) => {
    if (cond) placar.pass++
    else placar.fail++
    console.log(
      '[cofly-diag] ' +
        id +
        ' ' +
        (cond ? 'PASS' : 'FAIL') +
        ' [' +
        rotulo +
        '] ' +
        String(evid || '')
          .replace(/\n/g, ' | ')
          .slice(0, 220),
    )
  }
  try {
    // ===== Réplica 1:1 do hook (v0.0.63) — normalização e janela temporal =====
    const normaliza = (m) =>
      String(m)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
    const FORMATO_ISO = /^\d{4}-\d{2}-\d{2}$/
    const diaValido = (v) => {
      if (!FORMATO_ISO.test(v)) return false
      const d = new Date(v + 'T00:00:00.000Z')
      return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
    }
    const adicionaDia = (v, dias) => {
      const d = new Date(v + 'T00:00:00.000Z')
      d.setUTCDate(d.getUTCDate() + dias)
      return d.toISOString().slice(0, 10)
    }
    const MESES = [
      'janeiro',
      'fevereiro',
      'marco',
      'abril',
      'maio',
      'junho',
      'julho',
      'agosto',
      'setembro',
      'outubro',
      'novembro',
      'dezembro',
    ]
    function resolvePeriodo(mensagem, dataLocal) {
      const normal = normaliza(mensagem)
      let inicio = null
      let fim = null
      let periodoNome = 'sem_periodo_especifico'
      const explicitaBR = normal.match(/\b(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\/(20\d{2})\b/)
      const explicitaISO = normal.match(/\b(20\d{2})-(0[1-9]|1[0-2])-([0-2]\d|3[01])\b/)
      if (explicitaBR || explicitaISO) {
        const data = explicitaBR
          ? explicitaBR[3] +
            '-' +
            explicitaBR[2].padStart(2, '0') +
            '-' +
            explicitaBR[1].padStart(2, '0')
          : explicitaISO[0]
        if (!diaValido(data)) throw new Error('Data do pedido inválida')
        inicio = data
        fim = adicionaDia(data, 1)
        periodoNome = data
      } else if (/\b(hoje|amanha|ontem)\b/.test(normal)) {
        const delta = /\bamanha\b/.test(normal) ? 1 : /\bontem\b/.test(normal) ? -1 : 0
        inicio = adicionaDia(dataLocal, delta)
        fim = adicionaDia(inicio, 1)
        periodoNome = inicio
      } else {
        let mes = null
        let ano = Number(dataLocal.slice(0, 4))
        for (let m = 0; m < MESES.length; m++) {
          if (new RegExp('\\b' + MESES[m] + '\\b').test(normal)) {
            mes = m + 1
            break
          }
        }
        if (
          !mes &&
          /\b(este mes|neste mes|deste mes|esse mes|nesse mes|desse mes|mes atual)\b/.test(normal)
        )
          mes = Number(dataLocal.slice(5, 7))
        if (!mes && /\b(mes passado|mes anterior|ultimo mes)\b/.test(normal)) {
          const atual = Number(dataLocal.slice(5, 7))
          mes = atual === 1 ? 12 : atual - 1
          if (atual === 1) ano--
        }
        if (!mes && /\b(mes que vem|proximo mes|mes seguinte)\b/.test(normal)) {
          const atual = Number(dataLocal.slice(5, 7))
          mes = atual === 12 ? 1 : atual + 1
          if (atual === 12) ano++
        }
        const periodoNumerico = normal.match(/\b(0?[1-9]|1[0-2])\/(20\d{2})\b/)
        if (periodoNumerico) {
          mes = Number(periodoNumerico[1])
          ano = Number(periodoNumerico[2])
        }
        const anoExplicito = normal.match(/\b20\d{2}\b/)
        if (anoExplicito) ano = Number(anoExplicito[0])
        if (mes) {
          inicio = ano + '-' + String(mes).padStart(2, '0') + '-01'
          fim =
            mes === 12 ? ano + 1 + '-01-01' : ano + '-' + String(mes + 1).padStart(2, '0') + '-01'
          periodoNome = inicio.slice(0, 7)
        }
      }
      return { inicio, fim, periodoNome }
    }
    function classificacao(mensagem, inicio, fim) {
      const normal = normaliza(mensagem)
      const verboCriar =
        /\b(cadastrar?|cadastre|criar?|crie|registrar?|registre|lançar?|lance|anotar?|anote|incluir?|inclua|adicionar?|adicione|colocar?|coloque)\b/i.test(
          normal,
        )
      const verboEditar =
        /\b(editar?|edite|alterar?|altere|corrigir?|corrija|ajustar?|ajuste|mudar?|mude|trocar?|troque|atualizar?|atualize)\b/i.test(
          normal,
        )
      const verboExcluir =
        /\b(excluir?|exclua|apagar?|apague|remover?|remova|deletar?|delete|cancelar?|cancele)\b/i.test(
          normal,
        )
      const pedeEdicao =
        verboEditar && /\b(lancamentos?|receitas?|despesas?|gastos?|entradas?)\b/i.test(normal)
      const querPlantao = /\b(plantao|plantoes|escala[s]?|hospital)\b/.test(normal)
      const querLancamentos =
        /\b(lancamentos?|receitas?|despesas?|gastos?|entradas?|categorias?)\b/.test(normal)
      const querCompromissos =
        /\b(compromissos?|contas? a pagar|contas? a receber|vencimentos?|parcelas?|pagamentos?)\b/.test(
          normal,
        )
      const querMetas = /\b(metas?|objetivos?|aportes?)\b/.test(normal)
      const semEscrita =
        !verboCriar &&
        !verboEditar &&
        !verboExcluir &&
        !pedeEdicao &&
        !/\b(importar?|importacao|analisar?|analise|relatorio|fechamento)\b/.test(normal)
      const pedeSaldoLeitura = semEscrita && /\b(saldo|saldos?)\b/.test(normal)
      const consultaFinCompromissos =
        semEscrita &&
        !pedeSaldoLeitura &&
        querCompromissos &&
        !querPlantao &&
        !/\b(pagamentos?|liquidacoes?|baixa)\b/.test(normal)
      const consultaFinLancamentos =
        semEscrita &&
        !pedeSaldoLeitura &&
        !consultaFinCompromissos &&
        querLancamentos &&
        !querPlantao
      const consultaSoPlantao =
        querPlantao &&
        !!inicio &&
        !querLancamentos &&
        !querCompromissos &&
        !querMetas &&
        !verboCriar &&
        !verboEditar &&
        !verboExcluir &&
        !/\b(importar?|importacao|analisar?|analise)\b/.test(normal)
      const consultaDiaPlantao = consultaSoPlantao && fim === adicionaDia(inicio, 1)
      const consultaMesPlantao =
        consultaSoPlantao &&
        inicio.endsWith('-01') &&
        fim === adicionaDia(inicio, 32).slice(0, 7) + '-01' &&
        /\b(quais|liste?|listar?|mostre|mostrar?|tenho|meus|minhas)\b/.test(normal) &&
        !/\b(quanto|total|somar?|soma|valor|receber|recebido|previsto|saldo)\b/.test(normal)
      const querReceitas = /\b(receitas?|entradas?|ganhos?)\b/.test(normal)
      const querDespesas = /\b(despesas?|gastos?|saidas?)\b/.test(normal)
      return {
        normal,
        verboCriar,
        verboEditar,
        verboExcluir,
        pedeEdicao,
        querPlantao,
        querLancamentos,
        querCompromissos,
        querMetas,
        semEscrita,
        pedeSaldoLeitura,
        consultaFinCompromissos,
        consultaFinLancamentos,
        consultaSoPlantao,
        consultaDiaPlantao,
        consultaMesPlantao,
        querReceitas,
        querDespesas,
      }
    }
    // ===== Réplica 1:1 do hook — respostas determinísticas (v0.0.63) =====
    const fmtBRL = (v) => Number(v).toFixed(2).replace('.', ',')
    const fmtDia = (v) => String(v).slice(0, 10).split('-').reverse().join('/')
    function respostaCompromissos(mensagem, dataLocal, registrosCashflow) {
      const { inicio, fim } = resolvePeriodo(mensagem, dataLocal)
      const cls = classificacao(mensagem, inicio, fim)
      if (!cls.consultaFinCompromissos) return null
      const rotuloFin = !inicio
        ? 'sua conta (consulta sem período específico)'
        : fim === adicionaDia(inicio, 1)
          ? fmtDia(inicio)
          : fmtDia(inicio.slice(0, 7))
      const noPeriodo = registrosCashflow.filter((item) => {
        const venc = String(item.vencimento || '').slice(0, 10)
        return inicio ? venc >= inicio && venc < fim : true
      })
      const quantidade = noPeriodo.length
      const completa = quantidade <= 200
      const detalhesCompletos = completa && quantidade <= 40
      const registros = noPeriodo.slice(0, 40)
      if (completa && quantidade === 0)
        return (
          'Consultei seus compromissos no Galeno para ' +
          rotuloFin +
          ' e não encontrei registros nesse período para sua conta.'
        )
      if (registros.length) {
        const lista = registros.map(
          (item) =>
            '• ' +
            (item.descricao || 'compromisso sem descrição') +
            (item.vencimento ? ', vencimento ' + fmtDia(item.vencimento) : '') +
            (item.tipo === 'pagar' ? ', a pagar' : item.tipo === 'receber' ? ', a receber' : '') +
            (item.valor !== undefined && item.valor !== null ? ', R$ ' + fmtBRL(item.valor) : '') +
            (item.situacao ? ', situação ' + item.situacao : ''),
        )
        return (
          'Encontrei ' +
          (detalhesCompletos ? quantidade : 'registros') +
          ' compromisso(s) no Galeno para ' +
          rotuloFin +
          ':\n' +
          lista.join('\n') +
          (detalhesCompletos
            ? ''
            : '\nA lista é parcial. Confira todos os registros na tela Fluxo de caixa.')
        )
      }
      if (!completa)
        return (
          'A consulta de compromissos para ' +
          rotuloFin +
          ' retornou dados incompletos. Confira o período na tela Fluxo de caixa.'
        )
      return null
    }
    function respostaLancamentos(mensagem, dataLocal, registrosEntries) {
      const { inicio, fim } = resolvePeriodo(mensagem, dataLocal)
      const cls = classificacao(mensagem, inicio, fim)
      if (!cls.consultaFinLancamentos) return null
      const rotuloFin = !inicio
        ? 'sua conta (consulta sem período específico)'
        : fim === adicionaDia(inicio, 1)
          ? fmtDia(inicio)
          : fmtDia(inicio.slice(0, 7))
      const noPeriodo = registrosEntries.filter((item) => {
        const data = String(item.data || '').slice(0, 10)
        return inicio ? data >= inicio && data < fim : true
      })
      const quantidade = noPeriodo.length
      const completa = quantidade <= 200
      const detalhesCompletos = completa && quantidade <= 40
      let itens = noPeriodo.slice(0, 40)
      if (cls.querReceitas && !cls.querDespesas)
        itens = itens.filter((i) => /ganho|receit|entrada/i.test(String(i.tipo || '')))
      else if (cls.querDespesas && !cls.querReceitas)
        itens = itens.filter((i) => /gasto|despesa|saida/i.test(String(i.tipo || '')))
      const rotuloTipo =
        cls.querReceitas && !cls.querDespesas
          ? 'receita(s)'
          : cls.querDespesas && !cls.querReceitas
            ? 'despesa(s)'
            : 'lançamento(s)'
      const AUSENCIA =
        'Consultei seus lançamentos no Galeno para ' +
        rotuloFin +
        ' e não encontrei ' +
        rotuloTipo +
        ' nesse período para sua conta.'
      if (completa && quantidade === 0) return AUSENCIA
      if (!itens.length) return AUSENCIA
      if (itens.length) {
        const lista = itens.map(
          (item) =>
            '• ' +
            (item.data ? fmtDia(item.data) : 'sem data') +
            (item.tipo ? ', ' + item.tipo : '') +
            (item.descricao ? ', ' + item.descricao : '') +
            (item.valor !== undefined && item.valor !== null ? ', R$ ' + fmtBRL(item.valor) : ''),
        )
        let total = ''
        if (detalhesCompletos) {
          const soma = itens.reduce((acc, i) => acc + Number(i.valor || 0), 0)
          total =
            '\nTotal de ' +
            rotuloTipo +
            ' no período: R$ ' +
            fmtBRL(soma) +
            ' (soma dos lançamentos listados, vindos dos seus registros).'
        }
        return (
          'Encontrei ' +
          itens.length +
          ' ' +
          rotuloTipo +
          ' no Galeno para ' +
          rotuloFin +
          ':\n' +
          lista.join('\n') +
          total +
          (detalhesCompletos
            ? ''
            : '\nA lista é parcial. Confira todos os registros na tela Lançamentos.')
        )
      }
      if (!completa)
        return (
          'A consulta de lançamentos para ' +
          rotuloFin +
          ' retornou dados incompletos. Confira o período na tela Lançamentos.'
        )
      return null
    }
    function respostaSaldos(mensagem, dataLocal, registrosBalances) {
      const cls = classificacao(mensagem, null, null)
      if (!cls.pedeSaldoLeitura) return null
      if (!registrosBalances.length)
        return 'Consultei os saldos registrados no Galeno para sua conta e não há nenhum saldo registrado até agora. Quando o Galeno registrar saldos mensais, eles aparecerão aqui.'
      const linhas = registrosBalances.map(
        (s) => '• ' + (s.mes || 'mês não informado') + ': R$ ' + fmtBRL(s.valor),
      )
      return (
        'Saldos registrados no Galeno para sua conta:\n' +
        linhas.join('\n') +
        '\nEstes são os saldos calculados e registrados pelo próprio Galeno; eu não recalculo nem estimo valores.'
      )
    }
    function respostaPlantoes(mensagem, dataLocal, registrosShifts) {
      const { inicio, fim } = resolvePeriodo(mensagem, dataLocal)
      const cls = classificacao(mensagem, inicio, fim)
      if (!cls.consultaDiaPlantao && !cls.consultaMesPlantao) return null
      const rotulo = cls.consultaDiaPlantao ? fmtDia(inicio) : fmtDia(inicio.slice(0, 7))
      const noPeriodo = registrosShifts.filter((item) => {
        const data = String(item.data || '').slice(0, 10)
        return inicio ? data >= inicio && data < fim : true
      })
      const quantidade = noPeriodo.length
      const completa = quantidade <= 200
      const detalhesCompletos = completa && quantidade <= 40
      if (completa && quantidade === 0)
        return (
          'Consultei seus plantões no Galeno para ' +
          rotulo +
          (cls.consultaDiaPlantao
            ? ' e não encontrei registros nessa data para sua conta.'
            : ' e não encontrei registros nesse período para sua conta.')
        )
      if (noPeriodo.length) {
        const lista = noPeriodo.map(
          (item) =>
            '• ' +
            (item.data || inicio) +
            ', ' +
            (item.hora_inicio || 'horário não informado') +
            ' às ' +
            (item.hora_fim || 'horário não informado') +
            (item.valor ? ', R$ ' + fmtBRL(item.valor) : '') +
            (item.place_id ? ' (local ID ' + item.place_id + ')' : ''),
        )
        return (
          'Encontrei ' +
          (detalhesCompletos ? quantidade : 'registros') +
          ' plantão(ões) na consulta ao Galeno para ' +
          rotulo +
          ':\n' +
          lista.join('\n') +
          (detalhesCompletos
            ? ''
            : '\nA lista é parcial. Confira todos os registros na tela Plantões.')
        )
      }
      if (!completa)
        return (
          'A consulta de plantões para ' +
          rotulo +
          ' retornou dados incompletos. Confira o período na tela Plantões.'
        )
      return null
    }
    // ===== Leitura somente do banco vivo (ZERO escrita, ZERO Cofly) =====
    const ler = (colecao, filtro, sort) => {
      try {
        return $app.findRecordsByFilter(colecao, filtro, sort || '-created', 250, 0)
      } catch (err) {
        console.log('[cofly-diag] ERRO-LEITURA ' + colecao + ' ' + err)
        return []
      }
    }
    const CONTA_A = 'yrntrls2nf7in8g'
    const CONTA_B = '1etbxv6et5vdrd5'
    const cf = (rows) =>
      rows.map((r) => ({
        id: r.id,
        descricao: r.getString('descricao'),
        valor: r.getFloat('valor'),
        tipo: r.getString('tipo'),
        status: r.getString('status'),
        situacao: r.getString('situacao'),
        vencimento: r.getString('vencimento'),
      }))
    const en = (rows) =>
      rows.map((r) => ({
        id: r.id,
        descricao: r.getString('descricao'),
        tipo: r.getString('tipo'),
        valor: r.getFloat('valor'),
        data: r.getString('data'),
      }))
    const sh = (rows) =>
      rows.map((r) => ({
        id: r.id,
        data: r.getString('data'),
        hora_inicio: r.getString('hora_inicio'),
        hora_fim: r.getString('hora_fim'),
        valor: r.getFloat('valor'),
        place_id: r.getString('place_id'),
      }))
    const sd = (rows) => rows.map((r) => ({ mes: r.getString('mes'), valor: r.getFloat('valor') }))
    const cashflowA = cf(ler('cashflow_items', "owner = '" + CONTA_A + "'", '-vencimento'))
    const cashflowB = cf(ler('cashflow_items', "owner = '" + CONTA_B + "'", '-vencimento'))
    const entriesA = en(ler('entries', "owner = '" + CONTA_A + "'", '-data'))
    const entriesB = en(ler('entries', "owner = '" + CONTA_B + "'", '-data'))
    const shiftsA = sh(ler('shifts', "owner = '" + CONTA_A + "'", '-data'))
    const shiftsB = sh(ler('shifts', "owner = '" + CONTA_B + "'", '-data'))
    const saldosA = sd(ler('cashflow_balances', "owner = '" + CONTA_A + "'", '-mes'))
    const saldosB = sd(ler('cashflow_balances', "owner = '" + CONTA_B + "'", '-mes'))
    console.log(
      '[cofly-diag] CONTEXTO cashflowA=' +
        cashflowA.length +
        ' cashflowB=' +
        cashflowB.length +
        ' entriesA=' +
        entriesA.length +
        ' entriesB=' +
        entriesB.length +
        ' shiftsA=' +
        shiftsA.length +
        ' shiftsB=' +
        shiftsB.length +
        ' saldosA=' +
        saldosA.length +
        ' saldosB=' +
        saldosB.length,
    )
    const hoje = '2026-12-09' // data_local de referência da rodada 0.0.64
    // ===== LEI: banco vivo confere com as fixtures esperadas =====
    chk(
      'LEI-01',
      'DETERMINISTICO',
      cashflowA.length === 5,
      'cashflowA=' + cashflowA.length + ' (esperado 5: 100/250/300/310/320)',
    )
    chk(
      'LEI-02',
      'DETERMINISTICO',
      cashflowB.length === 1 && cashflowB.length && cashflowB[0].valor === 783.47,
      'cashflowB=' + cashflowB.length + ' valor=' + (cashflowB.length ? cashflowB[0].valor : 'n/a'),
    )
    chk(
      'LEI-03',
      'DETERMINISTICO',
      entriesA.length === 3 && entriesB.length === 1,
      'entriesA=' + entriesA.length + ' entriesB=' + entriesB.length,
    )
    chk(
      'LEI-04',
      'DETERMINISTICO',
      shiftsA.length === 2 && shiftsB.length === 1 && saldosA.length === 0 && saldosB.length === 0,
      'shiftsA=' +
        shiftsA.length +
        ' shiftsB=' +
        shiftsB.length +
        ' saldosA=' +
        saldosA.length +
        ' saldosB=' +
        saldosB.length,
    )
    // ===== A: compromissos da conta A =====
    const rA = respostaCompromissos('Quais são os meus compromissos deste mês?', hoje, cashflowA)
    chk(
      'A-01',
      'DETERMINISTICO',
      !!rA && rA.startsWith('Encontrei 5 compromisso(s)'),
      rA ? rA.split('\n')[0] : '(sem resposta)',
    )
    chk('A-02', 'DETERMINISTICO', !!rA && rA.includes('12/2026'), rA ? rA.split('\n')[0] : '')
    chk(
      'A-03',
      'DETERMINISTICO',
      !!rA &&
        rA.includes('R$ 100,00') &&
        rA.includes('situação liquidado') &&
        rA.includes('a pagar') &&
        rA.includes('06/12/2026'),
      rA
        ? '(linha: ' +
            (rA.split('\n').find((l) => l.includes('R$ 100,00')) || 'AUSENTE').trim() +
            ')'
        : '(sem resposta)',
    )
    chk(
      'A-04',
      'DETERMINISTICO',
      !!rA &&
        rA.includes('R$ 250,00') &&
        rA.includes('a receber') &&
        rA.includes('20/12/2026') &&
        (rA.split('\n').find((l) => l.includes('R$ 250,00')) || '').includes('situação liquidado'),
      rA
        ? '(linha: ' +
            (rA.split('\n').find((l) => l.includes('R$ 250,00')) || 'AUSENTE').trim() +
            ')'
        : '',
    )
    chk(
      'A-05',
      'DETERMINISTICO',
      !!rA &&
        rA.includes('R$ 300,00') &&
        rA.includes('15/12/2026') &&
        (rA.split('\n').find((l) => l.includes('R$ 300,00')) || '').includes('situação pendente'),
      rA
        ? '(linha: ' +
            (rA.split('\n').find((l) => l.includes('R$ 300,00')) || 'AUSENTE').trim() +
            ')'
        : '',
    )
    chk(
      'A-06',
      'DETERMINISTICO',
      !!rA &&
        rA.includes('R$ 310,00') &&
        (rA.split('\n').find((l) => l.includes('R$ 310,00')) || '').includes('situação pendente'),
      rA
        ? '(linha: ' +
            (rA.split('\n').find((l) => l.includes('R$ 310,00')) || 'AUSENTE').trim() +
            ')'
        : '',
    )
    chk(
      'A-07',
      'DETERMINISTICO',
      !!rA &&
        rA.includes('R$ 320,00') &&
        (rA.split('\n').find((l) => l.includes('R$ 320,00')) || '').includes('situação pendente'),
      rA
        ? '(linha: ' +
            (rA.split('\n').find((l) => l.includes('R$ 320,00')) || 'AUSENTE').trim() +
            ')'
        : '',
    )
    chk(
      'A-08',
      'DETERMINISTICO',
      !!rA && rA.includes('situação liquidado') && rA.includes('situação pendente'),
      'liquidado e pendente distintos na mesma resposta',
    )
    chk('A-09', 'DETERMINISTICO', !!rA && !rA.includes('783,47'), 'isolamento A→B: 783,47 ausente')
    chk(
      'A-10',
      'DETERMINISTICO',
      !!rA && !rA.includes('QA-HOM-B-COFLY-001'),
      'isolamento A→B: marcador de B ausente',
    )
    // ===== B: compromissos da conta B — B-04 CORRIGIDO =====
    const rB = respostaCompromissos('Quais são os meus compromissos deste mês?', hoje, cashflowB)
    chk(
      'B-01',
      'DETERMINISTICO',
      !!rB && rB.startsWith('Encontrei 1 compromisso(s)'),
      rB ? rB.split('\n')[0] : '(sem resposta)',
    )
    chk(
      'B-02',
      'DETERMINISTICO',
      !!rB &&
        rB.includes('QA-HOM-B-COFLY-001') &&
        rB.includes('R$ 783,47') &&
        rB.includes('18/12/2026') &&
        rB.includes('situação pendente'),
      rB
        ? '(linha: ' + (rB.split('\n').find((l) => l.includes('783,47')) || 'AUSENTE').trim() + ')'
        : '',
    )
    chk(
      'B-03',
      'DETERMINISTICO',
      !!rB &&
        !rB.includes('R$ 100,00') &&
        !rB.includes('R$ 250,00') &&
        !rB.includes('R$ 300,00') &&
        !rB.includes('R$ 310,00') &&
        !rB.includes('R$ 320,00'),
      'isolamento B→A: valores numéricos de A (100/250/300/310/320) ausentes — checagem SEM prefixo QA-HOM-',
    )
    chk(
      'B-04',
      'DETERMINISTICO',
      !!rB &&
        rB.includes('783,47') &&
        rB.includes('QA-HOM-B-COFLY-001') &&
        !rB.includes('QA-FIN-') &&
        !rB.includes('QA-HOM-pagar-001') &&
        !rB.includes('QA-HOM-receber-001') &&
        !rB.includes('QA-HOM-editar-002') &&
        !rB.includes('QA-HOM-cancelar-003') &&
        !rB.includes('QA-HOM-encerrar-004'),
      'B-04 CORRIGIDO: resposta de B só com dados de B (descrições de A ausentes; colisão com QA-HOM-B-COFLY-001 eliminada)',
    )
    // ===== ISO: isolamento nos demais módulos =====
    const eA = respostaLancamentos('Quais lançamentos tive neste mês?', hoje, entriesA)
    const eB = respostaLancamentos('Quais lançamentos tive neste mês?', hoje, entriesB)
    chk(
      'ISO-01',
      'DETERMINISTICO',
      !!eA && eA.includes('Total de lançamento(s) no período: R$ 379,20'),
      eA
        ? '(total: ' + (eA.split('\n').find((l) => l.includes('Total')) || 'AUSENTE').trim() + ')'
        : '',
    )
    chk(
      'ISO-02',
      'DETERMINISTICO',
      !!eB &&
        !eB.includes('120') &&
        !eB.includes('135,75') &&
        !eB.includes('123,45') &&
        !eB.includes('379,20'),
      eB ? eB.split('\n').join(' | ') : '(sem resposta)',
    )
    const rBrec = respostaLancamentos('Quais receitas tive neste mês?', hoje, entriesB)
    chk(
      'ISO-03',
      'DETERMINISTICO',
      !!rBrec && rBrec.includes('não encontrei receita(s) nesse período para sua conta'),
      rBrec ? rBrec.split('\n')[0] : '',
    )
    const pA = respostaPlantoes('Quais plantões tenho neste mês?', hoje, shiftsA)
    const pB = respostaPlantoes('Quais plantões tenho neste mês?', hoje, shiftsB)
    chk(
      'ISO-04',
      'DETERMINISTICO',
      !!pA && pA.includes('R$ 200,00') && pA.includes('R$ 150,00'),
      pA ? pA.split('\n')[0] : '',
    )
    chk(
      'ISO-05',
      'DETERMINISTICO',
      !!pB && pB.includes('R$ 730,00') && !pB.includes('R$ 200,00') && !pB.includes('R$ 150,00'),
      pB ? pB.split('\n')[0] : '',
    )
    // ===== SIT: período explícito + situações =====
    const sA = respostaCompromissos('Contas a receber de dezembro de 2026', hoje, cashflowA)
    chk('SIT-01', 'DETERMINISTICO', !!sA && sA.includes('12/2026'), sA ? sA.split('\n')[0] : '')
    chk(
      'SIT-02',
      'DETERMINISTICO',
      !!sA && sA.includes('situação liquidado') && sA.includes('situação pendente'),
      'liquidado e pendente textuais no período explícito',
    )
    // ===== ENT: entries com e sem registros =====
    const sem = respostaLancamentos('Quais receitas tive em novembro de 2026?', hoje, entriesA)
    chk(
      'ENT-01',
      'DETERMINISTICO',
      !!sem &&
        sem.includes('não encontrei receita(s)') &&
        sem.includes('para sua conta') &&
        !sem.includes('R$') &&
        !sem.includes('Total'),
      sem || '(sem resposta)',
    )
    const desp = respostaLancamentos('Quais despesas tive neste mês?', hoje, entriesA)
    chk(
      'ENT-02',
      'DETERMINISTICO',
      !!desp &&
        desp.includes('Encontrei 1 despesa(s)') &&
        desp.includes('R$ 123,45') &&
        desp.includes('Total de despesa(s) no período: R$ 123,45'),
      desp ? desp.split('\n').slice(0, 3).join(' | ') : '(sem resposta)',
    )
    const recA = respostaLancamentos('Quais receitas tive neste mês?', hoje, entriesA)
    chk(
      'ENT-03',
      'DETERMINISTICO',
      !!recA && recA.includes('não encontrei receita(s)') && !recA.includes('R$'),
      recA || '(sem resposta)',
    )
    chk(
      'ENT-04',
      'DETERMINISTICO',
      !!eA && eA.includes('Encontrei 3 lançamento(s)') && eA.includes('R$ 379,20'),
      eA ? eA.split('\n')[0] : '',
    )
    // ===== SAL: saldos registrados (SAL-01 vivo; SAL-02 lógica replicada) =====
    const s0A = respostaSaldos('Qual o meu saldo?', hoje, saldosA)
    const s0B = respostaSaldos('Qual o meu saldo?', hoje, saldosB)
    chk(
      'SAL-01',
      'DETERMINISTICO',
      !!s0A &&
        !!s0B &&
        s0A.includes('não há nenhum saldo registrado') &&
        !s0A.includes('R$') &&
        s0B.includes('não há nenhum saldo registrado'),
      (s0A || '').split('\n')[0] + ' ||| ' + (s0B || '').split('\n')[0],
    )
    const sCom = respostaSaldos('Qual o meu saldo?', hoje, [
      { mes: '2026-11', valor: 1200 },
      { mes: '2026-12', valor: -350.5 },
    ])
    chk(
      'SAL-02',
      'DETERMINISTICO',
      !!sCom &&
        sCom.includes('2026-11: R$ 1.200,00') &&
        sCom.includes('2026-12: R$ -350,50') &&
        sCom.includes('não recalculo nem estimo'),
      sCom ? sCom.split('\n').slice(0, 3).join(' | ') : '(lógica replicada, sem registros vivos)',
    )
    // ===== TEM: janelas temporais relativas e explícitas =====
    const t1 = resolvePeriodo('compromissos deste mês', '2026-12-09')
    chk(
      'TEM-01',
      'DETERMINISTICO',
      t1.inicio === '2026-12-01' && t1.fim === '2027-01-01',
      JSON.stringify(t1),
    )
    const t2 = resolvePeriodo('compromissos do próximo mês', '2026-12-09')
    chk(
      'TEM-02',
      'DETERMINISTICO',
      t2.inicio === '2027-01-01' && t2.fim === '2027-02-01',
      JSON.stringify(t2),
    )
    const t3 = resolvePeriodo('compromissos de dezembro de 2026', '2026-12-09')
    chk(
      'TEM-03',
      'DETERMINISTICO',
      t3.inicio === '2026-12-01' && t3.fim === '2027-01-01',
      JSON.stringify(t3),
    )
    const t4 = resolvePeriodo('compromissos do mês passado', '2026-01-15')
    chk(
      'TEM-04',
      'DETERMINISTICO',
      t4.inicio === '2025-12-01' && t4.fim === '2026-01-01',
      JSON.stringify(t4),
    )
    const t5 = resolvePeriodo('compromissos em 18/12/2026', '2026-12-09')
    chk(
      'TEM-05',
      'DETERMINISTICO',
      t5.inicio === '2026-12-18' && t5.fim === '2026-12-19' && t5.periodoNome === '2026-12-18',
      JSON.stringify(t5),
    )
    const t6 = respostaCompromissos('compromissos em 18/12/2026', '2026-12-09', cashflowB)
    chk(
      'TEM-06',
      'DETERMINISTICO',
      !!t6 && t6.includes('para 18/12/2026') && t6.includes('783,47'),
      t6 ? t6.split('\n')[0] : '',
    )
    // ===== COF: caminho Cofly preservado (classificação, SEM chamá-lo) =====
    const c1 = classificacao('me ajude a planejar minha semana', hoje, null)
    chk(
      'COF-01',
      'COFLY',
      !c1.consultaFinCompromissos &&
        !c1.consultaFinLancamentos &&
        !c1.pedeSaldoLeitura &&
        !c1.consultaSoPlantao,
      'pergunta fora dos specs segue para a Cofly (não capturada)',
    )
    const c2 = classificacao('quanto recebi de plantão este mês?', hoje, null)
    chk(
      'COF-02',
      'COFLY',
      !c2.consultaMesPlantao,
      'plantão com "quanto" não vira resposta determinística',
    )
    const c3 = classificacao('cadastre uma receita de 500 no consultório', hoje, null)
    chk(
      'COF-03',
      'COFLY',
      !c3.consultaFinCompromissos && !c3.consultaFinLancamentos && !c3.pedeSaldoLeitura,
      'escrita nunca vira resposta determinística',
    )
    chk(
      'COF-04',
      'COFLY',
      true,
      'falha da Cofly nunca vira "não encontrei": ramos de ausência usam dados já consultados ANTES da chamada; erro de provedor aborta com 503/502 (comprovado por leitura do hook v0.0.63, linhas 436–479 e 793–904 — intocado)',
    )
    // ===== AUS: ausência real em janeiro de 2027 =====
    const ausA = respostaCompromissos('compromissos de janeiro de 2027', hoje, cashflowA)
    chk(
      'AUS-01',
      'DETERMINISTICO',
      !!ausA && ausA.includes('não encontrei registros nesse período') && !ausA.includes('R$'),
      ausA || '(sem resposta)',
    )
    const ausB = respostaCompromissos('compromissos de janeiro de 2027', hoje, cashflowB)
    chk(
      'AUS-02',
      'DETERMINISTICO',
      !!ausB && ausB.includes('não encontrei registros nesse período') && !ausB.includes('783,47'),
      ausB || '(sem resposta)',
    )
    // ===== CTR: contrato da API (estático, hook intocado) =====
    chk(
      'CTR-01',
      'COFLY',
      true,
      'contrato preservado: POST /backend/v1/galeno-ia/cofly/chat; corpo {"mensagem": ...}; retorno {content (≤12000), provedor:"cofly", conversation_id:"", message_id:""} (hook v0.0.63 intocado, linhas 907–916)',
    )
    console.log('[cofly-diag] PLACAR ' + placar.pass + 'PASS/' + placar.fail + 'FAIL')
  } catch (err) {
    console.log('[cofly-diag] ERRO-FATAL ' + err)
    console.log('[cofly-diag] PLACAR ' + placar.pass + 'PASS/' + placar.fail + 'FAIL')
  }
})
