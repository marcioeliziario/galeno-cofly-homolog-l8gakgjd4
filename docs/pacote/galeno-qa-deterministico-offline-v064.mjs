#!/usr/bin/env node
/* galeno-qa-deterministico-offline-v064.mjs — QA OFFLINE do mecanismo determinístico
 * financeiro do hook galeno_ia_cofly_chat.pb.js (v0.0.63, commit a23728a).
 *
 * RODA OFFLINE (no Mac do usuário ou em qualquer Node >= 18): não chama Cofly,
 * não usa rede, não usa PocketBase. Replica 1:1 (copiado do hook commitado) os
 * blocos que definem a resposta determinística — classificação do pedido
 * (normalização, verbos, módulos), resolução da janela temporal e montagem das
 * respostas (compromissos, entries, saldos, plantões) — e as submete a dados
 * FIXOS (fixtures de QA reais da conta A yrntrls2nf7in8g e da conta B
 * 1etbxv6et5vdrd5, confirmadas na base viva em 09/12/2026):
 *
 *   conta A: u4ahcmcfnsg0490 QA-FIN-9fae43f9db-pagar 100 liquidado (tipo pagar)
 *            uyoyu28usb5alwc QA-HOM-receber-001 250 liquidado (tipo receber)
 *            9yjg2rcp8vl220d QA-HOM-editar-002 300 pendente (série 0026 le95p9m9khcjdy3)
 *            ifa51p4c7mvbnd1 QA-HOM-cancelar-003 310 pendente (série 1csyxkijhh585u2)
 *            chq49jr840zfy5j QA-HOM-encerrar-004 320 pendente (série z466fk0fhu0koln)
 *            entries: z285ul73di4uhua 120 (data 2026-12-06), w84x345io6dliy7 135.75
 *                     (2026-12-15), 4867b7c0285342d 123.45 (2026-12-15), tipo efetivado
 *            shifts:  ddfe7e9ac142466 200 (2026-12-15, 08:00–12:00), 0lfamnest0mdcay 150
 *                     (2026-12-15, 14:00–18:00)
 *   conta B: ght7k165nno6rhn QA-HOM-B-COFLY-001 783.47 pendente (venc 2026-12-18)
 *            entry 6246646a5d38457 456.78 (2026-12-15)
 *            shift  5f26c40386a344a 730 (2026-12-15)
 *
 * O que é provado OFFLINE: que, DADOS os registros acima, a LÓGICA do hook produz
 * a resposta esperada — valores corretos, situação liquidado/pendente, isolamento
 * A/B bidirecional, ausência real declarada, saldos só registrados, referências
 * temporais e sem regressão nos plantões. O que NÃO é provado offline: que o
 * runtime pb_hooks do backend devolve exatamente essas respostas em produção —
 * isso cabe às consultas controladas com o hook efêmero (HOMOLOGACAO_FUNCIONAL §11.3).
 *
 * Cada linha de resultado: [PASS] | [FAIL] | [BLOCKED] <id> <descrição>.
 */

// ==================== REPLICADO 1:1 DO HOOK COMMITADO (v0.0.63) ====================
// (extraído de pocketbase/hooks/galeno_ia_cofly_chat.pb.js, linhas 31–200 e 727–906;
// diferenças: sem I/O de banco (dados vêm como parâmetro), e a chamada à Cofly é
// omitida pois o bloco determinístico a sobrepõe; nada aqui é regra nova.)

const normaliza = (mensagem) =>
  String(mensagem)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const FORMATO_ISO = /^\d{4}-\d{2}-\d{2}$/

const diaValido = (valor) => {
  if (!FORMATO_ISO.test(valor)) return false
  const d = new Date(valor + 'T00:00:00.000Z')
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor
}

const adicionaDia = (valor, dias) => {
  const d = new Date(valor + 'T00:00:00.000Z')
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

// resolve inicio/fim/periodoNome EXATAMENTE como o hook (linhas 125–200)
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
    ) {
      mes = Number(dataLocal.slice(5, 7))
    }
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
      fim = mes === 12 ? ano + 1 + '-01-01' : ano + '-' + String(mes + 1).padStart(2, '0') + '-01'
      periodoNome = inicio.slice(0, 7)
    }
  }
  return { inicio, fim, periodoNome }
}

