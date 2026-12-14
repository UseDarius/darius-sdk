// DariusLens client: the read-only aggregator in UseDarius/darius-contracts.
//
// The lens collapses a wallet's whole ladder into one eth_call. Reading it
// directly costs three calls per position - the position, its pool, and that
// pool's price - so a twenty-bin ladder is sixty round trips.

import { ADDR, lensDeployed } from './addresses.js'
import { encodeCall, decodeParams } from './abi.js'
import { selector } from './keccak.js'
import { ethCall } from './rpc.js'

/** Matches the struct order in DariusLens.sol. Order is load-bearing. */
const V3_POSITION =
  '(uint256,address,address,uint24,int24,int24,uint128,uint128,uint128,address,uint160,int24,bool)'
const V4_POSITION =
  '(uint256,bytes32,address,address,uint24,int24,address,int24,int24,uint128,uint160,int24,bool)'
const POOL_STATE = '(address,uint160,int24,uint128,bool)'
const V4_POOL_STATE = '(bytes32,uint160,int24,uint24,uint128,bool)'

const SEL = {
  v3Count: selector('v3Count(address)'),
  v3Positions: selector('v3Positions(address,uint256,uint256)'),
  v3PositionsByIds: selector('v3PositionsByIds(uint256[])'),
  v3PositionsOwnedByIds: selector('v3PositionsOwnedByIds(address,uint256[])'),
  v4Count: selector('v4Count(address)'),
  v4NextTokenId: selector('v4NextTokenId()'),
  v4PositionsByIds: selector('v4PositionsByIds(address,uint256[])'),
  v4OwnedInRange: selector('v4OwnedInRange(address,uint256,uint256)'),
  v3PoolStates: selector('v3PoolStates(address[])'),
  v4PoolStates: selector('v4PoolStates(bytes32[])'),
}

/** ADDR.lens is { address, deployBlock }, not a bare address. */
export function isDeployed() {
  return lensDeployed()
}

/** The lens contract address, for the eth_call target. */
export function address() {
  return ADDR.lens.address
}

function requireDeployed() {
  if (!isDeployed()) throw new Error('DariusLens is not deployed on this chain')
}

// ------------------------------------------------------------------- v3

function toV3(t) {
  return {
    tokenId: t[0],
    token0: t[1],
    token1: t[2],
    fee: Number(t[3]),
    tickLower: Number(t[4]),
    tickUpper: Number(t[5]),
    liquidity: t[6],
    owed0: t[7],
    owed1: t[8],
    pool: t[9],
    sqrtPriceX96: t[10],
    currentTick: Number(t[11]),
    ok: t[12],
  }
}

/** A page of the owner's v3 positions, pools and prices resolved. */
export async function v3Positions(owner, offset = 0, limit = 100) {
  requireDeployed()
  const data = encodeCall(
    SEL.v3Positions,
    ['address', 'uint256', 'uint256'],
    [owner, BigInt(offset), BigInt(limit)],
  )
  const out = await ethCall(address(), data)
  const [rows, total] = decodeParams([`${V3_POSITION}[]`, 'uint256'], out)
  return { positions: rows.map(toV3), total: Number(total) }
}

export async function v3PositionsByIds(ids) {
  requireDeployed()
  const data = encodeCall(SEL.v3PositionsByIds, ['uint256[]'], [ids.map(BigInt)])
  const out = await ethCall(address(), data)
  return decodeParams([`${V3_POSITION}[]`], out)[0].map(toV3)
}

/**
 * v3 positions for a known set of ids, with ownership confirmed by the lens.
 * Entries whose NFPM.ownerOf(id) != owner come back ok=false rather than being
 * dropped, mirroring v4PositionsByIds - the server prunes stale clan pledges
 * with exactly this flag.
 */
export async function v3PositionsOwnedByIds(owner, ids) {
  requireDeployed()
  const data = encodeCall(SEL.v3PositionsOwnedByIds, ['address', 'uint256[]'], [owner, ids.map(BigInt)])
  const out = await ethCall(address(), data)
  return decodeParams([`${V3_POSITION}[]`], out)[0].map(toV3)
}

export async function v3Count(owner) {
  requireDeployed()
  const out = await ethCall(address(), encodeCall(SEL.v3Count, ['address'], [owner]))
  return Number(decodeParams(['uint256'], out)[0])
}

// ------------------------------------------------------------------- v4

function toV4(t) {
  return {
    tokenId: t[0],
    poolId: t[1],
    currency0: t[2],
    currency1: t[3],
    fee: Number(t[4]),
    tickSpacing: Number(t[5]),
    hooks: t[6],
    tickLower: Number(t[7]),
    tickUpper: Number(t[8]),
    liquidity: t[9],
    sqrtPriceX96: t[10],
    currentTick: Number(t[11]),
    ok: t[12],
  }
}

/**
 * v4 positions for a known set of ids.
 * Pass `owner` to have the lens confirm ownership; entries that fail the check
 * come back with ok=false rather than being dropped, so the caller can prune.
 */
export async function v4PositionsByIds(owner, ids) {
  requireDeployed()
  const data = encodeCall(
    SEL.v4PositionsByIds,
    ['address', 'uint256[]'],
    [owner || ADDR.native, ids.map(BigInt)],
  )
  const out = await ethCall(address(), data)
  return decodeParams([`${V4_POSITION}[]`], out)[0].map(toV4)
}

/**
 * Ids in a contiguous range that the owner holds.
 *
 * The v4 PositionManager is not enumerable, so the alternative is scanning
 * Transfer logs. For a wallet whose positions are recent this is one call
 * instead of a windowed log walk.
 */
export async function v4OwnedInRange(owner, fromId, toId) {
  requireDeployed()
  const data = encodeCall(
    SEL.v4OwnedInRange,
    ['address', 'uint256', 'uint256'],
    [owner, BigInt(fromId), BigInt(toId)],
  )
  const out = await ethCall(address(), data)
  const [ids, scanned] = decodeParams(['uint256[]', 'uint256'], out)
  return { ids, scanned: Number(scanned) }
}

export async function v4NextTokenId() {
  requireDeployed()
  const out = await ethCall(address(), SEL.v4NextTokenId)
  return decodeParams(['uint256'], out)[0]
}

export async function v4Count(owner) {
  requireDeployed()
  const out = await ethCall(address(), encodeCall(SEL.v4Count, ['address'], [owner]))
  return Number(decodeParams(['uint256'], out)[0])
}

// ----------------------------------------------------------------- pools

/** Current state for many v3 pools in one call. */
export async function v3PoolStates(pools) {
  requireDeployed()
  const out = await ethCall(address(), encodeCall(SEL.v3PoolStates, ['address[]'], [pools]))
  return decodeParams([`${POOL_STATE}[]`], out)[0].map((t) => ({
    pool: t[0],
    sqrtPriceX96: t[1],
    currentTick: Number(t[2]),
    liquidity: t[3],
    ok: t[4],
  }))
}

/** Current state for many v4 pools in one call. */
export async function v4PoolStates(poolIds) {
  requireDeployed()
  const out = await ethCall(address(), encodeCall(SEL.v4PoolStates, ['bytes32[]'], [poolIds]))
  return decodeParams([`${V4_POOL_STATE}[]`], out)[0].map((t) => ({
    poolId: t[0],
    sqrtPriceX96: t[1],
    currentTick: Number(t[2]),
    lpFee: Number(t[3]),
    liquidity: t[4],
    ok: t[5],
  }))
}
