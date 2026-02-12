/**
 * Zustand Store for Application State
 */

import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { 
  ArbitrageOpportunity, 
  Market, 
  Trade, 
  PerformanceStats,
  OrderBook 
} from '@/types';

interface AppState {
  // Markets
  markets: Market[];
  isLoadingMarkets: boolean;
  selectedMarket: Market | null;
  setMarkets: (markets: Market[]) => void;
  setIsLoadingMarkets: (loading: boolean) => void;
  setSelectedMarket: (market: Market | null) => void;

  // Order Books
  orderBooks: Map<string, OrderBook>;
  setOrderBook: (tokenId: string, orderBook: OrderBook) => void;
  getOrderBook: (tokenId: string) => OrderBook | undefined;

  // Arbitrage Opportunities
  opportunities: ArbitrageOpportunity[];
  isScanning: boolean;
  lastScanTime: number | null;
  setOpportunities: (opportunities: ArbitrageOpportunity[]) => void;
  addOpportunity: (opportunity: ArbitrageOpportunity) => void;
  removeOpportunity: (id: string) => void;
  setIsScanning: (scanning: boolean) => void;
  setLastScanTime: (time: number) => void;

  // Trades
  trades: Trade[];
  activeTrade: Trade | null;
  setTrades: (trades: Trade[]) => void;
  addTrade: (trade: Trade) => void;
  updateTrade: (id: string, updates: Partial<Trade>) => void;
  setActiveTrade: (trade: Trade | null) => void;

  // Performance
  performanceMetrics: PerformanceStats | null;
  isLoadingMetrics: boolean;
  setPerformanceMetrics: (metrics: PerformanceStats) => void;
  setIsLoadingMetrics: (loading: boolean) => void;

  // UI State
  sidebarOpen: boolean;
  activeTab: 'markets' | 'arbitrage' | 'trades' | 'performance';
  darkMode: boolean;
  setSidebarOpen: (open: boolean) => void;
  setActiveTab: (tab: 'markets' | 'arbitrage' | 'trades' | 'performance') => void;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;

  // Bot Settings
  botEnabled: boolean;
  autoExecute: boolean;
  minSpread: number;
  maxPositions: number;
  setBotEnabled: (enabled: boolean) => void;
  setAutoExecute: (auto: boolean) => void;
  setMinSpread: (spread: number) => void;
  setMaxPositions: (max: number) => void;

  // Connection Status
  isConnected: boolean;
  lastError: string | null;
  setIsConnected: (connected: boolean) => void;
  setLastError: (error: string | null) => void;
}

export const useAppStore = create<AppState>()(
  devtools(
    persist(
      (set, get) => ({
        // Markets
        markets: [],
        isLoadingMarkets: false,
        selectedMarket: null,
        setMarkets: (markets) => set({ markets }),
        setIsLoadingMarkets: (isLoadingMarkets) => set({ isLoadingMarkets }),
        setSelectedMarket: (selectedMarket) => set({ selectedMarket }),

        // Order Books
        orderBooks: new Map(),
        setOrderBook: (tokenId, orderBook) => {
          const newMap = new Map(get().orderBooks);
          newMap.set(tokenId, orderBook);
          set({ orderBooks: newMap });
        },
        getOrderBook: (tokenId) => get().orderBooks.get(tokenId),

        // Arbitrage Opportunities
        opportunities: [],
        isScanning: false,
        lastScanTime: null,
        setOpportunities: (opportunities) => set({ opportunities }),
        addOpportunity: (opportunity) => {
          const current = get().opportunities;
          // Avoid duplicates
          if (!current.find(o => o.id === opportunity.id)) {
            set({ opportunities: [opportunity, ...current].slice(0, 50) });
          }
        },
        removeOpportunity: (id) => {
          set({ 
            opportunities: get().opportunities.filter(o => o.id !== id) 
          });
        },
        setIsScanning: (isScanning) => set({ isScanning }),
        setLastScanTime: (lastScanTime) => set({ lastScanTime }),

        // Trades
        trades: [],
        activeTrade: null,
        setTrades: (trades) => set({ trades }),
        addTrade: (trade) => {
          set({ trades: [trade, ...get().trades] });
        },
        updateTrade: (id, updates) => {
          set({
            trades: get().trades.map(t => 
              t.id === id ? { ...t, ...updates } : t
            )
          });
        },
        setActiveTrade: (activeTrade) => set({ activeTrade }),

        // Performance
        performanceMetrics: null,
        isLoadingMetrics: false,
        setPerformanceMetrics: (performanceMetrics) => set({ performanceMetrics }),
        setIsLoadingMetrics: (isLoadingMetrics) => set({ isLoadingMetrics }),

        // UI State
        sidebarOpen: true,
        activeTab: 'markets',
        darkMode: true,
        setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
        setActiveTab: (activeTab) => set({ activeTab }),
        setDarkMode: (darkMode) => set({ darkMode }),
        toggleDarkMode: () => set({ darkMode: !get().darkMode }),

        // Bot Settings
        botEnabled: false,
        autoExecute: false,
        minSpread: 1.5,
        maxPositions: 5,
        setBotEnabled: (botEnabled) => set({ botEnabled }),
        setAutoExecute: (autoExecute) => set({ autoExecute }),
        setMinSpread: (minSpread) => set({ minSpread }),
        setMaxPositions: (maxPositions) => set({ maxPositions }),

        // Connection Status
        isConnected: false,
        lastError: null,
        setIsConnected: (isConnected) => set({ isConnected }),
        setLastError: (lastError) => set({ lastError }),
      }),
      {
        name: 'polymarket-arbitrage-storage',
        partialize: (state) => ({
          darkMode: state.darkMode,
          botEnabled: state.botEnabled,
          autoExecute: state.autoExecute,
          minSpread: state.minSpread,
          maxPositions: state.maxPositions,
          activeTab: state.activeTab,
        }),
      }
    )
  )
);
