"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  Target,
  Award,
  AlertTriangle,
  Clock,
  DollarSign,
  Percent,
  Activity,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface MetricCardProps {
  label: string;
  value: string;
  change: string;
  positive: boolean;
  icon: React.ElementType;
  delay?: number;
}

const MetricCard = ({ label, value, change, positive, icon: Icon, delay = 0 }: MetricCardProps) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.4 }}
    className="p-3 rounded-lg bg-white/5 border border-white/5 hover:border-white/10 transition-colors"
  >
    <div className="flex items-center justify-between mb-2">
      <Icon className={`w-4 h-4 ${positive ? 'text-emerald-400' : 'text-rose-400'}`} />
      <span className={`text-xs ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
        {positive ? '+' : ''}{change}
      </span>
    </div>
    <p className="text-lg font-bold text-white font-mono">{value}</p>
    <p className="text-xs text-white/50">{label}</p>
  </motion.div>
);

// Animated number counter
const AnimatedNumber = ({ value, prefix = '', suffix = '', decimals = 0 }: { 
  value: number; 
  prefix?: string; 
  suffix?: string;
  decimals?: number;
}) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const duration = 1000;
    const steps = 30;
    const increment = value / steps;
    let current = 0;
    
    const timer = setInterval(() => {
      current += increment;
      if (current >= value) {
        setDisplayValue(value);
        clearInterval(timer);
      } else {
        setDisplayValue(current);
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [value]);

  return (
    <span>
      {prefix}{displayValue.toFixed(decimals)}{suffix}
    </span>
  );
};

export default function PerformanceMetrics() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const metrics = {
    totalPnL: 2847.52,
    winRate: 73.4,
    avgTradeSize: 625,
    bestTrade: 456.50,
    worstTrade: -123.20,
    sharpeRatio: 2.34,
    totalTrades: 156,
    profitableTrades: 114,
  };

  return (
    <Card className="bg-white/5 border-white/10 backdrop-blur-sm overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-white/80 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-violet-400" />
            Performance Metrics
          </CardTitle>
          <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
            <Activity className="w-3 h-3 mr-1" />
            Live
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Main P&L Display */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-4 rounded-xl bg-gradient-to-br from-emerald-500/10 to-emerald-600/5 border border-emerald-500/20"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-emerald-400/80 mb-1">Total Profit & Loss</p>
              <p className="text-3xl font-bold text-emerald-400 font-mono">
                {mounted && <AnimatedNumber value={metrics.totalPnL} prefix="+$" decimals={2} />}
              </p>
            </div>
            <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <TrendingUp className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
              +24.5% this week
            </Badge>
            <span className="text-xs text-white/50">{metrics.profitableTrades}/{metrics.totalTrades} trades won</span>
          </div>
        </motion.div>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="w-full bg-white/5 border border-white/10">
            <TabsTrigger value="overview" className="flex-1 text-xs data-[state=active]:bg-white/10">
              Overview
            </TabsTrigger>
            <TabsTrigger value="trades" className="flex-1 text-xs data-[state=active]:bg-white/10">
              Trades
            </TabsTrigger>
            <TabsTrigger value="risk" className="flex-1 text-xs data-[state=active]:bg-white/10">
              Risk
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <MetricCard
                label="Win Rate"
                value={`${metrics.winRate}%`}
                change="2.3%"
                positive={true}
                icon={Target}
                delay={0}
              />
              <MetricCard
                label="Sharpe Ratio"
                value={metrics.sharpeRatio.toFixed(2)}
                change="0.12"
                positive={true}
                icon={Zap}
                delay={0.1}
              />
            </div>
            <div className="p-3 rounded-lg bg-white/5 border border-white/5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-white/60">Daily Performance</span>
                <span className="text-xs text-emerald-400">+5.2%</span>
              </div>
              <div className="h-16 flex items-end gap-1">
                {[40, 65, 45, 80, 55, 90, 75, 60, 85, 70, 95, 88].map((h, i) => (
                  <motion.div
                    key={i}
                    initial={{ height: 0 }}
                    animate={{ height: `${h}%` }}
                    transition={{ delay: i * 0.05, duration: 0.5 }}
                    className={`flex-1 rounded-t-sm ${h > 70 ? 'bg-emerald-500/60' : h > 50 ? 'bg-cyan-500/60' : 'bg-white/20'}`}
                  />
                ))}
              </div>
              <div className="flex justify-between mt-2 text-xs text-white/40">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>Now</span>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="trades" className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <MetricCard
                label="Avg Trade Size"
                value={`$${metrics.avgTradeSize}`}
                change="12%"
                positive={true}
                icon={DollarSign}
                delay={0}
              />
              <MetricCard
                label="Total Trades"
                value={`${metrics.totalTrades}`}
                change="8"
                positive={true}
                icon={Activity}
                delay={0.1}
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm text-white/80">Best Trade</span>
                </div>
                <span className="text-sm font-medium text-emerald-400">+${metrics.bestTrade.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-lg bg-rose-500/10 border border-rose-500/20">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  <span className="text-sm text-white/80">Worst Trade</span>
                </div>
                <span className="text-sm font-medium text-rose-400">${metrics.worstTrade.toFixed(2)}</span>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="risk" className="mt-4 space-y-3">
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-white/60">Risk Level</span>
                  <span className="text-xs text-amber-400">Medium</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '45%' }}
                    transition={{ duration: 1, delay: 0.3 }}
                    className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500"
                    style={{ width: '45%' }}
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-white/60">Drawdown</span>
                  <span className="text-xs text-emerald-400">-2.4%</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '24%' }}
                    transition={{ duration: 1, delay: 0.4 }}
                    className="h-full bg-rose-500/60"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-white/60">Profit Factor</span>
                  <span className="text-xs text-emerald-400">2.8</span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '70%' }}
                    transition={{ duration: 1, delay: 0.5 }}
                    className="h-full bg-emerald-500/60"
                  />
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
