"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Zap, 
  Shield, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Clock,
  TrendingUp,
  ArrowRight,
  ExternalLink,
  Loader2
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface ArbitrageOpportunityProps {
  id: number;
  marketA: { name: string; probability: number; platform: string };
  marketB: { name: string; probability: number; platform: string };
  profit: number;
  risk: "low" | "medium" | "high";
  confidence: number;
  stake: number;
  timeRemaining: string;
  delay?: number;
}

const riskConfig = {
  low: { color: "emerald", icon: Shield, label: "Low Risk" },
  medium: { color: "amber", icon: AlertTriangle, label: "Medium Risk" },
  high: { color: "rose", icon: AlertTriangle, label: "High Risk" },
};

const platformColors: Record<string, string> = {
  "Polymarket": "from-cyan-400 to-blue-500",
  "Kalshi": "from-violet-400 to-purple-500",
  "PredictIt": "from-amber-400 to-orange-500",
  "CryptoX": "from-emerald-400 to-teal-500",
};

export default function ArbitrageOpportunity({
  marketA,
  marketB,
  profit,
  risk,
  confidence,
  stake,
  timeRemaining,
  delay = 0,
}: ArbitrageOpportunityProps) {
  const [isExecuting, setIsExecuting] = useState(false);
  const [isExecuted, setIsExecuted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const riskInfo = riskConfig[risk];
  const RiskIcon = riskInfo.icon;

  const handleExecute = async () => {
    setIsExecuting(true);
    // Simulate execution
    await new Promise(resolve => setTimeout(resolve, 2000));
    setIsExecuting(false);
    setIsExecuted(true);
  };

  const priceDifference = Math.abs(marketA.probability - marketB.probability);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20, transition: { duration: 0.2 } }}
      transition={{ delay, duration: 0.4, layout: { duration: 0.3 } }}
    >
      <Card className={`relative overflow-hidden bg-white/5 border-white/10 backdrop-blur-sm transition-all duration-300 ${
        isExecuted ? 'border-emerald-500/30 bg-emerald-500/5' : 'hover:border-white/20'
      }`}>
        {/* Background gradient based on profit */}
        <div 
          className="absolute inset-0 opacity-20"
          style={{
            background: `radial-gradient(circle at 100% 50%, ${profit > 5 ? 'rgba(16, 185, 129, 0.3)' : profit > 3 ? 'rgba(245, 158, 11, 0.3)' : 'rgba(99, 102, 241, 0.3)'}, transparent 60%)`
          }}
        />

        <CardContent className="relative p-4">
          {/* Main Row */}
          <div className="flex items-center gap-4">
            {/* Profit Indicator */}
            <motion.div 
              className="flex-shrink-0 w-16 h-16 rounded-xl bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 border border-emerald-500/30 flex flex-col items-center justify-center"
              whileHover={{ scale: 1.05 }}
              transition={{ type: "spring", stiffness: 400, damping: 17 }}
            >
              <span className="text-lg font-bold text-emerald-400">+{profit.toFixed(1)}%</span>
              <span className="text-[10px] text-emerald-400/60">profit</span>
            </motion.div>

            {/* Market Details */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <h4 className="font-medium text-white truncate">{marketA.name}</h4>
                <Badge variant="outline" className="text-xs bg-white/5 text-white/60 border-white/10 shrink-0">
                  <Clock className="w-3 h-3 mr-1" />
                  {timeRemaining}
                </Badge>
              </div>

              {/* Platform Comparison */}
              <div className="flex items-center gap-3">
                {/* Market A */}
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full bg-gradient-to-r ${platformColors[marketA.platform] || 'from-gray-400 to-gray-500'}`} />
                  <span className="text-xs text-white/60">{marketA.platform}</span>
                  <span className="text-sm font-mono font-medium text-white">{marketA.probability.toFixed(1)}¢</span>
                </div>

                <ArrowRight className="w-4 h-4 text-white/30" />

                {/* Market B */}
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full bg-gradient-to-r ${platformColors[marketB.platform] || 'from-gray-400 to-gray-500'}`} />
                  <span className="text-xs text-white/60">{marketB.platform}</span>
                  <span className="text-sm font-mono font-medium text-white">{marketB.probability.toFixed(1)}¢</span>
                </div>
              </div>

              {/* Spread indicator */}
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                  <motion.div 
                    className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(priceDifference * 2, 100)}%` }}
                    transition={{ delay: delay + 0.3, duration: 0.8 }}
                  />
                </div>
                <span className="text-xs text-white/50">{priceDifference.toFixed(1)}¢ spread</span>
              </div>
            </div>

            {/* Right Section */}
            <div className="flex flex-col items-end gap-2">
              {/* Confidence Score */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-white/50">Confidence</span>
                <div className="w-16">
                  <Progress value={confidence} className="h-1.5 bg-white/10" />
                </div>
                <span className="text-xs font-medium text-white">{confidence}%</span>
              </div>

              {/* Risk Badge */}
              <Badge 
                variant="outline" 
                className={`text-xs bg-${riskInfo.color}-500/10 text-${riskInfo.color}-400 border-${riskInfo.color}-500/30`}
              >
                <RiskIcon className="w-3 h-3 mr-1" />
                {riskInfo.label}
              </Badge>

              {/* Stake */}
              <span className="text-xs text-white/50">Stake: ${stake}</span>
            </div>

            {/* Action Button */}
            <div className="flex-shrink-0">
              <AnimatePresence mode="wait">
                {isExecuted ? (
                  <motion.div
                    key="executed"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="flex items-center gap-2 text-emerald-400"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="text-sm font-medium">Executed</span>
                  </motion.div>
                ) : isExecuting ? (
                  <motion.div
                    key="executing"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                  >
                    <Button disabled className="bg-white/10 text-white border-white/20">
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Executing...
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="execute"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                  >
                    <Button
                      onClick={handleExecute}
                      className="bg-gradient-to-r from-cyan-500 to-violet-500 hover:from-cyan-400 hover:to-violet-400 text-white border-0 shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 transition-all"
                    >
                      <Zap className="w-4 h-4 mr-2" />
                      Execute
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Expanded Details */}
          <AnimatePresence>
            {isExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="pt-4 mt-4 border-t border-white/10">
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-white/50 mb-1">Expected Return</p>
                      <p className="text-emerald-400 font-medium">+${(stake * profit / 100).toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-white/50 mb-1">Time to Close</p>
                      <p className="text-white">{timeRemaining}</p>
                    </div>
                    <div>
                      <p className="text-white/50 mb-1">Liquidity</p>
                      <p className="text-white">${(stake * 10).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-4">
                    <Button variant="outline" size="sm" className="flex-1 bg-white/5 border-white/10 hover:bg-white/10">
                      <ExternalLink className="w-4 h-4 mr-2" />
                      View on {marketA.platform}
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 bg-white/5 border-white/10 hover:bg-white/10">
                      <ExternalLink className="w-4 h-4 mr-2" />
                      View on {marketB.platform}
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Expand Toggle */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 text-white/30 hover:text-white/60 transition-colors"
          >
            <motion.div
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={{ duration: 0.2 }}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </motion.div>
          </button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
