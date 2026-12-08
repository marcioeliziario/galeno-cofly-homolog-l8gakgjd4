// Migração 0027 — fixture única de homologação da CONTA B (QA-HOM-B-COFLY-001).
//
// Motivo: teste de leitura da Cofly restrito à conta B (Homologação B,
// 1etbxv6et5vdrd5). A base tinha fixtures apenas na conta A (migrações 0025 e
// 0026); esta cria UM compromisso a receber pendente, sem recorrência e sem
// pagamentos, na conta B.
//
// CORREÇÃO de ID registrada: o dono correto da conta B é 1etbxv6et5vdrd5
// (conferido na base viva; users contém exatamente 2 registros: yrntrls2nf7in8g
// = Homologação A e 1etbxv6et5vdrd5 = Homologação B). O ID escrito antes pelo
// usuário ("1etbx6v6etvd5rd5") tinha caracteres transpostos e NÃO existe.
//
// Campos conferidos contra o schema vivo da coleção cashflow_items (mesma forma
// dos fixtures das migrações 0025/0026): owner, descricao, valor, dia_vencimento,
// status, situacao, mes, vencimento, tipo, liquidado, obs. recorrencia_id fica
// vazio (sem recorrência) e NENHUM cashflow_payment é criado.
//
// Idempotente e aditiva: busca por owner+descricao antes de criar (nunca
// duplica); nenhum registro existente é alterado ou apagado (evidências v057/
// v058 e fixtures 0025/0026 intocadas); nenhuma coleção, campo, índice, regra,
// hook ou cron tocado; nada referencia a Cofly.
migrate(
  (app) => {
    const ownerB = '1etbxv6et5vdrd5' // conta B (Homologação B) — ID corrigido
    const descricao = 'QA-HOM-B-COFLY-001'
    const valor = 783.47
    const diaVencimento = 18
    const mes = '2026-12'
    const vencimento = '2026-12-18 00:00:00.000Z'
    const obs = 'Fixture exclusiva de homologação Cofly. Não utilizar em produção.'

    // Idempotência: chave de dedup owner + descricao (mesma estratégia das
    // migrações 0025/0026, que deduplicam pela descricao exata — aqui também
    // pelo owner, para isolar a fixture na conta B).
    const existentes = app.findRecordsByFilter(
      'cashflow_items',
      "owner = '" + ownerB + "' && descricao = '" + descricao + "'",
      '',
      1,
      0,
    )
    if (existentes.length > 0) {
      console.log('[0027] fixture ' + descricao + ' já existe — no-op')
      return
    }

    const col = app.findCollectionByNameOrId('cashflow_items')
    const item = new Record(col)
    item.set('owner', ownerB)
    item.set('descricao', descricao)
    item.set('valor', valor)
    item.set('dia_vencimento', diaVencimento)
    item.set('status', 'pendente')
    item.set('situacao', 'pendente')
    item.set('mes', mes)
    item.set('vencimento', vencimento)
    item.set('tipo', 'receber')
    item.set('liquidado', 0)
    item.set('obs', obs)
    app.save(item)
    console.log('[0027] fixture criada: ' + descricao + ' id=' + item.id)
  },
  (app) => {
    // Rollback: remove SOMENTE o registro que esta migração criou (owner conta B
    // + descricao exata); nada mais é tocado. Só apaga se ainda estiver
    // pendente e não liquidado.
    try {
      const item = app.findFirstRecordByFilter(
        'cashflow_items',
        "owner = '1etbxv6et5vdrd5' && descricao = 'QA-HOM-B-COFLY-001'",
      )
      if (item.getFloat('liquidado') === 0 && item.getString('status') === 'pendente') {
        app.delete(item)
      }
    } catch (_) {}
  },
)
