# Instalação Asaas sandbox — rodada 0.0.70 (PARADA na Etapa 1)

Status: **NÃO INSTALADO**. Backup `pre-asaas-sandbox-0028` não foi comprovado; por regra da missão, nada foi instalado.

## Evidências

- Hook efêmero de backup recriado com `$app.createBackup("pre-asaas-sandbox-0028.zip")`, tratamento de erro com prefixo `[asaas-backup]`, deploy feito.
- Cron `pre-asaas-backup-temp` (`* * * * *`) rodou às 04:32Z com status ok (1 ms). Os logs de hooks mostram apenas a linha da execução anterior, já registrada na 0.0.69: `[asaas-backup] erro=GoError: open /data/…/pb_data/backups: no such file or directory`. Essa linha é a da execução antiga, com o código antigo.
- Não apareceu nenhuma linha `[asaas-backup] createBackup OK` nem `[asaas-backup] verificado`. O orçamento de leitura de logs se esgotou antes de confirmar a execução com o código novo.
- Conclusão: backup não comprovado. Nenhuma instalação foi feita.

## Arquivos

- `staging/asaas/9110_asaas_sandbox.js` e `staging/asaas/asaas_sandbox.pb.js` seguem intocados em staging.
- `pocketbase/migrations/0028_asaas_sandbox.js`: não criado.
- `pocketbase/hooks/asaas_sandbox.pb.js`: não criado.
- `pocketbase/hooks/pre_asaas_backup_temp.pb.js`: criado para o teste e removido ao final da rodada (com redeploy).

## Próximo passo para retomar

1. Confirmar, em uma nova rodada, o log `[asaas-backup] createBackup OK` ou `erro:` do hook efêmero, lendo `list_logs` source `hooks` logo após o ciclo do cron.
2. Só com o backup verificado: instalar a migração 0028 e o hook, deploy e verificações vivas.

## Procedimento de reversão (caso a instalação seja feita no futuro)

(a) restaurar o backup `pre-asaas-sandbox-0028`; (b) reverter a migração 0028 (o `down` apaga a coleção `asaas_sandbox`); (c) remover `pocketbase/hooks/asaas_sandbox.pb.js` e redeploy.

## Garantias desta rodada

- Nenhuma chamada à Cofly nem à Asaas.
- Nenhuma variável `GALENO_ASAAS_*` criada; `GALENO_ASAAS_MODE` ausente.
- Nenhum cron, registro, credencial, frontend, migração ou hook permanente alterado.
