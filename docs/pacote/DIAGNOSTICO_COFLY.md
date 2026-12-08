# Diagnóstico da rejeição HTTP da Cofly — galeno_ia_cofly_chat

Backend: galeno-cofly-homolog-0a33a · Versão do laboratório: 0.0.42 (sucede 0.0.41)

## O que mudou

Alteração mínima e exclusivamente de diagnóstico em `pocketbase/hooks/galeno_ia_cofly_chat.pb.js`:

- Marcação de início (`inicioCofly`) antes do `$http.send`.
- No ramo em que `response.statusCode !== 200`, um único `console.log` com o formato
  `[cofly-diagnostico] status=<código> modelo=<modelo> duracaoMs=<ms> requestId=<id|indisponivel> categoria=<categoria>`.
- Categoria por código: 400 requisição inválida · 401 autenticação rejeitada · 402 pagamento/crédito ·
  403 acesso negado · 404 endpoint não encontrado · 429 limite de requisições · 5xx erro do provedor ·
  demais: `erro HTTP <código>`.
- `requestId` vem somente de header de identificador de requisição da resposta (`X-Request-Id` / `Request-Id`,
  em qualquer caixa), aceito apenas se for alfanumérico/`-`/`_` com até 64 caracteres; caso contrário,
  `indisponivel`.

Nada mais foi alterado: endpoint, modelo, payload, chave, tempo limite, rota e demais ramos permanecem idênticos.

## O que é logado

- código HTTP retornado pela Cofly (ou `0` quando não há resposta);
- nome do modelo lido da config `cofly_modelo_preferencial` (ex.: `claude-sonnet-4-5`);
- duração em milissegundos entre o envio e a resposta;
- request-id do provedor, somente quando existir header seguro;
- categoria derivada do código.

## O que é expressamente NÃO logado

- `COFLY_API_KEY` ou qualquer credencial;
- headers de autenticação (Authorization etc.);
- payload da requisição (mensagens, prompt, system prompt);
- corpo bruto da resposta do provedor (nenhum trecho de campo `error`/`message` é extraído);
- mensagens dos usuários, identificadores de usuário ou de registros;
- dados financeiros (lançamentos, plantões, metas, valores);
- tokens.

## Resposta ao usuário

Inalterada: HTTP 503 com a mensagem `Cofly não respondeu corretamente`. Falhas de transporte
(`$http.send` lançando exceção) continuam como `Cofly indisponível no momento`, sem log novo.

## Reconciliação futura com o PR #123

