// Importador inteligente de escalas — Fase 2 (v0.0.59) / PDF espacial v0.0.160
//
// POST /backend/v1/imports
//   multipart/form-data: campo "arquivo" (PDF, XLSX, CSV, JPG, PNG, WEBP)
//   Autenticado por token do usuário (e.auth). Server-side apenas:
//     1. valida tipo e tamanho (PDF 25 MB, XLSX 15 MB, CSV 5 MB, imagem 10 MB)
//     2. guarda o arquivo no storage do PocketBase (import_jobs.arquivo)
//     3. extrai texto de forma DETERMINÍSTICA: CSV próprio, XLSX via varredura
//        ZIP + DecompressionStream + XML mínimo + sharedStrings, PDF via
//        PARSE ESPACIAL (Tm/Td com coordenadas → grade semanal AmplusMed:
//        horários na 1ª coluna, hospitais nas células, datas nos cabeçalhos);
//        imagens → aviso explícito "depende de integração futura de IA"
//        (sem OCR).
//     4. cria o import_jobs + import_rows (uma linha por ocorrência) com
//        dados brutos para a prévia revisável no cliente
//     5. nunca grava nada em shifts/entries — extração e interpretação apenas
//
// DELETE /backend/v1/imports/{id}
//   Cancelamento: marca status 'cancelado' e apaga o arquivo e as linhas
//   (direito ao esquecimento imediato).
//
// Privacidade: isolamento total por owner (regras das coleções + checagem no
// hook), nada do conteúdo do documento vai para os logs (só tamanhos e
// contagens), arquivo retido 7 dias (retencao_ate) e apagável a qualquer
// momento pelo dono.
//
// Nota JSVM (comprovada neste projeto): cada handler roda em contexto
// isolado — nem globalThis definido fora do callback, nem require() entre
// arquivos de hooks ("Invalid module"), nem FUNÇÕES declaradas no topo do
// próprio arquivo são visíveis dentro do callback (lint de deploy v0.0.138).
// Mecanismo único garantido: TODAS as funções de extração vivem DENTRO do
// corpo do callback da rota (inlining), copiadas 1:1 de
// importacoes_pdf_espacial.js (parser espacial v0.0.160) e
// importacoes_parser.js (CSV/XLSX) — sem alteração de lógica ou regras.

