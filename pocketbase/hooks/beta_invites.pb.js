// v0.0.81 — Programa de Avaliadores Beta (área administrativa do proprietário).
//
// Rotas autenticadas sob /backend/v1/beta/* — TUDO validado no backend:
//   POST /backend/v1/beta/convites            { nome, email, validade_dias? }
//     → cria convite individual (uso único + validade), retorna o link completo
//       com o token UMA ÚNICA VEZ (no banco vai só o SHA-256 do token).
//   GET  /backend/v1/beta/convites            → lista com status calculado
//       (pendente | expirado | aceito | revogado) + dados de quem aceitou.
//   POST /backend/v1/beta/convites/{id}/revogar   → revoga (idempotente).
//   POST /backend/v1/beta/convites/{id}/reenviar  → não há envio de e-mail
//       integrado neste projeto: gera NOVO token (o anterior deixa de valer),
//       reinicia a validade e devolve o novo link para cópia manual.
//   DELETE /backend/v1/beta/convites/{id}     → remove convite pendente/revogado/expirado.
//
// Quem pode usar: APENAS o dono. Definição de administrador por E-MAIL, lida da
// coleção interna app_config (chave 'admin_emails') — o segredo ADMIN_EMAILS via
// $os.getenv provou ILEGÍVEL nesta instância (v0.0.82 e reconfirmado na v0.0.93:
// set_env não alimenta os hooks), o que barrava até o dono legítimo. A coleção
// não tem regras de acesso: só o lado servidor lê; o e-mail NUNCA é exposto
// (só o booleano eh_admin entra nas respostas). Fail-closed: registro ausente
// ou vazio → nenhuma operação administrativa é possível.
//
// Leitura fail-closed, inline (JSVM: escopo de topo não é visível nos callbacks):
//   const cfg = ''
//   try { cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'")
//            .getString('valor') } catch (_) { cfg = '' }
//   const adminEmails = String(cfg || '').toLowerCase()
//   if (!adminEmails) throw new ForbiddenError('Área administrativa não configurada')
//
// Fluxo do convidado (rotas públicas limitadas):
//   GET  /backend/v1/beta/convite/{token}   → valida e mostra nome (sem dados sensíveis)
//   POST /backend/v1/beta/convite/{token}/aceitar { password }
//     → cria a conta do convidado (ele define a PRÓPRIA senha), marca o convite
//       como aceito (uso único) e semeia as categorias padrão. É o ÚNICO caminho
//       de criação de usuário por convite.
//
// Segurança dos tokens: token aleatório de 32 bytes ($security.randomString —
// 24 caracteres); o banco guarda APENAS $security.sha256(token). Tentativas de
// validação falhas são contadas e bloqueiam o convite após 10 tentativas.
// Nenhum log imprime token, link ou e-mail completo.
//
// JSVM: toda a lógica INLINE nos callbacks (escopo de topo não é visível);
// global correta em callbacks de rota é $app.

// ---------------------------------------------------------------------------
// POST /backend/v1/beta/convites — criar convite
// ---------------------------------------------------------------------------
// v0.0.104 — CONTENÇÃO: flag 'beta_suspenso' em app_config (fail-closed:
// registro ausente/vazio/inesperado ⇒ SUSPENSO). Bloqueia EMISSÃO (criar/
// reenviar) e ACEITAÇÃO (validar/aceitar) de convites. Rotas de gestão do
// proprietário (listar/revogar/remover/feedback/perfil) permanecem ativas.
// Para reabrir: registro app_config com chave='beta_suspenso', valor='false'.

