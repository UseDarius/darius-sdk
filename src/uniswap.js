// Uniswap v3/v4 math, ported 1:1 from the solidity libraries so the numbers the
// UI shows are the numbers the chain will produce.
//   TickMath           -> getSqrtRatioAtTick / getTickAtSqrtRatio
//   LiquidityAmounts   -> getLiquidityForAmounts / getAmountsForLiquidity
//   PoolId (v4)        -> keccak256(abi.encode(PoolKey))
//
// All integer math is BigInt. Floats appear only where the UI needs a float.

import { keccak256 } from './keccak.js'
import { encodeParams } from './abi.js'

export const Q96 = 2n ** 96n
export const Q128 = 2n ** 128n
export const MIN_TICK = -887272
export const MAX_TICK = 887272
export const MIN_SQRT_RATIO = 4295128739n
export const MAX_SQRT_RATIO = 1461446703485210103287273052203988822378723970342n

const MAX_U256 = (1n << 256n) - 1n

/** TickMath.getSqrtRatioAtTick */
export function getSqrtRatioAtTick(tick) {
  const t = Number(tick)
  if (t < MIN_TICK || t > MAX_TICK) throw new Error(`tick out of range: ${t}`)
  const absTick = BigInt(Math.abs(t))

  let ratio =
    (absTick & 0x1n) !== 0n ? 0xfffcb933bd6fad37aa2d162d1a594001n : 0x100000000000000000000000000000000n
  if ((absTick & 0x2n) !== 0n) ratio = (ratio * 0xfff97272373d413259a46990580e213an) >> 128n
  if ((absTick & 0x4n) !== 0n) ratio = (ratio * 0xfff2e50f5f656932ef12357cf3c7fdccn) >> 128n
  if ((absTick & 0x8n) !== 0n) ratio = (ratio * 0xffe5caca7e10e4e61c3624eaa0941cd0n) >> 128n
  if ((absTick & 0x10n) !== 0n) ratio = (ratio * 0xffcb9843d60f6159c9db58835c926644n) >> 128n
  if ((absTick & 0x20n) !== 0n) ratio = (ratio * 0xff973b41fa98c081472e6896dfb254c0n) >> 128n
  if ((absTick & 0x40n) !== 0n) ratio = (ratio * 0xff2ea16466c96a3843ec78b326b52861n) >> 128n
  if ((absTick & 0x80n) !== 0n) ratio = (ratio * 0xfe5dee046a99a2a811c461f1969c3053n) >> 128n
  if ((absTick & 0x100n) !== 0n) ratio = (ratio * 0xfcbe86c7900a88aedcffc83b479aa3a4n) >> 128n
  if ((absTick & 0x200n) !== 0n) ratio = (ratio * 0xf987a7253ac413176f2b074cf7815e54n) >> 128n
  if ((absTick & 0x400n) !== 0n) ratio = (ratio * 0xf3392b0822b70005940c7a398e4b70f3n) >> 128n
  if ((absTick & 0x800n) !== 0n) ratio = (ratio * 0xe7159475a2c29b7443b29c7fa6e889d9n) >> 128n
  if ((absTick & 0x1000n) !== 0n) ratio = (ratio * 0xd097f3bdfd2022b8845ad8f792aa5825n) >> 128n
  if ((absTick & 0x2000n) !== 0n) ratio = (ratio * 0xa9f746462d870fdf8a65dc1f90e061e5n) >> 128n
  if ((absTick & 0x4000n) !== 0n) ratio = (ratio * 0x70d869a156d2a1b890bb3df62baf32f7n) >> 128n
  if ((absTick & 0x8000n) !== 0n) ratio = (ratio * 0x31be135f97d08fd981231505542fcfa6n) >> 128n
  if ((absTick & 0x10000n) !== 0n) ratio = (ratio * 0x9aa508b5b7a84e1c677de54f3e99bc9n) >> 128n
  if ((absTick & 0x20000n) !== 0n) ratio = (ratio * 0x5d6af8dedb81196699c329225ee604n) >> 128n
  if ((absTick & 0x40000n) !== 0n) ratio = (ratio * 0x2216e584f5fa1ea926041bedfe98n) >> 128n
  if ((absTick & 0x80000n) !== 0n) ratio = (ratio * 0x48a170391f7dc42444e8fa2n) >> 128n

  if (t > 0) ratio = MAX_U256 / ratio
  // round up when shifting down from Q128.128 to Q128.96
  return (ratio >> 32n) + (ratio % (1n << 32n) === 0n ? 0n : 1n)
}

