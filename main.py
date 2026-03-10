"""
═══════════════════════════════════════════════════════════════════════
  CHAOS THEORY MARKET ANALYSIS SYSTEM
  Main Orchestrator
═══════════════════════════════════════════════════════════════════════
  
  Runs the complete pipeline:
    1. Data ingestion
    2. Feature engineering & state vector construction
    3. Chaos metric computation
    4. Phase space embedding & dimensionality reduction
    5. Regime detection (ensemble)
    6. Instability scoring
    7. Signal generation
    8. Backtesting
    9. Visualization & reporting
    10. JSON export for dashboard
"""

import os
import sys
import json
import logging
import warnings
import numpy as np
import pandas as pd
from datetime import datetime

warnings.filterwarnings("ignore")
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("ChaosMarket")

# Add project root to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config.settings import CONFIG, MarketRegime, Signal
from data.pipeline import MarketDataFetcher, MacroEventTracker, ImpliedVolatilityProxy
from features.phase_space import StateVectorBuilder, DelayEmbedding, PhaseSpaceReducer
from chaos_metrics.indicators import ChaosMetricsEngine, mutual_information
from regime_detection.detectors import EnsembleRegimeDetector
from models.instability import InstabilityDetector
from backtesting.engine import BacktestEngine, RegimeStrategy, SignalGenerator
from visualization.plots import DashboardPlotter


