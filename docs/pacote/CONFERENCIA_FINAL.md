# CONFERÊNCIA FINAL — pacote de implantação Galeno (pré-instalação)

Data da conferência: 2026-12-06 (reconferência DEFINITIVA após o recebimento final do último
arquivo). Backend: `galeno-cofly-homolog-0a33a`.
Referência: `docs/pacote/MANIFESTO.txt` (commit fonte `42cd6f5b61984a6cb095bcc393659d05c6bdaa50`).
Escopo: conferência de RECEBIMENTO apenas. **Nada foi instalado, aplicado ou publicado.**

## STATUS: PRONTO PARA INSTALAÇÃO — pendente de AUTORIZAÇÃO EXPLÍCITA do usuário

O pacote está COMPLETO em staging (51/51, zero duplicados, zero escape HTML, terminações
coerentes validadas arquivo a arquivo). NADA foi instalado: a instalação só acontece após
autorização explícita do usuário.

## Resumo (reconferência DEFINITIVA — 51/51)

| Grupo        | Manifesto | Em staging | Ausentes |
| ------------ | --------- | ---------- | -------- |
| Migrações    | 20        | 20         | 0        |
| Hooks .pb.js | 31        | 31         | 0        |
| **Total**    | **51**    | **51**     | **0**    |

- Ordem das migrações em staging: **consecutiva** (0003→0022, sem lacunas).
- Extensão dos hooks: todos os 31 em staging terminam em `.pb.js`.
- Duplicados: **nenhum**. Nomes divergentes do MANIFESTO: **nenhum**.
- Grep de entidades HTML (`&gt; &lt; &amp; &quot; &#`) sobre `staging/pacote/` inteiro (51 arquivos): **zero ocorrências**.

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

| #   | Arquivo (MANIFESTO)                     | Em staging (`staging/pacote/hooks/`)? | Status                                                                             |
| --- | --------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | `beta_invites.pb.js`                    | SIM                                   | recebido (lote 08)                                                                 |
| 2   | `cashflow_pagar.pb.js`                  | SIM                                   | recebido (lote 08)                                                                 |
| 3   | `compromissos_serie.pb.js`              | SIM                                   | recebido (lote 08)                                                                 |
| 4   | `feedback.pb.js`                        | SIM                                   | recebido (lote 09)                                                                 |
| 5   | `galeno_ia.pb.js`                       | SIM                                   | recebido (lote 09)                                                                 |
| 6   | `galeno_ia_cofly_chat.pb.js`            | SIM                                   | recebido no 1º envio; REENVIADO e em staging (reenvio pós-lote 17)                 |
| 7   | `galeno_ia_confirmar.pb.js`             | SIM                                   | recebido (lote 09)                                                                 |
| 8   | `galeno_ia_consultas_financeiras.pb.js` | SIM                                   | recebido (lote 10)                                                                 |
| 9   | `galeno_ia_edicao_lancamentos.pb.js`    | SIM                                   | recebido (lote 10)                                                                 |
| 10  | `galeno_ia_imagem.pb.js`                | SIM                                   | recebido (lote 10)                                                                 |
| 11  | `galeno_ia_importacao.pb.js`            | SIM                                   | recebido (lote 11, revalidado no 11-revalidação)                                   |
| 12  | `galeno_ia_lancamentos.pb.js`           | SIM                                   | recebido (lote 11, revalidado no 11-revalidação)                                   |
| 13  | `galeno_ia_operacional.pb.js`           | SIM                                   | recebido (lote 11, revalidado no 11-revalidação)                                   |
| 14  | `galeno_ia_tools.pb.js`                 | SIM                                   | recebido (lote 12)                                                                 |
| 15  | `galeno_whatsapp.pb.js`                 | SIM                                   | recebido (lote 12)                                                                 |
| 16  | `goal_movements.pb.js`                  | SIM                                   | recebido (lote 12)                                                                 |
| 17  | `importacoes.pb.js`                     | SIM                                   | recebido (lote 13)                                                                 |
| 18  | `owner_guard.pb.js`                     | SIM                                   | recebido (lote 13)                                                                 |
| 19  | `recurrences_generate.pb.js`            | SIM                                   | recebido (RECEBIMENTO FINAL — 1º recebimento; cron `recurrences-generate` v0.0.11) |
| 20  | `recurrences_generate_ciclo.pb.js`      | SIM                                   | recebido (lote 13, revalidado no 14)                                               |
| 21  | `recurrences_generate_manual.pb.js`     | SIM                                   | recebido (lote 14)                                                                 |
| 22  | `recurrences_sync.pb.js`                | SIM                                   | recebido (lote 14)                                                                 |
| 23  | `repasse_desfazer.pb.js`                | SIM                                   | recebido (lote 15)                                                                 |
| 24  | `repasse_pagamentos.pb.js`              | SIM                                   | recebido (lote 15)                                                                 |
| 25  | `shift_antidup.pb.js`                   | SIM                                   | recebido (lote 15)                                                                 |
| 26  | `shift_ceder.pb.js`                     | SIM                                   | recebido (lote 16)                                                                 |
| 27  | `shift_gestao.pb.js`                    | SIM                                   | recebido (lote 16)                                                                 |
| 28  | `shift_receber.pb.js`                   | SIM                                   | recebido (lote 16)                                                                 |
| 29  | `shift_status_guard.pb.js`              | SIM                                   | recebido (lote 17)                                                                 |
| 30  | `shift_vincular.pb.js`                  | SIM                                   | recebido (lote 17)                                                                 |
| 31  | `shifts_duplicates.pb.js`               | SIM                                   | recebido (lote 17)                                                                 |

