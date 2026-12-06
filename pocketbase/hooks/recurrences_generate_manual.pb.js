// Custom route POST /backend/v1/recurrences/{id}/generate
// Generates shifts for the next 60 days for this specific recurrence
//
// v0.0.11: toda a lógica fica INLINE nos callbacks (a JSVM do PocketBase
// executa callbacks em pool separado — funções/variáveis de topo não são
// acessíveis em runtime).
routerAdd('POST', '/backend/v1/recurrences/{id}/generate', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const recId = e.request.pathValue('id')
  if (!recId) {
    throw new BadRequestError('ID da recorrência não fornecido')
  }

  let rec
  try {
    rec = $app.findRecordById('recurrences', recId)
  } catch (_) {
    throw new NotFoundError('Recorrência não encontrada')
  }

  if (rec.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta recorrência')
  }

  const placeId = rec.getString('place_id')
  const categoryId = rec.getString('category_id')
  const inicioStr = rec.getString('inicio')
  if (!inicioStr) {
    throw new BadRequestError('Recorrência sem data de início')
  }

  const now = new Date()
  const fimStr = rec.getString('fim')
  const fimDate = fimStr ? new Date(fimStr) : null
  if (fimDate && fimDate < now) {
    return e.json(200, {
      success: true,
      count: 0,
      message: 'A data final da recorrência já expirou.',
    })
  }

  let diasSemana = []
  try {
    const raw = rec.getString('dias_semana')
    diasSemana = JSON.parse(raw)
  } catch (_) {
    diasSemana = []
  }
  if (!Array.isArray(diasSemana) || diasSemana.length === 0) {
    throw new BadRequestError('Nenhum dia da semana selecionado na recorrência')
  }

  const intervalo = rec.getInt('intervalo') || 1
  const horaInicio = rec.getString('hora_inicio') || '08:00'
  const horaFim = rec.getString('hora_fim') || '12:00'
  let horas = rec.getFloat('horas')
  if (!horas) {
    const [h1, m1] = horaInicio.split(':').map(Number)
    const [h2, m2] = horaFim.split(':').map(Number)
    if (!isNaN(h1) && !isNaN(h2)) {
      horas = Math.max(0, (h2 * 60 + (m2 || 0) - (h1 * 60 + (m1 || 0))) / 60)
    } else {
      horas = 4
    }
  }
  const valor = rec.getFloat('valor') || 0

  const startDate = new Date(inicioStr)
  const shiftsCol = $app.findCollectionByNameOrId('shifts')
  let createdCount = 0

  for (let i = 0; i <= 60; i++) {
    const target = new Date(now.getTime() + i * 24 * 60 * 60 * 1000)
    if (target < startDate) continue
    if (fimDate && target > fimDate) continue

    const dayOfWeek = target.getDay()
    if (!diasSemana.includes(dayOfWeek)) continue

    if (intervalo > 1) {
      const diffDays = Math.floor((target.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000))
      const diffWeeks = Math.floor(diffDays / 7)
      if (diffWeeks % intervalo !== 0) continue
    }

    const dateStr = target.toISOString().split('T')[0]

    // v0.0.11: pula ocorrências canceladas pelo usuário (shift_exceptions)
    // - modo 'occurrence': pula somente esta data
    // - modo 'from_date': pula esta data e todas as futuras
    // (verificação INLINE no callback — a JSVM do PocketBase não
    // compartilha escopo de topo com callbacks)
    let temExcecao = false
    try {
      const exc = $app.findRecordsByFilter(
        'shift_exceptions',
        `recurrence_id = '${rec.id}' && (data ~ '${dateStr}' || (modo = 'from_date' && data <= '${dateStr}'))`,
        '',
        1,
        0,
      )
      temExcecao = exc.length > 0
    } catch (_) {
      temExcecao = false
    }
    if (temExcecao) continue

    // Idempotency check
    const filter = `owner = '${auth.id}' && recurrence_id = '${rec.id}' && data ~ '${dateStr}' && hora_inicio = '${horaInicio}'`
    const existing = $app.findRecordsByFilter('shifts', filter, '', 1, 0)
    if (existing.length > 0) continue

    const newShift = new Record(shiftsCol)
    newShift.set('owner', auth.id)
    newShift.set('place_id', placeId)
    newShift.set('category_id', categoryId)
    newShift.set('recurrence_id', rec.id)
    newShift.set('data', dateStr)
    newShift.set('hora_inicio', horaInicio)
    newShift.set('hora_fim', horaFim)
    newShift.set('horas', horas)
    newShift.set('valor', valor)
    newShift.set('status', 'agendado')

    try {
      $app.save(newShift)
      createdCount++
    } catch (err) {
      console.log('Erro ao salvar plantão gerado:', err)
    }
  }

  return e.json(200, {
    success: true,
    count: createdCount,
    message: `${createdCount} plantão(ões) gerado(s) com sucesso para os próximos 60 dias.`,
  })
})
