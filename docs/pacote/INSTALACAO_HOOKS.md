# Instalação dos hooks do pacote Galeno — conferência de integridade

Backend: galeno-cofly-homolog-0a33a · Versão 0.0.37 (commit a03160f) · Data da conferência: 2026-12-06

## Escopo deste documento

Os 31 hooks do pacote Galeno estão fisicamente instalados em `pocketbase/hooks/` e carregados no backend. Este documento registra APENAS a conferência de integridade dos arquivos instalados: leitura integral (do início ao fim, sem grep/marcadores como prova) do arquivo ativo em `pocketbase/hooks/` e do original preservado em `staging/pacote/hooks/`, com comparação linha a linha dos dois lados. Nenhum hook precisou ser regravado nesta rodada — 15/15 idênticos.

**Não faz parte desta validação** (será registrado em rodada própria): itens de runtime — rotas carregadas, logs, crons, respostas 401.

## Placar final: 31/31 hooks com conferência integral OK

Conferência integral = leitura completa dos DOIS arquivos (ativo e staging), comparação linha a linha, sem truncamento, sem conteúdo trocado, sem escape HTML (&gt;/&amp;&amp;) e sem diferença de linha.

## Resultado individual (rodada de 2026-12-06 — 15 hooks restantes)

| #   | Hook (pocketbase/hooks/NOME.pb.js) | Linhas (ativo) | Linhas (staging) | Resultado               | Regravado? |
| --- | ---------------------------------- | -------------- | ---------------- | ----------------------- | ---------- |
| 1   | beta_invites                       | 863            | 863              | Idênticos linha a linha | Não        |
| 2   | cashflow_pagar                     | 142            | 142              | Idênticos linha a linha | Não        |
| 3   | feedback                           | 88             | 88               | Idênticos linha a linha | Não        |
| 4   | galeno_ia                          | 15             | 15               | Idênticos linha a linha | Não        |
| 5   | galeno_ia_imagem                   | 27             | 27               | Idênticos linha a linha | Não        |
| 6   | recurrences_sync                   | 304            | 304              | Idênticos linha a linha | Não        |
| 7   | repasse_desfazer                   | 129            | 129              | Idênticos linha a linha | Não        |
| 8   | repasse_pagamentos                 | 370            | 370              | Idênticos linha a linha | Não        |
| 9   | shift_antidup                      | 76             | 76               | Idênticos linha a linha | Não        |
| 10  | shift_ceder                        | 137            | 137              | Idênticos linha a linha | Não        |
| 11  | shift_gestao                       | 354            | 354              | Idênticos linha a linha | Não        |
| 12  | shift_receber                      | 133            | 133              | Idênticos linha a linha | Não        |
| 13  | shift_status_guard                 | 139            | 139              | Idênticos linha a linha | Não        |
| 14  | shift_vincular                     | 91             | 91               | Idênticos linha a linha | Não        |
| 15  | shifts_duplicates                  | 186            | 186              | Idênticos linha a linha | Não        |

## Resultado individual (rodadas anteriores — 16 hooks já certificados)

| #   | Hook                            | Linhas (ativo) | Linhas (staging) | Resultado                                                      | Rodada          |
| --- | ------------------------------- | -------------- | ---------------- | -------------------------------------------------------------- | --------------- |
| 16  | galeno_ia_cofly_chat            | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 17  | galeno_ia_confirmar             | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 18  | galeno_ia_consultas_financeiras | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 19  | galeno_ia_edicao_lancamentos    | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 20  | galeno_ia_importacao            | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 21  | galeno_ia_lancamentos           | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 22  | galeno_ia_operacional           | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 23  | galeno_ia_tools                 | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 24  | galeno_whatsapp                 | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 25  | goal_movements                  | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 26  | importacoes                     | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 27  | owner_guard                     | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 28  | recurrences_generate            | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 29  | recurrences_generate_ciclo      | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 30  | recurrences_generate_manual     | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |
| 31  | compromissos_serie              | —              | —                | Idênticos (conferência integral, linha a linha nos dois lados) | Rodada anterior |

## Integridade da origem

- `staging/pacote/` preservado intocado (51/51 arquivos: 20 migrações 0003–0022 + 31 hooks) — não modificado nesta rodada.
- Originais dos hooks: `staging/pacote/hooks/*.pb.js`, recebidos por cópia literal (lotes 09–17).
- `COFLY_API_KEY` exclusivamente no servidor (via `$os.getenv`); nenhum valor copiado para o repositório.
- Modelo de IA: `claude-sonnet-4-5` via config `cofly_modelo_preferencial` (migração 0022) — confirmado em rodada anterior, sem literal de modelo nos hooks.
- Nenhuma IA nativa da Skip (`$ai.`) nos hooks — verificação prévia, fora do escopo desta rodada.

## Pendente (outra rodada)

- Validação de runtime: `list_backend_functions` (rotas `/backend/v1/*`), `list_logs` (requests/hooks), rotas 401, crons (`list_scheduled_jobs`).
