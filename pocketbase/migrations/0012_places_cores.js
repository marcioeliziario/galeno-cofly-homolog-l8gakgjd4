/// <reference path="../pb_data/types.d.ts" />
// migration 0014 (v0.0.42): aplica as cores fixas por unidade definidas pelo
// usuário nos 4 places existentes — atualiza SOMENTE o campo cor, preserva IDs.
// Idempotente: nos 4 nomes-alvo grava a cor definida; outros places não mudam.
migrate(
  (app) => {
    const alvo = {
      'HPS 28 de Agosto - Cardiologia': '#2563EB',
      'HPS 28 de Agosto — Enfermaria': '#0891B2',
      'FHAJ — Cardiologia': '#7C3AED',
      'FHAJ — Enfermaria': '#D97706',
    }

    const records = app.findRecordsByFilter('places', 'owner != ""', '-created', 100, 0)
    for (const rec of records) {
      const nome = rec.getString('nome')
      const cor = alvo[nome]
      if (!cor) continue
      if (rec.getString('cor') === cor) continue // já aplicado (idempotente)
      rec.set('cor', cor)
      app.save(rec)
    }
  },
  (app) => {
    // rollback: apenas limpa a cor dos 4 places-alvo (não recria nada)
    const alvo = [
      'HPS 28 de Agosto - Cardiologia',
      'HPS 28 de Agosto — Enfermaria',
      'FHAJ — Cardiologia',
      'FHAJ — Enfermaria',
    ]
    const records = app.findRecordsByFilter('places', 'owner != ""', '-created', 100, 0)
    for (const rec of records) {
      if (alvo.indexOf(rec.getString('nome')) === -1) continue
      rec.set('cor', '')
      app.save(rec)
    }
  },
)
