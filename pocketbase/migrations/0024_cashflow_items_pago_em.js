// Migração 0024 — campo `pago_em` em `cashflow_items` (homologação Galeno Cofly).
//
// Motivo: o hook cashflow_pagar.pb.js (pacote comercial, intocado) grava
// `pago_em` no ramo de liquidação TOTAL do compromisso, mas a coleção
// `cashflow_items` não tinha o campo no schema instalado (0022 o cria apenas
// em `shifts`/`mp_pedidos_teste`). Esta migração só adiciona o campo.
//
// Aditiva e idempotente: vazio por padrão, nenhum registro existente é
// alterado. Não altera regras de acesso, índices nem hooks.
migrate(
  (app) => {
    const items = app.findCollectionByNameOrId('cashflow_items')
    if (!items.fields.getByName('pago_em')) {
      items.fields.add(new DateField({ name: 'pago_em' }))
      app.save(items)
    }
  },
  (app) => {
    // Rollback: remove apenas o campo que esta migração adicionou.
    try {
      const items = app.findCollectionByNameOrId('cashflow_items')
      if (items.fields.getByName('pago_em')) {
        items.fields.removeByName('pago_em')
        app.save(items)
      }
    } catch (_) {}
  },
)