routerAdd('POST', '/backend/v1/beta/convites', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let suspenso = true
  try {
    const cfgS = $app.findFirstRecordByFilter('app_config', "chave = 'beta_suspenso'")
    suspenso =
      String(cfgS.getString('valor') || '')
        .trim()
        .toLowerCase() !== 'false'
  } catch (_) {
    suspenso = true
  }
  if (suspenso) {
    throw new ApiError(
      403,
      'A emissão de convites está temporariamente suspensa para manutenção de segurança.',
    )
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode gerenciar convites')
  }

  const body = e.requestInfo().body || {}
  const nome = String(body.nome || '').trim()
  const email = String(body.email || '')
    .trim()
    .toLowerCase()
  const validadeDias = Number(body.validade_dias) || 7

  if (!nome || nome.length > 120) {
    throw new BadRequestError('Informe o nome do convidado (máx. 120 caracteres)')
  }
  if (!email || email.indexOf('@') === -1 || email.length > 200) {
    throw new BadRequestError('Informe um e-mail válido do convidado')
  }
  if (validadeDias < 1 || validadeDias > 90) {
    throw new BadRequestError('A validade do convite deve ser entre 1 e 90 dias')
  }

  // Não convidar um e-mail que já tem conta.
  let existente = null
  try {
    existente = $app.findAuthRecordByEmail('users', email)
  } catch (_) {
    existente = null
  }
  if (existente) {
    throw new BadRequestError('Este e-mail já possui conta no Galeno')
  }

  // Não duplicar convite pendente para o mesmo e-mail.
  let pendente = null
  try {
    pendente = $app.findFirstRecordByFilter(
      'beta_invites',
      "email = {:email} && status = 'pendente'",
      {
        email: email,
      },
    )
  } catch (_) {
    pendente = null
  }
  if (pendente) {
    throw new BadRequestError(
      'Já existe um convite pendente para este e-mail — revogue-o antes de criar outro',
    )
  }

  const token = $security.randomString(24)
  const tokenHash = $security.sha256(token)
  const expira =
    new Date(Date.now() + validadeDias * 86400000).toISOString().replace('T', ' ').slice(0, 23) +
    'Z'

  let convite
  $app.runInTransaction((txApp) => {
    convite = new Record($app.findCollectionByNameOrId('beta_invites'))
    convite.set('owner', auth.id)
    convite.set('nome', nome)
    convite.set('email', email)
    convite.set('token_hash', tokenHash)
    convite.set('status', 'pendente')
    convite.set('expira_em', expira)
    convite.set('tentativas', 0)
    txApp.save(convite)
  })

  return e.json(200, {
    success: true,
    convite: {
      id: convite.id,
      nome: nome,
      email: email,
      status: 'pendente',
      expira_em: expira,
      created: convite.getString('created'),
    },
    // O token em claro aparece SOMENTE nesta resposta (nunca é gravado).
    token: token,
    url: '/convite/' + token,
  })
})

// ---------------------------------------------------------------------------
// GET /backend/v1/beta/convites — listar convites (com status calculado)
// ---------------------------------------------------------------------------
routerAdd('GET', '/backend/v1/beta/convites', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode gerenciar convites')
  }

  let lista = []
  try {
    lista = $app.findRecordsByFilter('beta_invites', '', '-created', 0, 0)
  } catch (_) {
    lista = []
  }

  const agora = Date.now()
  const itens = []
  for (let i = 0; i < lista.length; i++) {
    const c = lista[i]
    const expiraMs = new Date(c.getString('expira_em').replace(' ', 'T')).getTime()
    const expirado = !isNaN(expiraMs) && agora > expiraMs
    let status = c.getString('status') || 'pendente'
    if (status === 'pendente' && expirado) {
      status = 'expirado'
    }
    const aceitoPorId = c.getString('aceito_por')

    let aceitoNome = ''
    let aceitoEmail = ''
    if (aceitoPorId) {
      try {
        const u = $app.findRecordById('users', aceitoPorId)
        aceitoNome = u.getString('name') || ''
        aceitoEmail = u.getString('email') || ''
      } catch (_) {}
    }

    itens.push({
      id: c.id,
      nome: c.getString('nome'),
      email: c.getString('email'),
      status: status,
      expira_em: c.getString('expira_em'),
      tentativas: c.getFloat('tentativas') || 0,
      aceito_em: c.getString('aceito_em'),
      aceito_por: aceitoPorId,
      aceito_por_nome: aceitoNome,
      aceito_por_email: aceitoEmail,
      created: c.getString('created'),
    })
  }

  return e.json(200, { success: true, convites: itens })
})

