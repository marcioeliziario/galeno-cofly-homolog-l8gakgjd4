# CONFERÊNCIA FINAL — pacote de implantação Galeno (pré-instalação)

Data da conferência: 2026-12-06. Backend: `galeno-cofly-homolog-0a33a`.
Referência: `docs/pacote/MANIFESTO.txt` (commit fonte `42cd6f5b61984a6cb095bcc393659d05c6bdaa50`).
Escopo: conferência de RECEBIMENTO apenas. **Nada foi instalado, aplicado ou publicado.**

## Resumo

| Grupo        | Manifesto | Em staging | Ausentes |
| ------------ | --------- | ---------- | -------- |
| Migrações    | 20        | 20         | 0        |
| Hooks .pb.js | 31        | 30         | 1        |
| **Total**    | **51**    | **50**     | **1**    |

- Ordem das migrações em staging: **consecutiva** (0003→0022, sem lacunas).
- Extensão dos hooks: todos os 30 em staging terminam em `.pb.js`.
- Duplicados: **nenhum**. Nomes divergentes do MANIFESTO: **nenhum**.
- Grep de entidades HTML (`&gt; &lt; &amp; &quot; &#`) sobre `staging/pacote/` inteiro: **zero ocorrências** (reconfirmado sobre os 3 arquivos do reenvio).

## Atualização pós-lote 17 — REENVIO dos 3 arquivos ausentes

Os 3 arquivos removidos na limpeza pós-teste do primeiro envio foram REENVIADOS pelo usuário
como anexos embutidos da mensagem atual, salvos via `save_uploaded_assets` e copiados
LITERALMENTE para staging. Zero reconstrução, zero correção de código; nada instalado.

| Arquivo (staging)                                          | Linhas gravadas | Escape HTML | Truncamento (terminação)                                                                                                                        |
| ---------------------------------------------------------- | --------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `staging/pacote/migracoes/0003_create_core_collections.js` | 164 linhas      | zero        | íntegro: `migrate(` fecha com `)` após a down que deleta goals/entries/places/categories                                                        |
| `staging/pacote/migracoes/0022_schema_homologacao.js`      | 67 linhas       | zero        | íntegro: array `definitions` (41 coleções, linha 3 de 46k+ caracteres) e `migrate(` fecha após `app.save(model)` de `cofly_modelo_preferencial` |
| `staging/pacote/hooks/galeno_ia_cofly_chat.pb.js`          | 381 linhas      | zero        | íntegro: fecha o `routerAdd` do POST `/backend/v1/galeno-ia/cofly/chat` com `$apis.requireAuth()`                                               |

Divergências de numeração interna registradas SEM correção: `0003` abre direto em `migrate(`, sem comentário de topo com ordinal; `0022` traz apenas "Generated from the pinned schema inventory. Additive laboratory migration." (sem ordinal); `galeno_ia_cofly_chat.pb.js` traz apenas "Cofly exclusiva (fase 1)", sem versão `v0.0.x` nem ordinal. A instalação futura continua pelos nomes dos ARQUIVOS.

## Migrações (manifesto pede 0003–0022, 20 arquivos)

| #   | Arquivo (MANIFESTO)                            | Em staging (`staging/pacote/migracoes/`)? | Status                                                             |
| --- | ---------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------ |
| 1   | `0003_create_core_collections.js`              | SIM                                       | recebido no 1º envio; REENVIADO e em staging (reenvio pós-lote 17) |
| 2   | `0004_create_schedule_collections.js`          | SIM                                       | recebido (lote 02)                                                 |
| 3   | `0005_reserva_planejamento.js`                 | SIM                                       | recebido (lote 02)                                                 |
| 4   | `0006_goal_movements_rules.js`                 | SIM                                       | recebido (lote 02)                                                 |
| 5   | `0007_goal_aporte_natureza.js`                 | SIM                                       | recebido (lote 03)                                                 |
| 6   | `0008_shift_exceptions.js`                     | SIM                                       | recebido (lote 03)                                                 |
| 7   | `0009_cashflow.js`                             | SIM                                       | recebido (lote 03)                                                 |
| 8   | `0010_compromissos.js`                         | SIM                                       | recebido (lote 04)                                                 |
| 9   | `0011_classificacao.js`                        | SIM                                       | recebido (lote 04)                                                 |
| 10  | `0012_places_cores.js`                         | SIM                                       | recebido (lote 04)                                                 |
| 11  | `0013_recurrences_ciclo_mensal.js`             | SIM                                       | recebido (lote 05)                                                 |
| 12  | `0014_importacoes.js`                          | SIM                                       | recebido (lote 05)                                                 |
| 13  | `0015_repasses.js`                             | SIM                                       | recebido (lote 05)                                                 |
| 14  | `0016_repasse_pagamentos.js`                   | SIM                                       | recebido (lote 06)                                                 |
| 15  | `0017_beta_programa.js`                        | SIM                                       | recebido (lote 06)                                                 |
| 16  | `0018_galeno_propostas.js`                     | SIM                                       | recebido (lote 06)                                                 |
| 17  | `0019_galeno_propostas_tipos_operacionais.js`  | SIM                                       | recebido (lote 07)                                                 |
| 18  | `0020_galeno_ia_edicao_lancamentos.js`         | SIM                                       | recebido (lote 07)                                                 |
| 19  | `0021_galeno_cofly_tipo_lancamento_criacao.js` | SIM                                       | recebido (lote 07)                                                 |
| 20  | `0022_schema_homologacao.js`                   | SIM                                       | recebido no 1º envio; REENVIADO e em staging (reenvio pós-lote 17) |

