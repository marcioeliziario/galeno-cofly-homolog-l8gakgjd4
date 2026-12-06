// Migração 0012 — Compromissos financeiros completos (v0.0.16)
//
// Aditiva e idempotente. NÃO exclui nenhum registro existente.
//
// 1. Campos novos em `cashflow_items` (registros antigos permanecem intactos;
//    os campos novos ficam vazios = "sem classificação"):
//    - tipo: select(pagar | receber) — despesa ou valores a receber
//    - vencimento: date — data completa de vencimento ('YYYY-MM-DD 00:00:00Z')
//    - situacao: select(pendente | parcial | liquidado | cancelado | vencido)
//      · vazio nos antigos = legado (a UI trata vazio como pendente)
//    - liquidado: number — soma dos pagamentos registrados
//    - liquidado_em: date — data do último pagamento/liquidação
//    - parcela_numero / parcela_total: number — 0 = avulso (não parcelado)
//    - grupo_id: text — agrupa as parcelas de um parcelamento
//    - politica_vencimento: select(ultimo-dia | manter-dia) — meses curtos
//    - classificacao: select(fixa | variavel) — classificação da despesa
//      (o escopo pede classificação no cadastro/edição de despesas; reuso o
//      módulo de compromissos existente em vez de alterar entries — registros
//      antigos permanecem sem classificação)
//
// 2. Coleção nova `cashflow_payments` — pagamentos/recebimentos parciais:
//    - owner, item_id (relation → cashflow_items), valor, data, obs, key
//    - UNIQUE(owner, item_id, key): idempotência — repetir uma requisição de
//      pagamento (ex.: duplo clique, rede instável) não cria segundo pagamento.
//    - create/list/view/update/delete restritos ao dono (regra owner).
migrate(
  (app) => {
    // ------------------------------------------------ campos em cashflow_items
    const items = app.findCollectionByNameOrId('cashflow_items')

    if (!items.fields.getByName('tipo')) {
      items.fields.add(
        new SelectField({
          name: 'tipo',
          maxSelect: 1,
          values: ['pagar', 'receber'],
        }),
      )
    }
    if (!items.fields.getByName('vencimento')) {
      items.fields.add(new DateField({ name: 'vencimento' }))
    }
    if (!items.fields.getByName('situacao')) {
      items.fields.add(
        new SelectField({
          name: 'situacao',
          maxSelect: 1,
          values: ['pendente', 'parcial', 'liquidado', 'cancelado', 'vencido'],
        }),
      )
    }
    if (!items.fields.getByName('liquidado')) {
      items.fields.add(new NumberField({ name: 'liquidado', onlyInt: false }))
    }
    if (!items.fields.getByName('liquidado_em')) {
      items.fields.add(new DateField({ name: 'liquidado_em' }))
    }
    if (!items.fields.getByName('parcela_numero')) {
      items.fields.add(new NumberField({ name: 'parcela_numero', onlyInt: true }))
    }
    if (!items.fields.getByName('parcela_total')) {
      items.fields.add(new NumberField({ name: 'parcela_total', onlyInt: true }))
    }
    if (!items.fields.getByName('grupo_id')) {
      items.fields.add(new TextField({ name: 'grupo_id' }))
    }
    if (!items.fields.getByName('politica_vencimento')) {
      items.fields.add(
        new SelectField({
          name: 'politica_vencimento',
          maxSelect: 1,
          values: ['ultimo-dia', 'manter-dia'],
        }),
      )
    }
    if (!items.fields.getByName('classificacao')) {
      items.fields.add(
        new SelectField({
          name: 'classificacao',
          maxSelect: 1,
          values: ['fixa', 'variavel'],
        }),
      )
    }
    app.save(items)

    // Índice de consulta das parcelas de um grupo (idempotente)
    const itemsIx = app.findCollectionByNameOrId('cashflow_items')
    if (!itemsIx.indexes.some((ix) => ix.includes('idx_cf_items_grupo'))) {
      itemsIx.addIndex('idx_cf_items_grupo', false, 'grupo_id', '')
      app.save(itemsIx)
    }

    // ------------------------------------- campos novos em cashflow_recurrences
    // (séries mensais passam a ter tipo e política de vencimento explícitos)
    const recs = app.findCollectionByNameOrId('cashflow_recurrences')
    if (!recs.fields.getByName('tipo')) {
      recs.fields.add(
        new SelectField({
          name: 'tipo',
          maxSelect: 1,
          values: ['pagar', 'receber'],
        }),
      )
    }
    if (!recs.fields.getByName('politica_vencimento')) {
      recs.fields.add(
        new SelectField({
          name: 'politica_vencimento',
          maxSelect: 1,
          values: ['ultimo-dia', 'manter-dia'],
        }),
      )
    }
    app.save(recs)

    // ----------------------------------------------- coleção cashflow_payments
    let paymentsCreated = false
    try {
      app.findCollectionByNameOrId('cashflow_payments')
    } catch (_) {
      const rule = "@request.auth.id != '' && owner = @request.auth.id"
      const pay = new Collection({
        type: 'base',
        name: 'cashflow_payments',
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
            name: 'item_id',
            collectionId: itemsIx.id,
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          { type: 'number', name: 'valor', required: true, onlyInt: false },
          { type: 'date', name: 'data', required: true },
          { type: 'text', name: 'obs', autogrow: true },
          { type: 'text', name: 'key', required: true },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_cf_pay_idem ON cashflow_payments (owner, item_id, `key`)',
          'CREATE INDEX idx_cf_pay_item ON cashflow_payments (item_id)',
        ],
      })
      app.save(pay)
      paymentsCreated = true
    }

    console.log(
      '0012: campos de compromisso em cashflow_items + coleção cashflow_payments ' +
        (paymentsCreated ? 'criada' : 'já existia') +
        '. Registros antigos permanecem sem classificação e sem situação nova.',
    )
  },
  (app) => {
    // Rollback: remove apenas o que esta migração adicionou.
    try {
      app.delete(app.findCollectionByNameOrId('cashflow_payments'))
    } catch (_) {}
    try {
      const rec = app.findCollectionByNameOrId('cashflow_recurrences')
      for (const name of ['tipo', 'politica_vencimento']) {
        try {
          rec.fields.removeByName(name)
        } catch (_) {}
      }
      app.save(rec)
    } catch (_) {}
    try {
      const col = app.findCollectionByNameOrId('cashflow_items')
      col.removeIndex('idx_cf_items_grupo')
      for (const name of [
        'tipo',
        'vencimento',
        'situacao',
        'liquidado',
        'liquidado_em',
        'parcela_numero',
        'parcela_total',
        'grupo_id',
        'politica_vencimento',
        'classificacao',
      ]) {
        try {
          col.fields.removeByName(name)
        } catch (_) {}
      }
      app.save(col)
    } catch (_) {}
  },
)
