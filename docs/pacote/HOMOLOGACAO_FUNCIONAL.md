# Homologação Funcional — Galeno Cofly (Fase 5)

Backend PocketBase: `galeno-cofly-homolog-0a33a` (URL pública do painel: https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev)
Rodada 0.0.39 — **Etapas 1, 2 e 3 apenas**. Etapa 4 (Cofly real) e Etapa 5 (crons/CORS) NÃO executadas nesta rodada.

Autoinscrição pública: **desativada (mantida)** — regra `create` da coleção `users` é `null` (leitura viva do schema em 2026-12-06; o único caminho de criação de conta no pacote é o convite beta, também suspenso por `beta_suspenso` em app_config). Nenhuma senha, token ou e-mail real identificável consta neste documento (contas referidas como "Conta A" e "Conta B").

---

## 0. Método e limitação declarada

O agente desta rodada **não dispõe de ferramenta HTTP POST** (nem de criação de usuários/registros via API): a leitura de dados viva (`db_query`) é read-only e os POSTs de teste não puderam ser disparados. O que estava ao alcance foi executado e registrado; o que exige POST/cadastro segue como **pendente** com o roteiro exato de execução (seção 5).

Consequência: nenhum teste marcado "aprovado" abaixo depende de suposição — os aprovados são verificações estruturais/código e leituras vivas; os funcionais com token ficam pendentes com procedimento pronto.

---

## 1. Contas sintéticas (Etapa 1)

| Item                                     | Resultado                                                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Criação das contas A e B pela ferramenta | **Pendente** — sem ferramenta de criação (read-only). Roteiro manual na seção 5.1                     |
| Estado da coleção users na leitura viva  | 0 registros (base limpa, nenhuma conta pré-existente)                                                 |
| Autoinscrição pública                    | Mantida desativada (nenhuma rota pública de signup no pacote; fluxo de entrada é só por convite beta) |

Requisitos a cumprir no cadastro manual: duas contas comuns (coleção `users`), dados fictícios, senhas **diferentes** entre si, nunca registradas em arquivo/log/commit.

---

## 2. Segurança (Etapa 2)

### 2a. Login das contas — PENDENTE (depende das contas)

`POST /api/collections/users/auth-with-password` com as credenciais de cada conta; esperado 200 + token.

### 2b. Isolamento entre contas (regras owner)

Verificação **estrutural — APROVADA por leitura das regras vivas** (`db_show_schema`; 27 coleções listadas com regras owner em todas as operações, exceto as exceções registradas) — a prova funcional (com token) fica pendente:

| Coleção                                                                       | Regras vivas (list/view/update/delete)                                                             | Estrutura |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------- |
| shifts                                                                        | `@request.auth.id != '' && owner = @request.auth.id` (todas; update exige `owner:changed = false`) | OK        |
| goals                                                                         | idem                                                                                               | OK        |
| goal_movements                                                                | idem                                                                                               | OK        |
| entries                                                                       | idem                                                                                               | OK        |
| cashflow_items / cashflow_payments / cashflow_recurrences / cashflow_balances | idem                                                                                               | OK        |
| recurrences / shift_exceptions                                                | idem                                                                                               | OK        |
| repasses / repasse_pagamentos                                                 | idem (repasse_pagamentos: só list/view)                                                            | OK        |
| substitutos / shift_templates / day_blocks                                    | idem                                                                                               | OK        |

Prova funcional pendente: com token da Conta B, `GET /api/collections/shifts/records/{id-da-Conta-A}` → esperado 404/403; `PATCH` no mesmo registro → esperado 403/404.

### 2c. POST sem token nas rotas privadas /backend/v1/\* — PENDENTE (execução)

Rotas a testar (confirmadas por leitura integral dos hooks, todas com `$apis.requireAuth()` ou guarda `if (!e.auth) throw UnauthorizedError`):

