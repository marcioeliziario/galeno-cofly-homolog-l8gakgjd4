# Migração corretiva 0023 — `0023_reaplica_0007_aportes_natureza.js`

> Documentação para reconciliação futura com o repositório GitHub (PR #119).
> Este arquivo registra a migração corretiva criada FORA do pacote original
> (o pacote contém somente as migrações 0003–0022), com seu conteúdo integral.

## Por que esta migração existiu

A migração **0007** do pacote (`0007_goal_aporte_natureza.js` — "Aportes livres
e vinculados") deveria ter adicionado o campo `natureza` (select `livre` /
`vinculado`) à coleção `goal_movements`, além dos índices `idx_goal_mov_entry`
e `idx_goal_mov_shift`. Durante a cópia do pacote para `pocketbase/migrations/`
(run 0.0.29), o arquivo 0007 foi gravado com o **conteúdo errado** — duplicado
da migração 0005 (`reserva_planejamento`) — e, nesse estado, foi aplicado no
backend de homologação.

Como a plataforma Skip Cloud impede editar uma migração já aplicada, a correção
só pôde ser feita por uma migração nova. A **0023** executa, de forma aditiva e
idempotente, exatamente o conteúdo que a 0007 original deveria ter executado:

1. Adiciona o campo `natureza` (select `livre | vinculado`, opcional) à coleção
   `goal_movements`, se ele ainda não existir.
2. Adiciona os índices `idx_goal_mov_entry` (sobre `entry_id`) e
   `idx_goal_mov_shift` (sobre `shift_id`), se ainda não existirem.
3. Executa um backfill defensivo e idempotente: todo movimento de
   `goal_movements` sem `natureza` definida recebe `vinculado` quando for um
   aporte com `shift_id` ou `entry_id` preenchido, e `livre` nos demais casos —
   nenhum registro é excluído.

A coleção `goal_movements` no banco real de homologação já contém o campo
`natureza` (valores `livre | vinculado`) e ambos os índices, validados após a
aplicação da 0023 (ledger: 0001, 0002, 0003–0022 e 0023 aplicadas).

## Conteúdo integral do arquivo `pocketbase/migrations/0023_reaplica_0007_aportes_natureza.js`

```javascript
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
```

## Notas de reconciliação com o GitHub

- O arquivo `0007_goal_aporte_natureza.js` em `pocketbase/migrations/` já foi
  substituído pelo conteúdo original do pacote (idêntico a
  `staging/pacote/migracoes/0007_goal_aporte_natureza.js`), mas **não** pode ser
  reaplicado no backend — migrações aplicadas são imutáveis. Em um repositório
  novo, o histórico aplica a 0007 correta diretamente, e a 0023 vira no-op
  (toda a lógica é idempotente: `if (!col.fields.getByName('natureza'))`,
  `if (!colIx.indexes.some(...))` e backfill por condição).
- A 0023 NÃO faz parte do pacote original de implantação (que vai de 0003 a
  0022). Ela é um artefato de correção específico desta instância de
  homologação e deve ser levada ao PR #119 junto com o restante dos arquivos.
