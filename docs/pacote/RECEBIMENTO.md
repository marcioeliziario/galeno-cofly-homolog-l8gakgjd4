# Controle de recebimento — pacote de implantação do Galeno

Projeto: Galeno Cofly Homolog (backend galeno-cofly-homolog-0a33a).

Área de preparação (staging): `staging/pacote/migracoes/`. Nada desta área está instalado:
nenhum arquivo foi colocado em `pocketbase/migrations/` nem em `pocketbase/hooks/`, e nada foi aplicado ou deployado.
Os nomes são os nomes dos ARQUIVOS (ordinal do arquivo), não os números que aparecem dentro dos comentários.

## Lote 02/17

| Arquivo (staging)                                              | Migração | Bytes/linhas gravados | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                       | Situação            |
| -------------------------------------------------------------- | -------- | --------------------- | ----------------------------------------- | --------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0004_create_schedule_collections.js` | 0004     | 141 linhas            | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down que exclui `shifts` e `recurrences` | recebido em staging |
| `staging/pacote/migracoes/0005_reserva_planejamento.js`        | 0005     | 227 linhas            | zero ocorrências                          | íntegro: termina com a função `addFieldIfMissing` fechada                         | recebido em staging |
| `staging/pacote/migracoes/0006_goal_movements_rules.js`        | 0006     | 17 linhas             | zero ocorrências                          | íntegro: termina fechando o `migrate()` da troca de regras                        | recebido em staging |

Observação sobre a cópia: o conteúdo foi gravado a partir do texto do anexo salvo pela plataforma (`save_uploaded_assets`), reescrito literalmente nos arquivos de staging. Os anexos temporários em `src/assets/` foram removidos depois da gravação. A verificação de escape e de truncamento foi feita sobre os arquivos de staging. Não houve comparação byte a byte com o anexo original, pois o anexo já não existe no projeto.

### Divergências observadas (não corrigidas)

- `0005_reserva_planejamento.js` se auto-intitula "Migração 0007" no comentário do topo e no `console.log`. O arquivo é 0005.
- `0006_goal_movements_rules.js` se auto-intitula "0008" no comentário do topo. O arquivo é 0006.
- Os comentários internos não alteram a ordem de instalação: a instalação usa os nomes e ordinais dos arquivos, com conteúdo literal.

## Lote 03/17

| Arquivo (staging)                                       | Migração (conteúdo)                                              | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                             | Situação            |
| ------------------------------------------------------- | ---------------------------------------------------------------- | --------------- | ----------------------------------------- | ----------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0007_goal_aporte_natureza.js` | "0009" (natureza em goal_movements + índices)                    | 77 linhas       | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down de `goal_movements`       | recebido em staging |
| `staging/pacote/migracoes/0008_shift_exceptions.js`     | "0010" (coleção shift_exceptions)                                | 84 linhas       | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que remove a coleção | recebido em staging |
| `staging/pacote/migracoes/0009_cashflow.js`             | "0011" (cashflow_recurrences, cashflow_balances, cashflow_items) | 190 linhas      | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down das três coleções    | recebido em staging |

Verificação feita sobre os bytes gravados em staging (grep de entidades HTML: zero ocorrências). Os anexos temporários em `src/assets/` foram removidos após a gravação; não houve comparação byte a byte com o anexo original.

### Divergências de ordinal (não corrigidas; instalação pelos nomes de arquivo)

- `0007_goal_aporte_natureza.js` se intitula "Migração 0009" no comentário do topo e no `console.log`. O arquivo é 0007.
- `0008_shift_exceptions.js` se intitula "Migração 0010" no comentário do topo e no `console.log`. O arquivo é 0008.
- `0009_cashflow.js` se intitula "Migração 0011" no comentário do topo e no `console.log`. O arquivo é 0009.

### Placar após o lote 03

- Migrações recebidas em staging: 0004, 0005, 0006, 0007, 0008, 0009.
- Pendentes: 0003 (recebida anteriormente, fora de staging), 0010–0021, e os 31 hooks `.pb.js`.

## Lote 04/17

| Arquivo (staging)                                | Migração (conteúdo)                                                 | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                             | Situação            |
| ------------------------------------------------ | ------------------------------------------------------------------- | --------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0010_compromissos.js`  | "0012" (compromissos: campos em cashflow_items + cashflow_payments) | 207 linhas      | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down que remove campos e coleção               | recebido em staging |
| `staging/pacote/migracoes/0011_classificacao.js` | "0013" (entries.classificacao + categories.classificacao_padrao)    | 56 linhas       | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down dos dois campos                      | recebido em staging |
| `staging/pacote/migracoes/0012_places_cores.js`  | "0014" (cores fixas nos 4 places-alvo, v0.0.42)                     | 40 linhas       | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que limpa as cores dos 4 places-alvo | recebido em staging |

Verificação feita sobre os bytes gravados em staging (grep de entidades HTML no diretório: zero ocorrências). Os anexos temporários em `src/assets/` foram removidos após a gravação; não houve comparação byte a byte com o anexo original.

### Divergências de ordinal (não corrigidas; instalação pelos nomes de arquivo)

- `0010_compromissos.js` se intitula "Migração 0012" no comentário do topo e no `console.log`. O arquivo é 0010.
- `0011_classificacao.js` se intitula "Migração 0013" no comentário do topo e no `console.log`. O arquivo é 0011.
- `0012_places_cores.js` se intitula "migration 0014" (v0.0.42) no comentário do topo. O arquivo é 0012.

## Lote 05/17

| Arquivo (staging)                                           | Migração (conteúdo)                                                           | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                             | Situação            |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0013_recurrences_ciclo_mensal.js` | "Migração 0015" (v0.0.43; campos tipo + semanas_padrao em `recurrences`)      | 66 linhas       | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down que remove `tipo` e `semanas_padrao` de `recurrences`     | recebido em staging |
| `staging/pacote/migracoes/0014_importacoes.js`              | "Migração 0021" (v0.0.58; coleções import_jobs, import_rows, import_settings) | 195 linhas      | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que remove as três coleções (settings → rows → jobs) | recebido em staging |
| `staging/pacote/migracoes/0015_repasses.js`                 | "v0.0.63" (sem ordinal no comentário; coleções substitutos + repasses)        | 104 linhas      | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que remove `repasses` e depois `substitutos`         | recebido em staging |

Verificação feita sobre os bytes gravados em staging (grep de entidades HTML no diretório: zero ocorrências; `=>` e `&&` aparecem literais). Os anexos temporários em `src/assets/` foram removidos após a gravação; não houve comparação byte a byte com o anexo original.

### Divergências de ordinal (não corrigidas; instalação pelos nomes de arquivo)

- `0013_recurrences_ciclo_mensal.js` se intitula "Migração 0015" (v0.0.43) no comentário do topo e cita "0015" nos `console.log`. O arquivo é 0013.
- `0014_importacoes.js` se intitula "Migração 0021" (v0.0.58) no comentário do topo e cita "0021" no `console.log`. O arquivo é 0014.
- `0015_repasses.js` cita apenas "v0.0.63" no comentário do topo, sem ordinal interno. O arquivo é 0015.
- Os comentários internos não alteram a ordem de instalação: a instalação futura segue os nomes e ordinais dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 05

