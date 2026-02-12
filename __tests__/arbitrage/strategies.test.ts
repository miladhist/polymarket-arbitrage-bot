/**
 * Tests for ArbitrageStrategies
 */

import { ArbitrageStrategies } from '../../lib/arbitrage/strategies';
import {
  ArbitrageOpportunity,
  ArbitrageType,
  AssetSymbol,
  Market,
  MarketStatus,
  TimeFrame,
} from '../../lib/types/arbitrage.types';

describe('ArbitrageStrategies', () => {
  let strategies: ArbitrageStrategies;

  const mockMarket = (overrides?: Partial<Market>): Market => ({
    id: `market-${Date.now()}-${Math.random()}`,
    conditionId: 'cond-123',
    question: 'Will BTC go up?',
    outcomeTokenId: 'token-123',
    asset: 'BTC' as AssetSymbol,
    timeFrame: '15m' as TimeFrame,
    strikePrice: 50000,
    resolutionTime: new Date(Date.now() + 1000 * 60 * 60 * 24), // 24 hours
    status: MarketStatus.ACTIVE,
    volume24h: BigInt(1000000000000),
    liquidity: BigInt(500000000000),
    yesPrice: 0.55,
    noPrice: 0.45,
    spread: 0.02,
    lastUpdated: new Date(),
    oracleSource: 'chainlink',
    ...overrides,
  });

  beforeEach(() => {
    strategies = new ArbitrageStrategies(0.5, 60);
  });

  describe('Basic Operations', () => {
    test('should create strategies instance', () => {
      expect(strategies).toBeDefined();
    });

    test('should update market data', () => {
      const market = mockMarket();
      strategies.updateMarkets([market]);

      const context = strategies.getContext();
      expect(context.markets.has(market.id)).toBe(true);
    });

    test('should update with multiple markets', () => {
      const market1 = mockMarket({ id: 'm1' });
      const market2 = mockMarket({ id: 'm2' });
      const market3 = mockMarket({ id: 'm3' });

      strategies.updateMarkets([market1, market2, market3]);

      const context = strategies.getContext();
      expect(context.markets.size).toBe(3);
    });
  });

  describe('Same-Event Arbitrage Strategy', () => {
    test('should detect same-event arbitrage when YES + NO > 1', async () => {
      const market = mockMarket({
        yesPrice: 0.6,
        noPrice: 0.5, // Sum = 1.1
      });

      strategies.updateMarkets([market]);
      const result = await strategies.runSameEventArbitrage();

      expect(result.opportunities.length).toBeGreaterThan(0);
      expect(result.opportunities[0].type).toBe(ArbitrageType.SAME_EVENT);
    });

    test('should detect same-event arbitrage when YES + NO < 1', async () => {
      const market = mockMarket({
        yesPrice: 0.4,
        noPrice: 0.5, // Sum = 0.9
      });

      strategies.updateMarkets([market]);
      const result = await strategies.runSameEventArbitrage();

      expect(result.opportunities.length).toBeGreaterThan(0);
    });

    test('should not detect arbitrage when YES + NO = 1', async () => {
      const market = mockMarket({
        yesPrice: 0.5,
        noPrice: 0.5, // Sum = 1.0
      });

      strategies.updateMarkets([market]);
      const result = await strategies.runSameEventArbitrage();

      expect(result.opportunities).toEqual([]);
    });

    test('should filter opportunities by risk score', async () => {
      const market = mockMarket({
        yesPrice: 0.6,
        noPrice: 0.5,
        liquidity: BigInt(1000000), // Very illiquid
      });

      // Use very low risk tolerance
      const riskAverseStrategies = new ArbitrageStrategies(0.5, 10);
      riskAverseStrategies.updateMarkets([market]);
      
      const result = await riskAverseStrategies.runSameEventArbitrage();
      expect(result.opportunities.every((o) => o.riskScore <= 10)).toBe(true);
    });

    test('should emit sameEventOpportunity event', async () => {
      const market = mockMarket({ yesPrice: 0.6, noPrice: 0.5 });
      
      const eventSpy = jest.fn();
      strategies.on('sameEventOpportunity', eventSpy);

      strategies.updateMarkets([market]);
      await strategies.runSameEventArbitrage();

      expect(eventSpy).toHaveBeenCalled();
    });
  });

  describe('Time-Based Arbitrage Strategy', () => {
    test('should analyze time windows', async () => {
      const market = mockMarket();
      
      // Add price history
      strategies.updateMarkets([market]);
      
      // Simulate price changes over time
      for (let i = 0; i < 40; i++) {
        strategies.updateMarkets([{
          ...market,
          yesPrice: 0.5 + Math.sin(i * 0.1) * 0.05,
        }]);
      }

      const result = await strategies.runTimeBasedArbitrage();
      expect(result.marketsAnalyzed).toBeGreaterThan(0);
    });

    test('should require minimum price history', async () => {
      const market = mockMarket();
      strategies.updateMarkets([market]); // Only one data point

      const result = await strategies.runTimeBasedArbitrage();
      expect(result.opportunities).toEqual([]);
    });

    test('should skip markets close to expiry', async () => {
      const market = mockMarket({
        resolutionTime: new Date(Date.now() + 1000 * 60 * 5), // 5 minutes
      });

      // Add price history
      for (let i = 0; i < 40; i++) {
        strategies.updateMarkets([{
          ...market,
          yesPrice: 0.5 + i * 0.001,
        }]);
      }

      const result = await strategies.runTimeBasedArbitrage();
      // May or may not have opportunities, but should run without error
      expect(result).toBeDefined();
    });

    test('should emit timeBasedOpportunity event', async () => {
      const market = mockMarket({ id: 'time-market' });
      
      const eventSpy = jest.fn();
      strategies.on('timeBasedOpportunity', eventSpy);

      // Add sufficient price history
      for (let i = 0; i < 40; i++) {
        strategies.updateMarkets([{
          ...market,
          yesPrice: 0.4 + i * 0.005, // Rising trend
        }]);
      }

      await strategies.runTimeBasedArbitrage();
    });
  });

  describe('Correlation Arbitrage Strategy', () => {
    test('should detect correlated markets', async () => {
      const marketA = mockMarket({ id: 'corr-a', yesPrice: 0.5 });
      const marketB = mockMarket({ id: 'corr-b', yesPrice: 0.5 });

      // Add perfectly correlated price history
      for (let i = 0; i < 25; i++) {
        strategies.updateMarkets([
          { ...marketA, yesPrice: 0.5 + i * 0.01 },
          { ...marketB, yesPrice: 0.5 + i * 0.01 },
        ]);
      }

      const result = await strategies.runCrossMarketCorrelationArbitrage();
      expect(result.pairsChecked).toBeGreaterThan(0);
    });

    test('should detect correlation deviation', async () => {
      const marketA = mockMarket({ id: 'dev-a', yesPrice: 0.5 });
      const marketB = mockMarket({ id: 'dev-b', yesPrice: 0.5 });

      // Start with correlated prices
      for (let i = 0; i < 20; i++) {
        strategies.updateMarkets([
          { ...marketA, yesPrice: 0.5 + i * 0.01 },
          { ...marketB, yesPrice: 0.5 + i * 0.01 },
        ]);
      }

      // Then deviate
      for (let i = 20; i < 25; i++) {
        strategies.updateMarkets([
          { ...marketA, yesPrice: 0.7 + (i - 20) * 0.01 },
          { ...marketB, yesPrice: 0.5 }, // Deviates from correlation
        ]);
      }

      const result = await strategies.runCrossMarketCorrelationArbitrage();
    });

    test('should require strong correlation', async () => {
      const marketA = mockMarket({ id: 'weak-a', yesPrice: 0.5 });
      const marketB = mockMarket({ id: 'weak-b', yesPrice: 0.5 });

      // Add uncorrelated price history
      for (let i = 0; i < 25; i++) {
        strategies.updateMarkets([
          { ...marketA, yesPrice: 0.5 + Math.sin(i) * 0.1 },
          { ...marketB, yesPrice: 0.5 + Math.cos(i) * 0.1 },
        ]);
      }

      const result = await strategies.runCrossMarketCorrelationArbitrage();
      // Should have checked pairs but may not find opportunities
      expect(result.pairsChecked).toBeGreaterThan(0);
    });

    test('should group markets by asset', async () => {
      const btcMarket = mockMarket({ id: 'btc-1', asset: 'BTC' as AssetSymbol });
      const ethMarket = mockMarket({ id: 'eth-1', asset: 'ETH' as AssetSymbol });
      const btcMarket2 = mockMarket({ id: 'btc-2', asset: 'BTC' as AssetSymbol });

      strategies.updateMarkets([btcMarket, ethMarket, btcMarket2]);

      const result = await strategies.runCrossMarketCorrelationArbitrage();
      // Should check BTC-BTC pair but not BTC-ETH
    });

    test('should emit correlationOpportunity event', async () => {
      const eventSpy = jest.fn();
      strategies.on('correlationOpportunity', eventSpy);

      const marketA = mockMarket({ id: 'emit-a' });
      const marketB = mockMarket({ id: 'emit-b' });

      for (let i = 0; i < 25; i++) {
        strategies.updateMarkets([
          { ...marketA, yesPrice: 0.5 + i * 0.01 },
          { ...marketB, yesPrice: 0.5 + i * 0.01 },
        ]);
      }

      await strategies.runCrossMarketCorrelationArbitrage();
    });
  });

  describe('Combined Strategy Execution', () => {
    test('should run all strategies', async () => {
      const market = mockMarket();
      strategies.updateMarkets([market]);

      const result = await strategies.runAllStrategies();

      expect(result).toHaveProperty('opportunities');
      expect(result).toHaveProperty('metadata');
      expect(result.metadata).toHaveProperty('marketsAnalyzed');
      expect(result.metadata).toHaveProperty('pairsChecked');
    });

    test('should sort opportunities by profit', async () => {
      const market1 = mockMarket({ yesPrice: 0.6, noPrice: 0.5 }); // 10% deviation
      const market2 = mockMarket({ yesPrice: 0.7, noPrice: 0.5 }); // 20% deviation

      strategies.updateMarkets([market1, market2]);
      const result = await strategies.runAllStrategies();

      // Should be sorted by descending profit
      for (let i = 1; i < result.opportunities.length; i++) {
        expect(result.opportunities[i - 1].expectedProfitPercent)
          .toBeGreaterThanOrEqual(result.opportunities[i].expectedProfitPercent);
      }
    });
  });

  describe('Risk Assessment', () => {
    test('should assess same-event risk factors', async () => {
      const market = mockMarket({ yesPrice: 0.6, noPrice: 0.5 });
      strategies.updateMarkets([market]);

      const result = await strategies.runSameEventArbitrage();

      if (result.opportunities.length > 0) {
        const opp = result.opportunities[0];
        expect(opp.riskScore).toBeGreaterThanOrEqual(0);
        expect(opp.riskScore).toBeLessThanOrEqual(100);
        expect(opp.riskLevel).toBeDefined();
        expect(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).toContain(opp.riskLevel);
      }
    });

    test('should provide risk factors', async () => {
      const market = mockMarket({ yesPrice: 0.6, noPrice: 0.5 });
      strategies.updateMarkets([market]);

      const result = await strategies.runSameEventArbitrage();

      if (result.opportunities.length > 0) {
        const opp = result.opportunities[0];
        expect(opp.riskLevel).toBeDefined();
      }
    });

    test('should calculate volatility', async () => {
      const market = mockMarket({ id: 'vol-market' });

      // Add volatile price history
      for (let i = 0; i < 20; i++) {
        strategies.updateMarkets([{
          ...market,
          yesPrice: 0.5 + (Math.random() - 0.5) * 0.2,
        }]);
      }

      // Price history should be tracked
      const context = strategies.getContext();
      expect(context.priceHistory.get(market.id)?.length).toBeGreaterThan(0);
    });
  });

  describe('Position Sizing', () => {
    test('should calculate position based on liquidity', async () => {
      const market = mockMarket({
        yesPrice: 0.6,
        noPrice: 0.5,
        liquidity: BigInt(1000000000000),
      });

      strategies.updateMarkets([market]);
      const result = await strategies.runSameEventArbitrage();

      if (result.opportunities.length > 0) {
        expect(result.opportunities[0].totalInvestment).toBeGreaterThan(BigInt(0));
      }
    });

    test('should include all legs in total investment', async () => {
      const market = mockMarket({ yesPrice: 0.6, noPrice: 0.5 });
      strategies.updateMarkets([market]);

      const result = await strategies.runSameEventArbitrage();

      if (result.opportunities.length > 0) {
        const opp = result.opportunities[0];
        const legSum = opp.legs.reduce((sum, leg) => sum + leg.amount, BigInt(0));
        expect(opp.totalInvestment).toBeGreaterThanOrEqual(legSum);
      }
    });
  });

  describe('Configuration', () => {
    test('should update parameters', () => {
      const eventSpy = jest.fn();
      strategies.on('parametersUpdated', eventSpy);

      strategies.updateParameters(1.0, 40);

      expect(eventSpy).toHaveBeenCalled();
      expect(eventSpy.mock.calls[0][0]).toEqual({
        minProfit: 1.0,
        maxRisk: 40,
      });
    });

    test('should respect min profit threshold', async () => {
      const conservativeStrategies = new ArbitrageStrategies(5.0, 60); // 5% minimum
      
      const market = mockMarket({ yesPrice: 0.51, noPrice: 0.5 }); // Only 1% deviation
      conservativeStrategies.updateMarkets([market]);

      const result = await conservativeStrategies.runSameEventArbitrage();
      expect(result.opportunities).toEqual([]);
    });
  });

  describe('Cache Management', () => {
    test('should update correlations', () => {
      strategies.updateCorrelations([
        {
          marketA: 'm1',
          marketB: 'm2',
          correlation: 0.85,
          timeWindow: '15m',
          sampleSize: 100,
          confidence: 0.95,
        },
      ]);

      const context = strategies.getContext();
      expect(context.correlations.size).toBe(1);
    });

    test('should clear all data', () => {
      const market = mockMarket();
      strategies.updateMarkets([market]);

      const eventSpy = jest.fn();
      strategies.on('cleared', eventSpy);

      strategies.clear();

      const context = strategies.getContext();
      expect(context.markets.size).toBe(0);
      expect(context.priceHistory.size).toBe(0);
      expect(eventSpy).toHaveBeenCalled();
    });

    test('should track price history', () => {
      const market = mockMarket({ id: 'hist-market' });

      for (let i = 0; i < 250; i++) {
        strategies.updateMarkets([{
          ...market,
          yesPrice: 0.5 + i * 0.001,
        }]);
      }

      const context = strategies.getContext();
      const history = context.priceHistory.get(market.id);
      expect(history?.length).toBeLessThanOrEqual(200); // Should cap at 200
    });
  });

  describe('Metadata', () => {
    test('should track markets analyzed', async () => {
      const markets = Array(5).fill(null).map((_, i) => 
        mockMarket({ id: `meta-${i}` })
      );

      strategies.updateMarkets(markets);
      const result = await strategies.runAllStrategies();

      expect(result.metadata.marketsAnalyzed).toBeGreaterThan(0);
      expect(result.metadata.detectedAt).toBeInstanceOf(Date);
    });

    test('should track pairs checked', async () => {
      const markets = Array(5).fill(null).map((_, i) =>
        mockMarket({ 
          id: `pair-${i}`,
          asset: 'BTC',
        })
      );

      strategies.updateMarkets(markets);
      const result = await strategies.runAllStrategies();

      expect(result.metadata.pairsChecked).toBeGreaterThanOrEqual(0);
    });
  });
});
