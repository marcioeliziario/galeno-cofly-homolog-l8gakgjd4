// v0.0.18 — Hook de pagamentos/liquidação de compromissos (transacional).
//
// v0.0.18 (0.0.56, homologação): CAUSA DO HTTP 400 CONFIRMADA pelo executor §8.4
// (POST da conta A, dona do item, 06/12/2026 15:32:56 UTC → "could not convert
// [object Object] to error"). Causa: o callback de runInTransaction RETORNAVA
// objetos JS (`return { ... }`); em goja o callback é convertido para Go
// `func(txApp) error` e um retorno objeto não converte para a interface error.
// Padrão aplicado: variável `result` declarada FORA da transação, atribuída
// DENTRO do callback, callback TERMINA SEM `return` de objetos; erros sempre
// instâncias Error reais (BadRequestError). Comportamento externo idêntico
// (mesma resposta 200/400; atomicidade, idempotência por key, saldo e
// isolamento por dono preservados).
//
// v0.0.17 (0.0.54, homologação): diagnóstico de logs nos ramos de 400 —
// `compromisso não encontrado` distingue (APENAS em log de servidor, nunca na
// resposta ao cliente) id inexistente de dono divergente.
// Comportamento externo idêntico ao pacote original (v0.0.16): mesma resposta
// 400 genérica, sem revelar existência de registro de outro dono.
//
// POST /backend/v1/cashflow/{id}/pagar
//   body: { valor, data_efetiva, obs?, key }
//
// Regras do escopo:
//  - TUDO dentro de runInTransaction (atômico; duplicidade simultânea não
//    passa duas vezes pelo mesmo saldo).
//  - Idempotência por cashflow_payments.(owner, item_id, key) — repetir a
//    mesma requisição NÃO cria um segundo pagamento (resposta idêntica).
//  - Liquidação acima do saldo pendente → 400 (tratamento explícito do
//    excedente; o frontend nunca envia mais que o saldo).
//  - Situação atualizada automaticamente: pendente → parcial → liquidado.
//  - NÃO cria lançamentos financeiros (sem dupla contabilização): o fluxo de
//    caixa lê cashflow_items/payments direto (engine v0.0.16).
//  - Isolamento por dono (owner do registro tem que ser o chamante).
//
// JSVM: toda a lógica INLINE no callback (const/funções de topo não são
// visíveis dentro de callbacks).
routerAdd(
  'POST',
  '/backend/v1/cashflow/{id}/pagar',
  (e) => {
    const auth = e.auth
    if (!auth) {
      return e.json(401, { success: false, error: 'não autenticado' })
    }
    const ownerId = auth.id
    const id = e.request.pathValue('id')

    let body
    try {
      body = e.requestInfo().body
    } catch (_) {
      body = {}
    }
    const valor = Math.round((parseFloat(body.valor) || 0) * 100) / 100
    const dataEfetiva = String(body.data_efetiva || '').split(' ')[0]
    const obs = String(body.obs || '')
    const key = String(body.key || '')

    if (!(valor > 0)) {
      return e.json(400, { success: false, error: 'valor do pagamento deve ser positivo' })
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataEfetiva)) {
      return e.json(400, { success: false, error: 'data efetiva inválida (YYYY-MM-DD)' })
    }
    if (!key) {
      return e.json(400, { success: false, error: 'key de idempotência obrigatória' })
    }

    let result = null
    try {
      $app.runInTransaction((txApp) => {
        // ---- 1. compromisso com dono correto
        let item
        try {
          item = txApp.findRecordById('cashflow_items', id)
        } catch (_) {
          console.log('[cashflow-pagar] 400 id-inexistente item=' + id + ' auth=' + ownerId)
          throw new BadRequestError('compromisso não encontrado')
        }
        if (item.getString('owner') !== ownerId) {
          console.log(
            '[cashflow-pagar] 400 dono-divergente item=' +
              id +
              ' auth=' +
              ownerId +
              ' ownerDoItem=' +
              item.getString('owner'),
          )
          throw new BadRequestError('compromisso não encontrado')
        }
        if (item.getString('situacao') === 'cancelado') {
          throw new BadRequestError('compromisso cancelado não aceita pagamentos')
        }

        // ---- 2. idempotência: mesma key ⇒ devolve o estado já consolidado
        const dupFilter =
          "owner = '" + ownerId + "' && item_id = '" + id + "' && key = '" + key + "'"
        const dups = txApp.findRecordsByFilter('cashflow_payments', dupFilter, '', 1, 0)
        if (dups.length > 0) {
          result = {
            duplicado: true,
            situacao: item.getString('situacao'),
            liquidado: item.getFloat('liquidado'),
            saldo: Math.max(0, item.getFloat('valor') - item.getFloat('liquidado')),
          }
          return
        }

        // ---- 3. tratamento explícito do excedente
        const saldoAntes =
          Math.round((item.getFloat('valor') - item.getFloat('liquidado')) * 100) / 100
        if (valor > saldoAntes + 0.004) {
          throw new BadRequestError(
            'pagamento (R$ ' +
              valor.toFixed(2) +
              ') acima do saldo pendente (R$ ' +
              saldoAntes.toFixed(2) +
              ')',
          )
        }

        // ---- 4. registra o pagamento e recalcula a situação
        const payCol = txApp.findCollectionByNameOrId('cashflow_payments')
        const pay = new Record(payCol)
        pay.set('owner', ownerId)
        pay.set('item_id', id)
        pay.set('valor', valor)
        pay.set('data', dataEfetiva + ' 00:00:00.000Z')
        pay.set('obs', obs)
        pay.set('key', key)
        txApp.save(pay)

        const novoLiquidado = Math.round((item.getFloat('liquidado') + valor) * 100) / 100
        item.set('liquidado', novoLiquidado)
        item.set(
          'situacao',
          novoLiquidado >= item.getFloat('valor') - 0.004 ? 'liquidado' : 'parcial',
        )
        item.set('liquidado_em', dataEfetiva + ' 00:00:00.000Z')
        // campos legados espelham a situação para o fluxo de caixa existente
        item.set('status', item.getString('situacao') === 'liquidado' ? 'pago' : 'pendente')
        if (item.getString('situacao') === 'liquidado') {
          item.set('pago_em', dataEfetiva + ' 00:00:00.000Z')
        }
        txApp.save(item)

        result = {
          duplicado: false,
          situacao: item.getString('situacao'),
          liquidado: novoLiquidado,
          saldo: Math.max(0, Math.round((item.getFloat('valor') - novoLiquidado) * 100) / 100),
        }
      })
    } catch (err) {
      const msg = String(err && err.message ? err.message : err)
      console.log('[cashflow-pagar] 400 inesperado item=' + id + ' erro=' + msg)
      return e.json(400, { success: false, error: msg })
    }

    return e.json(200, {
      success: true,
      duplicado: !!result.duplicado,
      situacao: result.situacao,
      liquidado: result.liquidado,
      saldo_pendente: result.saldo,
    })
  },
  $apis.requireAuth(),
)