## Recebimento final — `recurrences_generate.pb.js` (neste rodada)

Recebido pela PRIMEIRA VEZ como anexo embutido da mensagem (sem URL de armazenamento), salvo via
`save_uploaded_assets` e copiado LITERALMENTE para `staging/pacote/hooks/recurrences_generate.pb.js`.

- Conteúdo: cron diário `cronAdd('recurrences-generate', '10 0 * * *', ...)` (v0.0.11, lógica
  inline) que gera plantões dos próximos 60 dias para todas as recorrências ativas, com exceções
  (`shift_exceptions`, modos `occurrence`/`from_date`) e idempotência (owner + recurrence_id +
  data + hora_inicio). 117 linhas; callback do cron fecha coerentemente (try/catch final).
- Escape HTML: zero ocorrências; `=>`, `&&`, `<`, `>` literais.
- Distinto dos hooks similares: `recurrences_generate_manual.pb.js` é a rota POST
  `/backend/v1/recurrences/{id}/generate` (um id por chamada, com auth) e
  `recurrences_generate_ciclo.pb.js` é a rota `generate-ciclo` (ciclo mensal v0.0.43/v0.0.123).
  O novo é o único com `cronAdd`; nenhum duplicado.

## Estado do backend na reconferência definitiva (verificação SOMENTE LEITURA)

Verificado nesta rodada por leitura direta do backend de homologação — nada foi alterado,
aplicado ou deployado:

- Identidade confirmada: `galeno-cofly-homolog-0a33a` (homologação; produção não acessada; nenhum conector externo usado).
- Ledger de migrações aplicadas no backend: **somente as 3 iniciais do template** — `updated_users`, `0001_seed_admin`, `0002_remove_seed_admin` (todas "applied"). Nenhuma migração do pacote (0003–0022) aplicada.
- `pocketbase/hooks/`: **vazio** (nenhum hook instalado). `pocketbase/migrations/`: apenas `0001_seed_admin.js` e `0002_remove_seed_admin.js` (a base `updated_users` faz parte do template/instância).
- Funções de backend deployadas: **nenhuma** (`list_backend_functions` vazio — nada publicado).
- `COFLY_API_KEY`: **presente** nos segredos do servidor (apenas o NOME verificado via listagem; valor nunca lido).

## RESULTADO: PRONTO PARA INSTALAÇÃO — pendente de AUTORIZAÇÃO FINAL do usuário

- Pacote 51/51 em staging: 20 migrações (0003–0022 consecutivas) + 31 hooks `.pb.js`.
- Zero duplicados, zero nomes divergentes do MANIFESTO, zero entidades HTML, terminações coerentes.
- Backend de homologação limpo: apenas o template (ledger com 3 migrações aplicadas, hooks vazio, nenhum deploy).
- **Nada instalado, nada aplicado, nada publicado nesta rodada.** A instalação do pacote só
  acontece mediante AUTORIZAÇÃO EXPLÍCITA do usuário.