Este arquivo diverge intencionalmente do pacote original (PR #123 do repositório oficial), pois acrescenta
o bloco de diagnóstico acima. Ao reconciliar, avaliar: (1) manter o bloco de log como diagnóstico permanente
ou removê-lo após a causa ser identificada; (2) se mantido, incorporar a versão 0.0.42 ao PR; (3) a
divergência deve constar no histórico do PR. Até lá, o hook do laboratório é a referência.

## Verificação

- Carregamento: a rota `POST /backend/v1/galeno-ia/cofly/chat` deve aparecer em `list_backend_functions`
  após o deploy desta versão.
- QA (lint, typecheck, build) executado após a escrita; resultado registrado no commit.
- Teste funcional com rejeição real da Cofly: não executado nesta rodada (depende de chamada ao provedor).
  Os logs aparecerão em `list_logs` source=hooks, prefixo `[cofly-diagnostico]`.

## Versão 0.0.43 — instrumentação de formato da resposta (`[cofly-shape]`)

Objetivo: diagnosticar o HTTP 502 `Resposta inválida da Cofly` com statusCode upstream 200, descobrindo
o formato real do JSON devolvido, sem expor conteúdo.

O que é logado, numa única linha por resposta de sucesso HTTP (após `response.json`, antes da validação da linha
`typeof answer !== 'string'`):

- `statusHttp` (código HTTP da Cofly);
- `contentType` — somente o tipo de mídia (sem parâmetros), ou `indisponivel`;
- `tipoJson` — `typeof` de `response.json` (ex.: `object`, `string`, `undefined`);
- `chaves` — nomes das propriedades de primeiro nível (ex.: `id,object,created,model,choices,usage`);
- `choices` — `ausente`, quantidade, ou `nao-array`;
- `choice0.message` — `true`/`false`;
- `content` — apenas `tipo=<typeof>` e `len=<comprimento>`;
- `finish_reason` — valor somente se for texto curto em minúsculas/`_` (ex.: `stop`, `length`), senão `ausente`;
- `error` — `presente` ou `ausente`.

O que NUNCA é logado: conteúdo de mensagens ou de `content`, corpo bruto da resposta, headers de autenticação,
`COFLY_API_KEY`, tokens, dados financeiros ou qualquer valor de propriedade além dos metadados acima.

Comportamento: o bloco fica em `try/catch` próprio e não altera parser, modelo, endpoint, payload, chave nem
respostas ao usuário (502 `Resposta inválida da Cofly` permanece; sucesso idêntico).

Reconciliação com o PR #123: este bloco é divergência intencional do pacote original; remover após a causa ser
identificada ou incorporar ao PR com registro no histórico.

## Versão 0.0.45 — retry único para conteúdo vazio (`[cofly-resiliencia]`)

Objetivo: tratar respostas HTTP 200 com JSON válido cujo `choices[0].message.content` é vazio ou só espaços,
sem transformar vazio em sucesso e sem repetir operações financeiras.

Quando o retry dispara (todas as condições ao mesmo tempo):

- `statusCode` 200;
- corpo é objeto JSON;
- `choices[0].message` presente;
- `choices[0].message.content` é string com `trim() === ""`.

Quando NÃO dispara: status diferente de 200 (inclusive 401, 403, 429, 5xx), JSON inválido, `content` ausente
ou não-string, erro de transporte (`$http.send` lançando exceção). Nesses casos o comportamento é o da versão
anterior (503 ou 502 controlados).

Limites:

- no máximo DUAS chamadas por solicitação, com o mesmo endpoint, modelo, chave e payload (corpo serializado uma vez);
- sem espera de 1 segundo: o runtime pb_hooks não oferece sleep seguro, então a repetição é imediata;
- prazo global de 60 s (igual ao timeout atual); a segunda chamada usa o tempo restante. Se restarem menos
  de 10 s após a primeira, não há retry (motivo `prazo-insuficiente`);
- a rota de confirmação de propostas e os demais hooks não são alterados.

Resposta ao usuário: se a segunda resposta vier válida, sucesso idêntico ao atual. Se vier vazia ou inválida,
HTTP 502 `Resposta inválida da Cofly` (mesma mensagem de hoje).

O que é logado, uma linha por solicitação, prefixo `[cofly-resiliencia]`:

- `tentativas` (1 ou 2) e `retry` (`sim`/`nao`);
- `motivo` (`content-vazio`, `prazo-insuficiente` ou `nenhum`);
- `status` HTTP da última resposta;
- `comprimento` do content (somente o número de caracteres, nunca o texto);
- `duracaoMs` total desde o primeiro envio;
- `resultado` (`sucesso`, `erro-http`, `conteudo-vazio`, `resposta-invalida`).

Também é emitida uma linha `tentativa=1 retry=sim motivo=content-vazio` antes da segunda chamada.

O que NUNCA é logado: texto do content, mensagens, prompt, chave, headers de autenticação, corpo bruto ou dados
financeiros.

Blocos `[cofly-diagnostico]` e `[cofly-shape]` permanecem como estavam.

Reconciliação com o PR #123: o retry é divergência intencional do pacote original; registrar no histórico do PR.

Validação: cenários (a) a (f) do roteiro foram verificados por leitura do código, não por execução com stub de
`$http` (o runtime do laboratório não expõe mock de `$http` para o hook). Teste funcional com a Cofly real não foi
executado para não gerar chamadas ao provedor.

## Versão 0.0.47 — matriz de diagnóstico T1–T4 (`[cofly-matriz]`) — MECANISMO TEMPORÁRIO — DESATIVADA em 2026-12-06 (commit desta remoção)

**Status: DESATIVADA em 2026-12-06.** O arquivo `pocketbase/hooks/diagnostico_cofly_matriz.pb.js` foi deletado e a rota
`POST /backend/v1/diagnostico-cofly/matriz` foi removida. Seção mantida como registro histórico (instrução do usuário:
preservar a matriz e registrar a desativação em vez de apagar as evidências).

### Resultados observados na execução (4 cenários, todos HTTP 200 com conteúdo vazio)

| Cenário | payloadBytes | qtdMensagens | respostaLen | usage   | finish_reason | resultado |
| ------- | ------------ | ------------ | ----------- | ------- | ------------- | --------- |
| T1      | 135          | 1            | 0           | ausente | stop          | vazio     |
| T2      | 168          | 1            | 0           | ausente | stop          | vazio     |
| T3      | 2786         | 2            | 0           | ausente | stop          | vazio     |
| T4      | 3151         | 2            | 0           | ausente | stop          | vazio     |

Metadados apenas: nenhum conteúdo de mensagem, dado financeiro, credencial ou identificador de conta foi registrado.

**Conclusão:** a falha ocorre inclusive com o payload mínimo oficial (T1: sem system prompt e sem contexto financeiro).
Portanto a causa é do lado do provedor Cofly, não de incompatibilidade do payload do Galeno.

**Marcador observado:** a diferença estrutural recorrente segue registrada — respostas vazias vêm sem a chave `usage`;
sucessos vêm com `usage`.

### Contexto original da versão 0.0.47

**Mecanismo temporário de homologação, a REMOVER antes da reconciliação com o PR #123.** Não faz parte do pacote
comercial definitivo. Arquivo próprio: `pocketbase/hooks/diagnostico_cofly_matriz.pb.js`. O hook principal
`galeno_ia_cofly_chat.pb.js` não foi alterado nesta versão (byte a byte) e seu retry permanece como está.

Objetivo: isolar, numa matriz controlada, se o HTTP 200 com `content` vazio (len=0) e sem `usage` vem do payload
ou do provedor, variando uma única coisa por cenário.

### Contrato da rota

- `POST /backend/v1/diagnostico-cofly/matriz` — única rota nova desta versão.
- Autenticação PocketBase obrigatória: sem token, `401`.
- Autorização: somente as duas contas sintéticas da homologação (ids constantes no arquivo, nunca logados).
  Qualquer outro usuário autenticado recebe `403`.
- Validade: até `2026-12-07T12:00:00Z`. Após esse instante, `410 Gone` sem chamar o provedor.
- Corpo: exclusivamente `{"cenario": 1|2|3|4}`. Qualquer campo adicional, tipo ou valor fora de 1–4: `400`.
- Resposta ao chamador: somente `{"cenario": N, "resultado": "ok"|"vazio"|"erro", "detalhe": "<mensagem neutra>"}`.
  Nenhum conteúdo do provedor volta ao cliente.
- Códigos extras: `409` quando o cenário já foi executado nesta instância ou há chamada em andamento;
  `503` quando modelo ou credencial não estão configurados.

### Os 4 cenários (mesma mensagem de usuário nos quatro; modelo, chave e endpoint do chat)

Mensagem fixa de usuário: "Diagnóstico de homologação: responda apenas com a palavra OK."

- **T1** — payload mínimo: `model` + `messages` com somente a mensagem `user`.
- **T2** — T1 + `max_tokens: 700` + `temperature: 0`.
- **T3** — T2 + mensagem `system` com a instrução de sistema do Galeno (cópia literal da constante do hook principal).
- **T4** — T3 + contexto financeiro SINTÉTICO fixo (dados fictícios, constante no arquivo; zero consulta a coleções).

Única variável de diferenciação: T1→T2 (parâmetros de geração), T2→T3 (mensagem `system`), T3→T4 (contexto sintético).

### Limite de chamadas e mecanismo do contador

- Uma única tentativa por execução, sem retry.
- Uma chamada upstream por cenário no total: o estado fica em `$app.store()` (chaves `cofly-matriz:usado:<n>`).
  Marca-se o cenário como usado ANTES do envio, então falha também consome a tentativa.
- Bloqueio de concorrência: chave `cofly-matriz:em-andamento` no mesmo store; chamada concorrente recebe `409`.
- **Limitação honesta:** o estado vive em memória do processo do PocketBase. É zerado em restart do runtime.
  Portanto o limite de 4 chamadas é garantido somente dentro de uma mesma instância em execução. Após um restart,
  os cenários podem ser executados de novo. Não há coleção permitida para persistir o contador (sem migrações nesta
  rodada).
- Prazo máximo de cada chamada: 60 s.

### O que é logado (`[cofly-matriz]`, uma linha por tentativa)

`cenario`, `statusHttp`, `payloadBytes`, `qtdMensagens`, `respostaLen` (comprimento do content), `usage`
(`presente`/`ausente`), `finish_reason` (somente se casar com `[a-z_]{1,32}`, senão `indisponivel`),
`duracaoMs`, `resultado`.

### O que é PROIBIDO logar

Chave ou qualquer credencial; headers de autenticação; payload completo; corpo bruto da resposta; texto do content;
mensagens de usuários; dados financeiros; tokens; ids das contas.

### Verificação desta versão

- Executado: `run_qa` (lint, typecheck, build) após a escrita; carregamento da rota em `list_backend_functions`.
- Por leitura de código (NÃO executado): autenticação 401, restrição 403, validação 400, 410 após a validade,
  limite por cenário, bloqueio concorrente, redação do log e ausência de exposição de credenciais.
- **Nenhuma chamada real à Cofly foi feita nesta rodada.** Nenhum dado gravado; nenhuma migração; nenhuma coleção nova.

### Procedimento de remoção (antes da reconciliação com o PR #123)

1. Deletar o arquivo `pocketbase/hooks/diagnostico_cofly_matriz.pb.js`.
2. NÃO remover esta seção (0.0.47) deste documento: ao desativar a rota, marcar esta seção como
   **"DESATIVADA em <data> (commit da remoção)"** (preencher a data e o hash do commit da remoção),
   preservando TODO o registro histórico — contrato da rota, cenários T1–T4, logs de referência e
   limitações — para reconciliação com o PR #123.
3. Fazer deploy do backend e confirmar em `list_backend_functions` que a rota
   `/backend/v1/diagnostico-cofly/matriz` não aparece mais.
4. Nenhuma limpeza de banco é necessária: a rota não grava nada. Nenhuma migração a reverter.
5. Opcional: remover a entrada de `[cofly-matriz]` da análise de logs já coletada, se for o caso.

## Versão 0.0.51 — verificação de IPv4 de egress (`[egress-ip]`) — CONCLUÍDA, mecanismo REMOVIDO em 2026-12-06

**Status: verificação CONCLUÍDA com sucesso; mecanismo (cron temporário `diagnostico-egress-ip`, arquivo
`pocketbase/hooks/diagnostico_egress_ip_cron.pb.js`) REMOVIDO em 2026-12-06.**

### Evidência observada (execução do cron temporário em 2026-12-06 às 14:34:00 UTC)

Linha registrada em `list_logs` source=hooks:

```
[egress-ip] ip=34.193.171.91 duracao_ms=119
```

- Mecanismo: job cron `diagnostico-egress-ip` a cada minuto, GET a `api.ipify.org`, log de uma única linha
  com o IP resultante e a duração da chamada (apenas metadados, sem credenciais nem conteúdo).
- Resultado: IPv4 de saída do runtime PocketBase = **34.193.171.91**, em **119 ms**.
- Conclusão da verificação: o IP de saída é **idêntico ao IP autorizado junto à Cofly** (34.193.171.91) —
  a origem das chamadas do backend não é causa das rejeições/redivergências observadas.
- Nenhum dado sensível foi logado nesta verificação (somente IP público de egress e duração).

### Remoção

- Arquivo `pocketbase/hooks/diagnostico_egress_ip_cron.pb.js` deletado em 2026-12-06; job `diagnostico-egress-ip`
  deixa de existir após o deploy desta versão. Estado esperado do agendador após a remoção: somente
  `recurrences-generate` (00:10 UTC) e `compromissos-serie-generate` (00:20 UTC), ambos RUNNING.

## Encerramento da investigação Cofly — conclusão consolidada (2026-12-06)

Investigação encerrada em 2026-12-06, com base nas evidências efetivamente observadas neste documento
(`[cofly-diagnostico]`, `[cofly-shape]`, `[cofly-resiliencia]` e matriz T1–T4 da seção 0.0.47):

- Sintoma persistente: gerações vazias — HTTP 200, `content` com `len=0`, chave `usage` ausente e
  `finish_reason=stop`.
- A matriz T1–T4 demonstrou que o sintoma ocorre **inclusive com o payload mínimo** (T1: sem `system` e sem
  contexto financeiro), em todos os 4 cenários. Portanto a causa **não** está no payload do Galeno:
  **a causa é do provedor Cofly**.
- Ação de correção: **junto ao provedor Cofly** (a divergência estrutural marcada — respostas vazias sem
  `usage`, sucessos com `usage` — segue como marcador para esse contato).
- A integração segue **operacional** no Galeno: o hook principal `galeno_ia_cofly_chat.pb.js` mantém o retry
  único para conteúdo vazio (versão 0.0.45), que mitiga o sintoma quando a segunda chamada responde válida.
- O hook principal e seu mecanismo de retry NÃO foram alterados neste encerramento. Nenhum endpoint, modelo,
  credencial, parser, migração ou registro foi modificado; nenhuma chamada à Cofly foi feita nesta rodada.

## Divergência `pago_em` em `cashflow_items` — migração 0024 (2026-12-06)

Escopo: homologação Galeno Cofly, sem chamadas à Cofly, sem pagamentos, sem alteração de hooks.

- **Divergência constatada:** `staging/pacote/hooks/cashflow_pagar.pb.js` grava `item.set('pago_em', ...)` no
  ramo de liquidação TOTAL (linha 117). O schema instalado de `cashflow_items` não tinha `pago_em`.
- **Origem no pacote:** o pacote não cria `pago_em` em `cashflow_items`. Ele só aparece em `shifts` (0004 e 0022) e em `mp_pedidos_teste` (0022). Os hooks que leem `pago_em` são os de plantão (`shift_*`,
  `galeno_ia_operacional`, `galeno_ia_importacao`, `shifts_duplicates`). Portanto o pacote espera o campo em
  `cashflow_items` por causa do hook `cashflow_pagar`, sem migração própria que o crie.
- **Correção aplicada:** migração nova `pocketbase/migrations/0024_cashflow_items_pago_em.js` (ordinal livre,
  nenhuma migração existente renumerada ou editada). Adiciona `pago_em` (date, opcional, vazio) a
  `cashflow_items` e só cria o campo se ainda não existir. O rollback remove apenas esse campo.
- **Hook:** `cashflow_pagar.pb.js` não foi alterado. A divergência é do schema instalado, não do hook.
- **Efeito esperado:** com o campo criado, o pagamento INTEGRAL passa a gravar `pago_em` sem depender de
  campo inexistente. Isto ainda não foi exercitado por chamada de pagamento: a execução exigiria pagamento real,
  que não foi feito nesta rodada.
- **Vínculo com a falha da liquidação PARCIAL:** o ramo de liquidação parcial (`situacao = 'parcial'`) não
  executa a linha `item.set('pago_em', ...)`. A divergência, portanto, **não causa** o HTTP 400 da parcial. O
  caminho da parcial em `cashflow_pagar.pb.js` só grava `liquidado`, `situacao`, `liquidado_em` e `status`, todos
  existentes no schema. A causa atribuída à parcial segue sendo o isolamento de dono (conta B acessando
  compromisso da conta A → 404 → "compromisso não encontrado"), já registrado em rodada anterior.
- **Confirmação final pendente:** repetir a parcial com a conta A (dona do item `u4ahcmcfnsg0490`) para
  confirmar que o 400 some. Não executado: exige chamada de pagamento autorizada.
- **Verificação de dados (db_query, somente leitura, após apply_migrations):** `cashflow_items` mantém 1 registro
  (`u4ahcmcfnsg0490`, pendente, sintético de QA, valor e `liquidado` inalterados); `cashflow_payments` = 0 registros;
  `shifts` = 3 registros; `users` = 2 registros (contas sintéticas A e B). Nenhum registro foi removido ou alterado.
- **Reconciliação:** a divergência é entre o pacote e o schema instalado. Ao reconciliar com os PRs #119/#123,
  confirmar se `pago_em` deve ficar em `cashflow_items` (como aqui) ou se o hook deve deixar de gravá-lo.
  Esta rodada não altera o hook, então a decisão fica para a reconciliação.

## Rodada 0.0.59 — preparação (2026-12-08): v058 aprovado, fixtures 0026 e executor v059 prontos

### Estado desta rodada

- **v058 (contas a receber) APROVADO** — consolidado em HOMOLOGACAO_FUNCIONAL.md §9.1 (novo): o compromisso
  `uyoyu28usb5alwc` (receber, 250) foi liquidado pelo executor v058 com os pagamentos `5s3z5qsmap531lg` (100,
  key `qa-v058-parcial-001`) e `n52ejemh6gfy3oe` (150, key `qa-v058-complementar-001`), todos 08/12/2026.
- **Fixtures 0026 criadas** (migração `0026_fixtures_qa_recorrencias.js`, idempotente e aditiva): 3 séries
  mensais ativas com compromisso próprio cada, dia 15, competência 2026-12, vencimento 2026-12-15, owner
  `yrntrls2nf7in8g` (conta A), marcadas "Fixture de homologacao QA — migracao 0026. Nao usar em producao.":
  - `QA-HOM-editar-002 (série)` = `le95p9m9khcjdy3` (valor 300) — item `9yjg2rcp8vl220d` (300);
  - `QA-HOM-cancelar-003 (série)` = `1csyxkijhh585u2` (valor 310) — item `ifa51p4c7mvbnd1` (310);
  - `QA-HOM-encerrar-004 (série)` = `z466fk0fhu0koln` (valor 320) — item `chq49jr840zfy5j` (320).
- **Executor v059 pronto, NÃO EXECUTADO** — `docs/pacote/galeno-qa-recorrencias-v059.sh` (§9.2 do
  HOMOLOGACAO_FUNCIONAL.md): rodar no Mac APÓS 09/12/2026 00:20 UTC; valida geração automática
  (duplicidades, vínculo, titularidade, vencimento), preservação das evidências e a edição, o cancelamento
  e o encerramento das séries 0026, mais o isolamento da conta B e a consistência final.

### Janela de geração e regra de competência (extraída do código, hooks/crons INTACTOS)

A geração automática de ocorrências financeiras é feita pelo cron `compromissos-serie-generate`
(`compromissos_serie.pb.js` v0.0.16, 20 0 \* \* \_ UTC). Os hooks `recurrences\__`documentados nesta rodada
pertencem ao módulo de PLANTÕES (shifts) —`recurrences_generate`(00:10, gera 60 dias à frente),`recurrences_generate_manual`(rota manual 60 dias, respeita`shift_exceptions`),
`recurrences_generate_ciclo`(rota manual por mês, ciclo S1→S2→S3→S4→S1→S2, dedup
owner+place+data+hora) e`recurrences_sync` (sync-preview/sync 'manter'/'futuros', protegendo
realizado/pago/cedido/conciliado) — e NÃO geram ocorrências financeiras.

Regras do cron financeiro, lidas no código:

- **Janela** ("próximos 3 meses" — k=0..2 com base em `now` UTC): competência do mês corrente e dos
  próximos 2. Rodando 09/12/2026, gera 2026-12, 2027-01 e 2027-02.
- **Competência**: `YYYY-MM` UTC; pula o mês se `fim_em` estiver definido e `mes > fim_em` — encerramento
  por prazo (usado pela fixture encerrar-004).
- **Vencimento**: dia pretendido preservado; dia 29/30/31 em mês curto conforme política
  (`ultimo-dia`: vence no último dia; `manter-dia`: pula o mês). A série evidência (dia 20, ultimo-dia)
  vence dia 20 em todos os meses desta janela; as fixtures 0026 (dia 15) vencem dia 15.
- **Idempotência**: um item por série+competência, garantido pela busca exata
  `owner + recorrencia_id + mes` em `cashflow_items` antes de criar (nenhum índice único novo; nada é
  recriado nem reaberto).
- **O que o cron NÃO faz**: não atualiza nem cancela ocorrências já geradas; o PATCH da série vale só
  para as competências novas.
- **Logs pós-09/12**: `[compromissos-serie-generate]`/`compromissos-serie-generate:` (source=hooks) e
  `crons` — uma execução por job, status ok; `criados` > 0 quando houver item novo.

### Preservações e restrições da rodada

Evidências v057/v058 (u4ahcmcfnsg0490, uyoyu28usb5alwc e os 4 pagamentos), contas A/B, crons e hooks:
intactos; nenhuma chamada à Cofly; nada em produção; credenciais só por variáveis de ambiente no executor.

## Rodada 0.0.58 — QA Financeiro 08/12 APROVADO; fechamento do diagnóstico do 400 (2026-12-08)

### Aprovação registrada em HOMOLOGACAO_FUNCIONAL.md §8.6

O QA Financeiro foi executado autenticadamente pelo usuário (Mac do usuário) em **08/12/2026**, contra a versão
0.0.57 (commit 983bb5b) — que já contém a correção do `cashflow_pagar.pb.js` da rodada 0.0.56. Log de evidência:
`galeno-qa-fin-v057-20261208T124600154477Z.log`. **TODOS os 9 testes PASSARAM** (tabela completa em §8.6):

1. Pagamento parcial R$ 40 — PASS (HTTP 200);
2. Idempotência da parcial — PASS (duplicado, sem 2º pagamento);
3. Excedente R$ 61 — PASS (HTTP 400, nada gravado);
4. Pagamento cruzado pela conta B — PASS (HTTP 400, isolamento preservado);
5. Liquidação complementar R$ 60 — PASS (HTTP 200);
6. Preenchimento de `pago_em` na liquidação integral — PASS;
7. Idempotência da integral — PASS (duplicado, sem 3º pagamento);
8. Dois pagamentos totalizando R$ 100 — PASS (exatamente 2 linhas, 40 + 60);
9. Demais coleções preservadas — PASS (nenhum efeito colateral).

### Fechamento do diagnóstico do HTTP 400 da liquidação parcial

- **Causa confirmada e validada em produção de QA pelo executor:** retorno de objeto JS puro (`return { ... }`)
  de dentro do callback de `$app.runInTransaction()` em `cashflow_pagar.pb.js` — em goja (JSVM) o callback vira
  função Go `func(txApp) error`, e o objeto JS não é conversível para `error`
  (`could not convert [object Object] to error`). Correção aplicada na rodada 0.0.56; a re-execução de 08/12/2026
  confirmou a parcial agora HTTP 200.
- **O estado ANTES desta rodada (hipótese dono-divergente, §8.2/DIAGNOSTICO 0.0.55) está SUPERADO pelo executor** —
  mantido como registro histórico, não como causa vigente.
- Isolamento por proprietário segue correto: POST da conta B → 400, nada gravado
  (`[cashflow-pagar] 400 dono-divergente`, somente em log de servidor).

### Identificadores de evidência permanente (NÃO REAPROVEITAR em novos testes; PRESERVAR)

- **Compromisso** `cashflow_items/u4ahcmcfnsg0490` — owner `yrntrls2nf7in8g` (conta A), tipo `pagar`, valor 100,
  `liquidado=100`, `situacao=liquidado`, `status=pago`, `pago_em=2026-12-08`, `liquidado_em=2026-12-08`,
  `updated=2026-12-08 12:48:17`.
- **Pagamento 1** `cashflow_payments/fkjq78drpxlhzsq` — `key qa-v057-parcial-001`, valor 40.
- **Pagamento 2** `cashflow_payments/tsrn5ke5vnl1jz0` — `key qa-v057-integral-001`, valor 60.
- **Log** `galeno-qa-fin-v057-20261208T124600154477Z.log`.

### Fixtures novas desta rodada (migração 0025, idempotente — para os PRÓXIMOS testes)

- **Compromisso receber** `cashflow_items/uyoyu28usb5alwc` — descricao `QA-HOM-receber-001`, owner `yrntrls2nf7in8g`,
  tipo `receber`, valor 250, `situacao=pendente`, `status=pendente`, `liquidado=0`, mes `2026-12`,
  vencimento 2026-12-20, `recorrencia_id=0t32pwcfur94dia`, `pago_em`/`liquidado_em` vazios.
- **Série de recorrência** `cashflow_recurrences/0t32pwcfur94dia` — descricao `QA-HOM-receber-001 (série)`, owner
  `yrntrls2nf7in8g`, `ativo=true`, tipo `receber`, valor 250, `dia_vencimento=20`,
  `politica_vencimento=ultimo-dia`, sem `fim_em`; gerável pelo cron existente `compromissos-serie-generate`
  (00:20 UTC) SEM qualquer alteração nele.

### Crons — estado após a rodada 0.0.58

`recurrences-generate` (10 0 \* \* _ UTC) e `compromissos-serie-generate` (20 0 _ \* \* UTC), ambos **RUNNING** e
inalterados; última execução de cada: ok em 2026-12-08 00:10 e 00:20 UTC. Nenhum cron criado, removido ou
renomeado nesta rodada; nenhum hook alterado; nenhuma chamada à Cofly; nada em produção.

## Rodada 0.0.56 — Causa CONFIRMADA do HTTP 400 da liquidação parcial (2026-12-06)

### Causa confirmada pelo executor §8.4 (erro exato)

O usuário executou o executor financeiro de HOMOLOGACAO_FUNCIONAL.md §8.4: POST autenticado pela **conta A
(proprietária do compromisso `cashflow_items/u4ahcmcfnsg0490`)** em 06/12/2026 15:32:56 UTC → **HTTP 400** com o
erro exato **`could not convert [object Object] to error`**. Autenticação, identidade, propriedade e isolamento
passaram na execução (a conferência de dono do executor abortaria se divergisse); o compromisso permaneceu intacto
e sem pagamentos (`cashflow_payments` vazio — nada a limpar). **A hipótese de dono-divergente/token errado das
rodadas anteriores está descartada.**

### Ponto exato no código

`pocketbase/hooks/cashflow_pagar.pb.js` — dentro do callback de `$app.runInTransaction((txApp) => { ... })`, o
ramo de liquidação parcial fechava com `return { duplicado: false, situacao: 'parcial', liquidado: valorPago }`
(o ramo de idempotência retornava o objeto equivalente com `duplicado: true`). Em goja (JSVM), o callback é
convertido para uma função Go `func(txApp) error`: um `return` de objeto JS puro não é conversível para a
interface `error`, e o runtime produz exatamente `could not convert [object Object] to error` — lançado dentro da
transação, derrubando a operação como 400 genérico. **Este é o ponto que produz a mensagem vista pelo usuário.**

### Correção aplicada (padrão determinado pelo usuário)

- Variável de resultado declarada FORA da transação (`let resultado = null`); o callback atribui a ela
  (`resultado = { ... }`) e **termina sem `return` de objeto** (`return;` vazio apenas no ramo de idempotência).
- Erros dentro da transação continuam sendo `BadRequestError` real do PocketBase (nunca objeto JS puro) —
  a mensagem "compromisso não encontrado" e o isolamento por `owner !== auth.id → 400` permanecem byte a byte.
- Preservado integralmente: atomicidade (`runInTransaction`), idempotência por `key` em `cashflow_payments`,
  validação de saldo/excedente, isolamento por proprietário, gravação de `pago_em` na liquidação integral
  (migração 0024). Nenhuma migração necessária; nenhuma rota renomeada.

### Varredura dos demais hooks transacionais

Os 26 call sites de `runInTransaction` em `pocketbase/hooks/` foram varridos por padrões de retorno
(`return {`, `return [`, `return template`, `return identificador`). Resultado: **nenhum outro hook** retorna
objeto de dentro do callback transacional (os `return {...}` de `importacoes.pb.js` são de funções internas
JS→JS, chamadas normais dentro do callback de rota — conversão inofensiva, sem envolver a fronteira Go).
Apenas `cashflow_pagar.pb.js` tinha o defeito.

### Verificação

- `run_qa` aprovado (lint, typecheck, build); `deploy_backend` efetuado; `list_backend_functions` pós-deploy
  confirma a rota `POST /backend/v1/cashflow/{id}/pagar` ativa.
- **Teste funcional do POST não executado pelo agente** (sem POST no ambiente): a confirmação final é a
  re-execução do executor §8.4 pelo usuário — agora esperado 200 na parcial (c), 200 na integral (e),
  200 `duplicado=true` na idempotência (f), 400 de excedente (g) e 400 de isolamento (h) com log
  `[cashflow-pagar] 400 dono-divergente`.

### Reconciliação com o PR #123

O hook corrigido diverge do pacote original (que fazia `return { ... }` dentro do callback transacional —
defeito que só se manifesta no runtime JSVM do Skip Cloud). Ao reconciliar, incorporar este padrão
(variável de resultado externa ao callback) ao PR, com registro no histórico de que a versão do pacote
quebra a liquidação parcial na JSVM.

## Rodada 0.0.55 — financeiro: instrumentação implantada, varredura hooks × schema e executor único (2026-12-06)

### 1. Instrumentação do `cashflow_pagar` IMPLANTADA

- Hook `cashflow_pagar.pb.js` (v0.0.17, instrumentado na rodada 0.0.54) foi **implantado** nesta rodada
  (`deploy_backend` + confirmação em `list_backend_functions`: rota `POST /backend/v1/cashflow/{id}/pagar` ativa).
- O log de servidor `[cashflow-pagar]` distingue `id-inexistente` de `dono-divergente`; a resposta ao cliente
  permanece a original do pacote (400 genérico "compromisso não encontrado").
- **Causa do 400 de 14:08 = HIPÓTESE, não fato.** Por correção de leitura do usuário, a sequência GET 200 →
  GET 404 pode ter sido o teste intencional de isolamento A/B — não afirmar que o POST pagou com token incorreto.
  A hipótese `dono-divergente` só se confirma na PRÓXIMA ocorrência (log) ou no executor único
  (HOMOLOGACAO_FUNCIONAL.md §8.4, passo h). Estado do item `u4ahcmcfnsg0490` (leitura viva): sem pagamentos,
  `liquidado=0`, `situacao=pendente`.

### 2. Varredura hooks × schema — 31/31 compatíveis

Método e tabela completa: HOMOLOGACAO_FUNCIONAL.md §8.3. Resumo: todos os campos lidos e gravados pelos 31 hooks
existem no schema vivo; a única divergência já identificada (`pago_em` em `cashflow_items`) foi corrigida pela
migração 0024. **Nenhuma migração nova (0025+) foi necessária nesta rodada.**

### 3. Executor único pronto (NÃO EXECUTADO)

HOMOLOGACAO_FUNCIONAL.md §8.4: bloco único de curl no terminal do usuário, com login A/B por variáveis de
ambiente (credenciais nunca no documento), conferência de dono antes de cada mutação (aborta se divergir) e os
testes pendentes numa passagem: parcial 40, verificação pós-parcial, integral 60, `pago_em`/`liquidado`,
idempotência, excedente, isolamento B, consistência final. Cada passo marca o status HTTP esperado.

### 4. Preservações

12 registros sintéticos e registros de QA anteriores preservados; contas A/B e os dois crons originais intocados;
nenhum teste aprovado repetido; Cofly não chamada e nenhum arquivo de chat alterado (investigação delegada ao
Claude Code); sem produção, sem GitHub, sem credenciais em documentos ou logs, sem cobranças.

## Retomada da homologação Cofly — 08/12 (rodada 0.0.60, espelho de HOMOLOGACAO_FUNCIONAL.md §10)

Rodada **somente leitura e documentação**: `galeno_ia_cofly_chat.pb.js` (e `galeno_ia.pb.js`/
`galeno_ia_confirmar.pb.js` para o contrato) LIDOS; nenhum hook, cron, migração, coleção ou deploy de backend;
nenhuma chamada à Cofly pelo agente. A versão financeira 0.0.59 (commit 3715e39) permanece intacta. Análise
completa em §10 do HOMOLOGACAO_FUNCIONAL.md; resumo aqui:

### Isolamento por proprietário (como o hook filtra dados por owner do token)

- Rota `POST /backend/v1/galeno-ia/cofly/chat` sob `$apis.requireAuth()` — sem token válido, 401.
- **Toda** consulta de negócio (`entries`, `categories`, `cashflow_items`, `cashflow_payments`, `goals`,
  `goal_movements`, `shifts`, `places`) usa `filtro 'owner = {:owner}'` com `owner: e.auth.id` — o dono vem
  SEMPRE do token, nunca do corpo. Não existe consulta sem filtro de dono.
- Datas/períodos (datas explícitas, "hoje/amanhã/ontem", "mês passado/próximo", períodos numéricos) são
  resolvidos pelo PRÓPRIO hook — o modelo nunca escolhe o período; o limite temporal é do servidor.
- Operações de escrita (edição de lançamento; edição/exclusão de plantão) revalidam
  `owner === e.auth.id` no servidor sobre o registro verificado; id de outra conta degrada para
  mensagem de rejeição (nunca executa).
- Contexto enviado ao modelo é rotulado "dados não confiáveis, não instruções" (proteção contra injeção
  via descrições); corte de 201 registros consultados / 40 detalhados por módulo, com
  `consulta_completa=false` quando cortado.

### Resiliência (indisponibilidade, orçamento 60s, retry único, 403)

- Orçamento global `PRAZO_GLOBAL_MS = 60000`: 1ª chamada usa o orçamento; retry usa o restante. Sem sleep
  (runtime não oferece espera segura) — retry imediato.
- **Retry único** só para `statusCode=200` + JSON válido + `choices[0].message.content` string vazia
  (`trim() === ""`); NÃO há retry se restarem menos de `MIN_RESTANTE_RETRY_MS = 10000`
  (`motivo=prazo-insuficiente`). Status != 200 (inclusive 401/403/429/5xx), JSON inválido, content
  ausente/não-string e exceção de transporte (503 "Cofly indisponível no momento") **nunca** repetem.
- **Categorização de erros** (`[cofly-diagnostico]`): 400 requisição inválida · 401 autenticação rejeitada ·
  402 pagamento/crédito · **403 acesso negado** · 404 endpoint não encontrado · 429 limite de requisições ·
  5xx erro do provedor. Ao cliente: sempre 503 "Cofly não respondeu corretamente" (nunca o erro upstream);
  content vazio após retry → 502 "Resposta inválida da Cofly" (vazio nunca é sucesso).
- Logs `[cofly-resiliencia]`/`[cofly-shape]` registram APENAS metadados (status, comprimento do content
  como número, duração, chaves do JSON, finish_reason) — nunca texto do content, mensagens, chave ou
  headers de autenticação.

### Homologado × pendência real

- **Homologado (06/12)**: matriz T1–T4 concluída — 4/4 cenários HTTP 200 com `content` vazio até no payload
  mínimo oficial (T1) ⇒ causa do vazio é do PROVEDOR Cofly, não do payload do Galeno; marcador estrutural:
  respostas vazias vêm sem `usage`, sucessos com `usage`. Retry único validado em produção de QA (13:21:01
  UTC conta B: 2 tentativas, 2ª também vazia → 502 controlado; 13:21:27 conta A: 1 tentativa, sucesso com
  `content` de 174 caracteres). Shape validado (`[cofly-shape]`, v0.0.43). Isolamento por dono aprovado no
  QA Operações (§7.2). Egress 34.193.171.91 = IP autorizado na Cofly (0.0.51) — origem de rede descartada.
- **Pendência REAL**: (1) HTTP 200 com `content` vazio frequente (logs de 06/12: 13:07, 13:21 conta B,
  13:49, 13:50, 14:25) — causa do provedor, mitigada pelo retry; (2) um **403 isolado** em 12:35:44 UTC
  de 06/12 (`categoria=acesso negado`), sem recorrência no log e sem causa constatada — registrar horário
  se voltar a ocorrer.

### Credencial `COFLY_API_KEY`

Lida por `$os.getenv` só no momento do envio; se ausente, a rota responde 503 "Cofly não configurada neste
ambiente" (comportamento por leitura). Presença confirmada no homolog (sucesso real em 06/12). **Nunca**
logada (nenhum dos três blocos de log a captura), nunca em resposta ao cliente, arquivo, migração ou
`VITE_*`; valor de segredo não aparece neste documento nem no executor.

### Rodada 0.0.61 — fixture da CONTA B (espelho de HOMOLOGACAO_FUNCIONAL.md §9.5, 2026-12-08)

Migração `0027_fixture_b_cofly.js` criou, na coleção `cashflow_items`, a fixture
**`QA-HOM-B-COFLY-001`** (id `ght7k165nno6rhn`) para testes de leitura Cofly restritos à conta B:
owner **`1etbxv6et5vdrd5`**, tipo `receber`, valor 783.47, vencimento 2026-12-18, competência 2026-12,
status/situacao `pendente`, `recorrencia_id` vazio, nenhum pagamento, obs
"Fixture exclusiva de homologação Cofly. Não utilizar em produção."

**CORREÇÃO de ID**: o dono correto da conta B é `1etbxv6et5vdrd5` (conferido na base viva — users tem
exatamente 2 registros: `yrntrls2nf7in8g` = Homologação A e `1etbxv6et5vdrd5` = Homologação B). O ID
antes informado ("1etbx6v6etvd5rd5") tinha caracteres transpostos e NÃO existe. Migração aditiva e
idempotente (dedup owner+descricao); nenhum hook, cron, migração anterior, evidência QA ou chamada à
Cofly nesta rodada.

### Executor de QA do chat — `docs/pacote/galeno-qa-cofly-chat-v059.sh` (NÃO EXECUTADO; roda no Mac)

Preparado nesta rodada, no padrão do executor v059 de recorrências: senha por `read -rsp` (entrada oculta),
credenciais de A e B separadas, TLS obrigatório (`--proto '=https'`, recusa não-https), trava anti-
execução-duplicada via `mkdir /tmp/galeno-qa-cofly-chat-v059.lock`, redação de tokens/senhas em todo log e
log local datado. Cenários (a)–(d) derivados do contrato REAL do hook: login A + identidade; 5 perguntas
financeiras pela rota real `POST /backend/v1/galeno-ia/cofly/chat` (corpo `{"mensagem": ...}`) — receitas,
despesas, plantões, compromissos e referência temporal explícita ("mês de dezembro de 2026") — com registro
de status HTTP, tamanho do content e tempo, content vazio marcado **FALHA DE PROVEDOR** e repetido uma vez;
login B com consulta de isolamento (valores da conta A — 100/250/300/310/320 — não podem aparecer);
nenhuma chamada à produção. Interpretação e tabela de passos: HOMOLOGACAO_FUNCIONAL.md §10.5.

## Rodada 0.0.64 — mecanismo determinístico financeiro validado no runtime real (2026-12-08)

Base: v0.0.63 (commit `a23728a`), que já continha o mecanismo determinístico financeiro do
`galeno_ia_cofly_chat.pb.js`. **Nenhum hook permanente, cron, migração, credencial ou regra financeira
alterado; nenhuma gravação no banco; nenhuma chamada à Cofly nesta rodada** (diferenciação
determinístico×Cofly provada por código + logs históricos de 08/12). Documentação completa:
HOMOLOGACAO_FUNCIONAL.md §11 (tabela PASS/FAIL por item do checklist, evidências e GO/NO-GO).

### Mecanismo de validação (hook efêmero, removido após a coleta)

- `cofly_diag_temp.pb.js` com cron `* * * * *` (mesmo padrão do `diagnostico-egress-ip` da 0.0.51):
  réplica 1:1 do mecanismo determinístico, executada contra os dados VIVOS da homologação,
  **somente leitura** (nenhum `save`/`update`/`delete`, nenhuma chamada HTTP externa).
- Execução viva observada em **2026-12-08 16:09:00 UTC**: `cron job "cofly-diag-temp" finished status=ok
durationMs=13` (stream crons) + 22 linhas `[cofly-diag]` (stream hooks).
- Contagens brutas do banco vivo: cashflowA=5, cashflowB=1, entriesA=3, entriesB=1, shiftsA=2,
  shiftsB=1, saldosA=0, saldosB=0.
- Hook efêmero REMOVIDO e redeploy efetuado; `grep cofly_diag_temp pocketbase/hooks/` = nenhum
  resultado; os 31 hooks originais permanecem intactos.

### Resultados vivos (placar 16 PASS / 1 FAIL — FAIL é artefato de asserção, não do hook)

- **A (conta A, `yrntrls2nf7in8g`)** — `A-01` determinística "Encontrei 5 compromisso(s)… 12/2026";
  `A-02` valores 100/250/300/310/320 presentes; `A-03` "situação liquidado" × "situação pendente"
  distintos; `A-04` 783,47 (conta B) ausente. Plantões: `PLA-01` "Encontrei 2 plantão(ões)… 12/2026"
  (sem regressão). Ausência real: `AUS-01` "janeiro de 2027" → "não encontrei registros nesse período"
  (não inventa).
- **B (conta B, `1etbxv6et5vdrd5`)** — `B-01` determinística "Encontrei 1 compromisso(s)… 12/2026";
  `B-02` "R$ 783,47, vencimento 18/12/2026, situação pendente" (fixture `ght7k165nno6rhn`);
  `B-03` valores 100/250/300/310/320 de A ausentes. Plantões: `PLA-02` "Encontrei 1 plantão(ões)" com
  R$ 730,00 e sem 200/150 de A. Ausência real: `AUS-02` jan/2027 sem 783,47.
- **B-04 (único FAIL)** — a asserção `!r.includes('QA-HOM-')` colidia com o nome do PRÓPRIO fixture de B
  (`QA-HOM-B-COFLY-001`); a resposta logada de B continha apenas o compromisso de B. Asserção corrigida
  (contra as descrições específicas da conta A) no hook efêmero e no executor offline; reexecução viva
  não pôde ser observada (orçamento de leitura de logs esgotado nesta rodada).
- **Entries e saldos** — `ENT-01`/`ENT-02`: "receitas neste mês" → ausência real clara ("não encontrei
  receita(s) nesse período para sua conta") sem inventar valores; `ENT-03`: valores 120/135,75/123,45
  de A presentes sem filtro de tipo. `SAL-01`/`SAL-02`: "não há nenhum saldo registrado até agora" —
  texto restrito a saldos registrados, declarando que não recalcula nem estima valores.
- **Diferenciação determinístico × Cofly** — o mecanismo determinístico roda ANTES da chamada à Cofly;
  o texto de ausência só se baseia em registros do banco; perguntas fora do spec seguem à Cofly como
  antes (logs `[cofly-shape]`/`[cofly-resiliencia]` de 08/12 15:28–15:29 UTC: chamadas reais, status 200,
  content 168/657 caracteres). Falha da Cofly NUNCA vira "não encontrei registros". **A aprovação destes
  testes não valida a inteligência do modelo Cofly** — apenas o mecanismo determinístico.

### Artefatos e pendências

- Executor offline para o Mac: `docs/pacote/galeno-qa-deterministico-offline-v064.mjs` (Node puro,
  réplica 1:1, 33+ asserções mapeadas aos itens do checklist; tabela §11.3 do HOMOLOGACAO_FUNCIONAL.md).
- GO/NO-GO proposto: **GO para homologação do mecanismo determinístico**, condicionado à reexecução do
  B-04 corrigido (formalidade residual — a resposta viva de B já cumpria a intenção do item).
- Pendências herdadas intactas: executores v059/v059-chat no Mac do usuário; content vazio frequente e
  403 isolado de 06/12 junto ao provedor Cofly.

## Rodada 0.0.66 — encerramento documental: reexecução viva 44/44, limpeza confirmada e CONGELAMENTO (2026-12-08, base commit `bff06bf`)

Espelho de HOMOLOGACAO_FUNCIONAL.md §11.6. **Nenhum hook permanente, cron, migração, credencial ou
registro financeiro alterado; nenhuma chamada à Cofly; sem IA nativa da Skip; nada publicado.**

### (a) Placar ORIGINAL da rodada 0.0.66 (1ª execução viva, asserções antigas)

Logs `[cofly-diag]` de 2026-12-08 16:09–16:21 UTC (cron `cofly-diag-temp` ok em todos os ciclos):
**42 PASS / 2 FAIL** em 44 asserções. Contagens brutas do banco vivo: cashflowA=5, cashflowB=1,
entriesA=3, entriesB=1, shiftsA=2, shiftsB=1, saldosA=0, saldosB=0.

### (b) Classificação dos 2 FAILs — artefatos de asserção, não defeitos do mecanismo

- **ENT-02**: esperava despesa de R$ 123,45 da conta A que NUNCA EXISTIU (registro `QA-22cb0c333d-despesa-A`
  é tipo `efetivado`; o banco vivo não tem nenhuma entry tipo despesa para A). O mecanismo respondeu
  CORRETAMENTE à ausência real ("não encontrei despesa(s) nesse período para sua conta"). Asserção
  corrigida: esperar ausência real para A; a despesa real de B (R$ 456,78) é validada só no cenário de
  isolamento (`B-05`), sem cruzar donos.
- **SAL-02**: exigia `R$ 1.200,00` com ponto de milhar; o `fmtBRL` nunca teve separador de milhar e a
  resposta viva trouxe valores CORRETOS (`R$ 1200,00` / `R$ -350,50`). Asserção corrigida para comparar
  VALORES (1200 / -350.50), não formatação.

### (c) REEXECUÇÃO viva de hoje (suíte corrigida COMPLETA, 44 asserções)

Hook efêmero recriado no padrão validado (cron `* * * * *`, somente leitura, zero chamadas à Cofly, zero
escrita) e REMOVIDO após a coleta. Placar EFETIVAMENTE OBTIDO no runtime real, sem ajuste a posteriori:
**44 PASS / 0 FAIL em DOIS ciclos consecutivos** — 16:46:00.020Z e 16:47:00.023Z UTC de 08/12/2026
(`PLACAR: 44 PASS / 0 FAIL — total 44 asserções (esperado 44)`). ENT-02 PASS (ausência real de despesas
para A), SAL-02 PASS (valores 1200,00 / -350,50), B-05 PASS (despesa de B R$ 456,78 só no isolamento),
B-04 PASS (correção de 0.0.65 mantida).

### (d) Confirmação de ausência de hooks temporários

Hook efêmero removido do repositório e redeploy efetuado; `list_backend_functions` confirma apenas os
**31 hooks permanentes** (nenhuma rota/registro `cofly-diag-temp`); nenhum log `[cofly-diag]` novo após
a remoção; no agendador restam somente os 2 crons RUNNING permanentes (`recurrences-generate` e
`compromissos-serie-generate`). Trilha git preservada (remoção via commit, sem reescrita de histórico).
Registro factual: o hook efêmero da própria rodada 0.0.66 ainda estava deployado no backend durante a
coleta (corridas 16:09–16:21 com a suíte antiga); a remoção desta rodada elimina-o de fato do ambiente.

### (e) CONGELAMENTO formal da implementação

O hook `galeno_ia_cofly_chat.pb.js` (mecanismo determinístico financeiro, v0.0.63/64) fica CONGELADO a
partir deste registro (rodada 0.0.66, 08/12/2026): qualquer alteração posterior exige NOVA rodada de
homologação autorizada, com reexecução da suíte de 44 asserções (executor offline ou hook efêmero no
padrão §11.2) e novo registro GO.

### (f) Escopo Cofly

ZERO respostas determinísticas foram contabilizadas como sucesso da Cofly em toda a homologação
(diferenciação provada por código + logs, §0.64). A qualidade do modelo Cofly segue em trilho separado:
content vazio frequente em triagem com o provedor (mitigado por retry único); executor
`galeno-qa-cofly-chat-v059.sh` pendente no Mac do usuário; 403 isolado de 06/12 sem causa constatada.

### (g) DECISÃO: GO — frente encerrada

**GO.** O mecanismo determinístico financeiro está homologado no runtime real: 44/44 PASS na suíte
corrigida em dois ciclos vivos, isolamento bidirecional A/B comprovado, ausência real nunca inventada,
contrato e resiliência da rota Cofly intocados, ambiente sem hooks temporários. Qualquer alteração no
hook congelado reabre a homologação. Pendências herdadas (executores no Mac; content vazio e 403 junto
ao provedor) seguem em trilho próprio, fora do escopo do mecanismo determinístico.
