# Galeno Cofly Homolog | Instalação GoSkip

Fonte funcional exclusiva: 42cd6f5b61984a6cb095bcc393659d05c6bdaa50.
Projeto: **Galeno Cofly Homolog**.
Backend: **https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev**.

## Prévia e ordem de instalação

1. Baixe o artefato privado. No diretório extraído do ZIP, rode
   `sha256sum -c SHA256SUMS`. Extraia o tar em pasta vazia e repita a
   verificação dentro dela. Confira COMMIT e MANIFESTO.txt.
2. No painel GoSkip, confirme o projeto e o hostname acima. Confirme
   users com zero registros, nenhum hook e ledger com updated_users.js,
   0001_seed_admin.js e 0002_remove_seed_admin.js. Registre o estado inicial
   e obtenha snapshot do esquema, SQLite e storage, além do frontend e dos
   hooks existentes. Se já houver arquivos ou ordinais coincidentes no
   projeto, interrompa a importação e compare conteúdo e ledger.
3. Importe a pasta `pocketbase/migrations/` pela GoSkip. Os arquivos ocupam
   **0003–0022**. A cadeia cria as coleções de negócio, incorpora os efeitos
   de 9009/9028/9097/9110 e completa o inventário de 41 coleções em 0022.
   Confira todos os novos nomes no ledger, a extensão dos arquivos e a
   identidade da coleção users. A instalação preserva o ID da coleção auth,
   campos já existentes, índices e modos de login. Adiciona os campos
   faltantes do inventário e fecha criação pública de contas no laboratório.
4. Instale os arquivos **.pb.js** de `pocketbase/hooks/`. Confirme que carregam
   sem erro. O pacote usa uma única cópia de cada hook. Verifique HTTP 401
   em rota autenticada sem token e as rotas de texto e confirmações com um
   token sintético. Pagamentos, provas administrativas, notificações externas
   e cadastro público ficam fora do laboratório.
5. Importe o frontend completo ou o conteúdo de `frontend-homolog/` no
   preview do mesmo projeto. Configure fallback SPA para index.html.
   Se precisar recompilar, use Node 22 e pnpm 10.28.0, rode
   `pnpm install --frozen-lockfile` e depois:
   ```bash
   bash build-web.sh https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev ./dist-homolog
   ```
   O script aceita apenas essa origem e verifica o bundle. Confirme no
   navegador que as chamadas PocketBase saem para esse hostname.
6. Confira **Skip Cloud → Segredos** no laboratório. O hook usa
   `$os.getenv('COFLY_API_KEY')`, e a chave já cadastrada deve permanecer no
   servidor. Não recopie seu valor. Confira
   `app_config.cofly_modelo_preferencial = claude-sonnet-4-5`. O contrato do
   chat e o endpoint da Cofly vêm do commit de referência.

## Contas sintéticas

Crie dois usuários comuns via **Skip Cloud → Banco de dados → users**.
Use e-mails distintos em example.invalid, sem reutilizar identidade,
senha ou token real. Gere senhas distintas no gerenciador e marque as duas
contas como verificadas pelo painel, sem enviar e-mail. A autoinscrição
pública está fechada; use o login padrão do Galeno para a prova. Crie dados
distintos por conta e siga ACEITACAO.md. A chave Cofly fica ausente do tar.

## Rollback

Interrompa os testes e volte o preview ao snapshot anterior. Restaure
SQLite, storage, hooks e frontend de forma coordenada apenas no projeto
de homologação. Se a GoSkip oferecer apenas restauração por snapshot, use
esse mecanismo. Preserve o ledger anterior com o banco original e confira
o ID da coleção auth. Evite rodar downgrades individuais em cadeia ou excluir
apenas os nomes do ledger. Segredos seguem o gerenciador do projeto. O
pacote não contém as migrações históricas 9098, 9109, seeds ou dados reais.

## Escopo de compatibilidade

Em PocketBase 0.36.0, o empacotador testa migrações JS, aplicação em ordem
sobre um ledger inicial simulado, reaplicação sem mudanças, relações,
autenticação e preservação de users. A simulação usa entradas inertes de
ledger e nenhum seed administrativo. Os hooks usam a extensão confirmada
pela GoSkip e a API de ambiente no servidor. O teste local não substitui a
prova de carregamento e de acesso ao segredo no runtime gerenciado.
