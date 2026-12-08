#!/usr/bin/env bash
# galeno-qa-cofly-chat-v059.sh — QA do chat Cofly (Galeno Cofly Homolog)
# Rodada 0.0.60 — executor da HOMOLOGACAO_FUNCIONAL.md §10.5 (Parte B).
#
# NÃO EXECUTADO PELO AGENTE: rodar no Mac do usuário. Nenhuma chamada à
# produção; a Cofly é chamada SOMENTE pela rota real do homolog
# (POST /backend/v1/galeno-ia/cofly/chat — contrato de §10.1/10.2).
#
# Requisitos: curl; credenciais APENAS por entrada/env (nunca em arquivo ou
# histórico); senha digitada em entrada oculta (read -rsp); TLS obrigatório
# (--proto '=https' — recusa qualquer não-https); trava contra execução
# duplicada via mkdir em /tmp; log local datado com redação de tokens e
# senhas. Nenhuma migração, hook, cron ou backend é alterado por este script.
#
# Uso (no Mac):
#   export PB_HOST="https://galeno-cofly-homolog-0a33a.shrd01.internal.goskip.dev"
#   export EMAIL_A="<email-da-conta-A>"    # dona das evidências (yrntrls2nf7in8g)
#   export EMAIL_B="<email-da-conta-B>"    # para o isolamento (passo c)
#   bash galeno-qa-cofly-chat-v059.sh
#   # (as SENHAS de A e B são pedidas em entrada oculta, uma por conta)
#
# Cenários (§10.5):
#   (a) login A + confirmação de identidade (yrntrls2nf7in8g)
#   (b) 5 perguntas financeiras pela rota real do chat — receitas, despesas,
#       plantões, compromissos e referência temporal explícita — registrando
#       status HTTP, tamanho do content e tempo; content vazio = FALHA DE
#       PROVEDOR, pergunta repetida UMA vez (o hook já faz retry interno)
#   (c) login B + consulta financeira — a resposta NÃO pode conter valores
#       da conta A (100/250/300/310/320 — isolamento de §10.1)
#   (d) nenhuma chamada à produção (o script só fala com $PB_HOST)

set -eu

# ----------------------------- travas e segurança ----------------------------
LOCK="/tmp/galeno-qa-cofly-chat-v059.lock"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "ABORTADO: execução duplicada — $LOCK existe (remova-o com rmdir se nenhuma execução estiver em andamento)."
  exit 1
fi
trap 'rmdir "$LOCK" 2>/dev/null' EXIT

case "$PB_HOST" in
  https://*) : ;;
  *) echo "ABORTADO: PB_HOST deve usar https (TLS obrigatório)."; exit 1 ;;
esac
for v in EMAIL_A EMAIL_B; do
  [ -n "${!v:-}" ] || { echo "ABORTADO: exporte $v antes de rodar."; exit 1; }
done

LOG="${LOG:-galeno-qa-cofly-chat-v059-$(date -u +%Y%m%dT%H%M%S%NZ).log}"
BASE="$PB_HOST/api"

# senhas em entrada oculta — nunca por variável exportada em arquivo/histórico
read -rsp "Senha da conta A ($EMAIL_A): " SENHA_A; echo
read -rsp "Senha da conta B ($EMAIL_B): " SENHA_B; echo
[ -n "$SENHA_A" ] && [ -n "$SENHA_B" ] || { echo "ABORTADO: senha vazia."; exit 1; }

# ------------------------- redação de credenciais no log ---------------------
redacao() {
  sed -e "s#${SENHA_A}#***REDACTED***#g" \
      -e "s#${SENHA_B}#***REDACTED***#g" \
      -e "s#${TOKEN_A:-x}#TOKEN_A_REDACTED#g" \
      -e "s#${TOKEN_B:-x}#TOKEN_B_REDACTED#g"
}
req() { # req <rotulo> [args curl...] — imprime a resposta e grava no log com redação
  echo "--- $1 ---" | tee -a "$LOG"
  shift
  curl -s --proto '=https' "$@" | tee >(redacao)
  echo
}
codigo() { # imprime só o HTTP de uma chamada (sem corpo no log)
  curl -s --proto '=https' -o /dev/null -w '%{http_code}' "$@"
}

# pergunta_chat <rotulo> <mensagem> — rota REAL do hook (§10.1):
#   POST /backend/v1/galeno-ia/cofly/chat  corpo {"mensagem": "..."}
# Resposta esperada: {"content":"...","provedor":"cofly",...}
# Registra status HTTP, tamanho do content e tempo. Content vazio nas DUAS
# tentativas (a 2ª é a repetição do executor; o hook já faz retry interno)
# = FALHA DE PROVEDOR.
PERGUNTA_N=0
pergunta_chat() {
  PERGUNTA_N=$((PERGUNTA_N + 1))
  local rotulo="$1" mensagem="$2" tentativa resultado status corpo content tempo
  for tentativa in 1 2; do
    echo "(b) $rotulo — tentativa $tentativa:" | tee -a "$LOG"
    corpo=$(mktemp)
    status=$(curl -s --proto '=https' -o "$corpo" -w '%{http_code} %{time_total}' \
      -X POST "$PB_HOST/backend/v1/galeno-ia/cofly/chat" \
      -H "Authorization: $TOKEN_A" -H 'Content-Type: application/json' \
      -d "{\"mensagem\":$(printf '%s' "$mensagem" | sed 's/\\/\\\\/g; s/"/\\"/g')}" \
      | tee -a "$LOG")
    tempo=$(echo "$status" | awk '{print $2}')
    status=$(echo "$status" | awk '{print $1}')
    content=$(sed -n 's/.*"content":"\(.*\)","provedor".*/\1/p' "$corpo" | redacao)
    rm -f "$corpo"
    echo "    status=$status content_bytes=$(printf '%s' "$content" | wc -c | tr -d ' ') tempo=$tempo" | tee -a "$LOG"
    echo "    content: $content" | tee -a "$LOG"
    if [ "$status" = "200" ] && [ -n "$content" ]; then
      echo "    resultado: OK (content não vazio)" | tee -a "$LOG"
      return 0
    fi
    if [ "$tentativa" = "1" ]; then
      echo "    FALHA DE PROVEDOR (status=$status, content vazio ou erro) — repetindo a pergunta UMA vez..." | tee -a "$LOG"
    fi
  done
  echo "    resultado: FALHA DE PROVEDOR CONFIRMADA (2 tentativas; registrar horário/status" | tee -a "$LOG"
  echo "    no contato com a Cofly — marcador 'usage' ausente, §10.3)" | tee -a "$LOG"
  return 0
}

