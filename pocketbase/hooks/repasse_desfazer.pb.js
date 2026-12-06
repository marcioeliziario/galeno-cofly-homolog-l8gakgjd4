// Custom route POST /backend/v1/repasses/{id}/desfazer (v0.0.68).
//
// Desfaz um repasse ATIVO em UMA transação ($app.runInTransaction):
//  1. marca o repasse como 'cancelado' (+ cancelado_em) — rastreabilidade
//     preservada, nada é apagado;
//  2. restaura a ocorrência ao shift_status_anterior do repasse e limpa
//     cedido_para/valor_repasse.
//
// Antes esta operação era feita pelo FRONTEND com dois writes independentes
// (update no shift, depois update no repasse): uma falha entre eles deixava o
// plantão restaurado com repasse ainda 'ativo' (ou o repasse cancelado com o
// plantão ainda 'cedido'). Agora os dois writes são atômicos no backend.
//
// Regras protegidas aqui:
//  - repasse de OUTRO owner → Forbidden;
//  - repasse que não está 'ativo' → BadRequest (já cancelado antes);
//  - repasse com movimentação financeira registrada (transferências não
//    estornadas em repasse_pagamentos) → BadRequest: desfazer deixaria dinheiro
//    já enviado ao substituto atrelado a um repasse cancelado — as
//    transferências precisam ser estornadas primeiro (rastreabilidade v0.0.74);
//  - shift com entry_id (movimentação financeira) → BadRequest: o recebimento
//    precisa ser cancelado primeiro pelo fluxo existente de Plantões;
//  - o plantão NÃO é apagado, a recorrência NÃO é tocada, outros plantões
//    NÃO são modificados (a operação só escreve nestes 2 registros);
//  - falha intermediária: com a transação, ou os dois writes acontecem ou
//    nenhum acontece — não existe mais o estado "repasse cancelado, plantão
//    ainda cedido" nem o inverso.
//
// JSVM: toda a lógica INLINE no corpo do callback (escopo de topo não é
// visível aqui); a global correta em callbacks de rota é $app.
routerAdd('POST', '/backend/v1/repasses/{id}/desfazer', (e) => {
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

  if (repasse.getString('status') !== 'ativo') {
    throw new BadRequestError('Este repasse já foi cancelado anteriormente')
  }

  const shiftId = repasse.getString('shift_id')
  if (!shiftId) {
    throw new BadRequestError('Repasse sem ocorrência vinculada')
  }

  let shift
  try {
    shift = $app.findRecordById('shifts', shiftId)
  } catch (_) {
    throw new NotFoundError('Ocorrência do repasse não encontrada')
  }

  if (shift.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta ocorrência')
  }

  if (shift.getString('entry_id')) {
    throw new BadRequestError(
      'Este plantão já tem movimentação financeira vinculada (lançamento efetivado). ' +
        'Cancele o recebimento primeiro, na tela de Plantões, para poder desfazer o repasse.',
    )
  }

  // v0.0.74: repasse com transferência registrada e NÃO estornada não pode ser
  // desfeito — o dinheiro já enviado ao substituto ficaria atrelado a um
  // repasse cancelado. As transferências precisam ser estornadas primeiro
  // (pelo painel Repasses financeiros), e então o repasse pode ser desfeito.
  let temPagamentoValido = false
  try {
    temPagamentoValido =
      $app.findFirstRecordByFilter(
        'repasse_pagamentos',
        'repasse_id = {:rid} && estornado = false',
        { rid: repasseId },
      ) !== null
  } catch (_) {
    temPagamentoValido = false
  }
  if (temPagamentoValido) {
    throw new BadRequestError(
      'Este repasse já tem transferências registradas ao substituto. Estorne-as ' +
        'no painel "Repasses financeiros" antes de desfazer o repasse.',
    )
  }

  // Status anterior gravado no próprio repasse (nunca inferido do estado atual).
  const statusAnterior = repasse.getString('shift_status_anterior') || 'agendado'

  // '2006-01-02 15:04:05.000Z' — formato de datetime do PocketBase.
  const agora = new Date().toISOString().replace('T', ' ').slice(0, 23) + 'Z'

  $app.runInTransaction((txApp) => {
    // 1. Histórico: cancelado, nunca apagado.
    repasse.set('status', 'cancelado')
    repasse.set('cancelado_em', agora)
    txApp.save(repasse)

    // 2. Ocorrência: restaura o status anterior e limpa o estado de cessão.
    shift.set('status', statusAnterior)
    shift.set('cedido_para', '')
    shift.set('valor_repasse', 0)
    txApp.save(shift)
  })

  return e.json(200, {
    success: true,
    message:
      'Repasse desfeito: a ocorrência voltou ao status "' +
      statusAnterior +
      '" e o ' +
      'histórico do repasse foi mantido como cancelado.',
  })
})
