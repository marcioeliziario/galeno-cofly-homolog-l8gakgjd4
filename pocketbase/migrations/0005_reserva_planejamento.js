// Migração 0007 — Planejamento da Reserva (v0.0.5)
//
// Aditiva e idempotente. NÃO altera nem exclui nenhum registro existente.
//
// IMPORTANTE (correção da tentativa anterior): os campos agora são criados com
// os construtores TIPADOS (NumberField, SelectField, RelationField, DateField) —
// o construtor genérico `new Field(...)` não existe no runtime e derrubava o
// array de fields, fazendo os índices referenciarem colunas inexistentes
// ("no such column: goal_id" / "no such column: estrategia").
// Os índices também passam a ser criados DEPOIS de app.save dos campos
// (via col.addIndex, idempotente), garantindo que a coluna exista antes.
//
// 1. Novos campos em `goals` (Planejamento da Reserva):
//    - valor_reservado_inicial: valor já reservado no momento da criação
//    - estrategia: select(renda | plantoes | combinado) — A/B/C
//    - prioridade: select(alta | media | baixa)
//    - aporte_renda_mensal: parte da renda habitual destinada à meta (estratégia A/C)
//    - aporte_plantao_local: relation → places (local usado para estimar plantões extras)
//    - aporte_plantao_valor: valor líquido por plantão usado no cálculo
//    - concluida_em: date (quando a meta foi atingida)
//
// 2. Nova coleção `goal_movements` — movimentações da reserva de uma meta:
//    aportes (manual / de receita / de plantão) e retiradas (com motivo).
//    Saldo da meta = aportes − retiradas. Histórico rastreável por origem.
//
// 3. Vínculo de shifts com metas (plantão extra destinado à reserva):
//    - goal_id: relation → goals
//    - destino_reserva: number (quanto do recebimento foi destinado à reserva)
//    - destino_reservado: bool (o valor destinado já foi confirmado como aporte na meta)
//
// Todos os campos novos são opcionais e compatíveis com os dados atuais.
migrate(
  (app) => {
    // ---------- 1. Campos novos em goals (PRIMEIRO os campos) ----------
    const goals = app.findCollectionByNameOrId('goals')
    addFieldIfMissing(
      goals,
      'valor_reservado_inicial',
      () => new NumberField({ name: 'valor_reservado_inicial' }),
    )
    addFieldIfMissing(
      goals,
      'estrategia',
      () =>
        new SelectField({
          name: 'estrategia',
          maxSelect: 1,
          values: ['renda', 'plantoes', 'combinado'],
        }),
    )
    addFieldIfMissing(
      goals,
      'prioridade',
      () =>
        new SelectField({ name: 'prioridade', maxSelect: 1, values: ['alta', 'media', 'baixa'] }),
    )
    addFieldIfMissing(
      goals,
      'aporte_renda_mensal',
      () => new NumberField({ name: 'aporte_renda_mensal' }),
    )
    addFieldIfMissing(
      goals,
      'aporte_plantao_local',
      () =>
        new RelationField({
          name: 'aporte_plantao_local',
          collectionId: app.findCollectionByNameOrId('places').id,
          maxSelect: 1,
        }),
    )
    addFieldIfMissing(
      goals,
      'aporte_plantao_valor',
      () => new NumberField({ name: 'aporte_plantao_valor' }),
    )
    addFieldIfMissing(goals, 'concluida_em', () => new DateField({ name: 'concluida_em' }))
    app.save(goals)

    // Índice DEPOIS dos campos (col.addIndex é idempotente)
    const goalsWithFields = app.findCollectionByNameOrId('goals')
    if (!goalsWithFields.indexes.some((ix) => ix.includes('idx_goals_owner_estrategia'))) {
      goalsWithFields.addIndex('idx_goals_owner_estrategia', false, 'owner,estrategia', '')
      app.save(goalsWithFields)
    }

    // ---------- 2. Coleção goal_movements ----------
    let createdMovements = false
    try {
      app.findCollectionByNameOrId('goal_movements')
    } catch (_) {
      const users = app.findCollectionByNameOrId('users')
      const shifts = app.findCollectionByNameOrId('shifts')
      const entries = app.findCollectionByNameOrId('entries')
      const goalsId = app.findCollectionByNameOrId('goals').id
      const rule = "@request.auth.id != '' && owner = @request.auth.id"
      const col = new Collection({
        type: 'base',
        name: 'goal_movements',
        listRule: rule,
        viewRule: rule,
        createRule: "@request.auth.id != ''",
        updateRule: rule,
        deleteRule: rule,
        fields: [
          {
            type: 'relation',
            name: 'owner',
            collectionId: users.id,
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          {
            type: 'relation',
            name: 'goal_id',
            collectionId: goalsId,
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          {
            type: 'select',
            name: 'tipo',
            values: ['aporte', 'retirada'],
            maxSelect: 1,
            required: true,
          },
          {
            type: 'select',
            name: 'origem',
            values: ['manual', 'receita', 'plantao'],
            maxSelect: 1,
            required: true,
          },
          { type: 'number', name: 'valor', onlyInt: false, required: true },
          { type: 'date', name: 'data', required: true },
          { type: 'text', name: 'motivo', autogrow: true },
          { type: 'text', name: 'obs', autogrow: true },
          { type: 'relation', name: 'shift_id', collectionId: shifts.id, maxSelect: 1 },
          { type: 'relation', name: 'entry_id', collectionId: entries.id, maxSelect: 1 },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_goal_mov_goal_data ON goal_movements (goal_id, data)',
          'CREATE INDEX idx_goal_mov_owner_data ON goal_movements (owner, data)',
        ],
      })
      app.save(col)
      createdMovements = true
    }

    // ---------- 3. Vínculo de shifts com metas (PRIMEIRO os campos) ----------
    const shifts = app.findCollectionByNameOrId('shifts')
    const goalsId = app.findCollectionByNameOrId('goals').id
    addFieldIfMissing(
      shifts,
      'goal_id',
      () => new RelationField({ name: 'goal_id', collectionId: goalsId, maxSelect: 1 }),
    )
    addFieldIfMissing(shifts, 'destino_reserva', () => new NumberField({ name: 'destino_reserva' }))
    addFieldIfMissing(
      shifts,
      'destino_reservado',
      () => new BoolField({ name: 'destino_reservado' }),
    )
    app.save(shifts)

    // Índice DEPOIS dos campos (idempotente)
    const shiftsWithFields = app.findCollectionByNameOrId('shifts')
    if (!shiftsWithFields.indexes.some((ix) => ix.includes('idx_shifts_owner_goal'))) {
      shiftsWithFields.addIndex('idx_shifts_owner_goal', false, 'owner,goal_id', '')
      app.save(shiftsWithFields)
    }

    console.log(
      '0007: Planejamento da Reserva — campos de goals e shifts atualizados, coleção goal_movements ' +
        (createdMovements ? 'criada' : 'já existia') +
        '. Nenhum registro existente foi modificado.',
    )
  },
  (app) => {
    // Rollback: remove apenas o que esta migração adicionou.
    try {
      const shifts = app.findCollectionByNameOrId('shifts')
      for (const f of ['goal_id', 'destino_reserva', 'destino_reservado']) {
        try {
          shifts.fields.removeByName(f)
        } catch (_) {}
      }
      shifts.removeIndex('idx_shifts_owner_goal')
      app.save(shifts)
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('goal_movements'))
    } catch (_) {}
    try {
      const goals = app.findCollectionByNameOrId('goals')
      for (const f of [
        'valor_reservado_inicial',
        'estrategia',
        'prioridade',
        'aporte_renda_mensal',
        'aporte_plantao_local',
        'aporte_plantao_valor',
        'concluida_em',
      ]) {
        try {
          goals.fields.removeByName(f)
        } catch (_) {}
      }
      goals.removeIndex('idx_goals_owner_estrategia')
      app.save(goals)
    } catch (_) {}
  },
)

function addFieldIfMissing(collection, name, makeField) {
  // getByName retorna null (não lança erro) quando o campo não existe
  if (collection.fields.getByName(name)) {
    return false
  }
  collection.fields.add(makeField())
  return true
}
