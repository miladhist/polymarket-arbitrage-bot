/**
 * Arbitrage Profit Calculator
 * Calculates net profits, position sizing, and expected values
 * Handles Polymarket 2% fee structure and gas estimation
 */

import {
  ArbitrageOpportunity,
  AssetSymbol,
  FeeBreakdown,
  Market,
  OpportunityLeg,
  PositionSizingConfig,
  ProfitCalculation,
  RiskAssessment,
} from '../types/arbitrage.types';

// Constants for calculations
const POLYMARKET_FEE_RATE = 0.02; // 2% per trade
const USDC_DECIMALS = 6;
const SHARE_DECIMALS = 6;

// Gas estimates (units)
const GAS_PER_SWAP = 180000;
const GAS_PER_APPROVAL = 45000;
const BASE_GAS_OVERHEAD = 50000;

// USD/ETH approximate conversion (should be dynamic)
const USD_PER_ETH = 2000;

export interface CalculatorConfig {
  polyMarketFee: number;
  gasPriceGwei: number;
  ethPriceUsd: number;
  maxSlippagePercent: number;
  minProfitPercent: number;
  kellyFraction: number;
}

export class ArbitrageCalculator {
  private config: CalculatorConfig;

  constructor(config?: Partial<CalculatorConfig>) {
    this.config = {
      polyMarketFee: POLYMARKET_FEE_RATE,
      gasPriceGwei: 20,
      ethPriceUsd: USD_PER_ETH,
      maxSlippagePercent: 0.5,
      minProfitPercent: 0.5,
      kellyFraction: 0.25,
      ...config,
    };
  }

  /**
   * Calculate comprehensive profit breakdown for an arbitrage opportunity
   */
  calculateProfit(opportunity: ArbitrageOpportunity): ProfitCalculation {
    const grossProfit = this.calculateGrossProfit(opportunity);
    const fees = this.calculateFees(opportunity);
    const netProfit = grossProfit - fees.totalFees;
    const roi = opportunity.totalInvestment > 0 
      ? (netProfit / Number(opportunity.totalInvestment)) * 100 
      : 0;

    // Calculate expected value
    const ev = this.calculateExpectedValue(opportunity, netProfit);

    // Calculate Sharpe ratio approximation
    const sharpeRatio = this.calculateSharpeRatio(netProfit, opportunity.riskScore);

    return {
      grossProfit,
      fees,
      netProfit,
      roi,
      annualizedRoi: this.annualizeRoi(roi, opportunity.timeToExpiry),
      ev,
      sharpeRatio,
    };
  }

  /**
   * Calculate gross profit before fees
   */
  private calculateGrossProfit(opportunity: ArbitrageOpportunity): number {
    return opportunity.legs.reduce((total, leg) => {
      const legProfit = Number(leg.amount) * leg.expectedReturn;
      return total + legProfit;
    }, 0);
  }

  /**
   * Calculate all fees associated with the trade
   */
  calculateFees(opportunity: ArbitrageOpportunity): FeeBreakdown {
    // Polymarket trading fee (2% per leg)
    const totalVolume = opportunity.legs.reduce(
      (sum, leg) => sum + Number(leg.amount),
      0
    );
    const polyMarketFee = totalVolume * this.config.polyMarketFee;

    // Gas calculation
    const gasEstimate = this.estimateGas(opportunity.legs.length);
    const gasPriceWei = BigInt(Math.floor(this.config.gasPriceGwei * 1e9));
    const gasCostWei = gasEstimate * gasPriceWei;
    const gasCostUsd = Number(gasCostWei) * 1e-18 * this.config.ethPriceUsd;

    return {
      polymarketFee: polyMarketFee,
      gasCostWei,
      gasCostUsd,
      totalFees: polyMarketFee + gasCostUsd * 1e6, // Convert to USDC units
    };
  }

  /**
   * Estimate gas cost for transaction
   */
  estimateGas(numLegs: number): bigint {
    const gasPerLeg = GAS_PER_SWAP + GAS_PER_APPROVAL;
    const totalGas = BASE_GAS_OVERHEAD + gasPerLeg * numLegs;
    return BigInt(totalGas);
  }

  /**
   * Update gas price dynamically
   */
  updateGasPrice(gasPriceGwei: number): void {
    this.config.gasPriceGwei = gasPriceGwei;
  }

  /**
   * Calculate position size based on edge and risk
   */
  calculateOptimalPositionSize(
    edge: number,
    risk: number,
    market: Market,
    config: PositionSizingConfig
  ): bigint {
    // Kelly Criterion calculation if enabled
    if (config.kellyCriterion) {
      return this.calculateKellyPositionSize(edge, risk, config);
    }

    // Fixed fractional sizing
    return this.calculateFixedFractionalSize(edge, risk, config, market);
  }

