/**
 * Polymarket CLOB (Central Limit Order Book) API Client
 *
 * Features:
 * - Authentication with API keys
 * - Order book fetching
 * - Trade history
 * - Market data retrieval
 * - Order placement and cancellation
 * - WebSocket for real-time updates
 * - Rate limiting and retry logic
 */

import { createHash, createHmac } from "crypto";
import { EventEmitter } from "events";
import * as WebSocket from "ws";
import {
  CLOB_API_URL,
  CLOB_WS_URL,
  GAMMA_API_URL,
  RATE_LIMITS,
  RETRY_CONFIG,
  TIME_CONSTANTS,
} from "./constants";
import {
  type ApiResponse,
  type ApiError,
  type Balance,
  type CancelOrderRequest,
  type CancelOrderResponse,
  type ClobClientConfig,
  type CreateOrderRequest,
  type CreateOrderResponse,
  type Environment,
  type GammaMarket,
  type GammaMarketsParams,
  type Market,
  type Order,
  type OrderBook,
  type OrderBookDelta,
  type OrderSide,
  type OrderType,
  type PolymarketCredentials,
  type Position,
  type RetryOptions,
  type TimeInForce,
  type Trade,
  type TradeHistoryParams,
  type WebSocketStatus,
  type WsMessageType,
  type WsOrderBookMessage,
  type WsSubscriptionRequest,
  type WsTradeMessage,
  type WsOrderMessage,
} from "./types";

// ============================================================================
// Error Classes
// ============================================================================

export class PolymarketError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode?: number,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "PolymarketError";
  }
}

export class RateLimitError extends PolymarketError {
  constructor(
    message: string,
    public readonly retryAfter: number,
    public readonly limit: number,
    public readonly remaining: number
  ) {
    super(message, "RATE_LIMIT_ERROR", 429);
    this.name = "RateLimitError";
  }
}

export class AuthenticationError extends PolymarketError {
  constructor(message: string = "Authentication failed") {
    super(message, "AUTH_ERROR", 401);
    this.name = "AuthenticationError";
  }
}

export class WebSocketError extends PolymarketError {
  constructor(message: string, public readonly wsCode?: number) {
    super(message, "WS_ERROR");
    this.name = "WebSocketError";
  }
}

// ============================================================================
// Rate Limiter
// ============================================================================

class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  private readonly maxTokens: number;
  private readonly refillRate: number; // tokens per second

  constructor(maxTokens: number, refillRate: number) {
    this.maxTokens = maxTokens;
    this.tokens = maxTokens;
    this.refillRate = refillRate;
    this.lastRefill = Date.now();
  }

  async acquire(): Promise<void> {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }

    // Calculate wait time
    const waitTime = Math.ceil((1 - this.tokens) * (1000 / this.refillRate));
    await sleep(waitTime);
    return this.acquire();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    const tokensToAdd = elapsed * this.refillRate;

    this.tokens = Math.min(this.maxTokens, this.tokens + tokensToAdd);
    this.lastRefill = now;
  }
}

// ============================================================================
// Retry Utility
// ============================================================================

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = RETRY_CONFIG.maxRetries,
    baseDelayMs = RETRY_CONFIG.baseDelayMs,
    maxDelayMs = RETRY_CONFIG.maxDelayMs,
    backoffMultiplier = RETRY_CONFIG.backoffMultiplier,
    retryCondition,
  } = options;

  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      if (attempt === maxRetries) {
        break;
      }

      // Check if we should retry
      if (retryCondition && !retryCondition(lastError, attempt)) {
        throw lastError;
      }

      // Don't retry on authentication errors
      if (lastError instanceof AuthenticationError) {
        throw lastError;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        baseDelayMs * Math.pow(backoffMultiplier, attempt),
        maxDelayMs
      );

      // Add jitter
      const jitter = Math.random() * 0.1 * delay;
      await sleep(delay + jitter);
    }
  }

  throw lastError;
}

// ============================================================================
// CLOB Client
// ============================================================================

