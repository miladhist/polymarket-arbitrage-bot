/**
 * Polymarket CLOB TypeScript Types and Interfaces
 * Comprehensive type definitions for the Polymarket CLOB API
 */

// ============================================================================
// Authentication Types
// ============================================================================

export interface PolymarketCredentials {
  /** API Key from Polymarket developer dashboard */
  apiKey: string;
  /** API Secret for signing requests */
  apiSecret: string;
  /** Passphrase for additional security layer */
  passphrase: string;
}

export interface AuthHeaders {
  "POLYMARKET-API-KEY": string;
  "POLYMARKET-SIGNATURE": string;
  "POLYMARKET-TIMESTAMP": string;
  "POLYMARKET-PASSPHRASE": string;
}

// ============================================================================
// Market Types
// ============================================================================

export interface Market {
  /** Unique market identifier (condition ID) */
  conditionId: string;
  /** Market question/slug */
  question: string;
  /** Market description */
  description: string;
  /** Market category */
  category: string;
  /** Market tags for filtering */
  tags: string[];
  /** Resolution timestamp */
  resolutionTime: string;
  /** Market creation timestamp */
  createdAt: string;
  /** Market status */
  status: MarketStatus;
  /** Trading volume in USDC */
  volume: string;
  /** Liquidity in USDC */
  liquidity: string;
  /** Number of outcomes (usually 2 for binary) */
  outcomes: Outcome[];
  /** Market maker address */
  marketMaker?: string;
  /** Minimum order size in USDC */
  minOrderSize: string;
  /** Tick size (price increment) */
  tickSize: string;
  /** Fee rate (bps) */
  feeRateBps: number;
  /** Whether market uses neg risk (collateralized) */
  negRisk: boolean;
  /** Icon/ image URL */
  imageUrl?: string;
}

export interface Outcome {
  /** Outcome identifier (token ID) */
  tokenId: string;
  /** Outcome name (e.g., "Yes", "No") */
  name: string;
  /** Current market price (0-1) */
  price: number;
  /** Price change 24h */
  priceChange24h?: number;
  /** Associated market condition ID */
  conditionId: string;
  /** Index in the outcomes array */
  index: number;
}

export type MarketStatus = "ACTIVE" | "PAUSED" | "CLOSED" | "RESOLVED";

// ============================================================================
// Order Book Types
// ============================================================================

export interface OrderBook {
  /** Market condition ID */
  market: string;
  /** Token ID for this order book side */
  assetId: string;
  /** Timestamp of the snapshot */
  timestamp: string;
  /** Bids (buy orders) - price is in implied odds (0-1) */
  bids: OrderBookLevel[];
  /** Asks (sell orders) - price is in implied odds (0-1) */
  asks: OrderBookLevel[];
  /** Best bid price */
  bestBid: number | null;
  /** Best ask price */
  bestAsk: number | null;
  /** Mid price (average of best bid/ask) */
  midPrice: number | null;
  /** Spread as percentage */
  spread: number | null;
}

export interface OrderBookLevel {
  /** Price level (0-1, representing 0-100% probability) */
  price: number;
  /** Size available at this price */
  size: string;
  /** Number of orders at this level */
  count?: number;
}

export interface OrderBookDelta {
  /** Market condition ID */
  market: string;
  /** Token ID */
  assetId: string;
  /** Changes to bids */
  bids: OrderBookLevel[];
  /** Changes to asks */
  asks: OrderBookLevel[];
  /** Type of update */
  type: "delta" | "snapshot";
}

// ============================================================================
// Order Types
// ============================================================================

export interface Order {
  /** Unique order ID */
  orderId: string;
  /** Market condition ID */
  market: string;
  /** Token ID being traded */
  assetId: string;
  /** Order side */
  side: OrderSide;
  /** Order type */
  type: OrderType;
  /** Order status */
  status: OrderStatus;
  /** Price in implied odds (0-1) */
  price: number;
  /** Original order size */
  originalSize: string;
  /** Remaining size */
  remainingSize: string;
  /** Filled size */
  filledSize: string;
  /** Order creation timestamp */
  createdAt: string;
  /** Last update timestamp */
  updatedAt: string;
  /** Time in force */
  tif: TimeInForce;
  /** User's wallet address */
  owner: string;
  /** Fee rate applied */
  feeRateBps: number;
  /** Total fees paid */
  totalFilledAmount?: string;
  /** Associated trades */
  trades?: Trade[];
}

