migrate(
  (app) => {
    try {
      const record = app.findRecordById('_pb_users_auth_', '2hg87ljmazxpmvo')
      app.delete(record)
    } catch (_) {
      // Caso não encontre por id, tenta de forma defensiva por email do admin criado no seed
      try {
        const users = app.findRecordsByFilter(
          '_pb_users_auth_',
          'email ~ "marcio.eliziario@hotmail.com"',
          '',
          1,
          0,
        )
        if (users.length > 0) {
          app.delete(users[0])
        }
      } catch (_) {}
    }
  },
  (app) => {
    // Operação irreversível ou no-op em rollback
  },
)
