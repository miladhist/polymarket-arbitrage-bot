/**
 * Arbitrage Detection Engine - Main Export Module
 * High-performance arbitrage detection for Polymarket prediction markets
 * Focus: 15-minute BTC/ETH/SOL prediction markets
 */

// Core engine
export { ArbitrageEngine } from './engine';
export type { ArbitrageEngine as IArbitrageEngine } from './engine';

// Profit calculator
export { ArbitrageCalculator } from './calculator';
export type { 
  ArbitrageCalculator as IArbitrageCalculator,
  CalculatorConfig 
} from './calculator';

// Trade executor
export { ArbitrageExecutor } from './executor';
export type { 
  ArbitrageExecutor as IArbitrageExecutor,
  ExecutorConfig 
} from './executor';

// Strategy implementations
export { ArbitrageStrategies } from './strategies';
export type { 
  ArbitrageStrategies as IArbitrageStrategies,
  StrategyContext,
  StrategyResult 
} from './strategies';

// Re-export all types from types module for convenience
export * from '../types/arbitrage.types';

/**
 * Convenience factory function to create a fully configured arbitrage system
 * 
 * @param config Optional configuration overrides
 * @returns Orchestrated arbitrage system components
 */
import { EngineConfig } from '../types/arbitrage.types';
import { CalculatorConfig } from './calculator';
import { ExecutorConfig } from './executor';

export interface ArbitrageSystemConfig {
  engine?: Partial<EngineConfig>;
  calculator?: Partial<CalculatorConfig>;
  executor?: Partial<ExecutorConfig>;
  strategies?: {
    minProfitThreshold?: number;
    maxRiskScore?: number;
  };
}

export function createArbitrageSystem(config: ArbitrageSystemConfig = {}) {
  const engine = new ArbitrageEngine(config.engine);
  const calculator = new ArbitrageCalculator(config.calculator);
  const executor = new ArbitrageExecutor(config.executor);
  const strategies = new ArbitrageStrategies(
    config.strategies?.minProfitThreshold ?? 0.5,
    config.strategies?.maxRiskScore ?? 60
  );

  return {
    engine,
    calculator,
    executor,
    strategies,
    
    /**
     * Start the complete arbitrage system
     */
    start(): void {
      engine.start();
      console.log('[ArbitrageSystem] Started all components');
    },

    /**
     * Stop the complete arbitrage system
     */
    stop(): void {
      engine.stop();
      console.log('[ArbitrageSystem] Stopped all components');
    },

    /**
     * Run a complete arbitrage scan across all strategies
     */
    async scan(): Promise<{
      opportunities: import('../types/arbitrage.types').ArbitrageOpportunity[];
      calculations: Map<string, import('./calculator').ProfitCalculation>;
    }> {
      // Run strategies
      const strategyResult = await strategies.runAllStrategies();
      
      // Calculate profits for each opportunity
      const calculations = new Map();
      for (const opp of strategyResult.opportunities) {
        const calc = calculator.calculateProfit(opp);
        calculations.set(opp.id, calc);
      }

      return {
        opportunities: strategyResult.opportunities,
        calculations,
      };
    },

    /**
     * Execute a validated arbitrage opportunity
     */
    async execute(
      opportunity: import('../types/arbitrage.types').ArbitrageOpportunity
    ): Promise<import('../types/arbitrage.types').TradeExecution> {
      return executor.executeOpportunity(opportunity);
    },

    /**
     * Update market data across all components
     */
    updateMarkets(
      markets: import('../types/arbitrage.types').Market[]
    ): void {
      engine.updateMarketPrices(markets);
      strategies.updateMarkets(markets);
      strategies.updateCorrelations(
        // Would need correlation data
        []
      );
    },
  };
}

export default createArbitrageSystem;
