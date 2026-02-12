/**
 * Polymarket Arbitrage Bot - Database Types
 * TypeScript types matching the Supabase PostgreSQL schema
 */

// ============================================
// ENUM TYPES
// ============================================

export type MarketStatus = 'active' | 'paused' | 'resolved' | 'expired';
export type OpportunityStatus = 'detected' | 'analyzing' | 'approved' | 'rejected' | 'executed' | 'expired';
export type TradeStatus = 'pending' | 'submitted' | 'confirmed' | 'failed' | 'cancelled';
export type TradeSide = 'buy' | 'sell';
export type PositionStatus = 'open' | 'closing' | 'closed' | 'liquidated';
export type StrategyType = 'cex_dex' | 'cross_exchange' | 'statistical' | 'momentum' | 'news_driven';
export type PeriodType = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'all_time';

// ============================================
// BASE INTERFACES
// ============================================

export interface Market {
  id: string;
  market_id: string;
  asset: string;
  description: string | null;
  category: string | null;
  expiration: string;
  status: MarketStatus;
  polymarket_slug: string | null;
  condition_id: string | null;
  oracle_source: string | null;
  resolution_source: string | null;
  created_at: string;
  updated_at: string;
  metadata: Record<string, unknown>;
}

export interface Opportunity {
  id: string;
  market_id: string;
  strategy: StrategyType;
  status: OpportunityStatus;
  
  // Price data
  polymarket_price: number;
  reference_price: number;
  price_delta: number;
  price_delta_percent: number;
  
  // Opportunity metrics
  confidence_score: number;
  profit_potential: number | null;
  risk_score: number | null;
  expected_value: number | null;
  
  // Analysis data
  detected_at: string;
  analyzed_at: string | null;
  executed_at: string | null;
  expires_at: string;
  
  // Related trade
  trade_id: string | null;
  
  // Metadata
  analysis_notes: string | null;
  rejection_reason: string | null;
  metadata: Record<string, unknown>;
  
  created_at: string;
  updated_at: string;
}

export interface Trade {
  id: string;
  opportunity_id: string | null;
  market_id: string;
  
  // Trade details
  side: TradeSide;
  status: TradeStatus;
  strategy: StrategyType;
  
  // Order details
  order_type: string;
  size: number;
  price: number;
  filled_size: number;
  filled_price: number | null;
  
  // Fees and costs
  fee_amount: number;
  fee_currency: string;
  gas_cost: number | null;
  gas_cost_usd: number | null;
  total_cost: number | null;
  
  // Execution details
  exchange: string;
  order_hash: string | null;
  transaction_hash: string | null;
  wallet_address: string | null;
  
  // Timestamps
  created_at: string;
  submitted_at: string | null;
  confirmed_at: string | null;
  failed_at: string | null;
  cancelled_at: string | null;
  
  // Error handling
  error_message: string | null;
  retry_count: number;
  
  // Metadata
  metadata: Record<string, unknown>;
  updated_at: string;
}

export interface Position {
  id: string;
  market_id: string;
  
  // Position details
  side: TradeSide;
  status: PositionStatus;
  strategy: StrategyType;
  
  // Entry details
  entry_trade_id: string | null;
  entry_price: number;
  entry_size: number;
  entry_fee: number;
  entry_cost: number;
  
  // Exit details
  exit_trade_id: string | null;
  exit_price: number | null;
  exit_size: number | null;
  exit_fee: number | null;
  exit_cost: number | null;
  
  // P&L tracking
  realized_pnl: number | null;
  realized_pnl_percent: number | null;
  unrealized_pnl: number | null;
  unrealized_pnl_percent: number | null;
  total_fees: number;
  net_pnl: number | null;
  
  // Risk management
  stop_loss: number | null;
  take_profit: number | null;
  max_hold_duration: string | null;
  
  // Timestamps
  opened_at: string;
  closed_at: string | null;
  last_updated: string;
  
  // Metadata
  metadata: Record<string, unknown>;
  notes: string | null;
}

export interface PerformanceMetrics {
  id: string;
  
  // Time period
  period_type: PeriodType;
  period_start: string;
  period_end: string;
  
  // Trade statistics
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  breakeven_trades: number;
  
  // Win/loss metrics
  win_rate: number | null;
  loss_rate: number | null;
  
  // P&L metrics
  gross_profit: number;
  gross_loss: number;
  net_pnl: number;
  total_fees: number;
  net_pnl_after_fees: number;
  
