/**
 * Polymarket Public Data Client
 * No API key required - uses public endpoints only
 */

import {
  GAMMA_API_URL,
  CLOB_API_URL,
  TIME_CONSTANTS,
} from "./constants";
import {
  type Market,
  type OrderBook,
  type Trade,
  type AssetType,
} from "@/types";

// Internal types for Gamma API
interface GammaMarket {
  conditionId: string;
  question: string;
  description?: string;
  tags?: string[];
  active: boolean;
  closed: boolean;
  volume: string;
  liquidity?: string;
  endDate?: string;
  startDate?: string;
  outcomes?: string[];
  outcomePrices?: string[];
  imageUrl?: string;
  icon?: string;
}

interface GammaMarketsParams {
  active?: boolean;
  closed?: boolean;
  tag?: string;
  limit?: number;
  offset?: number;
  search?: string;
}

export class PolymarketPublicClient {
  private readonly gammaUrl: string;
  private readonly clobUrl: string;
  private readonly timeoutMs: number;

  constructor(env: "mainnet" | "testnet" = "mainnet") {
    this.gammaUrl = GAMMA_API_URL[env];
    this.clobUrl = CLOB_API_URL[env];
    this.timeoutMs = 30000;
  }

  /**
   * Get all active markets from Gamma API (public)
   */
  async getMarkets(params?: GammaMarketsParams): Promise<Market[]> {
    const queryParams = new URLSearchParams();

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          queryParams.append(key, String(value));
        }
      });
    }

    const query = queryParams.toString() ? `?${queryParams.toString()}` : "";
    const url = `${this.gammaUrl}/markets${query}`;

    const response = await fetch(url, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch markets: ${response.status}`);
    }

    const data = await response.json() as { markets: GammaMarket[] };
    return data.markets.map((m) => this.transformGammaMarket(m));
  }

  /**
   * Get 15-minute prediction markets for specific assets
   */
  async getFifteenMinuteMarkets(assets: AssetType[] = ["BTC", "ETH", "SOL"]): Promise<Market[]> {
    const allMarkets = await this.getMarkets({
      active: true,
      closed: false,
      tag: "short-term",
      limit: 100,
    });

    // Filter for 15-minute crypto markets
    return allMarkets.filter((m) => {
      const isShortTerm = m.question?.toLowerCase().includes("15 minute") || 
                         m.question?.toLowerCase().includes("15-minute");
      const hasAsset = assets.some(asset => 
        m.question?.toLowerCase().includes(asset.toLowerCase()) ||
        m.asset?.toLowerCase() === asset.toLowerCase()
      );
      return isShortTerm && hasAsset;
    });
  }

  /**
   * Get BTC 15-minute markets
   */
  async getBTCMarkets(): Promise<Market[]> {
    return this.getFifteenMinuteMarkets(["BTC"]);
  }

  /**
   * Get ETH 15-minute markets
   */
  async getETHMarkets(): Promise<Market[]> {
    return this.getFifteenMinuteMarkets(["ETH"]);
  }

  /**
   * Get SOL 15-minute markets
   */
  async getSOLMarkets(): Promise<Market[]> {
    return this.getFifteenMinuteMarkets(["SOL"]);
  }

  /**
   * Get order book for a market (public endpoint)
   */
  async getOrderBook(conditionId: string, tokenId: string): Promise<OrderBook> {
    const url = `${this.clobUrl}/orderbook/${conditionId}?token_id=${tokenId}&depth=100`;

    const response = await fetch(url, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch order book: ${response.status}`);
    }

    const orderBook = await response.json() as OrderBook;
    return this.enrichOrderBook(orderBook);
  }

  /**
   * Get multiple order books in parallel
   */
  async getOrderBooks(
    markets: Array<{ conditionId: string; tokenId: string }>
  ): Promise<Map<string, OrderBook>> {
    const results = new Map<string, OrderBook>();

    // Process in batches to avoid rate limits
    const batchSize = 5;
    for (let i = 0; i < markets.length; i += batchSize) {
      const batch = markets.slice(i, i + batchSize);
      const batchResults = await Promise.allSettled(
        batch.map(async ({ conditionId, tokenId }) => {
          const orderBook = await this.getOrderBook(conditionId, tokenId);
          return { key: `${conditionId}-${tokenId}`, orderBook };
        })
      );

      batchResults.forEach((result) => {
        if (result.status === "fulfilled") {
          results.set(result.value.key, result.value.orderBook);
        }
      });
    }

    return results;
  }

  /**
   * Get recent trades for a market (public)
   */
  async getTrades(conditionId?: string, tokenId?: string, limit = 100): Promise<Trade[]> {
    let url = `${this.clobUrl}/trades?limit=${limit}`;
    if (conditionId) url += `&market=${conditionId}`;
    if (tokenId) url += `&asset_id=${tokenId}`;

    const response = await fetch(url, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch trades: ${response.status}`);
    }

    return response.json() as Promise<Trade[]>;
  }

  /**
   * Search markets by query
   */
  async searchMarkets(query: string): Promise<Market[]> {
    return this.getMarkets({ search: query, limit: 20 });
  }

  // ==========================================================================
  // Helper Methods
  // ==========================================================================

  private transformGammaMarket(gammaMarket: GammaMarket): Market {
    const asset = this.detectAsset(gammaMarket.question);
    
    return {
      condition_id: gammaMarket.conditionId,
      question: gammaMarket.question,
      description: gammaMarket.description || "",
      asset,
      category: gammaMarket.tags?.[0] || "crypto",
      tags: gammaMarket.tags || [],
      active: gammaMarket.active && !gammaMarket.closed,
      closed: gammaMarket.closed,
      volume: parseFloat(gammaMarket.volume || "0"),
      liquidity: parseFloat(gammaMarket.liquidity || "0"),
      end_date: gammaMarket.endDate || new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      created_at: gammaMarket.startDate,
      tokens: gammaMarket.outcomes?.map((name, index) => ({
        token_id: `${gammaMarket.conditionId}-${index}`, // Generated ID
        outcome: name,
        price: parseFloat(gammaMarket.outcomePrices?.[index] || "0"),
        index,
      })) || [],
      imageUrl: gammaMarket.imageUrl || gammaMarket.icon,
    };
  }

  private detectAsset(question: string): AssetType | string {
    const q = question.toLowerCase();
    if (q.includes("bitcoin") || q.includes("btc")) return "BTC";
    if (q.includes("ethereum") || q.includes("eth")) return "ETH";
    if (q.includes("solana") || q.includes("sol")) return "SOL";
    return "OTHER";
  }

  private enrichOrderBook(orderBook: OrderBook): OrderBook {
    const bestBid = orderBook.bids.length > 0 ? orderBook.bids[0].price : null;
    const bestAsk = orderBook.asks.length > 0 ? orderBook.asks[0].price : null;
    const midPrice =
      bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;
    const spread =
      bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;

    return {
      ...orderBook,
      bestBid,
      bestAsk,
      midPrice,
      spread,
    };
  }
}

// Singleton instance
export const polymarketPublic = new PolymarketPublicClient();

// Export for use in components
export default PolymarketPublicClient;
