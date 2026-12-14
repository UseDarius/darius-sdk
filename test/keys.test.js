import test from 'node:test'
import assert from 'node:assert/strict'
import { keys } from '../src/index.js'

const WAD = 10n ** 18n

test('the first key is free and key k costs (k-1)^2 / 16000 ETH', () => {
  assert.equal(keys.price(0, 1), 0n)
  for (const s of [1, 4, 10, 20, 32, 64, 100]) {
    assert.equal(keys.price(s, 1), (BigInt(s) ** 2n * WAD) / 16000n)
  }
})

test('price is additive over a window', () => {
  for (const [s, a, b] of [[1, 3, 4], [10, 1, 9], [50, 25, 25]]) {
    assert.equal(keys.price(s, a + b), keys.price(s, a) + keys.price(s + a, b))
  }
})

test('fees are 5% + 5%, and a round trip loses exactly the fees', () => {
  const p = keys.price(10, 5)
  const f = keys.feeOf(p)
  assert.equal(f.protocol, (p * 500n) / 10000n)
  assert.equal(f.subject, (p * 500n) / 10000n)
  assert.equal(keys.buyCost(10, 5) - keys.sellPayout(15, 5), 2n * f.total)
})

test('the last key cannot be sold', () => {
  assert.throws(() => keys.sellPayout(1, 1), /CannotSellLastKey/)
})

test('every function and event has a selector and a topic', () => {
  for (const sel of Object.values(keys.KEYS_ABI.selectors)) assert.match(sel, /^0x[0-9a-f]{8}$/)
  for (const t of Object.values(keys.KEYS_ABI.topics)) assert.match(t, /^0x[0-9a-f]{64}$/)
})
