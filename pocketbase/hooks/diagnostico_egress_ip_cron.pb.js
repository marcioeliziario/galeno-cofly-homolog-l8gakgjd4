// TEMPORÁRIO — diagnóstico do IPv4 público de saída do runtime.
// Executa UMA única consulta GET a api.ipify.org (sem corpo, sem headers de auth),
// registra apenas o IP e a duração, e não roda mais depois disso.
// Remover após a confirmação no log [egress-ip].
cronAdd('diagnostico-egress-ip', '* * * * *', () => {
  const store = $app.store()
  if (store.get('egress_ip_done') === true) {
    return
  }
  // Marca antes da chamada: nunca repete, mesmo se a consulta falhar.
  store.set('egress_ip_done', true)

  const inicio = Date.now()
  try {
    const res = $http.send({
      url: 'https://api.ipify.org',
      method: 'GET',
      timeout: 15,
    })
    const duracao = Date.now() - inicio
    const ip = String(res.raw || '').trim()
    if (res.statusCode === 200 && ip.length > 0 && ip.length < 64) {
      console.log('[egress-ip] ip=' + ip + ' duracao_ms=' + duracao)
    } else {
      console.log('[egress-ip] falha status=' + res.statusCode + ' duracao_ms=' + duracao)
    }
  } catch (err) {
    console.log('[egress-ip] falha excecao duracao_ms=' + (Date.now() - inicio))
  }
})
