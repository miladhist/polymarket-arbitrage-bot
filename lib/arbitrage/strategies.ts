/**
 * Arbitrage Strategies Module
 * Implements various arbitrage strategies for Polymarket prediction markets
 * - Same-event different-outcome arbitrage
 * - Time-based arbitrage
 * - Cross-market correlation arbitrage
 */

import {
  ArbitrageOpportunity,
  ArbitrageType,
  AssetSymbol,
  EventGroup,
  Market,
  MarketCorrelation,
  MarketStatus,
  OpportunityLeg,
  Outcome,
  RiskAssessment,
  RiskLevel,
  TimeArbitrageWindow,
  TimeFrame,
} from '../types/arbitrage.types';
import { EventEmitter } from 'events';

interface StrategyContext {
  markets: Map<string, Market>;
  correlations: Map<string, MarketCorrelation>;
  priceHistory: Map<string, Array<{ price: number; timestamp: Date }>>;
}

interface StrategyResult {
  opportunities: ArbitrageOpportunity[];
  metadata: {
    marketsAnalyzed: number;
    pairsChecked: number;
    detectedAt: Date;
  };
}

export class ArbitrageStrategies extends EventEmitter {
  private context: StrategyContext;
  private minProfitThreshold: number;
  private maxRiskScore: number;

  constructor(
    minProfitThreshold: number = 0.5,
    maxRiskScore: number = 60
  ) {
    super();
    this.minProfitThreshold = minProfitThreshold;
    this.maxRiskScore = maxRiskScore;
    this.context = {
      markets: new Map(),
      correlations: new Map(),
      priceHistory: new Map(),
    };
  }

  /**
   * Update market data for all strategies
   */
  updateMarkets(markets: Market[]): void {
    for (const market of markets) {
      this.context.markets.set(market.id, market);

      // Update price history
      const history = this.context.priceHistory.get(market.id) || [];
      history.push({
        price: market.yesPrice,
        timestamp: new Date(),
      });

      // Keep last 200 price points
      if (history.length > 200) {
        history.shift();
      }

      this.context.priceHistory.set(market.id, history);
    }
  }

  /**
   * Update correlation data
   */
  updateCorrelations(correlations: MarketCorrelation[]): void {
    for (const corr of correlations) {
      const key = `${corr.marketA}-${corr.marketB}`;
      this.context.correlations.set(key, corr);
    }
  }

  /**
   * Run all strategies and return combined opportunities
   */
  async runAllStrategies(): Promise<StrategyResult> {
    const startTime = Date.now();
    let totalOpportunities: ArbitrageOpportunity[] = [];
    let totalMarkets = 0;
    let totalPairs = 0;

    // Run each strategy
    const results = await Promise.all([
      this.runSameEventArbitrage(),
      this.runTimeBasedArbitrage(),
      this.runCrossMarketCorrelationArbitrage(),
    ]);

    for (const result of results) {
      totalOpportunities = totalOpportunities.concat(result.opportunities);
      totalMarkets += result.metadata.marketsAnalyzed;
      totalPairs += result.metadata.pairsChecked;
    }

    // Sort by expected profit
    totalOpportunities.sort((a, b) => b.expectedProfitPercent - a.expectedProfitPercent);

    return {
      opportunities: totalOpportunities,
      metadata: {
        marketsAnalyzed: totalMarkets,
        pairsChecked: totalPairs,
        detectedAt: new Date(),
      },
    };
  }

