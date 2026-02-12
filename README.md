# Polymarket Arbitrage Bot

Production-ready arbitrage bot for Polymarket 15-minute BTC/ETH/SOL prediction markets.

## Features

- **Real-time Arbitrage Detection** - Scans markets for price discrepancies
- **CLOB Integration** - Full Polymarket Central Limit Order Book API client
- **Visual Dashboard** - Dark mode, crypto-native UI with real-time updates
- **Performance Tracking** - P&L, win rate, trade history
- **WebSocket Support** - Live order book and trade updates
- **Risk Management** - Configurable spread thresholds, slippage protection

## Quick Start

```bash
# Install dependencies
npm install

# Set environment variables
cp .env.example .env.local
# Edit .env.local with your Polymarket API credentials

# Run development server
npm run dev

# Build for production
npm run build
```

## Environment Variables

```env
# Polymarket API Credentials
POLYMARKET_API_KEY=your_api_key
POLYMARKET_API_SECRET=your_api_secret
POLYMARKET_PASSPHRASE=your_passphrase

# Supabase (for trade logging)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Optional: Custom API endpoints
POLYMARKET_ENV=mainnet
```

## Architecture

```
my-app/
├── app/                 # Next.js app router
│   ├── page.tsx        # Main dashboard
│   └── layout.tsx      # Root layout
├── components/         # React components
│   ├── ui/            # shadcn/ui components
│   ├── MarketCard.tsx
│   ├── ArbitrageOpportunity.tsx
│   ├── PerformanceMetrics.tsx
│   └── TradeHistory.tsx
├── lib/
│   ├── arbitrage/     # Arbitrage detection engine
│   ├── polymarket/    # CLOB API client
│   └── db/           # Database queries
└── types/            # TypeScript definitions
```

## Trading Strategy

The bot detects two types of arbitrage:

1. **Cross-Market Arbitrage** - Price discrepancies between complementary markets (e.g., BTC UP vs BTC DOWN)
2. **Order Book Imbalance** - Large spreads within a single market

Risk controls:
- Minimum spread threshold (default: 1.5%)
- Maximum slippage protection
- Confidence scoring based on liquidity/volume
- Position limits

## Deployment

### Vercel

```bash
npm i -g vercel
vercel --prod
```

### Environment Setup

1. Create a Polymarket API key at https://polymarket.com/settings/api
2. Set up Supabase database using the schema in `lib/db/schema.sql`
3. Configure environment variables in Vercel dashboard

## License

MIT