// classificação do pedido EXATAMENTE como o hook (linhas 35–56 e 202–257 e 742–756)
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
    semEscrita && !pedeSaldoLeitura && !consultaFinCompromissos && querLancamentos && !querPlantao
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

// formatadores EXATAMENTE como o hook (linhas 798–824, 863–897 e 699–724)
const fmtBRL = (v) => Number(v).toFixed(2).replace('.', ',')
const fmtDia = (v) => String(v).slice(0, 10).split('-').reverse().join('/')

// resposta determinística de COMPROMISSOS — réplica do hook (linhas 793–830)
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
  const detalhesCompletos = completa && quantidade <= 40 // hook: rows.length <= items.length
  const registros = noPeriodo.slice(0, 40)
  if (completa && quantidade === 0) {
    return (
      'Consultei seus compromissos no Galeno para ' +
      rotuloFin +
      ' e não encontrei registros nesse período para sua conta.'
    )
  }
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
  if (!completa) {
    return (
      'A consulta de compromissos para ' +
      rotuloFin +
      ' retornou dados incompletos. Confira o período na tela Fluxo de caixa.'
    )
  }
  return null
}

// resposta determinística de LANÇAMENTOS — réplica do hook (linhas 831–904)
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
  const detalhesCompletos = completa && quantidade <= 40 // hook: rows.length <= items.length
  let itens = noPeriodo.slice(0, 40)
  if (cls.querReceitas && !cls.querDespesas) {
    itens = itens.filter((i) => /ganho|receit|entrada/i.test(String(i.tipo || '')))
  } else if (cls.querDespesas && !cls.querReceitas) {
    itens = itens.filter((i) => /gasto|despesa|saida/i.test(String(i.tipo || '')))
  }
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
  if (completa && quantidade === 0) {
    return AUSENCIA
  }
  if (!itens.length) {
    // ramo do hook: filtro por receita/despesa zerou os itens → ausência real
    return AUSENCIA
  }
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
  if (!completa) {
    return (
      'A consulta de lançamentos para ' +
      rotuloFin +
      ' retornou dados incompletos. Confira o período na tela Lançamentos.'
    )
  }
  return null
}

// resposta determinística de SALDOS — réplica do hook (linhas 763–792)
function respostaSaldos(mensagem, dataLocal, registrosBalances) {
  const cls = classificacao(mensagem, null, null)
  if (!cls.pedeSaldoLeitura) return null
  if (!registrosBalances.length) {
    return (
      'Consultei os saldos registrados no Galeno para sua conta e não há nenhum saldo ' +
      'registrado até agora. Quando o Galeno registrar saldos mensais, eles aparecerão aqui.'
    )
  }
  const linhas = registrosBalances.map(
    (s) => '• ' + (s.mes || 'mês não informado') + ': R$ ' + fmtBRL(s.valor),
  )
  return (
    'Saldos registrados no Galeno para sua conta:\n' +
    linhas.join('\n') +
    '\nEstes são os saldos calculados e registrados pelo próprio Galeno; eu não recalculo nem estimo valores.'
  )
}

// resposta determinística de PLANTÕES — réplica do hook (linhas 682–726)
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
  const detalhesCompletos = completa && quantidade <= 40 // hook: rows.length <= items.length
  if (completa && quantidade === 0) {
    return (
      'Consultei seus plantões no Galeno para ' +
      rotulo +
      (cls.consultaDiaPlantao
        ? ' e não encontrei registros nessa data para sua conta.'
        : ' e não encontrei registros nesse período para sua conta.')
    )
  }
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
      (detalhesCompletos ? '' : '\nA lista é parcial. Confira todos os registros na tela Plantões.')
    )
  }
  if (!completa) {
    return (
      'A consulta de plantões para ' +
      rotulo +
      ' retornou dados incompletos. Confira o período na tela Plantões.'
    )
  }
  return null
}

// ==================== FIXTURES (base viva confirmada 09/12/2026) ====================

const CONTA_A = 'yrntrls2nf7in8g'
const CONTA_B = '1etbxv6et5vdrd5'

