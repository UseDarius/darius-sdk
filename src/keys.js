// DariusKeys client: the key curve, the fee split, every selector, topic and
// error of the contract, and decoders for its views and events.
//
// Mirrors contracts/src/DariusKeys.sol in UseDarius/darius-contracts. Anything
// here that duplicates the contract - the curve, the fee split, the limits - is
// a deliberate mirror: the JS gives instant feedback, the chain is the truth,
// and the tests hold the two together.

import { ADDR, keysDeployed } from './addresses.js'
import { encodeCall, decodeParams } from './abi.js'
import { selector, keccak256Utf8, checksumAddress } from './keccak.js'

// ------------------------------------------------------------- constants

/** Immutable economics, identical to the contract's public constants. */
export const CURVE_DIVISOR = 16_000n
export const PROTOCOL_FEE_BPS = 500n
export const SUBJECT_FEE_BPS = 500n
export const BPS = 10_000n
export const WAD = 10n ** 18n

export const LIMITS = {
  maxTrade: 1_000,
  maxMembers: 64,
  maxPositions: 256,
  maxPostBytes: 280,
  maxNameBytes: 64,
  maxUriBytes: 256,
}

export const KIND = { Clan: 0, Trader: 1 }
export const KIND_NAME = ['clan', 'trader']

/** Canonical position managers, compile-time constants in the contract. */
export const POSM = { 3: ADDR.v3PositionManager, 4: ADDR.v4Posm }

// ---------------------------------------------------------------- ABI

const FUNCTIONS = {
  getPrice: 'getPrice(uint256,uint256)',
  getBuyPrice: 'getBuyPrice(uint256,uint256)',
  getSellPrice: 'getSellPrice(uint256,uint256)',
  getBuyPriceAfterFee: 'getBuyPriceAfterFee(uint256,uint256)',
  getSellPriceAfterFee: 'getSellPriceAfterFee(uint256,uint256)',
  createClan: 'createClan(string,string)',
  claimTrader: 'claimTrader(string,string)',
  setProfile: 'setProfile(uint256,string,string)',
  transferOwnership: 'transferOwnership(uint256,address)',
  buy: 'buy(uint256,uint256)',
  sell: 'sell(uint256,uint256,uint256)',
  addMember: 'addMember(uint256,address)',
  removeMember: 'removeMember(uint256,address)',
  pendingRevenue: 'pendingRevenue(uint256,address)',
  claim: 'claim(uint256)',
  withdraw: 'withdraw()',
  pledgePosition: 'pledgePosition(uint256,uint8,uint256)',
  unpledgePosition: 'unpledgePosition(uint256,uint8,uint256)',
  pledges: 'pledges(uint256)',
  withdrawProtocolFees: 'withdrawProtocolFees()',
  setProtocolFeeDestination: 'setProtocolFeeDestination(address)',
  post: 'post(uint256,string)',
  getSubject: 'getSubject(uint256)',
  subjectCount: 'subjectCount()',
  subjectsPage: 'subjectsPage(uint256,uint256)',
  membersOf: 'membersOf(uint256)',
  holderCount: 'holderCount(uint256)',
  keysBalance: 'keysBalance(uint256,address)',
  isMember: 'isMember(uint256,address)',
  traderSubjectOf: 'traderSubjectOf(address)',
  withdrawable: 'withdrawable(address)',
  protocolFeesOwed: 'protocolFeesOwed()',
  protocolFeeDestination: 'protocolFeeDestination()',
  nextSubjectId: 'nextSubjectId()',
  pledgedTo: 'pledgedTo(uint8,uint256)',
  memberDebt: 'memberDebt(uint256,address)',
  lastPostBlock: 'lastPostBlock(address)',
}

/**
 * Event signatures, verbatim from the contract. The topic is keccak of this
 * exact string, so a stray space or a renamed type here silently indexes
 * nothing - which is why test/format.js checks the Trade topic against a
 * hand-built log rather than trusting this table.
 *
 * `indexed` lists which params live in topics (in order); `data` the rest,
 * with the field names the decoder emits.
 */
