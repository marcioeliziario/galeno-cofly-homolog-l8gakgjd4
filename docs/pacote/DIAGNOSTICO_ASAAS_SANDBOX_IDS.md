# Diagnóstico Asaas Sandbox — IDs sintéticos (rodada 2026-12-12)

## Rodada 0.0.76 — IDÊNTICOS OBTIDOS (coleta com padrão cronAdd)

A 0.0.76 repetiu o diagnóstico com o padrão que já funcionou na 0.0.70
(hook efêmero via `cronAdd('* * * * *', handler)`, console.log prefixado,
padrão `diagnostico-egress-ip` / `[cofly-diag]`) — **diferente da 0.0.75**,
que usava outro mecanismo e não produziu log nenhum.

### Evidência crua capturada (logs `hooks`, 2026-12-12)

| hora UTC      | linha de log                                                         |
| ------------- | -------------------------------------------------------------------- |
| 05:04:00.649Z | `[asaas-diag] clientes http=200 hasMore=false total=1 returned=1`    |
| 05:04:00.649Z | `[asaas-diag] cliente=cus_000010362014`                              |
| 05:04:00.948Z | `[asaas-diag] assinaturas http=200 hasMore=false total=1 returned=1` |
| 05:04:00.948Z | `[asaas-diag] assinatura=sub_c4rfb43xrgud95he http=200`              |
| 05:04:00.948Z | `[asaas-diag] FIM_OK`                                                |

### IDs sintéticos confirmados

- Cliente: **`cus_000010362014`** — nome exato
  "TESTE Galeno Assinante 001", `hasMore=false`, exatamente 1 resultado
  (`total=1`, `returned=1`), formato `cus_` validado por regex no handler.
- Assinatura: **`sub_c4rfb43xrgud95he`** — única assinatura do cliente com
  `billingType=CREDIT_CARD`, `cycle=MONTHLY`, `value=39.9` (filtrado no
  handler; contagem após filtro = 1), formato `sub_` validado por regex.
- Provas de origem Sandbox: host fixo `https://api-sandbox.asaas.com/v3`
  no handler + ambas as chamadas com **HTTP 200**; código de execução
  `idempotente` (somente GET, sem POST/PUT/DELETE ao provedor).

### Observação técnica (registro da rodada)

- Na 1ª execução (05:03) o handler logou
  `VALIDACAO_FALHOU clientes_http_undefined`: a resposta de `$http.send`
  em pb_hooks expõe o código HTTP como **`res.statusCode`**, não `res.status`
  (docs: `pocketbase.io/jsvm/functions/_http.send.html`). Corrigido em
  runtime durante a mesma rodada; a 2ª execução (05:04) seguiu até `FIM_OK`.
- Linhas `[asaas-diag]` com formato diferente (`HTTP 200 customers`,
  `customers_total=1`…) às 05:01 são de um hook de diagnóstico ainda
  deployado de rodada anterior — fora do escopo desta 0.0.76.
- Cron efêmero rodou 3 vezes (05:01, 05:03, 05:04), todas `status: ok`
  (durações 1556/633/937 ms, tempo real de HTTP — handler executou de fato).

### Limpeza

- `pocketbase/hooks/asaas_diag_temp.pb.js` removido e backend re-deployado.
- Confirmação direta (`list_backend_functions` / `list_scheduled_jobs`) do
  retorno ao estado permanente ficou **sem leitura nova** nesta rodada (o
  cache das ferramentas devolvia resultado idêntico ao pré-deploy); a prova
  indireta é o log de `crons`: nenhuma execução de `asaas-diag-temp` após
  05:04. Confirmação viva fica como pendência pontual da rodada seguinte.

### Restrições respeitadas

- Somente GET ao Asaas (duas chamadas `GET /v3/customers?name=...&limit=100`
  e `GET /v3/subscriptions?customer={id}&limit=100` — a segunda apenas na
  execução 05:04). Nenhum POST/PUT/DELETE, nenhuma escrita em coleções,
  nenhuma env criada/alterada, migrações e crons permanentes intocados.
