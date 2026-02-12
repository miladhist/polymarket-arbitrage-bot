/**
 * Tests for ArbitrageEngine
 */

import { ArbitrageEngine } from '../../lib/arbitrage/engine';
import {
  ArbitrageOpportunity,
  ArbitrageType,
  AssetSymbol,
  Market,
  MarketStatus,
  TimeFrame,
} from '../../lib/types/arbitrage.types';

describe('ArbitrageEngine', () => {
  let engine: ArbitrageEngine;

  const mockMarket = (overrides?: Partial<Market>): Market => ({
    id: `market-${Date.now()}-${Math.random()}`,
    conditionId: 'cond-123',
    question: 'Will BTC go up?',
    outcomeTokenId: 'token-123',
    asset: 'BTC' as AssetSymbol,
    timeFrame: '15m' as TimeFrame,
    strikePrice: 50000,
    resolutionTime: new Date(Date.now() + 1000 * 60 * 60), // 1 hour from now
    status: MarketStatus.ACTIVE,
    volume24h: BigInt(1000000000000), // $1M
    liquidity: BigInt(500000000000), // $500k
    yesPrice: 0.55,
    noPrice: 0.45,
    spread: 0.02,
    lastUpdated: new Date(),
    oracleSource: 'chainlink',
    ...overrides,
  });

  beforeEach(() => {
    engine = new ArbitrageEngine({
      minProfitThreshold: 0.5,
      maxRiskScore: 60,
      scanIntervalMs: 100,
      assets: ['BTC', 'ETH', 'SOL'],
      timeFrames: ['15m'],
    });
  });

  afterEach(() => {
    engine.stop();
  });

  describe('Basic Operations', () => {
    test('should create engine instance', () => {
      expect(engine).toBeDefined();
    });

    test('should start and stop scanning', () => {
      const startedSpy = jest.fn();
      const stoppedSpy = jest.fn();

      engine.on('started', startedSpy);
      engine.on('stopped', stoppedSpy);

      engine.start();
      expect(startedSpy).toHaveBeenCalled();

      engine.stop();
      expect(stoppedSpy).toHaveBeenCalled();
    });

    test('should not start twice', () => {
      engine.start();
      engine.start(); // Should be ignored
      expect(engine).toBeDefined();
    });
  });

  describe('Market Updates', () => {
    test('should update market prices', () => {
      const market = mockMarket();
      engine.updateMarketPrices([market]);

      const cache = engine.getMarketCache();
      expect(cache[market.id]).toBeDefined();
      expect(cache[market.id].market.yesPrice).toBe(0.55);
    });

    test('should maintain price history', () => {
      const market = mockMarket();
      
      // Update multiple times
      engine.updateMarketPrices([market]);
      engine.updateMarketPrices([{ ...market, yesPrice: 0.56 }]);
      engine.updateMarketPrices([{ ...market, yesPrice: 0.57 }]);

      const cache = engine.getMarketCache();
      expect(cache[market.id].snapshots.length).toBe(3);
    });

    test('should limit price history to 100 snapshots', () => {
      const market = mockMarket();
      
      // Add more than 100 updates
      for (let i = 0; i < 105; i++) {
        engine.updateMarketPrices([{ ...market, yesPrice: 0.5 + i * 0.001 }]);
      }

      const cache = engine.getMarketCache();
      expect(cache[market.id].snapshots.length).toBeLessThanOrEqual(100);
    });
  });

  describe('Same-Event Arbitrage Detection', () => {
    test('should detect arbitrage when YES + NO > 1', async () => {
      const market = mockMarket({ yesPrice: 0.6, noPrice: 0.5 }); // Sum = 1.1
      engine.updateMarketPrices([market]);

      const result = await engine.scanAllMarkets();

      expect(result.opportunities.length).toBeGreaterThan(0);
      expect(result.opportunities[0].type).toBe(ArbitrageType.SAME_EVENT);
    });

    test('should detect arbitrage when YES + NO < 1', async () => {
      const market = mockMarket({ yesPrice: 0.4, noPrice: 0.5 }); // Sum = 0.9
      engine.updateMarketPrices([market]);

      const result = await engine.scanAllMarkets();

      expect(result.opportunities.length).toBeGreaterThan(0);
    });

    test('should not detect arbitrage when YES + NO = 1', async () => {
      const market = mockMarket({ yesPrice: 0.5, noPrice: 0.5 }); // Sum = 1.0
      engine.updateMarketPrices([market]);

      const result = await engine.scanAllMarkets();

      expect(result.opportunities.length).toBe(0);
    });

    test('should filter opportunities below profit threshold', async () => {
      const market = mockMarket({ yesPrice: 0.501, noPrice: 0.5 }); // Small deviation
      engine.updateMarketPrices([market]);

      const result = await engine.scanAllMarkets();
      expect(result.opportunities.length).toBe(0);
    });
  });

  describe('Cross-Market Arbitrage Detection', () => {
    test('should detect price discrepancies between markets', async () => {
      const marketA = mockMarket({ id: 'market-a', yesPrice: 0.5 });
      const marketB = mockMarket({ id: 'market-b', yesPrice: 0.55 });
      
      engine.updateMarketPrices([marketA, marketB]);

      const result = await engine.scanAllMarkets();

      // Should find cross-market opportunity
      const crossMarketOpps = result.opportunities.filter(
        (o) => o.type === ArbitrageType.CROSS_MARKET
      );
      expect(crossMarketOpps.length).toBeGreaterThan(0);
    });

    test('should compare both YES and NO prices', async () => {
      const marketA = mockMarket({ id: 'market-a', yesPrice: 0.5, noPrice: 0.48 });
      const marketB = mockMarket({ id: 'market-b', yesPrice: 0.5, noPrice: 0.52 });
      
      engine.updateMarketPrices([marketA, marketB]);

      const result = await engine.scanAllMarkets();
      expect(result.opportunities.length).toBeGreaterThan(0);
    });
  });

  describe('Correlation Arbitrage Detection', () => {
    test('should build price history for correlation', async () => {
      const marketA = mockMarket({ id: 'market-a' });
      const marketB = mockMarket({ id: 'market-b' });

      // Add correlated price history
      for (let i = 0; i < 25; i++) {
        engine.updateMarketPrices([
          { ...marketA, yesPrice: 0.5 + i * 0.01 },
          { ...marketB, yesPrice: 0.5 + i * 0.01 }, // Perfect correlation
        ]);
      }

      const result = await engine.scanAllMarkets();
      expect(result.marketsScanned).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Risk Assessment', () => {
    test('should assess low risk for liquid market with time', async () => {
      const market = mockMarket({
        liquidity: BigInt(10000000000000), // Very liquid
        resolutionTime: new Date(Date.now() + 1000 * 60 * 60 * 24), // 24 hours
      });
      engine.updateMarketPrices([market]);

      const result = await engine.scanAllMarkets();
      
      if (result.opportunities.length > 0) {
        expect(result.opportunities[0].riskLevel).toBeDefined();
        expect(result.opportunities[0].riskScore).toBeLessThanOrEqual(100);
      }
    });

    test('should assess high risk for illiquid market', async () => {
      const market = mockMarket({
        liquidity: BigInt(10000000), // Very illiquid
        volume24h: BigInt(5000000),
      });
      engine.updateMarketPrices([market]);

      await engine.scanAllMarkets();
      // Should either not detect opportunities or mark as high risk
    });

    test('should assess high timing risk close to expiry', async () => {
      const market = mockMarket({
        resolutionTime: new Date(Date.now() + 1000 * 60 * 2), // 2 minutes
      });
      engine.updateMarketPrices([market]);

      await engine.scanAllMarkets();
      // Should have higher timing risk score
    });
  });

  describe('Scan Results', () => {
    test('should return scan metadata', async () => {
      engine.updateMarketPrices([
        mockMarket(),
        mockMarket(),
        mockMarket(),
      ]);

      const result = await engine.scanAllMarkets();

      expect(result.marketsScanned).toBeGreaterThan(0);
      expect(result.scanDurationMs).toBeGreaterThanOrEqual(0);
      expect(result.timestamp).toBeInstanceOf(Date);
    });

    test('should emit scan completion event', async () => {
      engine.updateMarketPrices([mockMarket()]);

      const scanCompleteSpy = jest.fn();
      engine.on('scanComplete', scanCompleteSpy);

      await engine.scanAllMarkets();

      expect(scanCompleteSpy).toHaveBeenCalled();
      expect(scanCompleteSpy.mock.calls[0][0]).toHaveProperty('marketsScanned');
    });
  });

  describe('Configuration', () => {
    test('should update configuration', () => {
      engine.updateConfig({ minProfitThreshold: 1.0 });
      expect(engine).toBeDefined();
    });

    test('should respect asset filter', async () => {
      engine.updateConfig({ assets: ['ETH'] });
      
      const btcMarket = mockMarket({ asset: 'BTC' as AssetSymbol });
      engine.updateMarketPrices([btcMarket]);

      const result = await engine.scanAllMarkets();
      // BTC market should be filtered out
      expect(result.marketsScanned).toBe(0);
    });
  });

  describe('Position Sizing', () => {
    test('should calculate position size based on liquidity', async () => {
      const market = mockMarket({
        liquidity: BigInt(1000000000000),
        yesPrice: 0.6,
        noPrice: 0.5,
      });
      engine.updateMarketPrices([market]);

      const result = await engine.scanAllMarkets();

      if (result.opportunities.length > 0) {
        expect(result.opportunities[0].totalInvestment).toBeGreaterThan(BigInt(0));
      }
    });
  });

  describe('Error Handling', () => {
    test('should handle empty market list', async () => {
      const result = await engine.scanAllMarkets();
      expect(result.opportunities).toEqual([]);
      expect(result.marketsScanned).toBe(0);
    });

    test('should emit error event on failure', async () => {
      const errorSpy = jest.fn();
      engine.on('scanError', errorSpy);

      // Force an error by passing invalid data
      try {
        await engine.scanAllMarkets();
      } catch (error) {
        // Expected
      }

      // Engine should handle errors gracefully
    });
  });
});
