/// <reference path="../pb_data/types.d.ts" />
// Galeno IA — migração 9028: tipos operacionais em galeno_propostas.
//
// Acrescenta ao campo select `tipo` os valores `plantao_edicao` e
// `plantao_exclusao` (Fase O1: editar/excluir plantão por linguagem natural).
// Idempotente: se os valores já existirem, nada é alterado.
// Rollback: remove apenas os dois valores novos.
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('galeno_propostas')
    const field = collection.fields.getByName('tipo')
    const atuais = field.values || []
    const novos = ['plantao_edicao', 'plantao_exclusao']
    let mudou = false
    for (const v of novos) {
      if (atuais.indexOf(v) < 0) {
        atuais.push(v)
        mudou = true
      }
    }
    if (!mudou) return
    field.values = atuais
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('galeno_propostas')
    const field = collection.fields.getByName('tipo')
    field.values = (field.values || []).filter(
      (v) => v !== 'plantao_edicao' && v !== 'plantao_exclusao',
    )
    app.save(collection)
  },
)
