# Aceitação | Galeno Cofly Homolog

Use somente as duas contas sintéticas configuradas pelo painel. Registre a
revisão, o ledger e os resultados sem copiar segredos, tokens ou senhas.

| Prova                  | Resultado esperado                                                                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ledger e schema        | 0003–0022 aplicadas em ordem; 41 coleções do inventário; users com o ID anterior e só os perfis sintéticos criados manualmente                                         |
| Preview e login        | Frontend em rotas diretas e recarga; chamadas PocketBase apenas para o backend de homologação; login e logout de A e B                                                 |
| Isolamento             | A não consulta nem altera B por lista ou ID; B não confirma propostas de A; arquivos protegidos exigem autorização; token descartável de outra instância recusado      |
| Consultas              | Plantões por data e período, lançamentos, metas, compromissos e fluxo de caixa pelo motor oficial                                                                      |
| Escritas               | Criação, alteração e exclusão de plantão elegível; criação e edição financeira; sem mutação de negócio antes da confirmação                                            |
| Confirmação            | Cartão mostra valores corretos; cancelar/expirar bloqueia escrita; duas confirmações simultâneas produzem uma única mutação                                            |
| Cofly real             | Uma mensagem de texto sintética por conta; verificar modelo configurado claude-sonnet-4-5, status e resposta coerente; nenhuma chamada à Skip                          |
| Falha do provedor      | Indisponibilidade mostra erro controlado; sem fallback, resposta histórica ou escrita indevida. Faça a prova de falha em cópia local, sem alterar o segredo do projeto |
| Limites do laboratório | Upload IA de imagem/PDF e IA WhatsApp indisponíveis; chat legado retorna 410                                                                                           |
| Rollback               | Snapshot do laboratório identificável, com frontend, SQLite e storage da mesma revisão                                                                                 |

Só encerrar a homologação com evidência do preview GoSkip e da prova de texto
com Cofly real. Preserve quaisquer ambientes do beta e de produção.
