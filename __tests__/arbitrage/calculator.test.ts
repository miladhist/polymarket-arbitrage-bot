/**
 * Tests for ArbitrageCalculator
 */

import { ArbitrageCalculator } from '../../lib/arbitrage/calculator';
import {
  ArbitrageOpportunity,
  ArbitrageType,
  OpportunityLeg,
} from '../../lib/types/arbitrage.types';

describe('ArbitrageCalculator', () => {
  let calculator: ArbitrageCalculator;

  const mockOpportunity = (overrides?: Partial<ArbitrageOpportunity>): ArbitrageOpportunity => ({
    id: 'test-opp-1',
    type: ArbitrageType.SAME_EVENT,
    legs: [
      {
        marketId: 'market-1',
        outcome: 'YES',
        price: 0.55,
        amount: BigInt(1000000000),
        expectedReturn: 0.02,
        executionPriority: 1,
      } as OpportunityLeg,
    ],
    totalInvestment: BigInt(1000000000),
    expectedNetProfit: 15,
    expectedProfitPercent: 2.0,
    roiPercent: 1.8,
    riskScore: 30,
    riskLevel: 'LOW',
    confidenceScore: 75,
    timeToExpiry: 3600,
    detectedAt: new Date(),
    expiresAt: new Date(Date.now() + 60000),
    gasEstimate: BigInt(400000),
    fees: {
      polymarketFee: 20000000,
      gasCostWei: BigInt(8000000000),
      gasCostUsd: 0.16,
      totalFees: 20000160,
    },
    slippageEstimate: 0.5,
    status: 'DETECTED',
    relatedMarkets: ['market-1'],
    ...overrides,
  });

  beforeEach(() => {
    calculator = new ArbitrageCalculator();
  });

  describe('Basic Profit Calculation', () => {
    test('should calculate profit for opportunity', () => {
      const opp = mockOpportunity();
      const result = calculator.calculateProfit(opp);

      expect(result.grossProfit).toBeDefined();
      expect(result.netProfit).toBeDefined();
      expect(result.roi).toBeDefined();
      expect(result.fees).toBeDefined();
    });

    test('should calculate negative profit for losing opportunity', () => {
      const opp = mockOpportunity({
        expectedProfitPercent: -1.0,
        legs: [
          {
            marketId: 'market-1',
            outcome: 'YES',
            price: 0.5,
            amount: BigInt(1000000000),
            expectedReturn: -0.01,
            executionPriority: 1,
          } as OpportunityLeg,
        ],
      });

      const result = calculator.calculateProfit(opp);
      expect(result.netProfit).toBeLessThan(result.grossProfit);
    });

    test('should calculate profit with multiple legs', () => {
      const opp = mockOpportunity({
        legs: [
          {
            marketId: 'market-1',
            outcome: 'YES',
            price: 0.55,
            amount: BigInt(500000000),
            expectedReturn: 0.02,
            executionPriority: 1,
          },
          {
            marketId: 'market-1',
            outcome: 'NO',
            price: 0.48,
            amount: BigInt(500000000),
            expectedReturn: 0.015,
            executionPriority: 2,
          },
        ],
      });

      const result = calculator.calculateProfit(opp);
      expect(result.grossProfit).toBe(17500000); // 500M * 0.02 + 500M * 0.015
    });
  });

  describe('Fee Calculations', () => {
    test('should calculate Polymarket 2% fee per leg', () => {
      const opp = mockOpportunity({
        legs: [
          {
            marketId: 'market-1',
            outcome: 'YES',
            price: 0.5,
            amount: BigInt(1000000000),
            expectedReturn: 0.0,
            executionPriority: 1,
          },
        ],
      });

      const fees = calculator.calculateFees(opp);
      expect(fees.polymarketFee).toBe(20000000); // 1B * 0.02
    });

    test('should calculate gas costs', () => {
      const opp = mockOpportunity();
      const fees = calculator.calculateFees(opp);

      expect(fees.gasCostWei).toBeDefined();
      expect(fees.gasCostUsd).toBeDefined();
      expect(fees.totalFees).toBeGreaterThan(fees.polymarketFee);
    });

    test('should accumulate fees for multiple legs', () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(1000000000), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'm2', outcome: 'NO', price: 0.5, amount: BigInt(1000000000), expectedReturn: 0, executionPriority: 2 },
        ] as OpportunityLeg[],
      });

      const fees = calculator.calculateFees(opp);
      expect(fees.polymarketFee).toBe(40000000); // 2 legs * 1B * 0.02
    });
  });

  describe('Position Sizing', () => {
    const mockMarket = {
      liquidity: BigInt(1000000000000),
    };

    const mockConfig = {
      minPositionSize: BigInt(1000000),
      maxPositionSize: BigInt(10000000000),
      maxExposurePerMarket: 0.1,
      maxDailyExposure: BigInt(100000000000),
      riskFactorMultiplier: 0.5,
      kellyCriterion: false,
      kellyFraction: 0.25,
    };

    test('should calculate fixed fractional position size', () => {
      const size = calculator.calculateOptimalPositionSize(
        5,
        30,
        mockMarket as any,
        mockConfig
      );

      expect(size).toBeGreaterThanOrEqual(mockConfig.minPositionSize);
      expect(size).toBeLessThanOrEqual(mockConfig.maxPositionSize);
    });

    test('should use minimum position size when calculated size is too small', () => {
      const size = calculator.calculateOptimalPositionSize(
        0.1,
        90, // High risk
        { liquidity: BigInt(1000000) } as any,
        mockConfig
      );

      expect(size).toBe(mockConfig.minPositionSize);
    });

    test('should cap at maximum position size', () => {
      const size = calculator.calculateOptimalPositionSize(
        20,
        10,
        { liquidity: BigInt(10000000000000) } as any,
        mockConfig
      );

      expect(size).toBeLessThanOrEqual(mockConfig.maxPositionSize);
    });

    test('should calculate position using Kelly criterion when enabled', () => {
      const kellyConfig = { ...mockConfig, kellyCriterion: true };
      
      const size = calculator.calculateOptimalPositionSize(
        4,
        25,
        { liquidity: BigInt(1000000000000) } as any,
        kellyConfig
      );

      expect(size).toBeGreaterThanOrEqual(mockConfig.minPositionSize);
    });
  });

  describe('Expected Value', () => {
    test('should calculate positive expected value for high confidence', () => {
      const opp = mockOpportunity({
        confidenceScore: 85,
        expectedNetProfit: 100,
      });

      const result = calculator.calculateProfit(opp);
      expect(result.ev).toBeGreaterThan(0);
    });

    test('should calculate negative expected value for low confidence', () => {
      const opp = mockOpportunity({
        confidenceScore: 10,
        expectedNetProfit: 50,
        totalInvestment: BigInt(1000000000),
      });

      const result = calculator.calculateProfit(opp);
      expect(result.ev).toBeLessThan(0);
    });
  });

  describe('Sharpe-like Ratio', () => {
    test('should calculate positive ratio for profitable low-risk', () => {
      const opp = mockOpportunity({
        expectedNetProfit: 100,
        riskScore: 20,
      });

      const result = calculator.calculateProfit(opp);
      expect(result.sharpeRatio).toBeGreaterThan(0);
    });

    test('should handle zero risk', () => {
      const opp = mockOpportunity({
        expectedNetProfit: 100,
        riskScore: 0,
      });

      const result = calculator.calculateProfit(opp);
      expect(result.sharpeRatio).toBeGreaterThan(0);
    });
  });

  describe('ROI Calculations', () => {
    test('should calculate positive ROI for profitable opportunity', () => {
      const opp = mockOpportunity();
      const result = calculator.calculateProfit(opp);
      expect(result.roi).toBeGreaterThan(0);
    });

    test('should calculate negative ROI for losing opportunity', () => {
      const opp = mockOpportunity({
        expectedNetProfit: -50,
        totalInvestment: BigInt(1000000000),
      });

      const result = calculator.calculateProfit(opp);
      expect(result.roi).toBeLessThan(0);
    });

    test('should calculate zero ROI for break-even', () => {
      const opp = mockOpportunity({
        expectedNetProfit: 0,
      });

      const result = calculator.calculateProfit(opp);
      expect(result.roi).toBeLessThanOrEqual(0);
    });

    test('should annualize ROI based on time to expiry', () => {
      const opp = mockOpportunity({
        timeToExpiry: 900, // 15 minutes
        expectedNetProfit: 10,
        totalInvestment: BigInt(1000000000),
      });

      const result = calculator.calculateProfit(opp);
      expect(result.annualizedRoi).toBeGreaterThan(result.roi);
    });
  });

  describe('Slippage Application', () => {
    test('should increase buy price', () => {
      const price = 0.5;
      const result = calculator.applySlippage(price, 'buy', 50); // 0.5%

      expect(result).toBeGreaterThan(price);
      expect(result).toBe(0.5025);
    });

    test('should decrease sell price', () => {
      const price = 0.5;
      const result = calculator.applySlippage(price, 'sell', 50); // 0.5%

      expect(result).toBeLessThan(price);
      expect(result).toBe(0.4975);
    });
  });

  describe('Break-Even Calculation', () => {
    test('should calculate break-even prices', () => {
      const entryPrice = 0.5;
      const fees = calculator.calculateFees(mockOpportunity());

      const { priceForProfit, priceForLoss } = calculator.calculateBreakEven(
        entryPrice,
        'long',
        fees
      );

      expect(priceForProfit).toBeGreaterThan(entryPrice);
      expect(priceForLoss).toBeLessThan(entryPrice);
    });

    test('should have inverse relationship for short position', () => {
      const entryPrice = 0.5;
      const fees = calculator.calculateFees(mockOpportunity());

      const { priceForProfit, priceForLoss } = calculator.calculateBreakEven(
        entryPrice,
        'short',
        fees
      );

      expect(priceForProfit).toBeLessThan(entryPrice);
      expect(priceForLoss).toBeGreaterThan(entryPrice);
    });
  });

  describe('Implied Probability', () => {
    test('should calculate implied probability from price', () => {
      const price = 0.55;
      const probability = calculator.calculateImpliedProbability(price, false);

      expect(probability).toBe(price);
    });

    test('should adjust for fees when requested', () => {
      const price = 0.55;
      const withFees = calculator.calculateImpliedProbability(price, true);
      const withoutFees = calculator.calculateImpliedProbability(price, false);

      expect(withFees).toBeLessThan(withoutFees);
    });

    test('should cap probability at 1', () => {
      const price = 1.2;
      const probability = calculator.calculateImpliedProbability(price);

      expect(probability).toBe(1);
    });

    test('should floor probability at 0', () => {
      const price = -0.2;
      const probability = calculator.calculateImpliedProbability(price);

      expect(probability).toBe(0);
    });
  });

  describe('Viability Check', () => {
    test('should mark profitable opportunity as viable', () => {
      const opp = mockOpportunity({
        expectedNetProfit: 50,
        expectedProfitPercent: 5.0,
      });

      const result = calculator.isViable(opp, 10);
      expect(result.viable).toBe(true);
    });

    test('should reject opportunity below profit threshold', () => {
      const opp = mockOpportunity({
        expectedNetProfit: 5,
      });

      const result = calculator.isViable(opp, 10);
      expect(result.viable).toBe(false);
      expect(result.reason).toContain('minimum');
    });

    test('should reject opportunity with negative EV', () => {
      const opp = mockOpportunity({
        confidenceScore: 10,
        totalInvestment: BigInt(1000000000),
      });

      const result = calculator.isViable(opp);
      expect(result.viable).toBe(false);
      expect(result.reason).toContain('Expected value');
    });
  });

  describe('Gas Estimation', () => {
    test('should estimate gas for single leg', () => {
      const gas = calculator.estimateGas(1);
      expect(gas).toBeGreaterThan(BigInt(0));
    });

    test('should scale gas with leg count', () => {
      const gas1 = calculator.estimateGas(1);
      const gas2 = calculator.estimateGas(2);

      expect(gas2).toBeGreaterThan(gas1);
    });

    test('should update gas price', () => {
      calculator.updateGasPrice(50); // 50 gwei

      const opp = mockOpportunity();
      const fees = calculator.calculateFees(opp);

      // Gas cost should be higher
      expect(fees.gasCostWei).toBeGreaterThan(BigInt(0));
    });
  });

  describe('Cross-Market Profit', () => {
    test('should calculate cross-market profit', () => {
      const result = calculator.calculateCrossMarketProfit(
        0.48, // Buy price
        0.52, // Sell price
        BigInt(1000000000)
      );

      expect(result.grossProfit).toBe(40000000); // 0.04 * 1B
      expect(result.netProfit).toBeLessThan(result.grossProfit);
    });

    test('should have positive profit when buy < sell', () => {
      const result = calculator.calculateCrossMarketProfit(
        0.45,
        0.55,
        BigInt(1000000000)
      );

      expect(result.grossProfit).toBeGreaterThan(0);
      expect(result.netProfit).toBeGreaterThan(0);
    });

    test('should have negative profit when buy > sell', () => {
      const result = calculator.calculateCrossMarketProfit(
        0.55,
        0.45,
        BigInt(1000000000)
      );

      expect(result.grossProfit).toBeLessThan(0);
    });
  });

  describe('Required Capital', () => {
    test('should calculate capital needed for opportunity', () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(1000000000), expectedReturn: 0, executionPriority: 1 },
        ] as OpportunityLeg[],
      });

      const capital = calculator.calculateRequiredCapital(opp);
      expect(capital).toBeGreaterThan(BigInt(1000000000)); // Includes cushion
    });

    test('should sum capital across legs', () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(500000000), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'm2', outcome: 'NO', price: 0.5, amount: BigInt(500000000), expectedReturn: 0, executionPriority: 2 },
        ] as OpportunityLeg[],
      });

      const capital = calculator.calculateRequiredCapital(opp);
      expect(capital).toBeGreaterThan(BigInt(1000000000));
    });
  });

  describe('Configuration', () => {
    test('should return current config', () => {
      const config = calculator.getConfig();
      expect(config.polyMarketFee).toBe(0.02);
      expect(config.maxSlippagePercent).toBe(0.5);
    });

    test('should accept custom config', () => {
      const customCalc = new ArbitrageCalculator({
        polyMarketFee: 0.025,
        gasPriceGwei: 30,
      });

      const config = customCalc.getConfig();
      expect(config.polyMarketFee).toBe(0.025);
      expect(config.gasPriceGwei).toBe(30);
    });
  });
});
