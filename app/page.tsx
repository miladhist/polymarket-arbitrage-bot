"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp,
  TrendingDown,
  Activity,
  Wallet,
  Zap,
  Clock,
  ArrowRight,
  RefreshCw,
  Bell,
  Settings,
  Menu,
  X,
  BarChart3,
  Target,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import MarketCard from "./components/MarketCard";
import ArbitrageOpportunity from "./components/ArbitrageOpportunity";
import PerformanceMetrics from "./components/PerformanceMetrics";
import TradeHistory from "./components/TradeHistory";

// Mock real-time data generators
const generatePrice = (base: number, variance: number) => {
  return base + (Math.random() - 0.5) * variance;
};

const markets = [
  { id: "btc", name: "Bitcoin", symbol: "BTC", basePrice: 67500, variance: 200, volume: "2.4B", change24h: 3.2 },
  { id: "eth", name: "Ethereum", symbol: "ETH", basePrice: 3950, variance: 45, volume: "1.1B", change24h: 5.7 },
  { id: "sol", name: "Solana", symbol: "SOL", basePrice: 148.5, variance: 3.5, volume: "892M", change24h: -2.1 },
];

const mockOpportunities = [
  {
    id: 1,
    marketA: { name: "BTC > $70K Mar 15", probability: 62.4, platform: "Polymarket" },
    marketB: { name: "BTC > $70K Mar 15", probability: 58.2, platform: "Kalshi" },
    profit: 4.2,
    risk: "low",
    confidence: 94,
    stake: 1000,
    timeRemaining: "2h 34m",
  },
  {
    id: 2,
    marketA: { name: "ETH ETF Approved", probability: 71.8, platform: "Polymarket" },
    marketB: { name: "ETH ETF Approved", probability: 65.5, platform: "PredictIt" },
    profit: 6.3,
    risk: "medium",
    confidence: 87,
    stake: 500,
    timeRemaining: "5d 12h",
  },
  {
    id: 3,
    marketA: { name: "SOL > $200 Q1", probability: 34.2, platform: "Polymarket" },
    marketB: { name: "SOL > $200 Q1", probability: 41.5, platform: "CryptoX" },
    profit: 7.3,
    risk: "high",
    confidence: 78,
    stake: 750,
    timeRemaining: "18d 6h",
  },
  {
    id: 4,
    marketA: { name: "Fed Rate Cut Mar", probability: 18.5, platform: "Polymarket" },
    marketB: { name: "Fed Rate Cut Mar", probability: 22.1, platform: "Kalshi" },
    profit: 3.6,
    risk: "low",
    confidence: 91,
    stake: 2000,
    timeRemaining: "12d 8h",
  },
];

const mockTrades = [
  { id: 1, market: "BTC > $70K", type: "buy", amount: 500, price: 0.624, profit: 21.5, time: "2m ago", status: "active" },
  { id: 2, market: "ETH ETF", type: "sell", amount: 300, price: 0.718, profit: 15.3, time: "5m ago", status: "closed" },
  { id: 3, market: "SOL > $200", type: "buy", amount: 200, price: 0.342, profit: -8.2, time: "12m ago", status: "active" },
  { id: 4, market: "Fed Rate Cut", type: "buy", amount: 1000, price: 0.185, profit: 36.0, time: "28m ago", status: "closed" },
  { id: 5, market: "BTC > $70K", type: "sell", amount: 750, price: 0.635, profit: 28.5, time: "1h ago", status: "closed" },
];

