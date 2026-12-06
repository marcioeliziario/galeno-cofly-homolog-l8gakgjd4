// Migração 0013 — Classificação de despesas fixa/variável (v0.0.16)
//
// Aditiva e idempotente. NÃO exclui nem retroclassifica nenhum registro:
// lançamentos antigos ficam com classificacao vazia = "sem classificação".
//
// Novos campos:
//  - entries.classificacao: select(fixa | variavel) — classificação informada
//    no cadastro/edição de cada lançamento (vazio = sem classificação).
//  - categories.classificacao_padrao: select(fixa | variavel) — opcional,
//    usado apenas como sugestão pré-preenchida no formulário de lançamento
//    (nunca aplica nada retroativamente).
migrate(
  (app) => {
    const entries = app.findCollectionByNameOrId('entries')
    if (!entries.fields.getByName('classificacao')) {
      entries.fields.add(
        new SelectField({
          name: 'classificacao',
          maxSelect: 1,
          values: ['fixa', 'variavel'],
        }),
      )
      app.save(entries)
    }

    const cats = app.findCollectionByNameOrId('categories')
    if (!cats.fields.getByName('classificacao_padrao')) {
      cats.fields.add(
        new SelectField({
          name: 'classificacao_padrao',
          maxSelect: 1,
          values: ['fixa', 'variavel'],
        }),
      )
      app.save(cats)
    }

    console.log(
      '0013: entries.classificacao e categories.classificacao_padrao adicionados. ' +
        'Nenhum registro retroclassificado.',
    )
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('entries')
      col.fields.removeByName('classificacao')
      app.save(col)
    } catch (_) {}
    try {
      const col = app.findCollectionByNameOrId('categories')
      col.fields.removeByName('classificacao_padrao')
      app.save(col)
    } catch (_) {}
  },
)
