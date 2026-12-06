// Rotas antigas respondem explicitamente aos clientes instalados.
routerAdd('POST', '/backend/v1/galeno-ia/chat', (e) => {
  if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
  throw new ApiError(410, 'Atualize o Galeno para usar o chat Cofly.')
})

routerAdd('GET', '/backend/v1/galeno-ia/conversas', (e) => {
  if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
  throw new ApiError(410, 'O Galeno IA usa conversas temporárias.')
})

routerAdd('GET', '/backend/v1/galeno-ia/conversas/{id}', (e) => {
  if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
  throw new ApiError(410, 'O Galeno IA usa conversas temporárias.')
})
