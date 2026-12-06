# ROLLBACK — recuperação do laboratório Galeno Cofly Homolog

Procedimento de recuperação do backend `galeno-cofly-homolog-0a33a` caso a instalação
do pacete de implantação do Galeno falhe. Vale para instalação parcial ou completa das
migrações 0003–0022 e/ou dos hooks `.pb.js`.

## Antes de começar (pré-requisitos do rollback)

- NÃO tocar em `updated_users.js`, `0001_seed_admin.js` nem `0002_remove_seed_admin.js`
  (migrações originais do template, já aplicadas).
- NÃO remover nem alterar o segredo `COFLY_API_KEY` em nenhum cenário.
- Confirmar a identidade do backend antes de qualquer comando: `galeno-cofly-homolog-0a33a`.

## 1. Remover hooks copiados

Se a instalação de hooks foi iniciada (arquivos `.pb.js` copiados para `pocketbase/hooks/`):

1. Listar `pocketbase/hooks/` e identificar os hooks do pacote (todos os 31 nomes do
   MANIFESTO, exceto os que não chegaram — ver RECEBIMENTO.md, conferência final).
2. Remover EXCLUSIVAMENTE os arquivos do pacote copiados para lá (por NOME, conferindo
   com o MANIFESTO; nunca apagar por padrão/wildcard).
3. Se algum hook do pacote ficou carregado no processo, reiniciar o serviço do backend
   para que o carregamento caia e as rotas/hooks do pacote deixem de responder.
4. Validar: `pocketbase/hooks/` deve voltar ao estado anterior à instalação (vazio).

## 2. Reverter migrações 0003–0022 na ordem inversa

O pacote usa migrações JS PocketBase padrão (cada uma exporta `up`/`down` via `migrate(...)`),
então o rollback é a ordem inversa da instalação, chamando o `down` de cada uma:

1. Ordem de reversão (ordinais dos ARQUIVOS, do maior para o menor):
   `0022_schema_homologacao.js` → `0021_galeno_cofly_tipo_lancamento_criacao.js` →
   `0020_galeno_ia_edicao_lancamentos.js` → `0019_galeno_propostas_tipos_operacionais.js` →
   `0018_galeno_propostas.js` → `0017_beta_programa.js` → `0016_repasse_pagamentos.js` →
   `0015_repasses.js` → `0014_importacoes.js` → `0013_recurrences_ciclo_mensal.js` →
   `0012_places_cores.js` → `0011_classificacao.js` → `0010_compromissos.js` →
   `0009_cashflow.js` → `0008_shift_exceptions.js` → `0007_goal_aporte_natureza.js` →
   `0006_goal_movements_rules.js` → `0005_reserva_planejamento.js` →
   `0004_create_schedule_collections.js` → `0003_create_core_collections.js`.
2. Aplicar cada `down` UM POR VEZ, conferindo no ledger de migrações do backend que cada
   ordinal realmente saiu antes de seguir para o anterior (nunca pular etapas nem executar
   vários de uma vez).
3. Parar no primeiro erro: registrar ordinal, mensagem e estado do ledger; NÃO tentar
   "forçar" a reversão seguinte sobre um erro não resolvido.
4. IMPORTANTE: as migrações do pacote declaram `down` para desfazer o que o `up` criou
   (coleções, campos e opções exatamente como constam em cada arquivo). Se um `down`
   falhar por dados órfãos (registros criados depois da instalação), resolver o dado
   antes de repetir o `down` — nunca editar o arquivo da migração para "fazer passar".
5. NUNCA reverter `updated_users.js`, `0001_seed_admin.js` nem `0002_remove_seed_admin.js`.

## 3. Restaurar diretórios originais do template

Após remover hooks e reverter migrações:

1. `pocketbase/hooks/` deve ficar VAZIO (estado original do template).
2. `pocketbase/migrations/` deve conter SOMENTE `0001_seed_admin.js` e
   `0002_remove_seed_admin.js` (e `updated_users.js`, que é a migração base do template).
3. Nenhum arquivo de staging (`staging/pacote/`) entra nessa limpeza: staging é a área de
   recebimento e permanece intacta para auditoria/reenvio.

## 4. O que NUNCA fazer no rollback

- NUNCA tocar em `updated_users.js`, `0001_seed_admin.js` nem `0002_remove_seed_admin.js`.
- NUNCA remover ou sobrescrever o segredo `COFLY_API_KEY`.
- NUNCA apagar migrações do ledger manualmente para "desaplicar" — a reversão é sempre via
  `down` na ordem inversa.
- NUNCA alterar o conteúdo dos arquivos do pacote para fazer um `down` passar (protocolo:
  conteúdo literal do pacote, sem reconstrução).
- NUNCA tocar em produção nem usar conectores externos durante o rollback.

## 5. Verificação final do rollback

1. `pocketbase/hooks/` vazio; `pocketbase/migrations/` só com `updated_users` + 0001 + 0002.
2. Ledger de migrações do backend mostrando apenas `updated_users`, `0001_seed_admin` e
   `0002_remove_seed_admin` como aplicadas.
3. Segredo `COFLY_API_KEY` presente na lista de segredos do servidor (só o nome).
4. Nada publicado; nenhuma alteração em produção.
