-- Polymarket Arbitrage Bot Database Schema
-- Supabase PostgreSQL
-- Created: 2026-02-12

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- ENUM TYPES
-- ============================================

CREATE TYPE market_status AS ENUM ('active', 'paused', 'resolved', 'expired');
CREATE TYPE opportunity_status AS ENUM ('detected', 'analyzing', 'approved', 'rejected', 'executed', 'expired');
CREATE TYPE trade_status AS ENUM ('pending', 'submitted', 'confirmed', 'failed', 'cancelled');
CREATE TYPE trade_side AS ENUM ('buy', 'sell');
CREATE TYPE position_status AS ENUM ('open', 'closing', 'closed', 'liquidated');
CREATE TYPE strategy_type AS ENUM ('cex_dex', 'cross_exchange', 'statistical', 'momentum', 'news_driven');

-- ============================================
-- MARKETS TABLE
-- ============================================

CREATE TABLE markets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    market_id VARCHAR(255) NOT NULL UNIQUE,
    asset VARCHAR(100) NOT NULL,
    description TEXT,
    category VARCHAR(100),
    expiration TIMESTAMPTZ NOT NULL,
    status market_status DEFAULT 'active',
    polymarket_slug VARCHAR(255),
    condition_id VARCHAR(255),
    oracle_source VARCHAR(100),
    resolution_source TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_markets_status ON markets(status);
CREATE INDEX idx_markets_expiration ON markets(expiration);
CREATE INDEX idx_markets_asset ON markets(asset);
CREATE INDEX idx_markets_category ON markets(category);
CREATE INDEX idx_markets_active_expiration ON markets(status, expiration) WHERE status = 'active';

-- ============================================
-- OPPORTUNITIES TABLE
-- ============================================

CREATE TABLE opportunities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    market_id UUID NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
    strategy strategy_type NOT NULL,
    status opportunity_status DEFAULT 'detected',
    
    -- Price data
    polymarket_price DECIMAL(10, 6) NOT NULL,
    reference_price DECIMAL(10, 6) NOT NULL,
    price_delta DECIMAL(10, 6) NOT NULL,
    price_delta_percent DECIMAL(10, 4) NOT NULL,
    
    -- Opportunity metrics
    confidence_score DECIMAL(5, 4) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
    profit_potential DECIMAL(15, 6),
    risk_score DECIMAL(5, 4) CHECK (risk_score >= 0 AND risk_score <= 1),
    expected_value DECIMAL(15, 6),
    
    -- Analysis data
    detected_at TIMESTAMPTZ DEFAULT NOW(),
    analyzed_at TIMESTAMPTZ,
    executed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    
    -- Related trade
    trade_id UUID,
    
    -- Metadata
    analysis_notes TEXT,
    rejection_reason TEXT,
    metadata JSONB DEFAULT '{}',
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_opportunities_market ON opportunities(market_id);
CREATE INDEX idx_opportunities_status ON opportunities(status);
CREATE INDEX idx_opportunities_strategy ON opportunities(strategy);
CREATE INDEX idx_opportunities_detected ON opportunities(detected_at);
CREATE INDEX idx_opportunities_expires ON opportunities(expires_at);
CREATE INDEX idx_opportunities_confidence ON opportunities(confidence_score);
CREATE INDEX idx_opportunities_active ON opportunities(status, expires_at) WHERE status IN ('detected', 'analyzing', 'approved');

-- ============================================
-- TRADES TABLE
-- ============================================