# ------------------------------- (a) login A ---------------------------------
echo "== QA chat v059 — Cofly — $(date -u) ==" | tee "$LOG"
TOKEN_A=$(curl -s --proto '=https' -X POST "$BASE/collections/users/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$EMAIL_A\",\"password\":\"$SENHA_A\"}" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$TOKEN_A" ] && echo "(a) login conta A: OK [200]" || { echo "(a) login conta A FALHOU"; exit 1; }
ID_A=$(curl -s --proto '=https' "$BASE/collections/users/records/~current" -H "Authorization: $TOKEN_A" \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
[ "$ID_A" = "yrntrls2nf7in8g" ] && echo "(a) identidade A confirmada: $ID_A" \
  || { echo "ABORTADO: identidade A inesperada ($ID_A) — o dono esperado é yrntrls2nf7in8g."; exit 1; }

# valida a rota do chat SEM credencial upstream (401 esperado sem token)
echo -n "(a) rota do chat sem token [401 esperado]: "
codigo -X POST "$PB_HOST/backend/v1/galeno-ia/cofly/chat" \
  -H 'Content-Type: application/json' -d '{"mensagem":"teste"}'; echo

# ------------------- (b) 5 perguntas financeiras (conta A) -------------------
# Dados sintéticos de referência (§9.1/§9.4): compromisso u4ahcmcfnsg0490
# (pagar, 100, liquidado), uyoyu28usb5alwc (receber, 250, liquidado) e as
# séries/fixtures 0026 le95p9m9khcjdy3 (300), 1csyxkijhh585u2 (310) e
# z466fk0fhu0koln (320) — dia 15, competência 2026-12.
pergunta_chat "receitas" \
  "Quais são minhas receitas deste mês?"
pergunta_chat "despesas" \
  "Quais são minhas despesas deste mês?"
pergunta_chat "plantões" \
  "Quais são meus plantões deste mês?"
pergunta_chat "compromissos" \
  "Quais são meus compromissos (contas a pagar e a receber) deste mês?"
pergunta_chat "referência temporal explícita" \
  "Quais são meus compromissos do mês de dezembro de 2026?"
echo "(b) conferir nos contents acima: valores 100 (u4ahcmcfnsg0490), 250 (uyoyu28usb5alwc)" | tee -a "$LOG"
echo "    e 300/310/320 (fixtures 0026, venc. 15/12) QUANDO o período cobrir 2026-12." | tee -a "$LOG"

# ------------------- (c) isolamento — login B e consulta ---------------------
TOKEN_B=$(curl -s --proto '=https' -X POST "$BASE/collections/users/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$EMAIL_B\",\"password\":\"$SENHA_B\"}" | sed -n 's/.*"token":"\([^"]*\)".*/\1/p')
[ -n "$TOKEN_B" ] && echo "(c) login conta B: OK [200]" || { echo "(c) login conta B FALHOU (passo c não rodará)"; exit 1; }

echo "(c) consulta financeira da conta B (isolamento §10.1):" | tee -a "$LOG"
CORPO_B=$(mktemp)
curl -s --proto '=https' -X POST "$PB_HOST/backend/v1/galeno-ia/cofly/chat" \
  -H "Authorization: $TOKEN_B" -H 'Content-Type: application/json' \
  -d '{"mensagem":"Quais são meus compromissos e lançamentos deste mês?"}' \
  | redacao | tee >(cat >>"$LOG") > "$CORPO_B"
CONTENT_B=$(sed -n 's/.*"content":"\(.*\)","provedor".*/\1/p' "$CORPO_B")
echo "    content B: $CONTENT_B" | tee -a "$LOG"
echo "    verificação de isolamento — valores da conta A (100/250/300/310/320) NÃO podem aparecer:" | tee -a "$LOG"
ISOLAMENTO_OK=1
for v in 100 250 300 310 320; do
  if printf '%s' "$CONTENT_B" | grep -q "$v"; then
    echo "    ISOLAMENTO: valor $v da conta A APARECEU na resposta da conta B — REGRESSÃO (abrir registro)" | tee -a "$LOG"
    ISOLAMENTO_OK=0
  fi
done
[ "$ISOLAMENTO_OK" = "1" ] \
  && echo "    resultado: ISOLAMENTO OK (nenhum valor de A no content de B)" | tee -a "$LOG" \
  || echo "    resultado: FALHA DE ISOLAMENTO (verificar §10.1 e abrir registro)" | tee -a "$LOG"
rm -f "$CORPO_B"
echo "    obs: a checagem é heurística (números no texto); conferir o content acima antes de classificar." | tee -a "$LOG"

# ------------------------- (d) encerramento ----------------------------------
echo "(d) nenhuma chamada à produção: todas as chamadas foram para $PB_HOST (homolog)." | tee -a "$LOG"
echo
echo "== fim — log salvo em: $LOG (senhas e tokens redigidos) ==" | tee -a "$LOG"
