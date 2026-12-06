/// <reference path="../../pb_data/types.d.ts" />
// 0008: goal_movements pode ser listado pela tela da meta (owner only)
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('goal_movements')
    col.listRule = "@request.auth.id != '' && owner = @request.auth.id"
    col.viewRule = "@request.auth.id != '' && owner = @request.auth.id"
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('goal_movements')
    col.listRule = null
    col.viewRule = null
    app.save(col)
  },
)