const EVENTS = {
  SubjectCreated: {
    sig: 'SubjectCreated(uint256,uint8,address,string,string)',
    indexed: [['subjectId', 'uint256'], ['owner', 'address']],
    data: [['kind', 'uint8'], ['name', 'string'], ['uri', 'string']],
  },
  ProfileUpdated: {
    sig: 'ProfileUpdated(uint256,string,string)',
    indexed: [['subjectId', 'uint256']],
    data: [['name', 'string'], ['uri', 'string']],
  },
  OwnershipTransferred: {
    sig: 'OwnershipTransferred(uint256,address,address)',
    indexed: [['subjectId', 'uint256'], ['from', 'address'], ['to', 'address']],
    data: [],
  },
  Trade: {
    sig: 'Trade(address,uint256,bool,uint256,uint256,uint256,uint256,uint256,uint256,uint64)',
    indexed: [['trader', 'address'], ['subjectId', 'uint256']],
    data: [
      ['isBuy', 'bool'],
      ['amount', 'uint256'],
      ['ethAmount', 'uint256'],
      ['protocolFee', 'uint256'],
      ['subjectFee', 'uint256'],
      ['supply', 'uint256'],
      ['traderBalance', 'uint256'],
      ['timestamp', 'uint64'],
    ],
  },
  MemberAdded: {
    sig: 'MemberAdded(uint256,address)',
    indexed: [['subjectId', 'uint256'], ['member', 'address']],
    data: [],
  },
  MemberRemoved: {
    sig: 'MemberRemoved(uint256,address,uint256)',
    indexed: [['subjectId', 'uint256'], ['member', 'address']],
    data: [['settled', 'uint256']],
  },
  RevenueClaimed: {
    sig: 'RevenueClaimed(uint256,address,uint256)',
    indexed: [['subjectId', 'uint256'], ['member', 'address']],
    data: [['amount', 'uint256']],
  },
  Withdrawn: {
    sig: 'Withdrawn(address,uint256)',
    indexed: [['to', 'address']],
    data: [['amount', 'uint256']],
  },
  ProtocolFeesWithdrawn: {
    sig: 'ProtocolFeesWithdrawn(address,uint256)',
    indexed: [['to', 'address']],
    data: [['amount', 'uint256']],
  },
  ProtocolFeeDestinationChanged: {
    sig: 'ProtocolFeeDestinationChanged(address,address)',
    indexed: [['from', 'address'], ['to', 'address']],
    data: [],
  },
  Post: {
    sig: 'Post(uint256,address,string,uint64)',
    indexed: [['subjectId', 'uint256'], ['author', 'address']],
    data: [['text', 'string'], ['timestamp', 'uint64']],
  },
  PositionPledged: {
    sig: 'PositionPledged(uint256,address,uint8,uint256)',
    indexed: [['subjectId', 'uint256'], ['member', 'address']],
    data: [['version', 'uint8'], ['tokenId', 'uint256']],
  },
  PositionUnpledged: {
    sig: 'PositionUnpledged(uint256,address,uint8,uint256)',
    indexed: [['subjectId', 'uint256'], ['member', 'address']],
    data: [['version', 'uint8'], ['tokenId', 'uint256']],
  },
}

/** Custom errors, all without arguments, so a revert is exactly 4 bytes. */
const ERRORS = [
  'SubjectNotFound', 'NotOwner', 'NotClan', 'NotMember', 'AlreadyMember', 'AlreadyClaimed',
  'CannotRemoveOwner', 'TooManyMembers', 'ZeroAmount', 'AmountTooLarge', 'InsufficientPayment',
  'InsufficientKeys', 'CannotSellLastKey', 'OwnerMustHoldKey', 'SlippageExceeded', 'NotKeyHolder',
  'PostTooLong', 'PostTooSoon', 'NameTooLong', 'UriTooLong', 'NothingToWithdraw', 'EthTransferFailed',
  'Reentrancy', 'NotFeeDestination', 'ZeroAddress', 'NotPositionOwner', 'TooManyPositions',
  'AlreadyPledged', 'NotPledged', 'BadVersion',
]

function mapValues(obj, fn) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fn(v, k)]))
}

export const KEYS_ABI = {
  selectors: mapValues(FUNCTIONS, (sig) => selector(sig)),
  topics: mapValues(EVENTS, (e) => keccak256Utf8(e.sig)),
  signatures: { functions: FUNCTIONS, events: mapValues(EVENTS, (e) => e.sig) },
  errors: Object.fromEntries(ERRORS.map((name) => [selector(`${name}()`), name])),
}

/** topic0 -> event name, the reverse of KEYS_ABI.topics. */
const EVENT_BY_TOPIC = new Map(Object.entries(KEYS_ABI.topics).map(([name, topic]) => [topic, name]))

/**
 * SubjectView, in the contract's field order. The order is load-bearing: a
 * reordered struct decodes into the wrong fields with no error at all.
 * id, kind, owner, name, uri, supply, holderCount, memberCount, accrued,
 * released, nextBuyPrice, positionCount
 */
