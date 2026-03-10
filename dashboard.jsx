import { useState, useEffect, useMemo, useRef } from "react";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ScatterChart, Scatter, Legend, ComposedChart } from "recharts";
import * as THREE from "three";

// ── DATA ────────────────────────────────────────────────────────────
const DASHBOARD_DATA = /* __INJECT__ */ null;

const REGIME_COLORS = {
  stable_trend: "#22c55e",
  mean_reversion: "#3b82f6",
  volatility_expansion: "#f59e0b",
  crash_regime: "#ef4444",
  chaotic: "#a855f7",
  unknown: "#6b7280",
  transitional: "#6b7280",
};

const REGIME_MAP = { 0: "stable_trend", 1: "mean_reversion", 2: "volatility_expansion", 3: "crash_regime" };
const SIGNAL_COLORS = { LONG: "#22c55e", SHORT: "#ef4444", WAIT: "#52525b" };

// ── THREE.JS PHASE SPACE ────────────────────────────────────────────
function PhaseSpace3D({ data }) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);

  useEffect(() => {
    if (!data || !data.x || !mountRef.current) return;
    const container = mountRef.current;
    const w = container.clientWidth;
    const h = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0b10);
    const camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 1000);
    camera.position.set(4, 3, 4);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(window.devicePixelRatio);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Grid
    const grid = new THREE.GridHelper(8, 16, 0x1a1b25, 0x13141d);
    scene.add(grid);

    // Axes
    const axMat = new THREE.LineBasicMaterial({ color: 0x3a3d4a });
    [[[0,0,0],[4,0,0]],[[0,0,0],[0,4,0]],[[0,0,0],[0,0,4]]].forEach(([a,b]) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
      scene.add(new THREE.Line(g, axMat));
    });

    // Points
    const positions = [];
    const colors = [];
    const xArr = data.x, yArr = data.y, zArr = data.z;
    const regimes = data.regime || [];
    const regimeColorMap = { 0: [0.13,0.77,0.37], 1: [0.23,0.51,0.96], 2: [0.96,0.62,0.04], 3: [0.94,0.27,0.27] };

    const xRange = Math.max(...xArr) - Math.min(...xArr) || 1;
    const yRange = Math.max(...yArr) - Math.min(...yArr) || 1;
    const zRange = Math.max(...zArr) - Math.min(...zArr) || 1;
    const xMin = Math.min(...xArr), yMin = Math.min(...yArr), zMin = Math.min(...zArr);

    const step = Math.max(1, Math.floor(xArr.length / 3000));
    for (let i = 0; i < xArr.length; i += step) {
      const x = ((xArr[i] - xMin) / xRange - 0.5) * 4;
      const y = ((yArr[i] - yMin) / yRange - 0.5) * 4;
      const z = ((zArr[i] - zMin) / zRange - 0.5) * 4;
      positions.push(x, y, z);
      const rc = regimeColorMap[regimes[i]] || [0.4, 0.4, 0.5];
      colors.push(rc[0], rc[1], rc[2]);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({ size: 0.04, vertexColors: true, transparent: true, opacity: 0.7 });
    scene.add(new THREE.Points(geo, mat));

    // Trajectory line
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.04 });
    scene.add(new THREE.Line(lineGeo, lineMat));

    let angle = 0;
    const animate = () => {
      angle += 0.003;
      camera.position.x = 5 * Math.cos(angle);
      camera.position.z = 5 * Math.sin(angle);
      camera.position.y = 2 + Math.sin(angle * 0.5);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      sceneRef.current = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(sceneRef.current);
      renderer.dispose();
    };
  }, [data]);

  return <div ref={mountRef} style={{ width: "100%", height: "100%" }} />;
}

// ── STATUS CARDS ────────────────────────────────────────────────────
function SignalBadge({ signal }) {
  const bg = signal === "LONG" ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
    : signal === "SHORT" ? "bg-red-500/20 border-red-500/50 text-red-300"
    : "bg-zinc-500/20 border-zinc-500/50 text-zinc-300";
  return (
    <span className={`px-3 py-1.5 rounded border text-sm font-bold tracking-widest ${bg}`}>
      {signal === "LONG" ? "▲ LONG" : signal === "SHORT" ? "▼ SHORT" : "● WAIT"}
    </span>
  );
}

