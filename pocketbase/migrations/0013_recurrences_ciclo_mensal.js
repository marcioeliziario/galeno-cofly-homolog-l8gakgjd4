/// <reference path="../pb_data/types.d.ts" />
// Migração 0015 (v0.0.43) — Ciclo mensal de 4 semanas nas recorrências.
//
// ADITIVA e idempotente. NÃO altera nem exclui nenhum registro existente:
// apenas adiciona dois campos à coleção `recurrences`:
//
//  - tipo: select('semanal' | 'ciclo_mensal') — 'semanal' é o formato atual
//    (dias_semana + intervalo); 'ciclo_mensal' usa `semanas_padrao`.
//  - semanas_padrao: json — array de 4 semanas; cada semana é um array de
//    plantões { dia (0=Dom..6=Sáb), place_id, category_id, hora_inicio,
//    hora_fim, horas, valor }. A 5ª semana do mês REPETE a Semana 1 (regra do
//    algoritmo, não guardada no banco).
//
// Recorrências existentes continuam 'semanal' (valor default do campo novo),
// e o gerador/cron atual continua funcionando sem mudança de comportamento.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('recurrences')
    let mudou = false

    if (!col.fields.getByName('tipo')) {
      col.fields.add(
        new Field({
          type: 'select',
          name: 'tipo',
          values: ['semanal', 'ciclo_mensal'],
          maxSelect: 1,
          required: false,
        }),
      )
      mudou = true
    }

    if (!col.fields.getByName('semanas_padrao')) {
      col.fields.add(
        new Field({
          type: 'json',
          name: 'semanas_padrao',
          maxSize: 2000000,
        }),
      )
      mudou = true
    }

    if (mudou) {
      app.save(col)
      console.log('0015: campos tipo/semanas_padrao adicionados a recurrences')
    } else {
      console.log('0015: campos tipo/semanas_padrao já existiam (idempotente)')
    }
  },
  (app) => {
    // Rollback: remove apenas os campos que esta migração adicionou.
    const col = app.findCollectionByNameOrId('recurrences')
    let mudou = false
    if (col.fields.getByName('tipo')) {
      col.fields.removeByName('tipo')
      mudou = true
    }
    if (col.fields.getByName('semanas_padrao')) {
      col.fields.removeByName('semanas_padrao')
      mudou = true
    }
    if (mudou) app.save(col)
  },
)
