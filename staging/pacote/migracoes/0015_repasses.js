// v0.0.63 — Módulo de Repasse de Plantões (1ª etapa funcional).
// Duas coleções novas, isoladas por owner:
//   substitutos — médicos que podem assumir um plantão (sem conta no Galeno);
//   repasses    — o acordo formal do repasse de UMA ocorrência (shift).
// O repasse estende o mecanismo existente de cessão (shifts.status = 'cedido',
// cedido_para, valor_repasse) em vez de duplicá-lo: criar um repasse converte a
// ocorrência para 'cedido' e guarda o status anterior para o desfazer.
migrate(
  (app) => {
    const usersColId = '_pb_users_auth_'
    const shiftsColId = app.findCollectionByNameOrId('shifts').id

    const substitutos = new Collection({
      type: 'base',
      name: 'substitutos',
      listRule: '@request.auth.id != "" && owner = @request.auth.id',
      viewRule: '@request.auth.id != "" && owner = @request.auth.id',
      createRule: '@request.auth.id != "" && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.id != "" && owner = @request.auth.id',
      deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
      fields: [
        {
          type: 'relation',
          name: 'owner',
          required: true,
          collectionId: usersColId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { type: 'text', name: 'nome', required: true, max: 120 },
        { type: 'text', name: 'apelido', max: 60 },
        { type: 'text', name: 'telefone', max: 40 },
        { type: 'text', name: 'pix_chave', max: 120 },
        {
          type: 'select',
          name: 'pix_tipo',
          maxSelect: 1,
          values: ['CPF', 'CNPJ', 'telefone', 'e-mail', 'aleatoria'],
        },
        { type: 'text', name: 'pix_beneficiario', max: 120 },
        { type: 'bool', name: 'favorito' },
        { type: 'bool', name: 'ativo' },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: true },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_substitutos_owner ON substitutos (owner)'],
    })
    app.save(substitutos)

    const substitutosColId = app.findCollectionByNameOrId('substitutos').id

    const repasses = new Collection({
      type: 'base',
      name: 'repasses',
      listRule: '@request.auth.id != "" && owner = @request.auth.id',
      viewRule: '@request.auth.id != "" && owner = @request.auth.id',
      createRule: '@request.auth.id != "" && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.id != "" && owner = @request.auth.id',
      deleteRule: '@request.auth.id != "" && owner = @request.auth.id',
      fields: [
        {
          type: 'relation',
          name: 'owner',
          required: true,
          collectionId: usersColId,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          type: 'relation',
          name: 'shift_id',
          required: true,
          collectionId: shiftsColId,
          maxSelect: 1,
        },
        { type: 'relation', name: 'substituto_id', collectionId: substitutosColId, maxSelect: 1 },
        { type: 'text', name: 'cedido_para_nome', required: true, max: 160 },
        { type: 'select', name: 'modalidade', required: true, maxSelect: 1, values: ['A', 'B'] },
        { type: 'number', name: 'valor_combinado' },
        { type: 'text', name: 'obs', max: 500 },
        { type: 'select', name: 'status', maxSelect: 1, values: ['ativo', 'cancelado'] },
        { type: 'text', name: 'shift_status_anterior', max: 20 },
        { type: 'date', name: 'cancelado_em' },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: true },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_repasses_owner ON repasses (owner)',
        'CREATE INDEX idx_repasses_shift ON repasses (shift_id)',
        // Um único repasse ativo por ocorrência (índice parcial + checagem no hook).
        "CREATE UNIQUE INDEX idx_repasses_ativo_unico ON repasses (shift_id) WHERE status = 'ativo'",
      ],
    })
    app.save(repasses)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('repasses'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('substitutos'))
    } catch (_) {}
  },
)
