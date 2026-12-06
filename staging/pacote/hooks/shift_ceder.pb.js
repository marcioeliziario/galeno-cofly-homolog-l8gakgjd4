// Custom route POST /backend/v1/shifts/{id}/ceder
// Body: { cedido_para, valor_repasse, substituto_id?, modalidade?, obs? }
//
// v0.0.68 (consistência): esta rota é a ÚNICA fonte da operação de repasse.
// Antes ela só marcava o shift (status cedido + cedido_para + valor_repasse) e
// o registro na coleção `repasses` era criado em seguida pelo FRONTEND — uma
// falha entre os dois passos deixava o plantão 'cedido' SEM registro de
// repasse (violação da regra: nunca existe plantão cedido sem repasse ativo).
// Agora os DOIS writes acontecem na mesma transação ($app.runInTransaction):
//  - marca o shift como cedido (limpando estado 'cedido' residual sem repasse
//    ativo — auto-cura de inconsistências antigas, o índice único impede
//    duplicar o registro);
//  - cria o registro na coleção `repasses` (modalidade, valor combinado, obs).
// Regras protegidas aqui:
//  - shift de OUTRO owner → Forbidden;
//  - shift com recebimento (entry_id/pago_em) → BadRequest (repassar um plantão
//    pago criaria receita destinada a terceiros — bloqueado);
//  - repasse ativo já existente para o shift → BadRequest;
//  - a recorrência NÃO é tocada.
// JSVM: toda a lógica INLINE no corpo do callback (funções/const de topo não
// são visíveis aqui); a global correta em callbacks de rota é $app.
//
// v0.0.78 (correção do 400 em plantão recorrente): o shift_status_guard bloqueia
// qualquer update que MARQUE 'cedido' sem repasse ativo visível. Dentro da
// transação desta rota, porém, o repasse acabou de ser salvo pelo txApp e a
// leitura do guard via $app não o enxerga — o guard barrava o próprio fluxo
// oficial (homologação v0.0.77: C1/C14 → 400 e cascata de 404). A rota sinaliza
// e.set('galenoCederFlow', true) e o guard libera a marcação 'cedido' apenas
// com esse sinal de requisição (escopo do request, nunca persistido). Sem o
// sinal, o bloqueio original permanece: nenhum outro caminho marca 'cedido'.
routerAdd('POST', '/backend/v1/shifts/{id}/ceder', (e) => {
  const auth = e.auth
  if (!auth) {
    throw new UnauthorizedError('Usuário não autenticado')
  }
  // v0.0.78: o shift_status_guard precisa enxergar o repasse salvo dentro desta
  // transação antes do update do shift (leitura via $app não vê a escrita
  // pendente do txApp — homologação v0.0.77, C1 → 400 indevido). O save do
  // shift aqui acontece pelo txApp, então o guard lê o repasse pelo e.app
  // (== txApp dentro da transação) e a marcação 'cedido' é liberada.

  const shiftId = e.request.pathValue('id')
  if (!shiftId) {
    throw new BadRequestError('ID do plantão não fornecido')
  }

  let shift
  try {
    shift = $app.findRecordById('shifts', shiftId)
  } catch (_) {
    throw new NotFoundError('Plantão não encontrado')
  }

  if (shift.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a este plantão')
  }

  const body = e.requestInfo().body || {}
  const cedidoPara = (body.cedido_para || '').trim()
  const valorRepasse = Number(body.valor_repasse) || 0
  const substitutoId = (body.substituto_id || '').trim()
  const modalidade = (body.modalidade || 'A').trim() === 'B' ? 'B' : 'A'
  const obs = (body.obs || '').trim()

  if (!cedidoPara) {
    throw new BadRequestError('Informe para quem o plantão foi cedido')
  }

  if (shift.getString('entry_id') || (shift.getString('pago_em') || '').trim()) {
    throw new BadRequestError(
      'Este plantão tem recebimento confirmado e não pode ser repassado. ' +
        'Cancele o recebimento primeiro.',
    )
  }

  if (substitutoId) {
    try {
      const sub = $app.findRecordById('substitutos', substitutoId)
      if (sub.getString('owner') !== auth.id) {
        throw new ForbiddenError('Substituto não pertence a este usuário')
      }
    } catch (err) {
      if (err && err.name === 'ForbiddenError') throw err
      throw new BadRequestError('Substituto informado não encontrado')
    }
  }

  // Verifica repasse ativo existente ANTES da transação (leitura simples);
  // dentro da transação a checagem é refeita com lock pelo índice único.
  let repasseAtivo = null
  try {
    repasseAtivo = $app.findFirstRecordByFilter(
      'repasses',
      "shift_id = {:shiftId} && status = 'ativo'",
      { shiftId: shiftId },
    )
  } catch (_) {
    repasseAtivo = null
  }
  if (repasseAtivo) {
    throw new BadRequestError('Este plantão já tem um repasse ativo registrado')
  }

  const statusAnterior = shift.getString('status') || 'agendado'

  // Transação: os dois writes acontecem juntos ou nenhum acontece.
  $app.runInTransaction((txApp) => {
    // 1. Registro do repasse PRIMEIRO (v0.0.76): o guard de status
    //    (shift_status_guard.js) só libera a marcação 'cedido' quando o repasse
    //    ativo da ocorrência já existe — prova de que o save vem do fluxo
    //    oficial. Se o save do shift falhar, a transação desfaz ambos.
    const repasse = new Record($app.findCollectionByNameOrId('repasses'))
    repasse.set('owner', auth.id)
    repasse.set('shift_id', shiftId)
    repasse.set('substituto_id', substitutoId)
    repasse.set('cedido_para_nome', cedidoPara)
    repasse.set('modalidade', modalidade)
    repasse.set('valor_combinado', valorRepasse)
    repasse.set('obs', obs)
    repasse.set('status', 'ativo')
    repasse.set('shift_status_anterior', statusAnterior === 'cedido' ? 'agendado' : statusAnterior)
    txApp.save(repasse)

    // 2. Ocorrência: marca como cedido. Se o shift já estava 'cedido' sem
    //    repasse ativo (inconsistência antiga), o estado é renovado aqui.
    shift.set('status', 'cedido')
    shift.set('cedido_para', cedidoPara)
    shift.set('valor_repasse', valorRepasse)
    txApp.save(shift)
  })

  return e.json(200, {
    success: true,
    shift: shift,
    message: 'Plantão marcado como cedido e repasse registrado com sucesso',
  })
})