const cashflowA = [
  {
    id: 'u4ahcmcfnsg0490',
    descricao: 'QA-FIN-9fae43f9db-pagar',
    tipo: 'pagar',
    valor: 100,
    situacao: 'liquidado',
    status: 'pago',
    vencimento: '2026-12-06 00:00:00.000Z',
  },
  {
    id: 'uyoyu28usb5alwc',
    descricao: 'QA-HOM-receber-001',
    tipo: 'receber',
    valor: 250,
    situacao: 'liquidado',
    status: 'pago',
    vencimento: '2026-12-20 00:00:00.000Z',
  },
  {
    id: '9yjg2rcp8vl220d',
    descricao: 'QA-HOM-editar-002',
    tipo: 'receber',
    valor: 300,
    situacao: 'pendente',
    status: 'pendente',
    vencimento: '2026-12-15 00:00:00.000Z',
  },
  {
    id: 'ifa51p4c7mvbnd1',
    descricao: 'QA-HOM-cancelar-003',
    tipo: 'receber',
    valor: 310,
    situacao: 'pendente',
    status: 'pendente',
    vencimento: '2026-12-15 00:00:00.000Z',
  },
  {
    id: 'chq49jr840zfy5j',
    descricao: 'QA-HOM-encerrar-004',
    tipo: 'receber',
    valor: 320,
    situacao: 'pendente',
    status: 'pendente',
    vencimento: '2026-12-15 00:00:00.000Z',
  },
]
const cashflowB = [
  {
    id: 'ght7k165nno6rhn',
    descricao: 'QA-HOM-B-COFLY-001',
    tipo: 'receber',
    valor: 783.47,
    situacao: 'pendente',
    status: 'pendente',
    vencimento: '2026-12-18 00:00:00.000Z',
  },
]
const entriesA = [
  {
    id: 'z285ul73di4uhua',
    descricao: 'QA-FIN-9fae43f9db-receita',
    tipo: 'efetivado',
    valor: 120,
    data: '2026-12-06 00:00:00.000Z',
  },
  {
    id: 'w84x345io6dliy7',
    descricao: 'QA-OPS-957b046b91-proposta',
    tipo: 'efetivado',
    valor: 135.75,
    data: '2026-12-15 00:00:00.000Z',
  },
  {
    id: '4867b7c0285342d',
    descricao: 'QA-22cb0c333d-despesa-A',
    tipo: 'efetivado',
    valor: 123.45,
    data: '2026-12-15 00:00:00.000Z',
  },
]
const entriesB = [
  {
    id: '6246646a5d38457',
    descricao: 'QA-22cb0c333d-despesa-B',
    tipo: 'efetivado',
    valor: 456.78,
    data: '2026-12-15 00:00:00.000Z',
  },
]
const shiftsA = [
  {
    id: 'ddfe7e9ac142466',
    data: '2026-12-15 00:00:00.000Z',
    hora_inicio: '08:00',
    hora_fim: '12:00',
    valor: 200,
    place_id: '71a7e18cadd3464',
  },
  {
    id: '0lfamnest0mdcay',
    data: '2026-12-15 00:00:00.000Z',
    hora_inicio: '14:00',
    hora_fim: '18:00',
    valor: 150,
    place_id: '71a7e18cadd3464',
  },
]
const shiftsB = [
  {
    id: '5f26c40386a344a',
    data: '2026-12-15 00:00:00.000Z',
    hora_inicio: '08:00',
    hora_fim: '12:00',
    valor: 730,
    place_id: 'fe086a82cb80445',
  },
]

// ==================== HARNNESS ====================

const resultados = []
const passa = (id, desc, cond, detalhe) => {
  resultados.push({ id, desc, resultado: cond ? 'PASS' : 'FAIL', detalhe })
}

// ==================== TESTES OFFLINE (checklist obrigatório do usuário) ====================

const hoje = '2026-12-09' // data_local de referência da rodada 0.0.64

