// Efêmero: cria backup nativo pre-asaas-sandbox-0028 e registra evidência em log. Removido após coleta.
cronAdd('pre-asaas-backup-temp', '* * * * *', () => {
  const name = 'pre-asaas-sandbox-0028.zip'
  try {
    const dir = $app.dataDir() + '/backups'
    const before = $os
      .readDir(dir)
      .map((f) => f.name())
      .join(',')
    console.log('[asaas-backup] antes=' + before)
    if (before.indexOf('pre-asaas-sandbox-0028') >= 0) {
      console.log('[asaas-backup] ja existe, nada a fazer')
      return
    }
    $app.createBackup(name)
    console.log('[asaas-backup] createBackup OK name=' + name)
  } catch (err) {
    console.log('[asaas-backup] erro=' + String(err))
  }
  try {
    const dir = $app.dataDir() + '/backups'
    $os.readDir(dir).forEach((f) => {
      if (f.name().indexOf('pre-asaas-sandbox-0028') >= 0)
        console.log('[asaas-backup] verificado name=' + f.name() + ' size=' + f.size() + ' bytes')
    })
  } catch (err) {
    console.log('[asaas-backup] verificacao erro=' + String(err))
  }
})