CREATE TABLE trades (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    opportunity_id UUID REFERENCES opportunities(id) ON DELETE SET NULL,
    market_id UUID NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
    
    -- Trade details
    side trade_side NOT NULL,
    status trade_status DEFAULT 'pending',
    strategy strategy_type NOT NULL,
    
    -- Order details
    order_type VARCHAR(50) DEFAULT 'limit',
    size DECIMAL(15, 8) NOT NULL,
    price DECIMAL(10, 6) NOT NULL,
    filled_size DECIMAL(15, 8) DEFAULT 0,
    filled_price DECIMAL(10, 6),
    
    -- Fees and costs
    fee_amount DECIMAL(15, 8) DEFAULT 0,
    fee_currency VARCHAR(10) DEFAULT 'USDC',
    gas_cost DECIMAL(15, 8),
    gas_cost_usd DECIMAL(10, 4),
    total_cost DECIMAL(15, 8),
    
    -- Execution details
    exchange VARCHAR(100) DEFAULT 'polymarket',
    order_hash VARCHAR(255),
    transaction_hash VARCHAR(255),
    wallet_address VARCHAR(255),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    submitted_at TIMESTAMPTZ,
    confirmed_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    
    -- Error handling
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_trades_opportunity ON trades(opportunity_id);
CREATE INDEX idx_trades_market ON trades(market_id);
CREATE INDEX idx_trades_status ON trades(status);
CREATE INDEX idx_trades_strategy ON trades(strategy);
CREATE INDEX idx_trades_side ON trades(side);
CREATE INDEX idx_trades_created ON trades(created_at);
CREATE INDEX idx_trades_confirmed ON trades(confirmed_at);
CREATE INDEX idx_trades_wallet ON trades(wallet_address);
CREATE INDEX idx_trades_tx ON trades(transaction_hash);
CREATE INDEX idx_trades_active ON trades(status) WHERE status IN ('pending', 'submitted');

-- ============================================
-- POSITIONS TABLE
-- ============================================

CREATE TABLE positions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    market_id UUID NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
    
    -- Position details
    side trade_side NOT NULL,
    status position_status DEFAULT 'open',
    strategy strategy_type NOT NULL,
    
    -- Entry details
    entry_trade_id UUID REFERENCES trades(id) ON DELETE SET NULL,
    entry_price DECIMAL(10, 6) NOT NULL,
    entry_size DECIMAL(15, 8) NOT NULL,
    entry_fee DECIMAL(15, 8) DEFAULT 0,
    entry_cost DECIMAL(15, 8) NOT NULL,
    
    -- Exit details
    exit_trade_id UUID REFERENCES trades(id) ON DELETE SET NULL,
    exit_price DECIMAL(10, 6),
    exit_size DECIMAL(15, 8),
    exit_fee DECIMAL(15, 8),
    exit_cost DECIMAL(15, 8),
    
    -- P&L tracking
    realized_pnl DECIMAL(15, 8),
    realized_pnl_percent DECIMAL(10, 4),
    unrealized_pnl DECIMAL(15, 8),
    unrealized_pnl_percent DECIMAL(10, 4),
    total_fees DECIMAL(15, 8) DEFAULT 0,
    net_pnl DECIMAL(15, 8),
    
    -- Risk management
    stop_loss DECIMAL(10, 6),
    take_profit DECIMAL(10, 6),
    max_hold_duration INTERVAL,
    
    -- Timestamps
    opened_at TIMESTAMPTZ DEFAULT NOW(),
    closed_at TIMESTAMPTZ,
    last_updated TIMESTAMPTZ DEFAULT NOW(),
    
    -- Metadata
    metadata JSONB DEFAULT '{}',
    notes TEXT
);

CREATE INDEX idx_positions_market ON positions(market_id);
CREATE INDEX idx_positions_status ON positions(status);
CREATE INDEX idx_positions_strategy ON positions(strategy);
CREATE INDEX idx_positions_side ON positions(side);
CREATE INDEX idx_positions_opened ON positions(opened_at);
CREATE INDEX idx_positions_closed ON positions(closed_at);
CREATE INDEX idx_positions_entry ON positions(entry_trade_id);
CREATE INDEX idx_positions_exit ON positions(exit_trade_id);
CREATE INDEX idx_positions_open ON positions(status) WHERE status = 'open';
CREATE INDEX idx_positions_pnl ON positions(realized_pnl) WHERE status = 'closed';

-- ============================================
-- PERFORMANCE_METRICS TABLE
-- ============================================

CREATE TABLE performance_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    
    -- Time period
    period_type VARCHAR(20) NOT NULL CHECK (period_type IN ('daily', 'weekly', 'monthly', 'yearly', 'all_time')),
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    
    -- Trade statistics
    total_trades INTEGER DEFAULT 0,
    winning_trades INTEGER DEFAULT 0,
    losing_trades INTEGER DEFAULT 0,
    breakeven_trades INTEGER DEFAULT 0,
    
    -- Win/loss metrics
    win_rate DECIMAL(5, 4) CHECK (win_rate >= 0 AND win_rate <= 1),
    loss_rate DECIMAL(5, 4) CHECK (loss_rate >= 0 AND loss_rate <= 1),
    
    -- P&L metrics
    gross_profit DECIMAL(15, 8) DEFAULT 0,
    gross_loss DECIMAL(15, 8) DEFAULT 0,
    net_pnl DECIMAL(15, 8) DEFAULT 0,
    total_fees DECIMAL(15, 8) DEFAULT 0,
    net_pnl_after_fees DECIMAL(15, 8) DEFAULT 0,
    
    -- Returns
    return_percent DECIMAL(10, 4),
    return_percent_after_fees DECIMAL(10, 4),
    
    -- Risk metrics
    max_drawdown DECIMAL(10, 4),
    max_drawdown_amount DECIMAL(15, 8),
    sharpe_ratio DECIMAL(10, 4),
    sortino_ratio DECIMAL(10, 4),
    
    -- Strategy breakdown
    strategy_breakdown JSONB DEFAULT '{}',
    
    -- Average metrics
    avg_trade_size DECIMAL(15, 8),
    avg_profit_per_trade DECIMAL(15, 8),
    avg_loss_per_trade DECIMAL(15, 8),
    avg_winning_trade DECIMAL(15, 8),
    avg_losing_trade DECIMAL(15, 8),
    avg_hold_duration INTERVAL,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    notes TEXT,
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_performance_period_type ON performance_metrics(period_type);
CREATE INDEX idx_performance_period_start ON performance_metrics(period_start);
CREATE INDEX idx_performance_period_end ON performance_metrics(period_end);
CREATE INDEX idx_performance_created ON performance_metrics(created_at);
CREATE UNIQUE INDEX idx_performance_unique_period ON performance_metrics(period_type, period_start);