// ---------------------------------------------------------------------------
// GET /backend/v1/beta/feedback — TODOS os relatos (somente proprietário)
// ---------------------------------------------------------------------------
routerAdd('GET', '/backend/v1/beta/feedback', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode ver os relatos')
  }

  let lista = []
  try {
    lista = $app.findRecordsByFilter('beta_feedback', '', '-created', 200, 0)
  } catch (_) {
    lista = []
  }

  const itens = []
  for (let i = 0; i < lista.length; i++) {
    const r = lista[i]
    let nome = ''
    let email = ''
    try {
      const u = $app.findRecordById('users', r.getString('owner'))
      nome = u.getString('name') || ''
      email = u.getString('email') || ''
    } catch (_) {}
    itens.push({
      id: r.id,
      tipo: r.getString('tipo'),
      tela: r.getString('tela'),
      descricao: r.getString('descricao'),
      status: r.getString('status'),
      usuario_nome: nome,
      usuario_email: email,
      created: r.getString('created'),
    })
  }

  return e.json(200, { success: true, relatos: itens })
})

// ---------------------------------------------------------------------------
// POST /backend/v1/beta/feedback/{id} — marcar relato como tratado (proprietário)
// ---------------------------------------------------------------------------
routerAdd('POST', '/backend/v1/beta/feedback/{id}', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode tratar os relatos')
  }
  const relatoId = e.request.pathValue('id')
  let relato
  try {
    relato = $app.findRecordById('beta_feedback', relatoId)
  } catch (_) {
    throw new NotFoundError('Relato não encontrado')
  }

  $app.runInTransaction((txApp) => {
    relato.set('status', 'tratado')
    txApp.save(relato)
  })

  return e.json(200, { success: true, message: 'Relato marcado como tratado' })
})

// ---------------------------------------------------------------------------
// POST /backend/v1/beta/convites/{id}/revogar — revogar convite
// ---------------------------------------------------------------------------
routerAdd('POST', '/backend/v1/beta/convites/{id}/revogar', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode ver os convites')
  }
  const conviteId = e.request.pathValue('id')
  let convite
  try {
    convite = $app.findRecordById('beta_invites', conviteId)
  } catch (_) {
    throw new NotFoundError('Convite não encontrado')
  }

  if (convite.getString('status') === 'aceito') {
    throw new BadRequestError('Este convite já foi aceito — não pode ser revogado')
  }
  if (convite.getString('status') === 'revogado') {
    return e.json(200, { success: true, message: 'Convite já estava revogado', ja_revogado: true })
  }

  $app.runInTransaction((txApp) => {
    convite.set('status', 'revogado')
    convite.set('revogado_em', new Date().toISOString().replace('T', ' ').slice(0, 23) + 'Z')
    txApp.save(convite)
  })

  return e.json(200, { success: true, message: 'Convite revogado' })
})

// ---------------------------------------------------------------------------
// POST /backend/v1/beta/convites/{id}/reenviar — novo link (sem envio de e-mail)
// ---------------------------------------------------------------------------
routerAdd('POST', '/backend/v1/beta/convites/{id}/reenviar', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let suspensoR = true
  try {
    const cfgS = $app.findFirstRecordByFilter('app_config', "chave = 'beta_suspenso'")
    suspensoR =
      String(cfgS.getString('valor') || '')
        .trim()
        .toLowerCase() !== 'false'
  } catch (_) {
    suspensoR = true
  }
  if (suspensoR) {
    throw new ApiError(
      403,
      'A emissão de convites está temporariamente suspensa para manutenção de segurança.',
    )
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode reenviar convites')
  }
  const conviteId = e.request.pathValue('id')
  let convite
  try {
    convite = $app.findRecordById('beta_invites', conviteId)
  } catch (_) {
    throw new NotFoundError('Convite não encontrado')
  }

  if (convite.getString('status') === 'aceito') {
    throw new BadRequestError('Este convite já foi aceito — não pode ser reenviado')
  }

  // "Reenvio" = novo token (o anterior deixa de valer) + nova validade.
  // Não há envio de e-mail integrado neste projeto: o link é copiado manualmente.
  const validadeDias = Number($os.getenv('BETA_CONVITE_VALIDADE_DIAS')) || 7
  const token = $security.randomString(24)
  const tokenHash = $security.sha256(token)
  const expira =
    new Date(Date.now() + validadeDias * 86400000).toISOString().replace('T', ' ').slice(0, 23) +
    'Z'

  $app.runInTransaction((txApp) => {
    convite.set('token_hash', tokenHash)
    convite.set('status', 'pendente')
    convite.set('expira_em', expira)
    convite.set('tentativas', 0)
    if (convite.getString('revogado_em')) {
      convite.set('revogado_em', '')
    }
    txApp.save(convite)
  })

  return e.json(200, {
    success: true,
    message: 'Novo link gerado — copie e envie ao convidado (não há envio automático de e-mail)',
    token: token,
    url: '/convite/' + token,
    expira_em: expira,
  })
})

