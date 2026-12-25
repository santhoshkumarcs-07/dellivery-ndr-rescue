import { randomBytes } from 'node:crypto'
import { writeFile, access } from 'node:fs/promises'

const file = new URL('.env', import.meta.url)
const exists = await access(file).then(() => true, () => false)
if (exists) throw new Error('Existing .env detected')
const response = await fetch('https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'AccioJob Dellivery NDR Rescue' }),
  signal: AbortSignal.timeout(15_000)
})
if (!response.ok) throw new Error('Tenant provisioning failed (' + response.status + ')')
const { api_key } = await response.json()
if (!api_key || /[\r\n]/.test(api_key)) throw new Error('Invalid tenant key')
const password = randomBytes(24).toString('hex')
await writeFile(file, [
  'TMS_API_KEY=' + api_key,
  'OPS_PASSWORD=' + password,
  'EVAL_ENABLED=true',
  ''
].join('\n'), { flag: 'wx', mode: 0o600 })
console.log('Sandbox credentials saved to .env')
