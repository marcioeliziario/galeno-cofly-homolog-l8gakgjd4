# Galeno Cofly Homolog — estado inicial da instalação

Registro do destino e do estado do backend antes de qualquer alteração.

## Destino confirmado

- Projeto: Galeno Cofly Homolog
- Backend: https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev
- `.env`: `VITE_POCKETBASE_URL` aponta para o backend acima.

## Estado do backend

- Migrações: `updated_users.js`, `0001_seed_admin.js` e `0002_remove_seed_admin.js`, todas aplicadas. Próxima ordinal livre: 0003.
- Hooks deployados: nenhum.
- Coleção `users`: existe, com campos `name`, `avatar`, `created` e `updated`; índices únicos em `tokenKey` e `email`. Contagem de registros: 0.
- Coleções além de `users`: nenhuma encontrada no schema atual.

## Pacote de implantação

- Não foi encontrado no projeto: não há `INSTALACAO.md`, `ACEITACAO.md`, migrações 0003 a 0022, hooks `.pb.js` nem frontend do pacote.
- Nenhum anexo foi recebido nesta execução (`save_uploaded_assets` retornou sem anexos).

## Bloqueio

A instalação não pode ser feita sem o pacote. Ações pendentes:

1. Anexar novamente o pacote (INSTALACAO.md, ACEITACAO.md, migrações 0003–0022, hooks, frontend).
2. Criar as duas contas sintéticas de homologação pelo painel Skip Cloud, já que o agente não cria usuários.

Nenhuma alteração foi feita em migrações, hooks, coleções ou contas.
