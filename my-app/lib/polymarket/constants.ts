/**
 * Polymarket CLOB Constants
 * Market IDs for 15-minute prediction markets on BTC, ETH, and SOL
 *
 * Note: These are example market IDs. Actual IDs should be fetched
 * from the Polymarket API or Gamma API dynamically.
 */

// API Endpoints
export const CLOB_API_URL = {
  mainnet: "https://clob.polymarket.com",
  testnet: "https://clob-staging.polymarket.com",
} as const;

export const GAMMA_API_URL = {
  mainnet: "https://gamma-api.polymarket.com",
  testnet: "https://gamma-api-staging.polymarket.com",
} as const;

// WebSocket Endpoints
export const CLOB_WS_URL = {
  mainnet: "wss://ws-subscriptions-clob.polymarket.com/ws",
  testnet: "wss://ws-subscriptions-clob-staging.polymarket.com/ws",
} as const;

// Chain IDs
export const CHAIN_ID = {
  mainnet: 137, // Polygon mainnet
  testnet: 80002, // Amoy testnet
} as const;

// Contract Addresses (Polygon mainnet)
export const CONTRACTS = {
  mainnet: {
    exchange: "0x4bFb41d5B3570DeFd03c39a9A4D8dE6Bd8B8982E",
    negRiskExchange: "0x501E84430018FfC95E28bB3BC94216B25Cf48dbb",
    collateral: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174", // USDC
    conditionalTokens: "0x4D97DCd97eC939f03707C70da32F8Bd0aD296Dda",
  },
} as const;

// Example Market IDs for 15-minute Prediction Markets
// These are placeholder IDs - in production, fetch active markets from Gamma API
export const MARKET_IDS = {
  // BTC 15-minute markets (Will BTC be above/below price X in 15 minutes?)
  BTC: {
    // Format: [timestamp_slug] or [condition_id]
    // Example: BTC above/below $100,000 at 14:00 UTC
    BTC_100K_1400: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1",
    BTC_95K_1430: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef2",
    BTC_105K_1500: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef3",
  },

  // ETH 15-minute markets
  ETH: {
    ETH_3K_1400: "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890a1",
    ETH_2800_1430: "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890a2",
    ETH_3200_1500: "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890a3",
  },

  // SOL 15-minute markets
  SOL: {
    SOL_200_1400: "0x7890abcdef1234567890abcdef1234567890abcdef1234567890abcdef123456b1",
    SOL_180_1430: "0x7890abcdef1234567890abcdef1234567890abcdef1234567890abcdef123456b2",
    SOL_220_1500: "0x7890abcdef1234567890abcdef1234567890abcdef1234567890abcdef123456b3",
  },
} as const;

// Token IDs for outcomes (these map to specific outcomes in a market)
export const TOKEN_IDS = {
  BTC: {
    YES: "0x1111111111111111111111111111111111111111111111111111111111111111",
    NO: "0x2222222222222222222222222222222222222222222222222222222222222222",
  },
  ETH: {
    YES: "0x3333333333333333333333333333333333333333333333333333333333333333",
    NO: "0x4444444444444444444444444444444444444444444444444444444444444444",
  },
  SOL: {
    YES: "0x5555555555555555555555555555555555555555555555555555555555555555",
    NO: "0x6666666666666666666666666666666666666666666666666666666666666666",
  },
} as const;

// Market Tags for filtering
export const MARKET_TAGS = {
  CRYPTO: "crypto",
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  SHORT_TERM: "short-term",
  FIFTEEN_MIN: "15-minutes",
} as const;

// Rate limiting configuration
export const RATE_LIMITS = {
  // Requests per second
  REST_API: 10,
  // WebSocket message rate
  WS_MESSAGES: 100,
  // Order placement rate (more restrictive)
  ORDER_PLACEMENT: 5,
} as const;

// Retry configuration
export const RETRY_CONFIG = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
} as const;

// Time constants
export const TIME_CONSTANTS = {
  // 15 minutes in seconds
  FIFTEEN_MINUTES: 900,
  // Order book depth levels to fetch
  ORDER_BOOK_DEPTH: 100,
  // Default TTL for market data cache
  CACHE_TTL_MS: 5000,
} as const;