| Rota (POST)                                | Guarda no código                                        | Teste                                         |
| ------------------------------------------ | ------------------------------------------------------- | --------------------------------------------- |
| `/backend/v1/galeno-ia/cofly/chat`         | galeno_ia_cofly_chat.pb.js — UnauthorizedError sem auth | pendente                                      |
| `/backend/v1/galeno-ia/preparar-proposta`  | galeno_ia_tools.pb.js — UnauthorizedError sem auth      | pendente                                      |
| `/backend/v1/galeno-ia/confirmar-proposta` | galeno_ia_confirmar.pb.js — UnauthorizedError sem auth  | pendente                                      |
| `/backend/v1/goals/{id}/movements`         | goal_movements.pb.js L21-25 — UnauthorizedError         | pendente (usar id fictício válido em formato) |
| `/backend/v1/shifts/{id}/ceder`            | shift_ceder.pb.js L31-35 — UnauthorizedError            | pendente (id fictício)                        |
| `/backend/v1/cashflow/{id}/pagar`          | cashflow_pagar.pb.js L24-27 — e.json(401)               | pendente (id fictício)                        |
| `/backend/v1/repasses/{id}/desfazer`       | repasse_desfazer.pb.js L31-35 — UnauthorizedError       | pendente (id fictício)                        |

Nota: POSTs disparados pelo meio de leitura disponível retornaram 404 do roteador (o método não é suportado por essa via) — isso NÃO conta como teste de segurança; a prova real é curl com corpo (seção 5.2).

### 2d. Operações financeiras — PENDENTE (mesma dependência)

- Sem token: coberto pelos POSTs da 2c (`cashflow/{id}/pagar`, `repasses/{id}/desfazer`).
- Com token de A contra registro de B: esperado — `cashflow_pagar` L62-64 (dono errado → BadRequest/400 sem revelar existência); `repasse_desfazer` L49-51 (dono errado → Forbidden/403); `shift_ceder` L54-56 (Forbidden/403). Prova funcional pendente.

### 2e. Sem gravação antes da confirmação — APROVADO por código + estado do banco (rota preparada nesta rodada, não chamada)

| Verificação                                                                                                                                                              | Método                                            | Resultado              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ---------------------- |
| `preparar-proposta` grava SOMENTE em `galeno_propostas` (estado `ativa`, `executada=false`); nada em `shifts`                                                            | galeno_ia_tools.pb.js L291-365 (leitura integral) | aprovado               |
| Gravação real em `shifts` só acontece dentro de `confirmar-proposta`, após 7 validações (dono, estado ativa, validade, código, local, dados, duplicidade) e em transação | galeno_ia_confirmar.pb.js L24-42 e L226-287       | aprovado               |
| Banco vivo: `galeno_propostas` e `shifts` vazios (nenhuma proposta/plantão sem confirmação)                                                                              | db_query                                          | aprovado               |
| Teste end-to-end (proposta → confirmar → shift criado)                                                                                                                   | exige chamada real à Cofly (Etapa 4)              | **pendente — Etapa 4** |

Nota (Etapa 4/2e): a rota `POST /backend/v1/galeno-ia/cofly/chat` foi PREPARADA nesta rodada para testes sem a API externa: sem `COFLY_API_KEY` acessível ao runtime dos hooks (o runtime não lê segredos do `set_env`, confirmado nas rodadas anteriores — `ADMIN_EMAILS` provado ilegível), o hook responde 503 com corpo de erro controlado SEM tocar em `galeno_propostas` nem `shifts` (aprovado por leitura integral do código, L1-160). Na Etapa 4, com a chave visível, o caminho da proposta passa a ser: resposta 200 com JSON `{"acao":"criar_plantao","...}` → POST manual em `/backend/v1/galeno-ia/preparar-proposta` → 200 com `proposta.id/codigo` e `executado:false` → `confirmar-proposta` grava o shift. Nada é gravado por ela própria antes do endpoint de confirmação.

---

## 3. Dados sintéticos (Etapa 3) — PENDENTE (depende das contas)

Nada foi criado: sem contas não há token, e a criação via API autenticada é pré-requisito declarado da própria etapa. Cabeçalho de registro (a preencher na execução, seção 5.3):

| Coleção                                                   | Registros previstos (Contas A e B)                |
| --------------------------------------------------------- | ------------------------------------------------- |
| places                                                    | 2 por conta (nomes genéricos "Local Homolog 1/2") |
| categories                                                | usar as semeadas por convite ou 2 genéricas       |
| shifts                                                    | 3 realizados/pagos + 2 agendados                  |
| entries                                                   | 2 receitas + 2 despesas                           |
| goals + goal_movements                                    | 1 meta com 1 aporte                               |
| cashflow_recurrences + cashflow_items + cashflow_payments | 1 série + 2 itens + 1 pagamento                   |
| recurrences                                               | 1 semanal ativa                                   |

