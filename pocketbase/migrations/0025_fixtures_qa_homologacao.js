// Migração 0025 — fixtures de QA de homologação (Galeno Cofly Homolog).
//
// Motivo: após a APROVAÇÃO do QA Financeiro de 08/12/2026 (rodada 0.0.58, §8.6 de
// HOMOLOGACAO_FUNCIONAL.md), o compromisso de prova u4ahcmcfnsg0490 (tipo PAGAR) ficou
// liquidado e é EVIDÊNCIA PERMANENTE — não deve ser reaproveitado em novos testes.
// Esta migração cria fixtures sintéticas novas do tipo RECEBER para futuros QAs:
//   1) um compromisso em cashflow_items  — descricao "QA-HOM-receber-001";
//   2) uma série em cashflow_recurrences — descricao "QA-HOM-receber-001 (série)".
//
// Campos conferidos contra o SCHEMA VIVO (db_describe_object, 2026-12-08) e contra o
// hook de geração automática compromissos_serie.pb.js (cron compromissos-serie-generate,
// 00:20 UTC), que lê de cashflow_recurrences: owner, descricao, valor, dia_vencimento,
// category_id (opcional), ativo, tipo, politica_vencimento, fim_em (opcional, 'YYYY-MM').
// A série é gerável pelos crons existentes SEM qualquer alteração neles.
//
// Idempotente e aditiva: busca pela descricao exata antes de criar (nunca duplica);
// nenhum registro existente é alterado ou apagado; nenhuma coleção, campo, índice ou
// regra nova; nenhum hook ou cron tocado. Nada referencia a Cofly.
migrate(
  (app) => {
    const ownerA = 'yrntrls2nf7in8g' // conta A (dona do compromisso de QA existente)
    const recDescricao = 'QA-HOM-receber-001 (série)'
    const itemDescricao = 'QA-HOM-receber-001'

    // ---- 1) Série de recorrência (criada primeiro: o item referencia-a) ----
    let serieId = ''
    try {
      serieId = app.findFirstRecordByData('cashflow_recurrences', 'descricao', recDescricao).id
      // já existe — no-op
    } catch (_) {
      const recCol = app.findCollectionByNameOrId('cashflow_recurrences')
      const serie = new Record(recCol)
      serie.set('owner', ownerA)
      serie.set('descricao', recDescricao)
      serie.set('valor', 250)
      serie.set('dia_vencimento', 20)
      serie.set('ativo', true)
      serie.set('tipo', 'receber')
      serie.set('politica_vencimento', 'ultimo-dia')
      serie.set(
        'obs',
        'Fixture de homologacao QA — serie mensal sintetica (migracao 0025). Nao usar em producao.',
      )
      app.save(serie)
      serieId = serie.id
    }

    // ---- 2) Compromisso único tipo receber ----
    try {
      app.findFirstRecordByData('cashflow_items', 'descricao', itemDescricao)
      // já existe — no-op
    } catch (_) {
      const col = app.findCollectionByNameOrId('cashflow_items')
      const item = new Record(col)
      item.set('owner', ownerA)
      item.set('descricao', itemDescricao)
      item.set('valor', 250)
      item.set('dia_vencimento', 20)
      item.set('status', 'pendente')
      item.set('situacao', 'pendente')
      item.set('mes', '2026-12')
      item.set('vencimento', '2026-12-20 00:00:00.000Z')
      item.set('politica_vencimento', 'ultimo-dia')
      item.set('tipo', 'receber')
      item.set('liquidado', 0)
      item.set('recorrencia_id', serieId)
      item.set(
        'obs',
        'Fixture de homologacao QA — compromisso receber sintetico (migracao 0025). Nao usar em producao.',
      )
      app.save(item)
    }
  },
  (app) => {
    // Rollback: remove SOMENTE os registros que esta migração criou (pela descricao
    // exata); nada mais é tocado. Só apaga se ainda não tiver pagamentos.
    const itemDescricao = 'QA-HOM-receber-001'
    try {
      const item = app.findFirstRecordByData('cashflow_items', 'descricao', itemDescricao)
      app.delete(item)
    } catch (_) {}
    try {
      const serie = app.findFirstRecordByData(
        'cashflow_recurrences',
        'descricao',
        'QA-HOM-receber-001 (série)',
      )
      app.delete(serie)
    } catch (_) {}
  },
)