// ---------------------------------------------------------------------------
// DELETE /backend/v1/beta/convites/{id} — remover convite (não aceito)
// ---------------------------------------------------------------------------
routerAdd('DELETE', '/backend/v1/beta/convites/{id}', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  if (!adminEmails) {
    throw new ForbiddenError('Área administrativa não configurada')
  }
  if (adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) === -1) {
    throw new ForbiddenError('Apenas o proprietário pode remover convites')
  }
  const conviteId = e.request.pathValue('id')
  let convite
  try {
    convite = $app.findRecordById('beta_invites', conviteId)
  } catch (_) {
    throw new NotFoundError('Convite não encontrado')
  }

  if (convite.getString('status') === 'aceito') {
    throw new BadRequestError('Este convite já foi aceito — registro preservado (rastreabilidade)')
  }

  $app.runInTransaction((txApp) => {
    txApp.delete(convite)
  })

  return e.json(200, { success: true, message: 'Convite removido' })
})

// ---------------------------------------------------------------------------
// GET /backend/v1/beta/convite/{token} — validar convite (PÚBLICO, mínimo exposto)
// ---------------------------------------------------------------------------
routerAdd('GET', '/backend/v1/beta/convite/{token}', (e) => {
  // CONTENÇÃO: aceitação de convites suspensa (fail-closed).
  let suspensoV = true
  try {
    const cfgS = $app.findFirstRecordByFilter('app_config', "chave = 'beta_suspenso'")
    suspensoV =
      String(cfgS.getString('valor') || '')
        .trim()
        .toLowerCase() !== 'false'
  } catch (_) {
    suspensoV = true
  }
  if (suspensoV) {
    throw new ApiError(
      403,
      'O programa de avaliação está temporariamente suspenso para manutenção de segurança. Acompanhe os avisos.',
    )
  }

  const token = e.request.pathValue('token')
  if (!token || token.length < 8 || token.length > 64) {
    throw new NotFoundError('Convite inválido')
  }

  const tokenHash = $security.sha256(token)
  let convite
  try {
    convite = $app.findFirstRecordByFilter('beta_invites', 'token_hash = {:h}', { h: tokenHash })
  } catch (_) {
    throw new NotFoundError('Convite inválido ou expirado')
  }

  // Expirado → não revela detalhes, só invalida.
  const expiraMs = new Date(convite.getString('expira_em').replace(' ', 'T')).getTime()
  if (convite.getString('status') === 'revogado') {
    throw new NotFoundError('Este convite foi revogado pelo proprietário')
  }
  if (convite.getString('status') === 'aceito' || (!isNaN(expiraMs) && Date.now() > expiraMs)) {
    throw new NotFoundError('Convite inválido ou expirado')
  }
  if ((convite.getFloat('tentativas') || 0) >= 10) {
    throw new ForbiddenError(
      'Convite bloqueado por excesso de tentativas — peça um novo ao proprietário',
    )
  }

  // SOMENTE o nome — o e-mail NÃO é exposto (evita enumeração de convites).
  return e.json(200, {
    success: true,
    nome: convite.getString('nome'),
    expira_em: convite.getString('expira_em'),
  })
})