export type OrderSide = "BUY" | "SELL";

export type OrderType = "LIMIT" | "MARKET";

export type OrderStatus =
  | "PENDING"
  | "OPEN"
  | "FILLED"
  | "PARTIALLY_FILLED"
  | "CANCELLED"
  | "EXPIRED"
  | "REJECTED";

export type TimeInForce = "GTC" | "FOK" | "IOC";

// ============================================================================
// Trade Types
// ============================================================================

export interface Trade {
  /** Unique trade ID */
  tradeId: string;
  /** Associated order ID */
  orderId: string;
  /** Market condition ID */
  market: string;
  /** Token ID traded */
  assetId: string;
  /** Trade side (from taker perspective) */
  side: OrderSide;
  /** Trade price (0-1) */
  price: number;
  /** Trade size */
  size: string;
  /** Trade value in USDC */
  amount: string;
  /** Fee paid */
  fee: string;
  /** Trade timestamp */
  timestamp: string;
  /** Taker wallet address */
  taker: string;
  /** Maker wallet address */
  maker: string;
  /** Transaction hash on Polygon */
  transactionHash?: string;
}

export interface TradeHistoryParams {
  /** Market to filter by */
  market?: string;
  /** Asset/token to filter by */
  assetId?: string;
  /** Start time (ISO string or timestamp) */
  startTime?: string;
  /** End time (ISO string or timestamp) */
  endTime?: string;
  /** Pagination limit */
  limit?: number;
  /** Pagination cursor */
  cursor?: string;
  /** Filter by side */
  side?: OrderSide;
}

// ============================================================================
// Order Request/Response Types
// ============================================================================

export interface CreateOrderRequest {
  /** Market condition ID */
  market: string;
  /** Token ID to trade */
  assetId: string;
  /** Order side */
  side: OrderSide;
  /** Order type */
  type?: OrderType;
  /** Price (required for limit orders, 0-1) */
  price?: number;
  /** Order size */
  size: string;
  /** Time in force */
  tif?: TimeInForce;
  /** Nonce for replay protection */
  nonce?: number;
}

export interface CreateOrderResponse {
  /** Success flag */
  success: boolean;
  /** Order ID if successful */
  orderId?: string;
  /** Error message if failed */
  error?: string;
  /** Order details */
  order?: Order;
  /** Remaining balance */
  remainingBalance?: string;
}

export interface CancelOrderRequest {
  /** Order ID to cancel */
  orderId: string;
  /** Market condition ID */
  market?: string;
  /** Asset ID */
  assetId?: string;
}

export interface CancelOrderResponse {
  /** Success flag */
  success: boolean;
  /** Cancelled order ID */
  orderId: string;
  /** Error message if failed */
  error?: string;
}

export interface CancelAllOrdersRequest {
  /** Filter by market */
  market?: string;
  /** Filter by asset */
  assetId?: string;
}

// ============================================================================
// Position/Balance Types
// ============================================================================

export interface Position {
  /** Token ID */
  assetId: string;
  /** Market condition ID */
  market: string;
  /** Outcome name */
  outcome: string;
  /** Position size */
  size: string;
  /** Average entry price */
  avgPrice: number;
  /** Current price */
  currentPrice: number;
  /** unrealized PnL */
  unrealizedPnl: string;
  /** Realized PnL */
  realizedPnl: string;
  /** Position value in USDC */
  value: string;
}

export interface Balance {
  /** USDC balance */
  usdc: string;
  /** Collateral balance for neg risk markets */
  collateral?: string;
  /** Total portfolio value */
  totalValue: string;
  /** Available for trading */
  available: string;
  /** Locked in orders */
  locked: string;
}

// ============================================================================
// API Response Types
// ============================================================================

export interface ApiResponse<T> {
  /** Success flag */
  success: boolean;
  /** Response data */
  data?: T;
  /** Error details */
  error?: ApiError;
  /** Pagination info */
  pagination?: PaginationInfo;
}

export interface ApiError {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Additional details */
  details?: Record<string, unknown>;
}

export interface PaginationInfo {
  /** Total count */
  total: number;
  /** Current limit */
  limit: number;
  /** Next cursor */
  nextCursor?: string;
  /** Has more pages */
  hasMore: boolean;
}

// ============================================================================
// WebSocket Types
// ============================================================================

