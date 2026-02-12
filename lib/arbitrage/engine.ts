/**
 * Arbitrage Detection Engine
 * Core engine for scanning Polymarket prediction markets for arbitrage opportunities
 * Focus: BTC/ETH/SOL 15-minute prediction markets
 */

import {
  AssetSymbol,
  ArbitrageOpportunity,
  ArbitrageType,
  EngineConfig,
  Market,
  MarketStatus,
  OpportunityLeg,
  Outcome,
  PriceSnapshot,
  RiskAssessment,
  RiskFactor,
  RiskLevel,
  ScanResult,
  TimeFrame,
} from '../types/arbitrage.types';
import { EventEmitter } from 'events';

interface MarketCache {
  [marketId: string]: {
    market: Market;
    snapshots: PriceSnapshot[];
    lastUpdated: Date;
  };
}

interface CrossMarketPair {
  marketA: Market;
  marketB: Market;
  priceDiscrepancy: number;
  arbitrageType: ArbitrageType;
}

export class ArbitrageEngine extends EventEmitter {
  private config: EngineConfig;
  private marketCache: MarketCache = {};
  private isScanning = false;
  private scanInterval?: NodeJS.Timeout;
  private priceHistory: Map<string, PriceSnapshot[]> = new Map();

  // Default configuration
  private readonly DEFAULT_CONFIG: EngineConfig = {
    minProfitThreshold: 0.5, // 0.5%
    maxRiskScore: 60,
    scanIntervalMs: 1000, // 1 second
    executionTimeoutMs: 30000,
    maxConcurrentScans: 10,
    maxPositionsPerMarket: 5,
    gasPriceLimit: BigInt(50000000000), // 50 gwei
    slippageTolerance: 0.5,
    feeStructure: {
      polymarket: 0.02, // 2%
      fixedFee: 0,
    },
    positionSizing: {
      minPositionSize: BigInt(1000000), // $1 USDC (6 decimals)
      maxPositionSize: BigInt(10000000000), // $10k
      maxExposurePerMarket: 0.2,
      maxDailyExposure: BigInt(50000000000), // $50k
      riskFactorMultiplier: 0.5,
      kellyCriterion: true,
      kellyFraction: 0.25,
    },
    assets: ['BTC', 'ETH', 'SOL'],
    timeFrames: ['15m'],
  };

  constructor(config?: Partial<EngineConfig>) {
    super();
    this.config = { ...this.DEFAULT_CONFIG, ...config };
  }

  /**
   * Start continuous scanning for arbitrage opportunities
   */
  public start(): void {
    if (this.isScanning) {
      console.log('[Engine] Already scanning');
      return;
    }

    this.isScanning = true;
    console.log(`[Engine] Starting arbitrage scanner (${this.config.scanIntervalMs}ms interval)`);

    // Initial scan
    this.scanAllMarkets();

    // Set up recurring scan
    this.scanInterval = setInterval(() => {
      this.scanAllMarkets();
    }, this.config.scanIntervalMs);

    this.emit('started');
  }

