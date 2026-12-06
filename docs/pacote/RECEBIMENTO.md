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

## Arquivos de referência recebidos anteriormente (não estão em staging)

| Arquivo                           | Situação                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `0003_create_core_collections.js` | recebido anteriormente, verificado em run anterior; não está em staging      |
| `0022_schema_homologacao.js`      | recebido anteriormente, verificado em run anterior; não está em staging      |
| `galeno_ia_cofly_chat.pb.js`      | hook recebido anteriormente, verificado em run anterior; não está em staging |

## Pendências

- Lotes seguintes (migrações 0010–0022 e os 31 hooks `.pb.js`) ainda não recebidos.
- Nenhuma instalação em `pocketbase/migrations/` ou `pocketbase/hooks/` foi autorizada neste lote.
