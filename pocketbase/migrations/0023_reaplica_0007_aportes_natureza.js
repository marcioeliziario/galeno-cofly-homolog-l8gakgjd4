// Migração 0023 — Corretiva: reaplica o conteúdo original da 0007
// ("Aportes livres e vinculados"), cuja cópia em pocketbase/migrations/
// havia sido gravada com o conteúdo errado (duplicado da 0005).
//
// O arquivo 0007 já foi aplicado no backend com conteúdo incorreto; a
// plataforma impede editar migrações já aplicadas, então este arquivo
// executa o conteúdo que a 0007 deveria ter executado. Toda a lógica é
// aditiva e idempotente, herdada da original.
//
// Conteúdo fiel da 0007 original (v0.0.8):
// staging/pacote/migracoes/0007_goal_aporte_natureza.js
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
      '0023: natureza (livre/vinculado) adicionada a goal_movements + índices por receita. Backfill: ' +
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
