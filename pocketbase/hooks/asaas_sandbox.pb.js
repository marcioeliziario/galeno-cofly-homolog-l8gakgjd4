// Sandbox only. One explicitly provisioned synthetic account per instance.
// Keep callback self-contained: PocketBase executes it in a separate JS VM.
routerAdd('POST', '/backend/v1/asaas/galeno/{action}', (e) => {
  const product = 'galeno'
  const merchant = product === 'borali'
  const env = (k) => $os.getenv(product.toUpperCase() + '_ASAAS_' + k)
  const action = e.request.pathValue('action')
  const webhook = action === 'webhook'
  const reply = (status, state) => e.json(status, { state })
  if (env('MODE') !== 'sandbox') return reply(404, 'disabled')
  const subject = env('SUBJECT')
  const customer = env('CUSTOMER')
  const key = env('KEY')
  const secret = env('WEBHOOK_TOKEN')
  if (webhook) {
    const provided = e.request.header.get('asaas-access-token') || ''
    if (
      secret.length < 32 ||
      secret.length > 255 ||
      secret === key ||
      !$security.equal(secret, provided)
    )
      return reply(401, 'unauthorized')
  } else {
    if (!e.auth || e.auth.collection().name !== 'users' || !subject) return reply(403, 'forbidden')
    if (
      merchant
        ? e.auth.getString('role') !== 'merchant' || e.auth.getString('store_id') !== subject
        : e.auth.id !== subject
    )
      return reply(403, 'forbidden')
    if (['status', 'sync', 'subscribe'].indexOf(action) < 0) return reply(404, 'unknown')
  }
  const cents = merchant ? Number(env('PRICE_CENTS')) : 3990
  if (!Number.isSafeInteger(cents) || cents <= 0) return reply(409, 'price_pending')
  if (
    !/^[a-zA-Z0-9]{15}$/.test(subject) ||
    !/^cus_[a-zA-Z0-9_-]+$/.test(customer) ||
    key.indexOf('$aact_hmlg_') !== 0
  )
    return reply(503, 'configuration_pending')
  const db = e.app
  const match = (app, table, filter, params) =>
    app.findRecordsByFilter(table, filter, '', 2, 0, params)
  const row = (app) => match(app, 'asaas_sandbox', 'subject={:id}', { id: subject })[0]
  const due = (app, month) =>
    match(app, 'merchant_dues', 'store_id={:id} && reference_month={:month}', {
      id: subject,
      month,
    })[0]
  const parse = (r) => JSON.parse(r.getString('snapshot'))
  const date = (d) => d.toISOString().slice(0, 10)
  const today = date(new Date(Date.now() - (merchant ? 3 : 4) * 3600000))
  const ref = product + ':' + subject
  const pinned = env('SUBSCRIPTION')
  const validId = (id) => /^sub_[a-zA-Z0-9_-]+$/.test(id)
  function api(path, payload) {
    const res = $http.send({
      url: 'https://api-sandbox.asaas.com/v3/' + path,
      method: payload ? 'POST' : 'GET',
      headers: {
        access_token: key,
        'Content-Type': 'application/json',
        'User-Agent': 'MJDigital-Sandbox/1.0',
      },
      body: payload ? JSON.stringify(payload) : '',
      timeout: 8,
    })
    if (res.statusCode < 200 || res.statusCode >= 300 || !res.json) throw Error('provider')
    return res.json
  }
  function check(ok) {
    if (!ok) throw Error('review')
  }
  function view(s) {
    // Test entitlement only. No modification of beta grants or other providers.
    let entitlement = 'pending'
    if (!merchant) {
      const paid = (s.periods || []).some((p) => {
        if (!p.paid || p.date > today) return false
        const start = new Date(p.date + 'T00:00:00Z')
        const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 2, 0))
        end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()))
        return today < date(end)
      })
      if (s.state === 'review') entitlement = 'review'
      else if (paid) entitlement = 'active'
      else if (s.state === 'linked' && s.trialUntil && today < s.trialUntil) entitlement = 'trial'
    }
    return e.json(200, {
      state: s.state,
      entitlement,
      amountCents: cents,
      periods: s.periods || [],
      invoice: s.invoice || '',
      trialUntil: s.trialUntil || '',
      subscriptionStatus: s.status || '',
    })
  }
  try {
    let r = row(db)
    let snapshot = r ? parse(r) : null
    if (snapshot) check(snapshot.customer === customer && snapshot.cents === cents)
    if (action === 'status') return view(snapshot || { state: 'unlinked' })
    let eventId = ''
    if (webhook) {
      const body = e.requestInfo().body || {}
      eventId = body.id
      if (typeof eventId !== 'string' || !eventId || eventId.length > 200)
        return reply(400, 'invalid_event')
      const id = body.payment
        ? body.payment.subscription
        : body.subscription && body.subscription.id
      if (!validId(id) || id !== ((snapshot && snapshot.id) || pinned)) return reply(200, 'ignored')
      if (snapshot && snapshot.events.indexOf(eventId) >= 0) return reply(200, 'duplicate')
    }
    const revision = r ? r.getInt('version_no') : 0
    if (snapshot && snapshot.id && pinned) check(snapshot.id === pinned)
    let id = (snapshot && snapshot.id) || pinned
    let trialUntil = (snapshot && snapshot.trialUntil) || ''
    if (!id) {
      if (!snapshot && action !== 'subscribe') return view({ state: 'unlinked' })
      const result = api('subscriptions?customer=' + customer + '&limit=100')
      check(result.hasMore === false && Array.isArray(result.data))
      const existing = result.data.filter((s) => s.externalReference === ref)
      check(existing.length <= 1)
      if (existing.length) id = existing[0].id
      else {
        // A lost POST response must be reconciled, never blindly reissued.
        if (snapshot || action !== 'subscribe') return reply(409, 'reconcile')
        if (secret.length < 32 || secret.length > 255 || secret === key)
          return reply(503, 'configuration_pending')
        if (result.data.length) return reply(409, 'existing_subscription')
        const client = api('customers/' + customer)
        check(
          client.id === customer &&
            !client.deleted &&
            client.notificationDisabled === true &&
            client.name === (merchant ? 'TESTE Borali Loja 001' : 'TESTE Galeno Assinante 001'),
        )
        let first
        if (merchant) {
          const d = due(db, today.slice(0, 7))
          if (
            !d ||
            d.getBool('is_exempt') ||
            d.getString('status') !== 'a_pagar' ||
            Math.round(d.getFloat('amount') * 100) !== cents
          )
            return reply(409, 'due_pending')
          first = d.getString('due_date').slice(0, 10)
          if (first < today || first.slice(0, 7) !== today.slice(0, 7))
            return reply(409, 'due_pending')
        } else {
          first = date(new Date(Date.parse(today + 'T00:00:00Z') + 30 * 86400000))
          trialUntil = first
        }
        const reserve = new Record(db.findCollectionByNameOrId('asaas_sandbox'))
        reserve.set('subject', subject)
        reserve.set(
          'snapshot',
          JSON.stringify({ customer, cents, trialUntil, state: 'reconcile', events: [] }),
        )
        db.save(reserve)
        id = api('subscriptions', {
          customer,
          value: cents / 100,
          billingType: 'CREDIT_CARD',
          cycle: 'MONTHLY',
          nextDueDate: first,
          externalReference: ref,
          description: product + ' mensal Sandbox',
          maxPayments: 2,
        }).id
      }
    }
    check(validId(id))
    const sub = api('subscriptions/' + id)
    check(
      sub.id === id &&
        sub.customer === customer &&
        sub.value === cents / 100 &&
        sub.cycle === 'MONTHLY' &&
        sub.billingType === 'CREDIT_CARD',
    )
    check(
      sub.externalReference === ref ||
        (!merchant &&
          id === pinned &&
          !sub.externalReference &&
          sub.description === 'Galeno | Homologação mensal | TESTE 001'),
    )
    const page = api('subscriptions/' + id + '/payments?limit=100')
    check(page.hasMore === false && Array.isArray(page.data))
    const seen = {}
    let invoice = ''
    const periods = page.data
      .map((p) => {
        check(
          p.subscription === id &&
            p.customer === customer &&
            p.value === cents / 100 &&
            /^pay_[a-zA-Z0-9_-]+$/.test(p.id) &&
            /^\d{4}-\d{2}-\d{2}$/.test(p.dueDate),
        )
        const month = p.dueDate.slice(0, 7)
        check(!seen[month])
        seen[month] = true
        const review = !!(
          p.deleted ||
          p.chargeback ||
          (p.refunds && p.refunds.length) ||
          /REFUND|CHARGEBACK/.test(p.status)
        )
        if (
          !review &&
          ['PENDING', 'OVERDUE'].indexOf(p.status) >= 0 &&
          /^https:\/\/sandbox\.asaas\.com\/i\/[\w-]+$/.test(p.invoiceUrl || '') &&
          (!invoice || invoice.date > p.dueDate)
        )
          invoice = { date: p.dueDate, url: p.invoiceUrl }
        return {
          month,
          date: p.dueDate,
          id: p.id,
          status: review ? 'REVIEW' : p.status,
          paid: !review && ['CONFIRMED', 'RECEIVED'].indexOf(p.status) >= 0,
        }
      })
      .sort((a, b) => a.date.localeCompare(b.date))
    const events = snapshot ? snapshot.events : []
    if (eventId) events.push(eventId)
    const active = sub.status === 'ACTIVE' && !sub.deleted
    const next = {
      id,
      customer,
      cents,
      trialUntil,
      events: events.slice(-100),
      periods,
      status: sub.status,
      invoice: active && invoice ? invoice.url : '',
      state: active ? 'linked' : 'inactive',
    }
    db.runInTransaction((tx) => {
      let current = row(tx)
      check((current ? current.getInt('version_no') : 0) === revision)
      if (current) check(parse(current).customer === customer && parse(current).cents === cents)
      if (!current) current = new Record(tx.findCollectionByNameOrId('asaas_sandbox'))
      if (snapshot && snapshot.state === 'review') next.state = 'review'
      if (periods.some((p) => p.status === 'REVIEW')) next.state = 'review'
      if (
        snapshot &&
        snapshot.periods &&
        snapshot.periods.some((old) => old.paid && !periods.some((p) => p.id === old.id && p.paid))
      )
        next.state = 'review'
      for (const p of periods) {
        if (p.status === 'REVIEW') next.state = 'review'
        if (!merchant || !p.paid) continue
        const d = due(tx, p.month)
        if (
          !d ||
          d.getBool('is_exempt') ||
          d.getString('status') === 'isenta' ||
          d.getString('due_date').slice(0, 10) !== p.date ||
          Math.round(d.getFloat('amount') * 100) !== cents
        ) {
          next.state = 'review'
          continue
        }
        const note = 'Asaas Sandbox ' + p.id
        if (d.getString('status') === 'paga' || d.getString('paid_at')) {
          if (d.getString('payment_note') !== note) next.state = 'review'
          continue
        }
        if (next.state === 'review') continue
        d.set('paid_at', new Date().toISOString())
        d.set('payment_method', 'outro')
        d.set('payment_note', note)
        d.set('status', 'paga')
        tx.save(d)
      }
      current.set('subject', subject)
      current.set('snapshot', JSON.stringify(next))
      current.set('version_no', revision + 1)
      tx.save(current)
    })
    return webhook ? reply(200, 'processed') : view(next)
  } catch (_) {
    return reply(503, 'reconcile')
  }
})
