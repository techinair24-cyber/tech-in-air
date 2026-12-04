function isEmailAddress(value) {
  return typeof value === 'string' &&
    value.length <= 254 &&
    /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value)
}

function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return btoa(binary)
}

function wrapBase64(value) {
  return value.match(/.{1,76}/g)?.join('\r\n') || ''
}

export function buildGmailRawMessage({ from, to, subject, text, html }) {
  if (!isEmailAddress(from) || !isEmailAddress(to)) {
    throw new TypeError('A valid sender and recipient address are required.')
  }
  if (![subject, text, html].every((value) => typeof value === 'string')) {
    throw new TypeError('Email subject and content are required.')
  }

  const boundary = `tech-in-air-${crypto.randomUUID()}`
  const mimeMessage = [
    `From: Tech in Air <${from}>`,
    `To: <${to}>`,
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(base64Utf8(text)),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(base64Utf8(html)),
    `--${boundary}--`,
    ''
  ].join('\r\n')

  return base64Utf8(mimeMessage)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

async function responseJson(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function sendGmailEmail({
  to,
  subject,
  text,
  html,
  env,
  fetchImpl = fetch
}) {
  const clientId = env.GMAIL_CLIENT_ID
  const clientSecret = env.GMAIL_CLIENT_SECRET
  const refreshToken = env.GMAIL_REFRESH_TOKEN
  const sender = env.GMAIL_SENDER_EMAIL

  if (!clientId || !clientSecret || !refreshToken || !sender ||
      !isEmailAddress(sender) || !isEmailAddress(to)) {
    return { ok: false, errorCode: 'email_configuration_incomplete' }
  }

  let tokenResponse
  try {
    tokenResponse = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      })
    })
  } catch {
    return { ok: false, errorCode: 'gmail_token_request_failed' }
  }

  const tokenData = await responseJson(tokenResponse)
  if (!tokenResponse.ok || typeof tokenData?.access_token !== 'string') {
    return { ok: false, errorCode: 'gmail_token_refresh_failed' }
  }

  const raw = buildGmailRawMessage({ from: sender, to, subject, text, html })
  let sendResponse
  try {
    sendResponse = await fetchImpl(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ raw })
      }
    )
  } catch {
    return { ok: false, errorCode: 'gmail_provider_request_failed' }
  }

  const messageData = await responseJson(sendResponse)
  if (!sendResponse.ok) {
    return { ok: false, errorCode: 'gmail_provider_failed' }
  }

  return {
    ok: true,
    messageId: typeof messageData?.id === 'string' ? messageData.id : null
  }
}