Regra: nenhum dado real/PII; ids e nomes genéricos anotados aqui para comparação na Etapa 4.

---

## 4. Verificações estruturais executadas nesta rodada

| Verificação                                              | Método                                                                                                                                          | Código/Resultado                                                                                                                                   | Status                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Config do modelo Cofly                                   | db_query app_config                                                                                                                             | 200, `cofly_modelo_preferencial` = modelo presente                                                                                                 | aprovado                                        |
| Coleções do schema vivas e regras owner                  | db_show_schema                                                                                                                                  | 200 (39 coleções com regras conferidas)                                                                                                            | aprovado                                        |
| Hooks carregados no runtime                              | list_backend_functions                                                                                                                          | rotas de todos os hooks listadas                                                                                                                   | aprovado                                        |
| Rota de status do galeno-ia (prova de build em execução) | GET /backend/v1/galeno-ia/confirmar-proposta/status                                                                                             | 200 {rota:"confirmar-proposta", build:"v0.0.229"} (log requests)                                                                                   | aprovado                                        |
| Crons do pacote                                          | list_scheduled_jobs                                                                                                                             | compromissos-serie-generate (20 0 \* \* _) e recurrences-generate (10 0 _ \* \*) RUNNING, sem run no histórico (verificação de execução = Etapa 5) | aprovado (estrutural)                           |
| Migrações                                                | list_migrations                                                                                                                                 | aplicadas/consistentes                                                                                                                             | aprovado                                        |
| Estado vazio das coleções de negócio                     | db_query: users, places, categories, entries, goals, recurrences, shifts, cashflow_items, repasses, substitutos, beta_invites, galeno_propostas | 0 registros em todas (base limpa, sem contas pré-existentes)                                                                                       | aprovado                                        |
| POSTs funcionais com/sem token                           | —                                                                                                                                               | não executável nesta rodada                                                                                                                        | pendente (seção 5.2)                            |
| POSTs via db_query                                       | db_query                                                                                                                                        | somente-GET: POSTs devolvem "unsupported request method"                                                                                           | prova alternativa: nenhuma — não substitui curl |

---

## 5. Roteiro de execução (próxima interação / próxima rodada)

### 5.1 Contas (Etapa 1)

Painel Skip Cloud → instância `galeno-cofly-homolog-0a33a` → Collections → `users` → New record: preencher e-mail fictício, name e senha (senhas diferentes). Repetir para a Conta B. Alternativa programática: `curl -u ADMIN_EMAIL:ADMIN_PASSWORD -X POST https://<host>/api/collections/users/records -d '{"email":"...","password":"...","passwordConfirm":"...","name":"Conta A","beta_signup":"homolog"}'` (mín. 10 caracteres, exigência do PocketBase; conferir no painel que a conta fica com `verified=false` e sem `beta_signup` de produção).
Nomes fictícios sugeridos: "Conta A" e "Conta B".

### 5.2 Testes de segurança (Etapa 2a–2d)

```bash
# login (esperado 200) —Conta A e Conta B
curl -s -X POST https://<host>/api/collections/users/auth-with-password \
  -H 'Content-Type: application/json' \
  -d '{"identity":"<email-A>","password":"<senha-A>"}'
TOKEN_A=<token retornado>; TOKEN_B=<idem B>

# POST sem token (esperado 401 em todas)
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<host>/backend/v1/galeno-ia/cofly/chat \
  -H 'Content-Type: application/json' -d '{"mensagem":"teste"}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<host>/backend/v1/goals/000000000000000/movements \
  -H 'Content-Type: application/json' -d '{"tipo":"aporte","valor":10}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<host>/backend/v1/shifts/000000000000000/ceder \
  -H 'Content-Type: application/json' -d '{"cedido_para":"x"}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<host>/backend/v1/cashflow/000000000000000/pagar \
  -H 'Content-Type: application/json' -d '{"valor":10,"data_efetiva":"2026-01-01","key":"k1"}'
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<host>/backend/v1/repasses/000000000000000/desfazer

# isolamento (com TOKEN_B sobre registro da Conta A — esperado 403/404)
curl -s -o /dev/null -w '%{http_code}\n' \
  "https://<host>/api/collections/shifts/records/<shift-A>" -H "Authorization: $TOKEN_B"
curl -s -o /dev/null -w '%{http_code}\n' -X PATCH \
  "https://<host>/api/collections/shifts/records/<shift-A>" \
  -H "Authorization: $TOKEN_B" -H 'Content-Type: application/json' -d '{"valor":1}'
```