export class PolymarketClobClient extends EventEmitter {
  private readonly credentials?: PolymarketCredentials;
  private readonly apiUrl: string;
  private readonly gammaUrl: string;
  private readonly wsUrl: string;
  private readonly env: Environment;
  private readonly debug: boolean;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  // Rate limiters
  private readonly restRateLimiter: RateLimiter;
  private readonly orderRateLimiter: RateLimiter;

  // WebSocket
  private ws?: WebSocket;
  private wsStatus: WebSocketStatus = "CLOSED";
  private wsReconnectAttempts = 0;
  private readonly wsMaxReconnectAttempts = 10;
  private wsReconnectDelay = 1000;
  private wsSubscriptions: Map<string, WsSubscriptionRequest> = new Map();
  private wsHeartbeatInterval?: NodeJS.Timeout;

  // Cache
  private marketCache: Map<string, { data: Market; timestamp: number }> =
    new Map();
  private orderBookCache: Map<string, { data: OrderBook; timestamp: number }> =
    new Map();

  constructor(config: ClobClientConfig = {}) {
    super();

    this.env = config.env || "mainnet";
    this.apiUrl = config.apiUrl || CLOB_API_URL[this.env];
    this.gammaUrl = config.env === "testnet" ? GAMMA_API_URL.testnet : GAMMA_API_URL.mainnet;
    this.wsUrl = config.wsUrl || CLOB_WS_URL[this.env];
    this.credentials = config.credentials;
    this.debug = config.debug || false;
    this.timeoutMs = config.timeoutMs || 30000;
    this.fetchImpl = config.fetch || fetch;

    // Initialize rate limiters
    this.restRateLimiter = new RateLimiter(RATE_LIMITS.REST_API, RATE_LIMITS.REST_API);
    this.orderRateLimiter = new RateLimiter(
      RATE_LIMITS.ORDER_PLACEMENT,
      RATE_LIMITS.ORDER_PLACEMENT
    );

    this.log("debug", "CLOB Client initialized", {
      env: this.env,
      apiUrl: this.apiUrl,
      wsUrl: this.wsUrl,
    });
  }

  // ==========================================================================
  // Logging
  // ==========================================================================

  private log(level: "debug" | "info" | "warn" | "error", message: string, meta?: Record<string, unknown>): void {
    if (!this.debug && level === "debug") return;

    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level: level.toUpperCase(),
      message,
      ...meta,
    };

