migrate(
  (app) => {
    app.save(
      new Collection({
        name: 'asaas_sandbox',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'subject', type: 'text', required: true },
          { name: 'version_no', type: 'number', onlyInt: true },
          { name: 'snapshot', type: 'text', max: 200000, required: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_asaas_subject ON asaas_sandbox (subject)'],
      }),
    )
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId('asaas_sandbox'))
  },
)
