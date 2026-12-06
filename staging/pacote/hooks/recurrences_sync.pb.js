// Sincronização de recorrência com plantões já gerados.
//
// GET  /backend/v1/recurrences/{id}/sync-preview
//   Mostra o que mudaria: plantões futuros elegíveis a atualizar, datas
//   faltantes a criar e quantos protegidos (realizado/pago/cedido/com
//   lançamento) NÃO serão tocados. Somente leitura.
//
// POST /backend/v1/recurrences/{id}/sync
//   Body: { mode: 'futuros' | 'manter' }
//   - 'manter': não mexe nos plantões já gerados; novos valores valem só para
//     as próximas gerações.
//   - 'futuros': atualiza hora_inicio, hora_fim, horas, valor, place_id e
//     category_id dos plantões futuros elegíveis, e cria os que faltam
//     (idempotente, também protegido pelo hook anti-duplicação).
//
// No JSVM do PocketBase funções de topo não são visíveis dentro dos callbacks
// — toda a lógica fica inline.

routerAdd('GET', '/backend/v1/recurrences/{id}/sync-preview', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')

  const recId = e.request.pathValue('id')
  let rec
  try {
    rec = $app.findRecordById('recurrences', recId)
  } catch (_) {
    throw new NotFoundError('Recorrência não encontrada')
  }
  if (rec.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta recorrência')
  }

  const ownerId = rec.getString('owner')
  const placeId = rec.getString('place_id')
  const categoryId = rec.getString('category_id')
  const inicioStr = rec.getString('inicio')
  const fimStr = rec.getString('fim')

  let diasSemana = []
  try {
    diasSemana = JSON.parse(rec.getString('dias_semana') || '[]')
  } catch (_) {
    diasSemana = []
  }
  if (!Array.isArray(diasSemana)) diasSemana = []

  const intervalo = rec.getInt('intervalo') || 1
  const horaInicio = rec.getString('hora_inicio') || '08:00'
  const horaFim = rec.getString('hora_fim') || '12:00'
  let horas = rec.getFloat('horas')
  if (!horas) {
    const p1 = horaInicio.split(':')
    const p2 = horaFim.split(':')
    const h1 = Number(p1[0] || 0)
    const m1 = Number(p1[1] || 0)
    const h2 = Number(p2[0] || 0)
    const m2 = Number(p2[1] || 0)
    if (!isNaN(h1) && !isNaN(h2)) {
      horas = Math.max(0, (h2 * 60 + m2 - (h1 * 60 + m1)) / 60)
    } else {
      horas = 4
    }
  }
  const valor = rec.getFloat('valor') || 0
  const startDate = new Date(inicioStr)
  const fimDate = fimStr ? new Date(fimStr) : null
  const todayStr = new Date().toISOString().split('T')[0]

  const futureDates = []
  for (let i = 0; i <= 60; i++) {
    const target = new Date(Date.now() + i * 24 * 60 * 60 * 1000)
    if (target < startDate) continue
    if (fimDate && target > fimDate) continue
    if (!diasSemana.includes(target.getDay())) continue
    if (intervalo > 1) {
      const diffDays = Math.floor((target.getTime() - startDate.getTime()) / 86400000)
      if (Math.floor(diffDays / 7) % intervalo !== 0) continue
    }
    futureDates.push(target.toISOString().split('T')[0])
  }

  const aAtualizar = []
  const aCriar = []
  let protegidos = 0

  for (const dateStr of futureDates) {
    const filter = `owner = '${ownerId}' && recurrence_id = '${recId}' && data ~ '${dateStr}'`
    const list = $app.findRecordsByFilter('shifts', filter, '', 10, 0)

    let temSlotNovo = false
    for (const sh of list) {
      const status = sh.getString('status')
      const protegido =
        status === 'pago' ||
        status === 'cedido' ||
        status === 'realizado' ||
        !!sh.getString('entry_id')
      const data = (sh.getString('data') || '').split(' ')[0].split('T')[0]

      if (sh.getString('hora_inicio') === horaInicio) {
        temSlotNovo = true
      }

      if (protegido || data < todayStr) continue

      const precisa =
        sh.getString('hora_inicio') !== horaInicio ||
        sh.getString('hora_fim') !== horaFim ||
        sh.getFloat('valor') !== valor ||
        (horas > 0 && sh.getFloat('horas') !== horas) ||
        (placeId && sh.getString('place_id') !== placeId) ||
        (categoryId && sh.getString('category_id') !== categoryId)

      if (precisa) {
        aAtualizar.push({
          id: sh.id,
          data: data,
          hora_inicio_atual: sh.getString('hora_inicio'),
          hora_fim_atual: sh.getString('hora_fim'),
          valor_atual: sh.getFloat('valor'),
          place_id_atual: sh.getString('place_id'),
        })
      }
    }

    if (!temSlotNovo) {
      aCriar.push(dateStr)
    }
  }

  return e.json(200, {
    success: true,
    preview: {
      total_futuros: futureDates.length,
      a_atualizar: aAtualizar,
      a_criar: aCriar,
      protegidos: protegidos,
      novos_valores: {
        hora_inicio: horaInicio,
        hora_fim: horaFim,
        horas: horas,
        valor: valor,
        place_id: placeId,
        category_id: categoryId,
      },
    },
  })
})