export const SUBJECT_VIEW =
  '(uint256,uint8,address,string,string,uint256,uint256,uint256,uint256,uint256,uint256,uint256)'

/** Pledge { owner, version, tokenId }. */
export const PLEDGE = '(address,uint8,uint256)'

// ------------------------------------------------------------- the curve

/**
 * The bonding curve, in exact wei. Mirrors getPrice:
 *
 *   sum_{i=supply}^{supply+amount-1} i^2  *  1 ether  /  16000
 *
 * as a closed form: S(n) = n(n+1)(2n+1)/6 is the sum of squares 0..n, so the
 * window is S(supply+amount-1) - S(supply-1). Every S(n) is an integer, so the
 * subtraction is exact, and the contract multiplies by 1e18 BEFORE dividing by
 * 16000, so this does too. Dividing first would lose the remainder and quote a
 * price the contract then rejects with InsufficientPayment.
 *
 * price(0, 1) is 0: the first key (minted on create) costs nothing.
 */
export function price(supply, amount) {
  const s = BigInt(supply)
  const a = BigInt(amount)
  if (s < 0n || a < 0n) throw new RangeError('price: supply and amount must be non-negative')
  if (a === 0n) return 0n
  const sum = sumSquares(s + a - 1n) - sumSquares(s - 1n)
  return (sum * WAD) / CURVE_DIVISOR
}

/** Sum of i^2 for i in 0..n; zero for n < 0 (the s = 0 case). */
function sumSquares(n) {
  if (n < 0n) return 0n
  return (n * (n + 1n) * (2n * n + 1n)) / 6n
}

/** The fee split on a gross price. Both legs are 5% (500 bps), in wei. */
export function feeOf(gross) {
  const g = BigInt(gross)
  const protocol = (g * PROTOCOL_FEE_BPS) / BPS
  const subject = (g * SUBJECT_FEE_BPS) / BPS
  return { protocol, subject, total: protocol + subject }
}

/** What a buyer pays for `amount` keys at `supply`: price plus both fees. */
export function buyCost(supply, amount) {
  const p = price(supply, amount)
  return p + feeOf(p).total
}

/**
 * What a seller receives for `amount` keys at `supply`: the price of the keys
 * being removed, minus both fees. The contract refuses supply <= amount
 * (CannotSellLastKey), and so does this - a quote for an impossible sale is not
 * a quote.
 */
export function sellPayout(supply, amount) {
  const s = BigInt(supply)
  const a = BigInt(amount)
  if (a === 0n) return 0n
  if (s <= a) throw new RangeError('CannotSellLastKey: supply must exceed amount')
  const p = price(s - a, a)
  return p - feeOf(p).total
}

// ------------------------------------------------------------- decoding

function hexToNumber(v) {
  if (v === undefined || v === null) return null
  return Number(BigInt(v))
}

/** An indexed value from its 32-byte topic. */
function topicValue(type, topic) {
  if (type === 'address') return checksumAddress('0x' + topic.slice(26))
  if (type === 'bool') return BigInt(topic) !== 0n
  return BigInt(topic)
}

/**
 * How each decoded field is presented, by type. Amounts of wei and token ids
 * are uint256 and can exceed 2^53, so they are DECIMAL STRINGS - which is also
 * what survives JSON. Counts (supply, key amounts, versions, kinds, timestamps)
 * are bounded by the contract and become Numbers.
 */
const AS_NUMBER = new Set(['kind', 'version', 'timestamp', 'amount', 'supply', 'traderBalance'])

function present(name, type, value) {
  if (type === 'address') return checksumAddress(value)
  if (type === 'bool' || type === 'string') return value
  if (name === 'subjectId' || AS_NUMBER.has(name)) return Number(value)
  return value.toString()
}

/**
 * Decode one DariusKeys log into a flat record.
 *
 * Returns null for a topic this contract does not emit, so a caller can feed
 * it a mixed address-filtered log stream and keep what decodes. Every record
 * carries { type, block, logIndex, tx, subjectId, ts }; `ts` is the event's
 * own uint64 timestamp (Trade, Post) or null where the contract emits none -
 * the server fills those from block headers, and says so.
 *
 * TRAP: `amount` means different things per event. In Trade it is a key count
 * (Number); in RevenueClaimed / Withdrawn / ProtocolFeesWithdrawn it is wei
 * (string). The presenter keys on the event, not just the field name.
 */
