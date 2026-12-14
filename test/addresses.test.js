import test from 'node:test'
import assert from 'node:assert/strict'
import { ADDR, CHAIN, keysDeployed, lensDeployed } from '../src/index.js'

test('chain is Robinhood Chain mainnet', () => {
  assert.equal(CHAIN.id, 4663)
  assert.equal(CHAIN.hexId, '0x' + (4663).toString(16))
})

test('every address is 20 bytes and the Darius contracts are set', () => {
  const flat = Object.values(ADDR).map((v) => (typeof v === 'string' ? v : v.address))
  for (const a of flat) assert.match(a, /^0x[0-9a-fA-F]{40}$/)
  assert.ok(keysDeployed() && lensDeployed())
})
