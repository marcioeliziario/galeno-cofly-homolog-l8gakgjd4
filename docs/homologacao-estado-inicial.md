# Galeno Cofly Homolog — estado inicial da instalação

Registro do destino e do estado do backend antes de qualquer alteração.

## Destino confirmado

- Projeto: Galeno Cofly Homolog
- Backend: https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev

## Estado pré-instalação (rodada de 2026-12-06, pacote 42cd6f5)

- Ledger (`list_migrations`): `updated_users.js`, `0001_seed_admin.js` e `0002_remove_seed_admin.js`, todas aplicadas. Próxima ordinal: 0003.
- Hooks deployados (`list_backend_functions`): nenhum.
- Coleção `users`: 0 registros (`db_query`).
- Segredos (`list_secrets`): `COFLY_API_KEY` cadastrada; o valor não foi lido.
- Schema, `app_config` e demais coleções: não conferidos nesta rodada (pré-instalação).

## Mecanismo de recuperação

- As migrações do pacote (0003–0022) são aditivas e têm rollback próprio.
- Snapshot = ledger + estado documentado acima + snapshot do preview pela GoSkip (esquema, SQLite, storage, frontend e hooks), a ser obtido pelo painel antes da importação.

## Pacote de implantação

- Anexos recebidos nesta rodada: `galeno_00_instrucoes`, `galeno_01_migracoes`, `galeno_02_hooks` (JSON com lista `files`).
- `docs/pacote/` atualizado com INSTALACAO.md, ACEITACAO.md, MANIFESTO.txt e COMMIT do pacote.
- Não recebidos: SHA256SUMS, as 31 hooks completas (só trechos visíveis), o frontend e `build-web.sh`.
- Os conteúdos das migrações nos anexos trazem entidades HTML (`=&gt;`, `&amp;&amp;`), que não são JavaScript válido. Não foram decodificados nem gravados.
- Checksums SHA-256 não puderam ser calculados neste ambiente.

## Bloqueio

A instalação (migrações 0003–0022, hooks, frontend) não foi aplicada. Pendências:

1. Reenviar os anexos de migrações e hooks com conteúdo literal (sem escape HTML), mais SHA256SUMS e o frontend.
2. Confirmar os checksums contra SHA256SUMS antes de importar.
3. Criar as duas contas sintéticas de homologação pelo painel Skip Cloud.

Nenhuma alteração foi feita em migrações, hooks, coleções, segredos ou contas.
