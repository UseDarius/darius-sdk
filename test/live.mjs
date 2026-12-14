// Checks against live Robinhood Chain: chain id, bytecode at every address, and
// that the key curve in JS matches the contract's own getPrice.
//   node test/live.mjs            (RPC_URL=... to use another endpoint)
import { ADDR, rpc, ethCall, keys, abi, setRpcUrl } from '../src/index.js'

if (process.env.RPC_URL) setRpcUrl(process.env.RPC_URL)

const id = parseInt(await rpc('eth_chainId'), 16)
if (id !== 4663) throw new Error('wrong chain ' + id)
const flat = Object.entries(ADDR).filter(([k]) => k !== 'native').map(([k, v]) => [k, typeof v === 'string' ? v : v.address])
for (const [k, a] of flat) {
  const code = await rpc('eth_getCode', [a, 'latest'])
  if (!code || code === '0x') throw new Error(`no code at ${k} ${a}`)
}
for (const [s, n] of [[1, 1], [10, 1], [100, 3]]) {
  const onchain = abi.decodeParams(['uint256'], await ethCall(ADDR.keys.address, keys.encodeGetPrice(s, n)))[0]
  if (onchain !== keys.price(s, n)) throw new Error(`curve mismatch at ${s},${n}`)
}
console.log(`ok: chain 4663, code at ${flat.length} addresses, curve matches getPrice`)
