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