  /**
   * Strategy 1: Same-Event Different-Outcome Arbitrage
   * Exploits when YES + NO price sum differs from 1
   */
  async runSameEventArbitrage(): Promise<StrategyResult> {
    const opportunities: ArbitrageOpportunity[] = [];
    let marketsAnalyzed = 0;

    const activeMarkets = Array.from(this.context.markets.values()).filter(
      (m) => m.status === MarketStatus.ACTIVE
    );

    for (const market of activeMarkets) {
      marketsAnalyzed++;

      // Calculate sum of YES and NO prices
      const priceSum = market.yesPrice + market.noPrice;
      const deviation = Math.abs(1 - priceSum);

      // Minimum 1% deviation to consider
      if (deviation < 0.01) continue;

      // Calculate profit potential
      const grossProfit = deviation * 100;
      const fees = 0.04; // 2% per leg
      const netProfit = grossProfit - fees;

      if (netProfit <= this.minProfitThreshold) continue;

      // Build legs
      const legs = this.buildSameEventLegs(market, priceSum > 1);

      // Risk assessment
      const risk = this.assessSameEventRisk(market, deviation);
      if (risk.riskScore > this.maxRiskScore) continue;

      const opportunity = this.createOpportunity({
        type: ArbitrageType.SAME_EVENT,
        legs,
        markets: [market],
        expectedProfit: netProfit,
        risk,
        timeToExpiry: (market.resolutionTime.getTime() - Date.now()) / 1000,
      });

      opportunities.push(opportunity);
      this.emit('sameEventOpportunity', opportunity);
    }

    return {
      opportunities,
      metadata: {
        marketsAnalyzed,
        pairsChecked: 0,
        detectedAt: new Date(),
      },
    };
  }

  /**
   * Strategy 2: Time-Based Arbitrage
   * Exploits liquidity and price patterns across time windows
   */
  async runTimeBasedArbitrage(): Promise<StrategyResult> {
    const opportunities: ArbitrageOpportunity[] = [];
    let marketsAnalyzed = 0;

    const activeMarkets = Array.from(this.context.markets.values()).filter(
      (m) => m.status === MarketStatus.ACTIVE
    );

    for (const market of activeMarkets) {
      marketsAnalyzed++;

      const history = this.context.priceHistory.get(market.id) || [];
      if (history.length < 30) continue; // Need enough history

      // Identify time windows
      const window = this.analyzeTimeWindow(market, history);
      if (!window) continue;

      // Calculate expected profit from time pattern
      const timeProfit = this.calculateTimeBasedProfit(window, market);
      if (timeProfit <= this.minProfitThreshold) continue;

      // Build legs
      const legs = this.buildTimeBasedLegs(market, window);

      // Risk assessment
      const risk = this.assessTimeBasedRisk(market, window);
      if (risk.riskScore > this.maxRiskScore) continue;

      const opportunity = this.createOpportunity({
        type: ArbitrageType.TIME_BASED,
        legs,
        markets: [market],
        expectedProfit: timeProfit,
        risk,
        timeToExpiry: (market.resolutionTime.getTime() - Date.now()) / 1000,
      });

      opportunities.push(opportunity);
      this.emit('timeBasedOpportunity', opportunity);
    }

    return {
      opportunities,
      metadata: {
        marketsAnalyzed,
        pairsChecked: 0,
        detectedAt: new Date(),
      },
    };
  }

  /**
   * Strategy 3: Cross-Market Correlation Arbitrage
   * Exploits deviations from historical correlations
   */
  async runCrossMarketCorrelationArbitrage(): Promise<StrategyResult> {
    const opportunities: ArbitrageOpportunity[] = [];
    let marketsAnalyzed = 0;
    let pairsChecked = 0;

    const activeMarkets = Array.from(this.context.markets.values()).filter(
      (m) => m.status === MarketStatus.ACTIVE
    );

    // Group markets by asset
    const assetGroups = this.groupMarketsByAsset(activeMarkets);

    for (const [asset, markets] of assetGroups) {
      marketsAnalyzed += markets.length;

      // Check all pairs within asset group
      for (let i = 0; i < markets.length; i++) {
        for (let j = i + 1; j < markets.length; j++) {
          pairsChecked++;

          const marketA = markets[i];
          const marketB = markets[j];

          // Get or calculate correlation
          const correlation = this.getCorrelation(marketA.id, marketB.id);
          if (Math.abs(correlation) < 0.6) continue; // Need strong correlation

          // Check for correlation deviation
          const deviation = this.calculateCorrelationDeviation(
            marketA,
            marketB,
            correlation
          );

          if (deviation < 0.015) continue; // 1.5% threshold

          // Calculate profit
          const profit = this.calculateCorrelationProfit(
            deviation,
            correlation,
            marketA,
            marketB
          );

          if (profit <= this.minProfitThreshold) continue;

          // Build legs
          const legs = this.buildCorrelationLegs(marketA, marketB, correlation, deviation);

          // Risk assessment
          const risk = this.assessCorrelationRisk(marketA, marketB, correlation, deviation);
          if (risk.riskScore > this.maxRiskScore) continue;

          const opportunity = this.createOpportunity({
            type: ArbitrageType.CORRELATION,
            legs,
            markets: [marketA, marketB],
            expectedProfit: profit,
            risk,
            timeToExpiry: Math.min(
              (marketA.resolutionTime.getTime() - Date.now()) / 1000,
              (marketB.resolutionTime.getTime() - Date.now()) / 1000
            ),
            correlationCoefficient: correlation,
          });

          opportunities.push(opportunity);
          this.emit('correlationOpportunity', opportunity);
        }
      }
    }

    return {
      opportunities,
      metadata: {
        marketsAnalyzed,
        pairsChecked,
        detectedAt: new Date(),
      },
    };
  }