  /**
   * Calculate position using Kelly Criterion
   * f* = (bp - q) / b
   * where b = odds received, p = probability of win, q = probability of loss
   */
  private calculateKellyPositionSize(
    edge: number,
    risk: number,
    config: PositionSizingConfig
  ): bigint {
    // Convert edge to probability
    const p = Math.min(0.99, 0.5 + edge / 200); // Edge in percent -> probability
    const q = 1 - p;

    // Odds (simplified, edge-based)
    const b = edge / 100; // Decimal odds

    // Full Kelly
    const fullKelly = (b * p - q) / b;

    // Apply Kelly fraction for safety
    const fractionalKelly = fullKelly * config.kellyFraction;

    // Cap at max position size
    const maxPosition = Number(config.maxPositionSize);
    const position = Math.min(
      maxPosition,
      Math.max(Number(config.minPositionSize), maxPosition * fractionalKelly)
    );

    return BigInt(Math.floor(position));
  }

  /**
   * Calculate fixed fractional position size
   */
  private calculateFixedFractionalSize(
    edge: number,
    risk: number,
    config: PositionSizingConfig,
    market: Market
  ): bigint {
    // Base allocation on risk-adjusted edge
    const riskScore = risk / 100;
    const riskAdjuster = 1 - riskScore * config.riskFactorMultiplier;

    // Calculate max position based on daily exposure limit
    const maxFromExposure = config.maxDailyExposure * BigInt(Math.floor(edge / 2));

    // Consider market liquidity
    const liquidityFactor = Math.min(1, Number(market.liquidity) / 1e12);
    const maxFromLiquidity = Number(config.maxPositionSize) * liquidityFactor;

    // Take minimum of all constraints
    const position = Math.min(
      Number(config.maxPositionSize),
      Number(maxFromExposure),
      maxFromLiquidity,
      Number(config.maxDailyExposure) * riskAdjuster
    );

    // Ensure minimum size
    return BigInt(Math.max(Number(config.minPositionSize), Math.floor(position)));
  }

  /**
   * Calculate expected value of trade
   * EV = Σ(P(x) * V(x))
   */
  calculateExpectedValue(opportunity: ArbitrageOpportunity, netProfit: number): number {
    const probabilityOfSuccess = opportunity.confidenceScore / 100;
    const probabilityOfFailure = 1 - probabilityOfSuccess;

    // Expected value calculation
    const successValue = netProfit;
    const failureValue = -Number(opportunity.totalInvestment) * 0.1; // Assume 10% loss on failure

    return probabilityOfSuccess * successValue + probabilityOfFailure * failureValue;
  }

  /**
   * Calculate Sharpe-like ratio (return / risk)
   */
  private calculateSharpeRatio(netProfit: number, riskScore: number): number {
    if (riskScore === 0) return netProfit > 0 ? 999 : 0;
    return netProfit / (riskScore / 100);
  }

  /**
   * Annualize ROI based on time to expiry
   */
  private annualizeRoi(roi: number, timeToExpirySeconds: number): number {
    if (timeToExpirySeconds <= 0) return roi;

    const secondsInYear = 365.25 * 24 * 3600;
    const periodsInYear = secondsInYear / timeToExpirySeconds;

    return roi * periodsInYear;
  }

  /**
   * Calculate slippage-adjusted price
   */
  applySlippage(price: number, direction: 'buy' | 'sell', slippageBps: number): number {
    const slippageFactor = slippageBps / 10000;

    if (direction === 'buy') {
      // Buy at higher price (worse)
      return price * (1 + slippageFactor);
    } else {
      // Sell at lower price (worse)
      return price * (1 - slippageFactor);
    }
  }

  /**
   * Calculate break-even price levels
   */
  calculateBreakEven(
    entryPrice: number,
    position: 'long' | 'short',
    fees: FeeBreakdown
  ): { priceForProfit: number; priceForLoss: number } {
    const feePercent = fees.totalFees / (entryPrice * 1e6);

    if (position === 'long') {
      return {
        priceForProfit: entryPrice * (1 + feePercent),
        priceForLoss: entryPrice * (1 - feePercent),
      };
    } else {
      return {
        priceForProfit: entryPrice * (1 - feePercent),
        priceForLoss: entryPrice * (1 + feePercent),
      };
    }
  }

  /**
   * Calculate implied probability from market price
   */
  calculateImpliedProbability(price: number, includeFees: boolean = true): number {
    // Direct price = implied probability in binary markets
    let probability = price;

    if (includeFees) {
      // Adjust for maker/taker fees
      // Buying YES: pay more, so probability is higher
      // Selling YES: receive less, so probability is lower
      const feeAdjustment = this.config.polyMarketFee * 0.5;
      probability = probability * (1 - feeAdjustment);
    }

    return Math.max(0, Math.min(1, probability));
  }

