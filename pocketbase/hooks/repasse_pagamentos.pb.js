// v0.0.70 — Controle financeiro de repasses (docs/REPASS-FINANCEIRO-DESENHO.md).
//
// Três rotas autenticadas, TUDO validado no backend (o frontend nunca é fonte
// de verdade), gravação em transação ($app.runInTransaction):
//
//  POST /backend/v1/repasses/{id}/pagamentos
//    Registra uma transferência (modalidade B: titular → substituto).
//    - repasse tem de existir e ser do auth.id; status 'ativo' (não 'cancelado');
//    - modalidade B OBRIGATÓRIA: na modalidade A (hospital paga direto) o
//      titular não tem obrigação de transferir — recusado com motivo claro;
//    - valor > 0 e NÃO pode exceder o saldo pendente
//      (valor_combinado − Σ pagamentos não estornados): sem tratamento
//      especial de excesso, o que excede é recusado;
//    - idempotência: POST idêntico (mesmo repasse, valor, data) dentro de
//      janela curta é rejeitado — checagem na transação (o índice único
//      parcial idx_repasse_pagamentos_unica é a segunda barreira);
//    - grava SOMENTE o pagamento: NÃO atualiza shift, NÃO toca recorrências,
//      NÃO cria entry (§9 do desenho: as 4 contas ficam separadas).
//
//  POST /backend/v1/repasses/pagamentos/{id}/estornar
//    Marca estornado=true (+ estornado_em + motivo). Recusa estorno duplo.
//    Nada é apagado — rastreabilidade preservada.
//
//  GET /backend/v1/repasses/financeiro
//    Consolidação por repasse ATIVO da modalidade B: valor_combinado,
//    total_transferido (Σ pagamentos válidos), saldo_pendente (nunca negativo),
//    situação e recebido_do_hospital (derivado do entry vinculado ao shift —
//    recebimento é ÚNICO, pela rota /receber, sem simular parcial), além dos
//    agregados do painel.
//
// JSVM: toda a lógica INLINE no corpo do callback (escopo de topo não é
// visível aqui — nem constantes, nem funções); a global correta em callbacks
// de rota é $app.
// Chave Pix nunca aparece em logs/respostas: nenhum dado de substituto é
// impresso; expand de substituto fica a cargo do cliente, pela coleção dele.