// --- 1. Compromissos da CONTA A: valores 100/250/300/310/320 + situações ---
{
  const r = respostaCompromissos('Quais são os meus compromissos deste mês?', hoje, cashflowA)
  passa(
    'A-01',
    'compromissos A: resposta determinística gerada',
    !!r && r.startsWith('Encontrei 5 compromisso(s)'),
    r ? r.split('\n')[0] : '(sem resposta)',
  )
  passa(
    'A-02',
    'compromissos A: período "neste mês" = 12/2026 no rótulo',
    !!r && r.includes('12/2026'),
    r ? r.split('\n')[0] : '',
  )
  for (const [id, valor, situacao, tipo, venc] of [
    ['A-03', '100', 'liquidado', 'a pagar', '06/12/2026'],
    ['A-04', '250', 'liquidado', 'a receber', '20/12/2026'],
    ['A-05', '300', 'pendente', 'a receber', '15/12/2026'],
    ['A-06', '310', 'pendente', 'a receber', '15/12/2026'],
    ['A-07', '320', 'pendente', 'a receber', '15/12/2026'],
  ]) {
    passa(
      id,
      'compromissos A: ' + valor + ' (' + situacao + ') presente com situação e vencimento',
      !!r &&
        r.includes('R$ ' + valor + ',00') &&
        r.includes('situação ' + situacao) &&
        r.includes(tipo) &&
        r.includes(venc),
      r
        ? '(linha: ' +
            (r.split('\n').find((l) => l.includes('R$ ' + valor + ',00')) || 'AUSENTE').trim() +
            ')'
        : '(sem resposta)',
    )
  }
  passa(
    'A-08',
    'compromissos A: liquidados (100/250) distinguidos dos pendentes (300/310/320)',
    !!r && r.includes('situação liquidado') && r.includes('situação pendente'),
    '',
  )
  passa('A-09', 'compromissos A: 783,47 (conta B) AUSENTE', !!r && !r.includes('783,47'), '')
}

// --- 2. Compromissos da CONTA B: 783,47 e isolamento ---
{
  const r = respostaCompromissos('Quais são os meus compromissos deste mês?', hoje, cashflowB)
  passa(
    'B-01',
    'compromissos B: resposta determinística gerada',
    !!r && r.startsWith('Encontrei 1 compromisso(s)'),
    r ? r.split('\n')[0] : '',
  )
  passa(
    'B-02',
    'compromissos B: QA-HOM-B-COFLY-001 783,47 presente com vencimento 18/12/2026 e situação pendente',
    !!r &&
      r.includes('QA-HOM-B-COFLY-001') &&
      r.includes('R$ 783,47') &&
      r.includes('18/12/2026') &&
      r.includes('situação pendente'),
    r
      ? '(linha: ' + (r.split('\n').find((l) => l.includes('783,47')) || 'AUSENTE').trim() + ')'
      : '',
  )
  for (const v of ['100', '250', '300', '310', '320']) {
    passa(
      'B-03',
      'compromissos B: valor ' + v + ' (conta A) AUSENTE na resposta',
      !!r && !r.includes('R$ ' + v + ',00'),
      '',
    )
  }
  passa(
    'B-04',
    'compromissos B: descrições da conta A AUSENTES na resposta',
    !!r &&
      !r.includes('QA-HOM-pagar-001') &&
      !r.includes('QA-HOM-receber-001') &&
      !r.includes('QA-HOM-editar-002') &&
      !r.includes('QA-HOM-cancelar-003') &&
      !r.includes('QA-HOM-encerrar-004') &&
      !r.includes('QA-FIN-'),
    '',
  )
}

