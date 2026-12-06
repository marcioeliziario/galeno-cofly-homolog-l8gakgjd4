// Custom routes para movimentações da reserva (Planejamento da Reserva v0.0.5)
//
// POST   /backend/v1/goals/{id}/movements      — registra aporte/retirada e recalcula o saldo
// DELETE /backend/v1/goal-movements/{id}       — remove movimentação e recalcula o saldo
// POST   /backend/v1/shifts/{id}/confirmar-reserva — confirma o aporte de um plantão vinculado a meta
//
// O saldo da meta é SEMPRE recalculado a partir dos registros:
//   saldo = valor_reservado_inicial + Σ aportes − Σ retiradas
// A atualização da meta e da movimentação acontece na MESMA transação.
// Toda a lógica fica INLINE nos callbacks (o JSVM do PocketBase não compartilha
// declarações top-level com o pool de callbacks).
//
// v0.0.8 — Aportes livres e vinculados:
//  - natureza 'livre': aporte manual de recursos já disponíveis (default).
//  - natureza 'vinculado': aporte associado a uma receita recebida
//    (shift_id/entry_id). A soma dos aportes vinculados à MESMA receita
//    não pode ultrapassar o valor líquido dessa receita — validado DENTRO
//    da transação (serialização do PocketBase impede corrida simultânea).
//  - Retirada nunca é 'vinculado' (sempre 'livre').

