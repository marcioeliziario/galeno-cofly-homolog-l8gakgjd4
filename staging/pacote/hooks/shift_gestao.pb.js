// Rotas de gestão de plantões (v0.0.11) — edição, duplicação e exclusão segura.
//
// GET    /backend/v1/shifts/{id}/link-info  — vínculos financeiros do plantão
// DELETE /backend/v1/shifts/{id}            — exclusão segura com verificação de vínculos
// POST   /backend/v1/shifts/{id}/duplicar   — duplica o plantão para outra data
//
// Regras de exclusão:
//  1. Plantão PAGO com lançamento (entry_id): NÃO exclui por padrão. Oferece
//     "cancelar recebimento" (reverter para 'agendado') ou "excluir tudo"
//     (remove lançamento + plantão em uma transação — decisão explícita).
//  2. Plantão CEDIDO: exige confirmação explícita (`confirm: 'EXCLUIR'`).
//  3. Plantão vinculado a meta com aporte confirmado: exige remover o aporte
//     na meta primeiro (a rota devolve o id do movimento).
//  4. Plantão agendado/realizado sem vínculos: exclusão direta.
//  5. Plantão de recorrência: registra exceção em shift_exceptions para o cron
//     NÃO recriar a ocorrência. Body `escopo`: 'unica' (só esta data) ou
//     'futuras' (esta e as próximas — não afeta as passadas).
//
// Toda a lógica fica INLINE nos callbacks (JSVM não compartilha escopo de topo).
routerAdd('GET', '/backend/v1/shifts/{id}/link-info', (e) => {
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

  const status = shift.getString('status')
  const entryId = shift.getString('entry_id')
  const goalId = shift.getString('goal_id')
  const recId = shift.getString('recurrence_id')

  let entry = null
  if (entryId) {
    try {
      entry = $app.findRecordById('entries', entryId)
    } catch (_) {
      entry = null
    }
  }

  let goal = null
  if (goalId) {
    try {
      goal = $app.findRecordById('goals', goalId)
    } catch (_) {
      goal = null
    }
  }

  // Aportes vinculados a este plantão em qualquer meta
  const aportes = $app.findRecordsByFilter(
    'goal_movements',
    'shift_id = "' + shift.id + '" && tipo = "aporte" && natureza = "vinculado"',
    '',
    0,
    0,
  )
  const movimentos = []
  let totalAportes = 0
  for (let i = 0; i < aportes.length; i++) {
    totalAportes += aportes[i].getFloat('valor') || 0
    movimentos.push({
      id: aportes[i].id,
      goal_id: aportes[i].getString('goal_id'),
      valor: aportes[i].getFloat('valor') || 0,
    })
  }

  let podeExcluirSimples =
    status !== 'pago' &&
    status !== 'cedido' &&
    !entryId &&
    movimentos.length === 0 &&
    !(goalId && shift.getBool('destino_reservado'))

  let motivos = []
  if (status === 'pago') motivos.push('plantão recebido (pago)')
  if (status === 'cedido') motivos.push('plantão cedido')
  if (entryId) motivos.push('possui lançamento financeiro vinculado')
  if (movimentos.length > 0)
    motivos.push(
      'aportes na reserva vinculados a este plantão (R$ ' + totalAportes.toFixed(2) + ')',
    )

  return e.json(200, {
    success: true,
    shift_id: shift.id,
    status: status,
    recurrence_id: recId,
    entry_id: entryId,
    entry_valor: entry ? entry.getFloat('valor') || 0 : 0,
    goal_id: goalId,
    goal_nome: goal ? goal.getString('nome') : '',
    destino_reservado: shift.getBool('destino_reservado'),
    total_aportes: totalAportes,
    movimentos: movimentos,
    pode_excluir_simples: podeExcluirSimples,
    motivos: motivos,
  })
})