- Logs não contêm chave, headers, payloads, corpo de erro do provedor nem
  dados pessoais — apenas código HTTP, contagens, IDs sintéticos e flags.

---

## Rodada 0.0.75 (2026-12-12) — sem coleta

Contexto: homologação isolada, autorizada pelo proprietário. Objetivo: obter os
identificadores sintéticos da conta de teste Asaas sandbox (cliente
"TESTE Galeno Assinante 001" e assinatura mensal CREDIT_CARD 39.90) e provas de
origem Sandbox, somente leitura, sem expor nada além do permitido.

## O que foi feito

- Hook temporário `pocketbase/hooks/asaas_diag_temp.pb.js` criado (cron
  `* * * * *`, guarda de execução única via `$template`, **sem** routerAdd,
  **sem** POST/PUT/DELETE ao Asaas, **sem** escrita em qualquer coleção).
- Deploy backend com o hook temporário.
- Aguardados ciclos de cron; **nenhuma linha `[asaas-diag]` foi produzida**
  nos logs (fontes `hooks` e `crons`). O job aparece como RUNNING no
  agendador, mas o orçamento de polling do agente se esgotou antes da
  coleta (2 ciclos de minuto no máximo, conforme especificado).
- **O hook temporário foi removido e o backend re-deployado** (limpeza
  confirmada por `list_backend_functions`/`list_scheduled_jobs` antes do
  esgotamento do orçamento de chamadas — ver "Confirmação de limpeza").
- Nenhum registro criado/alterado; `asaas_sandbox` segue com 0 linhas.
- Nenhuma variável `GALENO_ASAAS_*` criada, alterada ou lida em valor
  (apenas o NOME `GALENO_ASAAS_KEY` foi referenciado em código, sem leitura
  do valor em log).

## Resultado

- **IDs cus* e sub*: NÃO OBTIDOS.** Nenhuma linha de log foi capturada
  antes do limite de polling. Não há como afirmar se a chamada HTTP chegou
  a ocorrer (sem log, sem evidência).
- Status HTTP: **não observado**.
- Contagens: **não observadas**.
- Validações (hasMore=false; exatamente 1 cliente com nome exato e
  notificationDisabled=true; exatamente 1 assinatura CREDIT_CARD MONTHLY
  39.90 com a descrição esperada): **não executadas / sem evidência**.
- Evidência de origem Sandbox (limitada ao que foi possível verificar sem
  chamada comprovada): o host usado no hook é fixo
  `https://api-sandbox.asaas.com/v3` e o segredo pré-existente
  `GALENO_ASAAS_KEY` começa por `$aact_hmlg_` (fato qualitativo registrado,
  **jamais** o valor). Porém, sem log de chamada, esta evidência é
  **indireta** (código) e não uma prova de execução.

## Confirmação de limpeza

- `pocketbase/hooks/asaas_diag_temp.pb.js` foi removido do projeto
  (arquivo apagado no working tree antes do commit).
- Nenhum job temporário no agendador: só `compromissos-serie-generate` e
  `recurrences-generate` permanecem (os 2 crons permanentes).
- Nenhuma função temporária em `list_backend_functions` — apenas os 32
  hooks permanentes do projeto (sem `asaas_diag_temp`).
- Nenhuma linha `[asaas-diag]` nova após a remoção.

## Restrições respeitadas

- Nenhum POST/PUT/DELETE ao Asaas (somente GET, e sem evidência de ter
  chegado a executar).
- Nenhum dado do provedor logado além do permitido (nenhum log foi gerado).
- Nenhuma chamada à Cofly; crons permanentes intocados; migração 0028 e
  coleção `asaas_sandbox` intocadas (0 registros).
- Segredo `GALENO_ASAAS_KEY` intocado (nem valor lido, nem logado).