routerAdd('POST', '/backend/v1/goals/{id}/movements', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const goalId = e.request.pathValue('id')
  let goal
  try {
    goal = $app.findRecordById('goals', goalId)
  } catch (_) {
    throw new NotFoundError('Meta não encontrada')
  }
  if (goal.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta meta')
  }

  const body = e.requestInfo().body || {}
  const tipo = String(body.tipo || '')
  let origem = String(body.origem || 'manual')
  const valor = Number(body.valor) || 0
  const data = String(body.data || new Date().toISOString().split('T')[0])
  const motivo = String(body.motivo || '')
  const obs = String(body.obs || '')
  const shiftId = String(body.shift_id || '')
  let entryId = String(body.entry_id || '')
  // natureza do aporte: 'livre' (recursos já disponíveis, sem vínculo) ou
  // 'vinculado' (associado a uma receita efetivamente recebida)
  let natureza = String(body.natureza || '')

  if (tipo !== 'aporte' && tipo !== 'retirada') {
    throw new BadRequestError('Tipo inválido: use "aporte" ou "retirada"')
  }
  if (['manual', 'receita', 'plantao'].indexOf(origem) === -1) {
    throw new BadRequestError('Origem inválida: use "manual", "receita" ou "plantao"')
  }
  if (valor <= 0) {
    throw new BadRequestError('Informe um valor maior que zero')
  }
  if (tipo === 'retirada' && !motivo.trim()) {
    throw new BadRequestError('Informe o motivo da retirada')
  }
  if (natureza && ['livre', 'vinculado'].indexOf(natureza) === -1) {
    throw new BadRequestError('Natureza inválida: use "livre" ou "vinculado"')
  }
  if (tipo === 'retirada') {
    natureza = 'livre' // retirada nunca é aporte vinculado
  }
  // Regras de coerência origem × natureza:
  if (origem === 'manual' && !shiftId && !entryId) {
    if (natureza !== 'livre') {
      throw new BadRequestError('Aporte sem vínculo com plantão/receita é sempre do tipo "livre"')
    }
  }
  if (shiftId && natureza !== 'vinculado' && tipo === 'aporte') {
    // aporte com plantão informado deve ser vinculado (receita recebida)
    if (origem === 'plantao') {
      natureza = 'vinculado'
    }
  }

  let shift = null
  if (shiftId) {
    try {
      shift = $app.findRecordById('shifts', shiftId)
    } catch (_) {
      throw new NotFoundError('Plantão vinculado não encontrado')
    }
    if (shift.getString('owner') !== auth.id) {
      throw new ForbiddenError('Acesso não permitido a este plantão')
    }
    if (shift.getString('goal_id') && shift.getString('goal_id') !== goal.id) {
      throw new BadRequestError('Este plantão já está vinculado a outra meta')
    }
    if (origem === 'plantao' && shift.getBool('destino_reservado')) {
      throw new BadRequestError('O aporte deste plantão já foi registrado')
    }
    if (origem === 'plantao' || shiftId) {
      if (shift.getString('status') !== 'pago') {
        throw new BadRequestError('Aporte vinculado exige um plantão já recebido (status pago)')
      }
      natureza = 'vinculado'
      if (!entryId && shift.getString('entry_id')) {
        entryId = shift.getString('entry_id')
      }
    }
  }

  // Aporte vinculado a uma receita via entry_id (sem plantão)
  if (!shiftId && entryId && tipo === 'aporte') {
    let entry
    try {
      entry = $app.findRecordById('entries', entryId)
    } catch (_) {
      throw new NotFoundError('Lançamento vinculado não encontrado')
    }
    if (entry.getString('owner') !== auth.id) {
      throw new ForbiddenError('Acesso não permitido a este lançamento')
    }
    if (entry.getString('tipo') !== 'efetivado') {
      throw new BadRequestError('Aporte vinculado exige um lançamento efetivado (receita recebida)')
    }
    natureza = 'vinculado'
  }

  if (tipo === 'aporte' && !natureza) {
    natureza = 'livre'
  }

  const col = $app.findCollectionByNameOrId('goal_movements')
  let saldo = 0
  let movement

  $app.runInTransaction((txApp) => {
    // LIMITE POR RECEITA (aportes vinculados): a soma dos aportes vinculados à
    // mesma receita (shift/entry) não pode ultrapassar o valor líquido dela.
    // Dentro da transação — o JSVM serializa gravações, então pedidos
    // simultâneos são executados um após o outro e o segundo vê o primeiro.
    const receitaShiftId = shiftId || ''
    const receitaEntryId = entryId || ''
    if (tipo === 'aporte' && natureza === 'vinculado' && (receitaShiftId || receitaEntryId)) {
      const receitaShift = receitaShiftId ? shift : null
      let liquidoReceita = 0
      if (receitaShift) {
        liquidoReceita = receitaShift.getFloat('valor') || 0
      } else if (receitaEntryId) {
        try {
          const ent = txApp.findRecordById('entries', receitaEntryId)
          liquidoReceita = ent.getFloat('valor') || 0
        } catch (_) {
          liquidoReceita = 0
        }
      }
      // Quanto já foi destinado a esta mesma receita em aportes vinculados
      // (qualquer meta, excluindo a movimentação que está sendo criada agora)
      let jaDestinado = 0
      const filtroReceita = receitaShiftId
        ? 'shift_id = "' + receitaShiftId + '" && tipo = "aporte" && natureza = "vinculado"'
        : 'entry_id = "' + receitaEntryId + '" && tipo = "aporte" && natureza = "vinculado"'
      const destinos = txApp.findRecordsByFilter('goal_movements', filtroReceita, '', 0, 0)
      for (let i = 0; i < destinos.length; i++) {
        jaDestinado += destinos[i].getFloat('valor') || 0
      }
      if (jaDestinado + valor > liquidoReceita + 0.001) {
        const disponivel = Math.max(0, liquidoReceita - jaDestinado)
        throw new BadRequestError(
          'Aporte vinculado excede o valor líquido da receita. Disponível: R$ ' +
            disponivel.toFixed(2),
        )
      }
    }

    const movs = txApp.findRecordsByFilter(
      'goal_movements',
      'goal_id = "' + goal.id + '"',
      '',
      0,
      0,
    )
    let novoSaldo = goal.getFloat('valor_reservado_inicial') || 0
    for (let i = 0; i < movs.length; i++) {
      const v = movs[i].getFloat('valor') || 0
      novoSaldo += movs[i].getString('tipo') === 'retirada' ? -v : v
    }
    novoSaldo += tipo === 'retirada' ? -valor : valor

    const alvo = goal.getFloat('valor_alvo') || 0
    const wasConcluida = goal.original().getBool('concluida')
    const isConcluida = alvo > 0 && novoSaldo >= alvo

    movement = new Record(col)
    movement.set('owner', auth.id)
    movement.set('goal_id', goal.id)
    movement.set('tipo', tipo)
    movement.set('origem', origem)
    movement.set('valor', valor)
    movement.set('data', data)
    movement.set('motivo', motivo.trim())
    movement.set('obs', obs)
    movement.set('natureza', natureza)
    if (shiftId) movement.set('shift_id', shiftId)
    if (entryId) movement.set('entry_id', entryId)
    txApp.save(movement)

    goal.set('valor_atual', novoSaldo)
    goal.set('concluida', isConcluida)
    if (isConcluida && !wasConcluida) {
      goal.set('concluida_em', new Date().toISOString().split('T')[0])
    } else if (!isConcluida && wasConcluida) {
      goal.set('concluida_em', '')
    }
    txApp.save(goal)

    if (shift) {
      shift.set('goal_id', goal.id)
      if (tipo === 'aporte' && origem === 'plantao') {
        shift.set('destino_reserva', valor)
        shift.set('destino_reservado', true)
      }
      txApp.save(shift)
    }
    saldo = novoSaldo
  })

  return e.json(200, {
    success: true,
    movement: movement,
    saldo: saldo,
    goal: goal,
    message:
      tipo === 'aporte' ? 'Aporte registrado com sucesso' : 'Retirada registrada com sucesso',
  })
})