routerAdd('DELETE', '/backend/v1/shifts/{id}', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')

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

  const body = e.requestInfo().body || {}
  const escopo = String(body.escopo || 'unica')
  const confirmar = String(body.confirm || '')
  const cancelarRecebimento = !!body.cancelar_recebimento

  if (escopo !== 'unica' && escopo !== 'futuras') {
    throw new BadRequestError('Escopo inválido: use "unica" ou "futuras"')
  }

  const status = shift.getString('status')
  const entryId = shift.getString('entry_id')
  const recId = shift.getString('recurrence_id')
  const goalId = shift.getString('goal_id')
  const shiftData = (shift.getString('data') || '').split(' ')[0].split('T')[0]

  // Aportes vinculados a este plantão
  const aportes = $app.findRecordsByFilter(
    'goal_movements',
    'shift_id = "' + shift.id + '" && tipo = "aporte" && natureza = "vinculado"',
    '',
    0,
    0,
  )

  // ---- Fluxo "cancelar recebimento": reverter pago → agendado ----
  if (cancelarRecebimento) {
    if (status !== 'pago') {
      throw new BadRequestError('Só é possível cancelar o recebimento de um plantão pago')
    }
    if (aportes.length > 0) {
      throw new BadRequestError(
        'Este plantão tem aportes na reserva vinculados — remova-os na meta antes de cancelar o recebimento',
      )
    }
    if (!entryId) {
      throw new BadRequestError('Plantão pago sem lançamento vinculado')
    }
    $app.runInTransaction((txApp) => {
      try {
        const ent = txApp.findRecordById('entries', entryId)
        txApp.delete(ent)
      } catch (_) {}
      shift.set('status', 'agendado')
      shift.set('pago_em', '')
      shift.set('entry_id', '')
      txApp.save(shift)
    })
    return e.json(200, {
      success: true,
      acao: 'cancelar_recebimento',
      message: 'Recebimento cancelado: lançamento removido e plantão voltou para "agendado".',
    })
  }

  // ---- Bloqueios de segurança ----
  if (aportes.length > 0) {
    throw new BadRequestError(
      'Este plantão tem aportes na reserva vinculados — remova-os na meta antes de excluir o plantão',
    )
  }
  if (goalId && shift.getBool('destino_reservado')) {
    throw new BadRequestError(
      'O aporte deste plantão já foi reservado na meta — cancele o aporte antes de excluir',
    )
  }

  const temEntry = !!entryId
  if (status === 'pago' && temEntry) {
    // Exclusão total (lançamento + plantão) exige confirmação explícita
    if (confirmar !== 'EXCLUIR') {
      throw new BadRequestError(
        'CONFIRMACAO_NECESSARIA: excluir também o lançamento financeiro de R$ ' +
          (shift.getFloat('valor') || 0).toFixed(2) +
          ' — reenvie com confirm="EXCLUIR" ou use cancelar_recebimento',
      )
    }
  }
  if (status === 'cedido' && confirmar !== 'EXCLUIR') {
    throw new BadRequestError(
      'CONFIRMACAO_NECESSARIA: plantão cedido — reenvie com confirm="EXCLUIR" para confirmar',
    )
  }

  // ---- Exclusão em transação ----
  $app.runInTransaction((txApp) => {
    if (temEntry && status === 'pago') {
      try {
        const ent = txApp.findRecordById('entries', entryId)
        txApp.delete(ent)
      } catch (_) {}
    }
    txApp.delete(shift)
  })

  // ---- Exceções de recorrência (fora da transação; apenas registros novos) ----
  let excecoesCriadas = 0
  if (recId) {
    try {
      const rec = $app.findRecordById('recurrences', recId)
      if (rec.getString('owner') === auth.id) {
        const excCol = $app.findCollectionByNameOrId('shift_exceptions')
        const hoje = new Date().toISOString().split('T')[0]

        // Checagem de exceção existente — INLINE no callback (a JSVM do
        // PocketBase não compartilha escopo de topo com callbacks).
        const checarExcecao = function (modo) {
          const list = $app.findRecordsByFilter(
            'shift_exceptions',
            'recurrence_id = "' +
              recId +
              '" && modo = "' +
              modo +
              '" && data ~ "' +
              shiftData +
              '"',
            '',
            1,
            0,
          )
          return list.length > 0
        }

        if (escopo === 'unica') {
          // pular somente esta ocorrência
          if (!checarExcecao('occurrence')) {
            const exc = new Record(excCol)
            exc.set('owner', auth.id)
            exc.set('recurrence_id', recId)
            exc.set('data', shiftData)
            exc.set('modo', 'occurrence')
            exc.set('motivo', 'Ocorrência excluída pelo usuário')
            $app.save(exc)
            excecoesCriadas++
          }
        } else {
          // pular esta data e todas as futuras (passados não são afetados:
          // o gerador nunca recria datas passadas)
          if (!checarExcecao('from_date')) {
            const exc = new Record(excCol)
            exc.set('owner', auth.id)
            exc.set('recurrence_id', recId)
            exc.set('data', shiftData)
            exc.set('modo', 'from_date')
            exc.set('motivo', 'Ocorrências futuras canceladas pelo usuário')
            $app.save(exc)
            excecoesCriadas++
          }
          // remove exceções pontuais a partir desta data (não são mais necessárias)
          const antigas = $app.findRecordsByFilter(
            'shift_exceptions',
            'recurrence_id = "' + recId + '" && modo = "occurrence" && data >= "' + shiftData + '"',
            '',
            0,
            0,
          )
          for (let i = 0; i < antigas.length; i++) {
            try {
              $app.delete(antigas[i])
            } catch (_) {}
          }
        }
      }
    } catch (err) {
      console.log('excluir: erro ao registrar exceção de recorrência:', err)
    }
  }

  return e.json(200, {
    success: true,
    acao: 'excluir',
    escopo: escopo,
    entry_excluido: temEntry && status === 'pago',
    excecoes_criadas: excecoesCriadas,
    message:
      'Plantão excluído com sucesso' +
      (temEntry && status === 'pago' ? ' (lançamento também removido)' : '') +
      (recId
        ? escopo === 'futuras'
          ? ' — ocorrências futuras canceladas'
          : ' — esta ocorrência não será recriada'
        : ''),
  })
})

routerAdd('POST', '/backend/v1/shifts/{id}/duplicar', (e) => {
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
  const novaData = String(body.data || '').trim()
  if (!novaData || !/^\d{4}-\d{2}-\d{2}$/.test(novaData)) {
    throw new BadRequestError('Informe a nova data no formato AAAA-MM-DD')
  }

  const shiftsCol = $app.findCollectionByNameOrId('shifts')
  const novo = new Record(shiftsCol)
  novo.set('owner', auth.id)
  novo.set('place_id', shift.getString('place_id'))
  novo.set('category_id', shift.getString('category_id'))
  novo.set('data', novaData)
  novo.set('hora_inicio', shift.getString('hora_inicio'))
  novo.set('hora_fim', shift.getString('hora_fim'))
  novo.set('horas', shift.getFloat('horas'))
  novo.set('valor', shift.getFloat('valor'))
  novo.set('status', 'agendado')
  novo.set('obs', shift.getString('obs'))

  try {
    $app.save(novo)
  } catch (err) {
    throw new BadRequestError(
      'Já existe um plantão desta recorrência nesta data/hora — escolha outra data',
    )
  }

  return e.json(200, {
    success: true,
    shift: novo,
    message: 'Plantão duplicado para ' + novaData + ' como "agendado"',
  })
})
