/**
 * Arbitrage Detection Engine - Type Definitions
 * For Polymarket Crypto Prediction Markets (BTC/ETH/SOL 15-min)
 */

export type AssetSymbol = 'BTC' | 'ETH' | 'SOL';
export type TimeFrame = '5m' | '15m' | '1h' | '4h' | '1d';
export type Outcome = 'YES' | 'NO';
export type MarketStatus = 'ACTIVE' | 'CLOSED' | 'RESOLVED' | 'PAUSED';
export type TradeStatus = 'PENDING' | 'EXECUTING' | 'PARTIAL_FILL' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type ArbitrageType = 'CROSS_MARKET' | 'SAME_EVENT' | 'TIME_BASED' | 'CORRELATION';

export interface Market {
  id: string;
  conditionId: string;
  question: string;
  outcomeTokenId: string;
  asset: AssetSymbol;
  timeFrame: TimeFrame;
  strikePrice?: number;
  resolutionTime: Date;
  status: MarketStatus;
  volume24h: bigint;
  liquidity: bigint;
  yesPrice: number; // 0-1, current YES token price
  noPrice: number;  // 0-1, current NO token price
  spread: number;
  lastUpdated: Date;
  oracleSource: string;
}

export interface PriceSnapshot {
  marketId: string;
  yesPrice: number;
  noPrice: number;
  impliedProbability: number;
  timestamp: Date;
  blockNumber: number;
}

export interface OpportunityLeg {
  marketId: string;
  outcome: Outcome;
  price: number;
  amount: bigint; // In token units (18 decimals)
  expectedReturn: number;
  executionPriority: number;
}

export interface ArbitrageOpportunity {
  id: string;
  type: ArbitrageType;
  legs: OpportunityLeg[];
  totalInvestment: bigint;
  expectedNetProfit: number;
  expectedProfitPercent: number;
  roiPercent: number;
  riskScore: number; // 0-100
  riskLevel: RiskLevel;
  confidenceScore: number; // 0-100
  timeToExpiry: number; // seconds
  detectedAt: Date;
  expiresAt: Date;
  gasEstimate: bigint;
  fees: FeeBreakdown;
  slippageEstimate: number;
  status: 'DETECTED' | 'VALIDATED' | 'EXECUTING' | 'EXECUTED' | 'EXPIRED' | 'FAILED';
  relatedMarkets: string[];
  correlationCoefficient?: number;
}

export interface FeeBreakdown {
  polymarketFee: number; // 2% standard
  gasCostWei: bigint;
  gasCostUsd: number;
  totalFees: number;
}

export interface RiskAssessment {
  riskLevel: RiskLevel;
  riskScore: number;
  slippageRisk: number;
  timingRisk: number;
  liquidityRisk: number;
  executionRisk: number;
  factors: RiskFactor[];
  mitigationSuggestions: string[];
}

export interface RiskFactor {
  name: string;
  score: number; // 0-100
  weight: number;
  description: string;
}

export interface TradeExecution {
  id: string;
  opportunityId: string;
  legs: TradeLeg[];
  status: TradeStatus;
  totalGasUsed: bigint;
  actualSlippage: number;
  netProfit: number;
  executedAt?: Date;
  completedAt?: Date;
  error?: ExecutionError;
  txHashes: string[];
}

export interface TradeLeg {
  marketId: string;
  outcome: Outcome;
  price: number;
  filledAmount: bigint;
  targetAmount: bigint;
  status: TradeStatus;
  txHash?: string;
  executeAt?: Date;
}

export interface ExecutionError {
  code: string;
  message: string;
  recoverable: boolean;
  suggestedAction: RecoveryAction;
}

export type RecoveryAction = 
  | 'RETRY_IMMEDIATE'
  | 'RETRY_DELAYED'
  | 'ADJUST_SIZE'
  | 'INCREASE_GAS'
  | 'ABORT';

export interface PositionSizingConfig {
  minPositionSize: bigint;
  maxPositionSize: bigint;
  maxExposurePerMarket: number;
  maxDailyExposure: bigint;
  riskFactorMultiplier: number;
  kellyCriterion: boolean;
  kellyFraction: number;
}

export interface MarketCorrelation {
  marketA: string;
  marketB: string;
  correlation: number; // -1 to 1
  timeWindow: TimeFrame;
  sampleSize: number;
  confidence: number;
}

export interface EngineConfig {
  minProfitThreshold: number; // Minimum profit % to consider
  maxRiskScore: number;
  scanIntervalMs: number;
  executionTimeoutMs: number;
  maxConcurrentScans: number;
  maxPositionsPerMarket: number;
  gasPriceLimit: bigint;
  slippageTolerance: number;
  feeStructure: {
    polymarket: number;
    fixedFee: number;
  };
  positionSizing: PositionSizingConfig;
  assets: AssetSymbol[];
  timeFrames: TimeFrame[];
}

export interface ScanResult {
  opportunities: ArbitrageOpportunity[];
  marketsScanned: number;
  scanDurationMs: number;
  timestamp: Date;
}

export interface ProfitCalculation {
  grossProfit: number;
  fees: FeeBreakdown;
  netProfit: number;
  roi: number;
  annualizedRoi: number;
  ev: number; // Expected value
  sharpeRatio: number;
}

export interface TimeArbitrageWindow {
  startTime: Date;
  endTime: Date;
  earlyEntryPrice: number;
  lateEntryExpected: number;
  liquidityProfile: 'RISING' | 'FALLING' | 'STABLE';
}

// Event-based types for same-event arbitrage
export interface EventGroup {
  eventId: string;
  markets: Market[];
  outcomesInScope: Outcome[];
  totalProbabilitySum: number;
}

// Web3 types
export interface TransactionRequest {
  to: string;
  data: string;
  value: bigint;
  gasLimit: bigint;
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
}

export interface TransactionReceipt {
  hash: string;
  status: boolean;
  gasUsed: bigint;
  effectiveGasPrice: bigint;
  blockNumber: number;
  logs: unknown[];
}
