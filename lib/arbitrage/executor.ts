/**
 * Arbitrage Trade Executor
 * Handles atomic execution of arbitrage trades across markets
 * Manages partial fills, order matching, and error recovery
 */

import {
  ArbitrageOpportunity,
  ExecutionError,
  OpportunityLeg,
  RecoveryAction,
  TradeExecution,
  TradeLeg,
  TradeStatus,
  TransactionReceipt,
  TransactionRequest,
} from '../types/arbitrage.types';
import { EventEmitter } from 'events';

interface ExecutorConfig {
  maxSlippageBps: number;      // Max slippage in basis points
  executionTimeoutMs: number;  // Timeout for full execution
  legTimeoutMs: number;        // Timeout per leg
  maxRetries: number;          // Max retry attempts
  retryDelayMs: number;        // Delay between retries
  requireAtomic: boolean;      // Require all legs to execute
  partialFillMinPercent: number; // Minimum fill % to accept
  gasLimitBuffer: number;      // Gas limit multiplier
  priorityFeeGwei: number;     // Priority fee for faster inclusion
}

interface ExecutionContext {
  opportunity: ArbitrageOpportunity;
  execution: TradeExecution;
  startTime: number;
  retryCount: number;
  pendingLegs: Set<string>;
  completedLegs: Set<string>;
  failedLegs: Set<string>;
}

type ExecutionState = 'IDLE' | 'EXECUTING' | 'COMPLETED' | 'FAILED' | 'RECOVERING';

export class ArbitrageExecutor extends EventEmitter {
  private config: ExecutorConfig;
  private state: ExecutionState = 'IDLE';
  private activeExecutions: Map<string, ExecutionContext> = new Map();
  private completedExecutions: Map<string, TradeExecution> = new Map();

  // Web3 provider (placeholder - would be actual provider)
  private provider: any;
  private wallet: any;

  constructor(config?: Partial<ExecutorConfig>, provider?: any, wallet?: any) {
    super();

    this.config = {
      maxSlippageBps: 50,        // 0.5%
      executionTimeoutMs: 30000, // 30 seconds
      legTimeoutMs: 15000,       // 15 seconds per leg
      maxRetries: 3,
      retryDelayMs: 2000,
      requireAtomic: false,      // Allow partial fills
      partialFillMinPercent: 80, // At least 80% fill
      gasLimitBuffer: 1.2,       // 20% buffer
      priorityFeeGwei: 2,
      ...config,
    };

    this.provider = provider;
    this.wallet = wallet;
  }

  /**
   * Execute an arbitrage opportunity
   */
  async executeOpportunity(opportunity: ArbitrageOpportunity): Promise<TradeExecution> {
    if (opportunity.status !== 'DETECTED' && opportunity.status !== 'VALIDATED') {
      throw new Error(`Cannot execute opportunity in ${opportunity.status} state`);
    }

    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Initialize trade execution
    const execution: TradeExecution = {
      id: executionId,
      opportunityId: opportunity.id,
      legs: opportunity.legs.map((leg, idx) => this.createTradeLeg(leg, idx)),
      status: 'PENDING',
      totalGasUsed: BigInt(0),
      actualSlippage: 0,
      netProfit: 0,
      txHashes: [],
    };

    // Create execution context
    const context: ExecutionContext = {
      opportunity,
      execution,
      startTime: Date.now(),
      retryCount: 0,
      pendingLegs: new Set(opportunity.legs.map((_, i) => i.toString())),
      completedLegs: new Set(),
      failedLegs: new Set(),
    };

    this.activeExecutions.set(executionId, context);
    this.state = 'EXECUTING';

    this.emit('executionStarted', { executionId, opportunityId: opportunity.id });

    try {
      await this.executeWithTimeout(context);
    } catch (error) {
      await this.handleExecutionError(context, error as Error);
    }

    return execution;
  }