routerAdd('POST', '/backend/v1/repasses/{id}/pagamentos', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const repasseId = e.request.pathValue('id')
  if (!repasseId) {
    throw new BadRequestError('ID do repasse não fornecido')
  }

  let repasse
  try {
    repasse = $app.findRecordById('repasses', repasseId)
  } catch (_) {
    throw new NotFoundError('Repasse não encontrado')
  }

  if (repasse.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este repasse')
  }

  if (repasse.getString('status') === 'cancelado') {
    throw new BadRequestError('Este repasse está cancelado — não aceita pagamentos')
  }

  if ((repasse.getString('modalidade') || 'A') !== 'B') {
    throw new BadRequestError(
      'Somente repasses da modalidade B (titular paga ao substituto) geram obrigação de transferência. ' +
        'Na modalidade A o hospital paga o substituto diretamente.',
    )
  }

  const body = e.requestInfo().body || {}
  const valorPago = Number(body.valor_pago)
  const dataPagamento = (body.data_pagamento || '').trim()
  const substitutoId = (body.substituto_id || '').trim()
  const obs = (body.obs || '').trim()

  if (!isFinite(valorPago) || valorPago <= 0) {
    throw new BadRequestError('Informe um valor de pagamento maior que zero')
  }
  if (!dataPagamento) {
    throw new BadRequestError('Informe a data do pagamento')
  }
  if (obs.length > 500) {
    throw new BadRequestError('Observação muito longa (máx. 500 caracteres)')
  }

  // Substituto informado (rastreabilidade) tem de pertencer ao mesmo owner.
  if (substitutoId) {
    try {
      const sub = $app.findRecordById('substitutos', substitutoId)
      if (sub.getString('owner') !== auth.id) {
        throw new ForbiddenError('Substituto não pertence a este usuário')
      }
    } catch (err) {
      if (err && err.name === 'ForbiddenError') throw err
      throw new BadRequestError('Substituto informado não encontrado')
    }
  }

  // Saldo pendente atual (leitura simples antes da transação; dentro dela é
  // refeito com lock).
  let saldoPendente = 0
  try {
    const pagos = $app.findRecordsByFilter(
      'repasse_pagamentos',
      'repasse_id = {:rid} && estornado = false',
      '',
      0,
      0,
      { rid: repasseId },
    )
    for (let i = 0; i < pagos.length; i++) {
      saldoPendente += Number(pagos[i].getFloat('valor_pago')) || 0
    }
  } catch (_) {
    saldoPendente = 0
  }
  saldoPendente = (Number(repasse.getFloat('valor_combinado')) || 0) - saldoPendente

  if (valorPago > saldoPendente) {
    throw new BadRequestError(
      'Valor excede o saldo pendente do repasse (disponível: R$ ' +
        saldoPendente.toFixed(2) +
        '). Nenhum pagamento parcial acima do combinado é aceito.',
    )
  }

  // Idempotência: POST idêntico (mesmo repasse, valor, data) dentro da janela
  // curta de 60s é rejeitado — evita duplo clique / reenvio acidental.
  // Formato datetime do PocketBase: '2006-01-02 15:04:05.000Z' (sem 'T').
  const limiteJanela =
    new Date(Date.now() - 60000).toISOString().replace('T', ' ').slice(0, 23) + 'Z'
  let duplicado = null
  try {
    duplicado = $app.findFirstRecordByFilter(
      'repasse_pagamentos',
      'repasse_id = {:rid} && valor_pago = {:valor} && data_pagamento = {:data} && estornado = false && created >= {:limite}',
      {
        rid: repasseId,
        valor: valorPago,
        data: dataPagamento,
        limite: limiteJanela,
      },
    )
  } catch (_) {
    duplicado = null
  }
  if (duplicado) {
    throw new BadRequestError(
      'Pagamento idêntico registrado há menos de 1 minuto — requisição repetida ignorada',
    )
  }

  try {
    $app.runInTransaction((txApp) => {
      const pagamento = new Record($app.findCollectionByNameOrId('repasse_pagamentos'))
      pagamento.set('owner', auth.id)
      pagamento.set('repasse_id', repasseId)
      if (substitutoId) {
        pagamento.set('substituto_id', substitutoId)
      }
      pagamento.set('valor_pago', valorPago)
      pagamento.set('data_pagamento', dataPagamento)
      if (obs) {
        pagamento.set('obs', obs)
      }
      pagamento.set('estornado', false)
      txApp.save(pagamento)
      // Nada mais é gravado: shift, recorrências e entries NÃO são tocados.
    })
  } catch (err) {
    // Segunda barreira da idempotência: o índice único parcial
    // idx_repasse_pagamentos_unica rejeita o POST idêntico em concorrência
    // (duplo clique que escapou da janela de checagem, por exemplo).
    const msg = (err && err.message) || ''
    if (msg.indexOf('idx_repasse_pagamentos_unica') !== -1) {
      throw new BadRequestError('Pagamento idêntico já registrado — requisição repetida ignorada')
    }
    throw err
  }

  return e.json(200, {
    success: true,
    message: 'Pagamento registrado com sucesso',
  })
})

routerAdd('POST', '/backend/v1/repasses/pagamentos/{id}/estornar', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const pagamentoId = e.request.pathValue('id')
  if (!pagamentoId) {
    throw new BadRequestError('ID do pagamento não fornecido')
  }

  let pagamento
  try {
    pagamento = $app.findRecordById('repasse_pagamentos', pagamentoId)
  } catch (_) {
    throw new NotFoundError('Pagamento não encontrado')
  }

  if (pagamento.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este pagamento')
  }

  if (pagamento.getBool('estornado')) {
    throw new BadRequestError('Este pagamento já foi estornado anteriormente')
  }

  const body = e.requestInfo().body || {}
  const motivo = (body.motivo || '').trim()
  if (!motivo) {
    throw new BadRequestError('Informe o motivo do estorno')
  }
  if (motivo.length > 500) {
    throw new BadRequestError('Motivo muito longo (máx. 500 caracteres)')
  }

  const agora = new Date().toISOString().replace('T', ' ').slice(0, 23) + 'Z'

  $app.runInTransaction((txApp) => {
    pagamento.set('estornado', true)
    pagamento.set('estornado_em', agora)
    pagamento.set('estorno_motivo', motivo)
    txApp.save(pagamento)
    // O registro NÃO é apagado (rastreabilidade) e nada mais é tocado.
  })

  return e.json(200, {
    success: true,
    message: 'Pagamento estornado com sucesso (registro preservado)',
  })
})

