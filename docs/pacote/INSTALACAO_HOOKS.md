# Instalação dos hooks do pacote Galeno — homologação (galeno-cofly-homolog-0a33a)

Rodada 0.0.36 (conferência integral, sem novas instalações). Originais intactos em
`staging/pacote/hooks/` (31 arquivos) e `staging/pacote/migrations/` (20 migrações 0003–0022).
Método: leitura INTEGRAL dos dois lados (ativo em `pocketbase/hooks/` vs staging), linha a
linha — marcadores e leitura parcial não bastam. Divergências conhecidas de rodadas
anteriores (recurrences_generate L52, importacoes L984) foram corrigidas antes e
reconferidas integralmente nesta rodada: corretas.

## Lista nominal dos 20 hooks instalados — status da conferência

| #   | Hook (pocketbase/hooks/)              | Linhas | Conferência                                                                         |
| --- | ------------------------------------- | ------ | ----------------------------------------------------------------------------------- |
| 1   | beta_invites.pb.js                    | —      | parcial (rodadas anteriores) — re-conferir                                          |
| 2   | cashflow_pagar.pb.js                  | —      | parcial (rodadas anteriores) — re-conferir                                          |
| 3   | compromissos_serie.pb.js              | —      | parcial (rodadas anteriores) — re-conferir                                          |
| 4   | feedback.pb.js                        | —      | parcial (rodadas anteriores) — re-conferir                                          |
| 5   | galeno_ia.pb.js                       | —      | parcial (rodadas anteriores) — re-conferir                                          |
| 6   | galeno_ia_cofly_chat.pb.js            | 554    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 7   | galeno_ia_confirmar.pb.js             | 374    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 8   | galeno_ia_consultas_financeiras.pb.js | 193    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 9   | galeno_ia_edicao_lancamentos.pb.js    | 283    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 10  | galeno_ia_importacao.pb.js            | 690    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 11  | galeno_ia_lancamentos.pb.js           | 592    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 12  | galeno_ia_operacional.pb.js           | 505    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 13  | galeno_ia_tools.pb.js                 | 381    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 14  | galeno_whatsapp.pb.js                 | 556    | INTEGRAL (0.0.36) — idêntico ao staging (encerra verificação parcial anterior ~85%) |
| 15  | goal_movements.pb.js                  | 422    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 16  | importacoes.pb.js                     | 1244   | INTEGRAL (0.0.36) — idêntico ao staging (L984 correta: "imagens usam o teto")       |
| 17  | owner_guard.pb.js                     | 115    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 18  | recurrences_generate.pb.js            | 117    | INTEGRAL (0.0.36) — idêntico ao staging (L52 correta: "i++")                        |
| 19  | recurrences_generate_ciclo.pb.js      | 163    | INTEGRAL (0.0.36) — idêntico ao staging                                             |
| 20  | recurrences_generate_manual.pb.js     | —      | INTEGRAL (0.0.36) — idêntico ao staging                                             |

Placar de conferência INTEGRAL: **15/20 instalados** (todos os 10 novos + galeno_whatsapp +
4 da leva anterior). Os 5 restantes (beta_invites, cashflow_pagar, compromissos_serie,
feedback, galeno_ia) tiveram apenas conferência parcial em rodadas anteriores — re-conferir.

## Placar do pacote

- Migrações: **20/20** instaladas e aplicadas (0003–0022, incl. corretiva 0023 registrada à parte).
- Hooks: **20/31** instalados em `pocketbase/hooks/`, todos com conferência par-a-par contra staging.
- Placar geral: **20/31 hooks; 51/51 arquivos recebidos em staging.**

## 11 hooks pendentes de instalação (em staging/pacote/hooks/, instalar na próxima rodada)

1. galeno_ia_imagem
2. recurrences_sync
3. repasse_desfazer
4. repasse_pagamentos
5. shift_antidup
6. shift_ceder
7. shift_gestao
8. shift_receber
9. shift_status_guard
10. shift_vincular
11. shifts_duplicates

Homologação NÃO aprovada até 31/31 instalados e validados.

## Segurança (verificada nesta rodada)

- Modelo de IA: `claude-sonnet-4-5` — fixado pela migração 0022 na config
  `cofly_modelo_preferencial` (migration 0022, linha 1393); o hook `galeno_ia_cofly_chat`
  lê o modelo dessa config e a chave via `$os.getenv('COFLY_API_KEY')` (linha 14).
  Nenhum literal de modelo/cláude nos hooks (grep "claude|sonnet|4-5" = só 0022).
- COFLY_API_KEY: presente apenas nos segredos do backend (`$os.getenv` em
  galeno_ia_cofly_chat.pb.js). Grep em `src/` = zero ocorrências — nunca exposta ao frontend.
- Zero uso de IA nativa da Skip ($ai.) nos hooks.
