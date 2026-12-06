// Rotas de revisão de duplicatas de plantões.
//
// GET  /backend/v1/shifts/duplicates
//   Lista GRUPOS de plantões potencialmente duplicados do usuário autenticado:
//   mesma chave lógica (owner + local + data + hora_inicio), com 2+ registros.
//   Nada é excluído ou modificado aqui — apenas leitura.
//
// POST /backend/v1/shifts/consolidate
//   Body: { keep_id, remove_ids[], confirm: "CONSOLIDAR" }
//   O plantão "keep" é mantido; os demais são excluídos SOMENTE se elegíveis
//   (não pagos, não cedidos e sem lançamento vinculado). Vínculos de
//   recurrence_id/obs/entry_id que só o duplicado tinha são preservados no
//   plantão mantido. O frontend exige confirmação em modal; aqui confirmamos
//   de novo via campo `confirm`.
//
// No JSVM do PocketBase funções de topo não são visíveis dentro dos callbacks
// — toda a lógica fica inline.

routerAdd('GET', '/backend/v1/shifts/duplicates', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const shifts = $app.findRecordsByFilter(
    'shifts',
    `owner = '${auth.id}'`,
    'data, hora_inicio, created',
    500,
    0,
  )

  // Agrupa por local + data + hora de início
  const groupsMap = new Map()
  for (const sh of shifts) {
    const placeId = sh.getString('place_id')
    const data = (sh.getString('data') || '').split(' ')[0].split('T')[0]
    const key = placeId + '|' + data + '|' + sh.getString('hora_inicio')
    if (!groupsMap.has(key)) groupsMap.set(key, [])
    groupsMap.get(key).push(sh)
  }

  const groups = []
  for (const list of groupsMap.values()) {
    if (list.length < 2) continue
    const items = []
    for (const sh of list) {
      const shData = (sh.getString('data') || '').split(' ')[0].split('T')[0]
      const entryId = sh.getString('entry_id')
      const recId = sh.getString('recurrence_id')
      const status = sh.getString('status')
      const protegido = status === 'pago' || status === 'cedido' || !!entryId

      let entryValor = null
      if (entryId) {
        try {
          entryValor = $app.findRecordById('entries', entryId).getFloat('valor')
        } catch (_) {}
      }

      items.push({
        id: sh.id,
        data: shData,
        hora_inicio: sh.getString('hora_inicio'),
        hora_fim: sh.getString('hora_fim'),
        horas: sh.getFloat('horas'),
        valor: sh.getFloat('valor'),
        status: status,
        place_id: sh.getString('place_id'),
        category_id: sh.getString('category_id'),
        recurrence_id: recId,
        origem: recId ? 'recorrencia' : 'manual',
        entry_id: entryId,
        entry_valor: entryValor,
        pago_em: (sh.getString('pago_em') || '').split(' ')[0].split('T')[0] || null,
        cedido_para: sh.getString('cedido_para') || null,
        obs: sh.getString('obs') || '',
        protegido: protegido,
        created: sh.getString('created'),
      })
    }
    groups.push(items)
  }

  return e.json(200, { success: true, groups: groups })
})

routerAdd('POST', '/backend/v1/shifts/consolidate', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const body = e.requestInfo().body || {}
  const keepId = (body.keep_id || '').trim()
  const removeIds = Array.isArray(body.remove_ids) ? body.remove_ids : []
  const confirm = (body.confirm || '').trim()

  if (!keepId || removeIds.length === 0) {
    throw new BadRequestError('Informe o plantão a manter e os duplicados a remover')
  }
  if (confirm !== 'CONSOLIDAR') {
    throw new BadRequestError('Confirmação explícita necessária (envie confirm: "CONSOLIDAR")')
  }
  if (removeIds.includes(keepId)) {
    throw new BadRequestError('O plantão a manter não pode estar na lista de remoção')
  }

  let keep
  try {
    keep = $app.findRecordById('shifts', keepId)
  } catch (_) {
    throw new NotFoundError('Plantão a manter não encontrado')
  }
  if (keep.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este plantão')
  }

  const removed = []
  const skipped = []
  let keepDirty = false

  for (const rid of removeIds) {
    let dup
    try {
      dup = $app.findRecordById('shifts', rid)
    } catch (_) {
      skipped.push({ id: rid, motivo: 'não encontrado' })
      continue
    }
    if (dup.getString('owner') !== auth.id) {
      skipped.push({ id: rid, motivo: 'sem permissão' })
      continue
    }

    const dupStatus = dup.getString('status')
    const protegido = dupStatus === 'pago' || dupStatus === 'cedido' || !!dup.getString('entry_id')
    if (protegido) {
      skipped.push({ id: rid, motivo: 'protegido: pago, cedido ou com lançamento vinculado' })
      continue
    }

    // Preserva no plantão mantido o vínculo que só o duplicado tinha.
    if (!keep.getString('recurrence_id') && dup.getString('recurrence_id')) {
      keep.set('recurrence_id', dup.getString('recurrence_id'))
      keepDirty = true
    }
    if (!keep.getString('obs') && dup.getString('obs')) {
      keep.set('obs', dup.getString('obs'))
      keepDirty = true
    }
    if (!keep.getString('entry_id') && dup.getString('entry_id')) {
      keep.set('entry_id', dup.getString('entry_id'))
      keepDirty = true
    }

    try {
      $app.delete(dup)
      removed.push(rid)
    } catch (err) {
      skipped.push({ id: rid, motivo: 'falha ao excluir' })
      console.log('consolidate: erro ao excluir', rid, err)
    }
  }

  if (keepDirty) {
    try {
      $app.save(keep)
    } catch (err) {
      console.log('consolidate: erro ao atualizar plantão mantido:', err)
    }
  }

  return e.json(200, {
    success: true,
    keep_id: keepId,
    removed: removed,
    skipped: skipped,
    message:
      'Consolidação concluída: ' +
      removed.length +
      ' registro(s) removido(s), ' +
      skipped.length +
      ' preservado(s).',
  })
})