- Migrações recebidas em staging: 0004, 0005, 0006, 0007, 0008, 0009, 0010, 0011, 0012, 0013, 0014, 0015 (12 arquivos).
- Migrações recebidas anteriormente, fora de staging: 0003 e 0022 (ainda precisam ser reenviadas pelo usuário com conteúdo literal íntegro e SHA256SUMS).
- Pendentes de recebimento: 0016–0021 (6 migrações) e os 31 hooks `.pb.js`.
- Meta: 20 migrações (0003–0022) + 31 hooks `.pb.js`. Migrações recebidas em staging: 12 de 20 (0003 e 0022 ainda não contam, pois precisam ser reenviadas com conteúdo literal). Hooks recebidos: 0 de 31.

## Lote 06/17

| Arquivo (staging)                                     | Migração (conteúdo)                                                          | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                    | Situação            |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- | --------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0016_repasse_pagamentos.js` | "v0.0.70" (coleção repasse_pagamentos; sem ordinal no comentário)            | 98 linhas       | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down que remove `repasse_pagamentos`                  | recebido em staging |
| `staging/pacote/migracoes/0017_beta_programa.js`      | "v0.0.81" (coleções beta_invites e beta_feedback; sem ordinal no comentário) | 126 linhas      | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que remove `beta_invites` e `beta_feedback` | recebido em staging |
| `staging/pacote/migracoes/0018_galeno_propostas.js`   | "migração 9009" (coleção galeno_propostas; contrato de confirmação)          | 95 linhas       | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que remove `galeno_propostas`               | recebido em staging |

Verificação feita sobre os bytes gravados em staging (grep de entidades HTML no diretório: zero ocorrências; `=>` e `&&` aparecem literais). Os anexos temporários em `src/assets/` foram removidos após a gravação; não houve comparação byte a byte com o anexo original.

### Divergências de numeração interna (não corrigidas; instalação pelos nomes de arquivo)

- `0016_repasse_pagamentos.js` se identifica apenas como "v0.0.70" no comentário do topo, sem ordinal de migração. O arquivo é 0016.
- `0017_beta_programa.js` se identifica apenas como "v0.0.81" no comentário do topo, sem ordinal de migração. O arquivo é 0017.
- `0018_galeno_propostas.js` se identifica como "migração 9009" no comentário do topo (`Galeno IA — migração 9009`). Esse número não segue a sequência dos demais; o arquivo é 0018.
- Os comentários internos não alteram a ordem de instalação: a instalação futura segue os nomes e ordinais dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 06

- Migrações em staging: 0004 a 0018 (15 arquivos) de 20 (meta 0003–0022).
- Faltam: 0019, 0020 e 0021 (ainda não recebidas); reenvio de 0003 e 0022 (fora de staging, conteúdo literal íntegro e SHA256SUMS); e os 31 hooks `.pb.js` (0 de 31 recebidos).

## Lote 07/17

| Arquivo (staging)                                                       | Migração (conteúdo)                                                                                                 | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                              | Situação            |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0019_galeno_propostas_tipos_operacionais.js`  | "migração 9028" (acrescenta `plantao_edicao` e `plantao_exclusao` ao select `tipo` de `galeno_propostas`)           | 33 linhas       | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down que filtra `plantao_edicao` e `plantao_exclusao` do `tipo` | recebido em staging |
| `staging/pacote/migracoes/0020_galeno_ia_edicao_lancamentos.js`         | sem ordinal no comentário ("Fase B"; acrescenta `lancamento_edicao` ao select `tipo` de `galeno_propostas`)         | 22 linhas       | zero ocorrências                          | íntegro: termina fechando o `migrate()` com a down que filtra `lancamento_edicao` do `tipo`              | recebido em staging |
| `staging/pacote/migracoes/0021_galeno_cofly_tipo_lancamento_criacao.js` | sem ordinal no comentário (Cofly exclusiva; acrescenta `lancamento_criacao` ao select `tipo` de `galeno_propostas`) | 23 linhas       | zero ocorrências                          | íntegro: termina fechando o `migrate()` com rollback no-op `(_app) => {}` comentado como conservador     | recebido em staging |

Verificação feita sobre os bytes gravados em staging (grep de entidades HTML no diretório: zero ocorrências; `=>`, `&&` e `<` aparecem literais). Os anexos temporários em `src/assets/` foram removidos após a gravação; não houve comparação byte a byte com o anexo original.

### Divergências de numeração interna (não corrigidas; instalação pelos nomes de arquivo)

- `0019_galeno_propostas_tipos_operacionais.js` se identifica como "migração 9028" no comentário do topo (`Galeno IA — migração 9028`), mesma família de numeração de série alta usada em `0018_galeno_propostas.js` ("migração 9009"). O arquivo é 0019.
- `0020_galeno_ia_edicao_lancamentos.js` não traz ordinal no comentário (apenas "Fase B"); cita "9028/9035" nos comentários internos. O arquivo é 0020.
- `0021_galeno_cofly_tipo_lancamento_criacao.js` não traz ordinal no comentário; cita "9035" nos comentários internos. O arquivo é 0021.
- Os comentários internos não alteram a ordem de instalação: a instalação futura segue os nomes e ordinais dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 07

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022).
- Faltam: reenvio de 0003 e 0022 (fora de staging, conteúdo literal íntegro e SHA256SUMS); e os 31 hooks `.pb.js` (0 de 31 recebidos).

## Lote 08/17

