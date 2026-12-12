# Instalação Asaas sandbox — rodada 0.0.71

Status: **INSTALADO** (autorização explícita do proprietário; exigência de backup prévio retirada pelo usuário para esta migração aditiva — registrada como limitação conhecida no final).

## Escopo real da instalação

- `pocketbase/migrations/0028_asaas_sandbox.js` — criação da coleção `asaas_sandbox` (aditiva pura).
- `pocketbase/hooks/asaas_sandbox.pb.js` — rota `POST /backend/v1/asaas/galeno/{action}`.

Staging (`staging/asaas/`) permanece intocado.

## Evidências de validação (backend vivo, 2026-12-12)

### Coleção `asaas_sandbox` (db_describe_object)

- Tipo: `base`.
- Regras de API: **NULAS** (fechada) — `listRule`, `viewRule`, `createRule`, `updateRule`, `deleteRule` = null. A ferramenta de descrição omite regras nulas, confirmando que não há regra definida (somente superusuário).
- Campos: `subject` (text, required), `version_no` (number, onlyInt), `snapshot` (text, max 200000, required).
- Índice único: `CREATE UNIQUE INDEX idx_asaas_subject ON asaas_sandbox (subject)`.
- Registros: `db_query` retornou **0 linhas** (nenhum dado criado).

### Rota do hook

- `list_backend_functions`: 32 hooks deployados (era 31), com `asaas_sandbox_pb: POST /backend/v1/asaas/galeno/{action}` presente e os 31 anteriores idênticos.
- O hook registra exatamente **uma** rota e nada mais (sem `cronAdd`, sem outras rotas).

### Comportamento sem configuração

- `GALENO_ASAAS_MODE` **AUSENTE** (nenhuma variável `GALENO_ASAAS_MODE`/`SUBJECT`/`CUSTOMER`/`WEBHOOK_TOKEN`/`SUBSCRIPTION` existe; há apenas `GALENO_ASAAS_KEY` pré-existente, que não foi criada, removida ou alterada nesta rodada).
- Requisição HTTP real: `POST {BACKEND_URL}/backend/v1/asaas/galeno/status` — resposta **404** com corpo `{"state":"disabled"}`, confirmando que a rota responde antes de qualquer chamada ao Asaas (nenhuma saída externa nesta rodada).
- Requisição GET no mesmo caminho: 404 (sem rota GET registrada — esperado).

### Crons

- Nenhum cron novo. Jobs existentes inalterados (`compromissos-serie-generate`, `recurrences-generate`).

## Rollback limitado

1. Aplicar o `down` da migração 0028 (apaga somente a coleção `asaas_sandbox`).
2. Remover `pocketbase/hooks/asaas_sandbox.pb.js` e redeploy.
3. Nada mais é afetado: a migração é aditiva pura e o hook só registra a rota POST.

Se o rollback via código não for possível, restaurar pelo painel da instância. **Não há backup prévio** (exigência retirada pelo usuário para esta migração aditiva) — limitação conhecida desta instalação.

## Garantias desta rodada

- Nenhuma chamada à Cofly nem à Asaas (externa).
- Nenhuma variável `GALENO_ASAAS_*` criada ou alterada.
- Nenhum cron, registro, credencial, frontend, migração 0003–0027 ou hook permanente alterado.
