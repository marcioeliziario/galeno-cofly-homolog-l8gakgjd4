// Custom routes para vínculo plantão ↔ meta (Planejamento da Reserva v0.0.5)
//
// GET  /backend/v1/shifts/{id}/goal — vínculo atual do plantão
// POST /backend/v1/shifts/{id}/vincular-goal  body { goal_id, destino_reserva? }
//      — vincula/desvincula um plantão a uma meta (qualquer status).
//      NÃO cria movimento, NÃO muda status, NÃO toca lançamentos.
// DELETE /backend/v1/shifts/{id}/vincular-goal — desvincula (sem tocar movimentos)
routerAdd('GET', '/backend/v1/shifts/{id}/goal', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')

  let shift
  try {
    shift = $app.findRecordById('shifts', e.request.pathValue('id'))
  } catch (_) {
    throw new NotFoundError('Plantão não encontrado')
  }
  if (shift.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este plantão')
  }

  const goalId = shift.getString('goal_id')
  let goal = null
  if (goalId) {
    try {
      goal = $app.findRecordById('goals', goalId)
    } catch (_) {
      goal = null
    }
  }

  return e.json(200, {
    success: true,
    goal_id: goalId,
    destino_reserva: shift.getFloat('destino_reserva') || 0,
    destino_reservado: shift.getBool('destino_reservado'),
    goal: goal,
  })
})

routerAdd('POST', '/backend/v1/shifts/{id}/vincular-goal', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')

  let shift
  try {
    shift = $app.findRecordById('shifts', e.request.pathValue('id'))
  } catch (_) {
    throw new NotFoundError('Plantão não encontrado')
  }
  if (shift.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este plantão')
  }

  const body = e.requestInfo().body || {}
  const goalId = String(body.goal_id || '')
  const destino = Number(body.destino_reserva) || 0

  if (shift.getBool('destino_reservado')) {
    throw new BadRequestError(
      'O aporte deste plantão já foi reservado — remova a movimentação antes de alterar o vínculo',
    )
  }

  if (!goalId) {
    // desvincular
    shift.set('goal_id', '')
    shift.set('destino_reserva', 0)
    $app.save(shift)
    return e.json(200, { success: true, message: 'Plantão desvinculado da meta' })
  }

  let goal
  try {
    goal = $app.findRecordById('goals', goalId)
  } catch (_) {
    throw new NotFoundError('Meta não encontrada')
  }
  if (goal.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta meta')
  }

  shift.set('goal_id', goal.id)
  shift.set('destino_reserva', destino > 0 ? destino : shift.getFloat('valor') || 0)
  $app.save(shift)

  return e.json(200, {
    success: true,
    message: 'Plantão vinculado à meta "' + goal.getString('nome') + '"',
  })
})