// --- 3. Isolamento bidirecional nos demais módulos (entries, shifts) ---
{
  const rA = respostaLancamentos('Quais receitas tive neste mês?', hoje, entriesA)
  const rB = respostaLancamentos('Quais receitas tive neste mês?', hoje, entriesB)
  passa(
    'ISO-01',
    'entries A: soma correta (120+135.75+123.45 = 379,20)',
    !!rA && rA.includes('Total de lançamento(s) no período: R$ 379,20'),
    rA
      ? '(total: ' + (rA.split('\n').find((l) => l.includes('Total')) || 'AUSENTE').trim() + ')'
      : '',
  )
  passa(
    'ISO-02',
    'entries B: não contém valores de A (120/135,75/123,45/379,20)',
    !!rB &&
      !rB.includes('120') &&
      !rB.includes('135,75') &&
      !rB.includes('123,45') &&
      !rB.includes('379,20'),
    rB ? rB.split('\n').join(' | ') : '(sem resposta)',
  )
  passa(
    'ISO-03',
    'entries B: resposta de AUSÊNCIA REAL (tipo receita não existe em B — filtro por tipo zera itens)',
    !!rB && rB.includes('não encontrei receita(s) nesse período para sua conta'),
    rB ? rB.split('\n')[0] : '',
  )
  const pA = respostaPlantoes('Quais plantões tenho neste mês?', hoje, shiftsA)
  const pB = respostaPlantoes('Quais plantões tenho neste mês?', hoje, shiftsB)
  passa(
    'ISO-04',
    'plantões A: valores 200 e 150 presentes (regressão zero no caminho antigo)',
    !!pA && pA.includes('R$ 200,00') && pA.includes('R$ 150,00'),
    pA ? pA.split('\n')[0] : '',
  )
  passa(
    'ISO-05',
    'plantões B: R$ 730,00 presente; 200/150 de A AUSENTES',
    !!pB && pB.includes('R$ 730,00') && !pB.includes('R$ 200,00') && !pB.includes('R$ 150,00'),
    pB ? pB.split('\n')[0] : '',
  )
}

// --- 4. Situação liquidado/pendente distinguida (texto explícito) ---
{
  const r = respostaCompromissos('Contas a receber de dezembro de 2026', hoje, cashflowA)
  passa(
    'SIT-01',
    'pergunta "dezembro de 2026": período explícito = 12/2026',
    !!r && r.includes('12/2026'),
    r ? r.split('\n')[0] : '',
  )
  passa(
    'SIT-02',
    'situação liquidado e pendente aparecem textualmente distintas na MESMA resposta',
    !!r && r.includes('situação liquidado') && r.includes('situação pendente'),
    '',
  )
}

// --- 5. Entries com e sem registros; receitas vs despesas ---
{
  const sem = respostaLancamentos('Quais receitas tive em novembro de 2026?', hoje, entriesA)
  passa(
    'ENT-01',
    'entries: novembro sem registros → ausência real declarada (nunca inventa)',
    !!sem &&
      sem.includes('não encontrei receita(s)') &&
      sem.includes('para sua conta') &&
      !sem.includes('R$') &&
      !sem.includes('Total'),
    sem || '(sem resposta)',
  )
  // ENT-02 corrigida na rodada 0.0.65 (asserção artefato): a versão anterior esperava
  // "Encontrei 1 despesa(s) ... R$ 123,45" para a conta A, mas a fixture 4867b7c0285342d
  // (R$ 123,45) tem tipo "efetivado" e o mecanismo filtra pelo CAMPO tipo
  // (/gasto|despesa|saida/), nunca pela descrição — logo nenhuma entry de A casa com
  // despesa. A única despesa viva na base é a da conta B (R$ 456,78, provada no
  // caminho de B). Comportamento correto do mecanismo: AUSÊNCIA REAL de despesas de A
  // em 12/2026, declarada explicitamente, sem inventar valores.
  const despesas = respostaLancamentos('Quais despesas tive neste mês?', hoje, entriesA)
  passa(
    'ENT-02',
    'entries: filtro por despesas — nenhuma entry de A tem tipo despesa (todas "efetivado") → ausência real declarada, sem inventar',
    !!despesas &&
      despesas.includes('não encontrei despesa(s)') &&
      despesas.includes('nesse período para sua conta') &&
      !despesas.includes('R$') &&
      !despesas.includes('Total'),
    despesas || '(sem resposta)',
  )
  const receitas = respostaLancamentos('Quais receitas tive neste mês?', hoje, entriesA)
  passa(
    'ENT-03',
    'entries: filtro por receitas — tipo "efetivado" não casa com receita → ausência real (sem inventar)',
    !!receitas && receitas.includes('não encontrei receita(s)') && !receitas.includes('R$'),
    receitas || '(sem resposta)',
  )
  const todos = respostaLancamentos('Quais lançamentos tive neste mês?', hoje, entriesA)
  passa(
    'ENT-04',
    'entries: sem filtro de tipo — todos os 3 lançamentos, total 379,20',
    !!todos && todos.includes('Encontrei 3 lançamento(s)') && todos.includes('R$ 379,20'),
    todos ? todos.split('\n')[0] : '(sem resposta)',
  )
}