routerAdd('POST', '/backend/v1/recurrences/{id}/sync', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')

  const recId = e.request.pathValue('id')
  let rec
  try {
    rec = $app.findRecordById('recurrences', recId)
  } catch (_) {
    throw new NotFoundError('Recorrência não encontrada')
  }
  if (rec.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta recorrência')
  }

  const body = e.requestInfo().body || {}
  const mode = (body.mode || 'manter').trim()
  if (mode !== 'futuros' && mode !== 'manter') {
    throw new BadRequestError("Modo inválido: use 'futuros' ou 'manter'")
  }

  if (mode === 'manter') {
    return e.json(200, {
      success: true,
      updated: 0,
      created: 0,
      skipped_protected: 0,
      message: 'Plantões já gerados mantidos. Os novos plantões passam a usar os novos valores.',
    })
  }

  const ownerId = rec.getString('owner')
  const placeId = rec.getString('place_id')
  const categoryId = rec.getString('category_id')
  const inicioStr = rec.getString('inicio')
  const fimStr = rec.getString('fim')

  let diasSemana = []
  try {
    diasSemana = JSON.parse(rec.getString('dias_semana') || '[]')
  } catch (_) {
    diasSemana = []
  }
  if (!Array.isArray(diasSemana)) diasSemana = []

  const intervalo = rec.getInt('intervalo') || 1
  const horaInicio = rec.getString('hora_inicio') || '08:00'
  const horaFim = rec.getString('hora_fim') || '12:00'
  let horas = rec.getFloat('horas')
  if (!horas) {
    const p1 = horaInicio.split(':')
    const p2 = horaFim.split(':')
    const h1 = Number(p1[0] || 0)
    const m1 = Number(p1[1] || 0)
    const h2 = Number(p2[0] || 0)
    const m2 = Number(p2[1] || 0)
    if (!isNaN(h1) && !isNaN(h2)) {
      horas = Math.max(0, (h2 * 60 + m2 - (h1 * 60 + m1)) / 60)
    } else {
      horas = 4
    }
  }
  const valor = rec.getFloat('valor') || 0
  const startDate = new Date(inicioStr)
  const fimDate = fimStr ? new Date(fimStr) : null
  const todayStr = new Date().toISOString().split('T')[0]

  const futureDates = []
  for (let i = 0; i <= 60; i++) {
    const target = new Date(Date.now() + i * 24 * 60 * 60 * 1000)
    if (target < startDate) continue
    if (fimDate && target > fimDate) continue
    if (!diasSemana.includes(target.getDay())) continue
    if (intervalo > 1) {
      const diffDays = Math.floor((target.getTime() - startDate.getTime()) / 86400000)
      if (Math.floor(diffDays / 7) % intervalo !== 0) continue
    }
    futureDates.push(target.toISOString().split('T')[0])
  }

  const shiftsCol = $app.findCollectionByNameOrId('shifts')
  let updated = 0
  let created = 0
  let protegidos = 0

  for (const dateStr of futureDates) {
    const filter = `owner = '${ownerId}' && recurrence_id = '${recId}' && data ~ '${dateStr}'`
    const list = $app.findRecordsByFilter('shifts', filter, '', 10, 0)

    let temSlotNovo = false
    for (const sh of list) {
      const status = sh.getString('status')
      const protegido =
        status === 'pago' ||
        status === 'cedido' ||
        status === 'realizado' ||
        !!sh.getString('entry_id')
      const data = (sh.getString('data') || '').split(' ')[0].split('T')[0]

      if (sh.getString('hora_inicio') === horaInicio) temSlotNovo = true
      if (protegido || data < todayStr) {
        if (protegido) protegidos++
        continue
      }

      sh.set('hora_inicio', horaInicio)
      sh.set('hora_fim', horaFim)
      if (horas > 0) sh.set('horas', horas)
      sh.set('valor', valor)
      if (placeId) sh.set('place_id', placeId)
      if (categoryId) sh.set('category_id', categoryId)
      try {
        $app.save(sh)
        updated++
      } catch (err) {
        console.log('sync: erro ao atualizar shift', sh.id, err)
      }
    }

    if (!temSlotNovo) {
      const newShift = new Record(shiftsCol)
      newShift.set('owner', ownerId)
      newShift.set('place_id', placeId)
      newShift.set('category_id', categoryId)
      newShift.set('recurrence_id', recId)
      newShift.set('data', dateStr)
      newShift.set('hora_inicio', horaInicio)
      newShift.set('hora_fim', horaFim)
      if (horas > 0) newShift.set('horas', horas)
      newShift.set('valor', valor)
      newShift.set('status', 'agendado')
      try {
        $app.save(newShift)
        created++
      } catch (err) {
        console.log('sync: erro ao criar shift', dateStr, err)
      }
    }
  }

  return e.json(200, {
    success: true,
    updated: updated,
    created: created,
    skipped_protected: protegidos,
    message:
      updated +
      ' plantão(ões) futuro(s) atualizado(s), ' +
      created +
      ' criado(s). ' +
      protegidos +
      ' protegido(s) (realizado/pago/cedido/conciliado) não foram tocados.',
  })
})
