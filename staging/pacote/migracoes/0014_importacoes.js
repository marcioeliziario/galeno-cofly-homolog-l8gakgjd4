// Migração 0021 — Fase 1 do importador inteligente de escalas médicas (v0.0.58)
//
// Aditiva e idempotente. NÃO altera coleções permanentes existentes
// (shifts, places, recurrences, entries) e NÃO toca em nenhum registro real.
//
// Coleções novas, todas com regra owner = @request.auth.id:
//
//  import_jobs — um trabalho de importação por arquivo enviado:
//    - owner (relation users, cascade)
//    - arquivo (file, max 15 MB) — PDF, XLSX, CSV, JPG, PNG ou WEBP
//    - tipo_original: select(csv | xlsx | pdf | imagem | outro)
//    - status: select(novo | processando | pronto | erro | cancelado)
//    - erro / avisos (avisos = JSON array de strings legíveis)
//    - resumo: JSON com totais {linhas, identificadas, revisao, duplicidade,
//      conflito, insuficiente} (preenchido pelo cliente ao processar)
//    - retencao_ate: date — arquivo e resultado descartáveis a partir desta
//      data (política: 7 dias após o processamento)
//
//  import_rows — uma linha/ocorrência extraída por registro:
//    - owner, job_id (relation import_jobs, cascade)
//    - dados: JSON {data, dia_semana, local, setor, hora_inicio, hora_fim,
//      horas, valor, valor_origem, medico, linha, coluna, origem}
//    - confianca: select(exata | provavel | desconhecida)
//    - classificacao: select(identificada | revisao | duplicidade | conflito |
//      insuficiente)
//    - confirmado: bool (checado pelo usuário na prévia)
//
//  import_settings — configuração de identificação do médico (1 por owner):
//    - nome_completo (text), variacoes (json: array de strings)
//    - UNIQUE(owner): uma configuração por usuário
migrate(
  (app) => {
    const rule = "@request.auth.id != '' && owner = @request.auth.id"
    const regraLeitura = "@request.auth.id != '' && owner = @request.auth.id"

    // --------------------------------------------------------- import_jobs
    let jobsCreated = false
    try {
      app.findCollectionByNameOrId('import_jobs')
    } catch (_) {
      const jobs = new Collection({
        type: 'base',
        name: 'import_jobs',
        listRule: rule,
        viewRule: rule,
        createRule: "@request.auth.id != ''",
        updateRule: rule,
        deleteRule: rule,
        fields: [
          {
            type: 'relation',
            name: 'owner',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          { type: 'file', name: 'arquivo', maxSelect: 1, maxSize: 15728640 },
          {
            type: 'select',
            name: 'tipo_original',
            maxSelect: 1,
            values: ['csv', 'xlsx', 'pdf', 'imagem', 'outro'],
          },
          {
            type: 'select',
            name: 'status',
            maxSelect: 1,
            values: ['novo', 'processando', 'pronto', 'erro', 'cancelado'],
          },
          { type: 'text', name: 'erro' },
          { type: 'json', name: 'avisos', maxSize: 2000000 },
          { type: 'json', name: 'resumo', maxSize: 2000000 },
          { type: 'date', name: 'retencao_ate' },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_import_jobs_owner ON import_jobs (owner)',
          'CREATE INDEX idx_import_jobs_retencao ON import_jobs (retencao_ate)',
        ],
      })
      app.save(jobs)
      jobsCreated = true
    }

    // --------------------------------------------------------- import_rows
    let rowsCreated = false
    try {
      app.findCollectionByNameOrId('import_rows')
    } catch (_) {
      const jobsColId = app.findCollectionByNameOrId('import_jobs').id
      const rows = new Collection({
        type: 'base',
        name: 'import_rows',
        listRule: rule,
        viewRule: rule,
        createRule: "@request.auth.id != ''",
        updateRule: rule,
        deleteRule: rule,
        fields: [
          {
            type: 'relation',
            name: 'owner',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          {
            type: 'relation',
            name: 'job_id',
            collectionId: jobsColId,
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          { type: 'json', name: 'dados', maxSize: 2000000 },
          {
            type: 'select',
            name: 'confianca',
            maxSelect: 1,
            values: ['exata', 'provavel', 'desconhecida'],
          },
          {
            type: 'select',
            name: 'classificacao',
            maxSelect: 1,
            values: ['identificada', 'revisao', 'duplicidade', 'conflito', 'insuficiente'],
          },
          { type: 'bool', name: 'confirmado' },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_import_rows_job ON import_rows (job_id)',
          'CREATE INDEX idx_import_rows_owner ON import_rows (owner)',
        ],
      })
      app.save(rows)
      rowsCreated = true
    }

    // ------------------------------------------------------ import_settings
    let settingsCreated = false
    try {
      app.findCollectionByNameOrId('import_settings')
    } catch (_) {
      const settings = new Collection({
        type: 'base',
        name: 'import_settings',
        listRule: regraLeitura,
        viewRule: regraLeitura,
        createRule: "@request.auth.id != ''",
        updateRule: rule,
        deleteRule: rule,
        fields: [
          {
            type: 'relation',
            name: 'owner',
            collectionId: '_pb_users_auth_',
            maxSelect: 1,
            required: true,
            cascadeDelete: true,
          },
          { type: 'text', name: 'nome_completo', required: true, autogrow: true },
          { type: 'json', name: 'variacoes', maxSize: 1000000 },
          { type: 'autodate', name: 'created', onCreate: true },
          { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_import_settings_owner ON import_settings (owner)'],
      })
      app.save(settings)
      settingsCreated = true
    }

    console.log(
      '0021: import_jobs ' +
        (jobsCreated ? 'criada' : 'já existia') +
        ', import_rows ' +
        (rowsCreated ? 'criada' : 'já existia') +
        ', import_settings ' +
        (settingsCreated ? 'criada' : 'já existia') +
        '. Coleções permanentes e registros reais intocados.',
    )
  },
  (app) => {
    // Rollback: remove apenas o que esta migração adicionou.
    for (const name of ['import_settings', 'import_rows', 'import_jobs']) {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch (_) {}
    }
  },
)
