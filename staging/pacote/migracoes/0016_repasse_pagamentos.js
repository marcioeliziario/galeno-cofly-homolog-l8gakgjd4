// v0.0.70 — Etapa 1 do controle financeiro de repasses (docs/REPASS-FINANCEIRO-DESENHO.md).
//
// Coleção NOVA: repasse_pagamentos — transferências feitas pelo titular ao
// substituto em repasses da modalidade B (titular → substituto). O recebimento
// do hospital (M3) continua sendo ÚNICO, no shift, pela rota /receber — esta
// coleção NÃO cria entries e NÃO toca shifts/recorrências (§9 do desenho: as
// 4 contas ficam separadas, sem dupla contagem).
//
// Gravação SOMENTE via hook (rotas /backend/v1/repasses/{id}/pagamentos e
// /backend/v1/repasses/pagamentos/{id}/estornar): create/update/delete são
// bloqueados por regra (null) — validação (saldo, modalidade, idempotência)
// fica toda no backend, em transação.
//
// Rastreabilidade: estorno marca (estornado + estornado_em + estorno_motivo),
// nunca apaga o registro.
//
// Índice único parcial (repasse_id, valor_pago, data_pagamento) WHERE NOT
// estornado — idempotência de POST idêntico dentro da transação (rejeita o
// segundo POST igual). NOTA: SQLite trata NULL como distinto em índices
// únicos, mas data_pagamento/valor_pago são required — nunca NULL; e o hook
// refaz a checagem com lock na transação. Janela de idempotência curta
// (repetição acidental de duplo clique): a checagem do hook ignora pagamentos
// com mais de 60s.
migrate(
  (app) => {
    const usersColId = '_pb_users_auth_'
    const repassesColId = app.findCollectionByNameOrId('repasses').id
    const substitutosColId = app.findCollectionByNameOrId('substitutos').id

    // Regra base de isolamento (list/view). Create/update/delete SEM regra
    // pública (null) — gravação só pelo hook, com o auth record.
    const ownerOnly = '@request.auth.id != "" && owner = @request.auth.id'

    const pagamentos = new Collection({
      type: 'base',
      name: 'repasse_pagamentos',
      listRule: ownerOnly,
      viewRule: ownerOnly,
      createRule: null,
      updateRule: null,
      deleteRule: null,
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
          name: 'repasse_id',
          required: true,
          collectionId: repassesColId,
          maxSelect: 1,
        },
        // Rastreabilidade do substituto do acordo (opcional).
        {
          type: 'relation',
          name: 'substituto_id',
          required: false,
          collectionId: substitutosColId,
          maxSelect: 1,
        },
        { type: 'number', name: 'valor_pago', required: true },
        { type: 'date', name: 'data_pagamento', required: true },
        {
          type: 'file',
          name: 'comprovante',
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
        },
        { type: 'text', name: 'obs', max: 500 },
        { type: 'bool', name: 'estornado' },
        { type: 'date', name: 'estornado_em' },
        { type: 'text', name: 'estorno_motivo', max: 500 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: true },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_repasse_pagamentos_owner_repasse ON repasse_pagamentos (owner, repasse_id)',
        // Idempotência: a MESMA transferência (repasse, valor, data) só entra
        // uma vez entre as válidas (não estornadas). O hook refaz a checagem
        // com lock na transação.
        'CREATE UNIQUE INDEX idx_repasse_pagamentos_unica ON repasse_pagamentos (repasse_id, valor_pago, data_pagamento) WHERE NOT estornado',
      ],
    })
    app.save(pagamentos)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('repasse_pagamentos'))
    } catch (_) {}
  },
)
