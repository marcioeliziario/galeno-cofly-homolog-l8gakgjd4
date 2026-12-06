# CONFERÊNCIA FINAL — pacote de implantação Galeno (pré-instalação)

Data da conferência: 2026-12-06. Backend: `galeno-cofly-homolog-0a33a`.
Referência: `docs/pacote/MANIFESTO.txt` (commit fonte `42cd6f5b61984a6cb095bcc393659d05c6bdaa50`).
Escopo: conferência de RECEBIMENTO apenas. **Nada foi instalado, aplicado ou publicado.**

## Resumo

| Grupo        | Manifesto | Em staging | Ausentes |
| ------------ | --------- | ---------- | -------- |
| Migrações    | 20        | 18         | 2        |
| Hooks .pb.js | 31        | 29         | 2        |
| **Total**    | **51**    | **47**     | **4**    |

- Ordem das migrações em staging: **consecutiva** (0004→0021, sem lacunas; 0003 e 0022 ausentes).
- Extensão dos hooks: todos os 29 em staging terminam em `.pb.js`.
- Duplicados: **nenhum**. Nomes divergentes do MANIFESTO: **nenhum**.
- Grep de entidades HTML (`&gt; &lt; &amp; &quot; &#`) sobre `staging/pacote/` inteiro: **zero ocorrências**.

## Migrações (manifesto pede 0003–0022, 20 arquivos)

| #   | Arquivo (MANIFESTO)                            | Em staging (`staging/pacote/migracoes/`)? | Status                                                                    |
| --- | ---------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------- |
| 1   | `0003_create_core_collections.js`              | NÃO                                       | **AUSENTE** — recebido no 1º envio, removido após teste; reenvio pendente |
| 2   | `0004_create_schedule_collections.js`          | SIM                                       | recebido (lote 02)                                                        |
| 3   | `0005_reserva_planejamento.js`                 | SIM                                       | recebido (lote 02)                                                        |
| 4   | `0006_goal_movements_rules.js`                 | SIM                                       | recebido (lote 02)                                                        |
| 5   | `0007_goal_aporte_natureza.js`                 | SIM                                       | recebido (lote 03)                                                        |
| 6   | `0008_shift_exceptions.js`                     | SIM                                       | recebido (lote 03)                                                        |
| 7   | `0009_cashflow.js`                             | SIM                                       | recebido (lote 03)                                                        |
| 8   | `0010_compromissos.js`                         | SIM                                       | recebido (lote 04)                                                        |
| 9   | `0011_classificacao.js`                        | SIM                                       | recebido (lote 04)                                                        |
| 10  | `0012_places_cores.js`                         | SIM                                       | recebido (lote 04)                                                        |
| 11  | `0013_recurrences_ciclo_mensal.js`             | SIM                                       | recebido (lote 05)                                                        |
| 12  | `0014_importacoes.js`                          | SIM                                       | recebido (lote 05)                                                        |
| 13  | `0015_repasses.js`                             | SIM                                       | recebido (lote 05)                                                        |
| 14  | `0016_repasse_pagamentos.js`                   | SIM                                       | recebido (lote 06)                                                        |
| 15  | `0017_beta_programa.js`                        | SIM                                       | recebido (lote 06)                                                        |
| 16  | `0018_galeno_propostas.js`                     | SIM                                       | recebido (lote 06)                                                        |
| 17  | `0019_galeno_propostas_tipos_operacionais.js`  | SIM                                       | recebido (lote 07)                                                        |
| 18  | `0020_galeno_ia_edicao_lancamentos.js`         | SIM                                       | recebido (lote 07)                                                        |
| 19  | `0021_galeno_cofly_tipo_lancamento_criacao.js` | SIM                                       | recebido (lote 07)                                                        |
| 20  | `0022_schema_homologacao.js`                   | NÃO                                       | **AUSENTE** — recebido no 1º envio, removido após teste; reenvio pendente |

## Hooks (manifesto pede 31 arquivos `.pb.js`)

| #   | Arquivo (MANIFESTO)                     | Em staging (`staging/pacote/hooks/`)? | Status                                                                    |
| --- | --------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| 1   | `beta_invites.pb.js`                    | SIM                                   | recebido (lote 08)                                                        |
| 2   | `cashflow_pagar.pb.js`                  | SIM                                   | recebido (lote 08)                                                        |
| 3   | `compromissos_serie.pb.js`              | SIM                                   | recebido (lote 08)                                                        |
| 4   | `feedback.pb.js`                        | SIM                                   | recebido (lote 09)                                                        |
| 5   | `galeno_ia.pb.js`                       | SIM                                   | recebido (lote 09)                                                        |
| 6   | `galeno_ia_cofly_chat.pb.js`            | NÃO                                   | **AUSENTE** — recebido no 1º envio, removido após teste; reenvio pendente |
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
| 19  | `recurrences_generate.pb.js`            | NÃO                                   | **AUSENTE** — NUNCA recebido em nenhum lote                               |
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

## IMPEDIMENTOS para a instalação (4 arquivos ausentes)

1. `0003_create_core_collections.js` — ausente; sem ela as coleções-base do pacote não existem e 0004–0021 não têm base para aplicar.
2. `0022_schema_homologacao.js` — ausente; fecha a sequência 0003–0022.
3. `galeno_ia_cofly_chat.pb.js` — ausente (recebido antes, fora de staging); hook central do chat Galeno IA.
4. `recurrences_generate.pb.js` — ausente (nunca recebido); rota de geração de plantões do módulo de recorrências.

Instalar com essa lista incompleta exigiria reconstruir código — proibido pelo protocolo.
Próximo passo: reenvio dos 4 arquivos com conteúdo literal íntegro (+ SHA256SUMS para 0003/0022
e galeno_ia_cofly_chat, como pedido nos lotes anteriores), nova conferência e autorização
explícita do usuário para instalar.
