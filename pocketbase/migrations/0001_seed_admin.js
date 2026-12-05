migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    // Idempotente: não duplicar se já existir
    try {
      app.findAuthRecordByEmail('_pb_users_auth_', 'marcio.eliziario@hotmail.com')
      return // já existe
    } catch (_) {}

    const record = new Record(users)
    record.setEmail('marcio.eliziario@hotmail.com')
    record.setPassword('Skip@Pass')
    record.setVerified(true)
    record.set('name', 'Admin Homologação')
    app.save(record)
  },
  (app) => {
    try {
      const record = app.findAuthRecordByEmail('_pb_users_auth_', 'marcio.eliziario@hotmail.com')
      app.delete(record)
    } catch (_) {}
  },
)
