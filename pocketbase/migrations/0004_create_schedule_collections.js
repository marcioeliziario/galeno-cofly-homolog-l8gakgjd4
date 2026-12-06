migrate(
  (app) => {
    const placesId = app.findCollectionByNameOrId('places').id
    const categoriesId = app.findCollectionByNameOrId('categories').id
    const entriesId = app.findCollectionByNameOrId('entries').id

    // 1. recurrences
    const recurrences = new Collection({
      name: 'recurrences',
      type: 'base',
      listRule: "@request.auth.id != '' && owner = @request.auth.id",
      viewRule: "@request.auth.id != '' && owner = @request.auth.id",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != '' && owner = @request.auth.id",
      deleteRule: "@request.auth.id != '' && owner = @request.auth.id",
      fields: [
        {
          name: 'owner',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'place_id',
          type: 'relation',
          collectionId: placesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'category_id',
          type: 'relation',
          collectionId: categoriesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'inicio', type: 'date', required: true },
        { name: 'fim', type: 'date' },
        { name: 'dias_semana', type: 'json' },
        { name: 'intervalo', type: 'number' },
        { name: 'hora_inicio', type: 'text' },
        { name: 'hora_fim', type: 'text' },
        { name: 'horas', type: 'number' },
        { name: 'valor', type: 'number' },
        { name: 'ativo', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_recurrences_owner_ativo ON recurrences (owner, ativo)'],
    })
    app.save(recurrences)

    // 2. shifts
    const recurrencesId = app.findCollectionByNameOrId('recurrences').id
    const shifts = new Collection({
      name: 'shifts',
      type: 'base',
      listRule: "@request.auth.id != '' && owner = @request.auth.id",
      viewRule: "@request.auth.id != '' && owner = @request.auth.id",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != '' && owner = @request.auth.id",
      deleteRule: "@request.auth.id != '' && owner = @request.auth.id",
      fields: [
        {
          name: 'owner',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'place_id',
          type: 'relation',
          collectionId: placesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'category_id',
          type: 'relation',
          collectionId: categoriesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'entry_id',
          type: 'relation',
          collectionId: entriesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'recurrence_id',
          type: 'relation',
          collectionId: recurrencesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'data', type: 'date', required: true },
        { name: 'hora_inicio', type: 'text' },
        { name: 'hora_fim', type: 'text' },
        { name: 'horas', type: 'number' },
        { name: 'valor', type: 'number' },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['agendado', 'realizado', 'pago', 'cedido'],
          maxSelect: 1,
        },
        { name: 'pago_em', type: 'date' },
        { name: 'cedido_para', type: 'text' },
        { name: 'valor_repasse', type: 'number' },
        { name: 'obs', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_shifts_owner_data ON shifts (owner, data)',
        'CREATE INDEX idx_shifts_owner_status ON shifts (owner, status)',
        'CREATE INDEX idx_shifts_place ON shifts (place_id)',
        'CREATE UNIQUE INDEX idx_shifts_owner_rec_data_hora ON shifts (owner, recurrence_id, data, hora_inicio)',
      ],
    })
    app.save(shifts)
  },
  (app) => {
    try {
      const shifts = app.findCollectionByNameOrId('shifts')
      app.delete(shifts)
    } catch (_) {}
    try {
      const recurrences = app.findCollectionByNameOrId('recurrences')
      app.delete(recurrences)
    } catch (_) {}
  },
)
