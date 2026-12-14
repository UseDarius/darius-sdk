// List the first clans and traders on DariusKeys, with the price of each one's next key.
//   node examples/clans.mjs       (RPC_URL=... to use another endpoint)
import { ADDR, ethCall, keys, setRpcUrl } from '../src/index.js'

if (process.env.RPC_URL) setRpcUrl(process.env.RPC_URL)

const fmt = (wei) => (Number(wei) / 1e18).toFixed(6) + ' ETH'

const count = keys.decodeUint(await ethCall(ADDR.keys.address, keys.encodeSubjectCount()))
console.log(`DariusKeys ${ADDR.keys.address}: ${count} subjects`)

const n = Math.min(Number(count), 20)
if (n > 0) {
  const page = keys.decodeSubjectsPage(await ethCall(ADDR.keys.address, keys.encodeSubjectsPage(1, n)))
  for (const s of page) {
    console.log(`#${s.id} ${s.kindName.padEnd(6)} ${s.name.padEnd(24)} supply ${String(s.supply).padStart(4)}  members ${s.memberCount}  next key ${fmt(s.nextBuyPrice)}`)
  }
}

// The curve needs no RPC at all: what the 11th key costs, fees included.
console.log('key #11 before fees:', fmt(keys.price(10, 1)), ' with fees:', fmt(keys.buyCost(10, 1)))