routerAdd('DELETE', '/backend/v1/goal-movements/{id}', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const movId = e.request.pathValue('id')
  let movement
  try {
    movement = $app.findRecordById('goal_movements', movId)
  } catch (_) {
    throw new NotFoundError('Movimentação não encontrada')
  }
  if (movement.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta movimentação')
  }

  let goal = null
  try {
    goal = $app.findRecordById('goals', movement.getString('goal_id'))
  } catch (_) {
    goal = null
  }

  let saldo = 0
  $app.runInTransaction((txApp) => {
    // Se a movimentação veio de um plantão, apenas libera o vínculo de aporte
    // (o plantão em si — lançamento histórico, status, datas — NÃO é tocado)
    const vincShiftId = movement.getString('shift_id')
    if (vincShiftId) {
      try {
        const sh = txApp.findRecordById('shifts', vincShiftId)
        if (sh.getString('goal_id') === movement.getString('goal_id')) {
          sh.set('destino_reservado', false)
          txApp.save(sh)
        }
      } catch (_) {}
    }
    txApp.delete(movement)

    if (goal) {
      const movs = txApp.findRecordsByFilter(
        'goal_movements',
        'goal_id = "' + goal.id + '"',
        '',
        0,
        0,
      )
      let novoSaldo = goal.getFloat('valor_reservado_inicial') || 0
      for (let i = 0; i < movs.length; i++) {
        const v = movs[i].getFloat('valor') || 0
        novoSaldo += movs[i].getString('tipo') === 'retirada' ? -v : v
      }
      const alvo = goal.getFloat('valor_alvo') || 0
      const wasConcluida = goal.original().getBool('concluida')
      const isConcluida = alvo > 0 && novoSaldo >= alvo
      goal.set('valor_atual', novoSaldo)
      goal.set('concluida', isConcluida)
      if (!isConcluida && wasConcluida) {
        goal.set('concluida_em', '')
      }
      txApp.save(goal)
      saldo = novoSaldo
    }
  })

  return e.json(200, { success: true, saldo: saldo, message: 'Movimentação removida' })
})

