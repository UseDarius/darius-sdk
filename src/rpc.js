// A minimal JSON-RPC client for reads. It never signs and never sends a
// transaction: writes belong to the user's own wallet.
//
// setRpcUrl() points it at another endpoint, for example your own node.

import { CHAIN } from './addresses.js'

let endpoint = CHAIN.rpcUrl
let nextId = 1

export function setRpcUrl(url) {
  endpoint = String(url)
}

export async function rpcBatch(calls, { timeoutMs = 20_000 } = {}) {
  if (!calls.length) return []
  const payload = calls.map((c) => ({ jsonrpc: '2.0', id: nextId++, method: c.method, params: c.params || [] }))
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`rpc HTTP ${res.status}`)
  const json = await res.json()
  const byId = new Map((Array.isArray(json) ? json : [json]).map((r) => [r.id, r]))
  return payload.map((p) => byId.get(p.id) ?? { id: p.id, error: { message: 'no response' } })
}

export async function rpc(method, params = [], opts) {
  const [out] = await rpcBatch([{ method, params }], opts)
  if (out.error) throw new Error(`${method}: ${out.error.message || JSON.stringify(out.error)}`)
  return out.result
}

export function ethCall(to, data, block = 'latest') {
  return rpc('eth_call', [{ to, data }, block])
}

/** Batched eth_call. A reverted call comes back as null instead of throwing. */
export async function callMany(calls, block = 'latest') {
  const out = await rpcBatch(calls.map((c) => ({ method: 'eth_call', params: [{ to: c.to, data: c.data }, block] })))
  return out.map((r) => (r.error ? null : r.result))
}
