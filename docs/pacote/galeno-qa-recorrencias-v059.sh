#!/usr/bin/env bash
# galeno-qa-recorrencias-v059.sh — QA funcional v059 (Galeno Cofly Homolog)
# Rodada 0.0.59 — geração automática de recorrências + fixtures 0026.
#
# NÃO EXECUTADO: rodar APÓS 09/12/2026 00:20 UTC (primeiro ciclo do cron
# compromissos-serie-generate com os fixtures da migração 0026 no banco).
#
# Requisitos: curl; credenciais APENAS por variáveis de ambiente (nunca em
# arquivo ou histórico); TLS obrigatório; trava contra execução duplicada;
# log local com redação de credenciais e tokens; confirmação de identidade e
# de dono antes de cada mutação. Nenhuma chamada externa à Cofly é feita.
#
# Uso:
#   export PB_HOST="https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev"
#   export EMAIL_A="<email-da-conta-A>"    # dona das séries/evidências
#   export SENHA_A="<senha-da-conta-A>"
#   export EMAIL_B="<email-da-conta-B>"    # só para o isolamento (passo h)
#   export SENHA_B="<senha-da-conta-B>"
#   bash galeno-qa-recorrencias-v059.sh

set -eu

# ----------------------------- travas e segurança ----------------------------
LOCK="/tmp/galeno-qa-recorrencias-v059.lock"
if [ -e "$LOCK" ]; then
  echo "ABORTADO: execução duplicada — $LOCK existe (remova-o se nenhuma execução estiver em andamento)."
  exit 1
fi
trap 'rm -f "$LOCK"' EXIT
: > "$LOCK"

case "$PB_HOST" in
  https://*) : ;;
  *) echo "ABORTADO: PB_HOST deve usar https (TLS obrigatório)."; exit 1 ;;
esac
for v in EMAIL_A SENHA_A EMAIL_B SENHA_B; do
  [ -n "${!v:-}" ] || { echo "ABORTADO: exporte $v antes de rodar."; exit 1; }
done

LOG="${LOG:-galeno-qa-recorrencias-v059-$(date -u +%Y%m%dT%H%M%S%NZ).log}"
BASE="$PB_HOST/api"
API="$PB_HOST/backend/v1"

# ids fixos desta rodada (documentados em HOMOLOGACAO_FUNCIONAL.md §9)
SERIE_EVID="0t32pwcfur94dia"          # série QA-HOM-receber-001 (série) — evidência v058
ITEM_PAGAR="u4ahcmcfnsg0490"          # evidência v057 (pagar, 100, liquidado)
ITEM_RECEBER="uyoyu28usb5alwc"        # evidência v058 (receber, 250, liquidado)
FIX_EDITAR="le95p9m9khcjdy3"          # série QA-HOM-editar-002 (série)
FIX_CANCELAR="1csyxkijhh585u2"        # série QA-HOM-cancelar-003 (série)
FIX_ENCERRAR="z466fk0fhu0koln"        # série QA-HOM-encerrar-004 (série)

redacao() {
  sed -e "s#${SENHA_A}#***REDACTED***#g" \
      -e "s#${SENHA_B}#***REDACTED***#g" \
      -e "s#${TOKEN_A:-x}#TOKEN_A_REDACTED#g" \
      -e "s#${TOKEN_B:-x}#TOKEN_B_REDACTED#g" >>"$LOG"
}
req() { # req <rotulo> [args curl...] — imprime a resposta e grava no log com redação
  echo "--- $1 ---" | tee -a "$LOG"
  shift
  curl -s "$@" | tee >(redacao)
  echo
}
codigo() { # imprime só o HTTP de um GET/POST/PATCH
  curl -s -o /dev/null -w '%{http_code}' "$@"
}

