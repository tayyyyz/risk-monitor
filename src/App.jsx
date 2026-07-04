import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldAlert,
  TrendingUp,
  Percent,
  Activity,
  RefreshCw,
  AlertTriangle,
  Coins,
  Sliders,
  HelpCircle,
  Play,
  RotateCcw,
  Layers
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Doughnut, Line, Bar } from 'react-chartjs-2';

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const API_BASE_URL = 'http://localhost:8000';

const ASSETS = [
  { id: 'SPY', name: 'S&P 500 ETF', desc: 'US Large-Cap', color: '#00a8ff' },
  { id: 'QQQ', name: 'NASDAQ 100 ETF', desc: 'Tech Growth', color: '#00ecff' },
  { id: 'AAPL', name: 'Apple Inc.', desc: 'Single Tech Stock', color: '#9c27b0' },
  { id: 'TLT', name: 'Treasury Bond ETF', desc: 'Long-Term Bonds', color: '#ff9f43' },
  { id: 'GLD', name: 'Gold ETF', desc: 'Commodity Haven', color: '#fbc531' },
  { id: 'BTC', name: 'Bitcoin', desc: 'Cryptocurrency', color: '#ff4757' },
  { id: 'USD', name: 'Cash (US Dollar)', desc: 'Zero Volatility', color: '#7f8c8d' },
];

const PRESETS = {
  conservative: { SPY: 10, QQQ: 0, AAPL: 0, TLT: 50, GLD: 10, BTC: 0, USD: 30 },
  balanced: { SPY: 40, QQQ: 20, AAPL: 10, TLT: 20, GLD: 10, BTC: 0, USD: 0 },
  aggressive: { SPY: 30, QQQ: 35, AAPL: 15, TLT: 0, GLD: 0, BTC: 20, USD: 0 },
  crypto_heavy: { SPY: 0, QQQ: 0, AAPL: 0, TLT: 0, GLD: 0, BTC: 100, USD: 0 },
  all_cash: { SPY: 0, QQQ: 0, AAPL: 0, TLT: 0, GLD: 0, BTC: 0, USD: 100 }
};