export function decodeLog(log) {
  if (!log || !Array.isArray(log.topics) || !log.topics.length) return null
  const type = EVENT_BY_TOPIC.get(String(log.topics[0]).toLowerCase())
  if (!type) return null
  const spec = EVENTS[type]
  if (log.topics.length !== spec.indexed.length + 1) return null

  const out = {
    type,
    block: hexToNumber(log.blockNumber),
    logIndex: hexToNumber(log.logIndex),
    tx: log.transactionHash || null,
    subjectId: null,
    ts: null,
  }

  spec.indexed.forEach(([name, t], i) => {
    out[name] = present(name, t, topicValue(t, log.topics[i + 1]))
  })

  if (spec.data.length) {
    const values = decodeParams(spec.data.map(([, t]) => t), log.data || '0x')
    spec.data.forEach(([name, t], i) => {
      const weiAmount = name === 'amount' && type !== 'Trade'
      out[name] = weiAmount ? values[i].toString() : present(name, t, values[i])
    })
  }

  if (out.timestamp !== undefined) {
    out.ts = out.timestamp
    delete out.timestamp
  }
  return out
}

/** A decoded SubjectView tuple as a record with named fields. */
export function toSubjectView(t) {
  return {
    id: Number(t[0]),
    kind: Number(t[1]),
    kindName: KIND_NAME[Number(t[1])] || null,
    owner: checksumAddress(t[2]),
    name: t[3],
    uri: t[4],
    supply: Number(t[5]),
    holderCount: Number(t[6]),
    memberCount: Number(t[7]),
    accrued: t[8],
    released: t[9],
    nextBuyPrice: t[10],
    positionCount: Number(t[11]),
  }
}

/** Decode getSubject() return data. */
export function decodeSubject(data) {
  return toSubjectView(decodeParams([SUBJECT_VIEW], data)[0])
}

/** Decode subjectsPage() return data. */
export function decodeSubjectsPage(data) {
  return decodeParams([`${SUBJECT_VIEW}[]`], data)[0].map(toSubjectView)
}

/** Decode pledges() return data. */
export function decodePledges(data) {
  return decodeParams([`${PLEDGE}[]`], data)[0].map((t) => ({
    owner: checksumAddress(t[0]),
    version: Number(t[1]),
    tokenId: t[2],
  }))
}

/** Decode membersOf() return data. */
export function decodeAddresses(data) {
  return decodeParams(['address[]'], data)[0].map(checksumAddress)
}

/** Decode a single uint256 return (subjectCount, prices, balances). */
export function decodeUint(data) {
  return decodeParams(['uint256'], data)[0]
}

/**
 * Name a custom-error revert from its return data, or null when it is not one
 * of ours. Revert data from eth_call arrives in several wrappers depending on
 * the node and the wallet, so this searches for the 4-byte selector rather
 * than assuming a position.
 */
export function errorName(revertData) {
  const s = String(revertData || '')
  for (const [sel, name] of Object.entries(KEYS_ABI.errors)) {
    if (s.toLowerCase().includes(sel.slice(2))) return name
  }
  return null
}

// ------------------------------------------------------------- encoding

const utf8Length = (str) => new TextEncoder().encode(String(str)).length

/**
 * The byte limits are enforced here as well as on chain, by the contract's own
 * error names, so a page can refuse before asking for a signature - and so the
 * message a user sees matches what the chain would have said.
 */
function checkName(name) {
  if (utf8Length(name) > LIMITS.maxNameBytes) throw new RangeError('NameTooLong')
}
function checkUri(uri) {
  if (utf8Length(uri) > LIMITS.maxUriBytes) throw new RangeError('UriTooLong')
}
function checkAmount(amount) {
  const a = BigInt(amount)
  if (a === 0n) throw new RangeError('ZeroAmount')
  if (a > BigInt(LIMITS.maxTrade)) throw new RangeError('AmountTooLarge')
  return a
}
function checkVersion(version) {
  const v = Number(version)
  if (v !== 3 && v !== 4) throw new RangeError('BadVersion')
  return v
}

const S = KEYS_ABI.selectors
const call = (name, types, values) => encodeCall(S[name], types, values)

// price views
export const encodeGetPrice = (supply, amount) => call('getPrice', ['uint256', 'uint256'], [BigInt(supply), BigInt(amount)])
export const encodeGetBuyPrice = (id, amount) => call('getBuyPrice', ['uint256', 'uint256'], [BigInt(id), BigInt(amount)])
export const encodeGetSellPrice = (id, amount) => call('getSellPrice', ['uint256', 'uint256'], [BigInt(id), BigInt(amount)])
export const encodeGetBuyPriceAfterFee = (id, amount) =>
  call('getBuyPriceAfterFee', ['uint256', 'uint256'], [BigInt(id), BigInt(amount)])