-- ============================================
-- VIEWS
-- ============================================

-- Active opportunities view
CREATE VIEW active_opportunities AS
SELECT 
    o.*,
    m.asset,
    m.expiration as market_expiration,
    m.status as market_status
FROM opportunities o
JOIN markets m ON o.market_id = m.id
WHERE o.status IN ('detected', 'analyzing', 'approved')
    AND o.expires_at > NOW();

-- Open positions view
CREATE VIEW open_positions AS
SELECT 
    p.*,
    m.asset,
    m.expiration as market_expiration
FROM positions p
JOIN markets m ON p.market_id = m.id
WHERE p.status = 'open';

-- Daily performance summary view
CREATE VIEW daily_performance_summary AS
SELECT 
    DATE_TRUNC('day', created_at) as date,
    COUNT(*) as total_trades,
    SUM(CASE WHEN realized_pnl > 0 THEN 1 ELSE 0 END) as winning_trades,
    SUM(CASE WHEN realized_pnl < 0 THEN 1 ELSE 0 END) as losing_trades,
    SUM(realized_pnl) as total_pnl,
    SUM(total_fees) as total_fees,
    SUM(net_pnl) as net_pnl,
    AVG(realized_pnl) as avg_pnl_per_trade
FROM positions
WHERE status = 'closed'
GROUP BY DATE_TRUNC('day', created_at)
ORDER BY date DESC;

-- ============================================
-- FUNCTIONS
-- ============================================

-- Update timestamp function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers for updated_at
CREATE TRIGGER update_markets_updated_at BEFORE UPDATE ON markets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_opportunities_updated_at BEFORE UPDATE ON opportunities
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_trades_updated_at BEFORE UPDATE ON trades
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_positions_updated_at BEFORE UPDATE ON positions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_performance_metrics_updated_at BEFORE UPDATE ON performance_metrics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Calculate position P&L function
CREATE OR REPLACE FUNCTION calculate_position_pnl()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'closed' AND NEW.exit_price IS NOT NULL THEN
        -- Calculate realized P&L
        IF NEW.side = 'buy' THEN
            NEW.realized_pnl := (NEW.exit_price - NEW.entry_price) * NEW.exit_size - NEW.total_fees;
            NEW.realized_pnl_percent := CASE 
                WHEN NEW.entry_price > 0 THEN ((NEW.exit_price - NEW.entry_price) / NEW.entry_price) * 100
                ELSE 0 
            END;
        ELSE -- sell
            NEW.realized_pnl := (NEW.entry_price - NEW.exit_price) * NEW.exit_size - NEW.total_fees;
            NEW.realized_pnl_percent := CASE 
                WHEN NEW.entry_price > 0 THEN ((NEW.entry_price - NEW.exit_price) / NEW.entry_price) * 100
                ELSE 0 
            END;
        END IF;
        
        -- Calculate net P&L
        NEW.net_pnl := NEW.realized_pnl;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_position_pnl_trigger
    BEFORE UPDATE ON positions
    FOR EACH ROW
    EXECUTE FUNCTION calculate_position_pnl();

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================

-- Enable RLS on all tables
ALTER TABLE markets ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_metrics ENABLE ROW LEVEL SECURITY;

-- Create policies (allow all for service role, restrict for anon)
CREATE POLICY markets_service_policy ON markets
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY opportunities_service_policy ON opportunities
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY trades_service_policy ON trades
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY positions_service_policy ON positions
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY performance_metrics_service_policy ON performance_metrics
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================
-- COMMENTS
-- ============================================

COMMENT ON TABLE markets IS 'Polymarket prediction markets';
COMMENT ON TABLE opportunities IS 'Detected arbitrage opportunities';
COMMENT ON TABLE trades IS 'Executed trades on Polymarket';
COMMENT ON TABLE positions IS 'Active and closed trading positions';
COMMENT ON TABLE performance_metrics IS 'Aggregated performance statistics by time period';