# ----------------------------- (a) login -------------------------------------
echo "== QA v059 — recorrências — $(date -u) ==" | tee "$LOG"
TOKEN_A=$(curl -s -X POST "$BASE/collections/users/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$EMAIL_A\",\"password\":\"$SENHA_A\"}" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$TOKEN_A" ] && echo "(a) login conta A: OK [200]" || { echo "(a) login conta A FALHOU"; exit 1; }
TOKEN_B=$(curl -s -X POST "$BASE/collections/users/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$EMAIL_B\",\"password\":\"$SENHA_B\"}" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$TOKEN_B" ] && echo "(a) login conta B: OK [200]" || { echo "(a) login conta B FALHOU (passo h não rodará)"; }
ID_A=$(curl -s "$BASE/collections/users/records/~current" -H "Authorization: $TOKEN_A" \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
[ "$ID_A" = "yrntrls2nf7in8g" ] && echo "(a) identidade A confirmada: $ID_A" \
  || { echo "ABORTADO: identidade A inesperada ($ID_A) — o dono esperado é yrntrls2nf7in8g."; exit 1; }

# conferência de dono ANTES de cada mutação (aborta se divergir)
dono_ou_aborta() { # $1 = coleção, $2 = id
  local corpo dono
  corpo=$(curl -s "$BASE/collections/$1/records/$2" -H "Authorization: $TOKEN_A")
  dono=$(echo "$corpo" | sed -n 's/.*"owner":"\([^"]*\)".*/\1/p')
  if [ -z "$dono" ]; then
    echo "ABORTADO: $1/$2 não visível para o token A (dono divergente ou inexistente)."; exit 1
  fi
  [ "$dono" = "$ID_A" ] || { echo "ABORTADO: dono de $1/$2 ($dono) diverge de $ID_A."; exit 1; }
  echo "dono conferido: $1/$2 owner=$dono OK"
}

# ------------------- (b) série 0t32pwcfur94dia + ocorrências -----------------
echo "(b) série de evidência $SERIE_EVID [200 esperado]:"
req "(b) GET série" "$BASE/collections/cashflow_recurrences/records/$SERIE_EVID" -H "Authorization: $TOKEN_A"
echo "(b) ocorrências da série (recorrencia_id=$SERIE_EVID) — esperado: 2026-12 preservada (liquidada)"
echo "    + 2027-01 e 2027-02 novas (valor 250, vencimento 20/01 e 20/02/2027, pendentes), UMA por mês:"
req "(b) GET ocorrências" "$BASE/collections/cashflow_items/records?filter=recorrencia_id%3D%27$SERIE_EVID%27&sort=mes" -H "Authorization: $TOKEN_A"
echo "    conferir: sem duplicidade (1 linha por mes), owner=$ID_A em todas, situacao pendente nas novas."

# ----------------- (c) preservação das evidências v057/v058 ------------------
echo "(c) preservação das evidências permanentes:"
req "(c) GET $ITEM_PAGAR (esperado: liquidado=100, situacao=liquidado, status=pago, pago_em=2026-12-08)" \
  "$BASE/collections/cashflow_items/records/$ITEM_PAGAR" -H "Authorization: $TOKEN_A"
req "(c) GET $ITEM_RECEBER (esperado: liquidado=250, situacao=liquidado, status=pago, pago_em=2026-12-08)" \
  "$BASE/collections/cashflow_items/records/$ITEM_RECEBER" -H "Authorization: $TOKEN_A"
req "(c) GET pagamentos do item pagar (esperado: fkjq78drpxlhzsq=40 + tsrn5ke5vnl1jz0=60)" \
  "$BASE/collections/cashflow_payments/records?filter=item_id%3D%27$ITEM_PAGAR%27" -H "Authorization: $TOKEN_A"
req "(c) GET pagamentos do item receber (esperado: 5s3z5qsmap531lg=100 + n52ejemh6gfy3oe=150)" \
  "$BASE/collections/cashflow_payments/records?filter=item_id%3D%27$ITEM_RECEBER%27" -H "Authorization: $TOKEN_A"

# ------------------------ (d) edição da recorrência --------------------------
dono_ou_aborta cashflow_recurrences "$FIX_EDITAR"
echo "(d) edição da série $FIX_EDITAR: valor 300→350 e dia_vencimento 15→25 [200 esperado]:"
req "(d) PATCH editar" -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_EDITAR" \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
  -d '{"valor":350,"dia_vencimento":25}'
req "(d) re-leitura (esperado: valor=350, dia_vencimento=25; ativo=true)" \
  "$BASE/collections/cashflow_recurrences/records/$FIX_EDITAR" -H "Authorization: $TOKEN_A"
echo "(d) item 2026-12 da série (9yjg2rcp8vl220d) — esperado INTACTO (valor=300, dia=15):"
echo "    o cron NÃO altera ocorrências já geradas; a edição vale só para as próximas competências (2027-01+)."
req "(d) GET item 2026-12 da série editada" \
  "$BASE/collections/cashflow_items/records/9yjg2rcp8vl220d" -H "Authorization: $TOKEN_A"

# --------------------- (e) cancelamento da recorrência -----------------------
dono_ou_aborta cashflow_recurrences "$FIX_CANCELAR"
echo "(e) cancelamento da série $FIX_CANCELAR: ativo true→false [200 esperado]:"
req "(e) PATCH cancelar" -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_CANCELAR" \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' -d '{"ativo":false}'
req "(e) re-leitura (esperado: ativo=false)" \
  "$BASE/collections/cashflow_recurrences/records/$FIX_CANCELAR" -H "Authorization: $TOKEN_A"
echo "(e) contrato: o cron filtra 'ativo = true' — a série cancelada NÃO gera mais ocorrências"
echo "    (verificação completa no ciclo seguinte, 10/12 00:20 UTC: nenhum item novo desta série)."
echo "    Ocorrências já geradas (2026-12 e, se o ciclo 09/12 já rodou, 2027-01/2027-02) permanecem."

# --------------------- (f) encerramento da recorrência -----------------------
dono_ou_aborta cashflow_recurrences "$FIX_ENCERRAR"
echo "(f) encerramento da série $FIX_ENCERRAR: fim_em='2026-12' [200 esperado]:"
req "(f) PATCH encerrar" -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_ENCERRAR" \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' -d '{"fim_em":"2026-12"}'
req "(f) re-leitura (esperado: fim_em=2026-12; ativo permanece true — encerrada por prazo)" \
  "$BASE/collections/cashflow_recurrences/records/$FIX_ENCERRAR" -H "Authorization: $TOKEN_A"
echo "(f) contrato: o cron pula meses > fim_em — nenhuma ocorrência 2027-01/2027-02 nova desta série"
echo "    (verificação completa no ciclo seguinte, 10/12 00:20 UTC)."

# ------------------- (g) reexecução idempotente dos PATCHes ------------------
echo "(g) reexecução idempotente — mesmos PATCHes repetidos [200 esperado em todos]:"
req "(g) PATCH editar repetido" -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_EDITAR" \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' -d '{"valor":350,"dia_vencimento":25}'
req "(g) PATCH cancelar repetido" -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_CANCELAR" \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' -d '{"ativo":false}'
req "(g) PATCH encerrar repetido" -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_ENCERRAR" \
  -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' -d '{"fim_em":"2026-12"}'
echo "(g) nenhuma ocorrência nova criada por PATCH (o cron é o único gerador de itens)."

# ------------------------------- (h) isolamento ------------------------------
echo "(h) isolamento: conta B sobre fixtures da conta A — nada pode ser alterado:"
echo -n "(h) GET série editar com TOKEN_B [404/403 esperado]: "
codigo "$BASE/collections/cashflow_recurrences/records/$FIX_EDITAR" -H "Authorization: $TOKEN_B"; echo
echo -n "(h) PATCH série cancelar com TOKEN_B [403/404 esperado]: "
codigo -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_CANCELAR" \
  -H "Authorization: $TOKEN_B" -H 'Content-Type: application/json' -d '{"valor":999}'; echo
echo -n "(h) PATCH série encerrar com TOKEN_B [403/404 esperado]: "
codigo -X PATCH "$BASE/collections/cashflow_recurrences/records/$FIX_ENCERRAR" \
  -H "Authorization: $TOKEN_B" -H 'Content-Type: application/json' -d '{"ativo":true}'; echo
echo -n "(h) GET item 9yjg2rcp8vl220d com TOKEN_B [404/403 esperado]: "
codigo "$BASE/collections/cashflow_items/records/9yjg2rcp8vl220d" -H "Authorization: $TOKEN_B"; echo

# --------------------------- (i) consistência final --------------------------
echo "(i) consistência final [200]:"
req "(i) série editar (esperado: 350/25, ativo=true)" \
  "$BASE/collections/cashflow_recurrences/records/$FIX_EDITAR" -H "Authorization: $TOKEN_A"
req "(i) série cancelar (esperado: ativo=false)" \
  "$BASE/collections/cashflow_recurrences/records/$FIX_CANCELAR" -H "Authorization: $TOKEN_A"
req "(i) série encerrar (esperado: fim_em=2026-12)" \
  "$BASE/collections/cashflow_recurrences/records/$FIX_ENCERRAR" -H "Authorization: $TOKEN_A"
req "(i) ocorrências 0026 (esperado: 3 itens 2026-12 intactos + itens 2027-01/2027-02 somente das séries ativas e não encerradas)" \
  "$BASE/collections/cashflow_items/records?filter=obs%7E%27migracao%200026%27&sort=descricao" -H "Authorization: $TOKEN_A"
req "(i) evidências v057/v058 (esperado: inalteradas — liquidado 100 e 250, pago_em 2026-12-08)" \
  "$BASE/collections/cashflow_items/records?filter=id%7E%27u4ahcmcfnsg0490%27%20%7C%7C%20id%3D%27uyoyu28usb5alwc%27" -H "Authorization: $TOKEN_A"

echo
echo "== fim — log salvo em: $LOG (credenciais redigidas) =="