export default function App() {
  // Inputs
  const [weights, setWeights] = useState({
    SPY: 40, QQQ: 20, AAPL: 10, TLT: 20, GLD: 10, BTC: 0, USD: 0
  });
  const [confidenceLevel, setConfidenceLevel] = useState(0.95);
  const [holdingPeriod, setHoldingPeriod] = useState(1);
  const [customShock, setCustomShock] = useState(-15);

  // States for API output
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  // Debounce API calls
  const debounceTimer = useRef(null);

  // Normalize weights local helper
  const getTotalWeights = () => {
    return Object.values(weights).reduce((a, b) => a + b, 0);
  };

  const handleWeightChange = (assetId, val) => {
    setWeights(prev => ({
      ...prev,
      [assetId]: parseInt(val) || 0
    }));
  };

  const applyPreset = (presetName) => {
    if (PRESETS[presetName]) {
      setWeights(PRESETS[presetName]);
    }
  };

  const normalizeWeights = () => {
    const total = getTotalWeights();
    if (total === 0) {
      setWeights({ SPY: 0, QQQ: 0, AAPL: 0, TLT: 0, GLD: 0, BTC: 0, USD: 100 });
      return;
    }
    const newWeights = {};
    ASSETS.forEach(asset => {
      const share = (weights[asset.id] / total) * 100;
      newWeights[asset.id] = Math.round(share);
    });
    // Adjust rounding difference
    const newTotal = Object.values(newWeights).reduce((a, b) => a + b, 0);
    if (newTotal !== 100 && newTotal > 0) {
      newWeights['SPY'] = Math.max(0, newWeights['SPY'] + (100 - newTotal));
    }
    setWeights(newWeights);
  };

  const setEqualWeights = () => {
    const activeCount = ASSETS.length;
    const equalShare = Math.floor(100 / activeCount);
    const newWeights = {};
    ASSETS.forEach(asset => {
      newWeights[asset.id] = equalShare;
    });
    newWeights['SPY'] += 100 - (equalShare * activeCount); // add remainder
    setWeights(newWeights);
  };

  // Fetch analysis data from API
  const fetchAnalysis = async (currentWeights, currentConf, currentHold, currentShock) => {
    try {
      setLoading(true);
      setError(null);

      // Convert weights to decimal fractions for backend
      const total = Object.values(currentWeights).reduce((a, b) => a + b, 0);
      const decWeights = {};
      ASSETS.forEach(asset => {
        decWeights[asset.id] = total > 0 ? currentWeights[asset.id] / total : 0;
      });

      const response = await fetch(`${API_BASE_URL}/api/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weights: decWeights,
          confidence_level: parseFloat(currentConf),
          holding_period: parseInt(currentHold),
          custom_shock_pct: parseFloat(currentShock)
        })
      });

      if (!response.ok) {
        throw new Error('API server returned an error calculating risk metrics.');
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Trigger fetch with debouncing
  useEffect(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      fetchAnalysis(weights, confidenceLevel, holdingPeriod, customShock);
    }, 300); // 300ms debounce

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [weights, confidenceLevel, holdingPeriod, customShock]);

  // Chart configuration utilities
  const getDoughnutData = () => {
    if (!data) return { labels: [], datasets: [] };
    const w = data.normalized_weights;

    // Sort so non-zero weights come first visually
    const sortedAssets = [...ASSETS].sort((a, b) => (w[b.id] || 0) - (w[a.id] || 0));

    return {
      labels: sortedAssets.map(a => `${a.name} (${(w[a.id] * 100).toFixed(1)}%)`),
      datasets: [{
        data: sortedAssets.map(a => w[a.id] * 100),
        backgroundColor: sortedAssets.map(a => a.color),
        borderColor: 'rgba(255, 255, 255, 0.05)',
        borderWidth: 1,
        hoverOffset: 4
      }]
    };
  };

  const getLineData = () => {
    if (!data) return { labels: [], datasets: [] };
    const path = data.historical_path;

    // Sub-sample to keep chart clean if needed
    return {
      labels: path.map(d => `Day ${d.day}`),
      datasets: [{
        label: 'Portfolio Value ($)',
        data: path.map(d => d.value),
        fill: true,
        borderColor: '#00f099',
        borderWidth: 2,
        backgroundColor: 'rgba(0, 240, 153, 0.04)',
        tension: 0.2,
        pointRadius: 0,
        pointHoverRadius: 4,
      }]
    };
  };

  const getHistogramData = () => {
    if (!data) return { labels: [], datasets: [] };
    const hist = data.histogram_data;
    const centers = hist.bin_centers;
    const counts = hist.counts;
    const varThreshold = hist.var_threshold;

    // Color bars red if they are below the daily VaR threshold (worse losses)
    const backgroundColors = centers.map(c =>
      c < varThreshold ? 'rgba(255, 51, 102, 0.75)' : 'rgba(0, 168, 255, 0.55)'
    );

    const borderColors = centers.map(c =>
      c < varThreshold ? 'rgb(255, 51, 102)' : 'rgb(0, 168, 255)'
    );

    return {
      labels: centers.map(c => `${(c * 100).toFixed(2)}%`),
      datasets: [{
        label: 'Frequency (Days)',
        data: counts,
        backgroundColor: backgroundColors,
        borderColor: borderColors,
        borderWidth: 1,
        barPercentage: 1.0,
        categoryPercentage: 1.0
      }]
    };
  };

  const getMonteCarloData = () => {
    if (!data) return { labels: [], datasets: [] };
    const mc = data.monte_carlo;
    const steps = mc.steps;

    // Build datasets: Median (50th), bands (p5-p95, p25-p75) and a few random sample paths
    const datasets = [
      {
        label: 'Median Path (50th)',
        data: mc.p50,
        borderColor: '#00a8ff',
        borderWidth: 2.5,
        fill: false,
        pointRadius: 0
      },
      {
        label: '95th Percentile (Upper Bound)',
        data: mc.p95,
        borderColor: 'rgba(0, 240, 153, 0.4)',
        borderWidth: 1,
        borderDash: [5, 5],
        fill: false,
        pointRadius: 0
      },
      {
        label: '5th Percentile (Lower Bound / VaR)',
        data: mc.p5,
        borderColor: 'rgba(255, 51, 102, 0.5)',
        borderWidth: 1.5,
        borderDash: [5, 5],
        fill: false,
        pointRadius: 0
      }
    ];

    // Add 3 sample paths for showing individual random walks
    mc.sample_paths.slice(0, 3).forEach((path, i) => {
      datasets.push({
        label: `Simulated Path ${i + 1}`,
        data: path,
        borderColor: 'rgba(255, 255, 255, 0.15)',
        borderWidth: 1,
        fill: false,
        pointRadius: 0
      });
    });

    return {
      labels: steps.map(s => `Day ${s}`),
      datasets
    };
  };

  const totalInputWeights = getTotalWeights();
  const isWeightsMismatch = totalInputWeights !== 100;

  return (
    <div className="app-container">
      {/* Sidebar Controls */}
      <aside className="sidebar">
        <div className="logo-section">
          <img width="28" height="28" src="https://img.icons8.com/liquid-glass/48/laptop-coding.png" alt="laptop-coding" className="logo-icon" />
          <span className="logo-text">Risk-Monitor</span>
        </div>

        {/* Portfolio Presets */}
        <div className="config-group">
          <h2 className="config-title">Portfolio Presets</h2>
          <div className="presets-container">
            <button onClick={() => applyPreset('conservative')} className="preset-btn conservative">
              <span className="preset-btn-icon">
                <Layers size={16} style={{ color: '#ff9f43' }} />
              </span>
              <span className="preset-btn-content">
                <span className="preset-btn-label">Conservative</span>
                <span className="preset-btn-desc">Bonds + Cash heavy, low risk</span>
              </span>
            </button>
            <button onClick={() => applyPreset('balanced')} className="preset-btn balanced">
              <span className="preset-btn-icon">
                <Layers size={16} style={{ color: '#00b4ff' }} />
              </span>
              <span className="preset-btn-content">
                <span className="preset-btn-label">Balanced Growth</span>
                <span className="preset-btn-desc">Diversified stocks & bonds</span>
              </span>
            </button>
            <button onClick={() => applyPreset('aggressive')} className="preset-btn aggressive">
              <span className="preset-btn-icon">
                <Layers size={16} style={{ color: '#ff2d6b' }} />
              </span>
              <span className="preset-btn-content">
                <span className="preset-btn-label">Aggressive Growth</span>
                <span className="preset-btn-desc">High-growth equities + BTC</span>
              </span>
            </button>
            <button onClick={() => applyPreset('crypto_heavy')} className="preset-btn crypto">
              <span className="preset-btn-icon">
                <Coins size={16} style={{ color: '#a855f7' }} />
              </span>
              <span className="preset-btn-content">
                <span className="preset-btn-label">Crypto Heavy</span>
                <span className="preset-btn-desc">100% Bitcoin exposure</span>
              </span>
            </button>
            <button onClick={() => applyPreset('all_cash')} className="preset-btn cash">
              <span className="preset-btn-icon">
                <Layers size={16} style={{ color: '#7f8fa8' }} />
              </span>
              <span className="preset-btn-content">
                <span className="preset-btn-label">All Cash</span>
                <span className="preset-btn-desc">Zero volatility, USD only</span>
              </span>
            </button>
          </div>
        </div>

        {/* Portfolio Construction */}
        <div className="config-group" style={{ flexGrow: 1 }}>
          <h2 className="config-title">Asset Allocation</h2>
          <div className="asset-sliders-list">
            {ASSETS.map(asset => (
              <div key={asset.id} className="control-item">
                <div className="asset-label-row">
                  <span className="asset-ticker" style={{ background: `${asset.color}22`, color: asset.color, borderColor: `${asset.color}55` }}>{asset.id}</span>
                  <div className="asset-name-group">
                    <span className="asset-full-name">{asset.name}</span>
                    <span className="asset-desc-text">{asset.desc}</span>
                  </div>
                  <span className="asset-weight-val" style={{ color: asset.color }}>{weights[asset.id]}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={weights[asset.id]}
                  onChange={(e) => handleWeightChange(asset.id, e.target.value)}
                  style={{
                    background: `linear-gradient(to right, ${asset.color} 0%, ${asset.color} ${weights[asset.id]}%, rgba(255,255,255,0.08) ${weights[asset.id]}%, rgba(255,255,255,0.08) 100%)`
                  }}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: isWeightsMismatch ? '#ff3366' : '#00f099' }}>
              <span>Total Allocated:</span>
              <span style={{ fontWeight: '700' }}>{totalInputWeights}%</span>
            </div>

            {isWeightsMismatch && (
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.7rem', color: '#ff3366' }}>
                <AlertTriangle size={12} />
                <span>Allocation must sum to 100% (Backend will auto-normalize weights)</span>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button onClick={normalizeWeights} className="reset-btn">
                <RefreshCw size={12} /> Rebalance
              </button>
              <button onClick={setEqualWeights} className="reset-btn">
                <Sliders size={12} /> Equal Share
              </button>
            </div>
          </div>
        </div>

        {/* Global Settings */}
        <div className="config-group">
          <h2 className="config-title">Risk Settings</h2>

          {/* Confidence Level */}
          <div className="control-item">
            <div className="control-label">
              <span>Confidence Level</span>
              <span className="val">{(confidenceLevel * 100).toFixed(0)}%</span>
            </div>
            <div className="tab-selector">
              <button
                onClick={() => setConfidenceLevel(0.90)}
                className={`tab-btn ${confidenceLevel === 0.90 ? 'active' : ''}`}
              >
                90%
              </button>
              <button
                onClick={() => setConfidenceLevel(0.95)}
                className={`tab-btn ${confidenceLevel === 0.95 ? 'active' : ''}`}
              >
                95%
              </button>
              <button
                onClick={() => setConfidenceLevel(0.99)}
                className={`tab-btn ${confidenceLevel === 0.99 ? 'active' : ''}`}
              >
                99%
              </button>
            </div>
          </div>

          {/* Holding Period */}
          <div className="control-item">
            <div className="control-label">
              <span>Time Horizon</span>
              <span className="val">{holdingPeriod} Day{holdingPeriod > 1 ? 's' : ''}</span>
            </div>
            <div className="tab-selector" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button
                onClick={() => setHoldingPeriod(1)}
                className={`tab-btn ${holdingPeriod === 1 ? 'active' : ''}`}
              >
                1 Day
              </button>
              <button
                onClick={() => setHoldingPeriod(10)}
                className={`tab-btn ${holdingPeriod === 10 ? 'active' : ''}`}
              >
                10 Days
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* main Display Dashboard */}
      <main className="main-content">
        {/* Header */}
        <header className="header-panel">
          <div className="header-title">
            <h1>Risk-Monitor Dashboard</h1>
            <p>Quantitative analysis, Value at Risk (VaR) estimation, Monte Carlo projections & Stress-Testing</p>
          </div>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <div className="glass-panel status-badge-panel" style={{ fontSize: '0.85rem', color: varColor(), padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.6rem', borderColor: `${varColor()}44` }}>
              <span className="status-dot" style={{ background: varColor(), boxShadow: `0 0 8px ${varColor()}` }} />
              <span style={{ fontWeight: 700 }}>Status:</span>
              <span>{varStatus()}</span>
            </div>
          </div>
        </header>

        {error && (
          <div className="glass-panel glow-red" style={{ borderColor: 'var(--accent-red)', background: 'rgba(255, 51, 102, 0.05)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <AlertTriangle size={24} style={{ color: 'var(--accent-red)' }} />
            <div>
              <h3 style={{ fontWeight: '700' }}>Error connecting to Backend Engine</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>{error}. Make sure the FastAPI python server is running on port 8000.</p>
            </div>
          </div>
        )}

        {/* Dashboard Content */}
        {loading && !data ? (
          <div className="loading-overlay">
            <div className="spinner"></div>
            <span>Computing portfolio historical parameters and simulation runs...</span>
          </div>
        ) : data ? (
          <>
            {/* Metrics Ribbon */}
            <section className="metrics-grid">
              {/* Return Card */}
              <div className={`glass-panel metric-card animate-slide ${data.metrics.annualized_return >= 0 ? 'green' : 'red'}`} style={{ animationDelay: '0.0s' }}>
                <div className="metric-header">
                  <span>Annualized Return</span>
                  <TrendingUp size={16} />
                </div>
                <div className="metric-val">
                  {(data.metrics.annualized_return * 100).toFixed(2)}%
                </div>
                <div className="metric-footer">
                  Expected growth over 252 trading days
                </div>
              </div>

              {/* Volatility Card */}
              <div className="glass-panel metric-card orange animate-slide" style={{ animationDelay: '0.1s' }}>
                <div className="metric-header">
                  <span>Annual Volatility</span>
                  <Percent size={16} />
                </div>
                <div className="metric-val">
                  {(data.metrics.annualized_volatility * 100).toFixed(2)}%
                </div>
                <div className="metric-footer">
                  Portfolio dispersion (Standard Deviation)
                </div>
              </div>

              {/* Sharpe Ratio Card */}
              <div className="glass-panel metric-card animate-slide" style={{ animationDelay: '0.2s' }}>
                <div className="metric-header">
                  <span>Sharpe Ratio</span>
                  <HelpCircle size={16} />
                </div>
                <div className="metric-val" style={{ color: data.metrics.sharpe_ratio >= 1.0 ? 'var(--accent-green)' : data.metrics.sharpe_ratio >= 0 ? 'var(--text-primary)' : 'var(--accent-red)' }}>
                  {data.metrics.sharpe_ratio.toFixed(2)}
                </div>
                <div className="metric-footer">
                  Risk-adjusted return (rf = 3.0%)
                </div>
              </div>

              {/* Max Drawdown Card */}
              <div className="glass-panel metric-card red animate-slide" style={{ animationDelay: '0.3s' }}>
                <div className="metric-header">
                  <span>Max Drawdown</span>
                  <AlertTriangle size={16} />
                </div>
                <div className="metric-val" style={{ color: 'var(--accent-red)' }}>
                  {(data.metrics.max_drawdown * 100).toFixed(2)}%
                </div>
                <div className="metric-footer">
                  Worst peak-to-trough historical drop
                </div>
              </div>

              {/* Value at Risk Card */}
              <div className="glass-panel metric-card red animate-slide" style={{ animationDelay: '0.4s' }}>
                <div className="metric-header">
                  <span>Value at Risk (VaR)</span>
                  <ShieldAlert size={16} />
                </div>
                <div className="metric-val" style={{ color: 'var(--accent-red)' }}>
                  {(data.metrics.var_historical * 100).toFixed(2)}%
                </div>
                <div className="metric-footer font-semibold">
                  {holdingPeriod}-Day {(confidenceLevel * 100).toFixed(0)}% Hist. max loss
                </div>
              </div>

              {/* Conditional VaR Card */}
              <div className="glass-panel metric-card red animate-slide" style={{ animationDelay: '0.5s' }}>
                <div className="metric-header">
                  <span>Expected Shortfall (CVaR)</span>
                  <ShieldAlert size={16} style={{ opacity: 0.8 }} />
                </div>
                <div className="metric-val" style={{ color: '#ff3366' }}>
                  {(data.metrics.cvar_historical * 100).toFixed(2)}%
                </div>
                <div className="metric-footer">
                  Average loss in the worst {((1 - confidenceLevel) * 100).toFixed(0)}% of times
                </div>
              </div>
            </section>

            {/* Visualizations Grid 1: Allocation and Performance */}
            <section className="viz-grid">
              {/* Historical Growth Chart */}
              <div className="glass-panel glow-blue">
                <div className="chart-title">
                  <TrendingUp size={18} className="logo-icon" />
                  <span>Historical Portfolio Performance Growth ($10k base)</span>
                </div>
                <div className="chart-container">
                  <Line
                    data={getLineData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: { display: false, grid: { display: false } },
                        y: {
                          grid: { color: 'rgba(255,255,255,0.05)' },
                          ticks: { color: '#94a3b8', font: { size: 10 } }
                        }
                      }
                    }}
                  />
                </div>
              </div>

              {/* Allocation Panel — Donut + Bars combined */}
              <div className="glass-panel glow-blue allocation-breakdown-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="chart-title">
                  <Coins size={18} className="logo-icon" />
                  <span>Asset Allocation</span>
                </div>

                {/* Doughnut chart */}
                <div style={{ position: 'relative', width: '100%', height: '220px' }}>
                  <Doughnut
                    data={getDoughnutData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      cutout: '65%',
                      plugins: {
                        legend: {
                          display: false
                        },
                        tooltip: {
                          callbacks: {
                            label: (ctx) => ` ${ctx.label.split(' (')[0]}: ${ctx.parsed.toFixed(1)}%`
                          }
                        }
                      }
                    }}
                  />
                  {/* Center label */}
                  <div style={{
                    position: 'absolute', top: '50%', left: '50%',
                    transform: 'translate(-50%, -50%)',
                    textAlign: 'center', pointerEvents: 'none'
                  }}>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
                      {data ? Object.values(data.normalized_weights).filter(v => v > 0).length : 0}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '2px' }}>Assets</div>
                  </div>
                </div>

                {/* Stacked rainbow bar */}
                <div className="allocation-stack-bar">
                  {data && (() => {
                    const w = data.normalized_weights;
                    return ASSETS
                      .filter(a => (w[a.id] || 0) > 0)
                      .sort((a, b) => (w[b.id] || 0) - (w[a.id] || 0))
                      .map(asset => (
                        <div
                          key={asset.id}
                          className="allocation-stack-segment"
                          style={{ width: `${(w[asset.id] * 100).toFixed(1)}%`, background: asset.color }}
                          title={`${asset.name}: ${(w[asset.id] * 100).toFixed(1)}%`}
                        />
                      ))
                  })()}
                </div>

                {/* Per-asset legend rows */}
                <div className="allocation-rows">
                  {data && (() => {
                    const w = data.normalized_weights;
                    return ASSETS
                      .filter(a => (w[a.id] || 0) > 0)
                      .sort((a, b) => (w[b.id] || 0) - (w[a.id] || 0))
                      .map(asset => (
                        <div key={asset.id} className="allocation-row">
                          <div className="allocation-row-header">
                            {/* Color dot */}
                            <span className="allocation-dot" style={{ background: asset.color, boxShadow: `0 0 7px ${asset.color}` }} />
                            {/* Name + description stacked */}
                            <span className="allocation-name-block">
                              <span className="allocation-asset-name">{asset.name}</span>
                              <span className="allocation-asset-desc">{asset.desc}</span>
                            </span>
                            {/* Ticker badge + percentage */}
                            <span className="allocation-right">
                              <span className="allocation-ticker" style={{ color: asset.color, borderColor: `${asset.color}55`, background: `${asset.color}18` }}>
                                {asset.id}
                              </span>
                              <span className="allocation-pct" style={{ color: asset.color }}>
                                {(w[asset.id] * 100).toFixed(1)}%
                              </span>
                            </span>
                          </div>
                          {/* Progress bar, indented under the name */}
                          <div className="allocation-bar-track">
                            <div
                              className="allocation-bar-fill"
                              style={{
                                width: `${(w[asset.id] * 100).toFixed(1)}%`,
                                background: `linear-gradient(90deg, ${asset.color}bb, ${asset.color})`,
                                boxShadow: `0 0 8px ${asset.color}55`,
                              }}
                            />
                          </div>
                        </div>
                      ))
                  })()}
                </div>
              </div>
            </section>

            {/* Visualizations Grid 2: Histograms & Monte Carlo */}
            <section className="viz-grid">
              {/* Return Distribution Histogram */}
              <div className="glass-panel glow-green">
                <div className="chart-title">
                  <Activity size={18} style={{ color: 'var(--accent-green)' }} />
                  <span>Daily Return Distribution (Tail Risk highlighted in red)</span>
                </div>
                <div className="chart-container">
                  <Bar
                    data={getHistogramData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                      scales: {
                        x: {
                          grid: { display: false },
                          ticks: { display: false, color: '#94a3b8' }
                        },
                        y: {
                          grid: { color: 'rgba(255,255,255,0.05)' },
                          ticks: { color: '#94a3b8', font: { size: 10 } }
                        }
                      }
                    }}
                  />
                </div>
                <div style={{ marginTop: '0.75rem', fontSize: '0.75rem', color: 'var(--text-secondary)', textAlign: 'center', display: 'flex', justifyContent: 'center', gap: '1.5rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <span style={{ display: 'inline-block', width: '12px', height: '12px', background: 'rgba(0, 168, 255, 0.65)', border: '1px solid rgb(0, 168, 255)' }}></span> Standard returns
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <span style={{ display: 'inline-block', width: '12px', height: '12px', background: 'rgba(255, 51, 102, 0.75)', border: '1px solid rgb(255, 51, 102)' }}></span> Loss Exceeds Daily VaR limit
                  </span>
                </div>
              </div>

              {/* Monte Carlo Fan Chart */}
              <div className="glass-panel glow-blue">
                <div className="chart-title">
                  <Play size={18} className="logo-icon" />
                  <span>Monte Carlo 1-Year Projections (90% Confidence Fan)</span>
                </div>
                <div className="chart-container">
                  <Line
                    data={getMonteCarloData()}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: {
                          position: 'bottom',
                          labels: { color: '#94a3b8', boxWidth: 10, font: { size: 9 } }
                        }
                      },
                      scales: {
                        x: { display: false, grid: { display: false } },
                        y: {
                          grid: { color: 'rgba(255,255,255,0.05)' },
                          ticks: { color: '#94a3b8', font: { size: 10 } }
                        }
                      }
                    }}
                  />
                </div>
              </div>
            </section>

            {/* Stress Testing Section */}
            <section className="config-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="config-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>Stress Testing Hub</h2>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', width: '380px' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>Custom Shock:</span>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    value={customShock}
                    onChange={(e) => setCustomShock(e.target.value)}
                    style={{
                      background: `linear-gradient(to right, var(--accent-red) 0%, var(--accent-red) ${customShock >= 0 ? 50 : 50 + customShock}%, rgba(255,255,255,0.1) ${customShock >= 0 ? 50 : 50 + customShock}%, rgba(255,255,255,0.1) 100%)`
                    }}
                  />
                  <span className="val" style={{ fontSize: '0.85rem', fontWeight: '700', fontFamily: 'monospace', color: customShock < 0 ? 'var(--accent-red)' : 'var(--accent-green)', minWidth: '45px', textAlign: 'right' }}>
                    {customShock >= 0 ? '+' : ''}{customShock}%
                  </span>
                </div>
              </div>

              <div className="stress-grid">
                {data.stress_tests.map(sc => (
                  <div key={sc.id} className={`glass-panel stress-card severity-${sc.severity}`}>
                    <div className="stress-card-header">
                      <span className="stress-card-name">{sc.name}</span>
                      <span className="severity-badge">{sc.severity}</span>
                    </div>
                    <p className="stress-desc">{sc.desc}</p>
                    <div className="stress-impact">
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Estimated Impact</span>
                      <div style={{ textAlign: 'right' }}>
                        <div className={`impact-pct ${sc.shock_return < 0 ? 'negative' : 'positive'}`}>
                          {(sc.shock_return * 100).toFixed(1)}%
                        </div>
                        <div className="impact-val">
                          Ending: ${(sc.portfolio_value).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );

  function varColor() {
    if (!data) return 'var(--accent-blue)';

    const v = Math.abs(Number(data.metrics.var_historical));
    const c = Math.abs(Number(data.metrics.cvar_historical));
    const d = Math.abs(Number(data.metrics.max_drawdown));

    const risk = (v * 0.3) + (c * 0.4) + (d * 0.3);

    if (risk >= 0.10) return 'var(--accent-red)';
    if (risk >= 0.05) return 'var(--accent-orange)';
    return 'var(--accent-green)';
  }

  function varStatus() {
    if (!data) return 'Loading...';

    const v = Math.abs(Number(data.metrics.var_historical));
    const c = Math.abs(Number(data.metrics.cvar_historical));
    const d = Math.abs(Number(data.metrics.max_drawdown));

    const risk = (v * 0.3) + (c * 0.4) + (d * 0.3);

    console.log("Risk:", risk);

    if (risk >= 0.10) return 'Critical';
    if (risk >= 0.05) return 'Moderated';
    return 'Ready';
  }
}
