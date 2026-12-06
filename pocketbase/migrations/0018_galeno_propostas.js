/// <reference path="../pb_data/types.d.ts" />
// Galeno IA — migração 9009: coleção galeno_propostas (contrato de confirmação).
//
// Contrato definido NESTA migração, EXECUÇÃO (gravação do plantão) ainda
// desabilitada nesta rodada. A proposta é persistida pelo hook
// galeno_ia_tools.js (rota /backend/v1/galeno-ia/preparar-proposta) e é o
// registro que a futura confirmação usará (ver docs/PLANO-GALENO-IA.md §8):
//   - id único do registro ( PocketBase id ) + id curto `codigo` ("gp_xxxxx");
//   - associação OBRIGATÓRIA à conta autenticada (owner), sem caminho de
//     criação por outro caminho (regras fechadas);
//   - prazo de validade (valida_ate);
//   - proteção contra repetição (índice único owner+chave_dedup, só
//     propostas ativas — recriar a mesma proposta devolve a vigente);
//   - revalidação de conflitos e auditoria antes da gravação futura
//     (a rodada de confirmação fará a revalidação no ato do confirmar);
//   - auditoria: criado/emissor/estado e dados_json da prévia.
//
// `executada`/`executada_em`/`shift_id` ficam NULOS nesta rodada (a
// execução não existe): quando habilitada, só o hook de confirmação
// pode preencher.
migrate(
  (app) => {
    const collection = new Collection({
      name: 'galeno_propostas',
      type: 'base',
      // Regras fechadas: nenhum usuário (nem o próprio) lê/cria/edita
      // propostas direto pela API — o caminho é o hook autenticado.
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'owner',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        // id curto e citável na conversa ("gp_XXXXXX")
        { name: 'codigo', type: 'text', required: true, min: 6, max: 24 },
        // tipo de proposta (nesta rodada só existe um)
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['plantao_avulso'],
          maxSelect: 1,
        },
        // estado da proposta: ativa | confirmada | expirada | cancelada
        {
          name: 'estado',
          type: 'select',
          required: true,
          values: ['ativa', 'confirmada', 'expirada', 'cancelada'],
          maxSelect: 1,
        },
        // dados estruturados da prévia (local, data, horários, valor, horas...)
        { name: 'dados_json', type: 'json', required: true, maxSize: 20000 },
        // chave de deduplicação da solicitação (local+data+hora+valor)
        { name: 'chave_dedup', type: 'text', required: true, min: 8, max: 128 },
        { name: 'valida_ate', type: 'date', required: true },
        // resultado da checagem de duplicidade no momento da proposta
        { name: 'conflito', type: 'json', maxSize: 4000 },
        // execução FUTURA — nunca preenchida nesta rodada
        { name: 'executada', type: 'bool' },
        { name: 'executada_em', type: 'date' },
        {
          name: 'shift_id',
          type: 'relation',
          collectionId: app.findCollectionByNameOrId('shifts').id,
          maxSelect: 1,
        },
        { name: 'criado_via', type: 'text', max: 40 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_galeno_propostas_codigo ON galeno_propostas (codigo)',
        // proteção contra repetição: uma única proposta ATIVA por
        // (owner, chave_dedup) — recriar a mesma proposta devolve a vigente.
        'CREATE UNIQUE INDEX idx_galeno_propostas_dedup ON galeno_propostas (owner, chave_dedup) WHERE estado = "ativa"',
        'CREATE INDEX idx_galeno_propostas_owner ON galeno_propostas (owner, created)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('galeno_propostas')
    app.delete(collection)
  },
)
