// Galeno IA — E1: reconciliação server-side de lotes de plantões candidatos.
// Gera a PRÉVIA (tipo plantoes_importacao em galeno_propostas, migração 9045):
// nunca grava em shifts. Gravação definitiva: /confirmar-proposta (hook
// galeno_ia_confirmar.js) e /confirmar-importacao-planta (abaixo? não —
// galeno_ia_confirmar.js), ambas transacionais.
//
// Rotas:
//   POST /backend/v1/galeno-ia/preparar-importacao-plantoes
//        { candidatos: [{local, data, hora_inicio, hora_fim, valor, horas?, obs?}], doc_ref? }
//        → compara cada candidato com os shifts REAIS do dono e grava a prévia
//          com classificação item a item calculada NO BACKEND.
//
// Classificações:
//   existente            = shift idêntico (mesmo dia, mesmo local, mesmo intervalo) — nunca regravado
//   divergente           = mesmo dia+local, horários iguais, valor diferente — desmarcado por padrão
//   sobreposto           = mesmo dia+local, horários que se cruzam — bloqueado
//   possivel_recorrencia = ≥3 candidatos com mesmo local/dia da semana/hora — informativo, confirmável
//   novo                 = nada parecido na data+local — gravável
//   incompleto           = falta campo essencial — BLOQUEADO (anti-invenção)
//
// Proteções: shift pago/pago_em, entry_id, goal_id, cedido_para (repasse ativo)
// NUNCA vira proposta de alteração — o candidato vira 'existente' (informação)
// com motivo. Datas comparadas com RANGE (>= dia 00:00 && < dia+1 00:00) —
// igualdade DATE falha no PocketBase. local resolvido por places do DONO
// (normalização sem acento, em JS — findRecordsByFilter não tem lower()).
// JSVM: sem $security.randomString; código gerado com Math.random como O1/O2.
//
// Isolamento: TODAS as buscas usam owner = e.auth.id; o doc_ref é apenas
// metadado (string ≤ 300) — nenhum binário é aceito ou gravado.
//
// Limites: 1..120 candidatos por lote (payload só JSON, sem binário).
//
// JSVM: lógica INLINE no callback (sem helpers top-level fora do route).

/// <reference path="../pb_data/types.d.ts" />

