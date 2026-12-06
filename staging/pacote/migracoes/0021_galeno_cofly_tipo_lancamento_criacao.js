/// <reference path="../pb_data/types.d.ts" />
// Cofly exclusiva: cadastra o tipo transacional 'lancamento_criacao'
// sem instanciar o agente nativo da Skip ($ai).
//
// Pre-requisito: colecao galeno_propostas e campo select 'tipo' existentes.
// Instalacoes que ja executaram 9035 recebem um no-op; laboratorios Cofly
// devem usar um manifesto de migracoes que EXCLUA 9035 e migrações de
// agente nativo antes de aplicar este arquivo. Esta migracao nao corrige
// automaticamente a execucao anterior de 9035 no mesmo bootstrap.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('galeno_propostas')
    const tipo = col.fields.getByName('tipo')
    const atuais = tipo.values || []
    if (atuais.indexOf('lancamento_criacao') >= 0) return
    tipo.values = atuais.concat(['lancamento_criacao'])
    app.save(col)
  },
  // Rollback conservador: nao retirar a opcao, pois pode existir desde 9035
  // ou estar referenciada em propostas ja gravadas. Reversao de schema
  // exige auditoria explicita dos registros existentes.
  (_app) => {},
)
