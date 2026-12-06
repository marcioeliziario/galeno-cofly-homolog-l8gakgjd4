migrate(
  (app) => {
    // 1. categories
    const categories = new Collection({
      name: 'categories',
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
        { name: 'nome', type: 'text', required: true },
        { name: 'kind', type: 'select', required: true, values: ['ganho', 'gasto'], maxSelect: 1 },
        { name: 'grupo', type: 'text' },
        { name: 'cor', type: 'text' },
        { name: 'orcamento_mensal', type: 'number' },
        { name: 'ativo', type: 'bool' },
        { name: 'ordem', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_categories_owner_kind ON categories (owner, kind)',
        'CREATE INDEX idx_categories_owner_ativo ON categories (owner, ativo)',
      ],
    })
    app.save(categories)

    // 2. places
    const places = new Collection({
      name: 'places',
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
        { name: 'nome', type: 'text', required: true },
        { name: 'apelido', type: 'text' },
        { name: 'valor_padrao', type: 'number' },
        { name: 'horas_padrao', type: 'number' },
        { name: 'contato', type: 'text' },
        { name: 'cor', type: 'text' },
        { name: 'ativo', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_places_owner_ativo ON places (owner, ativo)'],
    })
    app.save(places)

    // 3. entries
    const categoriesId = app.findCollectionByNameOrId('categories').id
    const entries = new Collection({
      name: 'entries',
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
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['previsto', 'efetivado'],
          maxSelect: 1,
        },
        {
          name: 'category_id',
          type: 'relation',
          required: true,
          collectionId: categoriesId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'descricao', type: 'text', required: true },
        { name: 'valor', type: 'number', required: true },
        { name: 'data', type: 'date', required: true },
        { name: 'recorrente', type: 'bool' },
        { name: 'obs', type: 'text' },
        { name: 'plantao_horas', type: 'number' },
        { name: 'local', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_entries_owner_data ON entries (owner, data)',
        'CREATE INDEX idx_entries_owner_tipo ON entries (owner, tipo)',
        'CREATE INDEX idx_entries_owner_category ON entries (owner, category_id)',
      ],
    })
    app.save(entries)

    // 4. goals
    const goals = new Collection({
      name: 'goals',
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
        { name: 'nome', type: 'text', required: true },
        { name: 'valor_alvo', type: 'number', required: true },
        { name: 'valor_atual', type: 'number' },
        { name: 'prazo', type: 'date' },
        { name: 'cor', type: 'text' },
        { name: 'obs', type: 'text' },
        { name: 'concluida', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_goals_owner_concluida ON goals (owner, concluida)'],
    })
    app.save(goals)
  },
  (app) => {
    const colNames = ['goals', 'entries', 'places', 'categories']
    for (const name of colNames) {
      try {
        const col = app.findCollectionByNameOrId(name)
        app.delete(col)
      } catch (_) {}
    }
  },
)