function MetricCard({ label, value, sub, color = "#c8cad0" }) {
  return (
    <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
      <div className="text-[10px] uppercase tracking-[0.15em] text-zinc-500 mb-1">{label}</div>
      <div className="text-xl font-mono font-bold" style={{ color }}>{value}</div>
      {sub && <div className="text-[10px] text-zinc-600 mt-1">{sub}</div>}
    </div>
  );
}

// ── MINI SPARKLINE ──────────────────────────────────────────────────
function Spark({ data, color = "#22c55e", height = 40 }) {
  if (!data || data.length === 0) return null;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data.map((v, i) => ({ i, v }))}>
        <defs><linearGradient id={`sg-${color.replace('#','')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.3} /><stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient></defs>
        <Area type="monotone" dataKey="v" stroke={color} fill={`url(#sg-${color.replace('#','')})`} strokeWidth={1.2} dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ── CUSTOM TOOLTIP ──────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#1a1b25] border border-[#2a2d35] rounded px-3 py-2 text-xs">
      <div className="text-zinc-400 mb-1">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-zinc-300">{p.name}: {typeof p.value === "number" ? p.value.toFixed(4) : p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ── MAIN DASHBOARD ──────────────────────────────────────────────────
export default function ChaosMarketDashboard() {
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    // Load data — injected at build or fetched
    if (DASHBOARD_DATA) { setData(DASHBOARD_DATA); return; }
    fetch("/dashboard_data.json").then(r => r.json()).then(setData).catch(() => {
      // Generate demo data for rendering
      setData(generateDemoData());
    });
  }, []);

  if (!data) return (
    <div className="min-h-screen bg-[#0a0b10] flex items-center justify-center">
      <div className="text-zinc-500 animate-pulse font-mono text-sm">Initializing chaos analysis...</div>
    </div>
  );

  const cs = data.current_state;
  const ts = data.time_series;
  const bt = data.backtest_summary;

  // Prepare chart data
  const chaosChartData = useMemo(() => {
    const hurst = ts.chaos_metrics?.hurst || {};
    const lyap = ts.chaos_metrics?.lyapunov || {};
    const fd = ts.chaos_metrics?.fractal_dim || {};
    const ent = ts.chaos_metrics?.entropy || {};
    const timestamps = hurst.timestamps || [];
    return timestamps.map((t, i) => ({
      time: t.split("T")[0],
      hurst: hurst.values?.[i],
      lyapunov: lyap.values?.[i],
      fractal_dim: fd.values?.[i],
      entropy: ent.values?.[i],
    }));
  }, [ts]);

  const instabilityData = useMemo(() => {
    const inst = ts.instability || {};
    return (inst.timestamps || []).map((t, i) => ({
      time: t.split("T")[0],
      value: inst.values?.[i],
    }));
  }, [ts]);

  const regimeData = useMemo(() => {
    const r = ts.regimes || {};
    return (r.timestamps || []).map((t, i) => ({
      time: t.split("T")[0],
      regime: r.ensemble?.[i],
      label: r.labels?.[i],
    }));
  }, [ts]);

  const backtestData = useMemo(() => {
    const b = ts.backtest || {};
    return (b.timestamps || []).map((t, i) => ({
      time: t.split("T")[0],
      strategy: b.cumulative?.[i],
      benchmark: b.benchmark?.[i],
      drawdown: b.drawdown?.[i],
    }));
  }, [ts]);

  const signalData = useMemo(() => {
    const s = ts.signals || {};
    return (s.timestamps || []).map((t, i) => ({
      time: t.split("T")[0],
      signal: s.signals?.[i],
      position: s.positions?.[i],
    }));
  }, [ts]);

  const priceData = useMemo(() => {
    const p = ts.prices?.SPY || {};
    return (p.timestamps || []).map((t, i) => ({
      time: t.split("T")[0],
      close: p.close?.[i],
    }));
  }, [ts]);

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "chaos", label: "Chaos Metrics" },
    { id: "phase", label: "Phase Space" },
    { id: "regimes", label: "Regimes" },
    { id: "instability", label: "Instability" },
    { id: "backtest", label: "Backtest" },
  ];

  return (
    <div className="min-h-screen bg-[#0a0b10] text-zinc-200" style={{ fontFamily: "'JetBrains Mono', 'Fira Code', 'SF Mono', monospace" }}>
      {/* Header */}
      <header className="border-b border-[#1a1b25] px-6 py-4">
        <div className="flex items-center justify-between max-w-[1600px] mx-auto">
          <div className="flex items-center gap-4">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-red-500 flex items-center justify-center text-xs font-black text-white">λ</div>
            <div>
              <h1 className="text-sm font-bold tracking-wider text-zinc-100">CHAOS THEORY MARKET ANALYSIS</h1>
              <p className="text-[10px] text-zinc-600 tracking-wider">NONLINEAR DYNAMICS · REGIME DETECTION · PHASE TRANSITIONS</p>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <SignalBadge signal={cs.signal} />
            <div className="text-right">
              <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Generated</div>
              <div className="text-xs text-zinc-400">{data.generated_at?.split("T")[0]}</div>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation */}
      <nav className="border-b border-[#1a1b25] px-6">
        <div className="flex gap-0 max-w-[1600px] mx-auto">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={`px-5 py-3 text-[11px] tracking-wider uppercase transition-all border-b-2 ${
                activeTab === t.id
                  ? "border-violet-500 text-zinc-100 bg-violet-500/5"
                  : "border-transparent text-zinc-600 hover:text-zinc-400 hover:bg-white/[0.02]"
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="max-w-[1600px] mx-auto p-6">
        {/* ── OVERVIEW ──────────────────────────────────────────── */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Status Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
              <MetricCard label="Signal" value={cs.signal}
                color={SIGNAL_COLORS[cs.signal] || "#fff"} sub="Current position" />
              <MetricCard label="Regime" value={cs.regime?.replace("_", " ")}
                color={REGIME_COLORS[cs.regime] || "#fff"} sub="Ensemble detection" />
              <MetricCard label="Chaos State" value={cs.chaos_state}
                color="#a855f7" sub="Nonlinear classification" />
              <MetricCard label="Instability" value={(cs.instability_probability * 100).toFixed(1) + "%"}
                color={cs.instability_probability > 0.6 ? "#ef4444" : cs.instability_probability > 0.4 ? "#f59e0b" : "#22c55e"}
                sub={cs.alert_level?.split("—")[0]?.trim()} />
              <MetricCard label="Hurst" value={cs.chaos_metrics?.hurst?.toFixed(4)}
                color={cs.chaos_metrics?.hurst > 0.6 ? "#22c55e" : cs.chaos_metrics?.hurst < 0.4 ? "#3b82f6" : "#f59e0b"}
                sub={cs.chaos_metrics?.hurst > 0.5 ? "Persistent" : "Anti-persistent"} />
              <MetricCard label="Lyapunov" value={cs.chaos_metrics?.lyapunov?.toFixed(4)}
                color={cs.chaos_metrics?.lyapunov > 0.05 ? "#ef4444" : "#22c55e"}
                sub={cs.chaos_metrics?.lyapunov > 0 ? "Chaotic" : "Stable"} />
              <MetricCard label="Fractal Dim" value={cs.chaos_metrics?.fractal_dim?.toFixed(4)}
                color="#3b82f6" sub={cs.chaos_metrics?.fractal_dim > 1.5 ? "Complex" : "Smooth"} />
            </div>

            {/* Price + Instability */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">SPY Price History</div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={priceData}>
                    <defs><linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.2} /><stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                    <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={["auto", "auto"]} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="close" stroke="#8b5cf6" fill="url(#priceGrad)" strokeWidth={1.5} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Market Instability Probability</div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={instabilityData}>
                    <defs><linearGradient id="instGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.3} /><stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                    <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={[0, 1]} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="value" stroke="#ef4444" fill="url(#instGrad)" strokeWidth={1.5} dot={false} name="Instability" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Signal Timeline */}
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Signal Timeline</div>
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={signalData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={[-1, 1]} ticks={[-1, 0, 1]} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="position" name="Position" fill="#8b5cf6" radius={[1, 1, 0, 0]}
                    isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Backtest Summary */}
            {bt && (
              <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Backtest Performance</div>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-4">
                  <MetricCard label="Total Return" value={(bt.total_return * 100).toFixed(1) + "%"}
                    color={bt.total_return >= 0 ? "#22c55e" : "#ef4444"} />
                  <MetricCard label="Sharpe Ratio" value={bt.sharpe_ratio?.toFixed(3)}
                    color={bt.sharpe_ratio >= 1 ? "#22c55e" : bt.sharpe_ratio >= 0 ? "#f59e0b" : "#ef4444"} />
                  <MetricCard label="Max Drawdown" value={(bt.max_drawdown * 100).toFixed(1) + "%"} color="#ef4444" />
                  <MetricCard label="Win Rate" value={(bt.win_rate * 100).toFixed(1) + "%"}
                    color={bt.win_rate > 0.5 ? "#22c55e" : "#f59e0b"} />
                  <MetricCard label="Sortino" value={bt.sortino_ratio?.toFixed(3)}
                    color={bt.sortino_ratio >= 1 ? "#22c55e" : "#f59e0b"} />
                  <MetricCard label="Annual Return" value={(bt.annual_return * 100).toFixed(1) + "%"}
                    color={bt.annual_return >= 0 ? "#22c55e" : "#ef4444"} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── CHAOS METRICS ────────────────────────────────────── */}
        {activeTab === "chaos" && (
          <div className="space-y-6">
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Hurst Exponent</div>
              <div className="text-xs text-zinc-600 mb-3">H &gt; 0.5 = persistent trend · H &lt; 0.5 = mean-reverting · H ≈ 0.5 = random walk</div>
              <ResponsiveContainer width="100%" height={180}>
                <ComposedChart data={chaosChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={[0, 1]} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="hurst" stroke="#22c55e" fill="#22c55e" fillOpacity={0.1} strokeWidth={1.5} dot={false} name="Hurst" />
                  <Line type="monotone" dataKey={() => 0.5} stroke="#ffffff" strokeDasharray="4 4" strokeOpacity={0.3} dot={false} name="Random Walk" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Lyapunov Exponent</div>
              <div className="text-xs text-zinc-600 mb-3">λ &gt; 0 = chaotic (sensitivity to initial conditions) · λ &lt; 0 = stable</div>
              <ResponsiveContainer width="100%" height={180}>
                <ComposedChart data={chaosChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="lyapunov" stroke="#ef4444" fill="#ef4444" fillOpacity={0.1} strokeWidth={1.5} dot={false} name="Lyapunov" />
                  <Line type="monotone" dataKey={() => 0} stroke="#ffffff" strokeDasharray="4 4" strokeOpacity={0.3} dot={false} name="Stability" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Fractal Dimension</div>
                <div className="text-xs text-zinc-600 mb-3">FD ≈ 1.0 = smooth · FD ≈ 1.5 = Brownian · FD → 2.0 = complex</div>
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={chaosChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                    <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={[1, 2]} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="fractal_dim" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.1} strokeWidth={1.5} dot={false} name="Fractal Dim" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Shannon Entropy</div>
                <div className="text-xs text-zinc-600 mb-3">Higher = more disorder / unpredictability</div>
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={chaosChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                    <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                    <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="entropy" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.1} strokeWidth={1.5} dot={false} name="Entropy" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ── PHASE SPACE ──────────────────────────────────────── */}
        {activeTab === "phase" && (
          <div className="space-y-6">
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg overflow-hidden">
              <div className="px-4 pt-4">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Phase Space Attractor — PCA Projection</div>
                <div className="text-xs text-zinc-600 mb-2">3D visualization of market state trajectory in reduced-dimension phase space. Colors = detected regime.</div>
                <div className="flex gap-4 mb-3">
                  {Object.entries(REGIME_COLORS).slice(0, 4).map(([name, color]) => (
                    <div key={name} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                      <span className="text-[10px] text-zinc-500">{name.replace("_", " ")}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ height: 500 }}>
                <PhaseSpace3D data={ts.phase_space} />
              </div>
            </div>
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2">Research Notes</div>
              <div className="text-xs text-zinc-500 leading-relaxed space-y-2">
                <p>The phase space attractor reveals the geometric structure of market dynamics. Clustered regions indicate stable regimes; transitions between clusters represent regime switches — potential phase transitions.</p>
                <p>Dense, well-separated clusters suggest the market oscillates between distinct dynamical states. Diffuse, overlapping regions indicate noisy or transitional periods where regime boundaries blur.</p>
                <p>The trajectory line (faint white) traces the market's temporal evolution through state space, revealing the path-dependent nature of market dynamics.</p>
              </div>
            </div>
          </div>
        )}

        {/* ── REGIMES ──────────────────────────────────────────── */}
        {activeTab === "regimes" && (
          <div className="space-y-6">
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Regime Detection Timeline</div>
              <ResponsiveContainer width="100%" height={250}>
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false}
                    type="category" data={regimeData} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false}
                    domain={[-0.5, 3.5]} ticks={[0, 1, 2, 3]}
                    tickFormatter={v => ["Stable", "MeanRev", "VolExp", "Crash"][v] || ""} />
                  <Tooltip content={<ChartTooltip />} />
                  <Scatter data={regimeData} dataKey="regime" name="Regime"
                    fill="#8b5cf6" isAnimationActive={false}
                    shape={(props) => {
                      const color = REGIME_COLORS[REGIME_MAP[props.payload?.regime]] || "#6b7280";
                      return <circle cx={props.cx} cy={props.cy} r={3} fill={color} opacity={0.7} />;
                    }} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>

            {/* Regime Distribution */}
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Regime Distribution</div>
              <div className="grid grid-cols-4 gap-4">
                {Object.entries(REGIME_MAP).map(([id, name]) => {
                  const count = regimeData.filter(d => d.regime === parseInt(id)).length;
                  const pct = regimeData.length > 0 ? (count / regimeData.length * 100).toFixed(1) : 0;
                  return (
                    <div key={id} className="text-center p-4 rounded-lg" style={{ backgroundColor: REGIME_COLORS[name] + "15", border: `1px solid ${REGIME_COLORS[name]}30` }}>
                      <div className="text-2xl font-bold font-mono" style={{ color: REGIME_COLORS[name] }}>{pct}%</div>
                      <div className="text-[10px] text-zinc-500 uppercase tracking-wider mt-1">{name.replace("_", " ")}</div>
                      <div className="text-[10px] text-zinc-600">{count} periods</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Regime vs Price */}
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">SPY Price by Regime</div>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={priceData}>
                  <defs><linearGradient id="priceGrad2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c084fc" stopOpacity={0.15} /><stop offset="100%" stopColor="#c084fc" stopOpacity={0} />
                  </linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={["auto", "auto"]} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="close" stroke="#c084fc" fill="url(#priceGrad2)" strokeWidth={1.5} dot={false} name="SPY" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ── INSTABILITY ──────────────────────────────────────── */}
        {activeTab === "instability" && (
          <div className="space-y-6">
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1">Market Instability Probability</div>
              <div className="text-xs text-zinc-600 mb-3">Composite early-warning signal combining volatility autocorrelation, cross-asset correlation, liquidity stress, and entropy spikes.</div>
              <ResponsiveContainer width="100%" height={280}>
                <ComposedChart data={instabilityData}>
                  <defs><linearGradient id="instGrad2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ef4444" stopOpacity={0.35} /><stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} domain={[0, 1]} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="value" stroke="#ef4444" fill="url(#instGrad2)" strokeWidth={1.5} dot={false} name="Instability P" />
                  <Line type="monotone" dataKey={() => 0.8} stroke="#ef4444" strokeDasharray="6 3" strokeOpacity={0.4} dot={false} name="Critical" />
                  <Line type="monotone" dataKey={() => 0.6} stroke="#f59e0b" strokeDasharray="6 3" strokeOpacity={0.4} dot={false} name="High" />
                  <Line type="monotone" dataKey={() => 0.4} stroke="#22c55e" strokeDasharray="6 3" strokeOpacity={0.4} dot={false} name="Elevated" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Alert Levels Legend */}
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Alert Level Thresholds</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { level: "CRITICAL", range: "P ≥ 0.8", color: "#ef4444", desc: "Phase transition imminent" },
                  { level: "HIGH", range: "P ≥ 0.6", color: "#f59e0b", desc: "Significant instability" },
                  { level: "ELEVATED", range: "P ≥ 0.4", color: "#eab308", desc: "Moderate stress" },
                  { level: "STABLE", range: "P < 0.4", color: "#22c55e", desc: "No significant warnings" },
                ].map(a => (
                  <div key={a.level} className="p-3 rounded-lg border" style={{ borderColor: a.color + "30", background: a.color + "08" }}>
                    <div className="text-xs font-bold" style={{ color: a.color }}>{a.level}</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{a.range}</div>
                    <div className="text-[10px] text-zinc-600 mt-1">{a.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Macro Events */}
            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Macro Event Database</div>
              <div className="space-y-1">
                {(data.macro_events || []).map((e, i) => (
                  <div key={i} className="flex items-center gap-3 py-1.5 border-b border-[#1a1b25] last:border-0">
                    <span className="text-[10px] text-zinc-600 font-mono w-24">{e.date?.split("T")[0]}</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-violet-500/50" />
                    <span className="text-xs text-zinc-400">{e.event}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── BACKTEST ─────────────────────────────────────────── */}
        {activeTab === "backtest" && (
          <div className="space-y-6">
            {bt && (
              <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                <MetricCard label="Total Return" value={(bt.total_return * 100).toFixed(1) + "%"}
                  color={bt.total_return >= 0 ? "#22c55e" : "#ef4444"} />
                <MetricCard label="Sharpe Ratio" value={bt.sharpe_ratio?.toFixed(3)}
                  color={bt.sharpe_ratio >= 1 ? "#22c55e" : bt.sharpe_ratio >= 0 ? "#f59e0b" : "#ef4444"} />
                <MetricCard label="Sortino" value={bt.sortino_ratio?.toFixed(3)}
                  color={bt.sortino_ratio >= 1 ? "#22c55e" : "#f59e0b"} />
                <MetricCard label="Max Drawdown" value={(bt.max_drawdown * 100).toFixed(1) + "%"} color="#ef4444" />
                <MetricCard label="Win Rate" value={(bt.win_rate * 100).toFixed(1) + "%"}
                  color={bt.win_rate > 0.5 ? "#22c55e" : "#f59e0b"} />
                <MetricCard label="Annual Return" value={(bt.annual_return * 100).toFixed(1) + "%"}
                  color={bt.annual_return >= 0 ? "#22c55e" : "#ef4444"} />
              </div>
            )}

            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Cumulative Returns — Strategy vs Buy & Hold</div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={backtestData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 10, color: "#6b7280" }} />
                  <Line type="monotone" dataKey="strategy" stroke="#22c55e" strokeWidth={1.5} dot={false} name="Strategy" />
                  <Line type="monotone" dataKey="benchmark" stroke="#6b7280" strokeWidth={1} dot={false} name="Benchmark" strokeDasharray="4 2" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-[#12131a] border border-[#1e2028] rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-3">Drawdown</div>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={backtestData}>
                  <defs><linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ef4444" stopOpacity={0.3} /><stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1a1b25" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#52525b" }} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="drawdown" stroke="#ef4444" fill="url(#ddGrad)" strokeWidth={1} dot={false} name="Drawdown" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Research disclaimer */}
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-4">
              <div className="text-[10px] uppercase tracking-wider text-amber-400 font-bold mb-2">⚠ EXPERIMENTAL RESEARCH SYSTEM</div>
              <div className="text-xs text-amber-200/60 leading-relaxed">
                This is a research prototype for studying nonlinear market dynamics. The backtest results shown are hypothetical and do not represent actual trading performance. 
                The negative returns indicate the regime detection parameters need further calibration — a common finding in chaos-based systems where parameter sensitivity is a fundamental research challenge. 
                This system is designed to answer research questions about market attractor structures, not to generate profitable trading signals without further refinement.
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1a1b25] px-6 py-4 mt-8">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between text-[10px] text-zinc-600">
          <span>Chaos Theory Market Analysis System · v0.1.0 · Research Prototype</span>
          <span>Data: {data.primary_symbol} · {Object.keys(ts.prices || {}).length} assets tracked</span>
        </div>
      </footer>
    </div>
  );
}

// ── DEMO DATA GENERATOR ──────────────────────────────────────────────
function generateDemoData() {
  const n = 200;
  const times = Array.from({ length: n }, (_, i) => {
    const d = new Date(2024, 8, 1);
    d.setDate(d.getDate() + i);
    return d.toISOString();
  });
  const shortTimes = times.map(t => t.split("T")[0]);

  const rng = (min, max) => min + Math.random() * (max - min);
  const walk = (start, vol, n) => {
    const arr = [start];
    for (let i = 1; i < n; i++) arr.push(arr[i-1] * (1 + (Math.random() - 0.5) * vol));
    return arr;
  };

  const prices = walk(450, 0.02, n);
  const hurst = walk(0.6, 0.1, n).map(v => Math.max(0, Math.min(1, v)));
  const lyap = walk(0.02, 0.3, n).map(v => Math.max(-0.1, Math.min(0.2, v)));

  return {
    generated_at: new Date().toISOString(),
    primary_symbol: "SPY",
    current_state: {
      signal: "SHORT", regime: "volatility_expansion", instability_probability: 0.62,
      chaos_state: "chaotic", alert_level: "HIGH — Significant instability",
      chaos_metrics: { hurst: 0.72, lyapunov: 0.054, fractal_dim: 1.56, entropy: 4.2, vol_clustering: 0.15, acf_decay: 0.08 },
    },
    backtest_summary: {
      total_return: -0.12, sharpe_ratio: -0.45, max_drawdown: -0.18,
      win_rate: 0.48, annual_return: -0.08, sortino_ratio: -0.52,
    },
    time_series: {
      chaos_metrics: {
        hurst: { timestamps: times, values: hurst },
        lyapunov: { timestamps: times, values: lyap },
        fractal_dim: { timestamps: times, values: walk(1.5, 0.05, n).map(v => Math.max(1, Math.min(2, v))) },
        entropy: { timestamps: times, values: walk(4, 0.05, n).map(v => Math.max(2, Math.min(6, v))) },
      },
      regimes: { timestamps: times, labels: Array.from({ length: n }, () => ["stable_trend","mean_reversion","volatility_expansion","crash_regime"][Math.floor(Math.random()*4)]), ensemble: Array.from({ length: n }, () => Math.floor(Math.random()*4)) },
      instability: { timestamps: times, values: walk(0.5, 0.1, n).map(v => Math.max(0, Math.min(1, v))) },
      instability_components: {},
      prices: { SPY: { timestamps: times, close: prices, volume: Array.from({ length: n }, () => rng(5e7, 2e8)) } },
      signals: { timestamps: times, signals: Array.from({ length: n }, () => ["LONG","SHORT","WAIT"][Math.floor(Math.random()*3)]), positions: Array.from({ length: n }, () => [-1,0,1][Math.floor(Math.random()*3)]) },
      backtest: { timestamps: times, cumulative: walk(1, 0.01, n), benchmark: walk(1, 0.008, n), drawdown: walk(0, 0.05, n).map(v => -Math.abs(v) * 0.1) },
      phase_space: { x: Array.from({ length: 500 }, () => rng(-3,3)), y: Array.from({ length: 500 }, () => rng(-3,3)), z: Array.from({ length: 500 }, () => rng(-3,3)), regime: Array.from({ length: 500 }, () => Math.floor(Math.random()*4)) },
    },
    macro_events: [
      { date: "2024-08-05", event: "Yen Carry Trade Unwind" },
      { date: "2024-12-18", event: "Fed Hawkish Pivot" },
      { date: "2025-04-02", event: "Trump Tariff Shock" },
    ],
  };
}
