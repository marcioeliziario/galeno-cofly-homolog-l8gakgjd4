// v0.0.81 — Programa de Avaliadores Beta (convites individuais + canal de feedback).
//
// Coleções NOVAS (nenhuma coleção existente é alterada — perfil "avaliador" é
// DERIVADO da existência de um convite aceito, não é campo do users; assim não
// existe superfície de autopromoção para admin/proprietário):
//
//  beta_invites — convites individuais do proprietário:
//    - owner: quem criou (o proprietário); token_hash: APENAS SHA-256 do token
//      (o token em texto claro existe só na resposta da rota que o gera);
//    - status: pendente | aceito | revogado ("expirado" é CALCULADO comparando
//      expira_em com o relógio — nunca gravado);
//    - uso único garantido por status='aceito' + aceito_por/aceito_em;
//    - tentativas: contador anti-força-bruta nas rotas públicas de validação.
//    Todas as regras de API são null: leitura/escrita SOMENTE pelas rotas
//    /backend/v1/beta/* (que exigem auth de administrador), nunca direto pela
//    API de registros — nem pelo próprio dono (a área de UI usa as rotas).
//
//  beta_feedback — relatos "Enviar sugestão / Relatar problema":
//    - create permitido ao usuário autenticado PARA SI (owner = @request.auth.id);
//    - list/view/update/delete null: consulta dos relatos só pela rota de
//      administrador. Nenhum dado médico/financeiro é anexado automaticamente.
migrate(
  (app) => {
    const usersColId = '_pb_users_auth_'

    const invites = new Collection({
      type: 'base',
      name: 'beta_invites',
      listRule: null,
      viewRule: null,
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
        { type: 'text', name: 'nome', required: true, max: 120 },
        { type: 'text', name: 'email', required: true, max: 200 },
        { type: 'text', name: 'token_hash', required: true, max: 64 },
        {
          type: 'select',
          name: 'status',
          required: true,
          maxSelect: 1,
          values: ['pendente', 'aceito', 'revogado'],
        },
        { type: 'date', name: 'expira_em', required: true },
        { type: 'number', name: 'tentativas' },
        {
          type: 'relation',
          name: 'aceito_por',
          required: false,
          collectionId: usersColId,
          maxSelect: 1,
        },
        { type: 'date', name: 'aceito_em' },
        { type: 'date', name: 'revogado_em' },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: true },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_beta_invites_token_hash ON beta_invites (token_hash)',
        'CREATE INDEX idx_beta_invites_owner ON beta_invites (owner)',
        'CREATE INDEX idx_beta_invites_email ON beta_invites (email)',
        'CREATE INDEX idx_beta_invites_aceito_por ON beta_invites (aceito_por)',
      ],
    })
    app.save(invites)

    const feedback = new Collection({
      type: 'base',
      name: 'beta_feedback',
      listRule: null,
      viewRule: null,
      // Qualquer usuário autenticado relata para SI mesmo (o owner é obrigatoriamente o auth).
      createRule: '@request.auth.id != "" && owner = @request.auth.id',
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
          type: 'select',
          name: 'tipo',
          required: true,
          maxSelect: 1,
          values: ['problema', 'sugestao', 'duvida'],
        },
        { type: 'text', name: 'tela', max: 120 },
        { type: 'text', name: 'descricao', required: true, max: 2000 },
        {
          type: 'select',
          name: 'status',
          required: true,
          maxSelect: 1,
          values: ['novo', 'tratado'],
        },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: true },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_beta_feedback_owner ON beta_feedback (owner)'],
    })
    app.save(feedback)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('beta_invites'))
    } catch (_) {}
    try {
      app.delete(app.findCollectionByNameOrId('beta_feedback'))
    } catch (_) {}
  },
)