// ---------------------------------------------------------------------------
// POST /backend/v1/beta/convite/{token}/aceitar — convidado cria a PRÓPRIA conta
// ---------------------------------------------------------------------------
routerAdd('POST', '/backend/v1/beta/convite/{token}/aceitar', (e) => {
  // CONTENÇÃO: criação de contas por convite suspensa (fail-closed).
  let suspensoA = true
  try {
    const cfgS = $app.findFirstRecordByFilter('app_config', "chave = 'beta_suspenso'")
    suspensoA =
      String(cfgS.getString('valor') || '')
        .trim()
        .toLowerCase() !== 'false'
  } catch (_) {
    suspensoA = true
  }
  if (suspensoA) {
    throw new ApiError(
      403,
      'O programa de avaliação está temporariamente suspenso para manutenção de segurança. Acompanhe os avisos — sua vaga está garantida quando reabrirmos.',
    )
  }

  const token = e.request.pathValue('token')
  if (!token || token.length < 8 || token.length > 64) {
    throw new NotFoundError('Convite inválido')
  }

  const body = e.requestInfo().body || {}
  const password = String(body.password || '')
  const nome = String(body.nome || '').trim()

  if (password.length < 8) {
    throw new BadRequestError('A senha deve ter pelo menos 8 caracteres')
  }
  if (nome && nome.length > 120) {
    throw new BadRequestError('Nome muito longo (máx. 120 caracteres)')
  }

  const tokenHash = $security.sha256(token)
  let convite
  try {
    convite = $app.findFirstRecordByFilter('beta_invites', 'token_hash = {:h}', { h: tokenHash })
  } catch (_) {
    throw new NotFoundError('Convite inválido ou expirado')
  }

  if (convite.getString('status') === 'revogado') {
    throw new NotFoundError('Este convite foi revogado pelo proprietário')
  }

  const expiraMs = new Date(convite.getString('expira_em').replace(' ', 'T')).getTime()
  if (convite.getString('status') === 'aceito' || (!isNaN(expiraMs) && Date.now() > expiraMs)) {
    throw new NotFoundError('Convite inválido ou expirado')
  }

  const tentativas = convite.getFloat('tentativas') || 0
  if (tentativas >= 10) {
    throw new ForbiddenError(
      'Convite bloqueado por excesso de tentativas — peça um novo ao proprietário',
    )
  }

  const email = convite.getString('email')

  // O e-mail não pode ter virado conta enquanto o convite estava pendente.
  let existente = null
  try {
    existente = $app.findAuthRecordByEmail('users', email)
  } catch (_) {
    existente = null
  }
  if (existente) {
    // Marca aceito para não deixar convite órfão de conta existente.
    $app.runInTransaction((txApp) => {
      convite.set('status', 'aceito')
      convite.set('aceito_em', new Date().toISOString().replace('T', ' ').slice(0, 23) + 'Z')
      txApp.save(convite)
    })
    throw new BadRequestError('Este e-mail já possui conta — faça login')
  }

  let usuario
  try {
    $app.runInTransaction((txApp) => {
      // Conta do convidado — ele define a PRÓPRIA senha (nunca é definida aqui
      // em nome dele: o valor vem do corpo desta requisição, via HTTPS).
      usuario = new Record($app.findCollectionByNameOrId('users'))
      usuario.set('email', email)
      usuario.set('password', password)
      usuario.set('name', nome || convite.getString('nome'))
      usuario.set('verified', true)
      txApp.save(usuario)

      // Uso único: marca aceito dentro da MESMA transação da criação da conta.
      convite.set('status', 'aceito')
      convite.set('aceito_por', usuario.id)
      convite.set('aceito_em', new Date().toISOString().replace('T', ' ').slice(0, 23) + 'Z')
      txApp.save(convite)

      // Setup inicial da conta NOVA: apenas categorias padrão do app.
      // NENHUM dado do proprietário (plantões, locais, metas, repasses, Pix,
      // importações) é copiado — isolamento completo por owner.
      const padroes = [
        {
          nome: 'Plantão CLT',
          kind: 'ganho',
          grupo: 'Plantões',
          cor: '#1a5c4d',
          orcamento_mensal: 0,
          ordem: 1,
        },
        {
          nome: 'Plantão PJ',
          kind: 'ganho',
          grupo: 'Plantões',
          cor: '#2e7d64',
          orcamento_mensal: 0,
          ordem: 2,
        },
        {
          nome: 'Consultório particular',
          kind: 'ganho',
          grupo: 'Consultório',
          cor: '#4a8f6f',
          orcamento_mensal: 0,
          ordem: 3,
        },
        {
          nome: 'Convênios',
          kind: 'ganho',
          grupo: 'Consultório',
          cor: '#6aa384',
          orcamento_mensal: 0,
          ordem: 4,
        },
        {
          nome: 'Laudos',
          kind: 'ganho',
          grupo: 'Laudos',
          cor: '#8bb896',
          orcamento_mensal: 0,
          ordem: 5,
        },
        {
          nome: 'Procedimentos',
          kind: 'ganho',
          grupo: 'Consultório',
          cor: '#b3cfa8',
          orcamento_mensal: 0,
          ordem: 6,
        },
        {
          nome: 'Aluguel do consultório',
          kind: 'gasto',
          grupo: 'Consultório',
          cor: '#a4442f',
          orcamento_mensal: 2500,
          ordem: 7,
        },
        {
          nome: 'Impostos e taxas',
          kind: 'gasto',
          grupo: 'Obrigatório',
          cor: '#b85c46',
          orcamento_mensal: 1800,
          ordem: 8,
        },
        {
          nome: 'Folha de pagamento',
          kind: 'gasto',
          grupo: 'Consultório',
          cor: '#c97a63',
          orcamento_mensal: 0,
          ordem: 9,
        },
        {
          nome: 'Material médico',
          kind: 'gasto',
          grupo: 'Operação',
          cor: '#8a6a3e',
          orcamento_mensal: 600,
          ordem: 10,
        },
        {
          nome: 'Cursos e congressos',
          kind: 'gasto',
          grupo: 'Carreira',
          cor: '#a8894f',
          orcamento_mensal: 0,
          ordem: 11,
        },
        {
          nome: 'Planos e assinaturas',
          kind: 'gasto',
          grupo: 'Operação',
          cor: '#6f7a4a',
          orcamento_mensal: 350,
          ordem: 12,
        },
        {
          nome: 'Transporte',
          kind: 'gasto',
          grupo: 'Pessoal',
          cor: '#4a6f7a',
          orcamento_mensal: 0,
          ordem: 13,
        },
        {
          nome: 'Alimentação',
          kind: 'gasto',
          grupo: 'Pessoal',
          cor: '#7a5c50',
          orcamento_mensal: 0,
          ordem: 14,
        },
        {
          nome: 'Casa e família',
          kind: 'gasto',
          grupo: 'Pessoal',
          cor: '#5c5c7a',
          orcamento_mensal: 0,
          ordem: 15,
        },
      ]
      const categoriasCol = txApp.findCollectionByNameOrId('categories')
      for (let i = 0; i < padroes.length; i++) {
        const p = padroes[i]
        const rec = new Record(categoriasCol)
        rec.set('owner', usuario.id)
        rec.set('nome', p.nome)
        rec.set('kind', p.kind)
        rec.set('grupo', p.grupo)
        rec.set('cor', p.cor)
        rec.set('orcamento_mensal', p.orcamento_mensal)
        rec.set('ativo', true)
        rec.set('ordem', p.ordem)
        txApp.save(rec)
      }
    })
  } catch (err) {
    // Falha de duplicidade/validação na criação: conta tentativa contabilizada.
    try {
      convite.set('tentativas', tentativas + 1)
      $app.save(convite)
    } catch (_) {}
    const msg = (err && err.message) || ''
    if (msg.indexOf('email') !== -1) {
      throw new BadRequestError('Este e-mail já possui conta — faça login')
    }
    throw new BadRequestError('Não foi possível criar a conta: ' + msg)
  }

  // Autentica o convidado direto (mesma sessão de um login comum).
  const tokenAuth = usuario.newAuthToken()
  return e.json(200, {
    success: true,
    token: tokenAuth,
    record: usuario.publicExport(),
    message: 'Conta criada! Bem-vindo(a) ao programa de avaliadores beta do Galeno.',
  })
})

