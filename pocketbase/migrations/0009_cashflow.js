// Migração 0011 — Módulo Fluxo de Caixa (v0.0.13)
//
// Aditiva e idempotente. NÃO altera nem exclui nenhum registro existente.
//
// Três coleções novas (nesta ordem: recurrences antes de items, que a referencia):
//
// `cashflow_recurrences` — definição de um compromisso mensal repetido:
//   - descricao, valor, dia_vencimento (1..31), category_id (relation)
//   - ativo: série cancelável — itens JÁ pagos permanecem intocados
//   - fim_em: 'YYYY-MM' opcional — último mês da série
//
// `cashflow_items` — compromissos mensais (despesas recorrentes do módulo):
//   - descricao, valor, dia_vencimento (1..31), category_id (relation)
//   - status: 'pago' | 'pendente' | 'cancelado'
//   - mes: 'YYYY-MM' do vencimento; cada mês é um registro próprio, então
//     editar/cancelar FUTUROS nunca altera pagamentos históricos.
//   - recorrencia_id: relation opcional → cashflow_recurrences (série)
//   - obs: nota livre
//
// `cashflow_balances` — saldo inicial DEClarado pelo usuário (1 por mês):
//   - mes: 'YYYY-MM' (único por owner)
//   - valor: número ≥ 0 — SEMPRE "valor declarado": nunca se presume que a
//     soma histórica de receitas equivale ao saldo bancário.
//   - data_referencia: quando o usuário informou o valor
//   - obs: nota livre
//
// Regras de acesso: cada usuário só vê e manipula os próprios registros
// (mesmo padrão owner das demais coleções do app).
migrate(
  (app) => {
    const rule = "@request.auth.id != '' && owner = @request.auth.id"

    let recCreated = false
    try {
      app.findCollectionByNameOrId('cashflow_recurrences')
    } catch (_) {
      const rec = new Collection({
        type: 'base',
        name: 'cashflow_recurrences',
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
          { type: 'text', name: 'descricao', required: true },
          { type: 'number', name: 'valor', required: true, onlyInt: false },
          { type: 'number', name: 'dia_vencimento', required: true, onlyInt: true },
          {
            type: 'relation',
            name: 'category_id',
            collectionId: app.findCollectionByNameOrId('categories').id,
            maxSelect: 1,
          },
          { type: 'bool', name: 'ativo', required: true },
          { type: 'text', name: 'fim_em' },
          { type: 'text', name: 'obs', autogrow: true },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_cf_rec_owner ON cashflow_recurrences (owner)'],
      })
      app.save(rec)
      recCreated = true
    }

    let balCreated = false
    try {
      app.findCollectionByNameOrId('cashflow_balances')
    } catch (_) {
      const bal = new Collection({
        type: 'base',
        name: 'cashflow_balances',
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
          { type: 'text', name: 'mes', required: true },
          { type: 'number', name: 'valor', required: true, onlyInt: false },
          { type: 'date', name: 'data_referencia' },
          { type: 'text', name: 'obs', autogrow: true },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_cf_bal_owner_mes ON cashflow_balances (owner, mes)'],
      })
      app.save(bal)
      balCreated = true
    }

    let itemsCreated = false
    try {
      app.findCollectionByNameOrId('cashflow_items')
    } catch (_) {
      const items = new Collection({
        type: 'base',
        name: 'cashflow_items',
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
          { type: 'text', name: 'descricao', required: true },
          { type: 'number', name: 'valor', required: true, onlyInt: false },
          { type: 'number', name: 'dia_vencimento', required: true, onlyInt: true },
          {
            type: 'relation',
            name: 'category_id',
            collectionId: app.findCollectionByNameOrId('categories').id,
            maxSelect: 1,
          },
          {
            type: 'select',
            name: 'status',
            values: ['pago', 'pendente', 'cancelado'],
            maxSelect: 1,
            required: true,
          },
          { type: 'text', name: 'mes', required: true },
          {
            type: 'relation',
            name: 'recorrencia_id',
            collectionId: app.findCollectionByNameOrId('cashflow_recurrences').id,
            maxSelect: 1,
            cascadeDelete: true,
          },
          { type: 'text', name: 'obs', autogrow: true },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_cf_items_owner_mes ON cashflow_items (owner, mes)',
          'CREATE INDEX idx_cf_items_serie ON cashflow_items (recorrencia_id, mes)',
        ],
      })
      app.save(items)
      itemsCreated = true
    }

    console.log(
      '0011: cashflow_recurrences ' +
        (recCreated ? 'criada' : 'já existia') +
        '; cashflow_balances ' +
        (balCreated ? 'criada' : 'já existia') +
        '; cashflow_items ' +
        (itemsCreated ? 'criada' : 'já existia') +
        '. Nenhum registro existente foi modificado.',
    )
  },
  (app) => {
    // Rollback: remove apenas o que esta migração adicionou.
    try {
      app.delete(app.findCollectionByNameOrId('cashflow_items'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('cashflow_balances'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('cashflow_recurrences'))
    } catch (_) {}
  },
)
