import { setTimeout as sleep } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'

const sandbox = 'https://d2fx6o52qv8n2b.cloudfront.net'
const windows = new Map()

async function reserve(key) {
  if (!windows.has(key)) windows.set(key, [])
  const times = windows.get(key)
  while (true) {
    const now = performance.now()
    if (times.resumeAt > now) {
      await sleep(times.resumeAt - now)
      continue
    }
    while (times.length && now - times[0] >= 60_100) times.shift()
    if (times.length < 30) {
      times.push(now)
      return
    }
    await sleep(60_100 - (now - times[0]))
  }
}

function retryDelay(header) {
  if (!header) return 0
  const seconds = Number(header)
  return Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now() || 0
}

export async function request(key, path, body, idempotencyKey, evaluation=false) {
  const base = evaluation ? sandbox : (process.env.TMS_BASE_URL || sandbox).replace(/\/$/, "")
  const write = body !== undefined
  if (write && !idempotencyKey) throw new Error('Missing TMS idempotency key')
  const headers = { Authorization: 'Bearer ' + key }
  if (write) {
    headers['Content-Type'] = 'application/json'
    headers['Idempotency-Key'] = idempotencyKey
  }
  const payload = JSON.stringify(body)
  for (let attempt = 0; attempt < 5; attempt++) {
    await reserve(key)
    let delay = 0
    let status
    try {
      const response = await fetch(base + path, {
        method: write ? 'POST' : 'GET',
        headers,
        body: payload,
        redirect: 'error',
        signal: AbortSignal.timeout(12_000)
      })
      status = response.status
      delay = retryDelay(response.headers.get('Retry-After'))
      if (status === 429) {
        const times = windows.get(key)
        times.resumeAt = Math.max(times.resumeAt || 0, performance.now() + Math.max(delay, 1000))
      }
      if (response.ok) return response.status === 204 ? {} : await response.json()
      await response.body?.cancel()
    } catch {
      // A lost response may follow a successful write. Reuse the exact request.
    }
    if (status >= 400 && status < 500 && status !== 429 && status !== 408) {
      throw Object.assign(new Error('TMS rejected request (' + status + ')'), { status })
    }
    if (attempt < 4) await sleep(Math.max(delay, 300 * 2 ** attempt + Math.random() * 200))
  }
  throw Object.assign(new Error('TMS unavailable after retries'), { status: 503 })
}

export async function page(key, num = 1, awb, evaluation=false) {
  const query = new URLSearchParams({ status: 'open', page: num, per_page: 50 })
  if (awb) query.set('awb', awb)
  const result = await request(key, '/v1/ndr?' + query,undefined,undefined,evaluation)
  if (!Array.isArray(result.data)) throw new Error('Invalid TMS feed')
  return { events: result.data, next: result.next_page }
}