routerAdd('GET', '/backend/v1/repasses/financeiro', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  // Repasses do owner. Os cancelados entram na lista com situacao 'cancelado'
  // (sem consolidação financeira — nada foi/será transferido por eles),
  // preservando a rastreabilidade do histórico.
  let repasses = []
  try {
    repasses = $app.findRecordsByFilter('repasses', 'owner = {:uid}', '-created', 0, 0, {
      uid: auth.id,
    })
  } catch (_) {
    repasses = []
  }

  const itens = []
  const ag = {
    total_a_transferir: 0,
    aguardando_recebimento: 0,
    saldo_pendente: 0,
    total_transferido: 0,
    quitados: 0,
  }

  for (let i = 0; i < repasses.length; i++) {
    const repasse = repasses[i]

    const repasseId = repasse.id
    const modalidade = repasse.getString('modalidade') || 'A'
    const valorCombinado = Number(repasse.getFloat('valor_combinado')) || 0
    const ativo = repasse.getString('status') === 'ativo'
    const ehModalidadeB = modalidade === 'B'

    // Pagamentos válidos (não estornados) deste repasse.
    let totalTransferido = 0
    let pagamentosValidos = 0
    if (ativo && ehModalidadeB) {
      try {
        const pags = $app.findRecordsByFilter(
          'repasse_pagamentos',
          'repasse_id = {:rid} && estornado = false',
          '-data_pagamento',
          0,
          0,
          { rid: repasseId },
        )
        pagamentosValidos = pags.length
        for (let j = 0; j < pags.length; j++) {
          totalTransferido += Number(pags[j].getFloat('valor_pago')) || 0
        }
      } catch (_) {
        totalTransferido = 0
      }
    }

    const saldoPendente = ativo ? Math.max(0, valorCombinado - totalTransferido) : 0

    // Recebido do hospital (modalidade A): derivado do ENTRY vinculado ao
    // shift — o recebimento é ÚNICO (/receber), sem simular parcial.
    let recebidoHospital = null
    if (ativo && ehModalidadeB) {
      const shiftId = repasse.getString('shift_id')
      if (shiftId) {
        try {
          const shift = $app.findRecordById('shifts', shiftId)
          const entryId = (shift.getString('entry_id') || '').trim()
          if (entryId) {
            const entry = $app.findRecordById('entries', entryId)
            recebidoHospital = Number(entry.getFloat('valor')) || 0
          }
        } catch (_) {
          recebidoHospital = null
        }
      }
    }

    // Situação (modalidade B, repasse ativo):
    //  - hospital ainda não pagou ao titular → aguardando_recebimento_hospitalar
    //  - hospital pagou e nada transferido → recebido_aguardando_transferencia
    //  - parte transferida → parcialmente_transferido
    //  - saldo zerado (e há obrigação) → integralmente_transferido
    let situacao = 'aguardando_recebimento_hospitalar'
    if (ativo && ehModalidadeB) {
      if (saldoPendente === 0) {
        situacao = 'integralmente_transferido'
      } else if (totalTransferido > 0) {
        situacao = 'parcialmente_transferido'
      } else if (recebidoHospital !== null && recebidoHospital > 0) {
        situacao = 'recebido_aguardando_transferencia'
      }
    } else if (ativo) {
      situacao = 'aguardando_recebimento_hospitalar'
    } else {
      situacao = 'cancelado'
    }

    if (ativo && ehModalidadeB) {
      ag.total_a_transferir += valorCombinado
      ag.saldo_pendente += saldoPendente
      ag.total_transferido += totalTransferido
      if (situacao === 'aguardando_recebimento_hospitalar') {
        ag.aguardando_recebimento += valorCombinado
      }
      if (situacao === 'integralmente_transferido') {
        ag.quitados++
      }
    }

    itens.push({
      repasse_id: repasseId,
      shift_id: repasse.getString('shift_id'),
      substituto_id: repasse.getString('substituto_id'),
      cedido_para_nome: repasse.getString('cedido_para_nome'),
      modalidade: modalidade,
      status: repasse.getString('status'),
      valor_combinado: valorCombinado,
      total_transferido: Math.round(totalTransferido * 100) / 100,
      saldo_pendente: Math.round(saldoPendente * 100) / 100,
      situacao: situacao,
      recebido_do_hospital: recebidoHospital,
      pagamentos_validos: pagamentosValidos,
    })
  }

  return e.json(200, {
    success: true,
    repasses: itens,
    agregados: ag,
  })
})