  /**
   * Execute all legs with timeout
   */
  private async executeWithTimeout(context: ExecutionContext): Promise<void> {
    const { executionTimeoutMs } = this.config;

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Execution timeout'));
      }, executionTimeoutMs);

      this.executeLegs(context)
        .then(() => {
          clearTimeout(timeout);
          resolve();
        })
        .catch((error) => {
          clearTimeout(timeout);
          reject(error);
        });
    });
  }

  /**
   * Execute all legs sequentially or in parallel based on strategy
   */
  private async executeLegs(context: ExecutionContext): Promise<void> {
    const { execution } = context;

    // Sort legs by execution priority
    execution.legs.sort((a, b) => {
      const legAIndex = parseInt(a.marketId);
      const legBIndex = parseInt(b.marketId);
      return legAIndex - legBIndex;
    });

    execution.status = 'EXECUTING';
    execution.executedAt = new Date();

    this.emit('executionProgress', {
      executionId: execution.id,
      status: 'EXECUTING',
      totalLegs: execution.legs.length,
      pendingLegs: context.pendingLegs.size,
    });

    // For cross-market arbitrage, execute in order
    // For same-event arbitrage, can execute in parallel
    const isCrossMarket = context.opportunity.type === 'CROSS_MARKET';

    if (isCrossMarket) {
      // Sequential execution for cross-market
      for (const leg of execution.legs) {
        await this.executeLeg(context, leg);
      }
    } else {
      // Parallel execution for same-event
      await Promise.all(
        execution.legs.map((leg) => this.executeLeg(context, leg))
      );
    }

    // Check completion status
    this.finalizeExecution(context);
  }

  /**
   * Execute a single leg
   */
  private async executeLeg(context: ExecutionContext, leg: TradeLeg): Promise<void> {
    const legId = leg.marketId;
    const { legTimeoutMs, maxSlippageBps } = this.config;

    this.emit('legStarted', {
      executionId: context.execution.id,
      legId,
      marketId: leg.marketId,
      outcome: leg.outcome,
    });

    try {
      // Prepare transaction
      const txRequest = await this.prepareTransaction(context, leg);

      // Execute transaction with timeout
      const receipt = await Promise.race([
        this.sendTransaction(txRequest),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Leg ${legId} timeout`)), legTimeoutMs)
        ),
      ]);

      // Update leg with results
      leg.status = 'COMPLETED';
      leg.txHash = (receipt as TransactionReceipt).hash;

      // Calculate filled amount
      leg.filledAmount = this.calculateFilledAmount(leg, receipt as TransactionReceipt);

      // Update context
      context.pendingLegs.delete(legId);
      context.completedLegs.add(legId);
      context.execution.txHashes.push(leg.txHash);
      context.execution.totalGasUsed += (receipt as TransactionReceipt).gasUsed;

      this.emit('legCompleted', {
        executionId: context.execution.id,
        legId,
        txHash: leg.txHash,
        filledAmount: leg.filledAmount,
      });
    } catch (error) {
      leg.status = 'FAILED';
      context.pendingLegs.delete(legId);
      context.failedLegs.add(legId);

      this.emit('legFailed', {
        executionId: context.execution.id,
        legId,
        error: (error as Error).message,
      });

      // Attempt recovery if configured
      if (this.config.maxRetries > context.retryCount) {
        await this.attemptLegRecovery(context, leg, error as Error);
      } else {
        throw error;
      }
    }
  }

  /**
   * Prepare transaction for a leg
   */
  private async prepareTransaction(
    context: ExecutionContext,
    leg: TradeLeg
  ): Promise<TransactionRequest> {
    // Get current gas prices
    const gasPrice = await this.getGasPrice();
    const priorityFee = BigInt(this.config.priorityFeeGwei * 1e9);

    // Add buffer to gas limit
    const gasLimit = BigInt(
      Math.floor(Number(context.opportunity.gasEstimate) * this.config.gasLimitBuffer)
    );

    // Calculate value (USDC amount)
    const value = leg.filledAmount || leg.targetAmount;

    // Build transaction data (would integrate with Polymarket CLOB)
    const txData = this.buildPolymarketTxData(leg);

    return {
      to: '', // Polymarket contract address
      data: txData,
      value: BigInt(0), // USDC is ERC20
      gasLimit,
      maxFeePerGas: gasPrice + priorityFee,
      maxPriorityFeePerGas: priorityFee,
    };
  }

  /**
   * Send transaction to network
   */
  private async sendTransaction(txRequest: TransactionRequest): Promise<TransactionReceipt> {
    // Mock implementation - would use actual wallet
    if (!this.wallet) {
      throw new Error('Wallet not connected');
    }

    // Simulate transaction sending
    const mockReceipt: TransactionReceipt = {
      hash: `0x${Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')}`,
      status: true,
      gasUsed: txRequest.gasLimit,
      effectiveGasPrice: txRequest.maxFeePerGas,
      blockNumber: Math.floor(Date.now() / 1000),
      logs: [],
    };

    return mockReceipt;
  }

  /**
   * Build transaction data for Polymarket
   */
  private buildPolymarketTxData(leg: TradeLeg): string {
    // This would build the actual Polymarket CLOB interaction
    // Simplified for demonstration
    const functionSelector = leg.outcome === 'YES' ? '0xa9059cbb' : '0xa9059cbb'; // transfer
    return functionSelector;
  }

  /**
   * Calculate filled amount from receipt
   */
  private calculateFilledAmount(
    leg: TradeLeg,
    receipt: TransactionReceipt
  ): bigint {
    // In real implementation, parse event logs
    // For now, assume full fill
    return leg.targetAmount;
  }

  /**
   * Get current gas price
   */
  private async getGasPrice(): Promise<bigint> {
    if (!this.provider) {
      return BigInt(20000000000); // 20 gwei default
    }
    return BigInt(await this.provider.getGasPrice());
  }

  /**
   * Attempt to recover from leg failure
   */
  private async attemptLegRecovery(
    context: ExecutionContext,
    leg: TradeLeg,
    error: Error
  ): Promise<void> {
    context.retryCount++;
    this.state = 'RECOVERING';

    const recoveryAction = this.determineRecoveryAction(error);

    this.emit('recoveryAttempt', {
      executionId: context.execution.id,
      legId: leg.marketId,
      attempt: context.retryCount,
      action: recoveryAction,
    });

    switch (recoveryAction) {
      case 'RETRY_IMMEDIATE':
        await this.delay(this.config.retryDelayMs);
        await this.executeLeg(context, leg);
        break;

      case 'RETRY_DELAYED':
        await this.delay(this.config.retryDelayMs * 2);
        await this.executeLeg(context, leg);
        break;

      case 'ADJUST_SIZE':
        leg.targetAmount = leg.targetAmount / BigInt(2); // Reduce by half
        await this.delay(this.config.retryDelayMs);
        await this.executeLeg(context, leg);
        break;

      case 'INCREASE_GAS':
        this.config.priorityFeeGwei *= 1.5; // Increase priority fee
        await this.delay(1000);
        await this.executeLeg(context, leg);
        break;

      case 'ABORT':
        throw new Error(`Unrecoverable error: ${error.message}`);
    }
  }

  /**
   * Determine appropriate recovery action from error
   */
  private determineRecoveryAction(error: Error): RecoveryAction {
    const message = error.message.toLowerCase();

    if (message.includes('nonce')) {
      return 'RETRY_IMMEDIATE';
    }

    if (message.includes('insufficient') || message.includes('balance')) {
      return 'ABORT';
    }

    if (message.includes('timeout') || message.includes('replacement')) {
      return 'INCREASE_GAS';
    }

    if (message.includes('slippage') || message.includes('exceeds')) {
      return 'ADJUST_SIZE';
    }

    if (message.includes('revert') || message.includes('failed')) {
      return 'RETRY_DELAYED';
    }

    return 'RETRY_IMMEDIATE';
  }

  /**
   * Handle execution error
   */
  private async handleExecutionError(
    context: ExecutionContext,
    error: Error
  ): Promise<void> {
    const { execution } = context;

    execution.status = 'FAILED';
    execution.error = {
      code: 'EXECUTION_FAILED',
      message: error.message,
      recoverable: context.retryCount < this.config.maxRetries,
      suggestedAction: this.determineRecoveryAction(error),
    };

    this.state = 'FAILED';

    this.emit('executionFailed', {
      executionId: execution.id,
      error: execution.error,
    });

    // If we have partial fills, save that info
    if (context.completedLegs.size > 0) {
      await this.handlePartialExecution(context);
    }

    // Move to completed tracking
    this.activeExecutions.delete(execution.id);
    this.completedExecutions.set(execution.id, execution);

    throw error;
  }

  /**
   * Handle partial execution (some legs succeeded)
   */
  private async handlePartialExecution(context: ExecutionContext): Promise<void> {
    const { execution } = context;

    // Calculate fill percentage
    const totalTarget = execution.legs.reduce((sum, leg) => sum + Number(leg.targetAmount), 0);
    const totalFilled = execution.legs.reduce((sum, leg) => sum + Number(leg.filledAmount || 0), 0);
    const fillPercent = (totalFilled / totalTarget) * 100;

    execution.status = 'PARTIAL_FILL';
    execution.actualSlippage = this.calculateActualSlippage(execution);

    this.emit('partialFill', {
      executionId: execution.id,
      fillPercent,
      filledLegs: Array.from(context.completedLegs),
      failedLegs: Array.from(context.failedLegs),
    });

    // Option: Try to exit positions if arbitrage is incomplete
    if (this.config.requireAtomic && fillPercent < this.config.partialFillMinPercent) {
      await this.attemptExitPositions(context);
    }
  }

  /**
   * Attempt to exit positions from partial fill
   */
  private async attemptExitPositions(context: ExecutionContext): Promise<void> {
    const filledLegs = context.execution.legs.filter(
      (leg) => leg.status === 'COMPLETED' && leg.filledAmount > BigInt(0)
    );

    this.emit('attemptingExit', {
      executionId: context.execution.id,
      legsToExit: filledLegs.length,
    });

    // Execute opposite trade for each filled leg
    for (const leg of filledLegs) {
      try {
        const exitLeg: TradeLeg = {
          ...leg,
          outcome: leg.outcome === 'YES' ? 'NO' : 'YES', // Inverse position
          targetAmount: leg.filledAmount,
          status: 'PENDING',
        };

        // Execute exit
        await this.executeLeg(context, exitLeg);
      } catch (error) {
        console.error('Exit position failed:', error);
        // Log error but don't throw - we've done our best
      }
    }
  }

  /**
   * Finalize execution after all legs processed
   */
  private finalizeExecution(context: ExecutionContext): void {
    const { execution } = context;

    // Check if all legs completed
    const allCompleted = execution.legs.every((leg) => leg.status === 'COMPLETED');
    const anyFailed = execution.legs.some((leg) => leg.status === 'FAILED');

    if (allCompleted) {
      execution.status = 'COMPLETED';
      execution.completedAt = new Date();
      execution.netProfit = this.calculateActualProfit(execution);
      execution.actualSlippage = this.calculateActualSlippage(execution);
      this.state = 'COMPLETED';

      this.emit('executionCompleted', {
        executionId: execution.id,
        netProfit: execution.netProfit,
        gasUsed: execution.totalGasUsed.toString(),
      });
    } else if (anyFailed) {
      this.handlePartialExecution(context);
    }

    // Move to completed tracking
    this.activeExecutions.delete(execution.id);
    this.completedExecutions.set(execution.id, execution);
  }

  /**
   * Calculate actual profit from execution
   */
  private calculateActualProfit(execution: TradeExecution): number {
    // Simplified calculation
    let profit = 0;

    for (const leg of execution.legs) {
      const expectedReturn = leg.price * Number(leg.filledAmount || leg.targetAmount);
      profit += expectedReturn;
    }

    // Subtract gas costs
    const gasCostUsd = Number(execution.totalGasUsed) * 0.00000002 * 2000; // Approximate
    profit -= gasCostUsd;

    return profit;
  }

  /**
   * Calculate actual slippage
   */
  private calculateActualSlippage(execution: TradeExecution): number {
    // Compare expected vs actual prices
    return 0;
  }

  /**
   * Create trade leg from opportunity leg
   */
  private createTradeLeg(leg: OpportunityLeg, index: number): TradeLeg {
    return {
      marketId: leg.marketId,
      outcome: leg.outcome,
      price: leg.price,
      targetAmount: leg.amount,
      filledAmount: BigInt(0),
      status: 'PENDING',
    };
  }

  /**
   * Helper: delay
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get execution status
   */
  getExecutionStatus(executionId: string): TradeStatus | undefined {
    const context = this.activeExecutions.get(executionId);
    if (context) {
      return context.execution.status;
    }

    const completed = this.completedExecutions.get(executionId);
    return completed?.status;
  }

  /**
   * Get execution details
   */
  getExecution(executionId: string): TradeExecution | undefined {
    const context = this.activeExecutions.get(executionId);
    if (context) {
      return context.execution;
    }

    return this.completedExecutions.get(executionId);
  }

  /**
   * Cancel pending execution
   */
  cancelExecution(executionId: string): boolean {
    const context = this.activeExecutions.get(executionId);
    if (!context || context.execution.status !== 'PENDING') {
      return false;
    }

    context.execution.status = 'CANCELLED';
    this.activeExecutions.delete(executionId);
    this.completedExecutions.set(executionId, context.execution);

    this.emit('executionCancelled', { executionId });
    return true;
  }

  /**
   * Get all active executions
   */
  getActiveExecutions(): TradeExecution[] {
    return Array.from(this.activeExecutions.values()).map((ctx) => ctx.execution);
  }

  /**
   * Get all completed executions
   */
  getCompletedExecutions(): TradeExecution[] {
    return Array.from(this.completedExecutions.values());
  }

  /**
   * Update executor configuration
   */
  updateConfig(newConfig: Partial<ExecutorConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.emit('configUpdated', this.config);
  }

  /**
   * Get current executor configuration
   */
  getConfig(): ExecutorConfig {
    return { ...this.config };
  }

  /**
   * Check if executor is busy
   */
  isBusy(): boolean {
    return this.state === 'EXECUTING' || this.state === 'RECOVERING';
  }

  /**
   * Set wallet for signing transactions
   */
  setWallet(wallet: any): void {
    this.wallet = wallet;
  }

  /**
   * Set provider for gas estimation
   */
  setProvider(provider: any): void {
    this.provider = provider;
  }
}

export default ArbitrageExecutor;
