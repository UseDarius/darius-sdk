// Robinhood Chain mainnet (chain id 4663). Every address here holds bytecode on
// chain; test/addresses.test.js checks the format, and test/live.mjs checks
// the code on chain.

export const CHAIN = {
  id: 4663,
  hexId: '0x1237',
  name: 'Robinhood Chain',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrl: 'https://rpc.mainnet.chain.robinhood.com',
  explorer: 'https://robinhoodchain.blockscout.com',
}

export const ADDR = {
  // Core tokens
  weth: '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73',
  usdg: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168', // 6 decimals
  native: '0x0000000000000000000000000000000000000000',

  // Uniswap v3
  uniV3Factory: '0x1f7d7550B1b028f7571E69A784071F0205FD2EfA',
  v3PositionManager: '0x73991a25C818Bf1f1128dEAaB1492D45638DE0D3',

  // Uniswap v4
  v4PoolManager: '0x8366a39CC670B4001A1121B8F6A443A643e40951',
  v4Posm: '0x58daec3116aae6D93017bAAea7749052E8a04fA7',
  v4StateView: '0xF3334192D15450CdD385c8B70e03f9A6bD9E673b',

  // Darius contracts, with the block each was deployed in
  lens: { address: '0xb5f6759F2CD24D41A2c1a6a5859F3D8B3F814a80', deployBlock: 137642558 },
  keys: { address: '0x6E411C5Fa42feC07B3De269deB5897b0A93Ad864', deployBlock: 137642669 },
  router: { address: '0x8D25Bf8C5480813329B96325bceda08b0D27fFb2', deployBlock: 137642827 },
  v4Router: { address: '0x60E497e9dc075CdA609A07f3a49e221d7b5532b1', deployBlock: 137642943 },
  launch: { address: '0x126Edc233B73E28Cb25c8028923d4EA86b0FA1F0', deployBlock: 137643026 },

  // The deepest WETH/USDG Uniswap v3 pool (fee 100, token0 WETH, token1 USDG):
  // ethUsd = sqrtPriceX96^2 / 2^192 * 1e12
  ethUsdPool: '0x52e65B17fB6E5BA00Ed806f37Afcd2DaA50271Ca',

  // Shared infra
  permit2: '0x000000000022D473030F116dDEE9F6B43aC78BA3',
  multicall3: '0xcA11bde05977b3631167028862bE2a173976CA11',
}

/** $DARIUS */
export const TOKEN = {
  symbol: 'DARIUS',
  address: '0x4DC8F07734D7AAC3510c3bD51686B29Cd7171562',
}

const HEX40 = /^0x[0-9a-fA-F]{40}$/
const live = (a) => HEX40.test(a) && !/^0x0+$/.test(a)

export const keysDeployed = () => live(ADDR.keys.address)
export const lensDeployed = () => live(ADDR.lens.address)

export function isNative(addr) {
  return !addr || String(addr).toLowerCase() === ADDR.native
}

export function sameAddr(a, b) {
  return String(a || '').toLowerCase() === String(b || '').toLowerCase()
}

export const txUrl = (hash) => `${CHAIN.explorer}/tx/${hash}`
export const addressUrl = (addr) => `${CHAIN.explorer}/address/${addr}`