  /**
   * Analyze time window for time-based arbitrage
   */
  private analyzeTimeWindow(
    market: Market,
    history: Array<{ price: number; timestamp: Date }>
  ): TimeArbitrageWindow | null {
    const now = new Date();
    const timeToExpiry = (market.resolutionTime.getTime() - now.getTime()) / 1000;

    // Only viable for markets with time left
    if (timeToExpiry < 600) return null; // Less than 10 minutes

    // Analyze price volatility and trend
    const recent = history.slice(-10);
    const older = history.slice(-30, -10);

    const recentAvg = recent.reduce((sum, h) => sum + h.price, 0) / recent.length;
    const olderAvg = older.reduce((sum, h) => sum + h.price, 0) / older.length;

    // Detect liquidity pattern
    let liquidityProfile: 'RISING' | 'FALLING' | 'STABLE';
    const priceChange = recentAvg - olderAvg;

    if (priceChange > 0.02) liquidityProfile = 'RISING';
    else if (priceChange < -0.02) liquidityProfile = 'FALLING';
    else liquidityProfile = 'STABLE';

    return {
      startTime: older[0]?.timestamp || now,
      endTime: now,
      earlyEntryPrice: olderAvg,
      lateEntryExpected: recentAvg,
      liquidityProfile,
    };
  }

  /**
   * Calculate time-based arbitrage profit
   */
  private calculateTimeBasedProfit(window: TimeArbitrageWindow, market: Market): number {
    const priceMovement = Math.abs(window.earlyEntryPrice - window.lateEntryExpected);
    const profitPercent = priceMovement * 100;

    // Adjust for liquidity profile
    const liquidityMultiplier = window.liquidityProfile === 'RISING' ? 1.5 : 1.0;

    return profitPercent * liquidityMultiplier - 2; // Subtract fees
  }