  /**
   * Calculate the market inefficiency score
   * Higher = more opportunity for arbitrage
   */
  calculateInefficiency(asks: OrderBookLevel[], bids: OrderBookLevel[]): number {
    if (asks.length === 0 || bids.length === 0) return 0;

    const bestAsk = asks[0].price;
    const bestBid = bids[0].price;

    if (bestAsk <= bestBid) {
      return (bestBid - bestAsk) / bestAsk; // Pure arbitrage
    }

    // Calculate bid-ask spread
    const spread = bestAsk - bestBid;
    const midpoint = (bestAsk + bestBid) / 2;

    return spread / midpoint;
  }

  /**
   * Calculate optimal allocation across multiple opportunities
   * Uses portfolio optimization
   */
  optimizePortfolio(
    opportunities: ArbitrageOpportunity[],
    totalCapital: bigint,
    config: PositionSizingConfig
  ): Map<string, bigint> {
    const allocations = new Map<string, bigint>();

    // Sort by risk-adjusted return
    const scored = opportunities.map((opp) => ({
      ...opp,
      score: this.scoreOpportunity(opp),
    }));

    scored.sort((a, b) => b.score - a.score);

    let remainingCapital = totalCapital;

    for (const opp of scored) {
      if (remainingCapital <= 0) break;

      const maxForThis = this.calculateOptimalPositionSize(
        opp.expectedProfitPercent,
        opp.riskScore,
        // Mock market for sizing
        { liquidity: opp.totalInvestment * BigInt(2) } as Market,
        config
      );

      const allocation = maxForThis < remainingCapital ? maxForThis : remainingCapital;
      allocations.set(opp.id, allocation);

      remainingCapital -= allocation;
    }

    return allocations;
  }

  /**
   * Score an opportunity for portfolio ranking
   */
  private scoreOpportunity(opp: ArbitrageOpportunity): number {
    const profitScore = opp.expectedProfitPercent;
    const confidenceScore = opp.confidenceScore;
    const riskPenalty = opp.riskScore * 0.5;

    return profitScore * 0.4 + confidenceScore * 0.4 - riskPenalty * 0.2;
  }

  /**
   * Calculate the potential profit from a cross-market arb
   */
  calculateCrossMarketProfit(
    marketABuyPrice: number,
    marketBSellPrice: number,
    size: bigint
  ): { grossProfit: number; fees: number; netProfit: number } {
    const sizeNum = Number(size);

    // Gross profit
    const grossProfit = (marketBSellPrice - marketABuyPrice) * sizeNum;

    // Fees on both sides
    const feeLeg1 = sizeNum * marketABuyPrice * this.config.polyMarketFee;
    const feeLeg2 = sizeNum * marketBSellPrice * this.config.polyMarketFee;
    const totalFees = feeLeg1 + feeLeg2;

    return {
      grossProfit,
      fees: totalFees,
      netProfit: grossProfit - totalFees,
    };
  }

  /**
   * Calculate required capital for an opportunity
   */
  calculateRequiredCapital(opportunity: ArbitrageOpportunity): bigint {
    return opportunity.legs.reduce((total, leg) => {
      // Add cushion for fees and slippage
      const cushion = leg.amount / BigInt(20); // 5% cushion
      return total + leg.amount + cushion;
    }, BigInt(0));
  }

  /**
   * Update ETH price for accurate gas cost calculation
   */
  updateEthPrice(priceUsd: number): void {
    this.config.ethPriceUsd = priceUsd;
  }

  /**
   * Get current calculator configuration
   */
  getConfig(): CalculatorConfig {
    return { ...this.config };
  }

  /**
   * Validate if a trade is economically viable
   */
  isViable(
    opportunity: ArbitrageOpportunity,
    minProfitUsd: number = 10
  ): { viable: boolean; reason?: string } {
    const calculation = this.calculateProfit(opportunity);

    if (calculation.netProfit < minProfitUsd) {
      return {
        viable: false,
        reason: `Net profit ($${calculation.netProfit.toFixed(2)}) below minimum ($${minProfitUsd})`,
      };
    }

    if (calculation.roi < this.config.minProfitPercent) {
      return {
        viable: false,
        reason: `ROI (${calculation.roi.toFixed(2)}%) below threshold (${this.config.minProfitPercent}%)`,
      };
    }

    if (calculation.ev <= 0) {
      return {
        viable: false,
        reason: 'Expected value is negative or zero',
      };
    }

    return { viable: true };
  }
}

// Order book level type for calculations
interface OrderBookLevel {
  price: number;
  size: bigint;
  total: bigint;
}

export default ArbitrageCalculator;
