/**
 * Polymarket CLOB Integration Module
 *
 * This module provides a complete integration with the Polymarket CLOB API
 * for arbitrage bot operations on 15-minute prediction markets.
 *
 * @example
 * ```typescript
 * import { createClobClient, MARKET_IDS } from './polymarket';
 *
 * const client = createClobClient({
 *   credentials: {
 *     apiKey: process.env.POLYMARKET_API_KEY!,
 *     apiSecret: process.env.POLYMARKET_API_SECRET!,
 *     passphrase: process.env.POLYMARKET_PASSPHRASE!,
 *   },
 *   env: 'mainnet',
 *   debug: true,
 * });
 *
 * // Connect to WebSocket for real-time updates
 * client.connectWebSocket();
 *
 * // Subscribe to BTC market order book
 * client.subscribeOrderBook(
 *   MARKET_IDS.BTC.BTC_100K_1400,
 *   TOKEN_IDS.BTC.YES
 * );
 *
 * // Get order book
 * const orderBook = await client.getOrderBook(
 *   MARKET_IDS.BTC.BTC_100K_1400,
 *   TOKEN_IDS.BTC.YES
 * );
 *
 * console.log(`Best bid: ${orderBook.bestBid}, Best ask: ${orderBook.bestAsk}`);
 *
 * // Place a buy order
 * const order = await client.buy(
 *   MARKET_IDS.BTC.BTC_100K_1400,
 *   TOKEN_IDS.BTC.YES,
 *   0.65, // Price (65% probability)
 *   "100" // Size in USDC
 * );
 * ```
 */

// Core exports
export { createClobClient, PolymarketClobClient } from "./clob";
export type {
  ApiError,
  ApiResponse,
  Balance,
  CancelOrderRequest,
  CancelOrderResponse,
  ClobClientConfig,
  CreateOrderRequest,
  CreateOrderResponse,
  Environment,
  GammaMarket,
  GammaMarketsParams,
  Market,
  MarketStatus,
  Order,
  OrderBook,
  OrderBookDelta,
  OrderBookLevel,
  OrderSide,
  OrderStatus,
  OrderType,
  Outcome,
  PolymarketCredentials,
  Position,
  RetryOptions,
  TimeInForce,
  Trade,
  TradeHistoryParams,
  WebSocketStatus,
  WsMessageType,
  WsOrderBookMessage,
  WsOrderMessage,
  WsSubscriptionRequest,
  WsTradeMessage,
} from "./types";

// Constants
export {
  CLOB_API_URL,
  CLOB_WS_URL,
  GAMMA_API_URL,
  CHAIN_ID,
  CONTRACTS,
  MARKET_IDS,
  TOKEN_IDS,
  MARKET_TAGS,
  RATE_LIMITS,
  RETRY_CONFIG,
  TIME_CONSTANTS,
} from "./constants";

// Error classes
export { PolymarketError, RateLimitError, AuthenticationError, WebSocketError } from "./clob";
