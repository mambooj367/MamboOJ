import assert from 'node:assert/strict'
import { Webhook } from 'npm:standardwebhooks@1.0.0'

type Handler = (request: Request) => Promise<Response>

async function loadHandler(load: () => Promise<unknown>): Promise<Handler> {
  const serve = Deno.serve
  let handler: Handler | undefined
  Deno.serve = ((callback: Handler) => { handler = callback }) as unknown as typeof serve
  try {
    await load()
  } finally {
    Deno.serve = serve
  }
  assert.ok(handler)
  return handler
}

Deno.test('activation requires the emailed token and recovery reveals account details only by email', async () => {
  const fetchOriginal = globalThis.fetch
  const emails: Array<{ to: Array<{ email: string }>; textContent: string; sender: { email: string } }> = []
  const background: Promise<unknown>[] = []
  const rateScopes = new Set<string>()
  const generatedFor: string[] = []
  const issued = new Map<string, { username: string; email: string; user_id: null }>()
  const created: Array<{ email: string; password: string; app_metadata: { mambo_login: unknown } }> = []
  const mailbox = 'shared@example.com'
  const identities = ['FirstName', 'OtherName'].map((username, index) => ({
    username, contact_email: mailbox, auth_email: 'a' + index + '@accounts.mambo.invalid',
  }))
  const token = 'c'.repeat(64)
  Deno.env.set('SUPABASE_URL', 'https://supabase.example')
  Deno.env.set('SUPABASE_ANON_KEY', 'test-anon')
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role')
  Deno.env.set('MAMBO_TURNSTILE_SECRET', 'test-turnstile')
  Deno.env.set('MAMBO_BREVO_API_KEY', 'test-brevo')
  Object.assign(globalThis, { EdgeRuntime: { waitUntil(task: Promise<unknown>) { background.push(task) } } })

  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    if (url.hostname === 'challenges.cloudflare.com') {
      const body = await req.formData()
      return Response.json({ success: true, action: body.get('response'), hostname: 'mambooj.io.vn' })
    }
    if (url.hostname === 'api.brevo.com') {
      assert.equal(req.headers.get('api-key'), 'test-brevo')
      emails.push(await req.json())
      return Response.json({ messageId: 'test' }, { status: 201 })
    }
    if (url.pathname.endsWith('mambo_account_throttle')) {
      const body = await req.json()
      rateScopes.add(body.p_scope)
      assert.match(body.p_subject, /^[a-f0-9]{64}$/)
      return Response.json(true)
    }
    if (url.pathname.endsWith('mambo_issue_account_activation')) {
      const body = await req.json()
      assert.match(body.p_digest, /^[a-f0-9]{64}$/)
      issued.set(body.p_digest, { username: body.p_username, email: body.p_email, user_id: null })
      return Response.json(true)
    }
    if (url.pathname.endsWith('mambo_activation_link_available')) {
      const { p_digest } = await req.json()
      return Response.json(issued.has(p_digest))
    }
    if (url.pathname.endsWith('mambo_consume_account_activation')) {
      const { p_digest } = await req.json()
      const activation = issued.get(p_digest)
      issued.delete(p_digest)
      return Response.json(activation ? [activation] : [])
    }
    if (url.pathname.endsWith('admin/users')) {
      created.push(await req.json())
      return Response.json({ id: 'fixture' })
    }
    if (url.pathname.endsWith('mambo_account_directory')) {
      const body = await req.json()
      return Response.json(identities.filter(identity => identity.contact_email === body.p_email &&
        (!body.p_username || identity.username === body.p_username)))
    }
    if (url.pathname.endsWith('admin/generate_link')) {
      const body = await req.json()
      assert.equal(body.type, 'recovery')
      generatedFor.push(body.email)
      return Response.json({ hashed_token: token, id: 'fixture' })
    }
    throw new Error('Unexpected mock request ' + url.pathname)
  }
  try {
    const handler = await loadHandler(() => import('../supabase/functions/mambo-account/index.ts'))
    const request = (action: string, fields: Record<string, string>) => handler(new Request('https://supabase.example', {
      method: 'POST',
      headers: { Origin: 'https://mambooj.io.vn', 'CF-Connecting-IP': '192.0.2.1' },
      body: JSON.stringify({ action, captcha: action, email: mailbox, ...fields }),
    }))
    const missing = await request('forgot-password', {})
    assert.equal(missing.status, 400)
    for (const fields of [{ username: 'OtherName' }, { username: 'MissingName' }]) {
      const result = await request('forgot-password', fields)
      assert.deepEqual(await result.json(), { ok: true })
      await Promise.all(background.splice(0))
    }
    assert.deepEqual(generatedFor, [identities[1].auth_email])
    assert.equal(emails.length, 1)
    assert.match(emails[0].textContent, new RegExp('https://mambooj.io.vn/#/account/reset\\?token=' + token))
    assert.deepEqual(emails[0].to, [{ email: mailbox }])
    assert.equal(emails[0].sender.email, 'noreply@mambooj.io.vn')
    const usernames = await request('forgot-username', { username: 'FirstName' })
    assert.deepEqual(await usernames.json(), { ok: true })
    await Promise.all(background.splice(0))
    assert.deepEqual(emails[1].to, [{ email: mailbox }])
    assert.match(emails[1].textContent, /FirstName\nOtherName/)
    assert.doesNotMatch(emails[1].textContent, /@accounts\.mambo\.invalid/)
    assert.deepEqual([...rateScopes].sort(), ['mail_account', 'mail_address', 'mail_global', 'mail_ip'])

    const signedUp = await request('signup', { username: 'NewShared' })
    assert.deepEqual(await signedUp.json(), { ok: true })
    await Promise.all(background.splice(0))
    assert.equal(created.length, 0)
    const activationLink = emails[2].textContent.match(/https:\/\/mambooj\.io\.vn\/#\/account\/activate\?token=([a-f0-9]{64})/)
    assert.ok(activationLink)
    const [digest] = issued.keys()
    assert.notEqual(digest, activationLink[1])
    const fields = { password: 'Valid-Test1!', token: activationLink[1] }
    const check = () => request('activation-link-status', { token: fields.token }).then(response => response.json())
    assert.deepEqual(await check(), { available: true })
    const activated = await request('activate', fields)
    assert.equal(activated.status, 200)
    assert.match(created[0].email, /^a[a-f0-9]{32}@accounts\.mambo\.invalid$/)
    assert.equal(created[0].password, fields.password)
    assert.deepEqual(created[0].app_metadata.mambo_login, { username: 'NewShared', email: mailbox, method: 'shared_email' })
    assert.deepEqual(await check(), { available: false })
    assert.equal((await request('activate', fields)).status, 400)
    assert.equal(created.length, 1)
  } finally {
    globalThis.fetch = fetchOriginal
    Reflect.deleteProperty(globalThis, 'EdgeRuntime')
    for (const key of ['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY',
      'MAMBO_TURNSTILE_SECRET','MAMBO_BREVO_API_KEY']) Deno.env.delete(key)
  }
})

Deno.test('Auth email hook checks the signature and rejects direct delivery', async () => {
  const secret = btoa('test-secret-used-only-by-the-test')
  Deno.env.set('MAMBO_SEND_EMAIL_HOOK_SECRET', 'v1,whsec_' + secret)
  try {
    const handler = await loadHandler(() => import('../supabase/functions/mambo-send-email-hook/index.ts'))
    const webhook = new Webhook(secret)
    const payload = '{"user":{"email":"shared@example.com"}}'
    const now = new Date()
    const headers = {
      'webhook-id': 'fixture',
      'webhook-timestamp': String(Math.floor(now.getTime() / 1000)),
      'webhook-signature': webhook.sign('fixture', now, payload),
    }
    const request = (body: string) => handler(new Request('https://supabase.example', { method: 'POST', headers, body }))
    assert.equal((await request(payload + ' ')).status, 401)
    assert.equal((await request(payload)).status, 403)
  } finally {
    Deno.env.delete('MAMBO_SEND_EMAIL_HOOK_SECRET')
  }
})
