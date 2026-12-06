# Galeno Cofly Homolog | Bloqueio da instalação do pacote 42cd6f5b

Projeto: Galeno Cofly Homolog. Backend: galeno-cofly-homolog-0a33a.
Fonte funcional: commit 42cd6f5b61984a6cb095bcc393659d05c6bdaa50.

## Estado

Nada foi instalado. Nenhuma migração 0003–0022 foi gravada em `pocketbase/migrations/`, nenhum hook foi gravado em `pocketbase/hooks/` e nenhum deploy de backend foi feito.

## Motivos

1. **Checksums não verificáveis.** O procedimento exige calcular o SHA-256 de cada arquivo reconstruído e compará-lo com o campo `sha256` e com o SHA256SUMS. O ambiente do agente não tem ferramenta para calcular SHA-256, então a prova de integridade não pôde ser feita.
2. **Hooks truncados.** Os anexos de hooks (`galeno_02_hooks`) chegaram como trechos e não como conteúdo integral dos 31 arquivos `.pb.js`. Nenhum hook pode ser instalado a partir desses trechos.
3. **Escape HTML nas migrações.** Os anexos de migrações (`galeno_01_migracoes`) trazem `=&gt;`, `&amp;&amp;` e `&lt;` no código. A desescapagem é determinística, mas, sem o checksum, não há prova de que o resultado é idêntico ao pacote original.
4. **Frontend ausente.** O conteúdo de `frontend-homolog/` não foi recebido.

## Verificado nesta run

- `list_migrations`: `updated_users.js`, `0001_seed_admin.js` e `0002_remove_seed_admin.js` aplicadas; próximo ordinal 0003.
- `db_query` na coleção `users` (preview): 0 registros.
- `list_backend_functions`: nenhuma função deployada.

## Pendente

- Reenviar os 20 arquivos de migração (0003–0022) com conteúdo literal, sem escape HTML, e o SHA256SUMS para conferência.
- Reenviar os 31 hooks `.pb.js` com conteúdo integral.
- Reenviar o frontend de `frontend-homolog/`.
- Depois da instalação aprovada: criar as duas contas sintéticas pelo painel Skip Cloud e executar ACEITACAO.md.

## Critérios

- Migrações 0003–0022 aplicadas: não atendido (bloqueado acima).
- 41 coleções e `users` preservada: não verificado (nada aplicado).
- `app_config.cofly_modelo_preferencial = claude-sonnet-4-5`: não verificado.
- Hooks deployados e 401 sem token: não atendido (hooks ausentes).
- Nenhum checksum divergente instalado: atendido por omissão, pois nada foi instalado.
- COFLY_API_KEY, users e migrações anteriores intocados: atendido; nenhuma escrita foi feita nesses itens.