  /**
   * Calculate correlation between two markets
   */
  private getCorrelation(marketAId: string, marketBId: string): number {
    // Check cached correlation
    const key = `${marketAId}-${marketBId}`;
    const corr = this.context.correlations.get(key);
    if (corr) return corr.correlation;

    // Calculate from price history
    const historyA = this.context.priceHistory.get(marketAId) || [];
    const historyB = this.context.priceHistory.get(marketBId) || [];

    if (historyA.length < 20 || historyB.length < 20) return 0;

    // Pearson correlation
    const pricesA = historyA.slice(-20).map((h) => h.price);
    const pricesB = historyB.slice(-20).map((h) => h.price);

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
   * Calculate deviation from expected correlation
   */
  private calculateCorrelationDeviation(
    marketA: Market,
    marketB: Market,
    correlation: number
  ): number {
    const historyA = this.context.priceHistory.get(marketA.id) || [];
    const historyB = this.context.priceHistory.get(marketB.id) || [];

    if (historyA.length < 2 || historyB.length < 2) return 0;

    const lastA = historyA[historyA.length - 1].price;
    const lastB = historyB[historyB.length - 1].price;
    const prevA = historyA[historyA.length - 2].price;
    const prevB = historyB[historyB.length - 2].price;

    const changeA = lastA - prevA;
    const expectedChangeB = changeA * correlation;
    const expectedB = prevB + expectedChangeB;

    return Math.abs(lastB - expectedB);
  }

  /**
   * Calculate correlation arbitrage profit
   */
  private calculateCorrelationProfit(
    deviation: number,
    correlation: number,
    marketA: Market,
    marketB: Market
  ): number {
    // Base profit from deviation
    const baseProfit = deviation * 100;

    // Correlation strength multiplier
    const correlationBonus = Math.abs(correlation) * 0.5;

    // Liquidity adjustment
    const liquidityScore = Math.min(1, Number(marketA.liquidity) / 1e12);

    return (baseProfit * (1 + correlationBonus) * liquidityScore) - 4; // Subtract both legs' fees
  }

  /**
   * Group markets by asset type
   */
  private groupMarketsByAsset(markets: Market[]): Map<string, Market[]> {
    const groups = new Map<string, Market[]>();

    for (const market of markets) {
      const group = groups.get(market.asset) || [];
      group.push(market);
      groups.set(market.asset, group);
    }

    return groups;
  }

  /**
   * Build legs for same-event arbitrage
   */
  private buildSameEventLegs(market: Market, sellBoth: boolean): OpportunityLeg[] {
    if (sellBoth) {
      // Sell YES at high price, sell NO at high price
      return [
        {
          marketId: market.id,
          outcome: 'YES',
          price: market.yesPrice,
          amount: this.calculatePositionSize(market),
          expectedReturn: market.yesPrice * 0.98,
          executionPriority: 1,
        },
        {
          marketId: market.id,
          outcome: 'NO',
          price: market.noPrice,
          amount: this.calculatePositionSize(market),
          expectedReturn: market.noPrice * 0.98,
          executionPriority: 2,
        },
      ];
    } else {
      // Buy YES at low price, buy NO at low price
      return [
        {
          marketId: market.id,
          outcome: 'YES',
          price: 1 - market.yesPrice,
          amount: this.calculatePositionSize(market),
          expectedReturn: (1 - market.yesPrice) * 0.98,
          executionPriority: 1,
        },
        {
          marketId: market.id,
          outcome: 'NO',
          price: 1 - market.noPrice,
          amount: this.calculatePositionSize(market),
          expectedReturn: (1 - market.noPrice) * 0.98,
          executionPriority: 2,
        },
      ];
    }
  }

  /**
   * Build legs for time-based arbitrage
   */
  private buildTimeBasedLegs(
    market: Market,
    window: TimeArbitrageWindow
  ): OpportunityLeg[] {
    const isEarlyEntry = window.liquidityProfile === 'RISING';

    return [
      {
        marketId: market.id,
        outcome: isEarlyEntry ? 'YES' : 'NO',
        price: market.yesPrice,
        amount: this.calculatePositionSize(market),
        expectedReturn: market.yesPrice * 0.98,
        executionPriority: 1,
      },
    ];
  }

  /**
   * Build legs for correlation arbitrage
   */
  private buildCorrelationLegs(
    marketA: Market,
    marketB: Market,
    correlation: number,
    deviation: number
  ): OpportunityLeg[] {
    const isPositive = correlation > 0;

    if (isPositive) {
      // Buy underpriced, sell overpriced
      const buyMarket = marketA.yesPrice < marketB.yesPrice ? marketA : marketB;
      const sellMarket = buyMarket === marketA ? marketB : marketA;

      return [
        {
          marketId: buyMarket.id,
          outcome: 'YES',
          price: buyMarket.yesPrice,
          amount: this.calculatePositionSize(buyMarket),
          expectedReturn: buyMarket.yesPrice * 0.98,
          executionPriority: 1,
        },
        {
          marketId: sellMarket.id,
          outcome: 'NO',
          price: sellMarket.noPrice,
          amount: this.calculatePositionSize(sellMarket),
          expectedReturn: sellMarket.noPrice * 0.98,
          executionPriority: 2,
        },
      ];
    } else {
      // Negative correlation: opposite direction
      return [
        {
          marketId: marketA.id,
          outcome: 'YES',
          price: marketA.yesPrice,
          amount: this.calculatePositionSize(marketA),
          expectedReturn: marketA.yesPrice * 0.98,
          executionPriority: 1,
        },
        {
          marketId: marketB.id,
          outcome: 'YES',
          price: marketB.yesPrice,
          amount: this.calculatePositionSize(marketB),
          expectedReturn: marketB.yesPrice * 0.98,
          executionPriority: 2,
        },
      ];
    }
  }

  /**
   * Assess risk for same-event arbitrage
   */
  private assessSameEventRisk(market: Market, deviation: number): RiskAssessment {
    const factors = [];

    // Price stability
    const history = this.context.priceHistory.get(market.id) || [];
    const volatility = this.calculateVolatility(history);
    factors.push({
      name: 'Price Volatility',
      score: Math.min(100, volatility * 500),
      weight: 0.3,
      description: 'Risk of price movement during execution',
    });

    // Time pressure
    const timeToExpiry = (market.resolutionTime.getTime() - Date.now()) / 1000;
    factors.push({
      name: 'Time Pressure',
      score: Math.min(100, 3600 / timeToExpiry * 25),
      weight: 0.25,
      description: 'Risk of running out of time',
    });

    // Liquidity
    factors.push({
      name: 'Liquidity Risk',
      score: Math.min(100, deviation * 2000),
      weight: 0.25,
      description: 'Risk of insufficient liquidity',
    });

    // Execution
    factors.push({
      name: 'Execution Risk',
      score: 20,
      weight: 0.2,
      description: 'Risk of transaction failure',
    });

    const riskScore = factors.reduce((sum, f) => sum + f.score * f.weight, 0);

    return {
      riskLevel: this.scoreToRiskLevel(riskScore),
      riskScore,
      slippageRisk: factors[0].score,
      timingRisk: factors[1].score,
      liquidityRisk: factors[2].score,
      executionRisk: factors[3].score,
      factors,
      mitigationSuggestions: this.generateMitigations(factors),
    };
  }

  /**
   * Assess risk for time-based arbitrage
   */
  private assessTimeBasedRisk(market: Market, window: TimeArbitrageWindow): RiskAssessment {
    const factors = [];

    // Predictability risk
    factors.push({
      name: 'Predictability',
      score: window.liquidityProfile === 'STABLE' ? 60 : 40,
      weight: 0.35,
      description: 'Risk that pattern does not continue',
    });

    // Liquidity risk
    factors.push({
      name: 'Liquidity Risk',
      score: Math.min(100, 100 - market.liquidity / 1e10),
      weight: 0.3,
      description: 'Risk of insufficient liquidity',
    });

    // Time risk
    const timeToExpiry = (market.resolutionTime.getTime() - Date.now()) / 1000;
    factors.push({
      name: 'Time Risk',
      score: Math.min(100, 1800 / timeToExpiry * 30),
      weight: 0.35,
      description: 'Risk of insufficient time for pattern',
    });

    const riskScore = factors.reduce((sum, f) => sum + f.score * f.weight, 0);

    return {
      riskLevel: this.scoreToRiskLevel(riskScore),
      riskScore,
      slippageRisk: 30,
      timingRisk: factors[2].score,
      liquidityRisk: factors[1].score,
      executionRisk: 15,
      factors,
      mitigationSuggestions: this.generateMitigations(factors),
    };
  }

  /**
   * Assess risk for correlation arbitrage
   */
  private assessCorrelationRisk(
    marketA: Market,
    marketB: Market,
    correlation: number,
    deviation: number
  ): RiskAssessment {
    const factors = [];

    // Correlation stability
    factors.push({
      name: 'Correlation Stability',
      score: Math.min(100, (1 - Math.abs(correlation)) * 100),
      weight: 0.4,
      description: 'Risk of correlation breaking',
    });

    // Deviation magnitude
    factors.push({
      name: 'Deviation Magnitude',
      score: Math.min(100, deviation * 2000),
      weight: 0.3,
      description: 'Risk that deviation reverses',
    });

    // Combined liquidity
    const minLiquidity = Math.min(Number(marketA.liquidity), Number(marketB.liquidity));
    factors.push({
      name: 'Liquidity Risk',
      score: Math.min(100, 100 - minLiquidity / 1e10),
      weight: 0.3,
      description: 'Risk of insufficient liquidity',
    });

    const riskScore = factors.reduce((sum, f) => sum + f.score * f.weight, 0);

    return {
      riskLevel: this.scoreToRiskLevel(riskScore),
      riskScore,
      slippageRisk: 25,
      timingRisk: 30,
      liquidityRisk: factors[2].score,
      executionRisk: 20,
      factors,
      mitigationSuggestions: this.generateMitigations(factors),
    };
  }

  /**
   * Calculate volatility from price history
   */
  private calculateVolatility(history: Array<{ price: number; timestamp: Date }>): number {
    if (history.length < 5) return 0;

    const returns = [];
    for (let i = 1; i < history.length; i++) {
      returns.push((history[i].price - history[i - 1].price) / history[i - 1].price);
    }

    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const squaredDiffs = returns.map((r) => Math.pow(r - mean, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / squaredDiffs.length;

    return Math.sqrt(variance);
  }

  /**
   * Calculate position size based on market liquidity
   */
  private calculatePositionSize(market: Market): bigint {
    // Use 1% of market liquidity
    const position = Number(market.liquidity) * 0.01;
    return BigInt(Math.min(100000000000, Math.max(100000000, position)));
  }

  /**
   * Convert score to risk level
   */
  private scoreToRiskLevel(score: number): RiskLevel {
    if (score < 25) return 'LOW';
    if (score < 50) return 'MEDIUM';
    if (score < 75) return 'HIGH';
    return 'CRITICAL';
  }

  /**
   * Generate mitigation suggestions
   */
  private generateMitigations(factors: Array<{ name: string; score: number }>): string[] {
    const suggestions: string[] = [];

    for (const factor of factors) {
      if (factor.score > 50) {
        switch (factor.name) {
          case 'Price Volatility':
          case 'Price Stability':
            suggestions.push('Use limit orders to reduce slippage');
            suggestions.push('Reduce position size');
            break;
          case 'Time Pressure':
          case 'Time Risk':
            suggestions.push('Execute immediately with higher gas');
            suggestions.push('Set strict execution deadline');
            break;
          case 'Liquidity Risk':
            suggestions.push('Split order into smaller chunks');
            suggestions.push('Monitor order book depth');
            break;
          case 'Correlation Stability':
            suggestions.push('Monitor macro events');
            suggestions.push('Set stop-loss on correlation trades');
            break;
          case 'Predictability':
            suggestions.push('Validate pattern with longer history');
            suggestions.push('Reduce position size for uncertain patterns');
            break;
        }
      }
    }

    return [...new Set(suggestions)];
  }

  /**
   * Create opportunity object
   */
  private createOpportunity(params: {
    type: ArbitrageType;
    legs: OpportunityLeg[];
    markets: Market[];
    expectedProfit: number;
    risk: RiskAssessment;
    timeToExpiry: number;
    correlationCoefficient?: number;
  }): ArbitrageOpportunity {
    const { type, legs, markets, expectedProfit, risk, timeToExpiry, correlationCoefficient } = params;

    const totalInvestment = legs.reduce((sum, leg) => sum + leg.amount, BigInt(0));

    return {
      id: `arb-${type.toLowerCase()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type,
      legs,
      totalInvestment,
      expectedNetProfit: expectedProfit * 0.96, // After fees
      expectedProfitPercent: expectedProfit,
      roiPercent: expectedProfit,
      riskScore: risk.riskScore,
      riskLevel: risk.riskLevel,
      confidenceScore: Math.min(100, expectedProfit * 5 + (100 - risk.riskScore) * 0.5),
      timeToExpiry,
      detectedAt: new Date(),
      expiresAt: new Date(Date.now() + 60000),
      gasEstimate: BigInt(300000 * legs.length),
      fees: {
        polymarketFee: Number(totalInvestment) * 0.02 * legs.length,
        gasCostWei: BigInt(2000000 * legs.length),
        gasCostUsd: 5 * legs.length,
        totalFees: Number(totalInvestment) * 0.02 * legs.length + 5 * legs.length,
      },
      slippageEstimate: 0.5,
      status: 'DETECTED',
      relatedMarkets: markets.map((m) => m.id),
      correlationCoefficient,
    };
  }

  /**
   * Update strategy parameters
   */
  updateParameters(minProfit: number, maxRisk: number): void {
    this.minProfitThreshold = minProfit;
    this.maxRiskScore = maxRisk;
    this.emit('parametersUpdated', { minProfit, maxRisk });
  }

  /**
   * Get current strategy context
   */
  getContext(): StrategyContext {
    return {
      markets: new Map(this.context.markets),
      correlations: new Map(this.context.correlations),
      priceHistory: new Map(this.context.priceHistory),
    };
  }

  /**
   * Clear all cached data
   */
  clear(): void {
    this.context.markets.clear();
    this.context.correlations.clear();
    this.context.priceHistory.clear();
    this.emit('cleared');
  }
}

export default ArbitrageStrategies;