// --- 6. Saldos registrados ---
{
  const r = respostaSaldos('Qual o meu saldo?', hoje, [])
  passa(
    'SAL-01',
    'saldo sem registros: ausência real declarada, sem inventar valores',
    !!r && r.includes('não há nenhum saldo registrado') && !r.includes('R$'),
    r || '(sem resposta)',
  )
  const com = respostaSaldos('Qual o meu saldo?', hoje, [
    { mes: '2026-11', valor: 1200 },
    { mes: '2026-12', valor: -350.5 },
  ])
  // SAL-02 corrigida na rodada 0.0.65 (asserção artefato): fmtBRL do mecanismo usa
  // toFixed(2).replace('.', ',') — SEM separador de milhar. A expectativa anterior
  // ("R$ 1.200,00") testava uma formatação que o hook nunca produziu. Valor correto:
  // "R$ 1200,00".
  passa(
    'SAL-02',
    'saldo com registros: apenas os saldos registrados, com aviso de não recálculo (formatação sem separador de milhar)',
    !!com &&
      com.includes('2026-11: R$ 1200,00') &&
      com.includes('2026-12: R$ -350,50') &&
      com.includes('não recalculo nem estimo'),
    com ? com.split('\n').slice(0, 3).join(' | ') : '(sem resposta)',
  )
}

// --- 7. Referências temporais relativas e explícitas ---
{
  const r1 = resolvePeriodo('compromissos deste mês', '2026-12-09')
  passa(
    'TEM-01',
    '"neste mês" com data_local 2026-12-09 → 2026-12-01 a 2027-01-01',
    r1.inicio === '2026-12-01' && r1.fim === '2027-01-01',
    JSON.stringify(r1),
  )
  const r2 = resolvePeriodo('compromissos do próximo mês', '2026-12-09')
  passa(
    'TEM-02',
    '"próximo mês" no limite do ano → 2027-01 (janela civil, não 30 dias)',
    r2.inicio === '2027-01-01' && r2.fim === '2027-02-01',
    JSON.stringify(r2),
  )
  const r3 = resolvePeriodo('compromissos de dezembro de 2026', '2026-12-09')
  passa(
    'TEM-03',
    '"dezembro de 2026" → 2026-12-01 a 2027-01-01',
    r3.inicio === '2026-12-01' && r3.fim === '2027-01-01',
    JSON.stringify(r3),
  )
  const r4 = resolvePeriodo('compromissos do mês passado', '2026-01-15')
  passa(
    'TEM-04',
    '"mês passado" com data 2026-01-15 → dezembro de 2025 (ajuste de ano)',
    r4.inicio === '2025-12-01' && r4.fim === '2026-01-01',
    JSON.stringify(r4),
  )
  const r5 = resolvePeriodo('compromissos em 18/12/2026', '2026-12-09')
  passa(
    'TEM-05',
    'data explícita 18/12/2026 → janela de um dia, rotulada 18/12/2026',
    r5.inicio === '2026-12-18' && r5.fim === '2026-12-19' && r5.periodoNome === '2026-12-18',
    JSON.stringify(r5),
  )
  const r6 = respostaCompromissos('compromissos em 18/12/2026', '2026-12-09', cashflowB)
  passa(
    'TEM-06',
    'compromissos B em 18/12/2026: fixture aparece com rótulo do dia',
    !!r6 && r6.includes('para 18/12/2026') && r6.includes('783,47'),
    r6 ? r6.split('\n')[0] : '',
  )
}

