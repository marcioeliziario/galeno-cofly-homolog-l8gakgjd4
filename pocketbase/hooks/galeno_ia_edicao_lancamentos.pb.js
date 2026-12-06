// Galeno IA B2: edicao controlada de entries, sem efeitos em outras colecoes.
// Requer migração 9097. A IA nao recebe endpoints de escrita: o app autenticado
// prepara a proposta, exibe antes/depois e submete confirmacao explicita.
// JSVM do PocketBase: funcoes auxiliares exclusivamente dentro de callbacks.
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/preparar-edicao-lancamento',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuario nao autenticado')
    const body = e.requestInfo().body || {}
    const id = String(body.entry_id || '').trim()
    if (!id) throw new BadRequestError('entry_id obrigatorio')
    const campos = body.campos
    if (!campos || typeof campos !== 'object' || Array.isArray(campos)) {
      throw new BadRequestError('Campos de edicao obrigatorios')
    }
    const chaves = Object.keys(campos)
    if (!chaves.length || chaves.some((k) => !['descricao', 'valor', 'obs'].includes(k))) {
      throw new BadRequestError('Apenas descricao, valor e obs podem ser editados pela IA')
    }
    let entry
    try {
      entry = $app.findRecordById('entries', id)
    } catch (_) {
      throw new NotFoundError('Lancamento nao encontrado')
    }
    if (entry.getString('owner') !== e.auth.id) {
      throw new NotFoundError('Lancamento nao encontrado')
    }
    if (entry.getBool('recorrente')) {
      throw new BadRequestError('Lancamento recorrente: altere pela tela de Lancamentos')
    }
    // Sem edicao de recebimentos de plantoes ou aportes vinculados.
    // Em erro do banco, bloquear por seguranca em vez de supor lista vazia.
    try {
      const vinculados = $app.findRecordsByFilter(
        'shifts',
        'owner = {:owner} && entry_id = {:entry}',
        '',
        1,
        0,
        { owner: e.auth.id, entry: id },
      )
      const aportes = $app.findRecordsByFilter(
        'goal_movements',
        'owner = {:owner} && entry_id = {:entry}',
        '',
        1,
        0,
        { owner: e.auth.id, entry: id },
      )
      if (vinculados.length || aportes.length) {
        throw new BadRequestError(
          'Lancamento vinculado a plantao ou meta: edite na tela correspondente',
        )
      }
    } catch (err) {
      if (err instanceof BadRequestError) throw err
      throw new ApiError(503, 'Nao foi possivel verificar os vinculos deste lancamento')
    }

    const atual = {
      descricao: entry.getString('descricao'),
      valor: entry.getFloat('valor'),
      obs: entry.getString('obs'),
      data: (entry.getString('data') || '').slice(0, 10),
      tipo: entry.getString('tipo'),
      category_id: entry.getString('category_id'),
      updated: entry.getString('updated'),
    }
    const proposto = { descricao: atual.descricao, valor: atual.valor, obs: atual.obs }
    if (Object.prototype.hasOwnProperty.call(campos, 'descricao')) {
      if (
        typeof campos.descricao !== 'string' ||
        !campos.descricao.trim() ||
        campos.descricao.trim().length > 200
      ) {
        throw new BadRequestError('Descricao invalida (1 a 200 caracteres)')
      }
      proposto.descricao = campos.descricao.trim()
    }
    if (Object.prototype.hasOwnProperty.call(campos, 'valor')) {
      if (
        typeof campos.valor !== 'number' ||
        !Number.isFinite(campos.valor) ||
        campos.valor <= 0 ||
        campos.valor > 100000000
      ) {
        throw new BadRequestError('Valor numerico invalido')
      }
      proposto.valor = Math.round(campos.valor * 100) / 100
      if (proposto.valor <= 0) throw new BadRequestError('Valor numerico invalido')
    }
    if (Object.prototype.hasOwnProperty.call(campos, 'obs')) {
      if (typeof campos.obs !== 'string' || campos.obs.length > 500) {
        throw new BadRequestError('Observacao muito longa ou invalida')
      }
      proposto.obs = campos.obs
    }
    if (
      atual.descricao === proposto.descricao &&
      atual.valor === proposto.valor &&
      atual.obs === proposto.obs
    ) {
      throw new BadRequestError('Nenhuma alteracao informada')
    }
    if (!atual.updated) throw new ApiError(503, 'Lancamento sem versao para atualizacao segura')
    // Geracao criptografica oficial do PocketBase, obrigatoria para autorizar
    // uma futura gravacao. Falha fechada se a API segura nao estiver acessivel.
    if (typeof $security === 'undefined' || typeof $security.randomString !== 'function') {
      throw new ApiError(503, 'Geracao segura de confirmacao indisponivel')
    }
    const codigo = 'gp_' + $security.randomString(20)
    if (!/^gp_[A-Za-z0-9]{20}$/.test(codigo)) {
      throw new ApiError(503, 'Nao foi possivel gerar confirmacao segura')
    }
    const vence = new Date(Date.now() + 15 * 60 * 1000).toISOString()
    const dados = { op: 'editar', entry_id: id, atual, proposto }
    const proposta = new Record($app.findCollectionByNameOrId('galeno_propostas'))
    proposta.set('owner', e.auth.id)
    proposta.set('tipo', 'lancamento_edicao')
    proposta.set('codigo', codigo)
    proposta.set('estado', 'ativa')
    proposta.set('dados_json', JSON.stringify(dados))
    proposta.set('chave_dedup', 'edentry|' + id + '|' + codigo)
    proposta.set('valida_ate', vence)
    proposta.set('executada', false)
    proposta.set('criado_via', 'galeno_operacional')
    $app.save(proposta)
    return e.json(200, {
      previa: { op: 'editar', entry_id: id, atual, proposto },
      proposta: { id: proposta.id, codigo, valida_ate: vence, estado: 'ativa' },
      executado: false,
    })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/galeno-ia/confirmar-edicao-lancamento',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuario nao autenticado')
    const body = e.requestInfo().body || {}
    const id = String(body.proposta_id || '').trim()
    const codigo = String(body.codigo || '').trim()
    if (!id || !codigo) throw new BadRequestError('Proposta e codigo obrigatorios')
    let p
    try {
      p = $app.findRecordById('galeno_propostas', id)
    } catch (_) {
      throw new NotFoundError('Proposta nao encontrada')
    }
    if (p.getString('owner') !== e.auth.id || p.getString('tipo') !== 'lancamento_edicao') {
      throw new NotFoundError('Proposta nao encontrada')
    }
    if (p.getString('codigo') !== codigo) {
      throw new ForbiddenError('Codigo de confirmacao invalido')
    }
    if (p.getString('estado') === 'confirmada' && p.getBool('executada')) {
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Edicao anteriormente confirmada; nenhum registro duplicado',
        proposta: { id, estado: 'confirmada' },
      })
    }
    if (p.getString('estado') !== 'ativa') throw new BadRequestError('Proposta nao esta ativa')
    // PocketBase pode serializar datas UTC com espaço em vez de "T".
    // Comparação lexicográfica com ISO marcaria propostas futuras como vencidas.
    const validadeEmMs = (v) => Date.parse(String(v || '').replace(' ', 'T'))
    const vence = validadeEmMs(p.getString('valida_ate'))
    if (!Number.isFinite(vence) || vence <= Date.now()) {
      throw new BadRequestError('Proposta expirada, solicite nova previa')
    }
    let dados
    try {
      dados = JSON.parse(p.getString('dados_json') || '')
    } catch (_) {
      throw new BadRequestError('Dados da proposta invalidos')
    }
    if (!dados || dados.op !== 'editar' || !dados.entry_id || !dados.atual || !dados.proposto)
      throw new BadRequestError('Proposta invalida')
    let resultado = null
    $app.runInTransaction((tx) => {
      const p2 = tx.findRecordById('galeno_propostas', id)
      if (p2.getString('owner') !== e.auth.id || p2.getString('tipo') !== 'lancamento_edicao') {
        throw new NotFoundError('Proposta nao encontrada')
      }
      if (p2.getString('codigo') !== codigo) throw new ForbiddenError('Codigo incorreto')
      if (p2.getString('estado') === 'confirmada' && p2.getBool('executada')) {
        resultado = { repetido: true }
        return
      }
      const venceTx = validadeEmMs(p2.getString('valida_ate'))
      if (
        p2.getString('estado') !== 'ativa' ||
        !Number.isFinite(venceTx) ||
        venceTx <= Date.now()
      ) {
        throw new BadRequestError('Proposta nao esta mais ativa')
      }
      // A proposta deve permanecer inalterada entre a primeira leitura e o commit.
      if (p2.getString('dados_json') !== p.getString('dados_json')) {
        throw new BadRequestError('Proposta alterada desde a previa')
      }
      let entry
      try {
        entry = tx.findRecordById('entries', dados.entry_id)
      } catch (_) {
        throw new BadRequestError('Lancamento nao existe mais')
      }
      const a = dados.atual
      const n = dados.proposto
      if (entry.getString('owner') !== e.auth.id) {
        throw new NotFoundError('Lancamento nao encontrado')
      }
      if (
        entry.getString('updated') !== a.updated ||
        entry.getString('descricao') !== a.descricao ||
        entry.getFloat('valor') !== a.valor ||
        entry.getString('obs') !== a.obs ||
        entry.getString('tipo') !== a.tipo ||
        entry.getString('category_id') !== a.category_id ||
        (entry.getString('data') || '').slice(0, 10) !== a.data ||
        entry.getBool('recorrente')
      ) {
        throw new BadRequestError('Lancamento alterado desde a previa')
      }
      if (
        typeof n.descricao !== 'string' ||
        !n.descricao.trim() ||
        n.descricao.length > 200 ||
        typeof n.obs !== 'string' ||
        n.obs.length > 500 ||
        typeof n.valor !== 'number' ||
        !Number.isFinite(n.valor) ||
        !(n.valor > 0) ||
        n.valor > 100000000
      ) {
        throw new BadRequestError('Dados propostos invalidos')
      }
      // Revalidacao na transacao para impedir vinculos adicionados apos a previa.
      const query = { owner: e.auth.id, entry: entry.id }
      const linkedShifts = tx.findRecordsByFilter(
        'shifts',
        'owner = {:owner} && entry_id = {:entry}',
        '',
        1,
        0,
        query,
      )
      const linkedGoals = tx.findRecordsByFilter(
        'goal_movements',
        'owner = {:owner} && entry_id = {:entry}',
        '',
        1,
        0,
        query,
      )
      if (linkedShifts.length || linkedGoals.length) {
        throw new BadRequestError('Lancamento ganhou vinculo financeiro depois da previa')
      }
      entry.set('descricao', n.descricao)
      entry.set('valor', n.valor)
      entry.set('obs', n.obs)
      tx.save(entry)
      p2.set('estado', 'confirmada')
      p2.set('executada', true)
      p2.set('executada_em', new Date().toISOString())
      tx.save(p2)
      resultado = { repetido: false, entry_id: entry.id }
    })
    return e.json(200, {
      success: true,
      repetido: resultado.repetido,
      message: resultado.repetido ? 'Edicao anteriormente confirmada' : 'Lancamento atualizado',
      entry_id: resultado.entry_id || dados.entry_id,
      proposta: { id, estado: 'confirmada' },
    })
  },
  $apis.requireAuth(),
)
