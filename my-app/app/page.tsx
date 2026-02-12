'use client';

import { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Activity, 
  TrendingUp, 
  History, 
  Zap,
  RefreshCw,
  Bot,
  AlertCircle
} from 'lucide-react';
import { MarketCard } from '@/components/MarketCard';
import { ArbitrageOpportunity } from '@/components/ArbitrageOpportunity';
import { PerformanceMetrics } from '@/components/PerformanceMetrics';
import { TradeHistory } from '@/components/TradeHistory';
import { 
  Market, 
  OrderBook, 
  ArbitrageOpportunity as ArbOpp,
  Trade,
  PerformanceStats 
} from '@/types';
import { polymarketPublic } from '@/lib/polymarket/public-client';

// Mock performance stats for demo
const MOCK_STATS: PerformanceStats = {
  totalPnl: 0,
  totalTrades: 0,
  winningTrades: 0,
  losingTrades: 0,
  bestTrade: 0,
  worstTrade: 0,
  averageTradeSize: 0,
  sharpeRatio: 0,
};

export default function Dashboard() {
  const [mounted, setMounted] = useState(false);
  const [botRunning, setBotRunning] = useState(false);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [orderBooks, setOrderBooks] = useState<Map<string, OrderBook>>(new Map());
  const [opportunities, setOpportunities] = useState<ArbOpp[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  // Fetch markets from public API
  const fetchMarkets = useCallback(async () => {
    try {
      setError(null);
      const fetchedMarkets = await polymarketPublic.getFifteenMinuteMarkets(["BTC", "ETH", "SOL"]);
      setMarkets(fetchedMarkets.slice(0, 6)); // Limit to 6 markets
      
      // Fetch order books for each market
      const orderBookRequests: Array<{ conditionId: string; tokenId: string }> = [];
      fetchedMarkets.slice(0, 6).forEach(market => {
        if (market.tokens[0]) {
          orderBookRequests.push({
            conditionId: market.condition_id,
            tokenId: market.tokens[0].token_id
          });
        }
      });

      const books = await polymarketPublic.getOrderBooks(orderBookRequests);
      setOrderBooks(books);
      setLastUpdate(new Date());
    } catch (err) {
      console.error('Failed to fetch markets:', err);
      setError('Failed to fetch market data. Retrying...');
      // Use mock data as fallback
      setMarkets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Simulate arbitrage detection
  const detectArbitrage = useCallback(() => {
    if (markets.length === 0) return;
    
    const mockOpps: ArbOpp[] = [];
    markets.forEach((market, i) => {
      if (i % 2 === 0 && market.tokens[0] && market.tokens[1]) {
        const spread = Math.random() * 0.05;
        if (spread > 0.01) {
          mockOpps.push({
            id: `opp-${market.condition_id}`,
            type: 'cross_market',
            marketA: {
              conditionId: market.condition_id,
              tokenId: market.tokens[0].token_id,
              outcome: market.tokens[0].outcome,
              price: market.tokens[0].price,
              side: 'YES'
            },
            marketB: {
              conditionId: market.condition_id,
              tokenId: market.tokens[1].token_id,
              outcome: market.tokens[1].outcome,
              price: 1 - market.tokens[0].price,
              side: 'NO'
            },
            spread,
            profitPercent: spread * 100,
            confidence: spread > 0.03 ? 'high' : 'medium',
            timestamp: Date.now(),
            expiry: Date.now() + 60000
          });
        }
      }
    });
    setOpportunities(mockOpps);
  }, [markets]);

  useEffect(() => {
    setMounted(true);
    fetchMarkets();
    
    // Refresh every 30 seconds
    const interval = setInterval(() => {
      fetchMarkets();
      if (botRunning) detectArbitrage();
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchMarkets, botRunning, detectArbitrage]);

  // Simulate trades for demo
  const executeTrade = useCallback((opp: ArbOpp) => {
    const newTrade: Trade = {
      id: Date.now().toString(),
      type: opp.type,
      asset: opp.marketA.outcome.split(' ')[0],
      size: 100,
      pnl: opp.profitPercent * 10,
      status: 'filled',
      timestamp: new Date().toISOString()
    };
    setTrades(prev => [newTrade, ...prev]);
  }, []);

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-black text-zinc-100">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-950/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-blue-500 flex items-center justify-center">
                <Bot className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-blue-400 bg-clip-text text-transparent">
                  Polymarket Arbitrage Bot
                </h1>
                <p className="text-xs text-zinc-500">15-minute BTC/ETH/SOL markets • Public Data</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-zinc-500">
                <RefreshCw className="w-3 h-3" />
                <span>{lastUpdate.toLocaleTimeString()}</span>
              </div>
              
              <Button
                onClick={fetchMarkets}
                variant="outline"
                size="sm"
                className="border-zinc-700"
              >
                <RefreshCw className="w-4 h-4" />
              </Button>
              
              <Button
                variant={botRunning ? "destructive" : "default"}
                className={botRunning 
                  ? "bg-rose-600 hover:bg-rose-500" 
                  : "bg-emerald-600 hover:bg-emerald-500"
                }
                onClick={() => setBotRunning(!botRunning)}
              >
                {botRunning ? (
                  <><Zap className="w-4 h-4 mr-2" /> Stop Bot</>
                ) : (
                  <><Zap className="w-4 h-4 mr-2" /> Start Bot</>
                )}
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Error Banner */}
      {error && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2">
          <div className="max-w-7xl mx-auto flex items-center gap-2 text-amber-400 text-sm">
            <AlertCircle className="w-4 h-4" />
            {error}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <Tabs defaultValue="markets" className="space-y-6">
          <TabsList className="bg-zinc-900 border border-zinc-800">
            <TabsTrigger value="markets" className="data-[state=active]:bg-zinc-800">
              <Activity className="w-4 h-4 mr-2" />
              Markets
            </TabsTrigger>
            <TabsTrigger value="opportunities" className="data-[state=active]:bg-zinc-800">
              <Zap className="w-4 h-4 mr-2" />
              Opportunities
              {opportunities.length > 0 && (
                <Badge className="ml-2 bg-emerald-500/20 text-emerald-400">
                  {opportunities.length}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="performance" className="data-[state=active]:bg-zinc-800">
              <TrendingUp className="w-4 h-4 mr-2" />
              Performance
            </TabsTrigger>
            <TabsTrigger value="history" className="data-[state=active]:bg-zinc-800">
              <History className="w-4 h-4 mr-2" />
              History
            </TabsTrigger>
          </TabsList>

          {/* Markets Tab */}
          <TabsContent value="markets" className="space-y-6">
            {loading ? (
              <div className="flex items-center justify-center h-64">
                <div className="text-zinc-500">Loading markets...</div>
              </div>
            ) : markets.length === 0 ? (
              <Card className="bg-zinc-900/50 border-zinc-800">
                <CardContent className="py-12 text-center">
                  <AlertCircle className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
                  <p className="text-zinc-400">No 15-minute markets found</p>
                  <p className="text-sm text-zinc-500 mt-2">Try refreshing the data</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {markets.map((market) => (
                  <MarketCard 
                    key={market.condition_id} 
                    market={market}
                    orderBook={orderBooks.get(`${market.condition_id}-${market.tokens[0]?.token_id}`)}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          {/* Opportunities Tab */}
          <TabsContent value="opportunities" className="space-y-6">
            {opportunities.length === 0 ? (
              <Card className="bg-zinc-900/50 border-zinc-800">
                <CardContent className="py-12 text-center">
                  <Activity className="w-12 h-12 text-zinc-600 mx-auto mb-4" />
                  <p className="text-zinc-400">No arbitrage opportunities detected</p>
                  <p className="text-sm text-zinc-500">
                    {botRunning ? "Scanning markets..." : "Start the bot to scan"}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {opportunities.map((opp) => (
                  <ArbitrageOpportunity 
                    key={opp.id} 
                    opportunity={opp}
                    onExecute={executeTrade}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          {/* Performance Tab */}
          <TabsContent value="performance">
            <PerformanceMetrics stats={MOCK_STATS} />
          </TabsContent>

          {/* History Tab */}
          <TabsContent value="history">
            <Card className="bg-zinc-900/50 border-zinc-800">
              <CardHeader>
                <CardTitle className="text-lg text-zinc-100 flex items-center gap-2">
                  <History className="w-5 h-5" />
                  Trade History
                </CardTitle>
              </CardHeader>
              <CardContent>
                <TradeHistory trades={trades} />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