routerAdd(
  'POST',
  '/backend/v1/galeno-ia/preparar-importacao-plantoes',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuário não autenticado')
    const body = e.requestInfo().body || {}
    const candidatosIn = Array.isArray(body.candidatos) ? body.candidatos : []

    if (candidatosIn.length === 0) throw new BadRequestError('Lista de candidatos vazia.')
    if (candidatosIn.length > 120) {
      throw new BadRequestError('Máximo de 120 plantões por importação. Envie em partes.')
    }

    const isoOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '')
    const horaOk = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '')
    const minDe = (s) => {
      const p = (s || '').split(':')
      return parseInt(p[0], 10) * 60 + parseInt(p[1], 10)
    }
    const norm = (s) =>
      (s || '')
        .toString()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9 ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    const diaIniDe = (d) => d + ' 00:00:00'
    const diaFimDe = (d) => {
      const p = d.split('-')
      const dt = new Date(Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)))
      dt.setUTCDate(dt.getUTCDate() + 1)
      return dt.toISOString().slice(0, 10) + ' 00:00:00'
    }

    // ---- 1. locais do DONO (mapa normalizado → {id, nome}) ----
    const lugares = {}
    for (let off = 0; ; off += 500) {
      const lote = $app.findRecordsByFilter('places', 'owner = {:owner}', '', 500, off, {
        owner: e.auth.id,
      })
      for (let j = 0; j < lote.length; j++) {
        lugares[norm(lote[j].getString('nome'))] = {
          id: lote[j].id,
          nome: lote[j].getString('nome'),
        }
      }
      if (lote.length < 500) break
    }

    // ---- 2. shifts do DONO na janela dos candidatos (datas RANGE) ----
    let dMin = null
    let dMax = null
    const datasOk = []
    for (let i = 0; i < candidatosIn.length; i++) {
      const d = (candidatosIn[i].data || '').toString().trim()
      if (isoOk(d)) {
        datasOk.push(d)
        if (!dMin || d < dMin) dMin = d
        if (!dMax || d > dMax) dMax = d
      }
    }
    let shiftsOwner = []
    if (dMin && dMax) {
      // janela única [dMin 00:00, dMax+1 00:00) — nada de equality por data
      shiftsOwner = $app.findRecordsByFilter(
        'shifts',
        "owner = {:owner} && data >= '" + diaIniDe(dMin) + "' && data < '" + diaFimDe(dMax) + "'",
        'data',
        500,
        0,
        { owner: e.auth.id },
      )
    }
    const porDia = {} // 'AAAA-MM-DD' → [shift, ...]
    for (let i = 0; i < shiftsOwner.length; i++) {
      const s = shiftsOwner[i]
      const d = (s.getString('data') || '').split(' ')[0].split('T')[0]
      if (!porDia[d]) porDia[d] = []
      porDia[d].push(s)
    }

    // ---- 3. classifica cada candidato (classificação do BACKEND) ----
    const itens = []
    const bloqueadosMotivo = []
    let nNovo = 0
    let nExistente = 0
    let nDivergente = 0
    let nSobreposto = 0
    let nIncompleto = 0
    let nRecorrencia = 0

    for (let i = 0; i < candidatosIn.length; i++) {
      const c = candidatosIn[i] || {}
      const localNome = (c.local || '').toString().trim()
      const data = (c.data || '').toString().trim()
      const hi = (c.hora_inicio || '').toString().trim()
      const hf = (c.hora_fim || '').toString().trim()
      const valorBruto = c.valor
      const valor = typeof valorBruto === 'number' ? valorBruto : parseFloat(valorBruto)
      const obs = (c.obs || '').toString().slice(0, 300)

      // —— anti-invenção: incompleto (campo essencial ausente) → bloqueado
      const faltando = []
      if (!localNome) faltando.push('local')
      if (!isoOk(data)) faltando.push('data')
      if (!horaOk(hi)) faltando.push('hora_inicio')
      if (!horaOk(hf)) faltando.push('hora_fim')
      if (!(valor > 0)) faltando.push('valor')
      if (faltando.length > 0) {
        nIncompleto++
        const motivo = 'Incompleto: falta ' + faltando.join(', ') + '.'
        itens.push({
          idx: i,
          classificacao: 'incompleto',
          gravavel: false,
          motivo: motivo,
          local: localNome,
          local_id: '',
          data: isoOk(data) ? data : '',
          hora_inicio: horaOk(hi) ? hi : '',
          hora_fim: horaOk(hf) ? hf : '',
          horas: null,
          valor: valor > 0 ? valor : null,
          obs: obs,
          shift_existente_id: '',
        })
        bloqueadosMotivo.push('#' + (i + 1) + ': ' + motivo)
        continue
      }

      const place = lugares[norm(localNome)]
      if (!place) {
        // ISOLAMENTO: o local informado não existe entre os locais do DONO
        // (inexistente ou pertence a outro usuário) → NUNCA sai como 'novo'
        // com local_id vazio: vira 'incompleto', BLOQUEADO da confirmação.
        nIncompleto++
        const motivo =
          'Local "' +
          localNome +
          '" não encontrado nos seus locais. Cadastre-o em Locais antes de importar.'
        itens.push({
          idx: i,
          classificacao: 'incompleto',
          gravavel: false,
          motivo: motivo,
          local: localNome,
          local_id: '',
          data: data,
          hora_inicio: hi,
          hora_fim: hf,
          horas: null,
          valor: valor,
          obs: obs,
          shift_existente_id: '',
        })
        bloqueadosMotivo.push('#' + (i + 1) + ': ' + motivo)
        continue
      }
      const diaIni = diaIniDe(data)
      const diaFim = diaFimDe(data)
      const iniMin = minDe(hi)
      let fimMin = minDe(hf)
      if (fimMin <= iniMin) fimMin += 24 * 60 // atravessa meia-noite
      const horas = Math.round(((fimMin - iniMin) / 60) * 100) / 100

      const doDia = porDia[data] || []
      const porDiaNome = (r) => {
        try {
          return $app.findRecordById('places', r.getString('place_id')).getString('nome')
        } catch (_) {
          return ''
        }
      }

      let classificacao = 'novo'
      let motivo = ''
      let shiftId = ''
      let gravavel = true

      for (let j = 0; j < doDia.length; j++) {
        const s = doDia[j]
        const sPlace = porDiaNome(s)
        if (!sPlace || norm(sPlace) !== norm(localNome)) continue
        const sHi = (s.getString('hora_inicio') || '').slice(0, 5)
        const sHf = (s.getString('hora_fim') || '').slice(0, 5)
        const sIni = minDe(sHi)
        let sFim = minDe(sHf)
        if (sFim <= sIni) sFim += 24 * 60
        const sValor = s.getFloat('valor')
        const protegido =
          !!s.getString('pago_em') ||
          !!s.getString('entry_id') ||
          !!s.getString('goal_id') ||
          !!s.getString('cedido_para')

        const mesmoIntervalo = sHi === hi && sHf === hf
        const cruza = iniMin < sFim && sIni < fimMin

        if (mesmoIntervalo) {
          if (Math.abs(sValor - valor) < 0.01) {
            // já existe idêntico — NUNCA regrava (mesmo se pago/repassado)
            classificacao = 'existente'
            motivo = protegido
              ? 'Já existe plantão idêntico (' +
                (s.getString('pago_em') ? 'pago' : 'com repasse/lançamento vinculado') +
                ') — só informação, nada alterado.'
              : 'Já existe plantão idêntico neste dia, local e horário.'
            shiftId = s.id
            gravavel = false
          } else if (classificacao !== 'existente') {
            if (protegido) {
              // plantão pago/repassado NUNCA vira alteração proposta
              classificacao = 'existente'
              motivo =
                'Já existe plantão pago ou com repasse neste horário com valor diferente ' +
                '(R$ ' +
                sValor.toFixed(2) +
                '). Por proteção, nada é alterado — confira na tela de Plantões.'
              shiftId = s.id
              gravavel = false
            } else {
              classificacao = 'divergente'
              motivo =
                'Já existe plantão neste dia/local/horário com valor R$ ' +
                sValor.toFixed(2) +
                ' (diferente de R$ ' +
                valor.toFixed(2) +
                '). Revise antes de gravar.'
              shiftId = s.id
              gravavel = false // desmarcado por padrão no app
            }
          }
          break
        }
        if (cruza && classificacao !== 'existente') {
          classificacao = 'sobreposto'
          motivo =
            'Horário cruza com plantão existente (' +
            sHi +
            '–' +
            sHf +
            (protegido ? ', pago ou com repasse' : '') +
            '). Resolva a sobreposição antes de gravar.'
          shiftId = s.id
          gravavel = false
        }
      }

      if (classificacao === 'novo') {
        nNovo++
        motivo = 'Sem conflito: não há plantão seu neste dia e local.'
      } else if (classificacao === 'existente') {
        nExistente++
      } else if (classificacao === 'divergente') {
        nDivergente++
        bloqueadosMotivo.push('#' + (i + 1) + ': divergente — desmarcado por padrão.')
      } else if (classificacao === 'sobreposto') {
        nSobreposto++
        bloqueadosMotivo.push('#' + (i + 1) + ': sobreposto com plantão existente.')
      }
      itens.push({
        idx: i,
        classificacao: classificacao,
        gravavel: gravavel && classificacao === 'novo',
        motivo: motivo,
        local: place ? place.nome : localNome,
        local_id: place ? place.id : '',
        data: data,
        hora_inicio: hi,
        hora_fim: hf,
        horas: horas,
        valor: valor,
        obs: obs,
        shift_existente_id: shiftId,
      })
    }

    // ---- 4. possível recorrência: ≥3 candidatos, mesmo local+dia semana+hora ----
    const grupos = {}
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      if (!it.data || !it.hora_inicio) continue
      const p = it.data.split('-')
      const dow = new Date(
        Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)),
      ).getUTCDay()
      const chave = it.local_id + '|' + dow + '|' + it.hora_inicio
      if (!grupos[chave]) grupos[chave] = []
      grupos[chave].push(it.idx)
    }
    const chaves = Object.keys(grupos)
    for (let c = 0; c < chaves.length; c++) {
      const chave = chaves[c]
      if (grupos[chave].length >= 3) {
        for (let k = 0; k < grupos[chave].length; k++) {
          for (let m = 0; m < itens.length; m++) {
            const it = itens[m]
            if (it.idx !== grupos[chave][k]) continue
            if (it.classificacao === 'novo') {
              it.classificacao = 'possivel_recorrencia'
              it.gravavel = true
              it.motivo =
                'Possível recorrência: ' +
                grupos[chave].length +
                ' plantões iguais neste local, dia da semana e horário.'
              nNovo--
              nRecorrencia++
            }
            break
          }
        }
      }
    }

    // ---- 5. proposta persistida (contrato da confirmação) ----
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
    let suf = ''
    for (let i = 0; i < 12; i++) suf += abc.charAt(Math.floor(Math.random() * abc.length))
    const codigo = 'gp_' + suf
    const validaIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    const docRef = (body.doc_ref || '').toString().slice(0, 300).trim()

    const gravaveis = itens.filter((x) => x.gravavel)
    const dados = {
      op: 'importar',
      candidatos_total: candidatosIn.length,
      resumo: {
        novo: nNovo,
        existente: nExistente,
        divergente: nDivergente,
        sobreposto: nSobreposto,
        possivel_recorrencia: nRecorrencia,
        incompleto: nIncompleto,
        gravaveis: gravaveis.length,
      },
      doc_ref: docRef,
      itens: itens,
    }

    const proposta = new Record($app.findCollectionByNameOrId('galeno_propostas'))
    proposta.set('owner', e.auth.id)
    proposta.set('codigo', codigo)
    proposta.set('tipo', 'plantoes_importacao')
    proposta.set('estado', 'ativa')
    proposta.set('dados_json', JSON.stringify(dados))
    proposta.set('chave_dedup', 'imp|' + e.auth.id + '|' + codigo)
    proposta.set('valida_ate', validaIso)
    proposta.set('executada', false)
    proposta.set('criado_via', 'galeno_operacional')
    $app.save(proposta)

    return e.json(200, {
      previa: dados,
      proposta: {
        id: proposta.id,
        codigo: codigo,
        valida_ate: validaIso.slice(0, 16),
        repetida: false,
        estado: 'ativa',
      },
      executado: false,
    })
  },
  $apis.requireAuth(),
)

