# Diagnóstico Asaas Sandbox — IDs sintéticos (rodada 2026-12-12)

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