export default function Dashboard() {
  const [livePrices, setLivePrices] = useState(markets.map(m => m.basePrice));
  const [pnl, setPnl] = useState(2847.52);
  const [activeOpportunities, setActiveOpportunities] = useState(mockOpportunities);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isLive, setIsLive] = useState(true);

  // Simulate real-time price updates
  useEffect(() => {
    if (!isLive) return;
    
    const interval = setInterval(() => {
      setLivePrices(prev => 
        prev.map((price, i) => generatePrice(markets[i].basePrice, markets[i].variance))
      );
      // Randomly update PnL
      setPnl(prev => prev + (Math.random() - 0.4) * 15);
    }, 2000);

    return () => clearInterval(interval);
  }, [isLive]);

  // Simulate new opportunities appearing
  useEffect(() => {
    if (!isLive) return;

    const interval = setInterval(() => {
      if (Math.random() > 0.7) {
        const newOpp = {
          id: Date.now(),
          marketA: { name: "New Market", probability: 45 + Math.random() * 20, platform: "Polymarket" },
          marketB: { name: "New Market", probability: 40 + Math.random() * 20, platform: "Kalshi" },
          profit: 3 + Math.random() * 5,
          risk: Math.random() > 0.5 ? "low" : "medium",
          confidence: 75 + Math.random() * 20,
          stake: 500 + Math.floor(Math.random() * 1500),
          timeRemaining: "3h 20m",
        };
        setActiveOpportunities(prev => [newOpp, ...prev.slice(0, 7)]);
      }
    }, 8000);

    return () => clearInterval(interval);
  }, [isLive]);

  const totalActivePositions = 12;
  const winRate = 73.4;
  const dailyProfit = 284.35;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white overflow-x-hidden">
      {/* Animated background gradient */}
      <div className="fixed inset-0 z-0">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-[128px] animate-pulse" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-violet-500/10 rounded-full blur-[128px] animate-pulse delay-1000" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-emerald-500/5 rounded-full blur-[200px]" />
      </div>

      {/* Grid pattern overlay */}
      <div 
        className="fixed inset-0 z-0 opacity-[0.02]"
        style={{
          backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
                           linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
          backgroundSize: '50px 50px'
        }}
      />

      {/* Header */}
      <header className="relative z-50 border-b border-white/5 backdrop-blur-xl bg-black/20 sticky top-0">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <motion.div
                initial={{ rotate: 0 }}
                animate={{ rotate: 360 }}
                transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center shadow-lg shadow-cyan-500/20"
              >
                <Zap className="w-5 h-5 text-white" />
              </motion.div>
              <div>
                <h1 className="text-xl font-bold bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">
                  PolyArb
                </h1>
                <p className="text-xs text-white/40">Arbitrage Bot</p>
              </div>
            </div>

            {/* Live PnL Display */}
            <motion.div 
              className="hidden md:flex items-center gap-4 px-6 py-2 rounded-full bg-white/5 border border-white/10"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-sm text-white/60">Live P&L</span>
              </div>
              <div className="flex items-center gap-1">
                <span className={`text-lg font-mono font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {pnl >= 0 ? '+' : ''}${pnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <TrendingUp className={`w-4 h-4 ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
              </div>
            </motion.div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsLive(!isLive)}
                className={`relative ${isLive ? 'text-emerald-400' : 'text-white/40'}`}
              >
                <RefreshCw className={`w-5 h-5 ${isLive ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
              </Button>
              <Button variant="ghost" size="icon" className="text-white/60 hover:text-white">
                <Bell className="w-5 h-5" />
              </Button>
              <Button variant="ghost" size="icon" className="text-white/60 hover:text-white">
                <Settings className="w-5 h-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden text-white/60"
                onClick={() => setSidebarOpen(!sidebarOpen)}
              >
                {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Quick Stats Row */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8"
        >
          {[
            { label: "Total P&L", value: `$${pnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, change: "+12.5%", icon: Wallet, color: "emerald" },
            { label: "Active Positions", value: totalActivePositions, change: "3 new", icon: Activity, color: "cyan" },
            { label: "Win Rate", value: `${winRate}%`, change: "+2.3%", icon: Target, color: "violet" },
            { label: "24h Profit", value: `+$${dailyProfit}`, change: "+5.2%", icon: TrendingUp, color: "amber" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.1 }}
              className="relative group"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 to-violet-500/10 rounded-xl blur opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
                <div className="flex items-center justify-between mb-2">
                  <stat.icon className={`w-5 h-5 text-${stat.color}-400`} />
                  <Badge variant="outline" className={`text-xs bg-${stat.color}-500/10 text-${stat.color}-400 border-${stat.color}-500/30`}>
                    {stat.change}
                  </Badge>
                </div>
                <p className="text-2xl font-bold text-white">{stat.value}</p>
                <p className="text-sm text-white/50">{stat.label}</p>
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Market Overview */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-cyan-400" />
              Market Overview
            </h2>
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
              <div className="w-2 h-2 rounded-full bg-emerald-400 mr-2 animate-pulse" />
              Live
            </Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {markets.map((market, i) => (
              <MarketCard
                key={market.id}
                name={market.name}
                symbol={market.symbol}
                price={livePrices[i]}
                volume={market.volume}
                change24h={market.change24h}
                delay={i * 0.1}
              />
            ))}
          </div>
        </section>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Arbitrage Opportunities Feed */}
          <div className="lg:col-span-2 space-y-6">
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-amber-400" />
                  Arbitrage Opportunities
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-white/50">{activeOpportunities.length} found</span>
                  <Button variant="ghost" size="sm" className="text-cyan-400 hover:text-cyan-300">
                    <RefreshCw className="w-4 h-4 mr-1" />
                    Refresh
                  </Button>
                </div>
              </div>
              <div className="space-y-3">
                <AnimatePresence mode="popLayout">
                  {activeOpportunities.map((opp, i) => (
                    <ArbitrageOpportunity
                      key={opp.id}
                      {...opp}
                      delay={i * 0.05}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </section>

            {/* Trade History */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Layers className="w-5 h-5 text-violet-400" />
                  Recent Trades
                </h2>
                <Button variant="ghost" size="sm" className="text-white/60 hover:text-white">
                  View All
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
              <TradeHistory trades={mockTrades} />
            </section>
          </div>

          {/* Right Sidebar - Performance & Active Positions */}
          <div className="space-y-6">
            <PerformanceMetrics />

            {/* Active Positions Mini View */}
            <Card className="bg-white/5 border-white/10 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium text-white/80 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  Active Positions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  { market: "BTC > $70K", side: "Yes", amount: 500, entry: 0.624, current: 0.638, pnl: 14 },
                  { market: "ETH ETF", side: "No", amount: 300, entry: 0.282, current: 0.275, pnl: 7 },
                  { market: "SOL > $200", side: "Yes", amount: 200, entry: 0.342, current: 0.335, pnl: -7 },
                ].map((pos, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    className="p-3 rounded-lg bg-white/5 border border-white/5 hover:border-white/10 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-white">{pos.market}</span>
                      <Badge variant="outline" className={pos.side === "Yes" ? "border-emerald-500/30 text-emerald-400" : "border-rose-500/30 text-rose-400"}>
                        {pos.side}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/50">${pos.amount}</span>
                      <span className="text-white/50">{pos.entry} → {pos.current}</span>
                      <span className={pos.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}>
                        {pos.pnl >= 0 ? "+" : ""}{pos.pnl}%
                      </span>
                    </div>
                  </motion.div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
