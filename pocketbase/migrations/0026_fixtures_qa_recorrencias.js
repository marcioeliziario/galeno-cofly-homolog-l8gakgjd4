// Migração 0026 — fixtures de QA de recorrências (edição / cancelamento / encerramento).
//
// Motivo: após a aprovação do QA Financeiro v058 (contas a receber, 08/12/2026), o
// compromisso uyoyu28usb5alwc e a série 0t32pwcfur94dia tornaram-se EVIDÊNCIA PERMANENTE
// (item liquidado; não reaproveitar). Esta migração cria 3 séries de recorrência novas,
// independentes, cada uma com seu compromisso vinculado próprio, para o QA v059 de
// EDIÇÃO, CANCELAMENTO e ENCERRAMENTO de recorrências:
//   QA-HOM-editar-002    (série "QA-HOM-editar-002 (série)")    — valor 300
//   QA-HOM-cancelar-003  (série "QA-HOM-cancelar-003 (série)")  — valor 310
//   QA-HOM-encerrar-004  (série "QA-HOM-encerrar-004 (série)")  — valor 320
//
// Campos conferidos contra o padrão da migração 0025 (fixture aprovada e liquidada
// v058) e contra o contrato do cron compromissos-serie-generate (compromissos_serie.pb.js,
// 00:20 UTC), que lê de cashflow_recurrences: owner, descricao, valor, dia_vencimento,
// category_id (opcional), ativo, tipo, politica_vencimento, fim_em (opcional, 'YYYY-MM').
// As séries são geráveis pelos crons existentes SEM qualquer alteração neles.
//
// Idempotente e aditiva: busca pela descricao exata antes de criar (nunca duplica);
// nenhum registro existente é alterado ou apagado (evidências v057/v058 intocadas);
// nenhuma coleção, campo, índice ou regra nova; nenhum hook ou cron tocado; nada para
// a conta B; nada referencia a Cofly.
migrate(
  (app) => {
    const ownerA = 'yrntrls2nf7in8g' // conta A (dona das evidências de QA existentes)
    const diaVencimento = 15
    const mes = '2026-12'
    const vencimento = '2026-12-15 00:00:00.000Z'
    const obsSerie = 'Fixture de homologacao QA — migracao 0026. Nao usar em producao.'
    const obsItem = 'Fixture de homologacao QA — migracao 0026. Nao usar em producao.'

    // [descricao série, descricao item, valor]
    const fixtures = [
      ['QA-HOM-editar-002 (série)', 'QA-HOM-editar-002', 300],
      ['QA-HOM-cancelar-003 (série)', 'QA-HOM-cancelar-003', 310],
      ['QA-HOM-encerrar-004 (série)', 'QA-HOM-encerrar-004', 320],
    ]

    for (const [serieDescricao, itemDescricao, valor] of fixtures) {
      // ---- 1) Série de recorrência (criada primeiro: o item referencia-a) ----
      let serieId = ''
      try {
        serieId = app.findFirstRecordByData('cashflow_recurrences', 'descricao', serieDescricao).id
        // já existe — no-op
      } catch (_) {
        const recCol = app.findCollectionByNameOrId('cashflow_recurrences')
        const serie = new Record(recCol)
        serie.set('owner', ownerA)
        serie.set('descricao', serieDescricao)
        serie.set('valor', valor)
        serie.set('dia_vencimento', diaVencimento)
        serie.set('ativo', true)
        serie.set('tipo', 'receber')
        serie.set('politica_vencimento', 'ultimo-dia')
        serie.set('obs', obsSerie)
        app.save(serie)
        serieId = serie.id
      }

      // ---- 2) Compromisso mensal inicial vinculado à série ----
      // Mesma forma do item criado pelo cron compromissos-serie-generate:
      // um item por série+mes; status/situacao pendente; recorrencia_id da série.
      try {
        app.findFirstRecordByData('cashflow_items', 'descricao', itemDescricao)
        // já existe — no-op
      } catch (_) {
        const col = app.findCollectionByNameOrId('cashflow_items')
        const item = new Record(col)
        item.set('owner', ownerA)
        item.set('descricao', itemDescricao)
        item.set('valor', valor)
        item.set('dia_vencimento', diaVencimento)
        item.set('status', 'pendente')
        item.set('situacao', 'pendente')
        item.set('mes', mes)
        item.set('vencimento', vencimento)
        item.set('politica_vencimento', 'ultimo-dia')
        item.set('tipo', 'receber')
        item.set('liquidado', 0)
        item.set('recorrencia_id', serieId)
        item.set('obs', obsItem)
        app.save(item)
      }
    }
  },
  (app) => {
    // Rollback: remove SOMENTE os registros que esta migração criou (pela descricao
    // exata); nada mais é tocado. Só apaga se ainda não tiverem pagamentos/liquidação.
    const fixtures = [
      ['QA-HOM-editar-002 (série)', 'QA-HOM-editar-002'],
      ['QA-HOM-cancelar-003 (série)', 'QA-HOM-cancelar-003'],
      ['QA-HOM-encerrar-004 (série)', 'QA-HOM-encerrar-004'],
    ]
    for (const [serieDescricao, itemDescricao] of fixtures) {
      try {
        const item = app.findFirstRecordByData('cashflow_items', 'descricao', itemDescricao)
        if (item.getFloat('liquidado') === 0 && item.getString('status') === 'pendente') {
          app.delete(item)
        }
      } catch (_) {}
      try {
        const serie = app.findFirstRecordByData('cashflow_recurrences', 'descricao', serieDescricao)
        app.delete(serie)
      } catch (_) {}
    }
  },
)
