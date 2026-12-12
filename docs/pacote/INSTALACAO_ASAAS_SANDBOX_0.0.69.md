# Instalação Asaas sandbox — rodada 0.0.69 (INTERROMPIDA na Etapa 1)

Status: **NÃO INSTALADO.** A instalação foi interrompida na Etapa 1 porque o backup nativo pré-instalação não pôde ser criado e verificado. Conforme a instrução do usuário ("se não existir backup recuperável ou não conseguir verificar o ledger e a cópia, pare e relate"), nenhum arquivo foi copiado para `pocketbase/migrations/` nem `pocketbase/hooks/`.

## Etapas

| Etapa                                     | Status                         | Evidência                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Backup nativo `pre-asaas-sandbox-0028` | **FALHOU / não verificado**    | Hook efêmero `pre_asaas_backup_temp.pb.js` (cron `* * * * *`) deployado; executou uma vez às 04:32Z com status `ok` e duração de 1 ms. Nenhuma linha `[asaas-backup]` apareceu no log de hooks. Duração de 1 ms indica que o corpo do cron encerrou cedo: a causa provável é a chamada `f.name()` (a API Go expõe `Name()`), capturada pelo `try/catch` sem efeito. Não foi possível confirmar nem a criação do arquivo nem seu tamanho. |
| 2. Migração `0028_asaas_sandbox.js`       | não executada                  | —                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3. Hook `asaas_sandbox.pb.js`             | não executado                  | —                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 4. Deploy e verificações vivas            | não executado                  | —                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 5. Reversão                               | não aplicável (nada instalado) | —                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Limite de chamadas `list_logs` esgotado nesta rodada; sem leitura adicional do log de hooks não foi possível coletar a linha de verificação.

Remoção do hook efêmero: feita (`pocketbase/hooks/pre_asaas_backup_temp.pb.js` apagado e backend redeployado). Os arquivos `staging/asaas/9110_asaas_sandbox.js` e `staging/asaas/asaas_sandbox.pb.js` permanecem intocados em staging.

## Próximo passo para retomar

1. Criar backup por outro caminho confiável (painel Skip Cloud, se houver botão de backup) ou repetir o hook efêmero com a API correta de entradas de diretório (`e.Name()`/`name` conforme o runtime) e leitura dos logs de hooks com saldo de chamadas disponível.
2. Confirmar nome e tamanho do arquivo `pre-asaas-sandbox-0028` antes de qualquer cópia.
3. Só então executar as Etapas 2 a 4 deste documento.

## Procedimento de reversão (aplicável após a instalação futura)

a. Reverter a migração 0028 (o `down` apaga a coleção `asaas_sandbox`).
b. Remover `pocketbase/hooks/asaas_sandbox.pb.js` e redeployar.
c. Se necessário, restaurar o backup `pre-asaas-sandbox-0028`.

O hook fica INERTE sem `GALENO_ASAAS_MODE=sandbox`: a rota responde 404 `disabled` e nenhuma chamada ao Asaas ocorre. Nenhuma variável `GALENO_ASAAS_*` foi provisionada.
