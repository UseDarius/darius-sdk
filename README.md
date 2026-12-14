# darius-sdk

A small, read-only JavaScript client for [Darius](https://darius.gold) on **Robinhood Chain** (chain id `4663`).

It prices clan keys exactly as the contract does, decodes `DariusKeys` and `DariusLens` reads and events, encodes calls, and carries the Uniswap v3/v4 tick math. It is a slice of the code darius.gold runs, published so anyone can check the numbers the site shows against the chain.

- **No dependencies, no build step.** Plain ES modules for Node 20+ and the browser.
- **Read-only.** It never signs and never sends a transaction. Writes belong to your own wallet.
- **Exact.** Prices are BigInt wei, computed in the contract's own order of operations.

```bash
git clone https://github.com/UseDarius/darius-sdk
cd darius-sdk
npm test              # unit tests, offline
npm run live          # checks against live Robinhood Chain
npm run example       # lists clans with the price of their next key
```

---

## Contents

- [Quick start](#quick-start)
- [Modules](#modules)
- [Key prices](#key-prices)
- [Reading DariusKeys](#reading-dariuskeys)
- [Reading positions with DariusLens](#reading-positions-with-dariuslens)
- [Encoding a transaction for a wallet](#encoding-a-transaction-for-a-wallet)
- [RPC](#rpc)
- [Addresses](#addresses)
- [What is not in this package](#what-is-not-in-this-package)
- [Links](#links)

---

## Quick start

```js
import { ADDR, ethCall, keys } from './src/index.js'

// How many clans and traders exist
const count = keys.decodeUint(await ethCall(ADDR.keys.address, keys.encodeSubjectCount()))

// The first one, with its next key price
const clan = keys.decodeSubject(await ethCall(ADDR.keys.address, keys.encodeGetSubject(1)))
console.log(clan.name, clan.supply, clan.memberCount, clan.nextBuyPrice) // nextBuyPrice in wei
```

```
$ npm run example
DariusKeys 0x6E411C5Fa42feC07B3De269deB5897b0A93Ad864: 1 subjects
#1 clan   Darius clans             supply    2  members 1  next key 0.000250 ETH
key #11 before fees: 0.006250 ETH  with fees: 0.006875 ETH
```

---

## Modules

| Module | What it holds |
|---|---|
| `addresses` | `CHAIN`, `ADDR` (Darius, Uniswap, WETH, USDG, Permit2, Multicall3), `TOKEN`, explorer links |
| `keys` | the curve (`price`, `buyCost`, `sellPayout`, `feeOf`), `LIMITS`, every selector, topic and error of `DariusKeys`, call encoders, view and log decoders |
| `lens` | `DariusLens` reads: v3 and v4 positions by owner or id, pool states in batches |
| `uniswap` | tick and sqrt-price math, liquidity for amounts and back, v4 `poolId`, fee tiers and tick spacing |
| `abi` | a minimal ABI encoder and decoder: uints, ints, addresses, bools, bytes, strings, tuples, arrays |
| `keccak` | keccak-256, function selectors, EIP-55 checksums |
| `rpc` | `rpc`, `rpcBatch`, `ethCall`, `callMany`, `setRpcUrl` |

Everything is exported from `src/index.js`: `ADDR`, `CHAIN` and the RPC helpers at the top level, the rest as namespaces (`keys`, `lens`, `uniswap`, `abi`, `keccak`).

---

## Key prices

Every clan and trader on `DariusKeys` uses one curve. The price of keys `supply .. supply + amount - 1` is `sum of i^2 * 1 ether / 16000`, so key `k` costs `(k - 1)^2 / 16,000` ETH before fees. Buyers pay 10% on top and sellers receive 10% less: 5% to the protocol, 5% to the subject.

```js
import { keys } from './src/index.js'

keys.price(10, 1)       // 6250000000000000n   key #11 before fees (0.00625 ETH)
keys.buyCost(10, 1)     // 6875000000000000n   what a buyer pays at supply 10
keys.sellPayout(11, 1)  // 5625000000000000n   what a seller receives at supply 11
keys.feeOf(keys.price(10, 1)) // { protocol, subject, total }
```

`price` uses the closed form of the sum of squares and multiplies by 1e18 before dividing by 16,000, as the contract does, so the quote is the exact wei the chain charges. `sellPayout` refuses to quote selling the last key, as the contract does. `npm run live` compares `price` with the contract's own `getPrice` on chain.

---

## Reading DariusKeys

```js
import { ADDR, ethCall, callMany, keys } from './src/index.js'
const K = ADDR.keys.address

const page = keys.decodeSubjectsPage(await ethCall(K, keys.encodeSubjectsPage(1, 20)))
const members = keys.decodeAddresses(await ethCall(K, keys.encodeMembersOf(1)))
const pledges = keys.decodePledges(await ethCall(K, keys.encodePledges(1)))
const pending = keys.decodeUint(await ethCall(K, keys.encodePendingRevenue(1, members[0])))
```

A subject decodes to `{ id, kind, kindName, owner, name, uri, supply, holderCount, memberCount, accrued, released, nextBuyPrice, positionCount }`.

Events: fetch logs for `ADDR.keys.address` from `ADDR.keys.deployBlock` with `eth_getLogs`, then `keys.decodeLog(log)` turns each into a named record (`Trade`, `SubjectCreated`, `MemberAdded`, `Post`, `PositionPledged` and the rest). `keys.KEYS_ABI.topics` gives every topic0.

Reverts: `keys.errorName(revertData)` turns revert data into the contract's error name, such as `InsufficientPayment` or `PostTooSoon`.

---

## Reading positions with DariusLens

```js
import { lens } from './src/index.js'

const v3 = await lens.v3Positions(owner)          // a wallet's v3 positions with pool state, in one call
const pools = await lens.v3PoolStates([poolA, poolB])
```

Each v3 position comes back with its ticks, liquidity, owed fees, pool, the pool's current price and tick, and an `ok` flag that is `false` for a dead pool instead of failing the batch. The lens reads up to 250 items per call.

---

## Encoding a transaction for a wallet

The encoders return calldata. Sending it is your wallet's job:

```js
import { ADDR, keys } from './src/index.js'

const tx = {
  to: ADDR.keys.address,
  data: keys.encodeBuy(1, 1),
  value: '0x' + keys.buyCost(currentSupply, 1).toString(16),
}
// await window.ethereum.request({ method: 'eth_sendTransaction', params: [{ from, ...tx }] })
```

Simulate with `eth_call` first: a revert caught there costs nothing.

---

## RPC

Reads go to `https://rpc.mainnet.chain.robinhood.com` by default. Point them somewhere else with `setRpcUrl(url)`, or `RPC_URL=... npm run live` for the scripts.

Some ISPs hijack DNS for the public RPC host. If requests fail with a certificate that names another host, use a resolver over HTTPS or your own endpoint.

---

## Addresses

| | |
|---|---|
| `DariusKeys` | `0x6E411C5Fa42feC07B3De269deB5897b0A93Ad864` |
| `DariusLens` | `0xb5f6759F2CD24D41A2c1a6a5859F3D8B3F814a80` |
| `DariusRouter` | `0x8D25Bf8C5480813329B96325bceda08b0D27fFb2` |
| `DariusV4Router` | `0x60E497e9dc075CdA609A07f3a49e221d7b5532b1` |
| `DariusLaunch` | `0x126Edc233B73E28Cb25c8028923d4EA86b0FA1F0` |
| `$DARIUS` | `0x4DC8F07734D7AAC3510c3bD51686B29Cd7171562` |

Explorer: [robinhoodchain.blockscout.com](https://robinhoodchain.blockscout.com). The Uniswap, WETH and USDG addresses are in `src/addresses.js`.

---

## What is not in this package

This is the read side. The ladder engine that splits a range into bins and mints them, the venue aggregator, the launch and swap clients, the indexer and the app itself stay in the darius.gold codebase. The contracts are in [UseDarius/darius-contracts](https://github.com/UseDarius/darius-contracts).

---

## Links

- App: [darius.gold](https://darius.gold)
- Docs: [darius.gold/docs](https://darius.gold/docs)
- Contracts: [UseDarius/darius-contracts](https://github.com/UseDarius/darius-contracts)
- Telegram bot: [t.me/darius_gold_bot](https://t.me/darius_gold_bot)
- X: [@UseDarius](https://x.com/UseDarius)

## License

MIT. See [LICENSE](LICENSE).

Nothing here is financial advice.
