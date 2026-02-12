'use client';

import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Zap, TrendingUp, ArrowRight } from 'lucide-react';
import { ArbitrageOpportunity as ArbOpp } from '@/types';

interface ArbitrageOpportunityProps {
  opportunity: ArbOpp;
  onExecute?: (opp: ArbOpp) => void;
}

export function ArbitrageOpportunity({ opportunity, onExecute }: ArbitrageOpportunityProps) {
  const getConfidenceColor = (confidence: string) => {
    switch (confidence) {
      case 'high': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'medium': return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'low': return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
      default: return 'bg-zinc-700 text-zinc-400';
    }
  };

  const getRiskLevel = (profitPercent: number, confidence: string) => {
    if (confidence === 'high' && profitPercent > 3) return { level: 'Low', color: 'text-emerald-400' };
    if (confidence === 'medium' && profitPercent > 2) return { level: 'Medium', color: 'text-amber-400' };
    return { level: 'High', color: 'text-rose-400' };
  };

  const risk = getRiskLevel(opportunity.profitPercent, opportunity.confidence);
  const timeLeft = Math.max(0, Math.floor((opportunity.expiry - Date.now()) / 1000));

  return (
    <Card className="bg-zinc-900/80 border-zinc-700 backdrop-blur-sm overflow-hidden">
      {/* Header Bar */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-transparent to-amber-500/10 px-4 py-2 border-b border-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-medium text-zinc-100">Arbitrage Opportunity</span>
        </div>
        <Badge className={getConfidenceColor(opportunity.confidence)}>
          {opportunity.confidence.toUpperCase()} CONFIDENCE
        </Badge>
      </div>

      <CardContent className="p-4 space-y-4">
        {/* Profit Display */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-zinc-500 mb-1">Expected Profit</p>
            <p className="text-3xl font-bold text-emerald-400">
              +{opportunity.profitPercent.toFixed(2)}%
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-zinc-500 mb-1">Risk Level</p>
            <p className={`text-lg font-semibold ${risk.color}`}>{risk.level}</p>
          </div>
        </div>

        {/* Trade Details */}
        <div className="space-y-2 bg-zinc-950/50 rounded-lg p-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-500">Buy</span>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-400">
                {opportunity.marketB.outcome}
              </Badge>
              <span className="text-zinc-300">{(opportunity.marketB.price * 100).toFixed(1)}¢</span>
            </div>
          </div>
          
          <div className="flex justify-center">
            <ArrowRight className="w-4 h-4 text-zinc-600 rotate-90" />
          </div>
          
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-500">Sell</span>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-amber-500/30 text-amber-400">
                {opportunity.marketA.outcome}
              </Badge>
              <span className="text-zinc-300">{(opportunity.marketA.price * 100).toFixed(1)}¢</span>
            </div>
          </div>
        </div>

        {/* Spread Info */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-zinc-500">Spread</span>
          <span className="font-mono text-zinc-300">{opportunity.spread.toFixed(4)}</span>
        </div>

        {/* Warning for expiring */}
        {timeLeft < 30 && (
          <div className="flex items-center gap-2 text-amber-400 text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>Expires in {timeLeft}s</span>
          </div>
        )}

        {/* Execute Button */}
        <Button 
          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"
          onClick={() => onExecute?.(opportunity)}
          disabled={timeLeft <= 0}
        >
          <TrendingUp className="w-4 h-4 mr-2" />
          Execute Arbitrage
        </Button>
      </CardContent>
    </Card>
  );
}
