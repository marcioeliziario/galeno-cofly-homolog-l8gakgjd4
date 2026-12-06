// Proteção de coerência status × recebimento em shifts (v0.0.26).
//
// Diagnóstico (homologação v0.0.26): o updateRule de shifts é apenas por owner
// ("@request.auth.id != '' && owner = @request.auth.id"), então um PATCH direto
// na coleção (ou qualquer fluxo que salve o registro) podia mudar o status de
// um plantão pago — ou que já tinha lançamento vinculado — para
// "realizado"/"agendado" sem cancelar o recebimento antes. É assim que surge
// plantão com status != pago e entry_id/pago_em preenchidos (caso real:
// dxyxvm9qbwc7rv2, status "realizado" com lançamento g1zixot1mjydsdy e pago_em
// 15/11 — correção pendente de confirmação do usuário, NÃO executada aqui).
//
// Regra imposta por este hook (onRecordUpdate em shifts):
//  1. Um plantão com recebimento ativo (status = pago OU entry_id OU pago_em)
//     não pode enfraquecer esse recebimento por um update comum: não pode sair
//     de "pago" para outro status, nem perder o lançamento (entry_id) ou a
//     data de pagamento (pago_em). O recebimento precisa ser cancelado antes
//     pelo fluxo seguro existente (DELETE /backend/v1/shifts/{id} com
//     cancelar_recebimento — remove o lançamento, limpa pago_em/entry_id e
//     reverte para "agendado").
//  2. Um plantão SEM recebimento ativo pode mudar de status livremente
//     (agendado → realizado, etc.) e ser editado normalmente (obs, valor,
//     horários) — nenhum fluxo legítimo é afetado.
//  3. Edição normal de um plantão pago (obs, horários) continua funcionando:
//     só a mudança que ENFRAQUECE o recebimento é bloqueada.
//
// Fluxos preservados (verificados contra os hooks existentes):
//  - Receber (shift_receber.js): salva com status='pago' + entry_id + pago_em
//    de uma vez sobre um plantão sem recebimento anterior → permitido.
//  - Cancelar recebimento (shift_gestao.js): salva uma única vez com
//    status='agendado', pago_em='' e entry_id='' → o estado novo não tem
//    recebimento nenhum, é exatamente o cancelamento → permitido.
//  - Sincronização de recorrências (recurrences_sync.js): só atualiza plantões
//    agendados futuros (pula pagos/cedidos/realizados/com lançamento) → nunca
//    toca em plantão com recebimento.
//  - Consolidar duplicatas (shifts_duplicates.js): nunca altera plantão
//    protegido (pago/cedido/com lançamento) — exclui apenas os não protegidos.
//
// Superuser-friendly: hooks do PocketBase rodam no lado do servidor e valem
// igualmente para superusers no painel e para a API de registros — a
// inconsistência não pode mais ser criada por nenhum caminho. Todo o corpo do
// callback é INLINE (JSVM do PocketBase não compartilha escopo de topo com
// callbacks).
onRecordUpdate((e) => {
  const record = e.record
  const original = record.original()

  const statusNovo = record.getString('status')
  const statusAntigo = original.getString('status')
  const entryAntigo = original.getString('entry_id')
  const entryNovo = record.getString('entry_id')
  const pagoEmAntigo = (original.getString('pago_em') || '').trim()
  const pagoEmNovo = (record.getString('pago_em') || '').trim()

  // Recebimento ativo no estado salvo (original): status pago, lançamento
  // vinculado ou data de pagamento — qualquer um caracteriza o vínculo.
  const tinhaRecebimento = statusAntigo === 'pago' || !!entryAntigo || !!pagoEmAntigo

  // O fluxo de cancelamento limpa os TRÊS campos no mesmo save; um estado
  // novo sem recebimento nenhum só pode ser o cancelamento.
  const cancelamentoCoerente = statusNovo !== 'pago' && !entryNovo && !pagoEmNovo

  // Enfraquecimento do recebimento: sair de "pago", perder o lançamento ou
  // perder a data de pagamento sem cancelar tudo de uma vez.
  const perdeuStatus = statusAntigo === 'pago' && statusNovo !== 'pago'
  const perdeuEntry = !!entryAntigo && !entryNovo
  const perdeuPagoEm = !!pagoEmAntigo && !pagoEmNovo

  if (tinhaRecebimento && !cancelamentoCoerente && (perdeuStatus || perdeuEntry || perdeuPagoEm)) {
    throw new BadRequestError(
      'Este plantão tem recebimento confirmado (status "' +
        statusAntigo +
        '"' +
        (entryAntigo ? ', lançamento vinculado' : '') +
        (pagoEmAntigo ? ', pago em ' + pagoEmAntigo.split(' ')[0].split('T')[0] : '') +
        '). Para alterar o status, cancele o recebimento primeiro ' +
        '(opção "Cancelar recebimento" no plantão); isso remove o lançamento ' +
        'financeiro vinculado.',
    )
  }

  // v0.0.68: o estado 'cedido' é exclusividade do fluxo de repasse
  // (POST /backend/v1/shifts/{id}/ceder), que grava o repasse E o shift na
  // mesma transação. Nenhum update comum pode MARCAR cedido — isso criaria
  // plantão cedido sem repasse ativo (inconsistência). v0.0.76: a rota /ceder
  // grava o repasse ANTES do shift na transação, então a marcação 'cedido' é
  // liberada aqui SOMENTE quando o repasse ativo da ocorrência JÁ EXISTE
  // (prova de que o save vem do fluxo oficial). Sair de 'cedido' por update
  // comum continua permitido (desfazer legado).
  if (statusNovo === 'cedido' && statusAntigo !== 'cedido') {
    let temRepasseAtivo = false
    try {
      temRepasseAtivo =
        $app.findFirstRecordByFilter('repasses', "shift_id = {:sid} && status = 'ativo'", {
          sid: record.id,
        }) !== null
    } catch (_) {
      temRepasseAtivo = false
    }
    // v0.0.78: a rota oficial /ceder grava o repasse pelo txApp dentro da MESMA
    // transação deste update — escrita pendente invisível a esta leitura via
    // $app (homologação v0.0.77: C1/C14 → 400 em cascata). Refazemos a mesma
    // consulta pelo contexto da transação corrente (e.app), que É o txApp
    // quando o save vem da rota /ceder; em updates comuns e.app === $app e a
    // regra original fica intacta. Sem dupla contagem, sem falha aberta.
    if (e.app !== $app) {
      try {
        temRepasseAtivo =
          e.app.findFirstRecordByFilter('repasses', "shift_id = {:sid} && status = 'ativo'", {
            sid: record.id,
          }) !== null
      } catch (_) {
        temRepasseAtivo = false
      }
    }
    if (!temRepasseAtivo) {
      throw new BadRequestError(
        'Para repassar um plantão use o fluxo "Repassar plantão" (ele registra o ' +
          'repasse junto com o status). Mudança manual de status não marca "cedido".',
      )
    }
  }

  // entry_id é gerenciado apenas pelos fluxos de receber/cancelar: não pode
  // ser criado, trocado ou removido isoladamente por um update comum.
  if (entryNovo !== entryAntigo) {
    const recebendoAgora = statusNovo === 'pago' && !entryAntigo && !pagoEmAntigo && !!entryNovo
    // cancelandoAgora já é coberto pelo cancelamentoCoerente acima (que
    // permitiria a troca entry→'' ); aqui bloqueamos qualquer outra troca.
    const cancelandoAgora = cancelamentoCoerente && !!entryAntigo
    if (!recebendoAgora && !cancelandoAgora) {
      throw new BadRequestError(
        'O lançamento vinculado (entry_id) só pode ser definido pelo fluxo de ' +
          'recebimento ou limpo pelo cancelamento do recebimento.',
      )
    }
  }

  e.next()
}, 'shifts')
