// Custom route POST /backend/v1/shifts/{id}/receber
// Marks shift as 'pago', creates an 'efetivado' entry in entries and links entry_id.
//
// v0.0.5: aceita body { goal_id?, destino_reserva?, skip_confirmation? }.
//  - Recebimento NUNCA cria aporte automático na reserva.
//  - Se goal_id for informado, apenas marca o vínculo do plantão com a meta
//    (goal_id + destino_reserva planejado). O aporte é registrado depois,
//    via POST /backend/v1/shifts/{id}/confirmar-reserva, APÓS confirmação
//    explícita do valor efetivamente reservado pelo usuário.
//  - Sem goal_id, comportamento idêntico ao anterior (dados reais preservados).
routerAdd('POST', '/backend/v1/shifts/{id}/receber', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const shiftId = e.request.pathValue('id')
  if (!shiftId) {
    throw new BadRequestError('ID do plantão não fornecido')
  }

  let shift
  try {
    shift = $app.findRecordById('shifts', shiftId)
  } catch (_) {
    throw new NotFoundError('Plantão não encontrado')
  }

  if (shift.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este plantão')
  }

  if (shift.getString('status') === 'pago') {
    throw new BadRequestError('Este plantão já foi recebido')
  }

  // Optional goal linkage (planned destination — does NOT create a movement)
  const body = e.requestInfo().body || {}
  const bodyGoalId = String(body.goal_id || '')
  const bodyDestino = Number(body.destino_reserva) || 0

  let goalId = ''
  let destinoReserva = shift.getFloat('destino_reserva') || 0
  let goalName = ''

  if (bodyGoalId) {
    let goal
    try {
      goal = $app.findRecordById('goals', bodyGoalId)
    } catch (_) {
      throw new NotFoundError('Meta vinculada não encontrada')
    }
    if (goal.getString('owner') !== auth.id) {
      throw new ForbiddenError('Acesso não permitido a esta meta')
    }
    goalId = goal.id
    goalName = goal.getString('nome')
    if (bodyDestino > 0) {
      destinoReserva = bodyDestino
    }
    if (destinoReserva <= 0) {
      destinoReserva = shift.getFloat('valor') || 0
    }
  }

  // Get place name
  let placeName = 'Plantão'
  const placeId = shift.getString('place_id')
  if (placeId) {
    try {
      const place = $app.findRecordById('places', placeId)
      placeName = place.getString('apelido') || place.getString('nome') || 'Plantão'
    } catch (_) {}
  }

  const shiftDate = shift.getString('data')
    ? shift.getString('data').split(' ')[0].split('T')[0]
    : new Date().toISOString().split('T')[0]
  const todayStr = new Date().toISOString().split('T')[0]
  const valor = shift.getFloat('valor') || 0
  const horas = shift.getFloat('horas') || 0
  const categoryId = shift.getString('category_id')

  if (!categoryId) {
    throw new BadRequestError('Plantão sem categoria definida para gerar lançamento')
  }

  const entriesCol = $app.findCollectionByNameOrId('entries')
  const newEntry = new Record(entriesCol)
  newEntry.set('owner', auth.id)
  newEntry.set('tipo', 'efetivado')
  newEntry.set('category_id', categoryId)
  newEntry.set('descricao', `Plantão — ${placeName}`)
  newEntry.set('valor', valor)
  newEntry.set('data', shiftDate)
  newEntry.set('recorrente', false)
  newEntry.set('plantao_horas', horas)
  newEntry.set('local', placeName)
  newEntry.set('obs', shift.getString('obs') || '')

  shift.set('status', 'pago')
  shift.set('pago_em', todayStr)
  shift.set('entry_id', newEntry.id)
  if (goalId) {
    shift.set('goal_id', goalId)
    shift.set('destino_reserva', destinoReserva)
  }

  $app.runInTransaction((txApp) => {
    txApp.save(newEntry)
    txApp.save(shift)
  })

  let message = 'Plantão recebido com sucesso'
  if (goalId) {
    message =
      'Plantão recebido. Aporte de ' +
      destinoReserva.toFixed(2) +
      ' planejado para a meta "' +
      goalName +
      '" — confirme o valor reservado.'
  }

  return e.json(200, {
    success: true,
    shift: shift,
    entry: newEntry,
    goal_id: goalId,
    destino_reserva: destinoReserva,
    needs_confirmation: goalId ? true : false,
    message: message,
  })
})