export type WebSocketStatus = "CONNECTING" | "OPEN" | "CLOSING" | "CLOSED";

export interface WebSocketMessage {
  /** Message type */
  type: WsMessageType;
  /** Channel/topic */
  channel?: string;
  /** Message payload */
  data?: unknown;
  /** Timestamp */
  timestamp?: string;
  /** Sequence number for ordering */
  seq?: number;
}

export type WsMessageType =
  | "subscribe"
  | "unsubscribe"
  | "orderbook"
  | "trade"
  | "order"
  | "ticker"
  | "heartbeat"
  | "error"
  | "connected";

export interface WsSubscriptionRequest {
  /** Type of subscription */
  type: "orderbook" | "trades" | "orders" | "tickers";
  /** Market to subscribe to */
  market?: string;
  /** Specific asset/token */
  assetId?: string;
  /** Whether to request deltas or snapshots */
  delta?: boolean;
}

export interface WsOrderBookMessage {
  type: "orderbook";
  market: string;
  assetId: string;
  data: OrderBookDelta;
  timestamp: string;
}

export interface WsTradeMessage {
  type: "trade";
  market: string;
  assetId: string;
  data: Trade;
  timestamp: string;
}

export interface WsOrderMessage {
  type: "order";
  data: Order;
  timestamp: string;
}

// ============================================================================
// Config Types
// ============================================================================

export interface ClobClientConfig {
  /** API credentials */
  credentials?: PolymarketCredentials;
  /** Environment */
  env?: "mainnet" | "testnet";
  /** Custom API URL override */
  apiUrl?: string;
  /** Custom WebSocket URL override */
  wsUrl?: string;
  /** Signature type (EOA or POLY_GNOSIS_SAFE) */
  signatureType?: SignatureType;
  /** Chain ID override */
  chainId?: number;
  /** Enable debug logging */
  debug?: boolean;
  /** Request timeout in ms */
  timeoutMs?: number;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
}

export type SignatureType = "EOA" | "POLY_GNOSIS_SAFE";

// ============================================================================
// Gamma API Types (for market data)
// ============================================================================

export interface GammaMarket {
  /** Market slug */
  slug: string;
  /** Market question */
  question: string;
  /** Condition ID */
  conditionId: string;
  /** Market description */
  description?: string;
  /** Resolution source */
  resolutionSource?: string;
  /** Start date */
  startDate?: string;
  /** End date */
  endDate?: string;
  /** Image URL */
  imageUrl?: string;
  /** Icon URL */
  icon?: string;
  /** Active status */
  active: boolean;
  /** Closed status */
  closed: boolean;
  /** Archived status */
  archived: boolean;
  /** Volume in USDC */
  volume: string;
  /** Liquidity in USDC */
  liquidity: string;
  /** Outcomes */
  outcomes: string[];
  /** Outcome prices */
  outcomePrices: string[];
  /** Tags */
  tags: string[];
}

export interface GammaMarketsParams {
  /** Filter by active status */
  active?: boolean;
  /** Filter by closed status */
  closed?: boolean;
  /** Filter by archived status */
  archived?: boolean;
  /** Filter by tag */
  tag?: string;
  /** Filter by tags (comma-separated) */
  tags?: string;
  /** Search query */
  search?: string;
  /** Limit results */
  limit?: number;
  /** Offset for pagination */
  offset?: number;
  /** Sort field */
  sort?: string;
  /** Sort order */
  order?: "asc" | "desc";
  /** Filter by end date >= this date */
  endDateMin?: string;
  /** Filter by end date <= this date */
  endDateMax?: string;
}

// ============================================================================
// Utility Types
// ============================================================================

export interface RateLimitInfo {
  /** Limit per time window */
  limit: number;
  /** Remaining requests */
  remaining: number;
  /** Reset time (Unix timestamp) */
  reset: number;
  /** Time window in seconds */
  window: number;
}

export interface RetryOptions {
  /** Maximum retry attempts */
  maxRetries?: number;
  /** Base delay in ms */
  baseDelayMs?: number;
  /** Maximum delay in ms */
  maxDelayMs?: number;
  /** Backoff multiplier */
  backoffMultiplier?: number;
  /** Retry condition function */
  retryCondition?: (error: Error, attempt: number) => boolean;
}

export type Environment = "mainnet" | "testnet" | "dev";