class ChaosMarketSystem:
    """
    Master orchestrator for the entire chaos market analysis system.
    """

    def __init__(self, primary_symbol: str = "SPY"):
        self.primary = primary_symbol
        self.fetcher = MarketDataFetcher()
        self.macro = MacroEventTracker()
        self.chaos_engine = ChaosMetricsEngine()
        self.state_builder = StateVectorBuilder()
        self.embedder = DelayEmbedding()
        self.reducer = PhaseSpaceReducer()
        self.regime_detector = EnsembleRegimeDetector()
        self.instability = InstabilityDetector()
        self.signal_gen = SignalGenerator()
        self.strategy = RegimeStrategy()
        self.backtest = BacktestEngine()
        self.plotter = DashboardPlotter(output_dir=CONFIG.output_dir)

        # Storage for pipeline outputs
        self.raw_data = {}
        self.chaos_metrics = None
        self.state_vector = None
        self.phase_space = {}
        self.regimes = None
        self.instability_score = None
        self.signals = None
        self.backtest_results = None
        self.dashboard_data = {}

    def run(self) -> dict:
        """Execute the full pipeline."""
        logger.info("=" * 70)
        logger.info("  CHAOS THEORY MARKET ANALYSIS SYSTEM")
        logger.info("=" * 70)

        self._step1_fetch_data()
        self._step2_compute_chaos_metrics()
        self._step3_build_state_vector()
        self._step4_phase_space()
        self._step5_detect_regimes()
        self._step6_instability()
        self._step7_generate_signals()
        self._step8_backtest()
        self._step9_visualize()
        self._step10_export_dashboard()

        logger.info("=" * 70)
        logger.info("  PIPELINE COMPLETE")
        logger.info("=" * 70)

        return self.dashboard_data

    # ── STEP 1: Data Ingestion ────────────────────────────────────
    def _step1_fetch_data(self):
        logger.info("[1/10] Fetching market data...")
        self.raw_data = self.fetcher.fetch_all()
        self.fetcher.save_parquet(self.raw_data)

        for sym, df in self.raw_data.items():
            logger.info(f"  {sym}: {len(df)} bars | "
                        f"{df.index.min().date()} → {df.index.max().date()}")

    # ── STEP 2: Chaos Metrics ─────────────────────────────────────
    def _step2_compute_chaos_metrics(self):
        logger.info("[2/10] Computing chaos metrics...")

        if self.primary not in self.raw_data:
            raise ValueError(f"Primary symbol {self.primary} not in data")

        df = self.raw_data[self.primary]
        self.chaos_metrics = self.chaos_engine.compute_all(
            df["close"], df["returns"], window=CONFIG.chaos.default_window
        )

        latest = self.chaos_metrics.iloc[-1]
        state = self.chaos_engine.classify_state(latest)
        logger.info(f"  Latest chaos state: {state}")
        logger.info(f"  Hurst={latest['hurst']:.3f}  Lyapunov={latest['lyapunov']:.4f}  "
                     f"FractalDim={latest['fractal_dim']:.3f}  Entropy={latest['entropy']:.3f}")

    # ── STEP 3: State Vector ──────────────────────────────────────
    def _step3_build_state_vector(self):
        logger.info("[3/10] Building state vectors...")

        df = self.raw_data[self.primary]
        vix_df = self.raw_data.get("VIX")

        self.state_vector = self.state_builder.build_state_vector(df, vix_df)
        logger.info(f"  State vector shape: {self.state_vector.shape}")
        logger.info(f"  Features: {list(self.state_vector.columns[:10])}...")

    # ── STEP 4: Phase Space ───────────────────────────────────────
    def _step4_phase_space(self):
        logger.info("[4/10] Constructing phase space...")

        # Use top features from state vector
        sv = self.state_vector.dropna()
        if len(sv) < 100:
            logger.warning("  Not enough data for phase space construction")
            return

        # Select key features
        feature_cols = [c for c in sv.columns if sv[c].std() > 1e-8][:15]
        features = sv[feature_cols].values

        try:
            self.phase_space = self.reducer.fit_transform(features)
            logger.info(f"  PCA explained variance: "
                        f"{self.phase_space['pca_explained_var'][:3].round(3)}")
            logger.info(f"  Phase space points: {len(self.phase_space['pca'])}")
        except Exception as e:
            logger.error(f"  Phase space error: {e}")
            self.phase_space = {}

    # ── STEP 5: Regime Detection ──────────────────────────────────
    def _step5_detect_regimes(self):
        logger.info("[5/10] Detecting market regimes...")

        sv = self.state_vector.dropna()
        feature_cols = [c for c in sv.columns if sv[c].std() > 1e-8][:10]
        features = sv[feature_cols].values

        if len(features) < 50:
            logger.warning("  Not enough data for regime detection")
            return

        self.regimes = self.regime_detector.fit(features)
        self.regimes.index = sv.index[:len(self.regimes)]

        # Log regime distribution
        regime_counts = self.regimes["regime_label"].value_counts()
        logger.info(f"  Regime distribution:")
        for regime, count in regime_counts.items():
            pct = count / len(self.regimes) * 100
            logger.info(f"    {regime}: {count} ({pct:.1f}%)")

    # ── STEP 6: Instability Scoring ───────────────────────────────
    def _step6_instability(self):
        logger.info("[6/10] Computing instability probability...")

        df = self.raw_data[self.primary]

        # Cross-asset returns
        cross_returns = {}
        for sym, sym_df in self.raw_data.items():
            if "returns" in sym_df.columns:
                name = sym.replace("=", "_").replace("^", "_").replace("-", "_")
                cross_returns[name] = sym_df["returns"]

        self.instability_score = self.instability.compute_instability_probability(
            returns=df[["returns"]],
            cross_returns=cross_returns,
            volume=df["volume"],
            price_series=df["close"],
        )

        latest_inst = self.instability_score.dropna().iloc[-1] if len(self.instability_score.dropna()) > 0 else 0.5
        alert = self.instability.get_alert_level(latest_inst)
        logger.info(f"  Current instability: {latest_inst:.3f}")
        logger.info(f"  Alert level: {alert}")

    # ── STEP 7: Signal Generation ─────────────────────────────────
    def _step7_generate_signals(self):
        logger.info("[7/10] Generating trading signals...")

        if self.regimes is None or self.instability_score is None:
            logger.warning("  Cannot generate signals without regimes/instability")
            return

        df = self.raw_data[self.primary]

        # Align all data
        common_idx = self.regimes.index.intersection(
            self.instability_score.dropna().index
        )
        if len(common_idx) == 0:
            logger.warning("  No overlapping data for signal generation")
            return

        regime_aligned = self.regimes["regime_label"].reindex(common_idx).ffill()
        inst_aligned = self.instability_score.reindex(common_idx).ffill()

        # Chaos metrics alignment
        hurst = None
        lyapunov = None
        if self.chaos_metrics is not None:
            hurst = self.chaos_metrics["hurst"].reindex(common_idx, method="nearest")
            lyapunov = self.chaos_metrics["lyapunov"].reindex(common_idx, method="nearest")

        # Momentum — short (20h ~3 days) and long (200h ~1 month) for dual-timeframe confirmation.
        # Use LOG RETURNS: they are additive, so rolling sum = exact cumulative log return
        # (equivalent to ln(P_T/P_0)), superior to summing arithmetic returns which
        # approximates at small values but compounds error over 200 bars.
        log_ret = df["log_returns"] if "log_returns" in df.columns else df["returns"].apply(np.log1p)
        momentum = log_ret.rolling(20).sum().reindex(common_idx, method="nearest")
        long_momentum = log_ret.rolling(200).sum().reindex(common_idx, method="nearest")

        self.signals = self.signal_gen.generate_signals_series(
            regimes=regime_aligned,
            instability=inst_aligned,
            hurst=hurst,
            lyapunov=lyapunov,
            momentum=momentum,
            long_momentum=long_momentum,
        )
        self.signals.index = common_idx

        sig_counts = self.signals["signal"].value_counts()
        logger.info(f"  Signal distribution:")
        for sig, count in sig_counts.items():
            logger.info(f"    {sig}: {count} ({count / len(self.signals) * 100:.1f}%)")

        # Current signal
        current = self.signals["signal"].iloc[-1]
        logger.info(f"  ★ CURRENT SIGNAL: {current}")

    # ── STEP 8: Backtesting ───────────────────────────────────────
    def _step8_backtest(self):
        logger.info("[8/10] Running backtest...")

        if self.signals is None or self.regimes is None:
            logger.warning("  Cannot backtest without signals")
            return

        df = self.raw_data[self.primary]
        returns = df["returns"].reindex(self.signals.index).fillna(0)

        # Direction from signals (−1, 0, +1)
        # Flatten all SHORT signals to WAIT: on hourly SPY, going short in a
        # broadly positive market is a consistent cost centre with no reliable edge.
        direction = self.signals["position"].astype(float).clip(lower=0)

        # Regime-conditioned sizing: full exposure in trending regimes, reduced in
        # uncertain ones. This avoids the anti-momentum trap of vol-at-entry
        # (which locks in small positions during high-vol dips right before rallies).
        regime_size_map = {
            "stable_trend": 1.00,
            "mean_reversion": 0.85,
            "volatility_expansion": 0.70,
            "crash_regime": 0.55,
            "chaotic": 0.00,
            "unknown": 0.60,
        }
        regime_aligned = self.regimes["regime_label"].reindex(self.signals.index).ffill()
        regime_scale = regime_aligned.map(lambda r: regime_size_map.get(r, 0.60))

        # Lock the scale at entry only — no micro-adjustments within a position
        direction_shifted = direction.shift(1).fillna(0)
        entry_mask = direction != direction_shifted
        entry_scale = regime_scale.where(entry_mask).ffill().fillna(0.80)

        # Final positions capped at ±1
        positions = (direction * entry_scale).clip(0.0, 1.0)

        self.backtest_results = self.backtest.run(
            returns=returns,
            positions=positions,
        )

        summary = self.backtest.summary()
        logger.info(f"  Backtest Results:")
        for _, row in summary.iterrows():
            logger.info(f"    {row['Metric']}: {row['Value']}")

    # ── STEP 9: Visualization ─────────────────────────────────────
    def _step9_visualize(self):
        logger.info("[9/10] Generating visualizations...")

        os.makedirs(CONFIG.output_dir, exist_ok=True)

        # 1. Phase space
        if self.phase_space and "pca" in self.phase_space:
            regime_labels = None
            if self.regimes is not None:
                mask = self.phase_space.get("mask")
                if mask is not None and self.regimes is not None:
                    clean_regimes = self.regimes["ensemble_regime"].values
                    if len(clean_regimes) >= mask.sum():
                        regime_labels = clean_regimes[:mask.sum()]

            path = self.plotter.plot_phase_space(
                self.phase_space["pca"],
                regime_labels=regime_labels,
            )
            logger.info(f"  → {path}")

        # 2. Regime timeline
        if self.regimes is not None:
            df = self.raw_data[self.primary]
            signals_series = self.signals["signal"] if self.signals is not None else None
            path = self.plotter.plot_regime_timeline(
                dates=self.regimes.index,
                regimes=self.regimes["ensemble_regime"].values,
                price=df["close"],
                signals=signals_series,
            )
            logger.info(f"  → {path}")

        # 3. Chaos metrics
        if self.chaos_metrics is not None:
            path = self.plotter.plot_chaos_metrics(self.chaos_metrics)
            logger.info(f"  → {path}")

        # 4. Instability
        if self.instability_score is not None:
            events = self.macro.events
            path = self.plotter.plot_instability(
                self.instability_score,
                components=self.instability.component_scores,
                events=events,
            )
            logger.info(f"  → {path}")

        # 5. Backtest
        if self.backtest_results:
            path = self.plotter.plot_backtest(self.backtest_results)
            logger.info(f"  → {path}")

    # ── STEP 10: Dashboard Export ─────────────────────────────────
    def _step10_export_dashboard(self):
        logger.info("[10/10] Exporting dashboard data...")

        df = self.raw_data[self.primary]

        # Current state summary
        current_signal = self.signals["signal"].iloc[-1] if self.signals is not None else "WAIT"
        current_regime = self.regimes["regime_label"].iloc[-1] if self.regimes is not None else "unknown"
        current_instability = float(self.instability_score.dropna().iloc[-1]) if self.instability_score is not None else 0.5

        chaos_latest = {}
        if self.chaos_metrics is not None:
            latest = self.chaos_metrics.dropna().iloc[-1]
            chaos_latest = {
                "hurst": round(float(latest["hurst"]), 4),
                "lyapunov": round(float(latest["lyapunov"]), 4),
                "fractal_dim": round(float(latest["fractal_dim"]), 4),
                "entropy": round(float(latest["entropy"]), 4),
                "vol_clustering": round(float(latest["vol_clustering"]), 4) if not np.isnan(latest["vol_clustering"]) else None,
                "acf_decay": round(float(latest["acf_decay"]), 4) if not np.isnan(latest["acf_decay"]) else None,
                "corr_dim": round(float(latest["corr_dim"]), 4) if "corr_dim" in latest.index and not np.isnan(latest["corr_dim"]) else None,
            }

        chaos_state = self.chaos_engine.classify_state(
            self.chaos_metrics.dropna().iloc[-1]
        ) if self.chaos_metrics is not None else "unknown"

        # Backtest summary
        bt_summary = {}
        if self.backtest_results:
            bt_summary = {
                "total_return": round(float(self.backtest_results["total_return"]), 4),
                "sharpe_ratio": round(float(self.backtest_results["sharpe_ratio"]), 3),
                "max_drawdown": round(float(self.backtest_results["max_drawdown"]), 4),
                "win_rate": round(float(self.backtest_results["win_rate"]), 3),
                "annual_return": round(float(self.backtest_results["annual_return"]), 4),
                "sortino_ratio": round(float(self.backtest_results["sortino_ratio"]), 3),
            }

        # Time series for dashboard charts
        chaos_ts = {}
        if self.chaos_metrics is not None:
            cm = self.chaos_metrics.dropna()
            step = max(1, len(cm) // 500)  # Downsample for JSON
            for col in cm.columns:
                vals = cm[col].iloc[::step]
                chaos_ts[col] = {
                    "timestamps": [t.isoformat() for t in vals.index],
                    "values": [round(float(v), 4) if not np.isnan(v) else None for v in vals.values],
                }

        regime_ts = {}
        if self.regimes is not None:
            step = max(1, len(self.regimes) // 500)
            regime_ts = {
                "timestamps": [t.isoformat() for t in self.regimes.index[::step]],
                "labels": self.regimes["regime_label"].iloc[::step].tolist(),
                "ensemble": self.regimes["ensemble_regime"].iloc[::step].tolist(),
            }

        instability_ts = {}
        if self.instability_score is not None:
            inst = self.instability_score.dropna()
            step = max(1, len(inst) // 500)
            instability_ts = {
                "timestamps": [t.isoformat() for t in inst.index[::step]],
                "values": [round(float(v), 4) for v in inst.values[::step]],
            }

        # Component scores
        component_ts = {}
        for name, series in self.instability.component_scores.items():
            s = series.dropna()
            if len(s) > 0:
                step = max(1, len(s) // 500)
                component_ts[name] = {
                    "timestamps": [t.isoformat() for t in s.index[::step]],
                    "values": [round(float(v), 4) for v in s.values[::step]],
                }

        price_ts = {}
        for sym, sym_df in self.raw_data.items():
            step = max(1, len(sym_df) // 500)
            name = sym.replace("=", "_").replace("^", "_").replace("-", "_")
            price_ts[name] = {
                "timestamps": [t.isoformat() for t in sym_df.index[::step]],
                "close": [round(float(v), 2) for v in sym_df["close"].values[::step]],
                "volume": [float(v) for v in sym_df["volume"].values[::step]],
            }

        signal_ts = {}
        if self.signals is not None:
            step = max(1, len(self.signals) // 500)
            signal_ts = {
                "timestamps": [t.isoformat() for t in self.signals.index[::step]],
                "signals": self.signals["signal"].iloc[::step].tolist(),
                "positions": self.signals["position"].iloc[::step].tolist(),
            }

        backtest_ts = {}
        if self.backtest_results:
            cum = self.backtest_results["cumulative_returns"]
            step = max(1, len(cum) // 500)
            backtest_ts = {
                "timestamps": [t.isoformat() for t in cum.index[::step]],
                "cumulative": [round(float(v), 4) for v in cum.values[::step]],
                "drawdown": [round(float(v), 4) for v in
                             self.backtest_results["drawdown"].values[::step]],
            }
            bm = self.backtest_results.get("benchmark_cumulative")
            if bm is not None:
                bm_aligned = bm.reindex(cum.index).ffill()
                backtest_ts["benchmark"] = [round(float(v), 4) for v in
                                             bm_aligned.values[::step]]

        # Phase space for 3D viz
        phase_space_data = {}
        if self.phase_space and "pca" in self.phase_space:
            pca = self.phase_space["pca"]
            step = max(1, len(pca) // 2000)
            phase_space_data = {
                "x": [round(float(v), 4) for v in pca[::step, 0]],
                "y": [round(float(v), 4) for v in pca[::step, 1]],
                "z": [round(float(v), 4) for v in pca[::step, 2]] if pca.shape[1] > 2 else [0] * len(pca[::step]),
            }
            if self.regimes is not None:
                mask = self.phase_space.get("mask")
                if mask is not None:
                    clean_regimes = self.regimes["ensemble_regime"].values
                    if len(clean_regimes) >= mask.sum():
                        regime_arr = clean_regimes[:mask.sum()]
                        phase_space_data["regime"] = [int(r) for r in regime_arr[::step]]

        self.dashboard_data = {
            "generated_at": datetime.now().isoformat(),
            "primary_symbol": self.primary,
            "current_state": {
                "signal": current_signal,
                "regime": current_regime,
                "instability_probability": current_instability,
                "chaos_state": chaos_state,
                "chaos_metrics": chaos_latest,
                "alert_level": self.instability.get_alert_level(current_instability),
            },
            "backtest_summary": bt_summary,
            "time_series": {
                "chaos_metrics": chaos_ts,
                "regimes": regime_ts,
                "instability": instability_ts,
                "instability_components": component_ts,
                "prices": price_ts,
                "signals": signal_ts,
                "backtest": backtest_ts,
                "phase_space": phase_space_data,
            },
            "macro_events": [
                {"date": idx.isoformat(), "event": row["event"]}
                for idx, row in self.macro.events.iterrows()
            ],
        }

        # Save JSON — replace NaN/Inf with None so output is valid JSON
        def _clean(obj):
            if isinstance(obj, float) and (np.isnan(obj) or np.isinf(obj)):
                return None
            if isinstance(obj, dict):
                return {k: _clean(v) for k, v in obj.items()}
            if isinstance(obj, list):
                return [_clean(v) for v in obj]
            return obj

        json_path = os.path.join(CONFIG.output_dir, "dashboard_data.json")
        with open(json_path, "w") as f:
            json.dump(_clean(self.dashboard_data), f, indent=2, default=str)
        logger.info(f"  → {json_path}")

        return self.dashboard_data


# ═══════════════════════════════════════════════════════════════════════
# CLI ENTRY POINT
# ═══════════════════════════════════════════════════════════════════════
if __name__ == "__main__":
    system = ChaosMarketSystem(primary_symbol="SPY")
    results = system.run()

    print("\n" + "=" * 70)
    print("  CURRENT MARKET STATE")
    print("=" * 70)
    cs = results["current_state"]
    print(f"  Signal:      {cs['signal']}")
    print(f"  Regime:      {cs['regime']}")
    print(f"  Chaos State: {cs['chaos_state']}")
    print(f"  Instability: {cs['instability_probability']:.3f}")
    print(f"  Alert:       {cs['alert_level']}")
    print()

    if results["backtest_summary"]:
        print("  BACKTEST")
        print("  " + "-" * 40)
        for k, v in results["backtest_summary"].items():
            print(f"  {k:20s}: {v}")
    print("=" * 70)