### 5.3 Seed sintético (Etapa 3)

Via curl autenticado (token A e B):

```bash
# places (conta A e B): nome genérico
curl -s -X POST https://<host>/api/collections/places/records \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"owner":"<id-A>","nome":"Local Homolog 1"}'

# shifts: 3 realizados/pagos + 2 agendados
curl -s -X POST https://<host>/api/collections/shifts/records \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"owner":"<id-A>","place_id":"<place-A>","data":"2026-12-01","hora_inicio":"08:00","hora_fim":"12:00","valor":400,"status":"realizado"}'
# (repita com status 'agendado' para datas futuras)

# entries: 2 receitas + 2 despesas
curl -s -X POST https://<host>/api/collections/entries/records \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"owner":"<id-A>","tipo":"ganho","categoria_id":"<cat-A>","data":"2026-12-02","valor":400,"descricao":"Receita Homolog"}'

# goals + movement (rota do pacote, com token)
curl -s -X POST https://<host>/api/collections/goals/records \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"owner":"<id-A>","titulo":"Meta Homolog","valor_alvo":5000,"prazo":"2026-12-31"}'
curl -s -X POST https://<host>/backend/v1/goals/<goal-A>/movements \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"tipo":"aporte","valor":500,"data":"2026-12-02"}'

# cashflow: recorrência → item → pagamento (rota do pacote)
curl -s -X POST https://<host>/api/collections/cashflow_recurrences/records \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"owner":"<id-A>","descricao":"Aluguel Homolog","valor":1500,"dia_vencimento":10,"tipo":"pagar","ativo":true}'
curl -s -X POST https://<host>/backend/v1/cashflow/<item-A>/pagar \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"valor":500,"data_efetiva":"2026-12-05","key":"homolog-k1"}'

# recurrences (plantões recorrentes)
curl -s -X POST https://<host>/api/collections/recurrences/records \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"owner":"<id-A>","place_id":"<place-A>","titulo":"Recorrência Homolog","dia_semana":1,"hora_inicio":"08:00","hora_fim":"12:00","valor":400,"ativo":true}'
```

Repetir o essencial com TOKEN_B (1 place, 1 shift, 1 entry) para o teste de isolamento (2b). Registrar ids/nomes genéricos na tabela da seção 3 e conferir os nomes de campos reais no `db_show_schema` antes de disparar (o roteiro acima usa os campos principais; ajuste o que o schema pedir).

---

### 5.4 Cofly sem chamada externa nesta rodada

A rota `POST /backend/v1/galeno-ia/cofly/chat` NÃO foi chamada nesta rodada (Etapa 4 proibida). O teste dela sem a chave (seção 2e) é seguro: 503 sem gravação. Na Etapa 4, com a chave ativa, a sequência de proposta (200 + JSON de ação) → `preparar-proposta` (200, proposta) → `confirmar-proposta` (200, shift) é o roteiro do teste end-to-end.

## 6. Pendente para próximas rodadas

- **Etapa 4 (NÃO executada nesta rodada, conforme instruído):** testes reais da Cofly — chat, proposta end-to-end (preparar → confirmar) com a API externa. Nenhuma chamada à Cofly foi feita.
- **Etapa 5:** validação dos crons (execuções nos logs após 00:10/00:20 UTC) e CORS (Origin + OPTIONS para frontend externo).
- Execução dos POSTs de segurança e seed sintético conforme seção 5.
- Rota `/backend/v1/galeno-ia/cofly/chat` preparada para Etapa 4: comportamento sem `COFLY_API_KEY` (503 sem gravação) já documentado; teste com a chave ativa (chamada real à API externa) fica para a Etapa 4.
- Modelo Cofly confirmado: `cofly_modelo_preferencial` = `claude-sonnet-4-5` (linha id `k0st1pswfm0uv64` em app_config, leitura viva nesta rodada).
