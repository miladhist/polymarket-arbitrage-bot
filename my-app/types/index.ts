/**
 * Type definitions for Polymarket Arbitrage Bot
 */

// ============================================================================
// Market Types
// ============================================================================

export type AssetType = 'BTC' | 'ETH' | 'SOL' | 'OTHER';

export interface Token {
  token_id: string;
  outcome: string;
  price: number;
  index?: number;
}

export interface Market {
  condition_id: string;
  question: string;
  description?: string;
  asset?: AssetType | string;
  category?: string;
  tags?: string[];
  active: boolean;
  closed?: boolean;
  volume: number;
  liquidity?: number;
  end_date: string;
  created_at?: string;
  tokens: Token[];
  imageUrl?: string;
}

// ============================================================================
// Order Book Types
// ============================================================================

export interface OrderBookLevel {
  price: number;
  size: string;
}

export interface OrderBook {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  bestBid?: number | null;
  bestAsk?: number | null;
  midPrice?: number | null;
  spread?: number | null;
}

// ============================================================================
// Arbitrage Types
// ============================================================================

export type ArbitrageType = 'cross_market' | 'order_book_imbalance';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface ArbitrageMarket {
  conditionId: string;
  tokenId: string;
  outcome: string;
  price: number;
  side: 'YES' | 'NO';
}

export interface ArbitrageOpportunity {
  id: string;
  type: ArbitrageType;
  marketA: ArbitrageMarket;
  marketB: ArbitrageMarket;
  spread: number;
  profitPercent: number;
  confidence: ConfidenceLevel;
  timestamp: number;
  expiry: number;
}

// ============================================================================
// Trade Types
// ============================================================================

export type TradeStatus = 'pending' | 'open' | 'filled' | 'partial' | 'failed' | 'cancelled';
export type TradeType = 'cross_market' | 'order_book_imbalance';

export interface Trade {
  id: string;
  trade_id?: string;
  opportunity_id?: string;
  type: TradeType;
  asset?: string;
  market_a_condition_id?: string;
  market_a_token_id?: string;
  market_b_condition_id?: string;
  market_b_token_id?: string;
  entry_price?: number;
  exit_price?: number;
  size: number;
  pnl: number;
  fees?: number;
  net_pnl?: number;
  status: TradeStatus;
  error_message?: string;
  timestamp: string;
  created_at?: string;
  filled_at?: string;
}

// ============================================================================
// Performance Types
// ============================================================================

export interface PerformanceStats {
  totalPnl: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  bestTrade: number;
  worstTrade: number;
  averageTradeSize: number;
  sharpeRatio: number;
  volumeTraded?: number;
  feesPaid?: number;
}

export interface DailyPerformance {
  date: string;
  totalPnl: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  volumeTraded: number;
  feesPaid: number;
}

// ============================================================================
// Bot Configuration Types
// ============================================================================

export interface ArbitrageConfig {
  minSpread: number;
  maxSlippage: number;
  minConfidence: ConfidenceLevel;
  maxPositions: number;
}

export interface RiskLimits {
  maxDailyLoss: number;
  maxPositionSize: number;
  maxConcurrentTrades: number;
}

export interface ApiSettings {
  env: 'mainnet' | 'testnet';
  rateLimit: number;
}

export interface BotConfig {
  arbitrage_params: ArbitrageConfig;
  risk_limits: RiskLimits;
  api_settings: ApiSettings;
}

// ============================================================================
// WebSocket Types
// ============================================================================

export interface WebSocketMessage {
  type: string;
  channel?: string;
  data?: unknown;
  timestamp?: string;
}

// ============================================================================
// API Response Types
// ============================================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}
