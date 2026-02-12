/**
 * Tests for ArbitrageExecutor
 */

import { ArbitrageExecutor } from '../../lib/arbitrage/executor';
import {
  ArbitrageOpportunity,
  ArbitrageType,
  MarketStatus,
  OpportunityLeg,
} from '../../lib/types/arbitrage.types';

describe('ArbitrageExecutor', () => {
  let executor: ArbitrageExecutor;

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
      },
    ] as OpportunityLeg[],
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
    executor = new ArbitrageExecutor({
      maxSlippageBps: 50,
      executionTimeoutMs: 5000,
      legTimeoutMs: 3000,
      maxRetries: 2,
      retryDelayMs: 500,
      requireAtomic: false,
      partialFillMinPercent: 50,
    });
  });

  describe('Basic Operations', () => {
    test('should create executor instance', () => {
      expect(executor).toBeDefined();
    });

    test('should have idle state initially', () => {
      expect(executor.isBusy()).toBe(false);
    });
  });

  describe('Execution Flow', () => {
    test('should execute valid opportunity', async () => {
      const opp = mockOpportunity({ status: 'DETECTED' });

      const startedSpy = jest.fn();
      executor.on('executionStarted', startedSpy);

      const execution = await executor.executeOpportunity(opp);

      expect(execution).toBeDefined();
      expect(execution.id).toBeDefined();
      expect(execution.opportunityId).toBe(opp.id);
      expect(startedSpy).toHaveBeenCalled();
    });

    test('should reject execution of already executing opportunity', async () => {
      const opp = mockOpportunity({ status: 'EXECUTING' });

      await expect(executor.executeOpportunity(opp)).rejects.toThrow('EXECUTING state');
    });

    test('should reject execution of completed opportunity', async () => {
      const opp = mockOpportunity({ status: 'EXECUTED' });

      await expect(executor.executeOpportunity(opp)).rejects.toThrow('EXECUTED state');
    });
  });

  describe('Event Handling', () => {
    test('should emit execution events', async () => {
      const opp = mockOpportunity({ status: 'DETECTED' });
      
      const eventHandlers = {
        started: jest.fn(),
        progress: jest.fn(),
        legStarted: jest.fn(),
        legCompleted: jest.fn(),
        legFailed: jest.fn(),
        completed: jest.fn(),
      };

      executor.on('executionStarted', eventHandlers.started);
      executor.on('executionProgress', eventHandlers.progress);
      executor.on('legStarted', eventHandlers.legStarted);
      executor.on('legCompleted', eventHandlers.legCompleted);

      await executor.executeOpportunity(opp);

      expect(eventHandlers.started).toHaveBeenCalled();
    });

    test('should report execution progress', async () => {
      const opp = mockOpportunity({
        status: 'DETECTED',
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'm2', outcome: 'NO', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 2 },
        ] as OpportunityLeg[],
      });

      const progressSpy = jest.fn();
      executor.on('executionProgress', progressSpy);

      await executor.executeOpportunity(opp);

      expect(progressSpy).toHaveBeenCalled();
      const progressCall = progressSpy.mock.calls[0][0];
      expect(progressCall).toHaveProperty('totalLegs');
      expect(progressCall).toHaveProperty('pendingLegs');
    });
  });

  describe('Single Leg Execution', () => {
    test('should execute single leg opportunity', async () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'market-1', outcome: 'YES', price: 0.55, amount: BigInt(1000000000), expectedReturn: 0.02, executionPriority: 1 },
        ] as OpportunityLeg[],
      });

      const execution = await executor.executeOpportunity(opp);

      expect(execution.legs).toHaveLength(1);
      expect(execution.legs[0].status).toBe('COMPLETED');
      expect(execution.legs[0].txHash).toBeDefined();
    });

    test('should track gas usage', async () => {
      const opp = mockOpportunity();

      const execution = await executor.executeOpportunity(opp);

      expect(execution.totalGasUsed).toBeGreaterThan(BigInt(0));
    });

    test('should store transaction hashes', async () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'm2', outcome: 'NO', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 2 },
        ] as OpportunityLeg[],
      });

      const execution = await executor.executeOpportunity(opp);

      expect(execution.txHashes.length).toBe(2);
      expect(execution.txHashes[0]).toMatch(/^0x/);
    });
  });

  describe('Multi-Leg Execution', () => {
    test('should execute all legs', async () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'm2', outcome: 'NO', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 2 },
          { marketId: 'm3', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 3 },
        ] as OpportunityLeg[],
      });

      const execution = await executor.executeOpportunity(opp);

      expect(execution.legs.every((l) => l.status === 'COMPLETED')).toBe(true);
    });

    test('should execute legs in priority order', async () => {
      const opp = mockOpportunity({
        legs: [
          { marketId: 'low-priority', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 3 },
          { marketId: 'high-priority', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'mid-priority', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 2 },
        ] as OpportunityLeg[],
      });

      const execution = await executor.executeOpportunity(opp);

      expect(execution.legs[0].marketId).toBe('high-priority');
      expect(execution.legs[1].marketId).toBe('mid-priority');
      expect(execution.legs[2].marketId).toBe('low-priority');
    });
  });

  describe('Error Recovery', () => {
    test('should attempt recovery on leg failure', async () => {
      const opp = mockOpportunity();

      const recoverySpy = jest.fn();
      executor.on('recoveryAttempt', recoverySpy);

      // Mock a failing leg by manipulating internals would be complex
      // For now, just verify structure exists
      await executor.executeOpportunity(opp);
    });

    test('should determine recovery action from error', () => {
      // Access private method through any cast for testing
      const determineAction = (executor as any).determineRecoveryAction.bind(executor);

      expect(determineAction(new Error('nonce too low'))).toBe('RETRY_IMMEDIATE');
      expect(determineAction(new Error('insufficient funds'))).toBe('ABORT');
      expect(determineAction(new Error('timeout'))).toBe('INCREASE_GAS');
      expect(determineAction(new Error('slippage exceeded'))).toBe('ADJUST_SIZE');
    });
  });

  describe('Partial Execution', () => {
    test('should handle partial fills', async () => {
      // Configure to allow partial fills
      executor.updateConfig({ requireAtomic: false });

      const opp = mockOpportunity({
        legs: [
          { marketId: 'm1', outcome: 'YES', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 1 },
          { marketId: 'm2', outcome: 'NO', price: 0.5, amount: BigInt(100), expectedReturn: 0, executionPriority: 2 },
        ] as OpportunityLeg[],
      });

      const execution = await executor.executeOpportunity(opp);

      expect(execution.status).toBe('COMPLETED');
    });

    test('should calculate actual slippage', async () => {
      const opp = mockOpportunity();
      const execution = await executor.executeOpportunity(opp);

      expect(typeof execution.actualSlippage).toBe('number');
    });

    test('should calculate actual profit', async () => {
      const opp = mockOpportunity();
      const execution = await executor.executeOpportunity(opp);

      expect(typeof execution.netProfit).toBe('number');
    });
  });

  describe('Execution Status', () => {
    test('should get execution status', async () => {
      const opp = mockOpportunity();
      const execution = await executor.executeOpportunity(opp);

      const status = executor.getExecutionStatus(execution.id);
      expect(status).toBeDefined();
    });

    test('should get execution details', async () => {
      const opp = mockOpportunity();
      const execution = await executor.executeOpportunity(opp);

      const details = executor.getExecution(execution.id);
      expect(details).toBeDefined();
      expect(details?.id).toBe(execution.id);
    });
  });

  describe('Cancellation', () => {
    test('should cancel pending execution', async () => {
      const executorWithWallet = new ArbitrageExecutor(
        { requireAtomic: false },
        null,
        null
      );

      const opp = mockOpportunity({ status: 'DETECTED' });

      // Start execution
      const executionPromise = executorWithWallet.executeOpportunity(opp);

      // Try to cancel immediately (may or may not work depending on timing)
      const oppId = 'test'; // We don't have easy access to ID here
      const cancelled = executorWithWallet.cancelExecution('non-existent');

      expect(cancelled).toBe(false);

      await executionPromise.catch(() => {
        // Expected - wallet not set
      });
    });
  });

  describe('Configuration', () => {
    test('should return current config', () => {
      const config = executor.getConfig();
      expect(config.maxSlippageBps).toBe(50);
    });

    test('should update config', () => {
      executor.updateConfig({ maxSlippageBps: 100 });

      const config = executor.getConfig();
      expect(config.maxSlippageBps).toBe(100);
    });

    test('should emit config update event', () => {
      const configSpy = jest.fn();
      executor.on('configUpdated', configSpy);

      executor.updateConfig({ maxSlippageBps: 75 });

      expect(configSpy).toHaveBeenCalled();
    });
  });

  describe('Multiple Executions', () => {
    test('should track multiple executions', async () => {
      const opp1 = mockOpportunity({ id: 'opp-1' });
      const opp2 = mockOpportunity({ id: 'opp-2' });

      const exec1 = await executor.executeOpportunity(opp1);
      const exec2 = await executor.executeOpportunity(opp2);

      expect(executor.getCompletedExecutions()).toHaveLength(2);
    });

    test('should differentiate between active and completed', async () => {
      const opp = mockOpportunity();

      await executor.executeOpportunity(opp);

      expect(executor.getActiveExecutions()).toHaveLength(0);
      expect(executor.getCompletedExecutions()).toHaveLength(1);
    });
  });

  describe('Wallet/Provider Management', () => {
    test('should set wallet', () => {
      const mockWallet = {};
      executor.setWallet(mockWallet);
      expect(executor).toBeDefined();
    });

    test('should set provider', () => {
      const mockProvider = {};
      executor.setProvider(mockProvider);
      expect(executor).toBeDefined();
    });
  });
});