routerAdd('POST', '/backend/v1/shifts/{id}/confirmar-reserva', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const shiftId = e.request.pathValue('id')
  let shift
  try {
    shift = $app.findRecordById('shifts', shiftId)
  } catch (_) {
    throw new NotFoundError('Plantão não encontrado')
  }
  if (shift.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este plantão')
  }

  const goalId = shift.getString('goal_id')
  if (!goalId) {
    throw new BadRequestError('Este plantão não está vinculado a nenhuma meta')
  }
  if (shift.getBool('destino_reservado')) {
    throw new BadRequestError('O aporte deste plantão já foi confirmado')
  }

  const body = e.requestInfo().body || {}
  const destino = Number(body.valor || shift.getFloat('destino_reserva')) || 0
  if (destino <= 0) {
    throw new BadRequestError('Informe quanto do plantão será destinado à reserva')
  }

  let goal
  try {
    goal = $app.findRecordById('goals', goalId)
  } catch (_) {
    throw new NotFoundError('Meta vinculada não encontrada')
  }
  if (goal.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta meta')
  }

  const col = $app.findCollectionByNameOrId('goal_movements')
  let saldo = 0
  let movement

  $app.runInTransaction((txApp) => {
    // LIMITE POR RECEITA: a soma dos aportes vinculados a ESTE plantão
    // (em qualquer meta) não pode ultrapassar o valor do plantão.
    const shiftValor = shift.getFloat('valor') || 0
    let jaDestinado = 0
    const destinos = txApp.findRecordsByFilter(
      'goal_movements',
      'shift_id = "' + shift.id + '" && tipo = "aporte" && natureza = "vinculado"',
      '',
      0,
      0,
    )
    for (let i = 0; i < destinos.length; i++) {
      jaDestinado += destinos[i].getFloat('valor') || 0
    }
    if (jaDestinado + destino > shiftValor + 0.001) {
      const disponivel = Math.max(0, shiftValor - jaDestinado)
      throw new BadRequestError(
        'Aporte vinculado excede o valor líquido do plantão. Disponível: R$ ' +
          disponivel.toFixed(2),
      )
    }

    const movs = txApp.findRecordsByFilter(
      'goal_movements',
      'goal_id = "' + goal.id + '"',
      '',
      0,
      0,
    )
    let novoSaldo = goal.getFloat('valor_reservado_inicial') || 0
    for (let i = 0; i < movs.length; i++) {
      const v = movs[i].getFloat('valor') || 0
      novoSaldo += movs[i].getString('tipo') === 'retirada' ? -v : v
    }
    novoSaldo += destino

    const alvo = goal.getFloat('valor_alvo') || 0
    const wasConcluida = goal.original().getBool('concluida')
    const isConcluida = alvo > 0 && novoSaldo >= alvo

    movement = new Record(col)
    movement.set('owner', auth.id)
    movement.set('goal_id', goal.id)
    movement.set('tipo', 'aporte')
    movement.set('origem', 'plantao')
    movement.set('natureza', 'vinculado')
    movement.set('valor', destino)
    movement.set('data', new Date().toISOString().split('T')[0])
    movement.set('motivo', 'Aporte de plantão destinado à reserva')
    movement.set('shift_id', shift.id)
    if (shift.getString('entry_id')) movement.set('entry_id', shift.getString('entry_id'))
    txApp.save(movement)

    goal.set('valor_atual', novoSaldo)
    goal.set('concluida', isConcluida)
    if (isConcluida && !wasConcluida) {
      goal.set('concluida_em', new Date().toISOString().split('T')[0])
    }
    txApp.save(goal)

    shift.set('destino_reserva', destino)
    shift.set('destino_reservado', true)
    txApp.save(shift)
    saldo = novoSaldo
  })

  return e.json(200, {
    success: true,
    movement: movement,
    saldo: saldo,
    message: 'Aporte de plantão confirmado na reserva',
  })
})
