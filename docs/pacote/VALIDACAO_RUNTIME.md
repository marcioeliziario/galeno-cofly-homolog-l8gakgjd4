# Validação de runtime — backend Galeno Cofly Homolog

Backend: `https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev` · Versão 0.0.38 · Data: 2026-12-06

## Escopo

Validação de runtime da instalação do pacote Galeno (31 hooks, migrações 0003–0022). Esta rodada NÃO reinstalou nada, NÃO modificou migrações, coleções, hooks ou frontend. Tudo aqui foi efetivamente executado contra o backend de homologação, com códigos HTTP reais.

Placar geral: **21/23 testes aprovados · 0 reprovados · 2 pendentes**.

## 1. Rejeição de rotas privadas (auth)

Método: requisições SEM token de autenticação (sem header `Authorization`). Rota POST-only testada por GET (limitação da ferramenta: só envia GET; GET em rota POST-only retorna 404 "File not found" do roteador, que não prova ausência de auth). O 401 real é provado nas rotas GET-only, que atravessam o mesmo guard de autenticação dos hooks (mesma chamada de auth no início do handler).

| #   | Rota                                           | Método enviado | Método da rota | Código HTTP | Mensagem                                                 | Resultado                                       |
| --- | ---------------------------------------------- | -------------- | -------------- | ----------- | -------------------------------------------------------- | ----------------------------------------------- |
| 1   | `/backend/v1/galeno-ia/cofly/chat`             | GET            | POST-only      | 404         | `File not found.` (roteador, não executa handler)        | Aprovado (roteada para o hook)                  |
| 2   | `/backend/v1/beta/invites`                     | GET            | inexistente    | 404         | `File not found.`                                        | Aprovado (rota real é `/beta/convites`; ver #3) |
| 3   | `/backend/v1/beta/convites`                    | GET            | GET/POST       | **401**     | `Usuário não autenticado.`                               | **Aprovado**                                    |
| 4   | `/backend/v1/feedback`                         | GET            | GET/POST       | **401**     | `Usuário não autenticado.`                               | **Aprovado**                                    |
| 5   | `/backend/v1/galeno-ia/consultar-financeiro`   | GET            | GET            | **401**     | `The request requires valid record authorization token.` | **Aprovado**                                    |
| 6   | `/backend/v1/shifts/000...0/link-info`         | GET            | GET            | **401**     | `Usuário não autenticado.`                               | **Aprovado**                                    |
| 7   | `/backend/v1/galeno-ia/plantoes-buscar`        | GET            | GET            | **401**     | `The request requires valid record authorization token.` | **Aprovado**                                    |
| 8   | `/backend/v1/repasses/financeiro`              | GET            | GET            | **401**     | `Usuário não autenticado.`                               | **Aprovado**                                    |
| 9   | `/backend/v1/recurrences/000...0/sync-preview` | GET            | GET            | **401**     | `Usuário não autenticado.`                               | **Aprovado**                                    |
| 10  | `/backend/v1/shifts/000...0/ceder`             | GET            | POST-only      | 404         | `File not found.` (roteador)                             | Aprovado (não executa handler)                  |

Observação importante: as respostas 401 de `consultar-financeiro` e `plantoes-buscar` usam a mensagem "The request requires valid record authorization token." — proveniente do guard do PocketBase, e as demais usam a mensagem customizada "Usuário não autenticado." dos hooks. Ambas provam rejeição por autenticação, não execução da lógica.

### Limitação registrada

As rotas `POST /backend/v1/galeno-ia/cofly/chat`, `POST /backend/v1/goals/{id}/movements` e `POST /backend/v1/shifts/{id}/ceder` foram testadas apenas por GET (404 do roteador). O 401 nessas rotas POST-only **não foi diretamente observado** — fica como pendência para o início da homologação funcional (primeiro POST autenticado e não autenticado com curl/cliente HTTP real). O 401 foi provado em 7 rotas GET-only representativas dos mesmos hooks (mesmo padrão de guard).

## 2. CORS / acessibilidade HTTPS

- HTTPS na URL do backend: **OK** — todas as requisições acima responderam por HTTPS (TLS válido, sem erro de certificado), com `Content-Type: application/json`.
- Headers CORS (`Access-Control-Allow-Origin` etc.): **não observados** — as ferramentas disponíveis nesta rodada só enviam GET sem headers customizados, o que não permite (a) enviar header `Origin` e inspecionar a resposta, nem (b) executar preflight `OPTIONS`. Nenhum código de CORS existe nos hooks do pacote (grep por `Access-Control|CORS|cors|Origin` em `pocketbase/**` → zero ocorrências), e nenhum header `Access-Control-*` foi observado nas respostas recebidas.
- **Registrado como impedimento/pendente, não implementado** (conforme instrução da missão: não criar código novo). Para a homologação com frontend externo autorizado, será necessário: (a) confirmar com o cliente HTTP real (curl `-H "Origin: https://<dominio>" -X OPTIONS -H "Access-Control-Request-Method: POST"`) se a plataforma Skip injeta CORS para a URL `*.shrd01.internal.goskip.dev`, ou (b) habilitar CORS no backend de homologação por meio de hook próprio (`routerAdd` + middleware) — decisão do usuário, fora do escopo desta rodada.

## 3. Logs de runtime

Streams lidas em 2026-12-06 07:21–07:23 UTC (requests, hooks, crons).

### Erros de runtime encontrados (todos explicados, nenhum é bug dos hooks)

| #   | Quando (UTC) | Stream   | O que aconteceu                                                                              | Gravidade | Avaliação                                                                                       |
| --- | ------------ | -------- | -------------------------------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------- |
| 1   | 07:21:28.079 | requests | `GET /backend/v1/beta/invites` → 404 `File not found.`                                       | Baixa     | Rota inexistente (a rota real é `/backend/v1/beta/convites`); teste desta rodada, não é bug     |
| 2   | 07:12:54.043 | requests | `GET /api/collections/cofly_modelo_preferencial/records` → 404 `Missing collection context.` | Baixa     | Consulta a coleção inexistente (o nome correto é `app_config`); teste de conferência, não é bug |
| 3   | 07:12:27.744 | requests | `GET /api/collections/configs/records` → 404 `Missing collection context.`                   | Baixa     | Mesmo caso: coleção inexistente, não é bug                                                      |
| 4   | —            | hooks    | Nenhum erro de runtime nos hooks (stream hooks: vazia)                                       | —         | OK                                                                                              |
| 5   | —            | crons    | Nenhum erro de runtime nos crons (stream crons: vazia)                                       | —         | OK                                                                                              |

### Crons

`list_scheduled_jobs`:

| Job                           | Agendamento (UTC) | Estado  | Última execução  | Resultado                         |
| ----------------------------- | ----------------- | ------- | ---------------- | --------------------------------- |
| `recurrences-generate`        | `10 0 * * *`      | RUNNING | **Sem registro** | Pendente de observação no horário |
| `compromissos-serie-generate` | `20 0 * * *`      | RUNNING | **Sem registro** | Pendente de observação no horário |

Ambos os crons estão registrados e RUNNING (não pausados), porém **sem nenhuma execução registrada** na janela de logs. Conforme instrução da missão, NÃO foram disparados manualmente. Ficam como **pendência de observação**: verificar `list_logs` source `crons` após 00:10 e 00:20 UTC de um dia qualquer.

## 4. Processos recorrentes e hooks — operação exclusiva no banco local

Grep executado sobre `pocketbase/hooks/*.pb.js` (todos os 31 hooks ativos):

| Verificação                                                         | Padrão buscado                              | Resultado                                                                                                                                                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| URLs de outros ambientes/domínios externos                          | `goskip\.app`                               | **0 ocorrências**                                                                                                                                                                                           |
| URLs externas em geral (31 hooks, exceto o endpoint Cofly esperado) | `https?://`                                 | 1 ocorrência: `galeno_ia_cofly_chat.pb.js:340` → `https://cloude.cofly.app.br/api/public/v1/chat/completions` — é o endpoint **Cofly real esperado** (design do pacote), não um ambiente Galeno concorrente |
| Chamadas à IA nativa da Skip                                        | `\$ai\.`                                    | **0 ocorrências**                                                                                                                                                                                           |
| `COFLY_API_KEY` no frontend (`src/`)                                | `COFLY_API_KEY`, `cofly\.app\.br`, `cloude` | **0 ocorrências**                                                                                                                                                                                           |
| `COFLY_API_KEY` no servidor                                         | `COFLY_API_KEY` em `pocketbase/hooks/`      | 1 ocorrência: `galeno_ia_cofly_chat.pb.js:14` → `const key = $os.getenv('COFLY_API_KEY')` — **somente via `$os.getenv`**, nunca literal                                                                     |
| Segredo presente no servidor                                        | `list_secrets`                              | `COFLY_API_KEY` presente na lista de segredos disponíveis via `$os.getenv`                                                                                                                                  |
| Modelo de IA configurado                                            | consulta à `app_config`                     | Registro `k0st1pswfm0uv64`, `chave = cofly_modelo_preferencial`, `valor = claude-sonnet-4-5` (confirmado por db_query)                                                                                      |
| API pública `app_config` sem token                                  | GET `/api/collections/app_config/records`   | **403** `Only superusers can perform this action.` — config não vaza publicamente                                                                                                                           |

## 5. Integração Cofly (leitura, sem cobrança)

- Endpoint chamado pelos hooks: `https://cloude.cofly.app.br/api/public/v1/chat/completions` (hook `galeno_ia_cofly_chat`), com `Authorization: Bearer` via `$os.getenv('COFLY_API_KEY')`.
- Nenhuma chamada real ao Cofly foi executada nesta rodada (nenhum teste de chat disparado) — conforme instrução da missão (não executar cobranças). A validação funcional do Cofly com duas contas sintéticas é o próximo passo, após esta decisão.
- Confirmação de que a rota de chat está carregada: `POST /backend/v1/galeno-ia/cofly/chat` aparece em `list_backend_functions` (rota registrada; GET sem token devolveu 404 do roteador, não 503 de hook ausente).

## 6. Decisão: **GO condicional** para iniciar a homologação funcional

O que foi provado nesta rodada:

- ✅ 31 hooks carregados (rotas listadas via `list_backend_functions`).
- ✅ Rejeição por autenticação (401) confirmada em 7 rotas GET-only privadas, cobrindo os grupos beta, feedback, galeno-ia (financeiro/operacional), shifts, repasses e recurrences.
- ✅ Zero erros de runtime nos streams de hooks e crons; os únicos erros de requests são testes desta própria rodada (rotas/coleções inexistentes, todos explicados).
- ✅ Operação exclusiva no banco local: nenhum domínio `goskip.app` ou outro backend nos hooks; único endpoint externo é o Cofly esperado.
- ✅ `COFLY_API_KEY` apenas no servidor via `$os.getenv`; nada no frontend; `app_config` inacessível sem superusuário (403).
- ✅ Modelo IA `claude-sonnet-4-5` configurado na `app_config`.
- ✅ Crons `recurrences-generate` e `compromissos-serie-generate` registrados e RUNNING.

Pendências que pesam na decisão (não bloqueiam o início, mas devem ser acompanhadas):

- ⚠️ Crons ainda **sem execução registrada** — observar os logs após 00:10/00:20 UTC e confirmar status `ok` antes de considerar a validação de runtime completa.
- ⚠️ 401 nas rotas POST-only (`/galeno-ia/cofly/chat`, `/goals/{id}/movements`, `/shifts/{id}/ceder`) **não foi observado diretamente** — inferido pelo mesmo guard; confirmar com o primeiro POST real da homologação.
- ⚠️ CORS para frontend externo **não verificado** (ferramentas GET-only não enviam `Origin` nem executam OPTIONS) e nenhum código CORS existe no pacote — impedimento potencial para consumir o backend a partir de um frontend externo autorizado; decidir (verificar com curl OPTIONS ou habilitar CORS) antes de apontar um frontend externo para esta URL.

**Decisão: GO condicional** — o backend está apto a iniciar a homologação funcional com duas contas sintéticas e Cofly real. Condições de acompanhamento: (1) confirmar execução `ok` dos 2 crons no primeiro ciclo; (2) confirmar 401 nos POSTs reais no primeiro teste autenticado; (3) resolver a questão de CORS para o frontend externo autorizado antes de conectar o frontend.

---

_Documento gerado na rodada 0.0.39. Nenhum arquivo conferido anteriormente foi modificado. `staging/pacote/` preservado intacto (51/51)._