/** TickMath.getTickAtSqrtRatio */
export function getTickAtSqrtRatio(sqrtPriceX96) {
  const sqrtP = BigInt(sqrtPriceX96)
  if (sqrtP < MIN_SQRT_RATIO || sqrtP >= MAX_SQRT_RATIO) throw new Error('sqrt ratio out of range')
  const ratio = sqrtP << 32n

  let r = ratio
  let msb = 0n
  for (const [shift, cmp] of [
    [128n, 0xffffffffffffffffffffffffffffffffn],
    [64n, 0xffffffffffffffffn],
    [32n, 0xffffffffn],
    [16n, 0xffffn],
    [8n, 0xffn],
    [4n, 0xfn],
    [2n, 0x3n],
    [1n, 0x1n],
  ]) {
    const f = r > cmp ? shift : 0n
    msb |= f
    r >>= f
  }

  r = msb >= 128n ? ratio >> (msb - 127n) : ratio << (127n - msb)
  let log2 = (msb - 128n) << 64n
  for (let i = 0; i < 14; i++) {
    r = (r * r) >> 127n
    const f = r >> 128n
    log2 |= f << BigInt(63 - i)
    r >>= f
  }

  const logSqrt10001 = log2 * 255738958999603826347141n
  const tickLow = Number(asInt((logSqrt10001 - 3402992956809132418596140100660247210n) >> 128n))
  const tickHi = Number(asInt((logSqrt10001 + 291339464771989622907027621153398088495n) >> 128n))
  if (tickLow === tickHi) return tickLow
  return getSqrtRatioAtTick(tickHi) <= sqrtP ? tickHi : tickLow
}

function asInt(v) {
  // The shifts above operate on a signed 256-bit value; BigInt >> is already
  // arithmetic for negatives, so this is just a readability shim.
  return v
}

/** Snap a tick to the pool's usable grid. mode: 'nearest' | 'down' | 'up'. */
export function snapTick(tick, tickSpacing, mode = 'nearest') {
  const s = Number(tickSpacing)
  const t = Number(tick)
  let n
  if (mode === 'down') n = Math.floor(t / s)
  else if (mode === 'up') n = Math.ceil(t / s)
  else n = Math.round(t / s)
  const out = n * s
  return Math.max(Math.ceil(MIN_TICK / s) * s, Math.min(Math.floor(MAX_TICK / s) * s, out))
}

// ---------------------------------------------------------------- prices

/** token1-per-token0 price (raw, no decimal adjustment) as a float. */
export function priceFromSqrtX96(sqrtPriceX96) {
  const s = Number(BigInt(sqrtPriceX96)) / Number(Q96)
  return s * s
}

/** Human price of token0 denominated in token1, decimals applied. */
export function priceFromSqrt(sqrtPriceX96, decimals0, decimals1) {
  return priceFromSqrtX96(sqrtPriceX96) * 10 ** (Number(decimals0) - Number(decimals1))
}

/** Inverse of priceFromSqrt: a human price back to sqrtPriceX96. */
export function sqrtX96FromPrice(price, decimals0, decimals1) {
  const raw = Number(price) / 10 ** (Number(decimals0) - Number(decimals1))
  if (!(raw > 0) || !Number.isFinite(raw)) throw new Error(`bad price: ${price}`)
  // Go through the log to keep precision on very small / very large prices.
  const sqrt = Math.sqrt(raw)
  const scaled = sqrt * 2 ** 96
  if (!Number.isFinite(scaled)) {
    // exponent too large for a double: rebuild with BigInt scaling
    const mant = BigInt(Math.round(sqrt * 2 ** 52))
    return (mant * Q96) >> 52n
  }
  return BigInt(Math.round(scaled))
}

/** Tick nearest to a human price. */
export function tickFromPrice(price, decimals0, decimals1) {
  return getTickAtSqrtRatio(clampSqrt(sqrtX96FromPrice(price, decimals0, decimals1)))
}