  // Returns
  return_percent: number | null;
  return_percent_after_fees: number | null;
  
  // Risk metrics
  max_drawdown: number | null;
  max_drawdown_amount: number | null;
  sharpe_ratio: number | null;
  sortino_ratio: number | null;
  
  // Strategy breakdown
  strategy_breakdown: Record<string, unknown>;
  
  // Average metrics
  avg_trade_size: number | null;
  avg_profit_per_trade: number | null;
  avg_loss_per_trade: number | null;
  avg_winning_trade: number | null;
  avg_losing_trade: number | null;
  avg_hold_duration: string | null;
  
  // Metadata
  created_at: string;
  updated_at: string;
  notes: string | null;
  metadata: Record<string, unknown>;
}

// ============================================
// INSERT/UPDATE TYPES (Partial types for mutations)
// ============================================

export type MarketInsert = Omit<Market, 'id' | 'created_at' | 'updated_at'>;
export type MarketUpdate = Partial<Omit<Market, 'id' | 'created_at' | 'updated_at'>>;

export type OpportunityInsert = Omit<Opportunity, 'id' | 'created_at' | 'updated_at' | 'analyzed_at' | 'executed_at'>;
export type OpportunityUpdate = Partial<Omit<Opportunity, 'id' | 'created_at' | 'updated_at'>>;

export type TradeInsert = Omit<Trade, 'id' | 'created_at' | 'updated_at' | 'submitted_at' | 'confirmed_at' | 'failed_at' | 'cancelled_at'>;
export type TradeUpdate = Partial<Omit<Trade, 'id' | 'created_at' | 'updated_at'>>;

export type PositionInsert = Omit<Position, 'id' | 'opened_at' | 'closed_at' | 'last_updated' | 'realized_pnl' | 'realized_pnl_percent' | 'exit_price' | 'exit_size' | 'exit_fee' | 'exit_cost' | 'exit_trade_id' | 'net_pnl'>;
export type PositionUpdate = Partial<Omit<Position, 'id' | 'opened_at' | 'last_updated'>>;

export type PerformanceMetricsInsert = Omit<PerformanceMetrics, 'id' | 'created_at' | 'updated_at'>;
export type PerformanceMetricsUpdate = Partial<Omit<PerformanceMetrics, 'id' | 'created_at' | 'updated_at'>>;

// ============================================
// QUERY RESULT TYPES
// ============================================

export interface TradeHistoryResult {
  date: string;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  total_pnl: number;
  total_fees: number;
  net_pnl: number;
  win_rate: number;
}

export interface StrategyPerformance {
  strategy: StrategyType;
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  win_rate: number;
  total_pnl: number;
  avg_pnl_per_trade: number;
  max_profit: number;
  max_loss: number;
}

export interface DailyPnL {
  date: string;
  gross_profit: number;
  gross_loss: number;
  net_pnl: number;
  fees: number;
  net_pnl_after_fees: number;
  trade_count: number;
  win_count: number;
  loss_count: number;
}

export interface WinLossRatio {
  total_trades: number;
  winning_trades: number;
  losing_trades: number;
  breakeven_trades: number;
  win_rate: number;
  loss_rate: number;
  breakeven_rate: number;
  profit_factor: number;
}

export interface SuccessRateByStrategy {
  strategy: StrategyType;
  total_opportunities: number;
  approved_opportunities: number;
  executed_opportunities: number;
  approval_rate: number;
  execution_rate: number;
  avg_confidence_score: number;
  avg_profit_potential: number;
}

// ============================================
// DATABASE ERROR TYPES
// ============================================

export interface DatabaseError {
  code: string;
  message: string;
  details: string | null;
  hint: string | null;
}

export type QueryResult<T> = 
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: DatabaseError };

// ============================================
// CONFIGURATION TYPES
// ============================================

export interface DatabaseConfig {
  supabaseUrl: string;
  supabaseKey: string;
  supabaseServiceKey?: string;
  poolSize?: number;
  connectionTimeout?: number;
}

export interface QueryOptions {
  limit?: number;
  offset?: number;
  orderBy?: string;
  orderDirection?: 'asc' | 'desc';
}

export interface DateRangeFilter {
  startDate?: Date;
  endDate?: Date;
}

export interface PerformanceFilter extends DateRangeFilter {
  strategy?: StrategyType;
  status?: TradeStatus | PositionStatus;
}
