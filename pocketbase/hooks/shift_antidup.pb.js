// Anti-duplicação de plantões (Reserva)
//
// Bloqueia a criação/edição de um plantão quando já existe outro para o
// mesmo owner + local + data + hora de início. Isso cobre também os plantões
// criados manualmente (sem recurrence_id), que o índice único existente
// (owner + recurrence_id + data + hora_inicio) não protegia.
//
// A verificação NUNCA exclui nem altera registros existentes: apenas impede
// que um novo registro duplicado seja gravado.
//
// Importante: no JSVM do PocketBase, funções de topo não são visíveis dentro
// dos callbacks — toda a lógica fica inline.

onRecordCreate((e) => {
  const record = e.record
  const owner = record.getString('owner')
  const data = (record.getString('data') || '').split(' ')[0].split('T')[0]
  const hora = ((record.getString('hora_inicio') || '').split(' ')[0].split('T')[0] || '').slice(
    0,
    5,
  )
  const place = record.getString('place_id')

  if (owner && data && hora && place) {
    const filter = `owner = '${owner}' && data ~ '${data}' && hora_inicio = '${hora}' && place_id = '${place}'`
    const found = $app.findRecordsByFilter('shifts', filter, '-created', 20, 0)
    for (const other of found) {
      if (other.id !== record.id) {
        throw new BadRequestError(
          'Já existe um plantão para este local em ' +
            data +
            ' às ' +
            hora +
            ' (situação: ' +
            (other.getString('status') || 'agendado') +
            '). ' +
            'Revise a agenda ou use "Revisar duplicatas" em Plantões para consolidar.',
        )
      }
    }
  }

  e.next()
}, 'shifts')

onRecordUpdate((e) => {
  const record = e.record
  const owner = record.getString('owner')
  const data = (record.getString('data') || '').split(' ')[0].split('T')[0]
  const hora = ((record.getString('hora_inicio') || '').split(' ')[0].split('T')[0] || '').slice(
    0,
    5,
  )
  const place = record.getString('place_id')

  if (owner && data && hora && place) {
    const filter = `owner = '${owner}' && data ~ '${data}' && hora_inicio = '${hora}' && place_id = '${place}'`
    const found = $app.findRecordsByFilter('shifts', filter, '-created', 20, 0)
    for (const other of found) {
      if (other.id !== record.id) {
        throw new BadRequestError(
          'Já existe um plantão para este local em ' +
            data +
            ' às ' +
            hora +
            ' (situação: ' +
            (other.getString('status') || 'agendado') +
            '). ' +
            'Revise a agenda ou use "Revisar duplicatas" em Plantões para consolidar.',
        )
      }
    }
  }

  e.next()
}, 'shifts')
