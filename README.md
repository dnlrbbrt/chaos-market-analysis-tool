# Chaos Theory Market Analysis System

> A quantitative research platform applying nonlinear dynamics to financial markets — detecting regime shifts, instability, and chaotic behavior before they become obvious in price.

[![Python](https://img.shields.io/badge/Python-3.10+-blue?logo=python)](https://python.org)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)
[![Status](https://img.shields.io/badge/Status-Research%20Prototype-orange)]()

---

## What It Does

Most trading systems treat markets as noisy but fundamentally linear systems. This one doesn't.

This platform borrows tools from **chaos theory and nonlinear dynamics** — the same mathematics used to study turbulence, weather, and cardiac rhythms — and applies them to financial time series. Instead of predicting prices, it characterizes the *dynamical state* of the market at any given moment:

- Is price movement **persistent** (trending) or **anti-persistent** (mean-reverting)?
- Is the system approaching a **phase transition** (crash, volatility expansion)?
- Is behavior **deterministically chaotic** or truly random?
- Which **regime** is the market in — and is it about to switch?

Those answers drive adaptive long/short/wait signals across SPY, QQQ, BTC, Oil, and Treasuries.

**This system does NOT predict prices.** It detects the *dynamical character* of markets — whether the system is trending, mean-reverting, chaotic, or approaching a phase transition.

---

## Architecture

```
chaos_market/
├── config/
│   └── settings.py          # Central configuration (all parameters)
├── data/
│   └── pipeline.py           # Data fetching (yfinance), storage (Parquet), macro events
├── chaos_metrics/
│   └── indicators.py         # Hurst, Lyapunov, fractal dimension, entropy, etc.
├── features/
│   └── phase_space.py        # State vectors, delay embedding, PCA/UMAP/t-SNE
├── regime_detection/
│   └── detectors.py          # HMM, KMeans, GMM, Transformer, Ensemble
├── models/
│   └── instability.py        # Early warning signals, instability probability
├── backtesting/
│   └── engine.py             # Signal generator, regime strategies, backtest engine
├── visualization/
│   └── plots.py              # Matplotlib static charts (dark theme)
├── main.py                   # Full pipeline orchestrator
└── dashboard.jsx             # Interactive React dashboard
```

---

## Tracked Assets

| Symbol   | Asset                    | Purpose                       |
|----------|--------------------------|-------------------------------|
| SPY      | S&P 500 ETF              | Primary equity benchmark      |
| QQQ      | Nasdaq 100 ETF           | Tech/growth proxy             |
| VIX      | Volatility Index         | Implied vol / fear gauge      |
| BTC-USD  | Bitcoin                  | Crypto / risk appetite        |
| CL=F     | WTI Oil Futures          | Commodity / inflation proxy   |
| ^TNX     | US 10Y Treasury Yield    | Rates / macro regime          |

---

## Chaos / Nonlinear Metrics

### Hurst Exponent (R/S Analysis)
- **H > 0.5**: Persistent / trending behavior
- **H ≈ 0.5**: Random walk (efficient market)
- **H < 0.5**: Anti-persistent / mean-reverting

### Lyapunov Exponent (Rosenstein's Method)
- **λ > 0**: Chaotic dynamics — sensitive to initial conditions
- **λ ≈ 0**: Periodic / quasi-periodic
- **λ < 0**: Stable / converging

### Fractal Dimension (Higuchi's Method)
- **FD ≈ 1.0**: Smooth / linear trend
- **FD ≈ 1.5**: Brownian motion
- **FD → 2.0**: Highly complex / space-filling

### Shannon Entropy
Higher entropy = more disorder, less predictable price movements.

### Volatility Clustering
Autocorrelation of squared returns — measures GARCH-like persistence.

### Autocorrelation Decay Rate
Fast decay = efficient/random; slow decay = long memory / persistent.

---

## Phase Space Construction

1. **State Vector** = [momentum, volatility, volume pressure, liquidity proxy, sentiment proxy]
2. **Time-Delay Embedding** (Takens' theorem) — reconstructs attractor from scalar time series
3. **Dimensionality Reduction** — PCA, UMAP, t-SNE for visualization
4. **Attractor Analysis** — visualize market trajectory through state space

---

## Regime Detection (Ensemble)

Four independent models vote on the current regime:

| Model               | Method                                  |
|---------------------|-----------------------------------------|
| Hidden Markov Model | Gaussian HMM (hmmlearn)                 |
| KMeans Clustering   | Centroid-based regime separation         |
| Gaussian Mixture    | Probabilistic clustering with BIC       |
| Transformer         | Self-attention sequence classification   |

### Regime Labels

| Regime               | Description                              |
|----------------------|------------------------------------------|
| Stable Trend         | Low vol, persistent direction            |
| Mean Reversion       | Anti-persistent, range-bound             |
| Volatility Expansion | Rising vol, regime transition            |
| Crash Regime         | High vol, correlated drawdowns           |

---

## Instability Detection (Early Warning)

Computes **market_instability_probability ∈ [0, 1]** from four components:

1. **Volatility Autocorrelation** — rising = building stress
2. **Cross-Asset Correlation** — spike = contagion / systemic risk
3. **Liquidity Stress** — volume collapse / spread widening
4. **Entropy Spikes** — sudden disorder increase

### Alert Levels

| Level     | Probability | Meaning                         |
|-----------|-------------|----------------------------------|
| CRITICAL  | ≥ 0.8       | Phase transition imminent        |
| HIGH      | ≥ 0.6       | Significant instability          |
| ELEVATED  | ≥ 0.4       | Moderate stress signals          |
| LOW       | ≥ 0.2       | Minor perturbations              |
| STABLE    | < 0.2       | No significant warnings          |

---

## Signal Generation

Deterministic signal output: **LONG**, **SHORT**, or **WAIT**

| Regime                | Signal Logic                                             |
|-----------------------|----------------------------------------------------------|
| Stable Trend          | LONG if positive momentum + H > 0.55; SHORT if negative |
| Mean Reversion        | LONG if oversold; SHORT if overbought                    |
| Volatility Expansion  | LONG volatility instruments if λ > 0.05                  |
| Crash Regime          | SHORT (defensive)                                        |
| Chaotic               | WAIT (reduce exposure)                                   |
| High Instability      | Override → WAIT if P > 0.75                              |

---

## Backtesting

Vectorized backtest engine with:
- Realistic transaction costs (commission + slippage)
- Position sizing proportional to regime confidence
- Full performance metrics (Sharpe, Sortino, Calmar, drawdown, win rate)

---

## Installation & Usage

```bash
pip install yfinance hmmlearn umap-learn scikit-learn pyarrow matplotlib

cd chaos_market
python main.py
```

Output files generated in `output/`:
- `dashboard_data.json` — Complete analysis data for the dashboard
- `phase_space.png` — 3D attractor visualization
- `regime_timeline.png` — Regime switching over time
- `chaos_metrics.png` — All chaos indicators
- `instability.png` — Instability probability
- `backtest.png` — Strategy performance

---

## Research Questions

This system is designed to investigate:

1. **Does the market exhibit attractor structures?**
   The phase space visualization reveals whether price dynamics cluster into distinct geometrical regions — evidence of underlying deterministic structure.

2. **Do chaos indicators increase before crashes?**
   Tracking Lyapunov exponents and entropy over time tests whether chaotic dynamics intensify before major drawdowns.

3. **Can regime detection improve risk management?**
   By adapting position sizing and direction to detected regimes, we test whether awareness of dynamical state provides an edge over static strategies.

---

## Screenshots

> Run `python main.py` to regenerate all charts into `output/`

| Phase Space (Attractor) | Regime Timeline |
|:-:|:-:|
| ![phase_space](screenshots/phase_space.png) | ![regimes](screenshots/regime_timeline.png) |

| Chaos Metrics | Backtest Performance |
|:-:|:-:|
| ![metrics](screenshots/chaos_metrics.png) | ![backtest](screenshots/backtest.png) |

---

## How It Works (Pipeline)

```
Raw OHLCV Data (yfinance)
        │
        ▼
┌─────────────────────────────┐
│   Chaos Metrics Engine      │  Hurst · Lyapunov · Fractal Dim
│                             │  Correlation Dim (G-P) · Entropy
└────────────┬────────────────┘
             │
             ▼
┌─────────────────────────────┐
│   Phase Space Constructor   │  Time-Delay Embedding (Takens)
│                             │  PCA / UMAP dimensionality reduction
└────────────┬────────────────┘
             │
             ▼
┌─────────────────────────────┐
│   Regime Detection          │  HMM + KMeans + GMM + Transformer
│   (Ensemble Voting)         │  → stable_trend / mean_reversion /
│                             │    volatility_expansion / crash
└────────────┬────────────────┘
             │
             ▼
┌─────────────────────────────┐
│   Instability Monitor       │  Vol autocorrelation · Cross-asset
│                             │  correlation · Liquidity · Entropy
└────────────┬────────────────┘
             │
             ▼
┌─────────────────────────────┐
│   Signal Generator          │  LONG / SHORT / WAIT
│   + Vol Targeting           │  Position sized by regime confidence
└────────────┬────────────────┘
             │
             ▼
    Backtest · Dashboard · Charts
```

---

## Limitations & Notes

- The system uses hourly data (limited to ~730 days by yfinance)
- VIX may not be available via yfinance ticker "VIX" (use ^VIX or alternatives)
- Chaos metric computation is CPU-intensive for large datasets
- Backtest results are hypothetical — this is a research prototype
- Parameter sensitivity is a known challenge in chaos-based systems
- The transformer model uses a simplified numpy-only implementation