    if (level === "error") {
      console.error(`[${timestamp}] [CLOB] ${message}`, meta || "");
    } else if (level === "warn") {
      console.warn(`[${timestamp}] [CLOB] ${message}`, meta || "");
    } else {
      console.log(`[${timestamp}] [CLOB] ${message}`, meta || "");
    }
  }

  // ==========================================================================
  // Authentication
  // ==========================================================================

  private generateAuthHeaders(method: string, path: string, body?: string): Record<string, string> {
    if (!this.credentials) {
      throw new AuthenticationError("Credentials not provided");
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const message = timestamp + method + path + (body || "");

    // Create signature using HMAC-SHA256
    const signature = createHmac("sha256", this.credentials.apiSecret)
      .update(message)
      .digest("hex");

    return {
      "POLYMARKET-API-KEY": this.credentials.apiKey,
      "POLYMARKET-SIGNATURE": signature,
      "POLYMARKET-TIMESTAMP": timestamp,
      "POLYMARKET-PASSPHRASE": this.credentials.passphrase,
      "Content-Type": "application/json",
    };
  }

  private isPublicEndpoint(path: string): boolean {
    const publicPaths = ["/markets", "/orderbook", "/trades", "/tickers"];
    return publicPaths.some((p) => path.startsWith(p));
  }

  // ==========================================================================
  // HTTP Request Helper
  // ==========================================================================

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    options: { skipRateLimit?: boolean; skipAuth?: boolean } = {}
  ): Promise<T> {
    const url = `${this.apiUrl}${path}`;

    // Apply rate limiting for non-order requests
    if (!options.skipRateLimit && !path.includes("/order")) {
      await this.restRateLimiter.acquire();
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
    };

    // Add authentication headers if needed
    if (!options.skipAuth && !this.isPublicEndpoint(path) && this.credentials) {
      const bodyStr = body ? JSON.stringify(body) : "";
      const authHeaders = this.generateAuthHeaders(method, path, bodyStr);
      Object.assign(headers, authHeaders);
    } else if (this.credentials) {
      // Even for public endpoints, include API key if available (for higher rate limits)
      headers["POLYMARKET-API-KEY"] = this.credentials.apiKey;
    }

    this.log("debug", `HTTP ${method} ${path}`, { body });

    const response = await this.fetchImpl(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    // Handle rate limiting
    if (response.status === 429) {
      const retryAfter = parseInt(response.headers.get("Retry-After") || "60", 10);
      const limit = parseInt(response.headers.get("X-RateLimit-Limit") || "0", 10);
      const remaining = parseInt(response.headers.get("X-RateLimit-Remaining") || "0", 10);
      throw new RateLimitError("Rate limit exceeded", retryAfter, limit, remaining);
    }

    // Handle authentication errors
    if (response.status === 401) {
      throw new AuthenticationError();
    }

    // Handle other errors
    if (!response.ok) {
      const errorBody = await response.text();
      let errorData: ApiError;

      try {
        errorData = JSON.parse(errorBody);
      } catch {
        errorData = { code: "UNKNOWN_ERROR", message: errorBody };
      }

      throw new PolymarketError(
        errorData.message || `HTTP ${response.status}`,
        errorData.code,
        response.status,
        errorData.details
      );
    }

    // Parse response
    const data = (await response.json()) as ApiResponse<T>;

    if (!data.success) {
      throw new PolymarketError(
        data.error?.message || "Request failed",
        data.error?.code || "REQUEST_FAILED",
        response.status,
        data.error?.details
      );
    }

    return data.data as T;
  }

  // ==========================================================================
  // Market Data API
  // ==========================================================================

  /**
   * Get all active markets with optional filtering
   */
  async getMarkets(params?: GammaMarketsParams): Promise<Market[]> {
    const queryParams = new URLSearchParams();

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          queryParams.append(key, String(value));
        }
      });
    }

    const query = queryParams.toString() ? `?${queryParams.toString()}` : "";

    return withRetry(async () => {
      const response = await this.fetchImpl(`${this.gammaUrl}/markets${query}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new PolymarketError("Failed to fetch markets", "MARKETS_FETCH_ERROR", response.status);
      }

      const data = (await response.json()) as { markets: GammaMarket[] };

      // Transform Gamma format to our Market type
      return data.markets.map((m) => this.transformGammaMarket(m));
    });
  }

  /**
   * Get a specific market by condition ID
   */
  async getMarket(conditionId: string): Promise<Market | null> {
    // Check cache first
    const cached = this.marketCache.get(conditionId);
    if (cached && Date.now() - cached.timestamp < TIME_CONSTANTS.CACHE_TTL_MS) {
      return cached.data;
    }

    return withRetry(async () => {
      try {
        const market = await this.request<Market>("GET", `/markets/${conditionId}`, undefined, {
          skipAuth: true,
        });

        // Update cache
        this.marketCache.set(conditionId, { data: market, timestamp: Date.now() });

        return market;
      } catch (error) {
        if ((error as PolymarketError).statusCode === 404) {
          return null;
        }
        throw error;
      }
    });
  }

  /**
   * Get 15-minute prediction markets for specific assets
   */
  async getFifteenMinuteMarkets(assets: Array<"BTC" | "ETH" | "SOL">): Promise<Market[]> {
    const allMarkets = await this.getMarkets({
      active: true,
      closed: false,
      tags: "15-minutes,crypto",
      limit: 100,
    });

    // Filter for specific assets
    const assetTags = assets.map((a) => a.toLowerCase());
    return allMarkets.filter(
      (m) => m.tags.some((tag) => assetTags.includes(tag.toLowerCase()))
    );
  }

  /**
   * Get BTC 15-minute prediction markets
   */
  async getBTCMarkets(): Promise<Market[]> {
    return this.getFifteenMinuteMarkets(["BTC"]);
  }

  /**
   * Get ETH 15-minute prediction markets
   */
  async getETHMarkets(): Promise<Market[]> {
    return this.getFifteenMinuteMarkets(["ETH"]);
  }

  /**
   * Get SOL 15-minute prediction markets
   */
  async getSOLMarkets(): Promise<Market[]> {
    return this.getFifteenMinuteMarkets(["SOL"]);
  }

  // ==========================================================================
  // Order Book API
  // ==========================================================================

  /**
   * Get order book for a specific market and token
   */
  async getOrderBook(conditionId: string, tokenId: string): Promise<OrderBook> {
    const cacheKey = `${conditionId}-${tokenId}`;

    // Check cache
    const cached = this.orderBookCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < TIME_CONSTANTS.CACHE_TTL_MS) {
      return cached.data;
    }

    return withRetry(async () => {
      const orderBook = await this.request<OrderBook>(
        "GET",
        `/orderbook/${conditionId}?token_id=${tokenId}&depth=${TIME_CONSTANTS.ORDER_BOOK_DEPTH}`,
        undefined,
        { skipAuth: true }
      );

      // Enrich with calculated fields
      const enriched = this.enrichOrderBook(orderBook);

      // Update cache
      this.orderBookCache.set(cacheKey, { data: enriched, timestamp: Date.now() });

      return enriched;
    });
  }

  /**
   * Get order books for multiple markets efficiently
   */
  async getOrderBooks(
    markets: Array<{ conditionId: string; tokenId: string }>
  ): Promise<Map<string, OrderBook>> {
    const results = new Map<string, OrderBook>();

    // Process in batches to avoid rate limits
    const batchSize = 5;
    for (let i = 0; i < markets.length; i += batchSize) {
      const batch = markets.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async ({ conditionId, tokenId }) => {
          try {
            const orderBook = await this.getOrderBook(conditionId, tokenId);
            return { key: `${conditionId}-${tokenId}`, orderBook };
          } catch (error) {
            this.log("error", `Failed to fetch order book for ${conditionId}`, { error });
            return null;
          }
        })
      );

      batchResults.forEach((result) => {
        if (result) {
          results.set(result.key, result.orderBook);
        }
      });
    }

    return results;
  }

  private enrichOrderBook(orderBook: OrderBook): OrderBook {
    const bestBid = orderBook.bids.length > 0 ? orderBook.bids[0].price : null;
    const bestAsk = orderBook.asks.length > 0 ? orderBook.asks[0].price : null;
    const midPrice =
      bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;
    const spread =
      bestBid !== null && bestAsk !== null
        ? ((bestAsk - bestBid) / ((bestAsk + bestBid) / 2)) * 100
        : null;

    return {
      ...orderBook,
      bestBid,
      bestAsk,
      midPrice,
      spread,
    };
  }

  // ==========================================================================
  // Trade History API
  // ==========================================================================

  /**
   * Get trade history with optional filtering
   */
  async getTrades(params?: TradeHistoryParams): Promise<Trade[]> {
    const queryParams = new URLSearchParams();

    if (params) {
      if (params.market) queryParams.append("market", params.market);
      if (params.assetId) queryParams.append("asset_id", params.assetId);
      if (params.startTime) queryParams.append("start_time", params.startTime);
      if (params.endTime) queryParams.append("end_time", params.endTime);
      if (params.limit) queryParams.append("limit", String(params.limit));
      if (params.cursor) queryParams.append("cursor", params.cursor);
      if (params.side) queryParams.append("side", params.side);
    }

    const query = queryParams.toString() ? `?${queryParams.toString()}` : "";

    return withRetry(async () => {
      return this.request<Trade[]>("GET", `/trades${query}`, undefined, { skipAuth: true });
    });
  }

  /**
   * Get recent trades for a specific market
   */
  async getMarketTrades(conditionId: string, tokenId: string, limit = 100): Promise<Trade[]> {
    return this.getTrades({
      market: conditionId,
      assetId: tokenId,
      limit,
    });
  }

  // ==========================================================================
  // Order Management API
  // ==========================================================================

  /**
   * Place a new order
   */
  async createOrder(request: CreateOrderRequest): Promise<CreateOrderResponse> {
    await this.orderRateLimiter.acquire();

    this.log("info", "Placing order", request);

    return withRetry(
      async () => {
        const response = await this.request<CreateOrderResponse>("POST", "/order", request);
        this.log("info", "Order placed successfully", { orderId: response.orderId });
        return response;
      },
      {
        retryCondition: (error) => {
          // Retry on network errors or 5xx errors
          const statusCode = (error as PolymarketError).statusCode;
          return !statusCode || statusCode >= 500;
        },
      }
    );
  }

  /**
   * Place a buy order
   */
  async buy(
    market: string,
    tokenId: string,
    price: number,
    size: string,
    options: { tif?: TimeInForce; type?: OrderType } = {}
  ): Promise<CreateOrderResponse> {
    return this.createOrder({
      market,
      assetId: tokenId,
      side: "BUY",
      type: options.type || "LIMIT",
      price,
      size,
      tif: options.tif || "GTC",
    });
  }

  /**
   * Place a sell order
   */
  async sell(
    market: string,
    tokenId: string,
    price: number,
    size: string,
    options: { tif?: TimeInForce; type?: OrderType } = {}
  ): Promise<CreateOrderResponse> {
    return this.createOrder({
      market,
      assetId: tokenId,
      side: "SELL",
      type: options.type || "LIMIT",
      price,
      size,
      tif: options.tif || "GTC",
    });
  }

  /**
   * Cancel an order
   */
  async cancelOrder(request: CancelOrderRequest): Promise<CancelOrderResponse> {
    await this.orderRateLimiter.acquire();

    this.log("info", "Cancelling order", { orderId: request.orderId });

    return withRetry(async () => {
      return this.request<CancelOrderResponse>("DELETE", `/order/${request.orderId}`);
    });
  }

  /**
   * Cancel all orders for a market or asset
   */
  async cancelAllOrders(market?: string, assetId?: string): Promise<{ cancelled: string[] }> {
    await this.orderRateLimiter.acquire();

    const queryParams = new URLSearchParams();
    if (market) queryParams.append("market", market);
    if (assetId) queryParams.append("asset_id", assetId);

    const query = queryParams.toString() ? `?${queryParams.toString()}` : "";

    return withRetry(async () => {
      return this.request<{ cancelled: string[] }>("DELETE", `/orders${query}`);
    });
  }

  /**
   * Get open orders
   */
  async getOpenOrders(market?: string, assetId?: string): Promise<Order[]> {
    const queryParams = new URLSearchParams();
    if (market) queryParams.append("market", market);
    if (assetId) queryParams.append("asset_id", assetId);

    const query = queryParams.toString() ? `?${queryParams.toString()}` : "";

    return withRetry(async () => {
      return this.request<Order[]>("GET", `/orders${query}`);
    });
  }

  // ==========================================================================
  // Account/Position API
  // ==========================================================================

  /**
   * Get account balance
   */
  async getBalance(): Promise<Balance> {
    return withRetry(async () => {
      return this.request<Balance>("GET", "/balance");
    });
  }

  /**
   * Get positions
   */
  async getPositions(market?: string): Promise<Position[]> {
    const query = market ? `?market=${market}` : "";

    return withRetry(async () => {
      return this.request<Position[]>("GET", `/positions${query}`);
    });
  }

  // ==========================================================================
  // WebSocket API
  // ==========================================================================

  /**
   * Connect to WebSocket for real-time updates
   */
  connectWebSocket(): void {
    if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
      this.log("debug", "WebSocket already connected or connecting");
      return;
    }

    this.wsStatus = "CONNECTING";
    this.emit("ws:connecting");

    this.log("info", "Connecting to WebSocket", { url: this.wsUrl });

    this.ws = new WebSocket(this.wsUrl);

    this.ws.on("open", () => {
      this.wsStatus = "OPEN";
      this.wsReconnectAttempts = 0;
      this.emit("ws:open");
      this.log("info", "WebSocket connected");

      // Resubscribe to previous subscriptions
      this.resubscribeAll();

      // Start heartbeat
      this.startHeartbeat();
    });

    this.ws.on("message", (data: WebSocket.Data) => {
      try {
        const message = JSON.parse(data.toString()) as { type: WsMessageType };
        this.handleWebSocketMessage(message);
      } catch (error) {
        this.log("error", "Failed to parse WebSocket message", { error, data: data.toString() });
      }
    });

    this.ws.on("error", (error: Error) => {
      this.wsStatus = "CLOSED";
      this.emit("ws:error", error);
      this.log("error", "WebSocket error", { error: error.message });
    });

    this.ws.on("close", (code: number, reason: Buffer) => {
      this.wsStatus = "CLOSED";
      this.stopHeartbeat();
      this.emit("ws:close", code, reason.toString());
      this.log("warn", "WebSocket closed", { code, reason: reason.toString() });

      // Attempt reconnection
      if (this.wsReconnectAttempts < this.wsMaxReconnectAttempts) {
        this.scheduleReconnect();
      } else {
        this.emit("ws:max_reconnects_exceeded");
        this.log("error", "WebSocket max reconnection attempts exceeded");
      }
    });
  }

  /**
   * Disconnect WebSocket
   */
  disconnectWebSocket(): void {
    this.wsReconnectAttempts = this.wsMaxReconnectAttempts; // Prevent auto-reconnect
    this.stopHeartbeat();

    if (this.ws) {
      this.ws.close();
      this.ws = undefined;
    }

    this.wsStatus = "CLOSED";
    this.emit("ws:disconnected");
  }

  /**
   * Subscribe to order book updates
   */
  subscribeOrderBook(conditionId: string, tokenId: string, delta = true): void {
    const subscription: WsSubscriptionRequest = {
      type: "orderbook",
      market: conditionId,
      assetId: tokenId,
      delta,
    };

    this.wsSubscriptions.set(`orderbook:${conditionId}:${tokenId}`, subscription);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendWebSocketMessage({
        type: "subscribe",
        channel: "orderbook",
        data: { conditionId, tokenId, delta },
      });
    }
  }

  /**
   * Subscribe to trade updates
   */
  subscribeTrades(conditionId: string, tokenId: string): void {
    const subscription: WsSubscriptionRequest = {
      type: "trades",
      market: conditionId,
      assetId: tokenId,
    };

    this.wsSubscriptions.set(`trades:${conditionId}:${tokenId}`, subscription);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendWebSocketMessage({
        type: "subscribe",
        channel: "trades",
        data: { conditionId, tokenId },
      });
    }
  }

  /**
   * Subscribe to order updates
   */
  subscribeOrders(): void {
    const subscription: WsSubscriptionRequest = {
      type: "orders",
    };

    this.wsSubscriptions.set("orders", subscription);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendWebSocketMessage({
        type: "subscribe",
        channel: "orders",
      });
    }
  }

  /**
   * Unsubscribe from a channel
   */
  unsubscribe(type: string, conditionId?: string, tokenId?: string): void {
    const key = tokenId ? `${type}:${conditionId}:${tokenId}` : type;
    this.wsSubscriptions.delete(key);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendWebSocketMessage({
        type: "unsubscribe",
        channel: type,
        data: conditionId ? { conditionId, tokenId } : undefined,
      });
    }
  }

  /**
   * Get WebSocket connection status
   */
  getWebSocketStatus(): WebSocketStatus {
    return this.wsStatus;
  }

  /**
   * Check if WebSocket is connected
   */
  isWebSocketConnected(): boolean {
    return this.wsStatus === "OPEN" && this.ws?.readyState === WebSocket.OPEN;
  }

  private sendWebSocketMessage(message: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private handleWebSocketMessage(message: { type: WsMessageType } & Record<string, unknown>): void {
    switch (message.type) {
      case "orderbook": {
        const orderBookMsg = message as unknown as WsOrderBookMessage;
        this.emit("orderbook", orderBookMsg);
        this.emit(`orderbook:${orderBookMsg.market}:${orderBookMsg.assetId}`, orderBookMsg.data);
        break;
      }

      case "trade": {
        const tradeMsg = message as unknown as WsTradeMessage;
        this.emit("trade", tradeMsg);
        this.emit(`trade:${tradeMsg.market}:${tradeMsg.assetId}`, tradeMsg.data);
        break;
      }

      case "order": {
        const orderMsg = message as unknown as WsOrderMessage;
        this.emit("order", orderMsg);
        this.emit(`order:${orderMsg.data.orderId}`, orderMsg.data);
        break;
      }

      case "heartbeat":
        this.emit("heartbeat", message);
        break;

      case "connected":
        this.emit("ws:authenticated", message);
        break;

      case "error":
        this.emit("ws:error_message", message);
        this.log("error", "WebSocket error message", message);
        break;

      default:
        this.emit("message", message);
    }
  }

  private resubscribeAll(): void {
    for (const entry of Array.from(this.wsSubscriptions.entries())) {
      const [key, subscription] = entry;
      const { type, market, assetId, delta } = subscription;

      if (type === "orders") {
        this.subscribeOrders();
      } else if (market && assetId) {
        if (type === "orderbook") {
          this.subscribeOrderBook(market, assetId, delta);
        } else if (type === "trades") {
          this.subscribeTrades(market, assetId);
        }
      }

      this.log("debug", `Resubscribed to ${key}`);
    }
  }

  private scheduleReconnect(): void {
    this.wsReconnectAttempts++;
    const delay = Math.min(
      this.wsReconnectDelay * Math.pow(2, this.wsReconnectAttempts - 1),
      30000
    );

    this.log("info", `Scheduling WebSocket reconnect in ${delay}ms`, {
      attempt: this.wsReconnectAttempts,
    });

    this.emit("ws:reconnecting", this.wsReconnectAttempts, delay);

    setTimeout(() => {
      this.connectWebSocket();
    }, delay);
  }

  private startHeartbeat(): void {
    this.wsHeartbeatInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendWebSocketMessage({ type: "heartbeat" });
      }
    }, 30000); // 30 seconds
  }

  private stopHeartbeat(): void {
    if (this.wsHeartbeatInterval) {
      clearInterval(this.wsHeartbeatInterval);
      this.wsHeartbeatInterval = undefined;
    }
  }

  // ==========================================================================
  // Utility Methods
  // ==========================================================================

  private transformGammaMarket(gammaMarket: GammaMarket): Market {
    return {
      conditionId: gammaMarket.conditionId,
      question: gammaMarket.question,
      description: gammaMarket.description || "",
      category: gammaMarket.tags[0] || "crypto",
      tags: gammaMarket.tags,
      resolutionTime: gammaMarket.endDate || new Date().toISOString(),
      createdAt: gammaMarket.startDate || new Date().toISOString(),
      status: gammaMarket.closed ? "CLOSED" : gammaMarket.active ? "ACTIVE" : "PAUSED",
      volume: gammaMarket.volume,
      liquidity: gammaMarket.liquidity,
      outcomes: gammaMarket.outcomes.map((name, index) => ({
        tokenId: "", // Would need to fetch separately
        name,
        price: parseFloat(gammaMarket.outcomePrices[index] || "0"),
        conditionId: gammaMarket.conditionId,
        index,
      })),
      minOrderSize: "1",
      tickSize: "0.001",
      feeRateBps: 2,
      negRisk: false,
      imageUrl: gammaMarket.imageUrl || gammaMarket.icon,
    };
  }

  /**
   * Clear caches
   */
  clearCache(): void {
    this.marketCache.clear();
    this.orderBookCache.clear();
    this.log("debug", "Caches cleared");
  }

  /**
   * Get cache stats
   */
  getCacheStats(): { markets: number; orderBooks: number } {
    return {
      markets: this.marketCache.size,
      orderBooks: this.orderBookCache.size,
    };
  }

  /**
   * Close the client and cleanup resources
   */
  close(): void {
    this.disconnectWebSocket();
    this.clearCache();
    this.removeAllListeners();
    this.log("info", "CLOB client closed");
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a new Polymarket CLOB client
 */
export function createClobClient(config?: ClobClientConfig): PolymarketClobClient {
  return new PolymarketClobClient(config);
}

// ============================================================================
// Export Types
// ============================================================================

export * from "./types";
export * from "./constants";
