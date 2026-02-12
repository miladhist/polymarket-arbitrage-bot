/**
 * Polymarket Arbitrage Bot - Performance Tracking
 * Calculate metrics, generate reports, and track trading performance
 */

import { getClient } from './queries';
import {
  Position,
  Trade,
  PerformanceMetrics,
  PerformanceMetricsInsert,
  StrategyType,
  PeriodType,
  DailyPnL,
  WinLossRatio,
  StrategyPerformance,
  SuccessRateByStrategy,
  TradeHistoryResult,
  QueryResult,
} from './types';

// ============================================
// DAILY P&L CALCULATIONS
// ============================================

export async function calculateDailyPnL(
  date: Date = new Date()
): Promise<QueryResult<DailyPnL>> {
  try {
    const client = getClient();
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const { data: positions, error } = await client
      .from('positions')
      .select('*')
      .eq('status', 'closed')
      .gte('closed_at', startOfDay.toISOString())
      .lte('closed_at', endOfDay.toISOString());

    if (error) throw error;

    const closedPositions = positions as Position[];
    
    const grossProfit = closedPositions
      .filter(p => (p.realized_pnl || 0) > 0)
      .reduce((sum, p) => sum + (p.realized_pnl || 0), 0);
    
    const grossLoss = closedPositions
      .filter(p => (p.realized_pnl || 0) < 0)
      .reduce((sum, p) => sum + (p.realized_pnl || 0), 0);
    
    const totalFees = closedPositions.reduce((sum, p) => sum + p.total_fees, 0);
    const netPnL = grossProfit + grossLoss;
    const netPnLAfterFees = netPnL - totalFees;

    const result: DailyPnL = {
      date: startOfDay.toISOString().split('T')[0],
      gross_profit: grossProfit,
      gross_loss: grossLoss,
      net_pnl: netPnL,
      fees: totalFees,
      net_pnl_after_fees: netPnLAfterFees,
      trade_count: closedPositions.length,
      win_count: closedPositions.filter(p => (p.realized_pnl || 0) > 0).length,
      loss_count: closedPositions.filter(p => (p.realized_pnl || 0) < 0).length,
    };

    return { success: true, data: result, error: null };
  } catch (error) {
    return {
      success: false,
      data: null,
      error: {
        code: 'CALCULATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to calculate daily P&L',
        details: null,
        hint: null,
      },
    };
  }
}

// ============================================
// WIN/LOSS RATIO
// ============================================

export async function calculateWinLossRatio(
  filter?: { startDate?: Date; endDate?: Date }
): Promise<QueryResult<WinLossRatio>> {
  try {
    const client = getClient();
    let query = client
      .from('positions')
      .select('*')
      .eq('status', 'closed');

    if (filter?.startDate) {
      query = query.gte('closed_at', filter.startDate.toISOString());
    }
    if (filter?.endDate) {
      query = query.lte('closed_at', filter.endDate.toISOString());
    }

    const { data: positions, error } = await query;
    if (error) throw error;

    const closedPositions = positions as Position[];
    
    const winningTrades = closedPositions.filter(p => (p.realized_pnl || 0) > 0);
    const losingTrades = closedPositions.filter(p => (p.realized_pnl || 0) < 0);
    const breakevenTrades = closedPositions.filter(p => (p.realized_pnl || 0) === 0);
    
    const totalTrades = closedPositions.length;
    const winRate = totalTrades > 0 ? winningTrades.length / totalTrades : 0;
    const lossRate = totalTrades > 0 ? losingTrades.length / totalTrades : 0;
    const breakevenRate = totalTrades > 0 ? breakevenTrades.length / totalTrades : 0;
    
    const grossProfit = winningTrades.reduce((sum, p) => sum + (p.realized_pnl || 0), 0);
    const grossLoss = Math.abs(losingTrades.reduce((sum, p) => sum + (p.realized_pnl || 0), 0));
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0;

    const result: WinLossRatio = {
      total_trades: totalTrades,
      winning_trades: winningTrades.length,
      losing_trades: losingTrades.length,
      breakeven_trades: breakevenTrades.length,
      win_rate: winRate,
      loss_rate: lossRate,
      breakeven_rate: breakevenRate,
      profit_factor: profitFactor,
    };

    return { success: true, data: result, error: null };
  } catch (error) {
    return {
      success: false,
      data: null,
      error: {
        code: 'CALCULATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to calculate win/loss ratio',
        details: null,
        hint: null,
      },
    };
  }
}

// ============================================
// SUCCESS RATE BY STRATEGY
// ============================================

