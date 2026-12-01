import { Webhook } from 'npm:standardwebhooks@1.0.0'

function reply(status: number, message: string) {
  return Response.json({ error: { http_code: status, message } }, { status })
}

// GoTrue's public mail flows cannot apply the MamboOJ recipient and CAPTCHA rules.
// Even a genuine Auth event must use the MamboOJ flow to send mail.
Deno.serve(async request => {
  if (request.method !== 'POST') return reply(405, 'Method not allowed')
  const secret = Deno.env.get('MAMBO_SEND_EMAIL_HOOK_SECRET')
  if (!secret?.startsWith('v1,whsec_')) return reply(503, 'Hook unavailable')

  try {
    const payload = await request.text()
    const headers = Object.fromEntries(request.headers)
    new Webhook(secret.slice('v1,whsec_'.length)).verify(payload, headers)
  } catch {
    return reply(401, 'Invalid hook signature')
  }

  return reply(403, 'Request account email through MamboOJ')
})