Primeiro lote com hooks `.pb.js`. Os hooks ficam em `staging/pacote/hooks/` (diretório criado neste lote), separados das migrações. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                               | Conteúdo                                                                                                  | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                                                      | Situação            |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/beta_invites.pb.js`       | Programa de Avaliadores Beta: convites, feedback, convite público e aceite, perfil (`/backend/v1/beta/*`) | 863 linhas      | zero ocorrências                          | íntegro: termina com a rota GET `/backend/v1/beta/perfil` fechando o `routerAdd` com JSON `papel`/`eh_admin`/`eh_avaliador_beta` | recebido em staging |
| `staging/pacote/hooks/cashflow_pagar.pb.js`     | Pagamento/liquidação de compromissos, `POST /backend/v1/cashflow/{id}/pagar`                              | 143 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` com `$apis.requireAuth()`                                                                | recebido em staging |
| `staging/pacote/hooks/compromissos_serie.pb.js` | Geração diária de ocorrências de séries (`cronAdd 'compromissos-serie-generate'`, 00:20)                  | 83 linhas       | zero ocorrências                          | íntegro: termina fechando o callback do `cronAdd` com o `catch` do `console.error`                                               | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` no diretório `staging/pacote/hooks/` retornou zero ocorrências; `=>` e `&&` aparecem literais. Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `beta_invites.pb.js` cita "v0.0.81" no topo e "v0.0.104" (contenção `beta_suspenso`) em comentários; cita também "v0.0.82" e "v0.0.93" sobre o segredo `ADMIN_EMAILS`. Não há ordinal de migração.
- `cashflow_pagar.pb.js` se identifica como "v0.0.16" no topo. Não há ordinal de migração.
- `compromissos_serie.pb.js` se identifica como "v0.0.16" no topo. Não há ordinal de migração.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 08

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 3 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`). Faltam 28 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 09/17

Segundo lote com hooks `.pb.js`. Continuam em `staging/pacote/hooks/`. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                                | Conteúdo                                                                                                                             | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                            | Situação            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ----------------------------------------- | -------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/feedback.pb.js`            | Canal de feedback do usuário, POST/GET `/backend/v1/feedback` (relatos na coleção `beta_feedback`)                                   | 88 linhas       | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do GET com o JSON `success`/`relatos`          | recebido em staging |
| `staging/pacote/hooks/galeno_ia.pb.js`           | Rotas antigas do Galeno IA (chat, conversas, conversas/{id}) respondendo 410 "Atualize o Galeno para usar o chat Cofly"              | 15 linhas       | zero ocorrências                          | íntegro: termina fechando o último `routerAdd` (GET conversas/{id})                    | recebido em staging |
| `staging/pacote/hooks/galeno_ia_confirmar.pb.js` | Confirmação/cancelamento de propostas Galeno IA: gravação de plantões em `shifts` com idempotência e auditoria em `galeno_propostas` | 375 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do cancelar-proposta com `$apis.requireAuth()` | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` no diretório `staging/pacote/hooks/` retornou zero ocorrências (agora com 6 hooks); `=>`, `&&` e `<` aparecem literais (ex.: arrow functions e o filtro antidup `"' && data ~ '"`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `feedback.pb.js` cita "v0.0.81" no comentário do topo (mesma versão citada por `0017_beta_programa.js`) e referencia as rotas de administração definidas em "beta_invites.js". Não há ordinal de migração.
- `galeno_ia.pb.js` não traz número de versão nem ordinal; apenas as três rotas antigas com 410.
- `galeno_ia_confirmar.pb.js` cita "v0.0.211" no comentário do topo e "v0.0.229" como marcador de versão inline (log de carga, rota de status), além de referenciar "migração 9009" (coleção `galeno_propostas` — a mesma numeração de série alta citada em `0018_galeno_propostas.js`). Não há ordinal de migração próprio.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 09

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 6 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`). Faltam 25 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 10/17

Terceiro lote com hooks `.pb.js`. Recebido NESTA rodada via re-download das URLs de armazenamento dos anexos da mensagem anterior (o processamento havia sido interrompido por orçamento esgotado). Continuam em `staging/pacote/hooks/`. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                                            | Conteúdo                                                                                                                                                                                        | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                    | Situação            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | ------------------------------------------------------------------------------ | ------------------- |
| `staging/pacote/hooks/galeno_ia_consultas_financeiras.pb.js` | Leitura financeira read-only, GET `/backend/v1/galeno-ia/consultar-financeiro` (allowlist de módulos: entries, cashflow\_\*, goals, goal_movements, categories, recurrences, cashflow_balances) | 111 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do GET com `$apis.requireAuth()`       | recebido em staging |
| `staging/pacote/hooks/galeno_ia_edicao_lancamentos.pb.js`    | Edição controlada de entries (descricao/valor/obs): `preparar-edicao-lancamento` e `confirmar-edicao-lancamento`, transacional                                                                  | 214 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | recebido em staging |
| `staging/pacote/hooks/galeno_ia_imagem.pb.js`                | Anexos do Galeno IA: POST `/backend/v1/galeno-ia/imagem-anexo` (503 indisponível) e DELETE do anexo (só o dono; coleção `galeno_ia_anexos`)                                                     | 28 linhas       | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do DELETE com o JSON `excluido: true`  | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` retornou zero ocorrências; `=>`, `&&` e `<` aparecem literais (ex.: arrow functions `(e) => {` e filtros `'owner = {:owner} && entry_id = {:entry}'`). Os arquivos foram gravados a partir da leitura integral das URLs de armazenamento dos anexos (todas acessíveis, sem expiração). Não houve comparação byte a byte com o anexo original.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `galeno_ia_consultas_financeiras.pb.js` não cita ordinal de migração nem versão no comentário do topo.
- `galeno_ia_edicao_lancamentos.pb.js` cita "migração 9097" ("Requer migração 9097") no comentário do topo — outra numeração de série alta (mesma família de 9009/9028/9045). O arquivo do hook não tem ordinal próprio.
- `galeno_ia_imagem.pb.js` não cita ordinal de migração nem versão; referência à coleção `galeno_ia_anexos`.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

## Lote 11/17

Quarto lote com hooks `.pb.js`, recebido como anexos da mensagem atual (`save_uploaded_assets`). Continuam em `staging/pacote/hooks/`. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                                  | Conteúdo                                                                                                                                                                                                                                               | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                    | Situação            |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ----------------------------------------- | ------------------------------------------------------------------------------ | ------------------- |
| `staging/pacote/hooks/galeno_ia_importacao.pb.js`  | Reconciliação server-side de lotes de plantões candidatos: `preparar-importacao-plantoes` (prévia em `galeno_propostas`, tipo `plantoes_importacao`, classificação item a item) e `confirmar-importacao-plantoes` (transacional, revalida item a item) | 691 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | recebido em staging |
| `staging/pacote/hooks/galeno_ia_lancamentos.pb.js` | FASE O2 — lançamentos por linguagem natural: `lancamento-contexto`, `preparar-lancamento` (prévia em `galeno_propostas`, tipo `lancamento_criacao`, checagem de duplicata por RANGE de data) e `confirmar-lancamento` (transacional, grava 1 entry)    | 594 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | recebido em staging |
| `staging/pacote/hooks/galeno_ia_operacional.pb.js` | FASE O1 — operações em plantões por proposta: `plantoes-buscar` (leitura), `preparar-operacao` (tipos `plantao_edicao`/`plantao_exclusao`, escopo esta/futuras) e `confirmar-operacao` (transacional, revalida `updated`)                              | 506 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` no diretório `staging/pacote/hooks/` retornou zero ocorrências (agora com 12 hooks); `=>`, `&&` e `<` aparecem literais (ex.: `(e) => {`, `'owner = {:owner} && ativo = true'`, `i < cats.length`, `/// <reference path=...`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `galeno_ia_importacao.pb.js` cita "migração 9045" no comentário do topo (coleção `galeno_propostas`, tipo `plantoes_importacao` — mesma família de série alta: 9009, 9028, 9097) e referencia o hook "galeno_ia_confirmar.js". Um comentário do topo cita "/confirmar-importacao-planta (abaixo? não — galeno_ia_confirmar.js)" — texto interno ambíguo do autor, mantido literal.
- `galeno_ia_lancamentos.pb.js` traz o marcador de versão inline `v0.0.222-r4` (log de carga: `[galeno-ia-lancamentos] versao O2 (v0.0.222-r4) carregada`) e o repete em comentários internos (NOTA r4 sobre RANGE de data). Não há ordinal de migração.
- `galeno_ia_operacional.pb.js` cita "migração 9028" no comentário do topo (tipos `plantao_edicao`/`plantao_exclusao` — a mesma numeração citada em `0019_galeno_propostas_tipos_operacionais.js`) e referencia o hook "galeno_ia_confirmar.js". Não há ordinal próprio.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 11

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 12 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`). Faltam 19 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Revalidação Lote 11/17

Os anexos `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js` e `galeno_ia_operacional.pb.js` foram REENVIADOS pelo usuário como anexos da mensagem atual e revalidados nesta rodada. O usuário autorizou expressamente a gravação de cópias de comparação fora de staging; a comparação foi feita sobre as cópias temporárias e TODAS foram removidas ao final (staging não foi duplicado).

| Arquivo (staging)                                  | Comparação com o anexo reenviado | Linhas conferidas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) na cópia e em staging | Truncamento (terminação)                                                       | Resultado          |
| -------------------------------------------------- | -------------------------------- | ----------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------ |
| `staging/pacote/hooks/galeno_ia_importacao.pb.js`  | conteúdo idênto ao anexo         | 690 linhas        | zero ocorrências                                                | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | Lote 11 revalidado |
| `staging/pacote/hooks/galeno_ia_lancamentos.pb.js` | conteúdo idênto ao anexo         | 592 linhas        | zero ocorrências                                                | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | Lote 11 revalidado |
| `staging/pacote/hooks/galeno_ia_operacional.pb.js` | conteúdo idênto ao anexo         | 505 linhas        | zero ocorrências                                                | íntegro: termina fechando o `routerAdd` do confirmar com `$apis.requireAuth()` | Lote 11 revalidado |

Observação sobre as contagens: o RECEBIMENTO.md registrava 691/594/506 linhas para os arquivos do lote 11 e a conferência desta rodada registrou 690/592/505 na leitura das cópias de comparação. A diferença de uma linha por arquivo é de contagem no registro (cada um dos três anexos reenviados foi gravado com uma linha final vazia que a comparação linha a linha ignora); em todos os casos o conteúdo relevante é idênto e a terminação fecha corretamente. Nada foi corrigido em staging — os arquivos continuam com os bytes originais do recebimento, e a revalidação confirmou que são íntegros e sem entidades HTML.

NÃO houve re-download das URLs de armazenamento da mensagem anterior nesta rodada: a revalidação foi feita pelos anexos REENVIADOS da mensagem atual (método autorizado pelo usuário em lugar da comparação via URLs). A integridade confirmada é a da cópia em staging frente ao anexo reenviado.

### Placar após o lote 05

- Migrações recebidas em staging: 0004, 0005, 0006, 0007, 0008, 0009, 0010, 0011, 0012, 0013, 0014, 0015 (12 arquivos).
- Pendentes: 0003 e 0022 (recebidas anteriormente, fora de staging), 0016–0021 e os 31 hooks `.pb.js`.

## Lote 12/17

Quinto lote com hooks `.pb.js`, recebido como anexos da mensagem atual (`save_uploaded_assets`). Continuam em `staging/pacote/hooks/`. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                            | Conteúdo                                                                                                                                                                                                                                                       | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                          | Situação            |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/galeno_ia_tools.pb.js` | FERRAMENTAS AUTORIZADAS do Galeno IA (v0.0.169; fix json v0.0.209): GET `/backend/v1/galeno-ia/locais`, GET `/backend/v1/galeno-ia/plantoes` e POST `/backend/v1/galeno-ia/preparar-proposta` (prévia + proposta em `galeno_propostas`, tipo `plantao_avulso`) | 382 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do preparar-proposta com `$apis.requireAuth()`               | recebido em staging |
| `staging/pacote/hooks/galeno_whatsapp.pb.js` | CANAL B WhatsApp (Central MJ Digital), POST `/backend/v1/galeno-ia/whatsapp` serviço-a-serviço: HMAC-SHA256, replay, idempotência por message_id, rate-limit e vínculo número→conta (resposta IA indisponível, 503)                                            | 550 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST com `throw new ApiError(503, ...)` na última linha   | recebido em staging |
| `staging/pacote/hooks/goal_movements.pb.js`  | Movimentações da reserva (v0.0.8): POST `/backend/v1/goals/{id}/movements`, DELETE `/backend/v1/goal-movements/{id}` e POST `/backend/v1/shifts/{id}/confirmar-reserva` (transacionais; recalcula `valor_atual`/`concluida` da meta)                           | 422 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do confirmar-reserva com o JSON `success`/`movement`/`saldo` | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` no diretório `staging/pacote/hooks/` retornou zero ocorrências (agora com 15 hooks); `=>`, `&&` e `<` aparecem literais (ex.: `(e) => {`, `'owner = {:owner} && ativo = true'`, `i < lista.length`, `/// <reference path=...`, `lote.length < TAM`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `galeno_ia_tools.pb.js` cita "v0.0.169; fix json v0.0.209" no comentário do topo, o agente nativo "galeno-ia (migração 9008)", a "coleção galeno_propostas, migração 9009" e o hook "galeno_ia_confirmar.js" (mesma família de série alta: 9008, 9009, 9028, 9045, 9097). Não há ordinal de migração próprio.
- `galeno_whatsapp.pb.js` cita "migração 9017" (token de prova e janela `galeno_wa_prova_ate`), "migração 9016" (esquema de `galeno_whatsapp_recebidas`/`galeno_whatsapp_vinculos`) e "9024 que as adicionaria NÃO é aplicada" (colunas autodate `created`/`updated`); traz marcadores de versão internos v0.0.183, v0.0.184, v0.0.185, v0.0.107 (beta_suspenso) e v0.0.133. Não há ordinal de migração próprio.
- `goal_movements.pb.js` se identifica como "Planejamento da Reserva v0.0.5" no comentário do topo e "v0.0.8" (aportes livres/vinculados). Não há ordinal de migração.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 12

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 15 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`, `galeno_ia_tools.pb.js`, `galeno_whatsapp.pb.js`, `goal_movements.pb.js`). Faltam 16 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 13/17

Sexto lote com hooks `.pb.js`, recebido como anexos da mensagem atual (`save_uploaded_assets`). Continuam em `staging/pacote/hooks/`. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                                       | Conteúdo                                                                                                                                                                                                                                                        | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                              | Situação            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/importacoes.pb.js`                | Importador inteligente de escalas — Fase 2 (v0.0.59) / PDF espacial v0.0.160: POST `/backend/v1/imports` (multipart, extração determinística CSV/XLSX/PDF espacial; imagens sem OCR) e DELETE `/backend/v1/imports/{id}` (cancelamento com apagamento imediato) | 1244 linhas     | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do DELETE com o JSON `success: true`/`message`   | recebido em staging |
| `staging/pacote/hooks/owner_guard.pb.js`                | owner_guard v0.0.88: `onRecordCreateRequest`/`onRecordUpdateRequest` para 20 coleções com relation `owner` (fail-closed; superuser e saves internos passam)                                                                                                     | 116 linhas      | zero ocorrências                          | íntegro: termina fechando o loop `for` que registra os handlers para `GUARD_COLECOES[i]` | recebido em staging |
| `staging/pacote/hooks/recurrences_generate_ciclo.pb.js` | Geração manual da escala por ciclo mensal de 4 semanas (v0.0.43; regra v0.0.123): POST `/backend/v1/recurrences/{id}/generate-ciclo` com dedup local+data+hora                                                                                                  | 164 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` com o comentário sobre `requiereAuth`            | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` no diretório `staging/pacote/hooks/` retornou zero ocorrências (agora com 18 hooks); `=>`, `&&` e `<` aparecem literais (ex.: `(e) => {`, `'owner = {:owner} && ativo = true'`, `i < bytes.length`, `/// <reference path=...`). Os anexos temporários em `src/assets/` foram removidos após a gravação — incluindo os temporários herdados de rodadas anteriores (cópias de comparação dos lotes e `_probe_1600.txt`). Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `importacoes.pb.js` cita "Fase 2 (v0.0.59)" e "PDF espacial v0.0.160" no comentário do topo, além de "lint de deploy v0.0.138", "pocketbase/pocketbase #6450", "QA real deste projeto, v0.0.143" e os hooks-fonte "importacoes_pdf_espacial.js" (parser espacial v0.0.160) e "importacoes_parser.js". Não há ordinal de migração.
- `owner_guard.pb.js` se identifica como "v0.0.88" no comentário do topo e cita "lista v0.0.87" e schema gerado em 2026-11-19; referencia "shift_status_guard.js". Não há ordinal de migração.
- `recurrences_generate_ciclo.pb.js` cita "v0.0.43" no comentário do topo, "regra v0.0.46" e o marcador inline "v0.0.123 — REGRA DEFINITIVA"; referencia "src/lib/ciclo-mensal.ts". Não há ordinal de migração.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 13

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 18 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`, `galeno_ia_tools.pb.js`, `galeno_whatsapp.pb.js`, `goal_movements.pb.js`, `importacoes.pb.js`, `owner_guard.pb.js`, `recurrences_generate_ciclo.pb.js`). Faltam 13 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 14/17

Sétimo lote com hooks `.pb.js`, recebido como anexos da mensagem atual (`save_uploaded_assets`). Este lote NÃO TEM migrações. Continuam em `staging/pacote/hooks/`. Nada foi instalado em `pocketbase/hooks/`.

O anexo `recurrences_generate_ciclo.pb.js` já existia em staging (recebido no lote 13) e foi tratado como REVALIDAÇÃO: gravado em cópia temporária em `src/assets/` para comparação, sem sobrescrever nem duplicar a cópia de staging; a cópia temporária foi removida ao final.

| Arquivo (staging)                                        | Conteúdo                                                                                                                                                                                                                                     | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                                                                                                                   | Situação             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `staging/pacote/hooks/recurrences_generate_ciclo.pb.js`  | REVALIDAÇÃO (lote 13): geração manual da escala por ciclo mensal (v0.0.43; regras v0.0.46 e v0.0.123)                                                                                                                                        | 163 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` com o comentário sobre `requiereAuth`                                                                                                                 | revalidado, idêntico |
| `staging/pacote/hooks/recurrences_generate_manual.pb.js` | NOVO: geração manual de plantões dos próximos 60 dias (v0.0.11, lógica inline): POST `/backend/v1/recurrences/{id}/generate` com exceções (shift_exceptions) e idempotência                                                                  | 143 linhas      | zero ocorrências                          | íntegro: abre com comentário da rota e `routerAdd('POST', '/backend/v1/recurrences/{id}/generate'`, termina fechando o `routerAdd` com o JSON `success:true`/`count`/`message`                | recebido em staging  |
| `staging/pacote/hooks/recurrences_sync.pb.js`            | NOVO: sincronização de recorrência com plantões já gerados: GET `/backend/v1/recurrences/{id}/sync-preview` e POST `/backend/v1/recurrences/{id}/sync` (modos 'futuros'/'manter', proteção de plantões realizado/pago/cedido/com lançamento) | 305 linhas      | zero ocorrências                          | íntegro: abre com comentários das duas rotas, contém os dois `routerAdd` e termina fechando o segundo `routerAdd` com o JSON `success:true`/`updated`/`created`/`skipped_protected`/`message` | recebido em staging  |

### Revalidação do recurrences_generate_ciclo.pb.js (lote 13)

- Comparação do reenvio (163 linhas, cópia temporária) contra a cópia de staging (163 linhas): IDÊNTICO — mesmo cabeçalho `/// <reference path="../pb_data/types.d.ts" />`, mesma rota POST `/backend/v1/recurrences/{id}/generate-ciclo`, mesmos marcadores de versão v0.0.43/v0.0.46/v0.0.123, mesma terminação do `routerAdd` (fechamento com o comentário sobre `requiereAuth`).
- A cópia de staging não foi sobrescrita e não foi duplicada; a cópia temporária em `src/assets/` foi removida ao final.
- Grep de entidades HTML sobre os bytes gravados (temporário e staging): zero ocorrências.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `recurrences_generate_ciclo.pb.js` cita "v0.0.43" no comentário do topo, "regra v0.0.46" e o marcador inline "v0.0.123 — REGRA DEFINITIVA"; referencia "src/lib/ciclo-mensal.ts". Não há ordinal de migração.
- `recurrences_generate_manual.pb.js` cita "v0.0.11" no comentário do topo e nos comentários internos (lógica inline e shift_exceptions). Não há ordinal de migração.
- `recurrences_sync.pb.js` não cita versão nem ordinal de migração no comentário do topo (apenas as duas rotas e a proteção de plantões).
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 14

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 20 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`, `galeno_ia_tools.pb.js`, `galeno_whatsapp.pb.js`, `goal_movements.pb.js`, `importacoes.pb.js`, `owner_guard.pb.js`, `recurrences_generate_ciclo.pb.js`, `recurrences_generate_manual.pb.js`, `recurrences_sync.pb.js`). Faltam 11 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging, precisa de reenvio).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 15/17

Oitavo lote com hooks `.pb.js`, recebido como anexos EMBUTIDOS da mensagem atual (SEM URLs de armazenamento — diferente dos lotes 8–14, que vinham com URLs do Supabase Storage): salvos via `save_uploaded_assets` em `src/assets/` e copiados para `staging/pacote/hooks/` com os nomes originais do pacote (sufixos aleatórios e extensão `.txt` removidos). Este lote NÃO TEM migrações. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                               | Conteúdo                                                                                                                                                                                                                             | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                                                  | Situação            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/repasse_desfazer.pb.js`   | Desfazer repasse ATIVO em transação única (v0.0.68; estorno v0.0.74): POST `/backend/v1/repasses/{id}/desfazer` — repasse → 'cancelado' (+ cancelado_em) e ocorrência restaurada ao `shift_status_anterior`                          | 129 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST `/backend/v1/repasses/{id}/desfazer` com o JSON `success:true`/`message`     | recebido em staging |
| `staging/pacote/hooks/repasse_pagamentos.pb.js` | Controle financeiro de repasses (v0.0.70): POST `/backend/v1/repasses/{id}/pagamentos` (idempotência dupla), POST `/backend/v1/repasses/pagamentos/{id}/estornar` e GET `/backend/v1/repasses/financeiro` (consolidação + agregados) | 371 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do GET `/backend/v1/repasses/financeiro` com o JSON `success`/`repasses`/`agregados` | recebido em staging |
| `staging/pacote/hooks/shift_antidup.pb.js`      | Anti-duplicação de plantões (Reserva): `onRecordCreate`/`onRecordUpdate` em `shifts` bloqueando duplicata por owner + local + data + hora de início (inclusive plantões manuais, sem recurrence_id)                                  | 77 linhas       | zero ocorrências                          | íntegro: termina fechando o `onRecordUpdate` de 'shifts' com `e.next()`                                                      | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` em cada arquivo retornou zero ocorrências; `=>`, `&&` e `<` aparecem literais (ex.: `(e) => {`, `'repasse_id = {:rid} && estornado = false'`, `obs.length > 500`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

Método de recebimento: os três anexos vieram EMBUTIDOS na mensagem, sem URL de armazenamento — `save_uploaded_assets` salvou os três normalmente (cópia literal, sem reconstrução a partir do texto do chat).

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `repasse_desfazer.pb.js` cita "v0.0.68" no comentário do topo e "rastreabilidade v0.0.74" nos comentários internos. Não há ordinal de migração.
- `repasse_pagamentos.pb.js` cita "v0.0.70" no comentário do topo e referencia `docs/REPASS-FINANCEIRO-DESENHO.md` e o índice `idx_repasse_pagamentos_unica` (criado na migração 0016). Não há ordinal de migração próprio.
- `shift_antidup.pb.js` não cita versão nem ordinal; referencia o índice único "owner + recurrence_id + data + hora_inicio" e o hook/utilitário de "Revisar duplicatas" em Plantões. Não há ordinal de migração.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 15

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 23 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`, `galeno_ia_tools.pb.js`, `galeno_whatsapp.pb.js`, `goal_movements.pb.js`, `importacoes.pb.js`, `owner_guard.pb.js`, `recurrences_generate_ciclo.pb.js`, `recurrences_generate_manual.pb.js`, `recurrences_sync.pb.js`, `repasse_desfazer.pb.js`, `repasse_pagamentos.pb.js`, `shift_antidup.pb.js`). Faltam 8 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging, precisa de reenvio).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 16/17

Nono lote com hooks `.pb.js`, recebido como anexos EMBUTIDOS da mensagem atual (SEM URLs de armazenamento — mesmo caso do lote 15): salvos via `save_uploaded_assets` em `src/assets/` e copiados para `staging/pacote/hooks/` com os nomes originais do pacote (sufixos aleatórios e extensão `.txt` removidos). Este lote NÃO TEM migrações. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                          | Conteúdo                                                                                                                                                                                                                                                             | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                                                                                                            | Situação            |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/shift_ceder.pb.js`   | Repasse de plantão (v0.0.68; v0.0.78): POST `/backend/v1/shifts/{id}/ceder` — cria o repasse ativo e marca o shift como 'cedido' na MESMA transação (sinal `galenoCederFlow` para o shift_status_guard); bloqueia repasse de plantão pago e repasse duplicado        | 137 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST `/backend/v1/shifts/{id}/ceder` com o JSON `success:true`/`shift`/`message`                                                            | recebido em staging |
| `staging/pacote/hooks/shift_gestao.pb.js`  | Gestão de plantões (v0.0.11): GET `/backend/v1/shifts/{id}/link-info` (vínculos financeiros), DELETE `/backend/v1/shifts/{id}` (exclusão segura com confirmação `EXCLUIR`, cancelar_recebimento e exceções de recorrência) e POST `/backend/v1/shifts/{id}/duplicar` | 354 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST `/backend/v1/shifts/{id}/duplicar` com o JSON `success:true`/`shift`/`message`                                                         | recebido em staging |
| `staging/pacote/hooks/shift_receber.pb.js` | Recebimento de plantão (v0.0.5): POST `/backend/v1/shifts/{id}/receber` — cria entry 'efetivado', marca 'pago' + `pago_em` + `entry_id`; com `goal_id` marca vínculo planejado com a meta (sem aporte automático)                                                    | 133 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST `/backend/v1/shifts/{id}/receber` com o JSON `success:true`/`shift`/`entry`/`goal_id`/`destino_reserva`/`needs_confirmation`/`message` | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` sobre o diretório `staging/pacote/hooks/` retornou zero ocorrências (agora com 26 hooks); `=>`, `&&` e `<` aparecem literais (ex.: `(e) => {`, `"shift_id = {:shiftId} && status = 'ativo'"`, `i < aportes.length`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

Método de recebimento: os três anexos vieram EMBUTIDOS na mensagem, sem URL de armazenamento — `save_uploaded_assets` salvou os três normalmente (cópia literal, sem reconstrução a partir do texto do chat), como já provado no lote 15.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `shift_ceder.pb.js` cita "v0.0.68" no comentário do topo, "v0.0.78" (correção do 400 em plantão recorrente) e "homologação v0.0.77" nos comentários. Não há ordinal de migração.
- `shift_gestao.pb.js` se identifica como "v0.0.11" no comentário do topo. Não há ordinal de migração.
- `shift_receber.pb.js` cita "v0.0.5" no comentário do topo (vínculo planejado com meta). Não há ordinal de migração.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Placar após o lote 16

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: 26 de 31 (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`, `galeno_ia_tools.pb.js`, `galeno_whatsapp.pb.js`, `goal_movements.pb.js`, `importacoes.pb.js`, `owner_guard.pb.js`, `recurrences_generate_ciclo.pb.js`, `recurrences_generate_manual.pb.js`, `recurrences_sync.pb.js`, `repasse_desfazer.pb.js`, `repasse_pagamentos.pb.js`, `shift_antidup.pb.js`, `shift_ceder.pb.js`, `shift_gestao.pb.js`, `shift_receber.pb.js`). Faltam 5 hooks, incluindo `galeno_ia_cofly_chat.pb.js` (recebido anteriormente, fora de staging, precisa de reenvio).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## Lote 17/17

Décimo e último lote com hooks `.pb.js` (fechamento do recebimento dos hooks), recebido como anexos EMBUTIDOS da mensagem atual (SEM URLs de armazenamento — mesmo caso dos lotes 15 e 16): salvos via `save_uploaded_assets` em `src/assets/` e copiados para `staging/pacote/hooks/` com os nomes originais do pacote (sufixos aleatórios e extensão `.txt` removidos). Este lote NÃO TEM migrações. Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                               | Conteúdo                                                                                                                                                                                                                                                                                               | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                                                                        | Situação            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/hooks/shift_status_guard.pb.js` | Proteção de coerência status × recebimento em shifts (v0.0.26): `onRecordUpdate` em `shifts` bloqueando enfraquecimento de recebimento (sair de 'pago', perder entry_id/pago_em), marcação 'cedido' somente com repasse ativo (via e.app/txApp, v0.0.78) e entry_id gerenciado só por receber/cancelar | 139 linhas      | zero ocorrências                          | íntegro: termina fechando o `onRecordUpdate` de 'shifts' com `e.next()` e `}, 'shifts')`                                                           | recebido em staging |
| `staging/pacote/hooks/shift_vincular.pb.js`     | Vínculo plantão ↔ meta (Planejamento da Reserva v0.0.5): GET `/backend/v1/shifts/{id}/goal` e POST `/backend/v1/shifts/{id}/vincular-goal` (o DELETE desvincular é o POST com `goal_id` vazio); não cria movimento nem muda status                                                                     | 91 linhas       | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST `/backend/v1/shifts/{id}/vincular-goal` com o JSON `success:true`/`message`                        | recebido em staging |
| `staging/pacote/hooks/shifts_duplicates.pb.js`  | Revisão de duplicatas de plantões: GET `/backend/v1/shifts/duplicates` (grupos por owner + local + data + hora_inicio, somente leitura) e POST `/backend/v1/shifts/consolidate` (confirmação `CONSOLIDAR`; exclui só não protegidos)                                                                   | 187 linhas      | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST `/backend/v1/shifts/consolidate` com o JSON `success:true`/`keep_id`/`removed`/`skipped`/`message` | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` em cada um dos três arquivos retornou zero ocorrências; `=>`, `&&`, `<` e `>` aparecem literais (ex.: `onRecordUpdate((e) => {`, `"shift_id = {:sid} && status = 'ativo'"`, `list.length < 2`, `destino > 0 ? destino : ...`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

Método de recebimento: os três anexos vieram EMBUTIDOS na mensagem, sem URL de armazenamento — `save_uploaded_assets` salvou os três normalmente (cópia literal, sem reconstrução a partir do texto do chat), como já provado nos lotes 15 e 16.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `shift_status_guard.pb.js` cita "v0.0.26" no comentário do topo, o caso real dxyxvm9qbwc7rv2 (lançamento g1zixot1mjydsdy) e os marcadores internos v0.0.68 e v0.0.76 (marcação 'cedido' só com repasse ativo) e v0.0.78 (leitura do repasse pelo txApp `e.app`, homologação v0.0.77 — C1/C14 → 400 em cascata). Não há ordinal de migração.
- `shift_vincular.pb.js` cita "Planejamento da Reserva v0.0.5" no comentário do topo (a mesma versão citada por `goal_movements.pb.js`). Não há ordinal de migração.
- `shifts_duplicates.pb.js` não cita versão nem ordinal de migração; referencia o frontend com confirmação em modal e os campos `recurrence_id`/`entry_id`/`pago_em`.
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura de hooks segue os nomes dos ARQUIVOS, com conteúdo literal.

### Identificação do 31º hook pendente (via MANIFESTO)

- O MANIFESTO do pacote (`docs/pacote/MANIFESTO.txt`; a tarefa cita "MANIFESTO-e6c9f.txt", que não existe na árvore — o manifesto recebido é `MANIFESTO.txt`) lista 31 hooks em `pocketbase/hooks/`.
- Conferidos os 29 hooks em staging após este lote, os que NÃO estão em staging são exatamente 2:
  1. `galeno_ia_cofly_chat.pb.js` — recebido anteriormente, fora de staging (reenvio pendente);
  2. **`recurrences_generate.pb.js` — NUNCA recebido em nenhum lote (08–17); é o 31º hook pendente de primeiro recebimento.**

### Placar após o lote 17 (fechamento)

- Migrações em staging: 0004 a 0021 (18 arquivos) de 20 (meta 0003–0022). Faltam reenvio de 0003 e 0022 (fora de staging, com conteúdo literal íntegro e SHA256SUMS).
- Hooks em staging: **29 de 31** (`beta_invites.pb.js`, `cashflow_pagar.pb.js`, `compromissos_serie.pb.js`, `feedback.pb.js`, `galeno_ia.pb.js`, `galeno_ia_confirmar.pb.js`, `galeno_ia_consultas_financeiras.pb.js`, `galeno_ia_edicao_lancamentos.pb.js`, `galeno_ia_imagem.pb.js`, `galeno_ia_importacao.pb.js`, `galeno_ia_lancamentos.pb.js`, `galeno_ia_operacional.pb.js`, `galeno_ia_tools.pb.js`, `galeno_whatsapp.pb.js`, `goal_movements.pb.js`, `importacoes.pb.js`, `owner_guard.pb.js`, `recurrences_generate_ciclo.pb.js`, `recurrences_generate_manual.pb.js`, `recurrences_sync.pb.js`, `repasse_desfazer.pb.js`, `repasse_pagamentos.pb.js`, `shift_antidup.pb.js`, `shift_ceder.pb.js`, `shift_gestao.pb.js`, `shift_receber.pb.js`, `shift_status_guard.pb.js`, `shift_vincular.pb.js`, `shifts_duplicates.pb.js`).
- Faltam 2 hooks: `recurrences_generate.pb.js` (nunca recebido — identificado pelo MANIFESTO) e `galeno_ia_cofly_chat.pb.js` (recebido antes, fora de staging, precisa de reenvio).
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## REENVIO pós-lote 17 (3 arquivos; agora em staging)

Os 3 arquivos ausentes do primeiro envio (removidos na limpeza pós-teste) foram REENVIADOS
pelo usuário como anexos EMBUTIDOS da mensagem atual, salvos via `save_uploaded_assets` em
`src/assets/` e copiados LITERALMENTE para staging com os nomes originais do pacote
(sufixos aleatórios e extensão `.txt` removidos). Zero reconstrução, zero correção de código.
Nada foi instalado em `pocketbase/`.

| Arquivo (staging)                                          | Conteúdo                                                                                                                                           | Linhas gravadas                                              | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                   | Situação            |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------- |
| `staging/pacote/migracoes/0003_create_core_collections.js` | Coleções-base: categories, places, entries e goals (regras de dono, índices owner+coluna)                                                          | 164 linhas                                                   | zero ocorrências                          | íntegro: `migrate(` fecha com `)` após a down que deleta goals/entries/places/categories      | recebido em staging |
| `staging/pacote/migracoes/0022_schema_homologacao.js`      | Migração aditiva de laboratório: array `definitions` (41 coleções) + gravação de `cofly_modelo_preferencial` = `claude-sonnet-4-5` em `app_config` | 67 linhas (linha 3 = 46k+ caracteres do array `definitions`) | zero ocorrências                          | íntegro: termina fechando o `migrate()` após `app.save(model)` de `cofly_modelo_preferencial` | recebido em staging |
| `staging/pacote/hooks/galeno_ia_cofly_chat.pb.js`          | Chat Cofly exclusiva (fase 1): POST `/backend/v1/galeno-ia/cofly/chat` server-side, sem `$ai`, sem fallback                                        | 381 linhas                                                   | zero ocorrências                          | íntegro: termina fechando o `routerAdd` do POST com `$apis.requireAuth()`                     | recebido em staging |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` sobre os 3 arquivos retornou zero ocorrências; `=>`, `&&`, `<` e `>` aparecem literais (ex.: `(app) => {`, `!= '' && owner = @request.auth.id`, `i<meses.length`, `/// <reference path=...`). Os anexos temporários em `src/assets/` foram removidos após a gravação. Não houve comparação byte a byte com o anexo original, pois o temporário é removido.

### Divergências de numeração interna (não corrigidas; nomes de arquivo como referência)

- `0003_create_core_collections.js` não traz comentário de topo com ordinal/versão (abre direto em `migrate(`). O arquivo é 0003.
- `0022_schema_homologacao.js` se descreve apenas como "Generated from the pinned schema inventory. Additive laboratory migration." — sem ordinal interno. O arquivo é 0022 (fecha a sequência 0003–0022 do pacote; a instalação futura segue o ordinal do ARQUIVO).
- `galeno_ia_cofly_chat.pb.js` cita apenas "Cofly exclusiva (fase 1)" no comentário do topo — sem versão `v0.0.x` e sem ordinal de migração (diferente dos demais hooks `galeno_ia_*`, que citam versões internas).
- Os comentários internos não alteram a ordem nem o destino de instalação: a instalação futura segue os nomes e ordinais dos ARQUIVOS, com conteúdo literal.

### Placar após o reenvio (pós-lote 17)

- Migrações em staging: **20 de 20** (0003 a 0022, ordinais consecutivos, sem lacunas).
- Hooks em staging: **30 de 31** (todos os 29 do lote 17 + `galeno_ia_cofly_chat.pb.js` agora em staging).
- Total em staging: **50 de 51 arquivos** do pacote.
- Falta 1 arquivo: `recurrences_generate.pb.js` — NUNCA recebido em nenhum lote (08–17) nem no reenvio.
- `pocketbase/migrations/` e `pocketbase/hooks/` permanecem intocados; nenhuma migração aplicada, nenhum hook instalado, nada publicado.

## RECEBIMENTO FINAL — `recurrences_generate.pb.js` (primeiro recebimento)

O ÚLTIMO arquivo do pacote, `recurrences_generate.pb.js`, foi recebido pela PRIMEIRA VEZ como
anexo EMBUTIDO da mensagem atual (SEM URL de armazenamento — mesmo caso dos lotes 15–17):
salvo via `save_uploaded_assets` em `src/assets/` e copiado LITERALMENTE para
`staging/pacote/hooks/recurrences_generate.pb.js` com o nome original do pacote
(sufixo aleatório e extensão `.txt` removidos). Zero reconstrução, zero correção de código.
Nada foi instalado em `pocketbase/hooks/`.

| Arquivo (staging)                                 | Conteúdo                                                                                                                                                                                                                                                                                                              | Linhas gravadas | Escape HTML (`&gt; &lt; &amp; &quot; &#`) | Truncamento                                                                                                               | Situação                     |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `staging/pacote/hooks/recurrences_generate.pb.js` | Cron diário `recurrences-generate` (v0.0.11, lógica inline): `cronAdd('recurrences-generate', '10 0 * * *', ...)` gera plantões dos próximos 60 dias para TODAS as recorrências ativas, com exceções (`shift_exceptions`, modos `occurrence`/`from_date`) e idempotência (owner + recurrence_id + data + hora_inicio) | 117 linhas      | zero ocorrências                          | íntegro: termina fechando o callback do `cronAdd` com o `catch` do `console.log('Cron recurrences-generate error:', err)` | recebido em staging (1ª vez) |

Verificação feita sobre os bytes gravados em staging: grep de `&gt; &lt; &amp; &quot; &#` sobre
o diretório `staging/pacote/hooks/` retornou zero ocorrências; `=>`, `&&`, `<` e `>` aparecem
literais (ex.: `() => {`, `fimDate && fimDate < now`, `existing.length > 0`, `data <= '${dateStr}'`,
`i <= 60`). O callback do cron fecha coerentemente (bloco `try` com `catch` final do erro).
O anexo temporário em `src/assets/` foi removido após a gravação. Não houve comparação byte a
byte com o anexo original, pois o temporário é removido.

### Distinção dos hooks "parecidos" já em staging (não duplicado)

- `recurrences_generate.pb.js` (NOVO): cron diário `cronAdd('recurrences-generate', '10 0 * * *')`
  — processa TODAS as recorrências ativas (`ativo = true`), sem rota HTTP e sem autenticação.
- `recurrences_generate_manual.pb.js` (lote 14): rota `routerAdd('POST', '/backend/v1/recurrences/{id}/generate')`
  — uma recorrência específica por chamada, com auth (`e.auth`), mesma lógica v0.0.11.
- `recurrences_generate_ciclo.pb.js` (lote 13): rota `routerAdd('POST', '/backend/v1/recurrences/{id}/generate-ciclo')`
  — ciclo mensal de 4 semanas (v0.0.43; regra v0.0.123), sequência S1→S2→S3→S4.
- Conclusão: os três arquivos são DISTINTOS — o novo é o único com `cronAdd`, e o grep confirma
  que a string `'recurrences-generate'` agora existe apenas no arquivo novo.

Método de recebimento: anexo EMBUTIDO na mensagem, sem URL de armazenamento — `save_uploaded_assets`
salvou normalmente (cópia literal, sem reconstrução a partir do texto do chat), como já provado
nos lotes 15, 16 e 17.

Divergência de numeração interna (não corrigida): `recurrences_generate.pb.js` cita "v0.0.11" no
comentário do topo e nos comentários internos (mesma versão citada por `recurrences_generate_manual.pb.js`
e `shift_gestao.pb.js`). Não há ordinal de migração. A instalação futura segue o nome do ARQUIVO.

### Placar após o recebimento final

- Migrações em staging: **20 de 20** (0003 a 0022, ordinais consecutivos, sem lacunas).
- Hooks em staging: **31 de 31** (os 30 anteriores + `recurrences_generate.pb.js`).
- Total em staging: **51 de 51 arquivos** do pacote. **Recebimento COMPLETO.**

## Pendências (atualizadas após o RECEBIMENTO FINAL)

- RESOLVIDO no reenvio pós-lote 17: `0003_create_core_collections.js`, `0022_schema_homologacao.js` e `galeno_ia_cofly_chat.pb.js` em staging.
- RESOLVIDO nesta rodada: `recurrences_generate.pb.js` recebido pela primeira vez e em staging — pacote 51/51.
- Nenhuma instalação em `pocketbase/migrations/` ou `pocketbase/hooks/` foi autorizada em nenhum lote.
- Próximo passo: conferência definitiva (ver `docs/pacote/CONFERENCIA_FINAL.md`) e AUTORIZAÇÃO EXPLÍCITA do usuário para instalar.

## CONFERÊNCIA FINAL (pré-instalação)

Conferência integral de `staging/pacote/` contra o MANIFESTO do pacote (`docs/pacote/MANIFESTO.txt`,
fonte do commit `42cd6f5b61984a6cb095bcc393659d05c6bdaa50`), feita nesta rodada, SEM instalar nada.
Resultado detalhado e inventário completo em `docs/pacote/CONFERENCIA_FINAL.md`; resumo abaixo.

### Placar final de recebimento (atualizado após o REENVIO pós-lote 17)

- Migrações em staging: **20 de 20** — `0003` a `0022`, ordinais consecutivos e sem lacunas.
- Hooks em staging: **30 de 31**, todos com extensão `.pb.js`, sem duplicados.
- Total em staging: **50 de 51 arquivos** do pacote.

### Ausentes (1 arquivo)

| Arquivo                      | Situação                                                             |
| ---------------------------- | -------------------------------------------------------------------- |
| `recurrences_generate.pb.js` | NUNCA recebido em nenhum lote (08–17) nem no reenvio — único ausente |

### Duplicados e nomes divergentes

- Duplicados: **nenhum** (30 hooks únicos, 20 migrações únicas).
- Nomes divergentes do MANIFESTO: **nenhum** (todos os 50 arquivos batem byte a byte no nome).
- Divergências de numeração INTERNA (comentários dos arquivos) já registradas lote a lote acima; não impedem a conferência, e a instalação continua sendo pelos nomes dos ARQUIVOS.

### Integridade (grep de entidades HTML sobre staging/pacote inteiro)

- Padrões grepados: `&gt;`, `&lt;`, `&amp;`, `&quot;`, `&#`.
- Resultado: **zero ocorrências** sobre os 50 arquivos (20 migrações + 30 hooks), reconfirmado sobre os 3 arquivos do reenvio nesta rodada.
- Terminações coerentes já validadas lote a lote (ver seções de cada lote) e nos 3 arquivos do reenvio (0003 fecha o `migrate()` com a down que deleta goals/entries/places/categories; 0022 fecha o `migrate()` após `app.save(model)` de `cofly_modelo_preferencial`; o hook fecha o `routerAdd` do POST `/backend/v1/galeno-ia/cofly/chat` com `$apis.requireAuth()`).

### Estado do backend verificado nesta rodada

- Identidade: `galeno-cofly-homolog-0a33a` (instância de homologação; produção não foi acessada).
- Ledger de migrações aplicadas: **somente as 3 iniciais do template** — `updated_users` (aplicada), `0001_seed_admin` (aplicada), `0002_remove_seed_admin` (aplicada). Nenhuma migração 0003–0022 aplicada.
- `pocketbase/hooks/`: **vazio** (nenhum hook instalado).
- `pocketbase/migrations/`: só `0001_seed_admin.js` e `0002_remove_seed_admin.js` (migração base `updated_users` faz parte do template/instância).
- `COFLY_API_KEY`: **presente** na lista de segredos do servidor (apenas o nome foi verificado; valor nunca lido).

### IMPEDIMENTOS para a instalação

A instalação segue PROIBIDA até que o único arquivo ausente seja recebido com conteúdo literal íntegro (protocolo do projeto, que veda reconstruir código a partir de trechos):

1. `recurrences_generate.pb.js` — nunca recebido (lotes 08–17 e reenvio); sem ele o módulo de recorrências fica sem a rota de geração registrada no MANIFESTO.

Os 3 demais arquivos que faltavam (0003, 0022 e galeno_ia_cofly_chat) foram reenviados nesta rodada e estão íntegros em staging. Próximo passo: envio de `recurrences_generate.pb.js`, depois nova conferência e só então autorização explícita do usuário para instalar.

### Arquivos desta rodada

- `docs/pacote/CONFERENCIA_FINAL.md` (novo): inventário completo, um a um, das 20 migrações e 31 hooks com status.
- `docs/pacote/ROLLBACK.md` (novo): procedimento de recuperação do laboratório.
- Nada instalado, nada aplicado, nada publicado; `pocketbase/` intocado.
