routerAdd('POST', '/backend/v1/galeno-ia/imagem-anexo', (e) => {
  if (!e.auth) throw new UnauthorizedError('Usuário não autenticado')
  throw new ApiError(503, 'A análise de imagens e documentos está indisponível no Galeno IA.')
})

// ==================== DELETE do anexo (só o dono; exclusão segura) ====================
routerAdd('DELETE', '/backend/v1/galeno-ia/imagem-anexo/{id}', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')
  const id = e.request.pathValue('id')
  let anexo = null
  try {
    anexo = $app.findRecordById('galeno_ia_anexos', id)
  } catch (_) {
    throw new NotFoundError('Anexo não encontrado')
  }
  if (anexo.getString('owner') !== auth.id) {
    throw new ForbiddenError('Anexo de outro usuário')
  }
  try {
    $app.delete(anexo) // PocketBase remove o arquivo físico junto
  } catch (err) {
    console.error('galeno-ia anexo delete: falha', err)
    throw new ApiError(500, 'Falha ao excluir o anexo')
  }
  return e.json(200, { excluido: true })
})