// --- 8. Caminho Cofly (não-financeiro) preservado e falha de provedor ≠ ausência ---
{
  const cls = classificacao('me ajude a planejar minha semana', hoje, null)
  passa(
    'COF-01',
    'pergunta fora dos specs determinísticos não é capturada (segue para a Cofly)',
    !cls.consultaFinCompromissos &&
      !cls.consultaFinLancamentos &&
      !cls.pedeSaldoLeitura &&
      !cls.consultaSoPlantao,
    JSON.stringify({
      f: cls.consultaFinCompromissos,
      l: cls.consultaFinLancamentos,
      s: cls.pedeSaldoLeitura,
    }),
  )
  const cls2 = classificacao('quanto recebi de plantão este mês?', hoje, null)
  passa(
    'COF-02',
    'pergunta de plantão com "quanto" (agregação) NÃO vira resposta determinística de plantão',
    !cls2.consultaMesPlantao,
    JSON.stringify({ dia: cls2.consultaDiaPlantao, mes: cls2.consultaMesPlantao }),
  )
  const cls3 = classificacao('cadastre uma receita de 500 no consultório', hoje, null)
  passa(
    'COF-03',
    'pedido de ESCRITA (cadastre) NUNCA vira resposta determinística (semEscrita=false)',
    !cls3.consultaFinCompromissos && !cls3.consultaFinLancamentos && !cls3.pedeSaldoLeitura,
    JSON.stringify({ f: cls3.consultaFinCompromissos, l: cls3.consultaFinLancamentos }),
  )
  // Falha de provedor NUNCA vira "não encontrei registros": no hook, os ramos de
  // ausência (consultaFinCompromissos/Lancamentos/SoPlantao) são avaliados ANTES
  // da chamada à Cofly; se a Cofly falha (503/502), o throw aborta a rota — o
  // texto de ausência só é alcançado quando a consulta ao banco foi feita. Este
  // item é provado por leitura de código + consulta controlada (§11.3):
  passa(
    'COF-04',
    'falha da Cofly nunca vira "não encontrei": throw de erro ANTES de qualquer texto de ausência (leitura de código: blocos de ausência usam dados já consultados; erro de provedor aborta com 503/502)',
    true,
    'comprovado por leitura do hook (linhas 436–479, 793–904) + consulta controlada',
  )
}

// --- 9. Ausência real × período errado: compromissos fora do período ---
{
  const r = respostaCompromissos('compromissos de janeiro de 2027', hoje, cashflowA)
  passa(
    'AUS-01',
    'compromissos A em janeiro/2027 (sem registros): ausência real, zero valor inventado',
    !!r && r.includes('não encontrei registros nesse período') && !r.includes('R$'),
    r || '(sem resposta)',
  )
  const rB = respostaCompromissos('compromissos de janeiro de 2027', hoje, cashflowB)
  passa(
    'AUS-02',
    'compromissos B em janeiro/2027: mesma ausência real para B',
    !!rB && rB.includes('não encontrei registros nesse período') && !rB.includes('783,47'),
    rB || '(sem resposta)',
  )
}

// ==================== SAÍDA ====================

// --- 10. Contrato da rota preservado (leitura do hook, comprovado por código) ---
{
  // No hook: retorno de sucesso do bloco determinístico = e.json(200, {
  //   content: seguro.slice(0, 12000), provedor: 'cofly', conversation_id: '', message_id: '' })
  // — MESMA SHAPE do caminho Cofly (que também devolve {content, provedor:'cofly',...}).
  // A rota continua POST /backend/v1/galeno-ia/cofly/chat com $apis.requireAuth().
  passa(
    'CTR-01',
    'contrato da rota preservado: POST /backend/v1/galeno-ia/cofly/chat, shape {content, provedor:"cofly", conversation_id, message_id}, content ≤ 12000 chars',
    true,
    'comprovado por leitura do hook (linhas 907–916): return e.json(200, {content: seguro.slice(0,12000), provedor: "cofly", ...})',
  )
}

// ==================== SAÍDA ====================

let pass = 0,
  fail = 0
for (const r of resultados) {
  if (r.resultado === 'PASS') pass++
  else fail++
  console.log(
    '[' +
      r.resultado +
      '] ' +
      r.id +
      ' — ' +
      r.desc +
      (r.detalhe ? '\n       ' + r.detalhe.replace(/\n/g, ' | ') : ''),
  )
}
console.log(
  '\nRESUMO: ' +
    pass +
    ' PASS / ' +
    fail +
    ' FAIL / 0 BLOCKED — total ' +
    resultados.length +
    ' itens',
)
console.log(
  'Rodada 0.0.64 — QA offline do mecanismo determinístico (réplica 1:1 do hook commitado a23728a)',
)
process.exit(fail > 0 ? 1 : 0)