## Hooks (manifesto pede 31 arquivos `.pb.js`)

| #   | Arquivo (MANIFESTO)                     | Em staging (`staging/pacote/hooks/`)? | Status                                                                    |
| --- | --------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| 1   | `beta_invites.pb.js`                    | SIM                                   | recebido (lote 08)                                                        |
| 2   | `cashflow_pagar.pb.js`                  | SIM                                   | recebido (lote 08)                                                        |
| 3   | `compromissos_serie.pb.js`              | SIM                                   | recebido (lote 08)                                                        |
| 4   | `feedback.pb.js`                        | SIM                                   | recebido (lote 09)                                                        |
| 5   | `galeno_ia.pb.js`                       | SIM                                   | recebido (lote 09)                                                        |
| 6   | `galeno_ia_cofly_chat.pb.js`            | SIM                                   | recebido no 1º envio; REENVIADO e em staging (reenvio pós-lote 17)        |
| 7   | `galeno_ia_confirmar.pb.js`             | SIM                                   | recebido (lote 09)                                                        |
| 8   | `galeno_ia_consultas_financeiras.pb.js` | SIM                                   | recebido (lote 10)                                                        |
| 9   | `galeno_ia_edicao_lancamentos.pb.js`    | SIM                                   | recebido (lote 10)                                                        |
| 10  | `galeno_ia_imagem.pb.js`                | SIM                                   | recebido (lote 10)                                                        |
| 11  | `galeno_ia_importacao.pb.js`            | SIM                                   | recebido (lote 11, revalidado no 11-revalidação)                          |
| 12  | `galeno_ia_lancamentos.pb.js`           | SIM                                   | recebido (lote 11, revalidado no 11-revalidação)                          |
| 13  | `galeno_ia_operacional.pb.js`           | SIM                                   | recebido (lote 11, revalidado no 11-revalidação)                          |
| 14  | `galeno_ia_tools.pb.js`                 | SIM                                   | recebido (lote 12)                                                        |
| 15  | `galeno_whatsapp.pb.js`                 | SIM                                   | recebido (lote 12)                                                        |
| 16  | `goal_movements.pb.js`                  | SIM                                   | recebido (lote 12)                                                        |
| 17  | `importacoes.pb.js`                     | SIM                                   | recebido (lote 13)                                                        |
| 18  | `owner_guard.pb.js`                     | SIM                                   | recebido (lote 13)                                                        |
| 19  | `recurrences_generate.pb.js`            | NÃO                                   | **AUSENTE** — NUNCA recebido em nenhum lote nem no reenvio; único ausente |
| 20  | `recurrences_generate_ciclo.pb.js`      | SIM                                   | recebido (lote 13, revalidado no 14)                                      |
| 21  | `recurrences_generate_manual.pb.js`     | SIM                                   | recebido (lote 14)                                                        |
| 22  | `recurrences_sync.pb.js`                | SIM                                   | recebido (lote 14)                                                        |
| 23  | `repasse_desfazer.pb.js`                | SIM                                   | recebido (lote 15)                                                        |
| 24  | `repasse_pagamentos.pb.js`              | SIM                                   | recebido (lote 15)                                                        |
| 25  | `shift_antidup.pb.js`                   | SIM                                   | recebido (lote 15)                                                        |
| 26  | `shift_ceder.pb.js`                     | SIM                                   | recebido (lote 16)                                                        |
| 27  | `shift_gestao.pb.js`                    | SIM                                   | recebido (lote 16)                                                        |
| 28  | `shift_receber.pb.js`                   | SIM                                   | recebido (lote 16)                                                        |
| 29  | `shift_status_guard.pb.js`              | SIM                                   | recebido (lote 17)                                                        |
| 30  | `shift_vincular.pb.js`                  | SIM                                   | recebido (lote 17)                                                        |
| 31  | `shifts_duplicates.pb.js`               | SIM                                   | recebido (lote 17)                                                        |

## Estado do backend na conferência

- Identidade confirmada: `galeno-cofly-homolog-0a33a` (homologação; produção não acessada; nenhum conector externo usado).
- Migrações aplicadas no backend: apenas as 3 do template — `updated_users`, `0001_seed_admin`, `0002_remove_seed_admin` (todas "applied"). Nenhuma do pacote.
- `pocketbase/hooks/`: vazio. `pocketbase/migrations/`: apenas `0001_seed_admin.js` e `0002_remove_seed_admin.js`.
- `COFLY_API_KEY`: presente nos segredos do servidor (nome verificado; valor nunca lido).

## IMPEDIMENTOS para a instalação (1 arquivo ausente)

1. `recurrences_generate.pb.js` — ausente (NUNCA recebido em nenhum lote nem no reenvio); rota de geração de plantões do módulo de recorrências.

Os 3 demais arquivos que estavam ausentes (0003, 0022 e galeno_ia_cofly_chat) foram REENVIADOS
nesta rodada e estão íntegros em staging (ver seção de atualização acima).

Instalar com essa lista incompleta exigiria reconstruir código — proibido pelo protocolo.
Próximo passo: primeiro recebimento de `recurrences_generate.pb.js`, nova conferência e
autorização explícita do usuário para instalar.