export const encodeGetSellPriceAfterFee = (id, amount) =>
  call('getSellPriceAfterFee', ['uint256', 'uint256'], [BigInt(id), BigInt(amount)])

// subjects
export function encodeCreateClan(name, uri = '') {
  checkName(name)
  checkUri(uri)
  return call('createClan', ['string', 'string'], [name, uri])
}
export function encodeClaimTrader(name, uri = '') {
  checkName(name)
  checkUri(uri)
  return call('claimTrader', ['string', 'string'], [name, uri])
}
export function encodeSetProfile(id, name, uri = '') {
  checkName(name)
  checkUri(uri)
  return call('setProfile', ['uint256', 'string', 'string'], [BigInt(id), name, uri])
}
export const encodeTransferOwnership = (id, newOwner) =>
  call('transferOwnership', ['uint256', 'address'], [BigInt(id), newOwner])

// market
export function encodeBuy(id, amount) {
  return call('buy', ['uint256', 'uint256'], [BigInt(id), checkAmount(amount)])
}
export function encodeSell(id, amount, minPayout) {
  return call('sell', ['uint256', 'uint256', 'uint256'], [BigInt(id), checkAmount(amount), BigInt(minPayout)])
}

// members and revenue
export const encodeAddMember = (id, member) => call('addMember', ['uint256', 'address'], [BigInt(id), member])
export const encodeRemoveMember = (id, member) => call('removeMember', ['uint256', 'address'], [BigInt(id), member])
export const encodePendingRevenue = (id, member) =>
  call('pendingRevenue', ['uint256', 'address'], [BigInt(id), member])
export const encodeClaim = (id) => call('claim', ['uint256'], [BigInt(id)])
export const encodeWithdraw = () => S.withdraw

// pledged liquidity
export function encodePledgePosition(id, version, tokenId) {
  return call('pledgePosition', ['uint256', 'uint8', 'uint256'], [BigInt(id), checkVersion(version), BigInt(tokenId)])
}
export function encodeUnpledgePosition(id, version, tokenId) {
  return call('unpledgePosition', ['uint256', 'uint8', 'uint256'], [BigInt(id), checkVersion(version), BigInt(tokenId)])
}
export const encodePledges = (id) => call('pledges', ['uint256'], [BigInt(id)])
export const encodePledgedTo = (version, tokenId) =>
  call('pledgedTo', ['uint8', 'uint256'], [checkVersion(version), BigInt(tokenId)])

// protocol
export const encodeWithdrawProtocolFees = () => S.withdrawProtocolFees
export const encodeSetProtocolFeeDestination = (to) => call('setProtocolFeeDestination', ['address'], [to])
export const encodeProtocolFeesOwed = () => S.protocolFeesOwed
export const encodeProtocolFeeDestination = () => S.protocolFeeDestination

// chat
export function encodePost(id, text) {
  const bytes = utf8Length(text)
  if (bytes < 1 || bytes > LIMITS.maxPostBytes) throw new RangeError('PostTooLong')
  return call('post', ['uint256', 'string'], [BigInt(id), text])
}

// reads
export const encodeGetSubject = (id) => call('getSubject', ['uint256'], [BigInt(id)])
export const encodeSubjectCount = () => S.subjectCount
export const encodeSubjectsPage = (from, n) => call('subjectsPage', ['uint256', 'uint256'], [BigInt(from), BigInt(n)])
export const encodeMembersOf = (id) => call('membersOf', ['uint256'], [BigInt(id)])
export const encodeHolderCount = (id) => call('holderCount', ['uint256'], [BigInt(id)])
export const encodeKeysBalance = (id, holder) => call('keysBalance', ['uint256', 'address'], [BigInt(id), holder])
export const encodeIsMember = (id, addr) => call('isMember', ['uint256', 'address'], [BigInt(id), addr])
export const encodeTraderSubjectOf = (addr) => call('traderSubjectOf', ['address'], [addr])
export const encodeWithdrawable = (addr) => call('withdrawable', ['address'], [addr])
export const encodeLastPostBlock = (addr) => call('lastPostBlock', ['address'], [addr])

// ------------------------------------------------------------ deployment

/** True when ADDR.keys holds a non-zero address. */
export function isDeployed() {
  return keysDeployed()
}

/** The contract address and deploy block, for callers that need both. */
export function deployment() {
  return { address: ADDR.keys.address, deployBlock: Number(ADDR.keys.deployBlock) || 0 }
}