routerAdd('POST', '/backend/v1/imports', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')

  const ownerId = auth.id

  // ================================================ funções de extração (inline)
  // Copiadas de pocketbase/hooks/importacoes_parser.js sem alteração — devem
  // viver dentro do callback por causa do escopo isolado da JSVM.

  function glnDecodeUtf8(bytes) {
    // Decodificador UTF-8 manual (o JSVM não tem TextDecoder garantido).
    let out = ''
    let i = 0
    while (i < bytes.length) {
      const b = bytes[i]
      if (b < 0x80) {
        out += String.fromCharCode(b)
        i++
      } else if (b >= 0xc2 && b <= 0xdf && i + 1 < bytes.length) {
        out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f))
        i += 2
      } else if (b >= 0xe0 && b <= 0xef && i + 2 < bytes.length) {
        out += String.fromCharCode(
          ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
        )
        i += 3
      } else if (b >= 0xf0 && b <= 0xf4 && i + 3 < bytes.length) {
        const cp =
          ((b & 0x07) << 18) |
          ((bytes[i + 1] & 0x3f) << 12) |
          ((bytes[i + 2] & 0x3f) << 6) |
          (bytes[i + 3] & 0x3f)
        const v = cp - 0x10000
        out += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff))
        i += 4
      } else {
        out += '\uFFFD'
        i++
      }
    }
    // BOM
    return out.charCodeAt(0) === 0xfeff ? out.slice(1) : out
  }

  // Parser de CSV: detecta separador pela primeira linha de dados, respeita
  // aspas ("") e acentos UTF-8. Retorna matriz de linhas x células.
  function glnParseCsv(texto) {
    const matriz = []
    const linhasBrutas = texto.split(/\r\n|\n|\r/)
    // detecta separador dominante fora de aspas na primeira linha com ;
    let sep = ','
    for (const l of linhasBrutas) {
      if (l.indexOf(';') >= 0) {
        sep = ';'
        break
      }
      if (l.indexOf(',') >= 0) break
    }
    for (const linha of linhasBrutas) {
      if (!linha || !linha.trim()) continue
      const cells = []
      let cur = ''
      let inQ = false
      for (let i = 0; i < linha.length; i++) {
        const ch = linha[i]
        if (ch === '"') {
          if (inQ && linha[i + 1] === '"') {
            cur += '"'
            i++
          } else inQ = !inQ
        } else if (ch === sep && !inQ) {
          cells.push(cur)
          cur = ''
        } else {
          cur += ch
        }
      }
      cells.push(cur)
      matriz.push(cells.map((c) => c.trim()))
    }
    return matriz
  }

  // A partir da matriz CSV/grade, monta as linhas brutas (sinônimos de colunas).
  function glnMatrizParaLinhas(matriz) {
    const linhasExtraidas = []
    let headerIdx = -1
    for (let i = 0; i < matriz.length; i++) {
      const joined = (matriz[i] || []).join(' ').toLowerCase()
      if (
        joined.includes('data') &&
        (joined.includes('hora') || joined.includes('início') || joined.includes('inicio'))
      ) {
        headerIdx = i
        break
      }
    }
    const header = headerIdx >= 0 ? matriz[headerIdx] : null
    const startRow = headerIdx >= 0 ? headerIdx + 1 : 0
    const findIdx = (keys) => {
      if (!header) return -1
      for (let ci = 0; ci < header.length; ci++) {
        const h = (header[ci] || '').toLowerCase()
        for (const k of keys) {
          if (h.includes(k)) return ci
        }
      }
      return -1
    }
    const ix = {
      data: findIdx(['data', 'dia']),
      local: findIdx(['local', 'unidade', 'hospital', 'setor']),
      setor: findIdx(['setor', 'especialidade', 'ala']),
      inicio: findIdx(['início', 'inicio', 'entrada', 'de ']),
      fim: findIdx(['fim', 'saída', 'saida', 'até', 'ate']),
      valor: findIdx(['valor', 'r$', 'pagamento']),
      medico: findIdx(['médico', 'medico', 'nome', 'profissional', 'dr']),
      obs: findIdx(['obs', 'observa', 'nota']),
      tipo: findIdx(['tipo', 'turno', 'período', 'periodo']),
    }
    for (let ri = startRow; ri < matriz.length; ri++) {
      const row = matriz[ri]
      const raw = { linha: ri + 1 }
      if (ix.data >= 0 && row[ix.data]) raw.data = row[ix.data]
      if (ix.local >= 0 && row[ix.local]) raw.local = row[ix.local]
      if (ix.setor >= 0 && row[ix.setor]) raw.setor = row[ix.setor]
      if (ix.inicio >= 0 && row[ix.inicio]) raw.hora_inicio = row[ix.inicio]
      if (ix.fim >= 0 && row[ix.fim]) raw.hora_fim = row[ix.fim]
      if (ix.valor >= 0 && row[ix.valor]) raw.valor = row[ix.valor]
      if (ix.medico >= 0 && row[ix.medico]) raw.medico = row[ix.medico]
      if (ix.obs >= 0 && row[ix.obs]) raw.obs = row[ix.obs]
      if (ix.tipo >= 0 && row[ix.tipo]) raw.turno = row[ix.tipo]
      const temAlgo = Object.keys(raw).some((k) => k !== 'linha')
      if (temAlgo) linhasExtraidas.push(raw)
    }
    return { linhas: linhasExtraidas, comCabecalho: headerIdx >= 0 }
  }

  // Parser XML mínimo: extrai pares tag/texto na ordem do documento.
  function glnXmlTextos(xml, tag) {
    const re = new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'g')
    const out = []
    let m
    while ((m = re.exec(xml)) !== null) out.push(m[1])
    return out
  }

  // XLSX: varre o ZIP (local file headers), infllina com DecompressionStream e
  // extrai células. Retorna { linhas: [{aba, linha, coluna, valor}], avisos }.
  function glnExtrairXlsx(bytes) {
    const avisos = []
    const linhasExtraidas = []
    const sig = [0x50, 0x4b, 0x03, 0x04]
    if (
      bytes.length < 30 ||
      bytes[0] !== sig[0] ||
      bytes[1] !== sig[1] ||
      bytes[2] !== sig[2] ||
      bytes[3] !== sig[3]
    ) {
      throw new Error('Arquivo .xlsx não é um pacote válido (assinatura ZIP ausente).')
    }
    const entries = []
    let pos = 0
    while (pos + 30 < bytes.length) {
      if (
        bytes[pos] === 0x50 &&
        bytes[pos + 1] === 0x4b &&
        bytes[pos + 2] === 0x03 &&
        bytes[pos + 3] === 0x04
      ) {
        const method = bytes[pos + 8] | (bytes[pos + 9] << 8)
        const compSize =
          bytes[pos + 18] |
          (bytes[pos + 19] << 8) |
          (bytes[pos + 20] << 16) |
          (bytes[pos + 21] << 24)
        const nameLen = bytes[pos + 26] | (bytes[pos + 27] << 8)
        const extraLen = bytes[pos + 28] | (bytes[pos + 29] << 8)
        const nameStart = pos + 30
        let name = ''
        for (let i = 0; i < nameLen; i++) name += String.fromCharCode(bytes[nameStart + i])
        const dataStart = nameStart + nameLen + extraLen
        entries.push({ name: name, method: method, start: dataStart, compSize: compSize })
        pos = dataStart + compSize
        if (compSize === 0) pos = pos + 1
      } else {
        pos++
      }
    }
    const alvo = {}
    for (const en of entries) {
      if (en.name.indexOf('xl/worksheets/sheet') === 0) alvo[en.name] = en
      else if (en.name === 'xl/sharedStrings.xml') alvo[en.name] = en
      else if (en.name === 'xl/workbook.xml') alvo[en.name] = en
    }
    if (Object.keys(alvo).length === 0) {
      throw new Error('XLSX sem planilhas reconhecíveis (esperava xl/worksheets/*.xml).')
    }
    const inflar = (en) => {
      const fatia = bytes.slice(en.start, en.start + en.compSize)
      if (en.method === 0) return fatia
      try {
        const ds = new DecompressionStream('deflate-raw')
        const writer = ds.writable.getWriter()
        writer.write(fatia)
        writer.close()
        const reader = ds.readable.getReader()
        let out = new Uint8Array(0)
        for (;;) {
          const r = reader.read()
          if (r.done) break
          const novo = new Uint8Array(out.length + r.value.length)
          novo.set(out)
          novo.set(r.value, out.length)
          out = novo
        }
        return out
      } catch (err) {
        return null
      }
    }
    // sharedStrings
    let shared = []
    const ssEntry = alvo['xl/sharedStrings.xml']
    if (ssEntry) {
      const raw = inflar(ssEntry)
      if (raw) {
        const xml = glnDecodeUtf8(raw)
        const reSi = /<si>([\s\S]*?)<\/si>/g
        let mSi
        while ((mSi = reSi.exec(xml)) !== null) {
          const si = mSi[1]
          let txt = ''
          const reT = /<t[^>]*>([\s\S]*?)<\/t>/g
          let mT
          while ((mT = reT.exec(si)) !== null) txt += mT[1]
          shared.push(txt)
        }
      }
    }
    const sheetNames = Object.keys(alvo)
      .filter((n) => n.indexOf('xl/worksheets/sheet') === 0)
      .sort()
    for (const sn of sheetNames) {
      const raw = inflar(alvo[sn])
      if (!raw) {
        avisos.push('Planilha ' + sn + ' não pôde ser lida (compressão não suportada nesta fase).')
        continue
      }
      const xml = glnDecodeUtf8(raw)
      const aba = sn.replace('xl/worksheets/', '').replace('.xml', '')
      const reRow = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g
      let mRow
      while ((mRow = reRow.exec(xml)) !== null) {
        const rowIdx = Number(mRow[1])
        const rowXml = mRow[2]
        const reCell = /<c\s+([^>]*?)\/?>(?:([\s\S]*?)<\/c>)?/g
        let mCell
        while ((mCell = reCell.exec(rowXml)) !== null) {
          const attrs = mCell[1]
          const inner = mCell[2] || ''
          const refM = attrs.match(/r="([A-Z]+\d+)"/)
          const tM = attrs.match(/t="([a-z]+)"/)
          if (!refM) continue
          const vM = inner.match(/<v>([\s\S]*?)<\/v>/)
          let valor = null
          if (vM) {
            valor = vM[1]
            if (tM && tM[1] === 's') {
              const idx = Number(valor)
              if (shared[idx] !== undefined) valor = shared[idx]
            }
          }
          if (valor === null) continue
          const colLetters = refM[1].replace(/[0-9]/g, '')
          linhasExtraidas.push({ aba: aba, linha: rowIdx, coluna: colLetters, valor: valor.trim() })
        }
      }
    }
    if (linhasExtraidas.length === 0) {
      throw new Error('XLSX lido mas nenhuma célula com valor foi encontrada.')
    }
    return { linhas: linhasExtraidas, avisos: avisos }
  }

  // ==========================================================
  // PDF ESPACIAL (v0.0.160) — INLINED 1:1 de importacoes_pdf_espacial.js
  // (a JSVM não aceita require() entre hooks; NENHUMA linha de lógica mudou).
  // ==========================================================

  // Meses aceitos no cabeçalho (chaves sem acento após normalizar).
  const GLN_PDF_MESES = {
    janeiro: 1,
    fevereiro: 2,
    marco: 3,
    março: 3,
    abril: 4,
    maio: 5,
    junho: 6,
    julho: 7,
    agosto: 8,
    setembro: 9,
    outubro: 10,
    novembro: 11,
    dezembro: 12,
  }

  // Ordem dos dias da semana como aparecem no cabeçalho (Dom, Seg, ... Sáb).
  const GLN_PDF_DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']

  function glnPdfGradeNormalizar(s) {
    const r = (s || '').toLowerCase()
    let out = ''
    const map = {
      á: 'a',
      à: 'a',
      â: 'a',
      ã: 'a',
      é: 'e',
      ê: 'e',
      í: 'i',
      ó: 'o',
      ô: 'o',
      õ: 'o',
      ú: 'u',
      ç: 'c',
      ü: 'u',
    }
    for (let i = 0; i < r.length; i++) {
      const ch = r.charAt(i)
      out += map[ch] !== undefined ? map[ch] : ch
    }
    return out
  }

  // Decodificador UTF-8 manual (JSVM não tem TextDecoder garantido).
  function glnPdfGradeDecodeUtf8(bytes) {
    let out = ''
    let i = 0
    while (i < bytes.length) {
      const b = bytes[i]
      if (b < 0x80) {
        out += String.fromCharCode(b)
        i++
      } else if (b >= 0xc2 && b <= 0xdf && i + 1 < bytes.length) {
        out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f))
        i += 2
      } else if (b >= 0xe0 && b <= 0xef && i + 2 < bytes.length) {
        out += String.fromCharCode(
          ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
        )
        i += 3
      } else if (b >= 0xf0 && b <= 0xf4 && i + 3 < bytes.length) {
        const cp =
          ((b & 0x07) << 18) |
          ((bytes[i + 1] & 0x3f) << 12) |
          ((bytes[i + 2] & 0x3f) << 6) |
          (bytes[i + 3] & 0x3f)
        const v = cp - 0x10000
        out += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff))
        i += 4
      } else {
        out += '\uFFFD'
        i++
      }
    }
    return out.charCodeAt(0) === 0xfeff ? out.slice(1) : out
  }

  // Escolhe a decodificação que rende mais texto PDF plausível.
  function glnPdfGradeEscolherTexto(bytes) {
    let ascii = true
    for (let i = 0; i < bytes.length && i < 8192; i++) {
      if (bytes[i] >= 0x80) {
        ascii = false
        break
      }
    }
    if (ascii) return glnPdfGradeDecodeUtf8(bytes)
    const utf8 = glnPdfGradeDecodeUtf8(bytes)
    // Fallback latin1: mantém acentos de PDFs antigos (WinAnsiEncoding).
    let latin = ''
    for (let i = 0; i < bytes.length; i++) latin += String.fromCharCode(bytes[i])
    const placar = (t) => t.length - (t.match(/\uFFFD/g) || []).length * 1000
    return placar(utf8) >= placar(latin) ? utf8 : latin
  }

  function glnPdfGradeTextoDe(frag) {
    const reStr = /\((?:\\.|[^\\)])*\)/g
    let mStr
    let linha = ''
    while ((mStr = reStr.exec(frag)) !== null) {
      let s = mStr[0].slice(1, -1)
      s = s.replace(/\\n/g, ' ').replace(/\\r/g, ' ').replace(/\\t/g, ' ')
      s = s.replace(/\\([()\\])/g, '$1')
      linha += s
    }
    // Octal em strings PDF (\104\151...) — usado por alguns geradores.
    linha = linha.replace(/\\([0-7]{1,3})/g, function (_, oct) {
      return String.fromCharCode(parseInt(oct, 8))
    })
    return linha.trim()
  }

  // Varre o stream de conteúdo coletando {x, y, texto} de cada fragmento.
  function glnPdfGradeColetarFragmentos(texto, fragmentos) {
    let xAtual = -1
    let yAtual = -1
    let idx = 0
    const len = texto.length
    while (idx < len) {
      const proxTm = texto.indexOf('Tm', idx)
      const proxTd = texto.indexOf('Td', idx)
      const proxTdUp = texto.indexOf('TD', idx)
      const proxTj = texto.indexOf('Tj', idx)
      const proxTJ = texto.indexOf('TJ', idx)
      const proxTst = texto.indexOf('T*', idx)
      const candidatos = []
      if (proxTm >= 0) candidatos.push({ op: 'Tm', at: proxTm })
      if (proxTd >= 0) candidatos.push({ op: 'Td', at: proxTd })
      if (proxTdUp >= 0) candidatos.push({ op: 'TD', at: proxTdUp })
      if (proxTst >= 0) candidatos.push({ op: 'T*', at: proxTst })
      const alvoTexto = proxTj >= 0 && (proxTJ < 0 || proxTj < proxTJ) ? proxTj : proxTJ
      let alvo = null
      for (let c = 0; c < candidatos.length; c++) {
        if (candidatos[c].at >= 0 && (alvo === null || candidatos[c].at < alvo.at)) {
          if (alvoTexto < 0 || candidatos[c].at < alvoTexto) alvo = candidatos[c]
        }
      }
      const proximoOp = alvo ? alvo.at : -1
      const proximoTexto = alvoTexto
      if (proximoTexto < 0 && proximoOp < 0) break
      if (proximoTexto >= 0 && (proximoOp < 0 || proximoTexto < proximoOp)) {
        const fimTj = proximoTexto + 2
        const ini = Math.max(0, proximoTexto - 4000)
        const trecho = texto.slice(ini, fimTj)
        const reUlt = /\((?:\\.|[^\\)])*\)\s*Tj|\[[\s\S]{0,4000}?\]\s*TJ/g
        let mUlt = null
        let mScan
        while ((mScan = reUlt.exec(trecho)) !== null) mUlt = mScan
        if (mUlt) {
          const fragTxt = glnPdfGradeTextoDe(mUlt[0])
          if (fragTxt) {
            fragmentos.push({
              x: xAtual >= 0 ? xAtual : 0,
              y: yAtual >= 0 ? yAtual : 0,
              texto: fragTxt,
            })
          }
        }
        idx = fimTj
        continue
      }
      if (proximoOp >= 0) {
        let iniNum = proximoOp
        while (iniNum > 0 && /[\d.\-]/.test(texto.charAt(iniNum - 1))) iniNum--
        const nums = texto.slice(iniNum, proximoOp).trim()
        const partes = nums.match(/-?\d+(?:\.\d+)?/g) || []
        if (alvo.op === 'Tm') {
          if (partes.length >= 6) {
            xAtual = parseFloat(partes[4])
            yAtual = parseFloat(partes[5])
          }
        } else if (alvo.op === 'Td' || alvo.op === 'TD') {
          if (partes.length >= 2) {
            const dx = parseFloat(partes[0])
            const dy = parseFloat(partes[1])
            xAtual = xAtual >= 0 ? xAtual + dx : dx
            yAtual = yAtual >= 0 ? yAtual + dy : dy
          }
        } else if (alvo.op === 'T*') {
          yAtual = yAtual >= 0 ? yAtual - 12 : yAtual
        }
        idx = proximoOp + 2
        continue
      }
      break
    }
  }

  // Rodapé/cabeçalho administrativo: totais, paginação, emissão — nunca ocorrência.
  function glnPdfGradeEhRuido(nm) {
    if (!nm) return true
    if (nm.indexOf('total') === 0 || nm.indexOf('pagina') === 0 || nm.indexOf('page') === 0) {
      return true
    }
    if (nm.indexOf('assinatura') >= 0) return true
    if (nm.indexOf('emitido') >= 0 || nm.indexOf('gerado') >= 0) return true
    if (nm.indexOf('observac') >= 0) return true
    if (nm.indexOf('legenda') >= 0 || nm.indexOf('convencao') >= 0) return true
    if (nm.indexOf('amplusmed') >= 0 || nm.indexOf('cooperclim') >= 0) return true
    if (nm.indexOf('escala') >= 0 && nm.indexOf('medica') >= 0) return true
    return false
  }

  // Agrupa fragmentos por proximidade Y em linhas visuais.
  function glnPdfGradeLinhasVisuais(fragmentos) {
    const ordenados = fragmentos.slice().sort(function (a, b) {
      if (Math.abs(a.y - b.y) > 3) return b.y - a.y // PDF: y cresce para cima
      return a.x - b.x
    })
    const linhasVisuais = []
    let atual = null
    for (let i = 0; i < ordenados.length; i++) {
      const f = ordenados[i]
      if (!atual || Math.abs(atual.y - f.y) > 3) {
        atual = { y: f.y, celulas: [] }
        linhasVisuais.push(atual)
      }
      atual.celulas.push(f)
    }
    for (let j = 0; j < linhasVisuais.length; j++) {
      linhasVisuais[j].celulas.sort(function (a, b) {
        return a.x - b.x
      })
      linhasVisuais[j].texto = linhasVisuais[j].celulas
        .map(function (c) {
          return c.texto
        })
        .join(' ')
    }
    return linhasVisuais
  }

  // Concatena fragmentos próximos na MESMA linha visual em células lógicas
  // (ex.: "Hospital São Lucas" pode vir em 2–3 fragmentos lado a lado).
  // Fragmentos com x distantes entre si (> ~6 unidades) viram células novas.
  function glnPdfGradeLerCelulas(lv) {
    const celulas = []
    let cur = null
    for (let i = 0; i < lv.celulas.length; i++) {
      const f = lv.celulas[i]
      if (!cur || f.x - cur.fimX > 6) {
        cur = { x: f.x, fimX: f.x + f.texto.length, texto: f.texto }
        celulas.push(cur)
      } else {
        cur.texto += ' ' + f.texto
        cur.fimX = f.x + f.texto.length
      }
    }
    return celulas
  }

  // Detecta o intervalo de horário da 1ª coluna: "07:00 - 19:00" (ou "07:00–19:00").
  function glnPdfGradeHorario(s) {
    const m = (s || '').match(/(\d{1,2}:\d{2})\s*(?:[–\-—]|a|as|às|ate|até)\s*(\d{1,2}:\d{2})/i)
    if (!m) return null
    return { inicio: m[1], fim: m[2] }
  }

  // Soma N dias à data ISO (o eixo de dias da semana avança 1 por coluna).
  function glnPdfGradeSomaDias(dataIso, n) {
    if (!dataIso || n < 0) return dataIso
    const p = dataIso.split('-')
    const base = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])))
    base.setUTCDate(base.getUTCDate() + n)
    const a = base.getUTCFullYear()
    const m = base.getUTCMonth() + 1
    const d = base.getUTCDate()
    return a + '-' + (m < 10 ? '0' + m : '' + m) + '-' + (d < 10 ? '0' + d : '' + d)
  }

  // Data do cabeçalho do bloco: aceita "dd/mm[/aaaa]" ou dia + mês separados.
  function glnPdfGradeDataDe(celulas, mesAno) {
    let dia = 0
    let mes = mesAno ? mesAno.mes : 0
    let ano = mesAno ? mesAno.ano : 0
    for (const c of celulas) {
      const t = (c.texto || '').trim()
      const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/)
      if (m) {
        dia = Number(m[1])
        mes = Number(m[2])
        if (m[3]) {
          const a = Number(m[3])
          ano = a < 100 ? 2000 + a : a
        }
        break
      }
      if (!dia && /^\d{1,2}$/.test(t)) dia = Number(t)
    }
    if (!dia || !mes || !ano) return null
    const mm = mes < 10 ? '0' + mes : '' + mes
    const dd = dia < 10 ? '0' + dia : '' + dia
    return ano + '-' + mm + '-' + dd
  }

  // Um bloco semanal: cabeçalho de datas + linhas de horário com células.
  // Retorna { ocorrencias, ambiguos, aviso }.
  function glnPdfGradeParseBloco(bloco, ctx) {
    // 1) cabeçalho: linha com mais datas "dd/mm"
    let headerIdx = -1
    let melhorDatas = 0
    for (let i = 0; i < bloco.linhas.length; i++) {
      const celulas = glnPdfGradeLerCelulas(bloco.linhas[i])
      let datas = 0
      for (const c of celulas) {
        if (/^\d{1,2}\/\d{1,2}/.test(c.texto.trim())) datas++
      }
      if (datas > melhorDatas) {
        melhorDatas = datas
        headerIdx = i
      }
    }
    if (headerIdx < 0) {
      return { ocorrencias: [], ambiguos: 0, aviso: ['Bloco sem cabeçalho de datas — ignorado.'] }
    }
    const data = glnPdfGradeDataDe(glnPdfGradeLerCelulas(bloco.linhas[headerIdx]), ctx.mesAno)
    if (!data) {
      return { ocorrencias: [], ambiguos: 0, aviso: ['Bloco com data ilegível — ignorado.'] }
    }
    // 2) eixo X dos dias: linha seguinte com "Seg 12", "Ter 13"...
    let eixoX = null
    if (headerIdx + 1 < bloco.linhas.length) {
      const seg = glnPdfGradeLerCelulas(bloco.linhas[headerIdx + 1])
      const diasSemana = []
      for (const c of seg) {
        if (/^(dom|seg|ter|qua|qui|sex|sab)\b/i.test(c.texto.trim())) {
          diasSemana.push({ x: c.x, texto: c.texto.trim() })
        }
      }
      if (diasSemana.length >= 4) eixoX = diasSemana
    }
    // 3) linhas de horário: 1ª célula = "07:00 - 19:00"; demais = locais
    const ocorrencias = []
    let ambiguos = 0
    for (let ri = headerIdx + 1; ri < bloco.linhas.length; ri++) {
      const celulas = glnPdfGradeLerCelulas(bloco.linhas[ri])
      if (!celulas.length) continue
      const hor = glnPdfGradeHorario(celulas[0].texto)
      if (!hor) continue // linha sem horário (cabeçalho/rodapé) — sem invenção
      const h1 = Number(hor.inicio.split(':')[0])
      const h2 = Number(hor.fim.split(':')[0])
      const isNoturno = h2 <= h1
      for (let ci = 1; ci < celulas.length; ci++) {
        const cel = celulas[ci]
        // coluna do dia via eixo X (meio entre centros de coluna)
        let idxDia = -1
        if (eixoX) {
          for (let d = 0; d < eixoX.length; d++) {
            const esq = d === 0 ? -Infinity : (eixoX[d - 1].x + eixoX[d].x) / 2
            const dir = d === eixoX.length - 1 ? Infinity : (eixoX[d].x + eixoX[d + 1].x) / 2
            if (cel.x >= esq && cel.x < dir) {
              idxDia = d
              break
            }
          }
        } else {
          idxDia = ci - 1 // fallback: posição relativa ao cabeçalho de datas
        }
        const diaData = idxDia >= 0 ? glnPdfGradeSomaDias(data, idxDia) : null
        const nome = cel.texto.replace(/\s+/g, ' ').trim()
        const nm = glnPdfGradeNormalizar(nome)
        if (!nome || glnPdfGradeEhRuido(nm)) continue
        if (/^(folga|feriado|falta)/.test(nm)) continue
        // marcação "R" isolada = repasse (registrada como ocorrência de repasse)
        if (/^r$/.test(nm)) {
          ocorrencias.push({
            local: '',
            setor: '',
            hora_inicio: hor.inicio,
            hora_fim: hor.fim,
            data: diaData,
            obs: 'repasse (R)',
            repasse: true,
            revisao: !diaData,
          })
          continue
        }
        // local + setor por traço: "HPS - Cardiologia"
        const parts = nome.split(/\s+[–\-—]\s+/)
        const local = (parts[0] || '').trim()
        const setor = parts.length > 1 ? parts.slice(1).join(' - ').trim() : ''
        if (!local || local.length < 2 || !diaData) {
          ambiguos++ // ambíguo: sem associação automática (vai para revisão)
          continue
        }
        ocorrencias.push({
          local: local,
          setor: setor,
          hora_inicio: hor.inicio,
          hora_fim: hor.fim,
          data: diaData,
          obs: isNoturno ? 'termina no dia seguinte (+1)' : '',
          repasse: false,
          revisao: false,
        })
      }
    }
    return { ocorrencias: ocorrencias, ambiguos: ambiguos, aviso: [] }
  }

  // Monta a grade completa a partir dos fragmentos com coordenadas.
  function glnPdfGradeMontar(fragmentos) {
    const avisos = []
    const linhasVisuais = glnPdfGradeLinhasVisuais(fragmentos)

    // 1) mês/ano do cabeçalho (ex.: "Novembro 2026" ou "NOVEMBRO/2026")
    let mesAno = null
    let medico = ''
    for (let k = 0; k < linhasVisuais.length; k++) {
      const tx = linhasVisuais[k].texto
      const nm = glnPdfGradeNormalizar(tx)
      const mMes = nm.match(
        /(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s*[/\s.-]*\s*(\d{4})/,
      )
      if (mMes && !mesAno) {
        mesAno = { mes: GLN_PDF_MESES[mMes[1]], ano: Number(mMes[2]) }
      }
      if (!medico) {
        const mMed = tx.match(
          /(?:Dr\.?|Dra\.?)\s*([A-ZÀ-Ú][A-Za-zÀ-ú]+(?:\s+[A-ZÀ-Ú][A-Za-zÀ-ú]+){0,3})/,
        )
        if (mMed) medico = mMed[0].trim()
      }
    }
    if (!mesAno) {
      avisos.push('Mês/ano da escala não identificado no cabeçalho — as datas vão para revisão.')
    }

    // 2) separa blocos semanais: um bloco começa na linha que contém o cabeçalho
    //    de datas (linha com >= 4 padrões "dd/mm") — o bloco se estende até a
    //    linha anterior ao próximo cabeçalho (ou ao fim).
    const blocos = []
    let atual = null
    for (let i = 0; i < linhasVisuais.length; i++) {
      const celulas = glnPdfGradeLerCelulas(linhasVisuais[i])
      let datas = 0
      for (const c of celulas) {
        if (/^\d{1,2}\/\d{1,2}/.test(c.texto.trim())) datas++
      }
      if (datas >= 4) {
        atual = { linhas: [] }
        blocos.push(atual)
      }
      if (atual) atual.linhas.push(linhasVisuais[i])
    }
    if (!blocos.length) {
      return {
        linhas: [],
        avisos: avisos,
        limitacao:
          'Este PDF não tem blocos semanais com cabeçalhos de datas ("dd/mm"). A extração espacial desta estrutura não é suportada — nada foi interpretado ou inventado.',
        medico: medico,
        mesAno: mesAno,
      }
    }

    // 3) interpreta cada bloco; acumula ocorrências e ambíguos
    const linhasOut = []
    let ambiguos = 0
    for (const b of blocos) {
      const r = glnPdfGradeParseBloco(b, { mesAno: mesAno })
      for (const o of r.ocorrencias) {
        o.linha = linhasOut.length + 1
        linhasOut.push(o)
      }
      ambiguos += r.ambiguos
    }
    if (!linhasOut.length) {
      return {
        linhas: [],
        avisos: avisos,
        limitacao:
          'Blocos semanais vistos, mas nenhuma célula pôde ser associada a um par (local, data). Nada foi inventado — revise o PDF ou envie outro formato.',
        medico: medico,
        mesAno: mesAno,
      }
    }
    if (ambiguos > 0) {
      avisos.push(
        ambiguos +
          ' célula(s) ambígua(s) ficaram fora das ocorrências — revise-as na prévia (nada foi associado automaticamente).',
      )
    }
    if (medico) {
      for (let mi = 0; mi < linhasOut.length; mi++) linhasOut[mi].medico = medico
    }
    return { linhas: linhasOut, avisos: avisos, limitacao: '', medico: medico, mesAno: mesAno }
  }

  // ---- extração dos streams do PDF (assinatura, inflate, fragmentos) ----

  function glnPdfGradeExtrair(bytes) {
    const avisos = []
    let assinaturaOk = false
    for (let i = 0; i < Math.min(8, bytes.length - 5); i++) {
      if (
        bytes[i] === 0x25 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x44 &&
        bytes[i + 3] === 0x46 &&
        bytes[i + 4] === 0x2d
      ) {
        assinaturaOk = true
        break
      }
    }
    if (!assinaturaOk) {
      throw new Error(
        'Arquivo .pdf não tem assinatura %PDF- — provavelmente está corrompido ou renomeado.',
      )
    }
    const fragmentos = []
    let pos = 0
    while (pos < bytes.length - 5) {
      if (
        bytes[pos] === 0x73 &&
        bytes[pos + 1] === 0x74 &&
        bytes[pos + 2] === 0x72 &&
        bytes[pos + 3] === 0x65 &&
        bytes[pos + 4] === 0x61 &&
        bytes[pos + 5] === 0x6d
      ) {
        const kw = pos
        let dataStart = kw + 6
        if (bytes[dataStart] === 0x0d) dataStart++
        if (bytes[dataStart] === 0x0a) dataStart++
        let end = -1
        for (let q = dataStart; q < bytes.length - 9; q++) {
          if (
            bytes[q] === 0x65 &&
            bytes[q + 1] === 0x6e &&
            bytes[q + 2] === 0x64 &&
            bytes[q + 3] === 0x73 &&
            bytes[q + 4] === 0x74 &&
            bytes[q + 5] === 0x72 &&
            bytes[q + 6] === 0x65 &&
            bytes[q + 7] === 0x61
          ) {
            end = q
            break
          }
        }
        if (end === -1) break
        const fatia = bytes.slice(dataStart, end)
        // /FlateDecode presente na janela do dicionário → flate; /Filter SEM
        // FlateDecode → não-flate; nada visto (dicionário longe) → assume flate
        // (o default dos geradores de PDF).
        const dicStart = Math.max(0, kw - 400)
        let viuFlate = false
        let viuFilter = false
        let textoDic = ''
        for (let d = dicStart; d < kw && d < bytes.length; d++) {
          textoDic += String.fromCharCode(bytes[d])
        }
        if (textoDic.indexOf('/FlateDecode') >= 0) viuFlate = true
        if (textoDic.indexOf('/Filter') >= 0) viuFilter = true
        const flate = viuFlate || !viuFilter
        let texto = ''
        if (flate) {
          try {
            const ds = new DecompressionStream('deflate-raw')
            const writer = ds.writable.getWriter()
            writer.write(fatia)
            writer.close()
            const reader = ds.readable.getReader()
            for (;;) {
              const r = reader.read()
              if (r.done) break
              texto += glnPdfGradeEscolherTexto(r.value)
            }
          } catch (err) {
            texto = ''
          }
        } else {
          texto = glnPdfGradeEscolherTexto(fatia)
        }
        if (texto.indexOf('BT') >= 0 || texto.indexOf('Tj') >= 0 || texto.indexOf('TJ') >= 0) {
          glnPdfGradeColetarFragmentos(texto, fragmentos)
        }
        pos = end + 9
      } else {
        pos++
        continue
      }
    }
    if (!fragmentos.length) {
      avisos.push(
        'O PDF não tem texto embutido legível (provavelmente digitalizado). Nesta fase, PDFs de imagem dependem de integração futura de IA.',
      )
      return { linhas: [], avisos: avisos, semTexto: true, gradeReconstruida: false }
    }
    const grade = glnPdfGradeMontar(fragmentos)
    if (grade.linhas.length > 0) {
      return {
        linhas: grade.linhas,
        avisos: avisos.concat(grade.avisos || []),
        semTexto: false,
        gradeReconstruida: true,
        limitacao: grade.limitacao || '',
        medicoCabecalho: grade.medico || '',
        mesAno: grade.mesAno || '',
      }
    }
    return {
      linhas: [],
      avisos: avisos.concat(grade.avisos || []),
      semTexto: false,
      gradeReconstruida: false,
      limitacao: grade.limitacao || '',
      medicoCabecalho: grade.medico || '',
      mesAno: grade.mesAno || '',
    }
  }

  function glnExtrairPdf(bytes) {
    return glnPdfGradeExtrair(bytes)
  }

  // ================================================ fim das funções de extração

  // ------------------------------------------------ arquivo vindo do multipart
  const uploads = e.findUploadedFiles('arquivo')
  const uploadsAlt = uploads && uploads.length > 0 ? uploads : e.findUploadedFiles('arquivo[]')
  const fileObj = uploadsAlt && uploadsAlt.length > 0 ? uploadsAlt[0] : null
  if (!fileObj) throw new BadRequestError('Envie um arquivo no campo "arquivo".')

  const nomeArq = String(fileObj.name || 'arquivo').slice(0, 180)
  const size = fileObj.size || 0
  const lower = nomeArq.toLowerCase()
  const dot = lower.lastIndexOf('.')
  const ext = dot >= 0 ? lower.slice(dot + 1) : ''

  // --------------------------------------------- validação de tipo e tamanho
  const LIMITES = {
    csv: 5242880,
    xlsx: 15728640,
    pdf: 26214400,
    jpg: 10485760,
    jpeg: 10485760,
    png: 10485760,
    webp: 10485760,
  }
  let tipo = 'outro'
  if (ext === 'csv') tipo = 'csv'
  else if (ext === 'xlsx') tipo = 'xlsx'
  else if (ext === 'pdf') tipo = 'pdf'
  else if (ext === 'jpg' || ext === 'jpeg') tipo = 'imagem'
  else if (ext === 'png' || ext === 'webp') tipo = 'imagem'

  if (tipo === 'outro') {
    throw new BadRequestError(
      'Formato não suportado nesta fase: use PDF, XLSX, CSV ou imagem (JPG/PNG/WEBP).',
    )
  }
  // LIMITES só tem chave por extensão de documento; imagens usam o teto de 10 MB
  const limite = LIMITES[ext] || (tipo === 'imagem' ? 10485760 : 5242880)
  if (size <= 0) throw new BadRequestError('Arquivo vazio ou ilegível.')
  if (size > limite) {
    throw new BadRequestError(
      'Arquivo muito grande (máximo ' + Math.round(limite / 1048576) + ' MB para .' + ext + ').',
    )
  }

  // ---------------------------------------------------- leitura dos bytes
  // JSVM: reader.read(new Array(size).fill(0)) NÃO funciona — goja copia o
  // array JS para um slice Go e o preenchimento não volta (o array fica com
  // zeros: comprovado na discussão oficial pocketbase/pocketbase #6450 e por
  // QA real deste projeto, v0.0.143). Caminhos que preservam os bytes:
  //   1) toBytes(reader) — helper nativo da JSVM (PocketBase v0.29+), com
  //      teto de leitura explícito (default 32 MB);
  //   2) reader.read(Uint8Array) — fallback: o typed array é copiado
  //      referenciando o mesmo buffer Go e recebe os bytes lidos.
  let bytes = null
  let bytesLidos = 0
  let origemLeitura = ''
  try {
    const reader = fileObj.reader.open()
    try {
      // caminho 1: toBytes(reader) — helper nativo da JSVM (PB v0.29+);
      // é um global JS: a checagem com try/catch cobre versões sem ele.
      try {
        const viaHelper = toBytes(reader, size + 1048576)
        if (viaHelper && viaHelper.length > 0) {
          bytes = new Uint8Array(viaHelper)
          origemLeitura = 'toBytes'
        }
      } catch (_) {}
      // caminho 2: reader.read(Uint8Array) — typed array preserva os bytes
      const typed = new Uint8Array(size)
      let n = 0
      if (!bytes) {
        try {
          n = reader.read(typed)
        } catch (errRead) {
          throw new Error('reader.read falhou: ' + String((errRead && errRead.message) || errRead))
        }
        if (n > 0) {
          bytes = typed.subarray(0, n)
          origemLeitura = 'reader.read'
        }
        bytesLidos = n > 0 ? n : 0
      }
      if (bytes) bytesLidos = bytes.length
    } finally {
      try {
        if (typeof reader.close === 'function') reader.close()
      } catch (_) {}
    }
  } catch (err) {
    throw new BadRequestError(
      'Não foi possível ler o arquivo enviado (bytes=' +
        size +
        '): ' +
        String((err && err.message) || err),
    )
  }
  if (!bytes || bytes.length === 0) {
    throw new BadRequestError('Arquivo vazio ou ilegível (0 bytes lidos de ' + size + ').')
  }
  // Guarda de integridade: se a leitura mecanicamente truncou o conteúdo
  // (menos de 80% do tamanho declarado no multipart), recusa com metadado —
  // é exatamente o sintoma de um array JS zerado/truncado na JSVM.
  if (size > 0 && bytesLidos < Math.floor(size * 0.8)) {
    console.log('imports: leitura truncada size=' + size + ' lidos=' + bytesLidos)
    throw new BadRequestError(
      'Leitura incompleta do arquivo enviado (' +
        bytesLidos +
        ' de ' +
        size +
        ' bytes). Tente novamente.',
    )
  }
  console.log(
    'imports: leitura ok origem=' + origemLeitura + ' size=' + size + ' lidos=' + bytesLidos,
  )

  // --------------------------------------------------- extração determinística
  let avisos = []
  let linhasExtraidas = []
  let erroExtracao = ''

  try {
    if (tipo === 'csv') {
      const texto = glnDecodeUtf8(bytes)
      const matriz = glnParseCsv(texto)
      const res = glnMatrizParaLinhas(matriz)
      linhasExtraidas = res.linhas
      if (!res.comCabecalho && matriz.length > 0) {
        avisos.push('CSV sem cabeçalho reconhecível: todas as linhas foram enviadas para revisão.')
      }
    } else if (tipo === 'xlsx') {
      const res = glnExtrairXlsx(bytes)
      linhasExtraidas = res.linhas
      avisos = avisos.concat(res.avisos || [])
    } else if (tipo === 'pdf') {
      const res = glnExtrairPdf(bytes)
      linhasExtraidas = res.linhas
      avisos = avisos.concat(res.avisos || [])
      // PDF digitalizado (sem texto embutido): aviso explícito de não suportado
      // no campo de ERRO do job — não é "nenhuma ocorrência" genérica.
      if (res.semTexto) {
        erroExtracao =
          'PDF sem texto extraível (provavelmente digitalizado ou contém apenas imagens). A extração de PDFs digitalizados ainda não é suportada — nada foi interpretado ou inventado.'
      } else if (res.limitacao) {
        // Grade de dias vista, mas nenhuma célula interpretável: limitação
        // EXPLÍCITA ao médico em vez de dezenas de linhas vazias.
        erroExtracao = res.limitacao
      }
      if (res.medicoCabecalho) {
        // nome do cabeçalho vira dica (dados.medico) — a correspondência
        // aproximada é sempre confirmada na prévia, nunca automática.
        for (let mi = 0; mi < linhasExtraidas.length; mi++) {
          if (!linhasExtraidas[mi].medico) linhasExtraidas[mi].medico = res.medicoCabecalho
        }
      }
    } else if (tipo === 'imagem') {
      // SEM OCR improvisado: sem provedor de IA configurado no servidor nesta
      // fase, imagens não são interpretadas — aviso explícito, nada inventado.
      avisos.push(
        'Imagens (JPG/PNG/WEBP) dependem de integração futura de IA (OCR/visão). Nesta fase não há extração — nada foi interpretado ou inventado.',
      )
      linhasExtraidas = []
    }
  } catch (err) {
    erroExtracao = String((err && err.message) || err).slice(0, 400)
    linhasExtraidas = []
  }

  // ------------------------------------------------ persiste job + linhas
  const jobsCol = $app.findCollectionByNameOrId('import_jobs')
  const job = new Record(jobsCol)
  job.set('owner', ownerId)
  job.set('tipo_original', tipo)
  const semConteudo = linhasExtraidas.length === 0
  job.set('status', erroExtracao ? 'erro' : semConteudo && tipo !== 'imagem' ? 'erro' : 'pronto')
  job.set(
    'erro',
    erroExtracao ||
      (semConteudo && tipo !== 'imagem'
        ? 'Nenhuma ocorrência reconhecida no arquivo. Revise o formato ou envie outro documento.'
        : ''),
  )
  job.set('avisos', JSON.stringify(avisos))

  const dias = 7 * 24 * 60 * 60 * 1000
  const retencao = new Date(Date.now() + dias)
  job.set('retencao_ate', retencao.toISOString().replace('T', ' ').slice(0, 19) + 'Z')
  try {
    $app.save(job)
  } catch (err) {
    throw new BadRequestError('Não foi possível registrar a importação: ' + err)
  }

  // arquivo vai por cima do registro criado (campo file do PocketBase)
  try {
    job.set('arquivo', fileObj)
    $app.save(job)
  } catch (err) {
    console.log('imports: aviso ao anexar arquivo', err)
  }

  if (linhasExtraidas.length > 0) {
    const rowsCol = $app.findCollectionByNameOrId('import_rows')
    let salvas = 0
    for (const raw of linhasExtraidas) {
      const row = new Record(rowsCol)
      row.set('owner', ownerId)
      row.set('job_id', job.id)
      row.set('dados', JSON.stringify(raw))
      row.set('confianca', 'desconhecida')
      row.set('classificacao', 'insuficiente')
      row.set('confirmado', false)
      try {
        $app.save(row)
        salvas++
      } catch (err) {
        console.log('imports: erro ao salvar linha', err)
      }
      if (salvas >= 500) {
        avisos.push('Limite de 500 ocorrências por arquivo nesta fase; o restante foi ignorado.')
        break
      }
    }
  }

  console.log(
    'imports: job ' +
      job.id +
      ' tipo=' +
      tipo +
      ' bytes=' +
      size +
      ' ocorrencias=' +
      linhasExtraidas.length +
      ' erro=' +
      (erroExtracao ? 'sim' : 'nao'),
  )

  return e.json(200, {
    success: !erroExtracao && semConteudo === false ? true : tipo === 'imagem',
    job_id: job.id,
    tipo_original: tipo,
    status: job.getString('status'),
    erro: job.getString('erro'),
    avisos: avisos,
    ocorrencias_brutas: linhasExtraidas.length,
    retencao_dias: 7,
    mensagem:
      tipo === 'imagem'
        ? 'Imagens dependem de integração futura de IA — nada foi interpretado.'
        : erroExtracao
          ? 'Não foi possível extrair conteúdo deste arquivo: ' + erroExtracao
          : semConteudo
            ? 'Arquivo recebido, mas nenhuma ocorrência foi reconhecida.'
            : 'Arquivo recebido e pré-processado no servidor. Continue na prévia para revisar.',
  })
})

