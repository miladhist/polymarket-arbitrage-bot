"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  CheckCircle2,
  XCircle,
  Minus,
  MoreHorizontal,
  ExternalLink,
  Filter,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Trade {
  id: number;
  market: string;
  type: "buy" | "sell";
  amount: number;
  price: number;
  profit: number;
  time: string;
  status: "active" | "closed" | "pending" | "failed";
}

interface TradeHistoryProps {
  trades: Trade[];
}

const statusConfig = {
  active: { color: "cyan", icon: Clock, label: "Active" },
  closed: { color: "emerald", icon: CheckCircle2, label: "Closed" },
  pending: { color: "amber", icon: Clock, label: "Pending" },
  failed: { color: "rose", icon: XCircle, label: "Failed" },
};

const formatTime = (time: string) => time;

export default function TradeHistory({ trades }: TradeHistoryProps) {
  const [filter, setFilter] = useState<"all" | "active" | "closed">("all");
  const [expandedTrade, setExpandedTrade] = useState<number | null>(null);

  const filteredTrades = trades.filter(trade => {
    if (filter === "all") return true;
    return trade.status === filter;
  });

  return (
    <Card className="bg-white/5 border-white/10 backdrop-blur-sm overflow-hidden">
      <CardContent className="p-0">
        {/* Header with filters */}
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilter("all")}
              className={`text-xs ${filter === 'all' ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white'}`}
            >
              All
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilter("active")}
              className={`text-xs ${filter === 'active' ? 'bg-cyan-500/20 text-cyan-400' : 'text-white/50 hover:text-white'}`}
            >
              Active
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFilter("closed")}
              className={`text-xs ${filter === 'closed' ? 'bg-emerald-500/20 text-emerald-400' : 'text-white/50 hover:text-white'}`}
            >
              Closed
            </Button>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="text-white/50 hover:text-white">
                <Filter className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-[#1a1a20] border-white/10">
              <DropdownMenuItem className="text-white/80 hover:text-white focus:text-white">
                Sort by Time
              </DropdownMenuItem>
              <DropdownMenuItem className="text-white/80 hover:text-white focus:text-white">
                Sort by Profit
              </DropdownMenuItem>
              <DropdownMenuItem className="text-white/80 hover:text-white focus:text-white">
                Sort by Amount
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Trade List */}
        <div className="max-h-[400px] overflow-y-auto">
          <AnimatePresence mode="popLayout">
            {filteredTrades.map((trade, index) => {
              const status = statusConfig[trade.status];
              const StatusIcon = status.icon;
              const isPositive = trade.profit >= 0;

              return (
                <motion.div
                  key={trade.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ delay: index * 0.05 }}
                  className={`group relative p-4 border-b border-white/5 hover:bg-white/5 transition-colors cursor-pointer ${
                    expandedTrade === trade.id ? 'bg-white/5' : ''
                  }`}
                  onClick={() => setExpandedTrade(expandedTrade === trade.id ? null : trade.id)}
                >
                  {/* Main Row */}
                  <div className="flex items-center justify-between">
                    {/* Left - Market Info */}
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                        trade.type === 'buy' 
                          ? 'bg-emerald-500/10 border border-emerald-500/20' 
                          : 'bg-rose-500/10 border border-rose-500/20'
                      }`}>
                        {trade.type === 'buy' ? (
                          <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <ArrowDownRight className="w-5 h-5 text-rose-400" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">{trade.market}</p>
                        <div className="flex items-center gap-2 text-xs text-white/50">
                          <span className="capitalize">{trade.type}</span>
                          <span>•</span>
                          <span>${trade.amount}</span>
                          <span>•</span>
                          <span>{trade.price}¢</span>
                        </div>
                      </div>
                    </div>

                    {/* Right - Profit & Status */}
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className={`text-sm font-mono font-medium ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {isPositive ? '+' : ''}{trade.profit.toFixed(1)}%
                        </p>
                        <p className="text-xs text-white/40">
                          {isPositive ? '+$' : '-$'}{Math.abs(trade.profit * trade.amount / 100).toFixed(2)}
                        </p>
                      </div>
                      <Badge 
                        variant="outline" 
                        className={`text-xs bg-${status.color}-500/10 text-${status.color}-400 border-${status.color}-500/30`}
                      >
                        <StatusIcon className="w-3 h-3 mr-1" />
                        {status.label}
                      </Badge>
                      <span className="text-xs text-white/40 w-16 text-right">{trade.time}</span>
                    </div>
                  </div>

                  {/* Expanded Details */}
                  <AnimatePresence>
                    {expandedTrade === trade.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-4 mt-4 border-t border-white/10">
                          <div className="grid grid-cols-4 gap-4 text-sm">
                            <div>
                              <p className="text-white/50 mb-1">Entry Price</p>
                              <p className="text-white font-mono">{trade.price}¢</p>
                            </div>
                            <div>
                              <p className="text-white/50 mb-1">Position Size</p>
                              <p className="text-white font-mono">${trade.amount}</p>
                            </div>
                            <div>
                              <p className="text-white/50 mb-1">Platform</p>
                              <p className="text-white">Polymarket</p>
                            </div>
                            <div>
                              <p className="text-white/50 mb-1">Executed</p>
                              <p className="text-white">{trade.time}</p>
                            </div>
                          </div>
                          <div className="flex gap-2 mt-4">
                            <Button variant="outline" size="sm" className="flex-1 bg-white/5 border-white/10 hover:bg-white/10 text-xs">
                              <ExternalLink className="w-3 h-3 mr-2" />
                              View Details
                            </Button>
                            {trade.status === 'active' && (
                              <Button variant="outline" size="sm" className="flex-1 bg-rose-500/10 border-rose-500/20 hover:bg-rose-500/20 text-rose-400 text-xs">
                                Close Position
                              </Button>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Expand indicator */}
                  <div className="absolute bottom-1 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <motion.div
                      animate={{ rotate: expandedTrade === trade.id ? 180 : 0 }}
                      className="text-white/30"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <path d="M2 4L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </motion.div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-white/10 text-center">
          <Button variant="ghost" size="sm" className="text-xs text-white/50 hover:text-white">
            View All Trades
            <ArrowUpRight className="w-3 h-3 ml-1" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
