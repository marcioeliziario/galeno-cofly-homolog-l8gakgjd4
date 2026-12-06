// Migração 0009 — Aportes livres e vinculados (v0.0.8)
//
// Aditiva e idempotente. NÃO altera nem exclui nenhum registro existente.
//
// 1. Novo campo em `goal_movements`:
//    - natureza: select(livre | vinculado)
//      · livre      — aporte de recursos já disponíveis, informado manualmente,
//                     sem vínculo com plantão/receita (dinheiro efetivamente
//                     reservado pelo usuário).
//      · vinculado  — aporte associado a uma receita efetivamente recebida
//                     (plantão pago / lançamento efetivado via shift_id/entry_id).
//    Retiradas não usam natureza (sempre tratadas como 'livre' para consistência).
//
// 2. Índices de pesquisa para a validação de limite por receita:
//    - idx_goal_mov_entry (entry_id)
//    - idx_goal_mov_shift (shift_id)
//    Com eles, o hook que registra aportes vinculados soma em O(índice) quanto
//    já foi destinado a uma mesma receita dentro da transação.
//
// 3. Backfill defensivo: movimentações antigas recebem natureza explícita
//    ('vinculado' para aportes com vínculo, 'livre' nos demais). Hoje a coleção
//    está vazia, então este passo é no-op — mas mantém a migração correta caso
//    seja aplicada em outra cópia do projeto com dados.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('goal_movements')
    if (!col.fields.getByName('natureza')) {
      col.fields.add(
        new SelectField({
          name: 'natureza',
          maxSelect: 1,
          values: ['livre', 'vinculado'],
        }),
      )
      app.save(col)
    }

    // Índices DEPOIS do campo (col.addIndex é idempotente)
    const colIx = app.findCollectionByNameOrId('goal_movements')
    if (!colIx.indexes.some((ix) => ix.includes('idx_goal_mov_entry'))) {
      colIx.addIndex('idx_goal_mov_entry', false, 'entry_id', '')
      app.save(colIx)
    }
    const colIx2 = app.findCollectionByNameOrId('goal_movements')
    if (!colIx2.indexes.some((ix) => ix.includes('idx_goal_mov_shift'))) {
      colIx2.addIndex('idx_goal_mov_shift', false, 'shift_id', '')
      app.save(colIx2)
    }

    // Backfill defensivo (idempotente)
    const movs = app.findRecordsByFilter('goal_movements', 'natureza = ""', '', 0, 0)
    for (const m of movs) {
      const isAporteVinculado =
        m.getString('tipo') === 'aporte' && (m.getString('shift_id') || m.getString('entry_id'))
      m.set('natureza', isAporteVinculado ? 'vinculado' : 'livre')
      app.save(m)
    }

    console.log(
      '0009: natureza (livre/vinculado) adicionada a goal_movements + índices por receita. Backfill: ' +
        movs.length +
        ' registro(s) atualizado(s). Nenhum registro existente foi excluído.',
    )
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('goal_movements')
      col.removeIndex('idx_goal_mov_entry')
      col.removeIndex('idx_goal_mov_shift')
      try {
        col.fields.removeByName('natureza')
      } catch (_) {}
      app.save(col)
    } catch (_) {}
  },
)