routerAdd('DELETE', '/backend/v1/imports/{id}', (e) => {
  const auth = e.auth
  if (!auth) throw new UnauthorizedError('Usuário não autenticado')
  // o cancelamento não usa o parser; nada a carregar aqui

  const id = e.request.pathValue('id')
  let job
  try {
    job = $app.findRecordById('import_jobs', id)
  } catch (_) {
    throw new NotFoundError('Importação não encontrada')
  }
  if (job.getString('owner') !== auth.id) {
    throw new ForbiddenError('Acesso não permitido a esta importação')
  }

  // apaga as linhas e o arquivo (retenção imediata ao cancelar)
  try {
    const rows = $app.findRecordsByFilter('import_rows', `job_id = '${id}'`, '', 1000, 0)
    for (const r of rows) $app.delete(r)
  } catch (err) {
    console.log('imports: erro ao apagar linhas', err)
  }
  try {
    job.set('arquivo', null)
    job.set('status', 'cancelado')
    job.set('erro', 'Cancelado pelo usuário; arquivo e resultados descartados.')
    $app.save(job)
  } catch (err) {
    console.log('imports: erro ao cancelar job', err)
  }

  return e.json(200, {
    success: true,
    message: 'Importação cancelada; arquivo e resultados descartados.',
  })
})
