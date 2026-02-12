/**
 * Polymarket Arbitrage Bot - Database Queries
 * Production-ready database operations with error handling
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  Market,
  MarketInsert,
  MarketUpdate,
  Opportunity,
  OpportunityInsert,
  OpportunityUpdate,
  Trade,
  TradeInsert,
  TradeUpdate,
  Position,
  PositionInsert,
  PositionUpdate,
  PerformanceMetrics,
  PerformanceMetricsInsert,
  PerformanceMetricsUpdate,
  QueryResult,
  DatabaseError,
  QueryOptions,
  DateRangeFilter,
  PerformanceFilter,
  StrategyType,
  OpportunityStatus,
  TradeStatus,
  PositionStatus,
} from './types';

// ============================================
// CLIENT INITIALIZATION
// ============================================

let supabaseClient: SupabaseClient | null = null;

export function initializeDatabase(url: string, key: string): SupabaseClient {
  supabaseClient = createClient(url, key, {
    auth: {
      autoRefreshToken: true,
      persistSession: false,
    },
    db: {
      schema: 'public',
    },
  });
  return supabaseClient;
}

export function getClient(): SupabaseClient {
  if (!supabaseClient) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY;
    
    if (!url || !key) {
      throw new Error('Database not initialized. Call initializeDatabase() first or set SUPABASE_URL and SUPABASE_KEY environment variables.');
    }
    
    return initializeDatabase(url, key);
  }
  return supabaseClient;
}

// ============================================
// ERROR HANDLING
// ============================================

function handleError(error: unknown): DatabaseError {
  if (error && typeof error === 'object' && 'code' in error) {
    const dbError = error as DatabaseError;
    return {
      code: dbError.code,
      message: dbError.message,
      details: dbError.details,
      hint: dbError.hint,
    };
  }
  
  return {
    code: 'UNKNOWN_ERROR',
    message: error instanceof Error ? error.message : 'Unknown error occurred',
    details: null,
    hint: null,
  };
}

function createSuccessResult<T>(data: T): QueryResult<T> {
  return { success: true, data, error: null };
}

function createErrorResult<T>(error: DatabaseError): QueryResult<T> {
  return { success: false, data: null, error };
}

// ============================================
// MARKET QUERIES
// ============================================

export async function createMarket(market: MarketInsert): Promise<QueryResult<Market>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('markets')
      .insert(market)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Market);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getMarketById(id: string): Promise<QueryResult<Market>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('markets')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Market);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getMarketByMarketId(marketId: string): Promise<QueryResult<Market>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('markets')
      .select('*')
      .eq('market_id', marketId)
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Market);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function updateMarket(id: string, updates: MarketUpdate): Promise<QueryResult<Market>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('markets')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Market);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getActiveMarkets(options?: QueryOptions): Promise<QueryResult<Market[]>> {
  try {
    const client = getClient();
    let query = client
      .from('markets')
      .select('*')
      .eq('status', 'active')
      .gt('expiration', new Date().toISOString());
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('expiration', { ascending: true });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    if (options?.offset) {
      query = query.range(options.offset, options.offset + (options.limit || 100) - 1);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Market[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// OPPORTUNITY QUERIES
// ============================================

export async function recordOpportunity(opportunity: OpportunityInsert): Promise<QueryResult<Opportunity>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('opportunities')
      .insert(opportunity)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Opportunity);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getOpportunityById(id: string): Promise<QueryResult<Opportunity>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('opportunities')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Opportunity);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function updateOpportunityStatus(
  id: string,
  status: OpportunityStatus,
  updates?: Partial<OpportunityUpdate>
): Promise<QueryResult<Opportunity>> {
  try {
    const client = getClient();
    const updateData: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
      ...updates,
    };
    
    if (status === 'analyzing' && !updateData.analyzed_at) {
      updateData.analyzed_at = new Date().toISOString();
    }
    if (status === 'executed' && !updateData.executed_at) {
      updateData.executed_at = new Date().toISOString();
    }
    
    const { data, error } = await client
      .from('opportunities')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Opportunity);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getActiveOpportunities(options?: QueryOptions): Promise<QueryResult<Opportunity[]>> {
  try {
    const client = getClient();
    let query = client
      .from('opportunities')
      .select('*')
      .in('status', ['detected', 'analyzing', 'approved'])
      .gt('expires_at', new Date().toISOString());
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('confidence_score', { ascending: false });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Opportunity[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getOpportunitiesByMarket(
  marketId: string,
  options?: QueryOptions
): Promise<QueryResult<Opportunity[]>> {
  try {
    const client = getClient();
    let query = client
      .from('opportunities')
      .select('*')
      .eq('market_id', marketId);
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('detected_at', { ascending: false });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Opportunity[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// TRADE QUERIES
// ============================================

export async function logTrade(trade: TradeInsert): Promise<QueryResult<Trade>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('trades')
      .insert(trade)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Trade);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getTradeById(id: string): Promise<QueryResult<Trade>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('trades')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Trade);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function updateTradeStatus(
  id: string,
  status: TradeStatus,
  updates?: Partial<TradeUpdate>
): Promise<QueryResult<Trade>> {
  try {
    const client = getClient();
    const updateData: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
      ...updates,
    };
    
    // Set timestamp based on status
    if (status === 'submitted' && !updateData.submitted_at) {
      updateData.submitted_at = new Date().toISOString();
    } else if (status === 'confirmed' && !updateData.confirmed_at) {
      updateData.confirmed_at = new Date().toISOString();
    } else if (status === 'failed' && !updateData.failed_at) {
      updateData.failed_at = new Date().toISOString();
    } else if (status === 'cancelled' && !updateData.cancelled_at) {
      updateData.cancelled_at = new Date().toISOString();
    }
    
    const { data, error } = await client
      .from('trades')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Trade);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getTradesByStatus(
  status: TradeStatus,
  options?: QueryOptions
): Promise<QueryResult<Trade[]>> {
  try {
    const client = getClient();
    let query = client
      .from('trades')
      .select('*')
      .eq('status', status);
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('created_at', { ascending: false });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Trade[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getTradeHistory(
  filter?: DateRangeFilter,
  options?: QueryOptions
): Promise<QueryResult<Trade[]>> {
  try {
    const client = getClient();
    let query = client
      .from('trades')
      .select('*')
      .eq('status', 'confirmed');
    
    if (filter?.startDate) {
      query = query.gte('confirmed_at', filter.startDate.toISOString());
    }
    if (filter?.endDate) {
      query = query.lte('confirmed_at', filter.endDate.toISOString());
    }
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('confirmed_at', { ascending: false });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Trade[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// POSITION QUERIES
// ============================================

export async function createPosition(position: PositionInsert): Promise<QueryResult<Position>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('positions')
      .insert(position)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Position);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getPositionById(id: string): Promise<QueryResult<Position>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('positions')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Position);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function updatePositionStatus(
  id: string,
  status: PositionStatus,
  updates?: Partial<PositionUpdate>
): Promise<QueryResult<Position>> {
  try {
    const client = getClient();
    const updateData: Record<string, unknown> = {
      status,
      last_updated: new Date().toISOString(),
      ...updates,
    };
    
    if (status === 'closed' && !updateData.closed_at) {
      updateData.closed_at = new Date().toISOString();
    }
    
    const { data, error } = await client
      .from('positions')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as Position);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function closePosition(
  id: string,
  exitData: {
    exit_trade_id: string;
    exit_price: number;
    exit_size: number;
    exit_fee: number;
    exit_cost: number;
  }
): Promise<QueryResult<Position>> {
  return updatePositionStatus(id, 'closed', {
    ...exitData,
    status: 'closed',
  });
}

export async function getOpenPositions(options?: QueryOptions): Promise<QueryResult<Position[]>> {
  try {
    const client = getClient();
    let query = client
      .from('positions')
      .select('*')
      .eq('status', 'open');
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('opened_at', { ascending: false });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Position[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getPositionsByMarket(
  marketId: string,
  options?: QueryOptions
): Promise<QueryResult<Position[]>> {
  try {
    const client = getClient();
    let query = client
      .from('positions')
      .select('*')
      .eq('market_id', marketId);
    
    if (options?.orderBy) {
      query = query.order(options.orderBy, { ascending: options.orderDirection === 'asc' });
    } else {
      query = query.order('opened_at', { ascending: false });
    }
    
    if (options?.limit) {
      query = query.limit(options.limit);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return createSuccessResult(data as Position[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// PERFORMANCE METRICS QUERIES
// ============================================

export async function createPerformanceMetrics(
  metrics: PerformanceMetricsInsert
): Promise<QueryResult<PerformanceMetrics>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('performance_metrics')
      .insert(metrics)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as PerformanceMetrics);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getPerformanceMetrics(
  periodType: string,
  periodStart: Date
): Promise<QueryResult<PerformanceMetrics>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('performance_metrics')
      .select('*')
      .eq('period_type', periodType)
      .eq('period_start', periodStart.toISOString())
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as PerformanceMetrics);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function updatePerformanceMetrics(
  id: string,
  updates: PerformanceMetricsUpdate
): Promise<QueryResult<PerformanceMetrics>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('performance_metrics')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return createSuccessResult(data as PerformanceMetrics);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function getPerformanceHistory(
  periodType: string,
  limit: number = 30
): Promise<QueryResult<PerformanceMetrics[]>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('performance_metrics')
      .select('*')
      .eq('period_type', periodType)
      .order('period_start', { ascending: false })
      .limit(limit);
    
    if (error) throw error;
    return createSuccessResult(data as PerformanceMetrics[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// BULK OPERATIONS
// ============================================

export async function bulkInsertOpportunities(
  opportunities: OpportunityInsert[]
): Promise<QueryResult<Opportunity[]>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('opportunities')
      .insert(opportunities)
      .select();
    
    if (error) throw error;
    return createSuccessResult(data as Opportunity[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

export async function bulkInsertTrades(
  trades: TradeInsert[]
): Promise<QueryResult<Trade[]>> {
  try {
    const client = getClient();
    const { data, error } = await client
      .from('trades')
      .insert(trades)
      .select();
    
    if (error) throw error;
    return createSuccessResult(data as Trade[]);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// TRANSACTION SUPPORT
// ============================================

export async function executeTransaction<T>(
  operations: (client: SupabaseClient) => Promise<T>
): Promise<QueryResult<T>> {
  try {
    const client = getClient();
    // Note: Supabase JS client doesn't support true transactions across multiple requests
    // For atomic operations, use RPC calls or database functions
    const result = await operations(client);
    return createSuccessResult(result);
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

export function isDuplicateError(error: DatabaseError): boolean {
  return error.code === '23505' || error.message?.includes('unique constraint');
}

export function isForeignKeyError(error: DatabaseError): boolean {
  return error.code === '23503' || error.message?.includes('foreign key constraint');
}

export function isNotNullError(error: DatabaseError): boolean {
  return error.code === '23502' || error.message?.includes('not-null constraint');
}
