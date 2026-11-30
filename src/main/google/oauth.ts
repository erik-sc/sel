import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'

/**
 * OAuth 2.0 for installed apps, as Google describes it: the system browser signs in, the answer
 * comes back to a loopback address (127.0.0.1, a port the system picks), and the code is
 * exchanged with a PKCE verifier (S256). Free of Electron: the browser is opened by the caller,
 * and `fetch` is handed in, so tests never reach the network.
 */

export const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
export const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
export const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke'
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/** Why signing in or refreshing failed, in a word the service turns into a sentence. */
export type OAuthFailure = 'offline' | 'revoked' | 'denied' | 'timeout' | 'state' | 'failed'

export class OAuthError extends Error {
  constructor(
    readonly reason: OAuthFailure,
    message: string = reason
  ) {
    super(message)
    this.name = 'OAuthError'
  }
}

export function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** A PKCE verifier (43 characters of base64url, from 32 random bytes) and its S256 challenge. */
export function pkcePair(random: (size: number) => Uint8Array = randomBytes): { verifier: string; challenge: string } {
  const verifier = base64url(random(32))
  const challenge = base64url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

/** A value for `state`: what the answer must carry back. */
export function randomState(random: (size: number) => Uint8Array = randomBytes): string {
  return base64url(random(16))
}

/** The address of Google's sign-in for this client, asking for offline access to read calendars. */
export function authUrl(input: { clientId: string; redirectUri: string; challenge: string; state: string; hint?: string }): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    response_type: 'code',
    scope: CALENDAR_SCOPE,
    code_challenge: input.challenge,
    code_challenge_method: 'S256',
    state: input.state,
    access_type: 'offline',
    // A refresh token comes only with consent: asking for it every time makes sure there is one.
    prompt: 'consent'
  })
  if (input.hint) params.set('login_hint', input.hint)
  return `${AUTH_ENDPOINT}?${params.toString()}`
}

export interface Tokens {
  accessToken: string
  /** Epoch ms after which the access token is no good. */
  expiresAt: number
  refreshToken: string
}

async function post(fetch: Fetch, url: string, body: Record<string, string>): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body).toString(),
      signal: AbortSignal.timeout(20_000)
    })
  } catch {
    throw new OAuthError('offline')
  }
}

async function tokensFrom(response: Response, now: number, refreshToken?: string): Promise<Tokens> {
  let data: Record<string, unknown> = {}
  try {
    data = (await response.json()) as Record<string, unknown>
  } catch {
    // An answer that is not JSON is a failure below.
  }
  if (!response.ok) {
    // The refresh token was revoked, expired (7 days in Testing) or belongs to another client.
    if (data['error'] === 'invalid_grant' || data['error'] === 'unauthorized_client' || data['error'] === 'invalid_client')
      throw new OAuthError('revoked')
    throw new OAuthError('failed', `token endpoint answered ${response.status}`)
  }
  const accessToken = data['access_token']
  const expiresIn = data['expires_in']
  const refresh = typeof data['refresh_token'] === 'string' ? data['refresh_token'] : refreshToken
  if (typeof accessToken !== 'string' || !accessToken || !refresh) throw new OAuthError('failed', 'token answer without tokens')
  const seconds = typeof expiresIn === 'number' && Number.isFinite(expiresIn) ? expiresIn : 3600
  return { accessToken, refreshToken: refresh, expiresAt: now + seconds * 1000 }
}

export interface Client {
  clientId: string
  /** Google's "Desktop app" clients come with one, and the token endpoint asks for it. */
  clientSecret?: string
}

function clientFields(client: Client): Record<string, string> {
  return client.clientSecret ? { client_id: client.clientId, client_secret: client.clientSecret } : { client_id: client.clientId }
}

/** Exchanges the code the loopback received for tokens. */
export async function exchangeCode(
  fetch: Fetch,
  client: Client,
  input: { code: string; verifier: string; redirectUri: string },
  now: number
): Promise<Tokens> {
  const response = await post(fetch, TOKEN_ENDPOINT, {
    ...clientFields(client),
    code: input.code,
    code_verifier: input.verifier,
    grant_type: 'authorization_code',
    redirect_uri: input.redirectUri
  })
  return tokensFrom(response, now)
}

