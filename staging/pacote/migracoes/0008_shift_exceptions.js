// Migração 0010 — Exceções de recorrência (v0.0.11)
//
// Aditiva e idempotente. NÃO altera nem exclui nenhum registro existente.
//
// Nova coleção `shift_exceptions`: registra ocorrências de recorrência que o
// usuário removeu ("occurrence") ou cancelou em lente a partir de uma data
// ("from_date"). O cron diário e o gerador manual consultam esta coleção para
// NÃO recriar as ocorrências removidas.
//
//  - recurrence_id: relation → recurrences
//  - data: date — data exata da ocorrência a pular (YYYY-MM-DD; para
//    'from_date', é a data inicial do cancelamento)
//  - modo: select('occurrence' | 'from_date')
//    * occurrence: pula somente esta data
//    * from_date: pula esta data e todas as futuras
//
// A exclusão de plantões continua acontecendo apenas pela rota dedicada
// /backend/v1/shifts/{id}/excluir, que verifica vínculos financeiros antes.
migrate(
  (app) => {
    let created = false
    try {
      app.findCollectionByNameOrId('shift_exceptions')
    } catch (_) {
      const rule = "@request.auth.id != '' && owner = @request.auth.id"
      const col = new Collection({
        type: 'base',
        name: 'shift_exceptions',
        listRule: rule,
        viewRule: rule,
        createRule: "@request.auth.id != ''",
        updateRule: rule,
        deleteRule: rule,
        fields: [
          {
            type: 'relation',
            name: 'owner',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          {
            type: 'relation',
            name: 'recurrence_id',
            collectionId: app.findCollectionByNameOrId('recurrences').id,
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          { type: 'date', name: 'data', required: true },
          {
            type: 'select',
            name: 'modo',
            values: ['occurrence', 'from_date'],
            maxSelect: 1,
            required: true,
          },
          { type: 'text', name: 'motivo', autogrow: true },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_shift_exc_rec_data ON shift_exceptions (recurrence_id, data, modo)',
        ],
      })
      app.save(col)
      created = true
    }

    console.log(
      '0010: coleção shift_exceptions ' +
        (created ? 'criada' : 'já existia') +
        '. Nenhum registro existente foi modificado.',
    )
  },
  (app) => {
    // Rollback: remove apenas o que esta migração adicionou.
    try {
      app.delete(app.findCollectionByNameOrId('shift_exceptions'))
    } catch (_) {}
  },
)
