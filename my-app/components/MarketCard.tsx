'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, TrendingDown, Clock, DollarSign } from 'lucide-react';
import { Market, OrderBook } from '@/types';

interface MarketCardProps {
  market: Market;
  orderBook?: OrderBook;
}

export function MarketCard({ market, orderBook }: MarketCardProps) {
  const [timeLeft, setTimeLeft] = useState<string>('');
  
  const bestBid = orderBook?.bids[0]?.price || 0;
  const bestAsk = orderBook?.asks[0]?.price || 0;
  const midPrice = bestBid && bestAsk ? (bestBid + bestAsk) / 2 : 0;
  const spread = bestAsk - bestBid;
  const spreadPercent = midPrice ? (spread / midPrice) * 100 : 0;

  useEffect(() => {
    const updateTimer = () => {
      const end = new Date(market.end_date).getTime();
      const now = Date.now();
      const diff = end - now;
      
      if (diff <= 0) {
        setTimeLeft('Closed');
        return;
      }
      
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${mins}m ${secs}s`);
    };
    
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [market.end_date]);

  const getAssetIcon = (asset: string) => {
    switch (asset?.toUpperCase()) {
      case 'BTC': return '₿';
      case 'ETH': return 'Ξ';
      case 'SOL': return '◎';
      default: return '📊';
    }
  };

  const getAssetColor = (asset: string) => {
    switch (asset?.toUpperCase()) {
      case 'BTC': return 'text-orange-500';
      case 'ETH': return 'text-blue-500';
      case 'SOL': return 'text-purple-500';
      default: return 'text-zinc-400';
    }
  };

  return (
    <Card className="bg-zinc-900/50 border-zinc-800 backdrop-blur-sm hover:border-zinc-700 transition-all">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`text-2xl ${getAssetColor(market.asset || '')}`}>
              {getAssetIcon(market.asset || '')}
            </span>
            <CardTitle className="text-sm font-medium text-zinc-100">
              {market.question}
            </CardTitle>
          </div>
          <Badge 
            variant={market.active ? 'default' : 'secondary'}
            className={market.active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-700'}
          >
            {market.active ? 'Active' : 'Closed'}
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Price Display */}
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs text-zinc-500 mb-1">Mid Price</p>
            <p className="text-2xl font-bold text-zinc-100">
              {(midPrice * 100).toFixed(1)}¢
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-zinc-500 mb-1">Spread</p>
            <p className={`text-sm font-medium ${spreadPercent > 2 ? 'text-amber-400' : 'text-zinc-400'}`}>
              {spreadPercent.toFixed(2)}%
            </p>
          </div>
        </div>

        {/* Bid/Ask */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-zinc-950/50 rounded-lg p-3">
            <div className="flex items-center gap-1 text-emerald-400 mb-1">
              <TrendingUp className="w-3 h-3" />
              <span className="text-xs font-medium">Bid</span>
            </div>
            <p className="text-lg font-semibold text-zinc-100">
              {(bestBid * 100).toFixed(1)}¢
            </p>
            <p className="text-xs text-zinc-500">
              ${orderBook?.bids[0]?.size || '0'}
            </p>
          </div>
          
          <div className="bg-zinc-950/50 rounded-lg p-3">
            <div className="flex items-center gap-1 text-rose-400 mb-1">
              <TrendingDown className="w-3 h-3" />
              <span className="text-xs font-medium">Ask</span>
            </div>
            <p className="text-lg font-semibold text-zinc-100">
              {(bestAsk * 100).toFixed(1)}¢
            </p>
            <p className="text-xs text-zinc-500">
              ${orderBook?.asks[0]?.size || '0'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
          <div className="flex items-center gap-1 text-zinc-500">
            <Clock className="w-3 h-3" />
            <span className="text-xs">{timeLeft}</span>
          </div>
          <div className="flex items-center gap-1 text-zinc-500">
            <DollarSign className="w-3 h-3" />
            <span className="text-xs">Vol: ${(market.volume / 1000).toFixed(1)}k</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
