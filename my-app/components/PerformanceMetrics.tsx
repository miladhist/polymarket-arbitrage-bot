'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, TrendingDown, Activity, Target, Wallet, BarChart3 } from 'lucide-react';
import { PerformanceStats } from '@/types';

interface PerformanceMetricsProps {
  stats: PerformanceStats;
}

export function PerformanceMetrics({ stats }: PerformanceMetricsProps) {
  const isProfitable = stats.totalPnl >= 0;
  const winRate = stats.totalTrades > 0 
    ? (stats.winningTrades / stats.totalTrades) * 100 
    : 0;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {/* Total P&L */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <Wallet className="w-3 h-3" />
            Total P&L
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className={`text-2xl font-bold ${isProfitable ? 'text-emerald-400' : 'text-rose-400'}`}>
            {isProfitable ? '+' : ''}${stats.totalPnl.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            All time profit/loss
          </p>
        </CardContent>
      </Card>

      {/* Win Rate */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <Target className="w-3 h-3" />
            Win Rate
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold text-zinc-100">
            {winRate.toFixed(1)}%
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {stats.winningTrades}/{stats.totalTrades} trades
          </p>
        </CardContent>
      </Card>

      {/* Best Trade */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <TrendingUp className="w-3 h-3 text-emerald-400" />
            Best Trade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold text-emerald-400">
            +${stats.bestTrade.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Largest profit
          </p>
        </CardContent>
      </Card>

      {/* Worst Trade */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <TrendingDown className="w-3 h-3 text-rose-400" />
            Worst Trade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold text-rose-400">
            ${stats.worstTrade.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Largest loss
          </p>
        </CardContent>
      </Card>

      {/* Average Trade Size */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <Activity className="w-3 h-3" />
            Avg Trade Size
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-2xl font-bold text-zinc-100">
            ${stats.averageTradeSize.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Per position
          </p>
        </CardContent>
      </Card>

      {/* Sharpe Ratio */}
      <Card className="bg-zinc-900/50 border-zinc-800">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <BarChart3 className="w-3 h-3" />
            Sharpe Ratio
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className={`text-2xl font-bold ${stats.sharpeRatio > 1 ? 'text-emerald-400' : 'text-zinc-100'}`}>
            {stats.sharpeRatio.toFixed(2)}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Risk-adjusted return
          </p>
        </CardContent>
      </Card>

      {/* Total Trades */}
      <Card className="bg-zinc-900/50 border-zinc-800 col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium text-zinc-500 flex items-center gap-2">
            <Activity className="w-3 h-3" />
            Trading Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-8">
            <div>
              <p className="text-2xl font-bold text-zinc-100">{stats.totalTrades}</p>
              <p className="text-xs text-zinc-500">Total Trades</p>
            </div>
            <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div 
                className="h-full bg-emerald-500 rounded-full"
                style={{ width: `${winRate}%` }}
              />
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-emerald-400">{stats.winningTrades}</p>
              <p className="text-xs text-zinc-500">Wins</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-rose-400">{stats.losingTrades}</p>
              <p className="text-xs text-zinc-500">Losses</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