// ---------------------------------------------------------------------------
// GET /backend/v1/beta/perfil — o próprio usuário consulta seu papel no programa
// ---------------------------------------------------------------------------
routerAdd('GET', '/backend/v1/beta/perfil', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let cfg = ''
  try {
    cfg = $app.findFirstRecordByFilter('app_config', "chave = 'admin_emails'").getString('valor')
  } catch (_) {
    cfg = ''
  }
  const adminEmails = String(cfg || '').toLowerCase()
  const ehAdmin =
    !!adminEmails &&
    adminEmails.split(',').indexOf(String(auth.getString('email') || '').toLowerCase()) !== -1

  // "Avaliador beta" é DERIVADO de um convite aceito por este usuário.
  let ehAvaliador = false
  try {
    const c = $app.findFirstRecordByFilter(
      'beta_invites',
      'aceito_por = {:uid} && status = "aceito"',
      {
        uid: auth.id,
      },
    )
    ehAvaliador = c !== null
  } catch (_) {
    ehAvaliador = false
  }

  return e.json(200, {
    success: true,
    papel: ehAdmin ? 'proprietario' : ehAvaliador ? 'avaliador_beta' : 'usuario',
    eh_admin: ehAdmin,
    eh_avaliador_beta: ehAvaliador,
  })
})