/** Human price at a tick. */
export function priceAtTick(tick, decimals0, decimals1) {
  return priceFromSqrt(getSqrtRatioAtTick(tick), decimals0, decimals1)
}

export function clampSqrt(v) {
  const x = BigInt(v)
  if (x < MIN_SQRT_RATIO) return MIN_SQRT_RATIO
  if (x >= MAX_SQRT_RATIO) return MAX_SQRT_RATIO - 1n
  return x
}

// ------------------------------------------------------- liquidity amounts

function sortSqrt(a, b) {
  const x = BigInt(a)
  const y = BigInt(b)
  return x > y ? [y, x] : [x, y]
}

/** LiquidityAmounts.getLiquidityForAmount0 */
export function liquidityForAmount0(sqrtA, sqrtB, amount0) {
  const [a, b] = sortSqrt(sqrtA, sqrtB)
  const intermediate = (a * b) / Q96
  return (BigInt(amount0) * intermediate) / (b - a)
}

/** LiquidityAmounts.getLiquidityForAmount1 */
export function liquidityForAmount1(sqrtA, sqrtB, amount1) {
  const [a, b] = sortSqrt(sqrtA, sqrtB)
  return (BigInt(amount1) * Q96) / (b - a)
}

/** LiquidityAmounts.getLiquidityForAmounts */
export function liquidityForAmounts(sqrtP, sqrtA, sqrtB, amount0, amount1) {
  const p = BigInt(sqrtP)
  const [a, b] = sortSqrt(sqrtA, sqrtB)
  if (p <= a) return liquidityForAmount0(a, b, amount0)
  if (p < b) {
    const l0 = liquidityForAmount0(p, b, amount0)
    const l1 = liquidityForAmount1(a, p, amount1)
    return l0 < l1 ? l0 : l1
  }
  return liquidityForAmount1(a, b, amount1)
}

/** LiquidityAmounts.getAmount0ForLiquidity */
export function amount0ForLiquidity(sqrtA, sqrtB, liquidity) {
  const [a, b] = sortSqrt(sqrtA, sqrtB)
  return ((BigInt(liquidity) << 96n) * (b - a)) / b / a
}

/** LiquidityAmounts.getAmount1ForLiquidity */
export function amount1ForLiquidity(sqrtA, sqrtB, liquidity) {
  const [a, b] = sortSqrt(sqrtA, sqrtB)
  return (BigInt(liquidity) * (b - a)) / Q96
}

/** LiquidityAmounts.getAmountsForLiquidity -> [amount0, amount1] */
export function amountsForLiquidity(sqrtP, sqrtA, sqrtB, liquidity) {
  const p = BigInt(sqrtP)
  const [a, b] = sortSqrt(sqrtA, sqrtB)
  if (p <= a) return [amount0ForLiquidity(a, b, liquidity), 0n]
  if (p < b) return [amount0ForLiquidity(p, b, liquidity), amount1ForLiquidity(a, p, liquidity)]
  return [0n, amount1ForLiquidity(a, b, liquidity)]
}

// ----------------------------------------------------------- v4 pool key

export const NATIVE = '0x0000000000000000000000000000000000000000'

/** Order two currencies the way v4 requires (ascending, native first). */
export function sortCurrencies(a, b) {
  const x = String(a).toLowerCase()
  const y = String(b).toLowerCase()
  return BigInt(x) < BigInt(y) ? [x, y] : [y, x]
}

/**
 * PoolId = keccak256(abi.encode(PoolKey)).
 * PoolKey is a static struct so this is a plain 5-word encoding.
 */
export function poolId({ currency0, currency1, fee, tickSpacing, hooks }) {
  const encoded =
    '0x' +
    encodeParams(
      ['address', 'address', 'uint24', 'int24', 'address'],
      [currency0, currency1, fee, tickSpacing, hooks || NATIVE],
    )
  return keccak256(encoded)
}

/** The default tick spacing Uniswap pairs with each fee tier. */
export const FEE_TICK_SPACING = { 100: 1, 500: 10, 3000: 60, 10000: 200 }

/** v3 pool address from the factory's CREATE2 salt (needs the init code hash). */
export function feeLabel(fee) {
  const pct = Number(fee) / 10_000
  return `${Number(pct.toFixed(4))}%`
}