  /**
   * Stop the scanning engine
   */
  public stop(): void {
    this.isScanning = false;
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = undefined;
    }
    console.log('[Engine] Stopped arbitrage scanner');
    this.emit('stopped');
  }

  /**
   * Core scan function - scans all markets for arbitrage opportunities
   */
  public async scanAllMarkets(): Promise<ScanResult> {
    const startTime = Date.now();
    const opportunities: ArbitrageOpportunity[] = [];

    try {
      // Get active markets from cache or fetch
      const activeMarkets = Object.values(this.marketCache)
        .map((cache) => cache.market)
        .filter((m) => m.status === MarketStatus.ACTIVE);

      // Group markets by asset and timeframe
      const groupedMarkets = this.groupMarkets(activeMarkets);

      // Scan each group
      const scanPromises = Object.values(groupedMarkets).map(async (group) => {
        const groupOpportunities = await this.scanMarketGroup(group);
        return groupOpportunities;
      });

      const results = await Promise.all(scanPromises);
      results.forEach((groupOps) => opportunities.push(...groupOps));

      // Filter by profit threshold and risk
      const validOpportunities = this.filterOpportunities(opportunities);

      const scanResult: ScanResult = {
        opportunities: validOpportunities,
        marketsScanned: activeMarkets.length,
        scanDurationMs: Date.now() - startTime,
        timestamp: new Date(),
      };

      this.emit('scanComplete', scanResult);

      if (validOpportunities.length > 0) {
        this.emit('opportunitiesFound', validOpportunities);
      }

      return scanResult;
    } catch (error) {
      console.error('[Engine] Scan error:', error);
      this.emit('scanError', error);
      return {
        opportunities: [],
        marketsScanned: 0,
        scanDurationMs: Date.now() - startTime,
        timestamp: new Date(),
      };
    }
  }

  /**
   * Update market prices from external source
   */
  public updateMarketPrices(markets: Market[]): void {
    const now = new Date();

    for (const market of markets) {
      const existing = this.marketCache[market.id];
      const snapshot: PriceSnapshot = {
        marketId: market.id,
        yesPrice: market.yesPrice,
        noPrice: market.noPrice,
        impliedProbability: market.yesPrice,
        timestamp: now,
        blockNumber: 0, // Updated externally
      };

      if (existing) {
        existing.market = market;
        existing.snapshots.push(snapshot);
        // Keep last 100 snapshots
        if (existing.snapshots.length > 100) {
          existing.snapshots.shift();
        }
        existing.lastUpdated = now;
      } else {
        this.marketCache[market.id] = {
          market,
          snapshots: [snapshot],
          lastUpdated: now,
        };
      }

      // Update price history
      const history = this.priceHistory.get(market.id) || [];
      history.push(snapshot);
      if (history.length > 200) history.shift();
      this.priceHistory.set(market.id, history);
    }
  }

  /**
   * Group markets by asset and timeframe for efficient scanning
   */
  private groupMarkets(markets: Market): Map<string, Market[]> {
    const groups = new Map<string, Market[]>();

    for (const market of markets) {
      // Filter for configured assets and timeframes
      if (!this.config.assets.includes(market.asset as AssetSymbol)) continue;
      if (!this.config.timeFrames.includes(market.timeFrame as TimeFrame)) continue;

      const key = `${market.asset}-${market.timeFrame}`;
      const group = groups.get(key) || [];
      group.push(market);
      groups.set(key, groups);
    }

    return groups;
  }

  /**
   * Scan a group of related markets for arbitrage opportunities
   */
  private async scanMarketGroup(markets: Market[]): Promise<ArbitrageOpportunity[]> {
    const opportunities: ArbitrageOpportunity[] = [];

    // 1. Check for same-event arbitrage (YES/NO sum != 1)
    const sameEventOps = this.detectSameEventArbitrage(markets);
    opportunities.push(...sameEventOps);

    // 2. Check for cross-market price discrepancies
    const crossMarketOps = this.detectCrossMarketArbitrage(markets);
    opportunities.push(...crossMarketOps);

    // 3. Check for correlation-based arbitrage
    if (markets.length >= 2) {
      const correlationOps = this.detectCorrelationArbitrage(markets);
      opportunities.push(...correlationOps);
    }

    return opportunities;
  }

  /**
   * Detect same-event arbitrage opportunities
   * When YES + NO price != 1, there's an arbitrage opportunity
   */
  private detectSameEventArbitrage(markets: Market[]): ArbitrageOpportunity[] {
    const opportunities: ArbitrageOpportunity[] = [];

    for (const market of markets) {
      const { yesPrice, noPrice } = market;
      const priceSum = yesPrice + noPrice;

      // If sum is significantly different from 1, arbitrage exists
      const discrepancy = Math.abs(1 - priceSum);
      const minDiscrepancy = 0.01; // 1% threshold

      if (discrepancy > minDiscrepancy) {
        // Calculate potential profit
        const profitPercent = discrepancy * 100 - this.calculateTotalFees();

        if (profitPercent > this.config.minProfitThreshold) {
          const legs = this.buildSameEventLegs(market, priceSum > 1);
          const riskAssessment = this.assessRisk(market, legs, profitPercent);

          if (riskAssessment.riskScore <= this.config.maxRiskScore) {
            const opportunity = this.createOpportunity({
              type: ArbitrageType.SAME_EVENT,
              legs,
              markets: [market],
              expectedProfit: profitPercent,
              riskAssessment,
            });

            opportunities.push(opportunity);
          }
        }
      }
    }

    return opportunities;
  }

  /**
   * Detect cross-market arbitrage opportunities
   */
  private detectCrossMarketArbitrage(markets: Market[]): ArbitrageOpportunity[] {
    const opportunities: ArbitrageOpportunity[] = [];

    // Compare all market pairs
    for (let i = 0; i < markets.length; i++) {
      for (let j = i + 1; j < markets.length; j++) {
        const marketA = markets[i];
        const marketB = markets[j];

        // Check for price discrepancies
        const discrepancies = this.calculatePriceDiscrepancies(marketA, marketB);

        for (const disc of discrepancies) {
          if (disc.profitPercent > this.config.minProfitThreshold) {
            const legs = this.buildCrossMarketLegs(disc);
            const riskAssessment = this.assessCrossMarketRisk(
              marketA,
              marketB,
              legs,
              disc.profitPercent
            );

            if (riskAssessment.riskScore <= this.config.maxRiskScore) {
              const opportunity = this.createOpportunity({
                type: ArbitrageType.CROSS_MARKET,
                legs,
                markets: [marketA, marketB],
                expectedProfit: disc.profitPercent,
                riskAssessment,
              });

              opportunities.push(opportunity);
            }
          }
        }
      }
    }

    return opportunities;
  }

  /**
   * Detect correlation-based arbitrage
   * Exploit deviations from historical correlations
   */
  private detectCorrelationArbitrage(markets: Market[]): ArbitrageOpportunity[] {
    const opportunities: ArbitrageOpportunity[] = [];

    for (let i = 0; i < markets.length; i++) {
      for (let j = i + 1; j < markets.length; j++) {
        const correlation = this.calculateCorrelation(markets[i].id, markets[j].id);

        if (Math.abs(correlation) > 0.7) {
          // Strong correlation
          const deviation = this.calculateCorrelationDeviation(
            markets[i],
            markets[j],
            correlation
          );

          if (deviation > 0.02) {
            // 2% deviation threshold
            const expectedProfit = this.calculateCorrelationProfit(deviation, correlation);

            if (expectedProfit > this.config.minProfitThreshold) {
              const legs = this.buildCorrelationLegs(markets[i], markets[j], correlation);
              const riskAssessment = this.assessCorrelationRisk(
                markets[i],
                markets[j],
                correlation,
                expectedProfit
              );

              if (riskAssessment.riskScore <= this.config.maxRiskScore) {
                const opportunity = this.createOpportunity({
                  type: ArbitrageType.CORRELATION,
                  legs,
                  markets: [markets[i], markets[j]],
                  expectedProfit,
                  riskAssessment,
                  correlationCoefficient: correlation,
                });

                opportunities.push(opportunity);
              }
            }
          }
        }
      }
    }

    return opportunities;
  }

  /**
   * Calculate price discrepancies between two markets
   */
  private calculatePriceDiscrepancies(
    marketA: Market,
    marketB: Market
  ): Array<{ type: Outcome; priceA: number; priceB: number; profitPercent: number }> {
    const discrepancies: Array<{
      type: Outcome;
      priceA: number;
      priceB: number;
      profitPercent: number;
    }> = [];

    // Compare YES prices
    const yesDiff = Math.abs(marketA.yesPrice - marketB.yesPrice);
    if (yesDiff > 0.01) {
      const lowerPrice = Math.min(marketA.yesPrice, marketB.yesPrice);
      const profitPercent = (yesDiff / lowerPrice) * 100 - this.calculateTotalFees();

      discrepancies.push({
        type: 'YES',
        priceA: marketA.yesPrice,
        priceB: marketB.yesPrice,
        profitPercent,
      });
    }

    // Compare NO prices
    const noDiff = Math.abs(marketA.noPrice - marketB.noPrice);
    if (noDiff > 0.01) {
      const lowerPrice = Math.min(marketA.noPrice, marketB.noPrice);
      const profitPercent = (noDiff / lowerPrice) * 100 - this.calculateTotalFees();

      discrepancies.push({
        type: 'NO',
        priceA: marketA.noPrice,
        priceB: marketB.noPrice,
        profitPercent,
      });
    }

    return discrepancies;
  }

  /**
   * Calculate correlation between two markets' price histories
   */
  private calculateCorrelation(marketAId: string, marketBId: string): number {
    const historyA = this.priceHistory.get(marketAId) || [];
    const historyB = this.priceHistory.get(marketBId) || [];

    if (historyA.length < 20 || historyB.length < 20) return 0;

    // Get aligned price points
    const pricesA = historyA.slice(-20).map((s) => s.yesPrice);
    const pricesB = historyB.slice(-20).map((s) => s.yesPrice);

    // Calculate Pearson correlation coefficient
    const n = pricesA.length;
    const sumA = pricesA.reduce((a, b) => a + b, 0);
    const sumB = pricesB.reduce((a, b) => a + b, 0);
    const sumAB = pricesA.reduce((sum, a, i) => sum + a * pricesB[i], 0);
    const sumA2 = pricesA.reduce((sum, a) => sum + a * a, 0);
    const sumB2 = pricesB.reduce((sum, b) => sum + b * b, 0);

    const numerator = n * sumAB - sumA * sumB;
    const denominator = Math.sqrt((n * sumA2 - sumA * sumA) * (n * sumB2 - sumB * sumB));

    return denominator === 0 ? 0 : numerator / denominator;
  }

  /**
   * Assess risk for a potential arbitrage opportunity
   */
  private assessRisk(
    market: Market,
    legs: OpportunityLeg[],
    profitPercent: number
  ): RiskAssessment {
    const factors: RiskFactor[] = [];
    let totalScore = 0;

    // Liquidity risk
    const liquidityScore = this.calculateLiquidityRisk(market, legs);
    factors.push({
      name: 'Liquidity Risk',
      score: liquidityScore,
      weight: 0.3,
      description: 'Risk of insufficient liquidity for order execution',
    });
    totalScore += liquidityScore * 0.3;

    // Timing risk (closer to expiration = higher risk)
    const timeToExpiry = (market.resolutionTime.getTime() - Date.now()) / 1000;
    const timingScore = Math.max(0, Math.min(100, (3600 / timeToExpiry) * 20));
    factors.push({
      name: 'Timing Risk',
      score: timingScore,
      weight: 0.25,
      description: 'Risk of market movement before execution',
    });
    totalScore += timingScore * 0.25;

    // Slippage risk
    const slippageScore = this.calculateSlippageRisk(market, legs);
    factors.push({
      name: 'Slippage Risk',
      score: slippageScore,
      weight: 0.25,
      description: 'Risk of price movement during execution',
    });
    totalScore += slippageScore * 0.25;

    // Execution risk
    const executionScore = this.calculateExecutionRisk(market);
    factors.push({
      name: 'Execution Risk',
      score: executionScore,
      weight: 0.2,
      description: 'Risk of execution failure',
    });
    totalScore += executionScore * 0.2;

    // Determine risk level
    let riskLevel: RiskLevel;
    if (totalScore < 25) riskLevel = 'LOW';
    else if (totalScore < 50) riskLevel = 'MEDIUM';
    else if (totalScore < 75) riskLevel = 'HIGH';
    else riskLevel = 'CRITICAL';

    return {
      riskLevel,
      riskScore: totalScore,
      slippageRisk: slippageScore,
      timingRisk: timingScore,
      liquidityRisk: liquidityScore,
      executionRisk: executionScore,
      factors,
      mitigationSuggestions: this.generateMitigationStrategies(factors),
    };
  }

  /**
   * Assess risk for cross-market arbitrage
   */
  private assessCrossMarketRisk(
    marketA: Market,
    marketB: Market,
    legs: OpportunityLeg[],
    profitPercent: number
  ): RiskAssessment {
    const riskA = this.assessRisk(marketA, legs, profitPercent);
    const riskB = this.assessRisk(marketB, legs, profitPercent);

    // Combine risks (cross-market is generally higher risk)
    const combinedScore = Math.max(riskA.riskScore, riskB.riskScore) * 1.1;

    return {
      ...riskA,
      riskScore: Math.min(100, combinedScore),
      riskLevel: combinedScore > 75 ? 'HIGH' : riskA.riskLevel,
    };
  }

  /**
   * Assess correlation arbitrage risk
   */
  private assessCorrelationRisk(
    marketA: Market,
    marketB: Market,
    correlation: number,
    profitPercent: number
  ): RiskAssessment {
    const baseRisk = this.assessCrossMarketRisk(marketA, marketB, [], profitPercent);

    // Correlation breakdown risk
    const correlationBreakdownScore = (1 - Math.abs(correlation)) * 100;

    return {
      ...baseRisk,
      riskScore: Math.min(100, baseRisk.riskScore + correlationBreakdownScore * 0.1),
      factors: [
        ...baseRisk.factors,
        {
          name: 'Correlation Breakdown',
          score: correlationBreakdownScore,
          weight: 0.15,
          description: 'Risk that correlation breaks during trade',
        },
      ],
    };
  }

  /**
   * Calculate liquidity risk score (0-100)
   */
  private calculateLiquidityRisk(market: Market, legs: OpportunityLeg[]): number {
    const totalVolume = Number(market.volume24h);
    const liquidity = Number(market.liquidity);

    if (liquidity === 0) return 100;

    const legVolume = legs.reduce((sum, leg) => sum + Number(leg.amount), 0);
    const volumeRatio = legVolume / liquidity;

    return Math.min(100, volumeRatio * 50);
  }

  /**
   * Calculate slippage risk score (0-100)
   */
  private calculateSlippageRisk(market: Market, legs: OpportunityLeg[]): number {
    const spread = market.spread;
    const baseScore = spread * 100; // Higher spread = higher risk

    // Adjust for position size
    const positionSizeFactor = legs.length > 0 ? legs[0].amount / BigInt(1000000000) : 1;

    return Math.min(100, baseScore * (1 + Number(positionSizeFactor) * 0.1));
  }

  /**
   * Calculate execution risk score (0-100)
   */
  private calculateExecutionRisk(market: Market): number {
    let score = 0;

    // Market status
    if (market.status !== MarketStatus.ACTIVE) score += 50;

    // Time to expiry
    const timeToExpiry = (market.resolutionTime.getTime() - Date.now()) / 1000;
    if (timeToExpiry < 300) score += 40; // Less than 5 minutes
    else if (timeToExpiry < 900) score += 20; // Less than 15 minutes

    return Math.min(100, score);
  }

  /**
   * Calculate correlation deviation
   */
  private calculateCorrelationDeviation(
    marketA: Market,
    marketB: Market,
    correlation: number
  ): number {
    const pricesA = this.priceHistory.get(marketA.id) || [];
    const pricesB = this.priceHistory.get(marketB.id) || [];

    if (pricesA.length < 2 || pricesB.length < 2) return 0;

    const lastA = pricesA[pricesA.length - 1].yesPrice;
    const lastB = pricesB[pricesB.length - 1].yesPrice;

    // Expected price B based on correlation
    const prevA = pricesA[pricesA.length - 2].yesPrice;
    const prevB = pricesB[pricesB.length - 2].yesPrice;

    const changeA = lastA - prevA;
    const expectedChangeB = changeA * correlation;
    const expectedPriceB = prevB + expectedChangeB;

    return Math.abs(lastB - expectedPriceB);
  }

  /**
   * Calculate expected profit from correlation deviation
   */
  private calculateCorrelationDeviationProfit(deviation: number, correlation: number): number {
    // Higher deviation + stronger correlation = higher expected profit
    return deviation * Math.abs(correlation) * 100;
  }

  /**
   * Build legs for same-event arbitrage
   */
  private buildSameEventLegs(market: Market, sumGreaterThanOne: boolean): OpportunityLeg[] {
    if (sumGreaterThanOne) {
      // Sell YES at high price, sell NO at high price (short both)
      return [
        {
          marketId: market.id,
          outcome: 'YES',
          price: market.yesPrice,
          amount: this.calculatePositionSize(market, market.yesPrice),
          expectedReturn: market.yesPrice - this.config.feeStructure.polymarket,
          executionPriority: 1,
        },
        {
          marketId: market.id,
          outcome: 'NO',
          price: market.noPrice,
          amount: this.calculatePositionSize(market, market.noPrice),
          expectedReturn: market.noPrice - this.config.feeStructure.polymarket,
          executionPriority: 2,
        },
      ];
    } else {
      // Buy YES at low price, buy NO at low price (lock in profit)
      return [
        {
          marketId: market.id,
          outcome: 'YES',
          price: 1 - market.yesPrice,
          amount: this.calculatePositionSize(market, 1 - market.yesPrice),
          expectedReturn: 1 - market.yesPrice - this.config.feeStructure.polymarket,
          executionPriority: 1,
        },
        {
          marketId: market.id,
          outcome: 'NO',
          price: 1 - market.noPrice,
          amount: this.calculatePositionSize(market, 1 - market.noPrice),
          expectedReturn: 1 - market.noPrice - this.config.feeStructure.polymarket,
          executionPriority: 2,
        },
      ];
    }
  }

  /**
   * Build legs for cross-market arbitrage
   */
  private buildCrossMarketLegs(disc: {
    type: Outcome;
    priceA: number;
    priceB: number;
    profitPercent: number;
  }): OpportunityLeg[] {
    const lowerPriceMarket = disc.priceA < disc.priceB ? 'A' : 'B';
    const higherPriceMarket = lowerPriceMarket === 'A' ? 'B' : 'A';

    return [
      {
        marketId: lowerPriceMarket === 'A' ? 'marketA' : 'marketB',
        outcome: disc.type,
        price: Math.min(disc.priceA, disc.priceB),
        amount: this.config.positionSizing.minPositionSize,
        expectedReturn: disc.profitPercent / 100,
        executionPriority: 1,
      },
      {
        marketId: higherPriceMarket === 'A' ? 'marketA' : 'marketB',
        outcome: disc.type,
        price: Math.max(disc.priceA, disc.priceB),
        amount: this.config.positionSizing.minPositionSize,
        expectedReturn: disc.profitPercent / 100,
        executionPriority: 2,
      },
    ];
  }

  /**
   * Build legs for correlation arbitrage
   */
  private buildCorrelationLegs(
    marketA: Market,
    marketB: Market,
    correlation: number
  ): OpportunityLeg[] {
    const isPositiveCorrelation = correlation > 0;

    if (isPositiveCorrelation) {
      // Buy underpriced, sell overpriced
      return [
        {
          marketId: marketA.id,
          outcome: 'YES',
          price: marketA.yesPrice,
          amount: this.config.positionSizing.minPositionSize,
          expectedReturn: 0.01,
          executionPriority: 1,
        },
        {
          marketId: marketB.id,
          outcome: 'NO',
          price: marketB.noPrice,
          amount: this.config.positionSizing.minPositionSize,
          expectedReturn: 0.01,
          executionPriority: 2,
        },
      ];
    } else {
      // Negative correlation: buy both or sell both
      return [
        {
          marketId: marketA.id,
          outcome: 'YES',
          price: marketA.yesPrice,
          amount: this.config.positionSizing.minPositionSize,
          expectedReturn: 0.01,
          executionPriority: 1,
        },
        {
          marketId: marketB.id,
          outcome: 'YES',
          price: marketB.yesPrice,
          amount: this.config.positionSizing.minPositionSize,
          expectedReturn: 0.01,
          executionPriority: 2,
        },
      ];
    }
  }

  /**
   * Calculate optimal position size for a market
   */
  private calculatePositionSize(market: Market, price: number): bigint {
    const { minPositionSize, maxPositionSize, riskFactorMultiplier } = this.config.positionSizing;

    // Base position size (use min as default)
    let positionSize = minPositionSize;

    // Adjust based on liquidity
    const liquidityFactor = Number(market.liquidity) / 1000000000000; // Normalize
    positionSize = BigInt(Math.min(Number(maxPositionSize), Number(positionSize) * liquidityFactor));

    // Adjust based on risk
    const adjustedSize = BigInt(Number(positionSize) * (1 - riskFactorMultiplier * 0.1));

    return adjustedSize > minPositionSize ? adjustedSize : minPositionSize;
  }

  /**
   * Calculate total fees (Polymarket + gas estimate)
   */
  private calculateTotalFees(): number {
    // 2% polymarket fee
    const polymarketFee = this.config.feeStructure.polymarket * 100;
    return polymarketFee;
  }

  /**
   * Create a complete arbitrage opportunity object
   */
  private createOpportunity(params: {
    type: ArbitrageType;
    legs: OpportunityLeg[];
    markets: Market[];
    expectedProfit: number;
    riskAssessment: RiskAssessment;
    correlationCoefficient?: number;
  }): ArbitrageOpportunity {
    const { type, legs, markets, expectedProfit, riskAssessment, correlationCoefficient } = params;

    // Calculate total investment
    const totalInvestment = legs.reduce((sum, leg) => sum + leg.amount, BigInt(0));

    // Estimate gas (simplified)
    const gasEstimate = BigInt(300000 * legs.length); // 300k gas per leg

    // Calculate fees
    const polymarketFeeAmount = Number(totalInvestment) * this.config.feeStructure.polymarket;

    return {
      id: `arb-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type,
      legs,
      totalInvestment,
      expectedNetProfit: expectedProfit - this.config.feeStructure.polymarket * 100,
      expectedProfitPercent: expectedProfit,
      roiPercent: (expectedProfit / 100) * Number(totalInvestment) - polymarketFeeAmount,
      riskScore: riskAssessment.riskScore,
      riskLevel: riskAssessment.riskLevel,
      confidenceScore: this.calculateConfidenceScore(riskAssessment, expectedProfit),
      timeToExpiry: Math.min(...markets.map((m) => (m.resolutionTime.getTime() - Date.now()) / 1000)),
      detectedAt: new Date(),
      expiresAt: new Date(Date.now() + 60000), // 1 minute validity
      gasEstimate,
      fees: {
        polymarketFee: polymarketFeeAmount,
        gasCostWei: gasEstimate * BigInt(20000000000), // 20 gwei
        gasCostUsd: Number(gasEstimate) * 0.00000002 * 2000, // Approximate
        totalFees: polymarketFeeAmount + Number(gasEstimate) * 0.00000002 * 2000,
      },
      slippageEstimate: this.config.slippageTolerance,
      status: 'DETECTED',
      relatedMarkets: markets.map((m) => m.id),
      correlationCoefficient,
    };
  }

  /**
   * Calculate confidence score (0-100) for an opportunity
   */
  private calculateConfidenceScore(riskAssessment: RiskAssessment, profitPercent: number): number {
    // Higher profit = higher confidence (up to a point)
    const profitScore = Math.min(100, profitPercent * 5);

    // Lower risk = higher confidence
    const riskScore = 100 - riskAssessment.riskScore;

    // Weighted average
    return profitScore * 0.4 + riskScore * 0.6;
  }

  /**
   * Filter opportunities by profit threshold and risk
   */
  private filterOpportunities(opportunities: ArbitrageOpportunity[]): ArbitrageOpportunity[] {
    return opportunities
      .filter((opp) => opp.expectedProfitPercent >= this.config.minProfitThreshold)
      .filter((opp) => opp.riskScore <= this.config.maxRiskScore)
      .sort((a, b) => b.expectedProfitPercent - a.expectedProfitPercent);
  }

  /**
   * Generate mitigation strategies for identified risks
   */
  private generateMitigationStrategies(factors: RiskFactor[]): string[] {
    const strategies: string[] = [];

    for (const factor of factors) {
      if (factor.score > 50) {
        switch (factor.name) {
          case 'Liquidity Risk':
            strategies.push('Reduce position size to match available liquidity');
            strategies.push('Split order into smaller chunks');
            break;
          case 'Timing Risk':
            strategies.push('Execute immediately with higher gas price');
            strategies.push('Set tighter execution deadlines');
            break;
          case 'Slippage Risk':
            strategies.push('Use limit orders instead of market orders');
            strategies.push('Accept smaller position size');
            break;
          case 'Execution Risk':
            strategies.push('Pre-approve token spending');
            strategies.push('Monitor mempool for competing transactions');
            break;
          case 'Correlation Breakdown':
            strategies.push('Set tight stop-loss on correlation trades');
            strategies.push('Monitor macro events that could break correlation');
            break;
        }
      }
    }

    return [...new Set(strategies)]; // Remove duplicates
  }

  /**
   * Get current opportunities from last scan
   */
  public getCachedOpportunities(): ArbitrageOpportunity[] {
    return []; // Would store from last scan
  }

  /**
   * Get market cache
   */
  public getMarketCache(): MarketCache {
    return { ...this.marketCache };
  }

  /**
   * Update configuration
   */
  public updateConfig(newConfig: Partial<EngineConfig>): void {
    this.config = { ...this.config, ...newConfig };
    console.log('[Engine] Configuration updated');
  }
}

export default ArbitrageEngine;
