// v0.0.16 — Geração das próximas ocorrências de séries de compromissos
// (cashflow_recurrences) com DATA COMPLETA e política para meses curtos.
//
// cronAdd diário (00:20): para cada série ativa, cria os itens dos próximos
// 3 meses que ainda não existem. Não toca em itens pagos/cancelados/parciais.
//
// Política para dia 29/30/31 em meses curtos (dia pretendido preservado):
//   - 'ultimo-dia' (padrão): vencimento no dia 31 → 28/02/2027 (ou 29 em bissexto)
//   - 'manter-dia': pula o mês curto (31/01 → 31/03, sem fevereiro)
//
// JSVM: lógica inline no callback (top-level não é visível em callbacks).
cronAdd('compromissos-serie-generate', '20 0 * * *', () => {
  try {
    const series = $app.findRecordsByFilter('cashflow_recurrences', 'ativo = true', '', 200, 0)
    let criados = 0

    for (const serie of series) {
      const ownerId = serie.getString('owner')
      if (!ownerId) continue

      const descricao = serie.getString('descricao')
      const valor = serie.getFloat('valor')
      const dia = serie.getInt('dia_vencimento') || 1
      const politica = serie.getString('politica_vencimento') || 'ultimo-dia'
      const categoryId = serie.getString('category_id')
      const tipo = serie.getString('tipo') || 'pagar'
      const fimEm = serie.getString('fim_em') // 'YYYY-MM' opcional
      const serieId = serie.id

      // próximos 3 meses
      const now = new Date()
      for (let k = 0; k < 3; k++) {
        const alvo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1))
        const ano = alvo.getUTCFullYear()
        const mesNum = alvo.getUTCMonth() + 1
        const mes = ano + '-' + ('0' + mesNum).slice(-2)
        if (fimEm && mes > fimEm) continue

        const ultimoDia = new Date(Date.UTC(ano, mesNum, 0)).getUTCDate()

        // vencimento: dia pretendido preservado; mês curto conforme política
        let vencDia = dia
        let pulou = false
        if (dia > ultimoDia) {
          if (politica === 'manter-dia') pulou = true
          else vencDia = ultimoDia
        }
        if (pulou) continue

        const vencimento = mes + '-' + ('0' + vencDia).slice(-2) + ' 00:00:00.000Z'

        // idempotência: um item por série+mes (pagos/cancelados NÃO são recriados)
        const filtro =
          "owner = '" + ownerId + "' && recorrencia_id = '" + serieId + "' && mes = '" + mes + "'"
        const existing = $app.findRecordsByFilter('cashflow_items', filtro, '', 1, 0)
        if (existing.length > 0) continue

        const col = $app.findCollectionByNameOrId('cashflow_items')
        const it = new Record(col)
        it.set('owner', ownerId)
        it.set('descricao', descricao)
        it.set('valor', valor)
        it.set('dia_vencimento', dia)
        if (categoryId) it.set('category_id', categoryId)
        it.set('status', 'pendente')
        it.set('situacao', 'pendente')
        it.set('mes', mes)
        it.set('vencimento', vencimento)
        it.set('politica_vencimento', politica)
        it.set('tipo', tipo)
        it.set('recorrencia_id', serieId)
        $app.save(it)
        criados++
      }
    }
    if (criados > 0) {
      console.log('compromissos-serie-generate: ' + criados + ' ocorrência(s) criada(s)')
    }
  } catch (err) {
    console.error('compromissos-serie-generate erro: ' + (err && err.message ? err.message : err))
  }
})