/** A new access token from the refresh token; the refresh token stays unless Google sends another. */
export async function refreshAccess(fetch: Fetch, client: Client, refreshToken: string, now: number): Promise<Tokens> {
  const response = await post(fetch, TOKEN_ENDPOINT, {
    ...clientFields(client),
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  })
  return tokensFrom(response, now, refreshToken)
}

/** Whether the access token must be refreshed before use: expired, or within a minute of it. */
export function needsRefresh(tokens: Pick<Tokens, 'accessToken' | 'expiresAt'>, now: number): boolean {
  return !tokens.accessToken || tokens.expiresAt - 60_000 <= now
}

/** Tells Google to forget the sign-in. Best effort: offline, the tokens are forgotten here anyway. */
export async function revoke(fetch: Fetch, token: string): Promise<void> {
  try {
    await post(fetch, REVOKE_ENDPOINT, { token })
  } catch {
    // Nothing to do: the caller forgets the tokens either way.
  }
}

/**
 * What the browser brought back to the loopback address: the code, or why there is none. `path`
 * is the request's path and query.
 */
export function readRedirect(path: string, state: string): { code: string } | { error: OAuthFailure } | null {
  let url: URL
  try {
    url = new URL(path, 'http://127.0.0.1')
  } catch {
    return null
  }
  if (url.pathname !== '/') return null
  const params = url.searchParams
  if (!params.has('code') && !params.has('error')) return null
  if (params.get('state') !== state) return { error: 'state' }
  if (params.has('error')) return { error: params.get('error') === 'access_denied' ? 'denied' : 'failed' }
  const code = params.get('code') ?? ''
  return code ? { code } : { error: 'failed' }
}

const PAGE = (title: string, text: string): string =>
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>sel</title>` +
  `<body style="font:16px -apple-system,'SF Pro Text',Inter,system-ui,sans-serif;background:#f2f2f7;color:#1c1c1e;display:grid;place-items:center;height:100vh;margin:0">` +
  `<div style="background:#fff;border-radius:14px;padding:28px 32px;max-width:420px;text-align:center"><h1 style="font-size:22px;margin:0 0 8px">${title}</h1>` +
  `<p style="color:#6c6c70;margin:0">${text}</p></div></body></html>`

export interface Loopback {
  redirectUri: string
  /** The code, once the browser comes back; rejects with an OAuthError (denied, state, timeout). */
  code: Promise<string>
  close(): void
}

/**
 * Listens on 127.0.0.1, on a port the system picks, for the browser's way back. Answers it with a
 * short page in pt-BR and closes. Gives up after `timeoutMs`.
 */
export function listenForCode(state: string, timeoutMs = 5 * 60_000): Promise<Loopback> {
  return new Promise((resolve, reject) => {
    let settle: { ok: (code: string) => void; fail: (error: OAuthError) => void } | null = null
    const code = new Promise<string>((ok, fail) => {
      settle = { ok, fail }
    })
    // Handled by whoever awaits it; never an unhandled rejection when nobody does.
    code.catch(() => undefined)
    let done = false
    const server: Server = createServer((request, response) => {
      const answer = done ? null : readRedirect(request.url ?? '/', state)
      // Not the browser's way back for this sign-in (another page, or a forged or stale state):
      // 404, and the flow keeps waiting for the real one.
      if (!answer || ('error' in answer && answer.error === 'state')) {
        response.writeHead(404).end()
        return
      }
      done = true
      const ok = 'code' in answer
      // Closed once the page has gone out, so the browser gets all of it.
      response.on('finish', finish)
      response.on('close', finish)
      response.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' })
      response.end(
        ok
          ? PAGE('Conectado', 'Pode fechar esta aba e voltar ao sel.')
          : PAGE('Não conectou', 'O Google não autorizou o acesso. Volte ao sel para tentar de novo.')
      )
      if ('code' in answer) settle?.ok(answer.code)
      else settle?.fail(new OAuthError(answer.error))
    })
    const timer = setTimeout(() => {
      done = true
      finish()
      settle?.fail(new OAuthError('timeout'))
    }, timeoutMs)
    let closed = false
    const finish = (): void => {
      if (closed) return
      closed = true
      clearTimeout(timer)
      server.close()
      server.closeAllConnections?.()
    }
    server.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        finish()
        reject(new Error('no loopback port'))
        return
      }
      resolve({
        redirectUri: `http://127.0.0.1:${address.port}`,
        code,
        close: () => {
          if (done) return
          done = true
          finish()
          settle?.fail(new OAuthError('timeout'))
        }
      })
    })
  })
}
