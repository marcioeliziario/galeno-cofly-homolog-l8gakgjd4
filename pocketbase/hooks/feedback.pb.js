// v0.0.81 — Canal de feedback discreto ("Enviar sugestão / Relatar problema").
//
// Rotas:
//   GET  /backend/v1/feedback        → lista os relatos DO PRÓPRIO usuário
//       (o usuário enxerga o que enviou; a consulta de TODOS os relatos é
//       exclusiva da área administrativa do proprietário).
//   POST /backend/v1/feedback        → cria relato: { tipo, tela?, descricao }
//       (tipo: problema | sugestao | duvida). Nenhum dado médico/financeiro ou
//       credencial é anexado automaticamente — apenas o que o usuário digitar.
//
// O proprietário consulta TODOS os relatos em GET /backend/v1/beta/feedback e
// os marca como tratados em POST /backend/v1/beta/feedback/{id} — definidas em
// beta_invites.js (mesma guarda de administrador por ADMIN_EMAILS).
//
// JSVM: lógica inline nos callbacks; global correta em rotas é $app.

routerAdd('POST', '/backend/v1/feedback', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  const body = e.requestInfo().body || {}
  const tipo = String(body.tipo || '').trim()
  const tela = String(body.tela || '').trim()
  const descricao = String(body.descricao || '').trim()

  if (['problema', 'sugestao', 'duvida'].indexOf(tipo) === -1) {
    throw new BadRequestError('Informe o tipo do relato (problema, sugestão ou dúvida)')
  }
  if (!descricao) {
    throw new BadRequestError('Descreva o problema ou a sugestão')
  }
  if (descricao.length > 2000) {
    throw new BadRequestError('Descrição muito longa (máx. 2000 caracteres)')
  }
  if (tela.length > 120) {
    throw new BadRequestError('Nome da tela muito longo (máx. 120 caracteres)')
  }

  let relato
  $app.runInTransaction((txApp) => {
    relato = new Record($app.findCollectionByNameOrId('beta_feedback'))
    relato.set('owner', auth.id)
    relato.set('tipo', tipo)
    relato.set('tela', tela)
    relato.set('descricao', descricao)
    relato.set('status', 'novo')
    txApp.save(relato)
  })

  return e.json(200, {
    success: true,
    message: 'Relato enviado. Obrigado por ajudar a melhorar o Galeno!',
    id: relato.id,
  })
})

routerAdd('GET', '/backend/v1/feedback', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }

  let lista = []
  try {
    lista = $app.findRecordsByFilter('beta_feedback', 'owner = {:uid}', '-created', 50, 0, {
      uid: auth.id,
    })
  } catch (_) {
    lista = []
  }

  const itens = []
  for (let i = 0; i < lista.length; i++) {
    const r = lista[i]
    itens.push({
      id: r.id,
      tipo: r.getString('tipo'),
      tela: r.getString('tela'),
      descricao: r.getString('descricao'),
      status: r.getString('status'),
      created: r.getString('created'),
    })
  }

  return e.json(200, { success: true, relatos: itens })
})