// ---------- CONFIRMAR importação (TRANSAÇÃO; revalida item a item) ----------
// Contrato (idêntico ao padrão O1/O2): dono, tipo, estado ativa, validade,
// código; dentro da transação revalida CADA item selecionado contra o estado
// ATUAL do banco (anti-concorrência), NUNCA grava item classificado
// existente/divergente/sobreposto/incompleto, NUNCA apaga nada, e marca a
// proposta confirmada (2ª chamada = repetido, sem regravar → idempotência).
routerAdd(
  'POST',
  '/backend/v1/galeno-ia/confirmar-importacao-plantoes',
  (e) => {
    if (!e.auth || !e.auth.id) throw new UnauthorizedError('Usuário não autenticado')
    const body = e.requestInfo().body || {}
    const propostaId = (body.proposta_id || '').toString().trim()
    const codigo = (body.codigo || '').toString().trim()
    const selecionados = Array.isArray(body.selecionados) ? body.selecionados : []
    if (!propostaId) throw new BadRequestError('proposta_id é obrigatório')
    if (!codigo) throw new BadRequestError('Código de confirmação obrigatório')
    if (selecionados.length === 0) {
      throw new BadRequestError('Nenhum plantão selecionado para confirmar.')
    }

    let proposta
    try {
      proposta = $app.findRecordById('galeno_propostas', propostaId)
    } catch (_) {
      throw new NotFoundError('Proposta não encontrada')
    }
    if (proposta.getString('owner') !== e.auth.id) {
      throw new NotFoundError('Proposta não encontrada')
    }
    if (proposta.getString('tipo') !== 'plantoes_importacao') {
      throw new BadRequestError('Tipo de proposta desconhecido')
    }

    if (proposta.getString('estado') === 'confirmada' || proposta.getBool('executada')) {
      const dj = JSON.parse(proposta.getString('dados_json') || '{}')
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta proposta já foi confirmada antes — nada foi duplicado.',
        shift_ids: (dj.shift_ids_criados || []).slice(0, 120),
        criados: (dj.shift_ids_criados || []).length,
        proposta: { id: proposta.id, estado: 'confirmada' },
      })
    }
    const estado = proposta.getString('estado')
    if (estado === 'cancelada') {
      throw new BadRequestError('Esta proposta foi cancelada e não pode ser confirmada.')
    }
    if (estado === 'expirada') {
      throw new BadRequestError('Esta proposta expirou. Peça uma nova importação ao Galeno IA.')
    }
    if (estado !== 'ativa') {
      throw new BadRequestError('Proposta não está ativa (estado: ' + estado + ').')
    }
    const vence = Date.parse(proposta.getString('valida_ate').trim().replace(' ', 'T'))
    if (!Number.isFinite(vence) || vence <= Date.now()) {
      try {
        proposta.set('estado', 'expirada')
        $app.save(proposta)
      } catch (_) {}
      throw new BadRequestError('Esta proposta expirou. Peça uma nova importação ao Galeno IA.')
    }
    if (codigo !== proposta.getString('codigo')) {
      throw new ForbiddenError('Código de confirmação inválido para esta proposta.')
    }

    let dados = {}
    try {
      const bruto = proposta.getString('dados_json') || ''
      dados = bruto ? JSON.parse(bruto) : {}
    } catch (_) {
      dados = {}
    }
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) dados = {}
    const itens = Array.isArray(dados.itens) ? dados.itens : []
    if (itens.length === 0) throw new BadRequestError('Proposta sem itens de importação.')

    const idxSel = {}
    for (let i = 0; i < selecionados.length; i++) {
      const n = parseInt(selecionados[i], 10)
      if (!isNaN(n)) idxSel[n] = true
    }

    // nenhum item BLOQUEADO pode passar na confirmação (anti-burla do corpo)
    const gravaveisSel = []
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i]
      if (!idxSel[it.idx]) continue
      if (
        !it.gravavel ||
        (it.classificacao !== 'novo' && it.classificacao !== 'possivel_recorrencia')
      ) {
        throw new BadRequestError(
          'Item #' +
            (it.idx + 1) +
            ' (' +
            it.classificacao +
            ') não pode ser confirmado: ' +
            (it.motivo || 'bloqueado.'),
        )
      }
      gravaveisSel.push(it)
    }
    if (gravaveisSel.length === 0) {
      throw new BadRequestError('Nenhum item gravável foi selecionado.')
    }

    let resultado = null
    $app.runInTransaction((txApp) => {
      let p2
      try {
        p2 = txApp.findRecordById('galeno_propostas', propostaId)
      } catch (_) {
        throw new BadRequestError('Proposta não encontrada')
      }
      if (p2.getString('estado') === 'confirmada' || p2.getBool('executada')) {
        let idsAnteriores = []
        try {
          idsAnteriores = JSON.parse(p2.getString('dados_json') || '{}').shift_ids_criados || []
        } catch (_) {
          idsAnteriores = []
        }
        resultado = { repetido: true, shift_ids: idsAnteriores }
        return
      }
      if (p2.getString('estado') !== 'ativa') {
        throw new BadRequestError('Esta proposta não está mais ativa.')
      }

      const shiftsCol = txApp.findCollectionByNameOrId('shifts')
      const criados = []
      const detalhes = []

      for (let i = 0; i < gravaveisSel.length; i++) {
        const it = gravaveisSel[i]

        // —— revalidação contra o estado ATUAL do banco (anti-concorrência) ——
        const diaIni = it.data + ' 00:00:00'
        const diaFim = (function (d) {
          const p = d.split('-')
          const dt = new Date(
            Date.UTC(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)),
          )
          dt.setUTCDate(dt.getUTCDate() + 1)
          return dt.toISOString().slice(0, 10) + ' 00:00:00'
        })(it.data)
        let doDia = []
        try {
          doDia = txApp.findRecordsByFilter(
            'shifts',
            "owner = {:owner} && data >= '" + diaIni + "' && data < '" + diaFim + "'",
            '',
            200,
            0,
            { owner: e.auth.id },
          )
        } catch (_) {
          doDia = []
        }
        for (let j = 0; j < doDia.length; j++) {
          const s = doDia[j]
          let nomeS = ''
          try {
            nomeS = txApp.findRecordById('places', s.getString('place_id')).getString('nome')
          } catch (_) {
            nomeS = ''
          }
          if (!nomeS) continue
          // ISOLAMENTO revalidado: um item sem local_id próprio (não resolvido
          // na prévia) NUNCA passa pela confirmação — deve ser BLOQUEADO.
          if (!it.local_id) {
            throw new BadRequestError(
              'Item #' +
                (it.idx + 1) +
                ' tem local não resolvido (não está nos seus locais). Nada foi gravado.',
            )
          }
          // o place deve pertencer ao DONO (isolamento revalidado aqui)
          let pDonoOk = false
          try {
            pDonoOk = txApp.findRecordById('places', it.local_id).getString('owner') === e.auth.id
          } catch (_) {
            pDonoOk = false
          }
          if (!pDonoOk) {
            throw new BadRequestError(
              'Item #' +
                (it.idx + 1) +
                ' usa um local que não é seu (outro usuário). Nada foi gravado.',
            )
          }
          if (nomeS.toLowerCase().trim() !== it.local.toLowerCase().trim()) continue
          const sHi = (s.getString('hora_inicio') || '').slice(0, 5)
          const sHf = (s.getString('hora_fim') || '').slice(0, 5)
          const minDe = (x) => {
            const p = x.split(':')
            return parseInt(p[0], 10) * 60 + parseInt(p[1], 10)
          }
          let iniMin = minDe(it.hora_inicio)
          let fimMin = minDe(it.hora_fim)
          if (fimMin <= iniMin) fimMin += 24 * 60
          let sIni = minDe(sHi)
          let sFim = minDe(sHf)
          if (sFim <= sIni) sFim += 24 * 60
          const mesmoIntervalo = sHi === it.hora_inicio && sHf === it.hora_fim
          const cruza = iniMin < sFim && sIni < fimMin
          const sValor = s.getFloat('valor')

          if (mesmoIntervalo && Math.abs(sValor - it.valor) < 0.01) {
            // virou duplicata entre a prévia e agora → rejeita TUDO
            throw new BadRequestError(
              'O plantão #' + (it.idx + 1) + ' já existe no banco (nada foi gravado).',
            )
          }
          if (cruza && s.getString('pago_em')) {
            throw new BadRequestError(
              'O plantão #' +
                (it.idx + 1) +
                ' cruza com um plantão PAGO criado depois da prévia. Nada foi gravado.',
            )
          }
        }

        // —— grava o shift do DONO ——
        const novo = new Record(shiftsCol)
        novo.set('owner', e.auth.id)
        novo.set('place_id', it.local_id)
        novo.set('data', it.data)
        novo.set('hora_inicio', it.hora_inicio)
        novo.set('hora_fim', it.hora_fim)
        novo.set('horas', it.horas)
        novo.set('valor', it.valor)
        novo.set(
          'obs',
          it.obs
            ? it.obs + ' — Importado via Galeno IA (proposta ' + p2.getString('codigo') + ')'
            : 'Importado via Galeno IA (proposta ' + p2.getString('codigo') + ')',
        )
        novo.set('status', 'agendado')
        txApp.save(novo) // roda os hooks de antidup/status do próprio shifts
        criados.push(novo.id)
        detalhes.push({ idx: it.idx, shift_id: novo.id })
      }

      p2.set('estado', 'confirmada')
      p2.set('executada', true)
      p2.set('executada_em', new Date().toISOString())
      p2.set(
        'dados_json',
        JSON.stringify(
          Object.assign({}, dados, {
            selecionados_idx: gravaveisSel.map((x) => x.idx),
            shift_ids_criados: criados,
          }),
        ),
      )
      txApp.save(p2)
      resultado = { repetido: false, shift_ids: criados, detalhes: detalhes }
    })

    if (resultado && resultado.repetido) {
      return e.json(200, {
        success: true,
        repetido: true,
        message: 'Esta proposta já foi confirmada antes — nada foi duplicado.',
        shift_ids: resultado.shift_ids || [],
        criados: (resultado.shift_ids || []).length,
        proposta: { id: propostaId, estado: 'confirmada' },
      })
    }
    return e.json(200, {
      success: true,
      repetido: false,
      message:
        'Importação confirmada: ' +
        (resultado ? resultado.shift_ids.length : 0) +
        ' plantão(ões) gravado(s).',
      shift_ids: resultado ? resultado.shift_ids : [],
      criados: resultado ? resultado.shift_ids.length : 0,
      detalhes: resultado ? resultado.detalhes : [],
      proposta: { id: propostaId, estado: 'confirmada' },
    })
  },
  $apis.requireAuth(),
)
