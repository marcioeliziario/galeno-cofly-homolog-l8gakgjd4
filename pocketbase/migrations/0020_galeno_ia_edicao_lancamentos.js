/// <reference path="../pb_data/types.d.ts" />
// Fase B: a IA pode guardar propostas de edicao de entries.
// Migração isolada: não altera registros existentes nem libera permissões.
migrate(
  (app) => {
    const c = app.findCollectionByNameOrId('galeno_propostas')
    const field = c.fields.getByName('tipo')
    // SelectField.values e um slice Go exposto ao JSVM. Atribuir uma nova
    // lista segue o contrato das migracoes 9028/9035 e evita mutacao insegura.
    const atuais = field.values || []
    if (atuais.indexOf('lancamento_edicao') < 0) {
      field.values = atuais.concat(['lancamento_edicao'])
      app.save(c)
    }
  },
  (app) => {
    const c = app.findCollectionByNameOrId('galeno_propostas')
    const field = c.fields.getByName('tipo')
    field.values = field.values.filter((v) => v !== 'lancamento_edicao')
    app.save(c)
  },
)