export async function calculateSuccessRateByStrategy(
  filter?: { startDate?: Date; endDate?: Date }
): Promise<QueryResult<SuccessRateByStrategy[]>> {
  try {
    const client = getClient();
    let query = client.from('opportunities').select('*');

    if (filter?.startDate) {
      query = query.gte('detected_at', filter.startDate.toISOString());
    }
    if (filter?.endDate) {
      query = query.lte('detected_at', filter.endDate.toISOString());
    }

    const { data: opportunities, error } = await query;
    if (error) throw error;

    const ops = opportunities as Opportunity[];
    
    // Group by strategy
    const strategyMap = new Map<StrategyType, Opportunity[]>();
    ops.forEach(op => {
      const existing = strategyMap.get(op.strategy) || [];
      existing.push(op);
      strategyMap.set(op.strategy, existing);
    });
    
    const results: SuccessRateByStrategy[] = [];
    
    strategyMap.forEach((strategyOps, strategy) => {
      const total = strategyOps.length;
      const approved = strategyOps.filter(o => ['approved', 'executed'].includes(o.status)).length;
      const executed = strategyOps.filter(o => o.status === 'executed').length;
      
      const avgConfidence = strategyOps.reduce((sum, o) => sum + o.confidence_score, 0) / total;
      const avgProfitPotential = strategyOps
        .filter(o => o.profit_potential !== null)
        .reduce((sum, o) => sum + (o.profit_potential || 0), 0) / 
        strategyOps.filter(o => o.profit_potential !== null).length || 0;
      
      results.push({
        strategy,
        total_opportunities: total,
        approved_opportunities: approved,
        executed_opportunities: executed,
        approval_rate: total > 0 ? approved / total : 0,
        execution_rate: total > 0 ? executed / total : 0,
        avg_confidence_score: avgConfidence,
        avg_profit_potential: avgProfitPotential,
      });
    });

    return { success: true, data: results, error: null };
  } catch (error) {
    return {
      success: false,
      data: null,
      error: {
        code: 'CALCULATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to calculate success rate by strategy',
        details: null,
        hint: null,
      },
    };
  }
}

// ============================================
// STRATEGY PERFORMANCE
// ============================================

export async function calculateStrategyPerformance(
  filter?: { startDate?: Date; endDate?: Date }
): Promise<QueryResult<StrategyPerformance[]>> {
  try {
    const client = getClient();
    let query = client
      .from('positions')
      .select('*')
      .eq('status', 'closed');

    if (filter?.startDate) {
      query = query.gte('closed_at', filter.startDate.toISOString());
    }
    if (filter?.endDate) {
      query = query.lte('closed_at', filter.endDate.toISOString());
    }

    const { data: positions, error } = await query;
    if (error) throw error;

    const closedPositions = positions as Position[];
    
    // Group by strategy
    const strategyMap = new Map<StrategyType, Position[]>();
    closedPositions.forEach(pos => {
      const existing = strategyMap.get(pos.strategy) || [];
      existing.push(pos);
      strategyMap.set(pos.strategy, existing);
    });
    
    const results: StrategyPerformance[] = [];
    
    strategyMap.forEach((strategyPositions, strategy) => {
      const total = strategyPositions.length;
      const winning = strategyPositions.filter(p => (p.realized_pnl || 0) > 0);
      const losing = strategyPositions.filter(p => (p.realized_pnl || 0) < 0);
      
      const totalPnL = strategyPositions.reduce((sum, p) => sum + (p.realized_pnl || 0), 0);
      const profits = winning.map(p => p.realized_pnl || 0);
      const losses = losing.map(p => Math.abs(p.realized_pnl || 0));
      
      results.push({
        strategy,
        total_trades: total,
        winning_trades: winning.length,
        losing_trades: losing.length,
        win_rate: total > 0 ? winning.length / total : 0,
        total_pnl: totalPnL,
        avg_pnl_per_trade: total > 0 ? totalPnL / total : 0,
        max_profit: profits.length > 0 ? Math.max(...profits) : 0,
        max_loss: losses.length > 0 ? Math.max(...losses) : 0,
      });
    });

    return { success: true, data: results, error: null };
  } catch (error) {
    return {
      success: false,
      data: null,
      error: {
        code: 'CALCULATION_ERROR',
        message: error instanceof Error ? error.message : 'Failed to calculate strategy performance',
        details: null,
        hint: null,
      },
    };
  }
}

// ============================================
// HEALTH CHECK
// ============================================

export async function checkDatabaseHealth(): Promise<QueryResult<{ status: string; latency: number }>> {
  try {
    const client = getClient();
    const startTime = Date.now();
    
    const { error } = await client.from('markets').select('id').limit(1);
    
    if (error) throw error;
    
    const latency = Date.now() - startTime;
    
    return createSuccessResult({ status: 'healthy', latency });
  } catch (error) {
    return createErrorResult(handleError(error));
  }
}

// Helper functions for result creation
function createSuccessResult<T>(data: T): QueryResult<T> {
  return { success: true, data, error: null };
}

function createErrorResult<T>(error: DatabaseError): QueryResult<T> {
  return { success: false, data: null, error };
}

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
