// owner_guard.js — v0.0.88 (correção de produto achada pelo teste de isolamento).
//
// BUG: as coleções de usuário tinham createRule apenas "@request.auth.id != ''",
// o que permitia a um usuário autenticado criar registros com owner de
// TERCEIRO (comprovado no teste de isolamento v2: C-places-create-owner-A
// recebeu 200 ao criar em `places` com owner de outro usuário).
//
// Correção mínima e fail-closed, em duas camadas:
//
//  1. CRIAÇÃO (onRecordCreateRequest): o owner é FORÇADO para o usuário
//     autenticado; se vier preenchido com outro usuário, a criação é
//     rejeitada (400). Nunca sobrescreve silenciosamente um owner de terceiro.
//
//  2. ATUALIZAÇÃO (onRecordUpdateRequest): o owner NÃO pode mudar depois de
//     criado — um PATCH que tente transferir o registro para outro usuário é
//     rejeitado. (A updateRule já garante que só o dono edita; aqui fechamos a
//     transferência de propriedade dentro do próprio registro.)
//
// Compatibilidade com os fluxos internos (verificado contra os hooks do projeto):
//  - Rotas transacionais (/ceder, /desfazer, /pagamentos, /estornar, /receber,
//    geração de recorrência, aceite de convite, seed de categorias) gravam com
//    txApp.save/$app.save — saves INTERNOS não disparam onRecord*Request, só a
//    API de coleções. Logo continuam funcionando sem alteração.
//  - Superuser (painel/admin) continua podendo criar/atualizar em nome de
//    qualquer usuário.
//  - Hooks de update existentes (shift_status_guard etc.) leem a transação via
//    e.app — este guard não faz leitura de dados, só valida e.auth/e.record,
//    portanto não interfere.
//  - A coleção `users` NÃO está no guard (não tem campo owner); autopromoção
//    de eh_admin segue sendo negada pela ausência de regra + o teste cobre.
//
// Lista auditada contra o schema real (src/lib/pocketbase/schema.json,
// gerado em 2026-11-19T02:01Z): TODAS as 20 coleções "base" têm relation owner.
// (beta_invites não tinha regra nenhuma e não estava na lista v0.0.87 — incluída
// por completude; sua escrita é toda interna/superuser.)
//
// Registro no padrão COMPROVADO deste projeto (cf. shift_status_guard.js:
// onRecordUpdate(fn, 'tag')) — um handler por coleção, via loop de topo.
// Nada de escopo de topo é referenciado DENTRO dos callbacks.

const GUARD_COLECOES = [
  'places',
  'categories',
  'entries',
  'goals',
  'goal_movements',
  'shifts',
  'shift_exceptions',
  'recurrences',
  'substitutos',
  'repasses',
  'repasse_pagamentos',
  'cashflow_recurrences',
  'cashflow_items',
  'cashflow_balances',
  'cashflow_payments',
  'import_jobs',
  'import_rows',
  'import_settings',
  'beta_feedback',
  'beta_invites',
]

function guardOnCreate(e) {
  const auth = e.auth
  if (!auth || !auth.id) {
    // Sem auth, a createRule existente (que exige login) já bloqueia.
    e.next()
    return
  }
  // Superuser mantém poder de criar em nome de usuários (painel/admin).
  try {
    if (auth.collection().name === '_superusers') {
      e.next()
      return
    }
  } catch (_) {}

  const enviado = e.record.getString('owner')
  if (enviado && enviado !== auth.id) {
    // owner de TERCEIRO é rejeitado — não sobrescreve em silêncio.
    throw new BadRequestError('owner deve ser o próprio usuário autenticado.')
  }
  if (!enviado) {
    e.record.set('owner', auth.id)
  }
  e.next()
}

function guardOnUpdate(e) {
  const auth = e.auth
  if (!auth || !auth.id) {
    e.next()
    return
  }
  try {
    if (auth.collection().name === '_superusers') {
      e.next()
      return
    }
  } catch (_) {}

  // Se o PATCH não toca o campo owner, ele mantém o valor gravado (o dono
  // mesmo) — segue. Se tenta gravar owner de outro usuário, rejeita.
  const novoOwner = e.record.getString('owner')
  if (novoOwner && novoOwner !== auth.id) {
    throw new BadRequestError('owner não pode ser alterado após a criação.')
  }
  e.next()
}

for (let i = 0; i < GUARD_COLECOES.length; i++) {
  onRecordCreateRequest(guardOnCreate, GUARD_COLECOES[i])
  onRecordUpdateRequest(guardOnUpdate, GUARD_COLECOES[i])
}
