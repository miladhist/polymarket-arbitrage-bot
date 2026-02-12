'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Trade } from '@/types';

interface TradeHistoryProps {
  trades: Trade[];
}

export function TradeHistory({ trades }: TradeHistoryProps) {
  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'filled':
        return <Badge className="bg-emerald-500/20 text-emerald-400">Filled</Badge>;
      case 'partial':
        return <Badge className="bg-amber-500/20 text-amber-400">Partial</Badge>;
      case 'failed':
        return <Badge className="bg-rose-500/20 text-rose-400">Failed</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'cross_market':
        return <Badge variant="outline" className="border-blue-500/30 text-blue-400">Cross-Market</Badge>;
      case 'order_book_imbalance':
        return <Badge variant="outline" className="border-purple-500/30 text-purple-400">Imbalance</Badge>;
      default:
        return <Badge variant="outline">{type}</Badge>;
    }
  };

  return (
    <ScrollArea className="h-[400px]">
      <Table>
        <TableHeader>
          <TableRow className="border-zinc-800 hover:bg-transparent">
            <TableHead className="text-zinc-500">Time</TableHead>
            <TableHead className="text-zinc-500">Type</TableHead>
            <TableHead className="text-zinc-500">Asset</TableHead>
            <TableHead className="text-zinc-500 text-right">Profit</TableHead>
            <TableHead className="text-zinc-500 text-right">Size</TableHead>
            <TableHead className="text-zinc-500">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {trades.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-zinc-500 py-8">
                No trades yet. Opportunities will appear here when detected.
              </TableCell>
            </TableRow>
          ) : (
            trades.map((trade) => (
              <TableRow key={trade.id} className="border-zinc-800/50 hover:bg-zinc-900/50">
                <TableCell>
                  <div className="flex flex-col">
                    <span className="text-zinc-300">{formatTime(trade.timestamp)}</span>
                    <span className="text-xs text-zinc-500">{formatDate(trade.timestamp)}</span>
                  </div>
                </TableCell>
                <TableCell>{getTypeBadge(trade.type)}</TableCell>
                <TableCell>
                  <span className="font-medium text-zinc-200">
                    {trade.asset || 'Unknown'}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <span className={`font-mono font-medium ${
                    trade.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}>
                    {trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(2)}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <span className="font-mono text-zinc-300">
                    ${trade.size.toFixed(2)}
                  </span>
                </TableCell>
                <TableCell>{getStatusBadge(trade.status)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </ScrollArea>
  );
}
