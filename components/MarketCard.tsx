"use client";

import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { TrendingUp, TrendingDown, Volume2, Clock, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface MarketCardProps {
  name: string;
  symbol: string;
  price: number;
  volume: string;
  change24h: number;
  delay?: number;
}

// Generate sparkline data
const generateSparkline = (points: number = 20, trend: number = 0) => {
  let value = 50;
  return Array.from({ length: points }, () => {
    value += (Math.random() - 0.5) * 10 + trend;
    value = Math.max(10, Math.min(90, value));
    return value;
  });
};

// Sparkline SVG component
const Sparkline = ({ data, positive }: { data: number[]; positive: boolean }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  
  const points = data.map((val, i) => {
    const x = (i / (data.length - 1)) * 100;
    const y = 100 - ((val - min) / range) * 100;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-16">
      <defs>
        <linearGradient id={`gradient-${positive ? 'up' : 'down'}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={positive ? "#10b981" : "#f43f5e"} stopOpacity="0.3" />
          <stop offset="100%" stopColor={positive ? "#10b981" : "#f43f5e"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,100 ${points} 100,100`}
        fill={`url(#gradient-${positive ? 'up' : 'down'})`}
      />
      <polyline
        points={points}
        fill="none"
        stroke={positive ? "#10b981" : "#f43f5e"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="drop-shadow-[0_0_4px_rgba(0,0,0,0.5)]"
      />
    </svg>
  );
};

// Order book visualization
const OrderBookViz = () => {
  const bars = Array.from({ length: 8 }, (_, i) => ({
    buy: Math.random() * 0.6 + 0.2,
    sell: Math.random() * 0.6 + 0.2,
  }));

  return (
    <div className="flex items-center gap-1 h-12">
      <div className="flex-1 flex flex-col-reverse gap-[2px]">
        {bars.map((bar, i) => (
          <motion.div
            key={`buy-${i}`}
            initial={{ width: 0 }}
            animate={{ width: `${bar.buy * 100}%` }}
            transition={{ delay: i * 0.05, duration: 0.5 }}
            className="h-1 bg-emerald-500/60 rounded-r-sm"
          />
        ))}
      </div>
      <div className="w-px h-full bg-white/10" />
      <div className="flex-1 flex flex-col-reverse gap-[2px]">
        {bars.map((bar, i) => (
          <motion.div
            key={`sell-${i}`}
            initial={{ width: 0 }}
            animate={{ width: `${bar.sell * 100}%` }}
            transition={{ delay: i * 0.05, duration: 0.5 }}
            className="h-1 bg-rose-500/60 rounded-l-sm ml-auto"
          />
        ))}
      </div>
    </div>
  );
};

export default function MarketCard({ name, symbol, price, volume, change24h, delay = 0 }: MarketCardProps) {
  const [sparklineData, setSparklineData] = useState(() => generateSparkline(20, change24h > 0 ? 2 : -2));
  const [livePrice, setLivePrice] = useState(price);
  const [priceDirection, setPriceDirection] = useState<'up' | 'down' | null>(null);
  const prevPriceRef = useRef(price);

  // Update sparkline and price periodically
  useEffect(() => {
    const interval = setInterval(() => {
      setSparklineData(prev => {
        const newData = [...prev.slice(1), prev[prev.length - 1] + (Math.random() - 0.5) * 5];
        return newData;
      });

      const newPrice = price + (Math.random() - 0.5) * (price * 0.002);
      setPriceDirection(newPrice > prevPriceRef.current ? 'up' : 'down');
      setLivePrice(newPrice);
      prevPriceRef.current = newPrice;

      setTimeout(() => setPriceDirection(null), 500);
    }, 3000);

    return () => clearInterval(interval);
  }, [price]);

  const isPositive = change24h >= 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5 }}
    >
      <Card className="relative overflow-hidden bg-white/5 border-white/10 backdrop-blur-sm group hover:border-white/20 transition-all duration-300">
        {/* Glow effect */}
        <div className={`absolute -inset-px bg-gradient-to-r ${isPositive ? 'from-emerald-500/20' : 'from-rose-500/20'} to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-lg blur-sm`} />
        
        <CardContent className="relative p-5">
          {/* Header */}
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-sm font-bold ${
                symbol === 'BTC' ? 'bg-orange-500/20 text-orange-400' :
                symbol === 'ETH' ? 'bg-violet-500/20 text-violet-400' :
                'bg-cyan-500/20 text-cyan-400'
              }`}>
                {symbol[0]}
              </div>
              <div>
                <h3 className="font-semibold text-white">{name}</h3>
                <p className="text-xs text-white/50">{symbol}</p>
              </div>
            </div>
            <Badge 
              variant="outline" 
              className={`${isPositive 
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              {isPositive ? <ArrowUpRight className="w-3 h-3 mr-1" /> : <ArrowDownRight className="w-3 h-3 mr-1" />}
              {Math.abs(change24h).toFixed(1)}%
            </Badge>
          </div>

          {/* Price */}
          <div className="mb-4">
            <motion.div
              animate={priceDirection === 'up' ? { color: '#10b981' } : priceDirection === 'down' ? { color: '#f43f5e' } : {}}
              transition={{ duration: 0.3 }}
              className="text-2xl font-bold text-white font-mono"
            >
              ${livePrice.toLocaleString('en-US', { minimumFractionDigits: symbol === 'BTC' ? 0 : 2, maximumFractionDigits: symbol === 'SOL' ? 2 : 0 })}
            </motion.div>
            <div className="flex items-center gap-3 mt-1 text-xs text-white/50">
              <span className="flex items-center gap-1">
                <Volume2 className="w-3 h-3" />
                Vol {volume}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                24h
              </span>
            </div>
          </div>

          {/* Sparkline */}
          <div className="mb-4">
            <Sparkline data={sparklineData} positive={isPositive} />
          </div>

          {/* Order Book Visualization */}
          <div className="pt-3 border-t border-white/5">
            <div className="flex items-center justify-between text-xs text-white/40 mb-2">
              <span>Bid</span>
              <span>Spread</span>
              <span>Ask</span>
            </div>
            <OrderBookViz />
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
