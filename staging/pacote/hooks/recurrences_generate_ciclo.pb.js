/// <reference path="../pb_data/types.d.ts" />
// Hook: geração manual da escala por ciclo mensal de 4 semanas (v0.0.43).
//
// Rota: POST /backend/v1/recurrences/{id}/generate-ciclo   body: { ano, mes }
//  - Só funciona para recorrências tipo 'ciclo_mensal' (campo semanas_padrao).
//  - APLICA as semanas-padrão com a sequência S1→S2→S3→S4→S1→S2 (regra v0.0.46):
//    a 5ª linha do calendário repete a Semana 1 e a 6ª (quando existe) usa a S2.
//  - Gera SOMENTE datas dentro do mês (1ª/última semana incompleta ok).
//  - Reutiliza a dedup do projeto: índice único de shifts + hook antidup
//    (recalcularia o mesmo conflito aqui); antes de criar, verifica
//    local+data+hora já existente e pula (skipped).
//  - NADA automático: só roda se o usuário clicar em "Gerar escala".
//  - Não toca em plantões existentes (nunca atualiza, só cria o que falta).

routerAdd(
  'POST',
  '/backend/v1/recurrences/{id}/generate-ciclo',
  (e) => {
    const info = e.requestInfo()
    const auth = info.auth
    if (!auth || !auth.id) {
      return e.json(401, { success: false, message: 'não autenticado' })
    }
    const recId = e.request.pathValue('id')
    const body = info.body || {}
    const ano = Math.floor(Number(body.ano) || 0)
    const mes = Math.floor(Number(body.mes) || 0)
    if (!(ano >= 2020 && ano <= 2100) || !(mes >= 1 && mes <= 12)) {
      return e.json(400, { success: false, message: 'ano/mes inválidos' })
    }

    // JSVM do PocketBase: em callbacks de rota a global correta é $app
    // (a "app" não existe — erro já visto em cron e replicado aqui: o
    // ReferenceError era engolido pelo catch e virava 404 indevido).
    let rec
    try {
      rec = $app.findRecordById('recurrences', recId)
    } catch (_err) {
      return e.json(404, { success: false, message: 'recorrência não encontrada' })
    }
    if (rec.getString('owner') !== auth.id) {
      return e.json(403, { success: false, message: 'sem permissão' })
    }
    if (rec.getString('tipo') !== 'ciclo_mensal') {
      return e.json(400, { success: false, message: 'recorrência não é ciclo_mensal' })
    }
    if (!rec.getBool('ativo')) {
      return e.json(400, { success: false, message: 'recorrência suspensa' })
    }

    // JSVM: record.get() em campo json NÃO devolve o valor parseado — devolve
    // os bytes crus (array de números). Ler como texto e JSON.parse (mesma
    // técnica validada na v0.0.48 via SQL cru).
    let padrao = null
    try {
      const rawTexto = rec.getString('semanas_padrao')
      if (rawTexto) padrao = JSON.parse(rawTexto)
    } catch (_err) {
      padrao = null
    }
    if (!Array.isArray(padrao) || padrao.length < 4) {
      return e.json(400, { success: false, message: 'semanas_padrao inválido' })
    }

    const ultimo = new Date(ano, mes, 0).getDate()
    const pad = (n) => String(n).padStart(2, '0')
    const datas = []
    for (let d = 1; d <= ultimo; d++) datas.push(`${ano}-${pad(mes)}-${pad(d)}`)

    const wdDe = (dateStr) => {
      const [y, m, d] = dateStr.split('-').map(Number)
      return new Date(y, m - 1, d).getDay()
    }

    // Monta a lista alvo: S1→S2→S3→S4→S1→S2 (regra v0.0.46: 5ª linha repete a
    // Semana 1 e a 6ª linha usa a Semana 2). Reinício por mês é garantido pois
    // o cálculo parte sempre do dia 1º do mês informado.
    // v0.0.123 — REGRA DEFINITIVA: a semana vem da OCORRÊNCIA do dia da semana
    // dentro do mês, e de nada mais:
    //   ocorrencia   = floor((diaDoMes - 1) / 7) + 1    (1..5)
    //   semanaIdx    = floor((diaDoMes - 1) / 7) % 4    (0..3)
    // 1º domingo → S1 … 4º → S4, 5º → S1; igual para todos os dias da semana,
    // cada um com a sua própria sequência. NÃO usa linha da grade, nem o dia
    // da semana do dia 1º, nem a posição da célula. Mesma regra de
    // src/lib/ciclo-mensal.ts.
    const alvo = [] // { data, slot }
    for (const data of datas) {
      const d = Number(data.slice(8, 10))
      const semanaIdx = Math.floor((d - 1) / 7) % 4
      const semanaPadrao = padrao[semanaIdx]
      if (!Array.isArray(semanaPadrao)) continue
      const wd = wdDe(data)
      for (const slot of semanaPadrao) {
        if (slot && Number(slot.dia) === wd) {
          alvo.push({ data, slot })
        }
      }
    }

    // Dedup: existentes do owner no mês (local+data+hora) — mesma regra do
    // índice antidup do projeto (owner+place+data+hora_inicio).
    const filtro =
      "owner = '" +
      auth.id +
      "' && data >= '" +
      `${ano}-${pad(mes)}-01 00:00:00.000Z` +
      "' && data <= '" +
      `${ano}-${pad(mes)}-${pad(ultimo)} 00:00:00.000Z` +
      "'"
    let existentes = []
    try {
      existentes = $app.findRecordsByFilter('shifts', filtro, '', 1000, 0)
    } catch (_err) {
      existentes = []
    }
    const chaves = new Set()
    for (const sh of existentes) {
      const data = sh.getString('data').split(' ')[0].split('T')[0]
      const chave =
        data + '|' + sh.getString('place_id') + '|' + sh.getString('hora_inicio').slice(0, 5)
      chaves.add(chave)
    }

    let criados = 0
    let pulados = 0
    for (const { data, slot } of alvo) {
      const chave =
        data + '|' + (slot.place_id || '') + '|' + String(slot.hora_inicio || '').slice(0, 5)
      if (chaves.has(chave)) {
        pulados++
        continue
      }
      const nova = new Record($app.findCollectionByNameOrId('shifts'))
      nova.set('owner', auth.id)
      nova.set('place_id', slot.place_id || '')
      nova.set('category_id', slot.category_id || '')
      nova.set('recurrence_id', recId)
      nova.set('data', data)
      nova.set('hora_inicio', slot.hora_inicio)
      nova.set('hora_fim', slot.hora_fim)
      nova.set('horas', Number(slot.horas) || 0)
      nova.set('valor', Number(slot.valor) || 0)
      nova.set('status', 'agendado')
      try {
        $app.save(nova)
        criados++
        chaves.add(chave)
      } catch (err) {
        // índice único ou hook antidup recusou — trata como duplicado
        console.log('generate-ciclo: falha ao criar shift ' + data + ': ' + String(err))
        pulados++
      }
    }

    return e.json(200, {
      success: true,
      created: criados,
      skipped: pulados,
      message: `Geração concluída: ${criados} plantão(is) criado(s), ${pulados} já existente(s) (dedup).`,
    })
  },
  // requiereAuth não serve para rotas custom — autenticação verificada acima.
)
