import { useState, useEffect, useRef, useCallback } from 'react'

import gpuImage from "./assets/gpu.png";
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  ResponsiveContainer, Tooltip, Cell, XAxis,
} from 'recharts'
// ─── types ────────────────────────────────────────────────────────────────────
interface GradeState {
  grade: string
  hex: string
  directive: string
  score: number
}

// ─── constants ────────────────────────────────────────────────────────────────
const GPUS = [
  { name: 'A100-SXM4-80GB', g: 'A', s: 96, color: '#34d399' },
  { name: 'A100-SXM4-80GB', g: 'B', s: 82, color: '#60a5fa' },
  { name: 'A100-SXM4-40GB', g: 'C', s: 67, color: '#fbbf24' },
  { name: 'V100-SXM2-32GB', g: 'D', s: 48, color: '#fb923c' },
  { name: 'V100-SXM2-32GB', g: 'F', s: 22, color: '#f87171' },
  { name: 'H100-PCIe-80GB',  g: 'A', s: 94, color: '#34d399' },
  { name: 'H100-SXM5-80GB',  g: 'B', s: 79, color: '#60a5fa' },
]

const GRADE_STATES: GradeState[] = [
  { grade: 'A', hex: '#4ade80', directive: 'Keep', score: 92 },
  { grade: 'B', hex: '#a3e635', directive: 'Keep', score: 81 },
  { grade: 'C', hex: '#fbbf24', directive: 'Repair', score: 66 },
  { grade: 'D', hex: '#fb923c', directive: 'Resell', score: 47 },
  { grade: 'F', hex: '#f87171', directive: 'Cannibalize', score: 22 },
]

const GPU_IDS = ['GPU-0417', 'GPU-0982', 'GPU-1203', 'GPU-0055', 'GPU-2210']

const DIAG_CARDS = [
  {
    num: '01', label: 'Telemetry', title: 'Telemetry',
    desc: 'Every GPU streams ECC counts, bandwidth, temperature and power draw every 60 seconds.',
    chartType: 'area',
    accentColor: '#ff6a3d',
  },
  {
    num: '02', label: 'Fleet Score', title: 'Fleet Score',
    desc: 'Composite health score built from six weighted signals measured on every GPU.',
    chartType: 'line',
    accentColor: '#22d3ee',
  },
  {
    num: '03', label: 'A-F Grade', title: 'A–F Grade',
    desc: 'Keep, Repair, Resell or Scrap recommendation derived from the composite score.',
    chartType: 'bar',
    accentColor: '#34d399',
  },
  {
    num: '04', label: 'Recoverable', title: 'Recoverable Value',
    desc: 'Shows repair cost, resale value and business impact per GPU unit.',
    chartType: 'smooth',
    accentColor: '#fbbf24',
  },
  {
    num: '05', label: 'Workload Fit', title: 'Workload Fit',
    desc: 'Training vs inference compatibility scored against current GPU health state.',
    chartType: 'bar2',
    accentColor: '#60a5fa',
  },
  {
    num: '06', label: 'Trend', title: '7-Day Trend',
    desc: '7-day degradation prediction using linear regression over rolling telemetry.',
    chartType: 'trend',
    accentColor: '#f87171',
  },
]

// ─── seed chart data ──────────────────────────────────────────────────────────
function makeAreaData() {
  const base = [64, 67, 65, 70, 72, 68, 66, 71, 74, 69, 72, 75]
  return base.map((v, i) => ({ t: i, temp: v, power: Math.round(300 + (v - 64) * 4) }))
}
function makeLineData() {
  return [88, 86, 85, 83, 84, 82, 80, 81, 79, 78, 77, 75].map((v, i) => ({ t: i, score: v }))
}
function makeBarData() {
  return [
    { grade: 'A', count: 10 },
    { grade: 'B', count: 8 },
    { grade: 'C', count: 6 },
    { grade: 'D', count: 4 },
    { grade: 'F', count: 3 },
  ]
}
function makeArea2Data() {
  return [42, 45, 43, 48, 51, 49, 52, 55, 53, 58, 61, 57].map((v, i) => ({
    t: i, value: v * 2.5
  }))
}

function makeDualLineData() {
  return [
    { name: "1", green: 20, purple: 10 },
    { name: "2", green: 28, purple: 18 },
    { name: "3", green: 18, purple: 9 },
    { name: "4", green: 19, purple: 25 },
    { name: "5", green: 20, purple: 12 },
    { name: "6", green: 15, purple: 14 },
    { name: "7", green: 22, purple: 13 },
    { name: "8", green: 29, purple: 6 },
    { name: "9", green: 21, purple: 22 },
    { name: "10", green: 19, purple: 12 },
    { name: "11", green: 29, purple: 17 },
    { name: "12", green: 18, purple: 10 },
    { name: "13", green: 28, purple: 18 },
  ];
}

function makeBar2Data() {
  return [
    { label: 'DEV', train: 92, infer: 95 },
    { label: 'INFER', train: 78, infer: 88 },
    { label: 'TRAIN', train: 65, infer: 70 },
    { label: 'HPC', train: 82, infer: 75 },
  ]
}
function makeTrendData() {
  const actual = [88, 85, 84, 80, 77, 74, 70]
  return [
    ...actual.map((v, i) => ({ t: i, actual: v, proj: undefined })),
    { t: actual.length - 1, actual: 70, proj: 70 },
    { t: actual.length, actual: undefined, proj: 64 },
    { t: actual.length + 1, actual: undefined, proj: 57 },
  ]
}

// ─── GPU SVG (hero) ───────────────────────────────────────────────────────────
function GpuSvg({ rotX, rotY }: { rotX: number; rotY: number }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 0,
        pointerEvents: 'none',
        perspective: '1200px',
      }}
    >
      <div
        style={{
          width: 780,
          maxWidth: '90vw',
          opacity: 0.13,
          transform: `perspective(1200px) rotateY(${rotY}deg) rotateX(${rotX}deg)`,
          transition: 'transform 0.12s ease-out',
          filter: 'drop-shadow(0 40px 100px rgba(0,0,0,.9))',
          animation: 'gpuFloat 8s ease-in-out infinite',
        }}
      >
        <svg viewBox="0 0 780 300" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* PCB base */}
          <rect x="20" y="60" width="740" height="180" rx="16" fill="#0a1a12" stroke="#ff3b3b" strokeWidth="1.5" strokeOpacity=".6"/>
          {/* PCIe connector bottom */}
          <rect x="60" y="220" width="480" height="28" rx="4" fill="#0d1208" stroke="#444" strokeWidth="1"/>
          {/* Connector pins */}
          {Array.from({ length: 40 }).map((_, i) => (
            <rect key={i} x={70 + i * 11} y={224} width="5" height="20" rx="1" fill="#fbbf24" opacity=".7"/>
          ))}
          {/* Memory chips row 1 */}
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x={60 + i * 80} y={75} width="60" height="36" rx="6" fill="#0f1f14" stroke="#22d3ee" strokeWidth=".8" strokeOpacity=".5"/>
          ))}
          {/* Memory chips row 2 */}
          {Array.from({ length: 8 }).map((_, i) => (
            <rect key={i} x={60 + i * 80} y={185} width="60" height="36" rx="6" fill="#0f1f14" stroke="#22d3ee" strokeWidth=".8" strokeOpacity=".5"/>
          ))}
          {/* GPU die center */}
          <rect x="280" y="105" width="140" height="90" rx="12" fill="#160a0a" stroke="#ff3b3b" strokeWidth="2" strokeOpacity=".8"/>
          <rect x="292" y="117" width="116" height="66" rx="8" fill="url(#dieGrad)"/>
          <text x="350" y="157" textAnchor="middle" fill="#ff6a3d" fontSize="14" fontWeight="800" fontFamily="JetBrains Mono">GPU CORE</text>
          {/* Thermal pads */}
          {Array.from({ length: 6 }).map((_, i) => (
            <rect key={i} x={450 + (i % 3) * 22} y={105 + Math.floor(i / 3) * 45} width="16" height="14" rx="3" fill="#ff3b3b" opacity=".25"/>
          ))}
          {/* Power connectors */}
          <rect x="680" y="80" width="60" height="50" rx="6" fill="#111" stroke="#fbbf24" strokeWidth="1" strokeOpacity=".6"/>
          <rect x="680" y="145" width="60" height="50" rx="6" fill="#111" stroke="#fbbf24" strokeWidth="1" strokeOpacity=".6"/>
          {/* NVLink connectors */}
          <rect x="720" y="95" width="30" height="8" rx="2" fill="#60a5fa" opacity=".7"/>
          <rect x="720" y="160" width="30" height="8" rx="2" fill="#60a5fa" opacity=".7"/>
          {/* Capacitors */}
          {Array.from({ length: 12 }).map((_, i) => (
            <circle key={i} cx={80 + i * 55} cy={155} r="8" fill="#1a1a22" stroke="#555" strokeWidth=".8"/>
          ))}
          {/* Trace lines */}
          <path d="M350 117 L350 75" stroke="#ff3b3b" strokeWidth=".5" strokeOpacity=".3"/>
          <path d="M350 195 L350 221" stroke="#ff3b3b" strokeWidth=".5" strokeOpacity=".3"/>
          <path d="M280 150 L240 150" stroke="#22d3ee" strokeWidth=".5" strokeOpacity=".3"/>
          <path d="M420 150 L460 150" stroke="#22d3ee" strokeWidth=".5" strokeOpacity=".3"/>
          {/* Scan line */}
          <rect x="20" y="60" width="30%" height="180" rx="0" fill="url(#scanGrad)" style={{ animation: 'sweepSvg 4s ease-in-out infinite' }}/>
          <defs>
            <radialGradient id="dieGrad" cx="30%" cy="25%">
              <stop offset="0%" stopColor="#ff3b3b" stopOpacity=".5"/>
              <stop offset="100%" stopColor="#0b0b10" stopOpacity=".9"/>
            </radialGradient>
            <linearGradient id="scanGrad" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="transparent"/>
              <stop offset="50%" stopColor="#ff3b3b" stopOpacity=".08"/>
              <stop offset="100%" stopColor="transparent"/>
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  )
}

// ─── Diagnostic Chart components ──────────────────────────────────────────────
function TelemetryChart({ active }: { active: boolean }) {
  const [data, setData] = useState(makeAreaData)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => {
      setData(prev => {
        const last = prev[prev.length - 1]
        const newTemp = Math.max(55, Math.min(90, last.temp + (Math.random() - 0.5) * 4))
        return [...prev.slice(1), { t: last.t + 1, temp: Math.round(newTemp), power: Math.round(290 + newTemp * 0.6) }]
      })
    }, 900)
    return () => clearInterval(id)
  }, [active])
  return (
    <ResponsiveContainer width="100%" height={90}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <defs>
          <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#ff6a3d" stopOpacity={0.4}/>
            <stop offset="95%" stopColor="#ff6a3d" stopOpacity={0}/>
          </linearGradient>
          <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.3}/>
            <stop offset="95%" stopColor="#fbbf24" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <Tooltip
          contentStyle={{ background: '#0d0d12', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, fontSize: 11, fontFamily: 'JetBrains Mono' }}
          itemStyle={{ color: '#f4f4f7' }}
          formatter={(v: any, name: any) => [name === 'temp' ? `${v}°C` : `${v}W`, name === 'temp' ? 'TEMP' : 'POWER']}
          labelFormatter={() => ''}
        />
        <Area type="monotone" dataKey="temp" stroke="#ff6a3d" strokeWidth={1.8} fill="url(#tempGrad)" dot={false} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out"/>
        <Area type="monotone" dataKey="power" stroke="#fbbf24" strokeWidth={1.5} fill="url(#powerGrad)" dot={false} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out"/>
      </AreaChart>
    </ResponsiveContainer>
  )
}

function SmoothLineChart() {
  const [data, setData] = useState(makeDualLineData());

  useEffect(() => {
    const interval = setInterval(() => {
      setData(
        Array.from({ length: 13 }, (_, i) => ({
          name: `${i + 1}`,
          green: Math.floor(Math.random() * 15) + 15,
          purple: Math.floor(Math.random() * 20) + 6,
        }))
      );
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <ResponsiveContainer width="100%" height={90}>
      <LineChart
        data={data}
        margin={{ top: 5, right: 5, left: 5, bottom: 5 }}
      >
        <Tooltip
          contentStyle={{
            background: "#111",
            border: "1px solid #333",
            borderRadius: 8,
            fontSize: 11,
            fontFamily: "JetBrains Mono",
          }}
        />

        <Line
          type="monotone"
          dataKey="green"
          stroke="#56E0D3"
          strokeWidth={3}
          dot={false}
          isAnimationActive={true}
          animationDuration={1800}
        />

        <Line
          type="monotone"
          dataKey="purple"
          stroke="#AE7BFF"
          strokeWidth={3}
          dot={false}
          isAnimationActive={true}
          animationDuration={1800}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

function FleetScoreChart({ active }: { active: boolean }) {
  const [data, setData] = useState(makeLineData)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => {
      setData(prev => {
        const last = prev[prev.length - 1]
        const newScore = Math.max(60, Math.min(100, last.score + (Math.random() - 0.52) * 2))
        return [...prev.slice(1), { t: last.t + 1, score: Math.round(newScore) }]
      })
    }, 1200)
    return () => clearInterval(id)
  }, [active])
  return (
    <ResponsiveContainer width="100%" height={90}>
      <LineChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <Tooltip
          contentStyle={{ background: '#0d0d12', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, fontSize: 11, fontFamily: 'JetBrains Mono' }}
          itemStyle={{ color: '#22d3ee' }}
          formatter={(v: any) => [`${v}`, 'SCORE']}
          labelFormatter={() => ''}
        />
        <Line type="monotone" dataKey="score" stroke="#22d3ee" strokeWidth={2} dot={false} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out"/>
      </LineChart>
    </ResponsiveContainer>
  )
}

function GradeDistChart() {
  const data = makeBarData()
  const colors: Record<string, string> = { A: '#34d399', B: '#60a5fa', C: '#fbbf24', D: '#fb923c', F: '#f87171' }
  return (
    <ResponsiveContainer width="100%" height={90}>
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} barCategoryGap="30%">
        <XAxis dataKey="grade" hide/>
        <Tooltip
          contentStyle={{ background: '#0d0d12', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, fontSize: 11, fontFamily: 'JetBrains Mono' }}
          itemStyle={{ color: '#f4f4f7' }}
          formatter={(v: any) => [v, 'GPUs']}
          labelFormatter={(l) => `Grade ${l}`}
        />
        <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out">
          {data.map((entry, i) => (
            <Cell key={`cell-${i}`} fill={colors[entry.grade]} fillOpacity={0.85}/>
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function ValueChart({ active }: { active: boolean }) {
  const [data, setData] = useState(makeArea2Data)
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => {
      setData(prev => {
        const last = prev[prev.length - 1]
        const newVal = Math.max(80, Math.min(200, last.value + (Math.random() - 0.4) * 8))
        return [...prev.slice(1), { t: last.t + 1, value: Math.round(newVal) }]
      })
    }, 1100)
    return () => clearInterval(id)
  }, [active])
  return (
    <ResponsiveContainer width="100%" height={90}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <defs>
          <linearGradient id="valueGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.4}/>
            <stop offset="95%" stopColor="#fbbf24" stopOpacity={0}/>
          </linearGradient>
        </defs>
        <Tooltip
          contentStyle={{ background: '#0d0d12', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, fontSize: 11, fontFamily: 'JetBrains Mono' }}
          itemStyle={{ color: '#fbbf24' }}
          formatter={(v: any) => [`$${v}K`, 'VALUE']}
          labelFormatter={() => ''}
        />
        <Area type="monotone" dataKey="value" stroke="#fbbf24" strokeWidth={2} fill="url(#valueGrad)" dot={false} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out"/>
      </AreaChart>
    </ResponsiveContainer>
  )
}

function WorkloadChart() {
  const data = makeBar2Data()
  return (
    <ResponsiveContainer width="100%" height={90}>
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }} barGap={2}>
        <Tooltip
          contentStyle={{ background: '#0d0d12', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, fontSize: 11, fontFamily: 'JetBrains Mono' }}
          itemStyle={{ color: '#f4f4f7' }}
          formatter={(v: any, name: any) => [v, name === 'train' ? 'Training' : 'Inference']}
        />
        <Bar dataKey="train" fill="#60a5fa" fillOpacity={0.7} radius={[3,3,0,0]} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out"/>
        <Bar dataKey="infer" fill="#34d399" fillOpacity={0.7} radius={[3,3,0,0]} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out"/>
      </BarChart>
    </ResponsiveContainer>
  )
}

function TrendChart() {
  const data = makeTrendData()
  return (
    <ResponsiveContainer width="100%" height={90}>
      <LineChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <Tooltip
          contentStyle={{ background: '#0d0d12', border: '1px solid rgba(255,255,255,.1)', borderRadius: 8, fontSize: 11, fontFamily: 'JetBrains Mono' }}
          itemStyle={{ color: '#f4f4f7' }}
          formatter={(v: any, name: any) => [v !== undefined ? v : '—', name === 'actual' ? 'Actual' : 'Projected']}
          labelFormatter={() => ''}
        />
        <Line
          type="monotone" dataKey="actual" stroke="#a3e635" strokeWidth={2}
          dot={false} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" connectNulls={false}
        />
        <Line
          type="monotone" dataKey="proj" stroke="#f87171" strokeWidth={2}
          strokeDasharray="5 4" dot={false} isAnimationActive={true} animationDuration={1000} animationEasing="ease-out" connectNulls={false}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

function DiagChart({ chartType, active, replayTick }: { chartType: string; active: boolean; replayTick: number }) {
  if (chartType === 'area') return <TelemetryChart key={replayTick} active={active}/>
  if (chartType === 'line') return <FleetScoreChart key={replayTick} active={active}/>
  if (chartType === 'bar') return <GradeDistChart key={replayTick}/>
  if (chartType === 'smooth') return <SmoothLineChart />
  if (chartType === 'bar2') return <WorkloadChart key={replayTick}/>
  if (chartType === 'trend') return <TrendChart key={replayTick}/>
  return null
}

// ─── sparkline ────────────────────────────────────────────────────────────────
function Sparkline({ points, color }: { points: number[]; color: string }) {
  const w = 70, h = 24, pad = 2
  const min = Math.min(...points), max = Math.max(...points)
  const range = (max - min) || 1
  const step = (w - pad * 2) / (points.length - 1)
  const pts = points.map((v, i) => {
    const x = pad + i * step
    const y = h - pad - ((v - min) / range) * (h - pad * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: 'visible' }}>
      <polyline fill="none" stroke={color} strokeWidth="1.6" points={pts}/>
    </svg>
  )
}

// ─── Ring chart (composite score) ─────────────────────────────────────────────
function RingChart({ animate }: { animate: boolean }) {
  const subs = [
    { k: 'ECC', w: 30 }, { k: 'Bandwidth', w: 20 }, { k: 'Thermal', w: 15 },
    { k: 'Compute', w: 15 }, { k: 'Power', w: 10 }, { k: 'NVLink', w: 10 },
  ]
  const colors = ['#ff3b3b', '#fb923c', '#fbbf24', '#34d399', '#22d3ee', '#60a5fa']
  const size = 220, center = size / 2, baseR = 28, gap = 15, maxWeight = 30

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {subs.map((s, i) => {
        const r = baseR + i * gap
        const c = 2 * Math.PI * r
        const pct = s.w / maxWeight
        const targetOffset = c * (1 - pct)
        const offset = animate ? targetOffset : c
        return (
          <g key={s.k}>
            <circle cx={center} cy={center} r={r} fill="none" stroke="#2a2a30" strokeWidth="6"/>
            <circle
              cx={center} cy={center} r={r} fill="none"
              stroke={colors[i]} strokeOpacity={1 - i * 0.1}
              strokeWidth="6" strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={offset}
              style={{
                transform: `rotate(-90deg)`,
                transformOrigin: `${center}px ${center}px`,
                transition: animate ? `stroke-dashoffset 1.1s cubic-bezier(.16,1,.3,1) ${i * 100}ms` : 'none',
              }}
            />
          </g>
        )
      })}
      <text x={center} y={center - 4} textAnchor="middle" fill="#f4f4f7" fontSize="18" fontWeight="800" fontFamily="JetBrains Mono">100%</text>
      <text x={center} y={center + 14} textAnchor="middle" fill="#8b8b96" fontSize="9" fontFamily="JetBrains Mono">composite</text>
    </svg>
  )
}

// ─── Persistent animated circuit background ───────────────────────────────────
function CircuitBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    canvas.width = width
    canvas.height = height

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width
      canvas.height = height
    }
    window.addEventListener('resize', resize)

    const COLORS = ['#ff3b3b', '#22d3ee', '#34d399', '#fbbf24', '#60a5fa']
    const GRID = 90
    type Particle = { x: number; y: number; dir: 'h' | 'v'; speed: number; color: string; len: number }

    const particles: Particle[] = Array.from({ length: 30 }).map(() => {
      const dir: 'h' | 'v' = Math.random() > 0.5 ? 'h' : 'v'
      const gridX = Math.round((Math.random() * width) / GRID) * GRID
      const gridY = Math.round((Math.random() * height) / GRID) * GRID
      return {
        x: dir === 'h' ? -Math.random() * width : gridX,
        y: dir === 'h' ? gridY : -Math.random() * height,
        dir,
        speed: 0.5 + Math.random() * 1.3,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        len: 60 + Math.random() * 70,
      }
    })

    let raf: number
    const draw = () => {
      ctx.clearRect(0, 0, width, height)

      // faint background grid
      ctx.strokeStyle = 'rgba(255,255,255,0.025)'
      ctx.lineWidth = 1
      for (let x = 0; x < width; x += GRID) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke()
      }
      for (let y = 0; y < height; y += GRID) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke()
      }

      // traveling data pulses along the grid
      particles.forEach(p => {
        if (p.dir === 'h') {
          p.x += p.speed
          if (p.x > width + p.len) p.x = -p.len
        } else {
          p.y += p.speed
          if (p.y > height + p.len) p.y = -p.len
        }

        const grad = p.dir === 'h'
          ? ctx.createLinearGradient(p.x - p.len, p.y, p.x, p.y)
          : ctx.createLinearGradient(p.x, p.y - p.len, p.x, p.y)
        grad.addColorStop(0, 'rgba(0,0,0,0)')
        grad.addColorStop(1, p.color)

        ctx.strokeStyle = grad
        ctx.lineWidth = 1.6
        ctx.beginPath()
        if (p.dir === 'h') {
          ctx.moveTo(p.x - p.len, p.y)
          ctx.lineTo(p.x, p.y)
        } else {
          ctx.moveTo(p.x, p.y - p.len)
          ctx.lineTo(p.x, p.y)
        }
        ctx.stroke()

        ctx.beginPath()
        ctx.fillStyle = p.color
        ctx.shadowColor = p.color
        ctx.shadowBlur = 8
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
      })

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed', inset: 0, width: '100%', height: '100%',
        zIndex: 0, pointerEvents: 'none', opacity: 0.55,
      }}
    />
  )
}

// ─── Custom cursor — scanner reticle instead of default arrow ─────────────────
function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const pos = useRef({ x: -100, y: -100 })
  const ring = useRef({ x: -100, y: -100 })

  useEffect(() => {
    const move = (e: MouseEvent) => {
      pos.current = { x: e.clientX, y: e.clientY }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`
      }
    }
    const down = () => ringRef.current?.classList.add('cursor-active')
    const up = () => ringRef.current?.classList.remove('cursor-active')

    window.addEventListener('mousemove', move, { passive: true })
    window.addEventListener('mousedown', down)
    window.addEventListener('mouseup', up)

    let raf: number
    const animate = () => {
      ring.current.x += (pos.current.x - ring.current.x) * 0.18
      ring.current.y += (pos.current.y - ring.current.y) * 0.18
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ring.current.x}px, ${ring.current.y}px, 0)`
      }
      raf = requestAnimationFrame(animate)
    }
    raf = requestAnimationFrame(animate)

    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mousedown', down)
      window.removeEventListener('mouseup', up)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <>
      <div ref={ringRef} className="custom-cursor-ring" style={{
        position: 'fixed', top: 0, left: 0, width: 36, height: 36,
        marginLeft: -18, marginTop: -18, borderRadius: '50%',
        border: '1.4px solid rgba(255,59,59,.75)',
        pointerEvents: 'none', zIndex: 9999,
        transition: 'width .2s ease, height .2s ease, margin .2s ease, border-color .2s ease, background .2s ease',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="14" height="14" viewBox="0 0 14 14" style={{ opacity: .85 }}>
          <path d="M7 0V4M7 10V14M0 7H4M10 7H14" stroke="#ff3b3b" strokeWidth="1.2"/>
        </svg>
      </div>
      <div ref={dotRef} style={{
        position: 'fixed', top: 0, left: 0, width: 5, height: 5,
        marginLeft: -2.5, marginTop: -2.5, borderRadius: '50%',
        background: '#ff3b3b', boxShadow: '0 0 8px 2px rgba(255,59,59,.8)',
        pointerEvents: 'none', zIndex: 9999,
      }}/>
      <style>{`
        * { cursor: none !important; }
        .custom-cursor-ring.cursor-active {
          width: 24px !important; height: 24px !important;
          margin-left: -12px !important; margin-top: -12px !important;
          background: rgba(255,59,59,.15) !important;
          border-color: #ff3b3b !important;
        }
        @media (hover: none) and (pointer: coarse) {
          .custom-cursor-ring { display: none !important; }
        }
      `}</style>
    </>
  )
}

// ─── main component ───────────────────────────────────────────────────────────
export default function App() {
  // mouse tracking for GPU 3D
  const [gpuRot, setGpuRot] = useState({ x: 0, y: 0 })
  const handleMouseMove = useCallback((e: MouseEvent) => {
    const x = (window.innerWidth / 2 - e.clientX) / 30
    const y = (window.innerHeight / 2 - e.clientY) / 25
    setGpuRot({ x: y * -1, y: x })
  }, [])
  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', handleMouseMove)
  }, [handleMouseMove])

  // typing animation
  const WORDS = [
    { text: 'Keep it.', color: '#34d399' },
    { text: 'Repair it.', color: '#fbbf24' },
    { text: 'Resell it.', color: '#60a5fa' },
    { text: 'Scrap it.', color: '#f87171' },
  ]
  const [wordIdx, setWordIdx] = useState(0)
  const [charIdx, setCharIdx] = useState(0)
  const [displayedWords, setDisplayedWords] = useState<typeof WORDS>([])
  useEffect(() => {
    const current = WORDS[wordIdx]
    if (charIdx <= current.text.length) {
      const id = setTimeout(() => setCharIdx(c => c + 1), 75)
      return () => clearTimeout(id)
    } else {
      const id = setTimeout(() => {
        if (wordIdx < WORDS.length - 1) {
          setDisplayedWords(prev => [...prev, current])
          setWordIdx(w => w + 1)
          setCharIdx(0)
        } else {
          const id2 = setTimeout(() => {
            setDisplayedWords([])
            setWordIdx(0)
            setCharIdx(0)
          }, 1600)
          return () => clearTimeout(id2)
        }
      }, 300)
      return () => clearTimeout(id)
    }
  }, [wordIdx, charIdx])

  // marquee scroll
  const row1Ref = useRef<HTMLDivElement>(null)
  const row2Ref = useRef<HTMLDivElement>(null)
  const marqueeSectionRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onScroll = () => {
      if (!marqueeSectionRef.current) return
      const offset = (window.scrollY - marqueeSectionRef.current.offsetTop + window.innerHeight) * 0.28
      if (row1Ref.current) row1Ref.current.style.transform = `translateX(${offset - 260}px)`
      if (row2Ref.current) row2Ref.current.style.transform = `translateX(${-(offset - 260)}px)`
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // scoring metrics (sparklines)
  const metricDefs = [
    { label: 'TEMP', base: 64, jitter: 3, color: '#fb923c', fmt: (v: number) => `${Math.round(v)}°C` },
    { label: 'POWER', base: 310, jitter: 12, color: '#fbbf24', fmt: (v: number) => `${Math.round(v)}W` },
    { label: 'ECC', base: 1, jitter: 1.4, color: '#4ade80', fmt: (v: number) => `${Math.max(0, Math.round(v))} err` },
  ]
  const [sparkData, setSparkData] = useState(() =>
    metricDefs.map(d => ({ points: Array.from({ length: 12 }, () => d.base), val: d.base }))
  )
  useEffect(() => {
    const id = setInterval(() => {
      setSparkData(prev => prev.map((s, i) => {
        const last = s.points[s.points.length - 1]
        const next = Math.max(0, last + (Math.random() - 0.5) * metricDefs[i].jitter * 2)
        return { points: [...s.points.slice(1), next], val: next }
      }))
    }, 1100)
    return () => clearInterval(id)
  }, [])

  // grade cycling
  const [gIdx, setGIdx] = useState(0)
  const [prevScore, setPrevScore] = useState(0)
  const [displayScore, setDisplayScore] = useState(0)
  const [gpuId, setGpuId] = useState(GPU_IDS[0])
  const [gradeFlip, setGradeFlip] = useState(false)
  useEffect(() => {
    const grade = GRADE_STATES[gIdx]
    const from = prevScore, to = grade.score
    let start: number
    const step = (ts: number) => {
      if (!start) start = ts
      const p = Math.min(1, (ts - start) / 900)
      const eased = 1 - Math.pow(1 - p, 3)
      setDisplayScore(Math.round(from + (to - from) * eased))
      if (p < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    setGradeFlip(true)
    const t = setTimeout(() => setGradeFlip(false), 260)
    return () => clearTimeout(t)
  }, [gIdx])

  useEffect(() => {
    const id = setInterval(() => {
      setGIdx(prev => {
        const next = (prev + 1) % GRADE_STATES.length
        setPrevScore(GRADE_STATES[prev].score)
        setGpuId(GPU_IDS[next])
        return next
      })
    }, 2200)
    return () => clearInterval(id)
  }, [])

  const currentGrade = GRADE_STATES[gIdx]
  const CIRC = 389.6

  // ring chart animate on scroll
  const [ringAnimate, setRingAnimate] = useState(false)
  const ringRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ringRef.current) return
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { setRingAnimate(true); obs.disconnect() }
    }, { threshold: 0.3 })
    obs.observe(ringRef.current)
    return () => obs.disconnect()
  }, [])

  // reveal on scroll
  const revealRefs = useRef<HTMLElement[]>([])
  const addReveal = useCallback((el: HTMLElement | null) => {
    if (el && !revealRefs.current.includes(el)) revealRefs.current.push(el)
  }, [])
  useEffect(() => {
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in') })
    }, { threshold: 0.15 })
    revealRefs.current.forEach(el => obs.observe(el))
    return () => obs.disconnect()
  }, [])

  // diagnostics train scroll (auto-moving, pauses on hover)
  const diagTrackRef = useRef<HTMLDivElement>(null)
  const diagPausedRef = useRef(false)
  const diagOffsetRef = useRef(0)
  useEffect(() => {
    let raf: number
    let lastTime = performance.now()
    const speed = 100 // px/sec — increase/decrease to taste

    const loop = (time: number) => {
      const dt = (time - lastTime) / 1000
      lastTime = time
      const track = diagTrackRef.current
      if (track) {
        if (!diagPausedRef.current) {
          diagOffsetRef.current -= speed * dt
          const setWidth = track.scrollWidth / 2 // cards are duplicated once, so half the track is one full loop
          if (Math.abs(diagOffsetRef.current) >= setWidth) {
            diagOffsetRef.current += setWidth
          }
        }
        track.style.transform = `translateX(${diagOffsetRef.current}px)`
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  // diagnostic chart replay tick — forces each flashcard's chart to redraw its
  // formation (draw-in) animation every 2 seconds
  const [diagReplayTick, setDiagReplayTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setDiagReplayTick(t => t + 1), 2000)
    return () => clearInterval(id)
  }, [])

  // reports sticky stack
  const stackRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const cards = stackRef.current?.querySelectorAll<HTMLElement>('[data-stack-card]')
    if (!cards) return
    const onScroll = () => {
      cards.forEach((card) => {
        const slot = card.parentElement!
        const rect = slot.getBoundingClientRect()
        if (rect.top <= 110) {
          const progress = Math.min(1, Math.max(0, (110 - rect.top) / (rect.height * 0.5)))
          const scale = 1 - progress * 0.04
          card.style.transform = `scale(${Math.max(0.94, scale)}) translateY(${progress * -8}px)`
          card.style.opacity = String(Math.max(0.85, 1 - progress * 0.1))
        } else {
          card.style.transform = 'scale(1) translateY(0)'
          card.style.opacity = '1'
        }
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // scoring copy char reveal
  const [charReveal, setCharReveal] = useState(0)
  const copyRef = useRef<HTMLDivElement>(null)
  const scoringCopyText = "Every GPU gets one composite score built from six weighted signals: \nECC error rate, memory bandwidth, thermal headroom, compute \nthroughput, power draw and NVLink integrity.\n\nNothing here is guessed. \nIt's measured every hour on every GPU."
  useEffect(() => {
    const onScroll = () => {
      if (!copyRef.current) return
      const rect = copyRef.current.getBoundingClientRect()
      const vh = window.innerHeight
      const progress = Math.min(1, Math.max(0, (vh * 0.85 - rect.top) / (vh * 0.65)))
      setCharReveal(Math.floor(progress * scoringCopyText.length))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const pillData = [...GPUS, ...GPUS, ...GPUS]

  return (
    <div style={{ background: 'var(--bg)', color: 'var(--text)', minHeight: '100vh', overflowX: 'clip' }}>

      <CircuitBackground/>
      <CustomCursor/>

      {/* ═══ NAV ═══ */}
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '22px 28px',
        backdropFilter: 'blur(12px)',
        background: 'rgba(7,7,10,.7)',
        borderBottom: '1px solid var(--border)',
        animation: 'fadeDown .8s ease forwards',
        fontFamily: 'Space Mono, monospace',
        fontSize: '.82rem', letterSpacing: '.08em', textTransform: 'uppercase',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, letterSpacing: '.1em' }}>
          <svg width="20" height="20" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.4"/>
            <path d="M4 16H11L14 8L18 24L21 16H28" stroke="#ff3b3b" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          GPU Diagnostics
        </div>
        <div style={{ display: 'flex', gap: 34, opacity: .9 }}>
          {['Scoring', 'Diagnostics', 'Reports', 'Quickstart'].map(l => (
            <a key={l} href={`#${l.toLowerCase()}`} style={{ color: 'inherit', textDecoration: 'none', transition: 'opacity .2s' }}
               onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
               onMouseLeave={e => (e.currentTarget.style.opacity = '.7')}
            >{l}</a>
          ))}
        </div>
        <a href="#" style={{
          border: '1px solid var(--border-strong)', borderRadius: 999, padding: '9px 20px',
          fontSize: '.78rem', color: 'inherit', textDecoration: 'none', transition: '.2s',
        }}
           onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,.08)')}
           onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >Sign In</a>
      </nav>

      {/* ═══ HERO ═══ */}
      <section style={{
        minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center',
        position: 'relative', overflow: 'hidden', padding: '120px 0 60px',
      }}>
        {/* dot grid */}
        <div style={{
          position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
          backgroundImage: 'radial-gradient(#fff 1px,transparent 1px)',
          backgroundSize: '26px 26px', opacity: .045,
        }}/>
        {/* glow */}
        <div style={{
          position: 'absolute', top: '-10%', left: '50%', transform: 'translateX(-50%)',
          width: 900, height: 600, pointerEvents: 'none', zIndex: 0,
          background: 'radial-gradient(ellipse at center, rgba(255,59,59,.18), transparent 65%)',
        }}/>

        {/* 3D GPU SVG */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 0,
            pointerEvents: "none",
            perspective: "1200px",
          }}
        >
          <img
            src={gpuImage}
            alt="GPU"
            style={{
              width: "2000px",
              maxWidth: "95vw",
              opacity: 0.12,
              transform: `perspective(1200px) rotateY(${gpuRot.y}deg) rotateX(${gpuRot.x}deg)`,
              transition: "transform 0.12s ease-out",
              filter: "drop-shadow(0 40px 100px rgba(0,0,0,.9))",
              animation: "gpuFloat 8s ease-in-out infinite",
            }}
          />
        </div>
        

        {/* shine overlay */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: `translate(calc(-50% + ${gpuRot.y * 0.5}px), calc(-50% + ${gpuRot.x * 0.5}px)) rotate(-18deg)`,
          width: 1700, height: 900, pointerEvents: 'none', zIndex: 1,
          background: 'linear-gradient(90deg,transparent 0%,rgba(255,255,255,.12) 45%,rgba(255,255,255,.28) 50%,rgba(255,255,255,.12) 55%,transparent 100%)',
          opacity: .18, mixBlendMode: 'screen', filter: 'blur(22px)',
          transition: 'transform 0.12s ease-out',
        }}/>

        <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', padding: '0 24px', maxWidth: 1280, margin: '0 auto', width: '100%' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 16px',
            borderRadius: 999, background: 'var(--surface)', border: '1px solid var(--border)',
            fontSize: '.72rem', letterSpacing: '.08em', color: 'var(--muted)', marginBottom: 26,
            animation: 'fadeUp .7s ease .1s both',
          }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--green)', display: 'inline-block', animation: 'pulse 2.2s infinite' }}/>
            LIVE — GPUs UNDER WATCH
          </div>

          <h1 style={{
            fontWeight: 800, textTransform: 'uppercase', letterSpacing: '-.02em', lineHeight: .92,
            fontSize: 'clamp(2.6rem,10vw,7.5rem)',
            animation: 'fadeUp .8s ease .2s both',
          }} className="display-gradient">
            EVERY GPU<br/>TELLS THE TRUTH
          </h1>

          {/* typing animation */}
          <p style={{
            marginTop: 24, minHeight: 45,
            fontSize: 'clamp(1rem,2.5vw,1.7rem)', fontWeight: 700,
            fontFamily: 'JetBrains Mono, monospace',
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            animation: 'fadeUp .8s ease .4s both',
          }}>
            {displayedWords.map((w, i) => (
              <span key={i} style={{ color: w.color, marginRight: 8 }}>{w.text}</span>
            ))}
            <span style={{ color: WORDS[wordIdx].color, marginRight: 2 }}>
              {WORDS[wordIdx].text.substring(0, charIdx)}
            </span>
            <span style={{
              display: 'inline-block', width: 2, height: '1em', background: '#fff',
              marginLeft: 2, animation: 'blink .8s infinite', verticalAlign: 'middle',
            }}/>
          </p>

          <p style={{
            maxWidth: 600, margin: '20px auto 0', color: 'var(--muted)',
            fontSize: '.92rem', lineHeight: 1.8,
            animation: 'fadeUp .8s ease .5s both',
          }}>
            A diagnostic layer that scores every GPU on ECC errors, bandwidth, thermals, and five other signals — then tells you exactly what to do with it.
          </p>

          <div style={{
            display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', margin: '34px 0 44px',
            animation: 'fadeUp .8s ease .62s both',
          }}>
            <button style={{
              borderRadius: 999, padding: '15px 30px', fontSize: '.8rem', letterSpacing: '.1em',
              textTransform: 'uppercase', fontWeight: 700, color: '#fff', cursor: 'pointer',
              border: '2px solid rgba(255,255,255,.75)',
              background: 'linear-gradient(123deg,#2a0407 7%,#ff3b3b 40%,#b0270f 72%,#ff8a3d 100%)',
              boxShadow: '0 4px 18px rgba(255,59,59,.35), inset 0 0 14px rgba(255,120,80,.35)',
              transition: 'transform .2s ease',
              fontFamily: 'Space Mono, monospace',
            }}
              onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-2px)')}
              onMouseLeave={e => (e.currentTarget.style.transform = 'translateY(0)')}
            >Get Started</button>
            <a href="#reports" style={{
              borderRadius: 999, padding: '14px 28px', fontSize: '.8rem', letterSpacing: '.1em',
              textTransform: 'uppercase', fontWeight: 700, border: '2px solid var(--border-strong)',
              color: 'var(--text)', background: 'transparent', textDecoration: 'none',
              transition: '.2s', display: 'inline-flex', alignItems: 'center',
              fontFamily: 'Space Mono, monospace',
            }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,.06)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
            >See Dashboard</a>
          </div>

          <div style={{
            display: 'flex', gap: 44, justifyContent: 'center',
            animation: 'fadeUp .8s ease .74s both',
          }}>
            {[
              { n: '6', l: 'Sub-scores' },
              { n: 'A–F', l: 'Classifier' },
              { n: '7-day', l: 'Trend' },
            ].map(stat => (
              <div key={stat.l} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 800, fontFamily: 'JetBrains Mono, monospace' }}>{stat.n}</div>
                <div style={{ fontSize: '.66rem', color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase', marginTop: 2 }}>{stat.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ MARQUEE ═══ */}
      <section ref={marqueeSectionRef} style={{ padding: '80px 0 30px', overflow: 'hidden' }}>
        <div ref={row1Ref} style={{ display: 'flex', gap: 12, width: 'max-content', willChange: 'transform' }}>
          {pillData.map((d, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '14px 20px',
              borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)',
              whiteSpace: 'nowrap', fontSize: '.78rem', fontFamily: 'Space Mono, monospace',
            }}>
              <span style={{
                width: 24, height: 24, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: '.72rem', border: `2px solid ${d.color}`, color: d.color,
              }}>{d.g}</span>
              <span style={{ color: 'var(--text)', fontWeight: 700 }}>{d.name}</span>
              <span style={{ color: 'var(--muted)' }}>{d.s}</span>
            </div>
          ))}
        </div>
        <div ref={row2Ref} style={{ display: 'flex', gap: 12, width: 'max-content', willChange: 'transform', marginTop: 12 }}>
          {[...pillData].reverse().map((d, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '14px 20px',
              borderRadius: 14, background: 'var(--surface)', border: '1px solid var(--border)',
              whiteSpace: 'nowrap', fontSize: '.78rem', fontFamily: 'Space Mono, monospace',
            }}>
              <span style={{
                width: 24, height: 24, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 800, fontSize: '.72rem', border: `2px solid ${d.color}`, color: d.color,
              }}>{d.g}</span>
              <span style={{ color: 'var(--text)', fontWeight: 700 }}>{d.name}</span>
              <span style={{ color: 'var(--muted)' }}>{d.s}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ SCORING ═══ */}
      <section id="scoring" style={{
        position: 'relative', minHeight: '100vh', padding: '120px 24px',
        textAlign: 'center', maxWidth: 1280, margin: '0 auto',
      }}>
        {/* corner decorations */}
        {[
          { style: { top: '5%', left: '2%', width: 110 }, content: (
            <svg viewBox="0 0 100 100" fill="none">
              <circle cx="50" cy="50" r="34" stroke="#8b8b96" strokeWidth="1.2" opacity=".4"/>
              <path d="M10 50H30L38 20L50 80L58 50H90" stroke="#22d3ee" strokeWidth="2" fill="none" strokeLinecap="round"/>
            </svg>
          )},
          { style: { top: '6%', right: '2%', width: 100 }, content: (
            <svg viewBox="0 0 100 100" fill="none">
              <rect x="20" y="20" width="60" height="60" rx="8" stroke="#ff3b3b" strokeWidth="2"/>
              <rect x="35" y="35" width="30" height="30" rx="4" stroke="#8b8b96" strokeWidth="1.4"/>
              <path d="M20 35H8M20 65H8M80 35H92M80 65H92M35 20V8M65 20V8M35 80V92M65 80V92" stroke="#8b8b96" strokeWidth="1.4"/>
            </svg>
          )},
          { style: { bottom: '6%', left: '4%', width: 90 }, content: (
            <svg viewBox="0 0 100 100" fill="none">
              <path d="M50 8C50 8 28 38 28 58C28 71 38 82 50 82C62 82 72 71 72 58C72 38 50 8 50 8Z" stroke="#ff3b3b" strokeWidth="2"/>
            </svg>
          )},
          { style: { bottom: '6%', right: '4%', width: 110 }, content: (
            <svg viewBox="0 0 100 100" fill="none">
              <circle cx="50" cy="50" r="30" stroke="#34d399" strokeWidth="2"/>
              <text x="50" y="58" textAnchor="middle" fontSize="26" fill="#34d399" fontFamily="JetBrains Mono">A</text>
            </svg>
          )},
        ].map((corner, i) => (
          <div key={i} className="reveal" ref={el => { if (el) addReveal(el as HTMLElement) }}
               style={{ position: 'absolute', opacity: .9, ...corner.style }}>
            {corner.content}
          </div>
        ))}

        <h2 className="display-gradient reveal" ref={el => { if (el) addReveal(el as HTMLElement) }}
            style={{
              fontWeight: 800, textTransform: 'uppercase', letterSpacing: '-.02em', lineHeight: .92,
              fontSize: 'clamp(4rem,9vw,8rem)', marginBottom: 70, fontFamily: 'JetBrains Mono, monospace',
            }}>
          THE SCORE
        </h2>

        <div style={{
          display: 'flex', gap: 40, alignItems: 'center', justifyContent: 'center',
          flexWrap: 'wrap', maxWidth: 1100, margin: '0 auto',
        }}>
          {/* ── live console ── */}
          <div style={{
            flex: '1 1 420px', maxWidth: 560,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            borderRadius: 20, padding: '28px 32px',
            position: 'relative', overflow: 'hidden',
            boxShadow: '0 30px 80px rgba(0,0,0,.5)',
          }}>
            {/* scanlines */}
            <div style={{
              position: 'absolute', inset: 0, pointerEvents: 'none',
              background: 'repeating-linear-gradient(180deg,rgba(255,255,255,.012) 0px,rgba(255,255,255,.012) 1px,transparent 1px,transparent 3px)',
            }}/>
            {/* header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              fontFamily: 'JetBrains Mono, monospace', fontSize: 12, color: 'var(--muted)',
              paddingBottom: 18, marginBottom: 20,
              borderBottom: '1px dashed rgba(255,255,255,.1)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                STATUS: <span style={{ color: 'var(--text)', fontWeight: 700, marginLeft: 4 }}>{gpuId}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--muted)' }}>
                SCANNING
                <div style={{ width: 52, height: 3, background: 'var(--border)', borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
                  <div style={{
                    position: 'absolute', top: 0, left: 0, height: '100%', width: '30%',
                    background: 'linear-gradient(90deg,transparent,var(--green),transparent)',
                    animation: 'scanLine 1.6s linear infinite',
                  }}/>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 28, alignItems: 'center' }}>
              {/* sparklines */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {metricDefs.map((def, i) => (
                  <div key={def.label} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11, color: 'var(--muted)', width: 50, letterSpacing: '.04em' }}>{def.label}</span>
                    <Sparkline points={sparkData[i].points} color={def.color}/>
                    <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 14, color: 'var(--text)', width: 58, textAlign: 'right' }}>
                      {def.fmt(sparkData[i].val)}
                    </span>
                  </div>
                ))}
              </div>

              {/* dial */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <div style={{ position: 'relative', width: 150, height: 150 }}>
                  <svg viewBox="0 0 150 150" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                    <circle cx="75" cy="75" r="62" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="8"/>
                    <circle
                      cx="75" cy="75" r="62" fill="none"
                      stroke={currentGrade.hex} strokeWidth="8" strokeLinecap="round"
                      strokeDasharray={CIRC}
                      strokeDashoffset={CIRC - (currentGrade.score / 100) * CIRC}
                      style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.4,0,.2,1), stroke .6s ease' }}
                    />
                  </svg>
                  <div style={{
                    position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 36, fontWeight: 600, lineHeight: 1 }}>
                      {String(displayScore).padStart(2, '0')}
                    </div>
                    <div style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 10, color: 'var(--muted)', letterSpacing: '.12em', marginTop: 4 }}>HEALTH</div>
                  </div>
                </div>
              </div>

              {/* grade */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                <div style={{ perspective: 600 }}>
                  <div style={{
                    width: 88, height: 88, borderRadius: 12,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, fontSize: 40,
                    border: `2px solid ${currentGrade.hex}`,
                    color: currentGrade.hex,
                    boxShadow: `0 0 24px -6px ${currentGrade.hex}55`,
                    transform: gradeFlip ? 'rotateX(90deg)' : 'rotateX(0deg)',
                    transition: 'transform .5s cubic-bezier(.4,0,.2,1), color .5s, border-color .5s, box-shadow .5s',
                  }}>
                    {currentGrade.grade}
                  </div>
                </div>
                <div style={{
                  fontFamily: 'JetBrains Mono, monospace', fontSize: 12, letterSpacing: '.08em',
                  color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 7,
                }}>
                  <span style={{ color: 'rgba(255,255,255,.3)' }}>→</span>
                  <b style={{ fontWeight: 600, color: currentGrade.hex, transition: 'color .5s' }}>
                    {currentGrade.directive}
                  </b>
                </div>
              </div>
            </div>
          </div>

          {/* ── scoring copy ── */}
          <div style={{ flex: '1 1 340px', maxWidth: 460 }}>
            <div ref={copyRef} style={{
              fontFamily: 'Space Mono, monospace', fontSize: 16, lineHeight: 2,
              textAlign: 'left', color: 'var(--text)',
            }}>
              {scoringCopyText.split('').map((ch, i) => (
                <span key={i} style={{
                  opacity: i < charReveal ? 1 : 0.15,
                  color: i < charReveal ? 'var(--text)' : 'var(--muted)',
                  transition: 'opacity .2s',
                  whiteSpace: ch === '\n' ? undefined : undefined,
                }}>
                  {ch === '\n' ? <br key={`br-${i}`}/> : ch === ' ' ? ' ' : ch}
                </span>
              ))}
            </div>
            <div className="reveal" ref={el => { if (el) addReveal(el as HTMLElement) }} style={{ marginTop: 32 }}>
              <a href="#reports" style={{
                display: 'inline-block', borderRadius: 999, padding: '14px 28px',
                fontSize: '.8rem', letterSpacing: '.1em', textTransform: 'uppercase', fontWeight: 700,
                color: '#fff', cursor: 'pointer', border: '2px solid rgba(255,255,255,.75)',
                background: 'linear-gradient(123deg,#2a0407 7%,#ff3b3b 40%,#b0270f 72%,#ff8a3d 100%)',
                boxShadow: '0 4px 18px rgba(255,59,59,.35)',
                textDecoration: 'none', fontFamily: 'Space Mono, monospace',
                transition: 'transform .2s ease',
              }}
                onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-2px)')}
                onMouseLeave={e => (e.currentTarget.style.transform = 'translateY(0)')}
              >See Grade Reference</a>
            </div>
          </div>
        </div>
      </section>

      {/* ═══ DIAGNOSTICS ═══ */}
      <section id="diagnostics" style={{
        background: '#07070a',
        padding: '170px 0 40px',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* bg glow */}
        <div style={{
          position: 'absolute', top: -200, left: '50%', transform: 'translateX(-50%)',
          width: 900, height: 500, pointerEvents: 'none',
          background: 'radial-gradient(ellipse,rgba(255,60,60,.18),transparent 70%)',
        }}/>

        <h2 className="display-gradient" style={{
          fontFamily: 'JetBrains Mono, monospace', fontWeight: 800,
          fontSize: 'clamp(4rem,9vw,8rem)', textAlign: 'center',
          letterSpacing: '-2px', marginBottom: 24,
        }}>Diagnostics</h2>

        <p style={{
          textAlign: 'center', color: 'var(--muted)', fontSize: '.85rem',
          letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: 90,
          fontFamily: 'JetBrains Mono, monospace',
        }}>
          
        </p>

        {/* flashcard train — auto-scrolls, pauses on hover */}
        <div
  style={{
    width: "93%",
    maxWidth: "1450px",
    margin: "60px auto 0",
    overflow: "hidden",
    padding: "40px 0",
    boxSizing: "border-box",

    background: "linear-gradient(180deg,#0d0d12,#09090d)",
    border: "1px solid rgba(255,255,255,.06)",
    borderRadius: "28px",
    boxShadow: "0 30px 70px rgba(0,0,0,.45)",
  }}
  onMouseEnter={() => {
    diagPausedRef.current = true
  }}
  onMouseLeave={() => {
    diagPausedRef.current = false
  }}
>
          <div
            ref={diagTrackRef}
            style={{ display: 'flex', gap: 32, width: 'max-content', willChange: 'transform' }}
          >
            {[...DIAG_CARDS, ...DIAG_CARDS].map((card, i) => (
              <div
                key={`${card.num}-${i}`}
                className="diag-card"
                style={{
                  width: 305, minHeight: 270, padding: '28px 28px 24px',
                  borderRadius: 28,
                  background: 'linear-gradient(180deg,#17171f,#0d0d12)',
                  border: `1px solid ${card.accentColor}33`,
                  overflow: 'hidden',
                  position: 'relative',
                  boxShadow: '0 25px 50px rgba(0,0,0,.55)',
                  flexShrink: 0,
                  transition: 'transform .3s ease, box-shadow .3s ease, border-color .3s ease',
                }}
              >
                {/* glow overlay */}
                <div style={{
                  position: 'absolute', inset: 0,
                  background: `radial-gradient(circle at top,${card.accentColor}18,transparent 60%)`,
                }}/>

                <div style={{ position: 'relative', zIndex: 1 }}>
                  <span style={{
                    color: card.accentColor, fontWeight: 700, letterSpacing: 3,
                    fontSize: 11, fontFamily: 'JetBrains Mono, monospace',
                  }}>{card.num} — {card.label}</span>

                  <h3 style={{
                    margin: '14px 0 10px', fontSize: 26, color: 'white',
                    fontFamily: 'JetBrains Mono, monospace', fontWeight: 700,
                  }}>{card.title}</h3>

                  <p style={{ color: '#9d9daa', lineHeight: 1.8, fontSize: 14, marginBottom: 10 }}>
                    {card.desc}
                  </p>

                  {/* chart */}
                  <div style={{
                    background: 'rgba(0,0,0,.3)', borderRadius: 12,
                    border: `1px solid ${card.accentColor}22`, padding: '8px 4px 4px',
                  }}>
                    <div style={{
                      fontSize: 9, letterSpacing: '.1em', textTransform: 'uppercase',
                      color: card.accentColor, paddingLeft: 8, marginBottom: 4,
                      fontFamily: 'JetBrains Mono, monospace',
                    }}>
                      {card.chartType === 'area' ? 'TEMP · POWER' :
                       card.chartType === 'line' ? 'HEALTH SCORE' :
                       card.chartType === 'bar' ? 'GRADE DIST' :
                       card.chartType === 'area2' ? 'RECOVERABLE $K' :
                       card.chartType === 'bar2' ? 'WORKLOAD FIT' : 'DEGRADATION'}
                    </div>
                    <DiagChart chartType={card.chartType} active={true} replayTick={diagReplayTick}/>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <style>{`
          .diag-card:hover {
            transform: translateY(-6px) scale(1.02);
            box-shadow: 0 35px 80px rgba(0,0,0,.65);
            border-color: rgba(255,255,255,.25);
          }
        `}</style>
      </section>

      {/* ═══ REPORTS ═══ */}
      <section id="reports" style={{
        background: 'var(--bg)', borderRadius: '48px 48px 0 0', marginTop: -0,
        position: 'relative', zIndex: 3, padding: '70px 24px 60px',
      }}>
        <h2 className="display-gradient" style={{
          fontFamily: 'JetBrains Mono, monospace', fontWeight: 800,
          fontSize: 'clamp(2.6rem,10vw,8.5rem)', textTransform: 'uppercase',
          textAlign: 'center', letterSpacing: '-.02em', marginBottom: 70,
        }}>Reports</h2>

        <div ref={stackRef} style={{ maxWidth: 1040, margin: '0 auto' }}>
          {/* Card 1 */}
          {[
            {
              num: '01', tag: 'Reference', title: 'Grade Reference',
              content: (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.85rem', fontFamily: 'Space Mono, monospace' }}>
                  <thead>
                    <tr>
                      {['Grade', 'Range', 'Recommendation'].map(h => (
                        <th key={h} style={{ textAlign: 'left', color: 'var(--muted)', fontSize: '.66rem', textTransform: 'uppercase', letterSpacing: '.08em', paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { g: 'A', range: '90–100', rec: 'Keep', color: '#34d399' },
                      { g: 'B', range: '75–89', rec: 'Keep, discount 7%', color: '#60a5fa' },
                      { g: 'C', range: '60–74', rec: 'Repair?', color: '#fbbf24' },
                      { g: 'D', range: '40–59', rec: 'Repair or retire', color: '#fb923c' },
                      { g: 'F', range: '0–39', rec: 'Cannibalize for parts', color: '#f87171' },
                    ].map(row => (
                      <tr key={row.g}>
                        <td style={{ padding: '14px 0', borderBottom: '1px solid var(--border)' }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            width: 30, height: 30, borderRadius: 999, border: `2px solid ${row.color}`,
                            color: row.color, fontWeight: 800, fontSize: '.78rem',
                          }}>{row.g}</span>
                        </td>
                        <td style={{ padding: '14px 0', borderBottom: '1px solid var(--border)' }}>{row.range}</td>
                        <td style={{ padding: '14px 0', borderBottom: '1px solid var(--border)', color: row.color }}>{row.rec}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ),
            },
            {
              num: '02', tag: 'Method', title: 'Composite Score',
              content: (
                <div ref={ringRef} style={{ display: 'flex', flexWrap: 'wrap', gap: 36, alignItems: 'center', justifyContent: 'center' }}>
                  <RingChart animate={ringAnimate}/>
                  <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: '8px 26px', listStyle: 'none', padding: 0 }}>
                    {[
                      { k: 'ECC', pct: '30%', color: '#ff3b3b' },
                      { k: 'Bandwidth', pct: '20%', color: '#fb923c' },
                      { k: 'Thermal', pct: '15%', color: '#fbbf24' },
                      { k: 'Compute', pct: '15%', color: '#34d399' },
                      { k: 'Power', pct: '10%', color: '#22d3ee' },
                      { k: 'NVLink', pct: '10%', color: '#60a5fa' },
                    ].map(item => (
                      <li key={item.k} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '.78rem', color: 'var(--muted)', fontFamily: 'Space Mono, monospace' }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: item.color, flexShrink: 0 }}/>
                        <span style={{ color: 'var(--text)', fontWeight: 700, minWidth: 78 }}>{item.k}</span>
                        {item.pct}
                      </li>
                    ))}
                  </ul>
                </div>
              ),
            },
            {
              num: '03', tag: 'Live', title: 'Fleet Dashboard',
              content: (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 22 }}>
                    {[
                      { l: 'Fleet Score', v: '72', color: 'var(--text)' },
                      { l: 'Healthy', v: '5', color: '#34d399' },
                      { l: 'At Risk', v: '2', color: '#fbbf24' },
                      { l: 'Failed', v: '1', color: '#f87171' },
                      { l: 'Recoverable', v: '$148K', color: 'var(--text)' },
                      { l: 'Repair Cost', v: '$11K', color: '#fbbf24' },
                    ].map(kpi => (
                      <div key={kpi.l} style={{
                        background: 'var(--surface)', border: '1px solid var(--border)',
                        borderRadius: 14, padding: 14,
                      }}>
                        <div style={{ fontSize: '.62rem', textTransform: 'uppercase', color: 'var(--muted)', letterSpacing: '.06em', fontFamily: 'Space Mono, monospace' }}>{kpi.l}</div>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, fontFamily: 'JetBrains Mono, monospace', marginTop: 4, color: kpi.color }}>{kpi.v}</div>
                      </div>
                    ))}
                  </div>
                  {[
                    { g: 'A', w: '37%', count: 3, color: '#34d399' },
                    { g: 'B', w: '25%', count: 2, color: '#60a5fa' },
                    { g: 'C', w: '25%', count: 2, color: '#fbbf24' },
                    { g: 'D', w: '12%', count: 1, color: '#fb923c' },
                    { g: 'F', w: '0%', count: 0, color: '#f87171' },
                  ].map(row => (
                    <div key={row.g} style={{ display: 'grid', gridTemplateColumns: '22px 1fr 24px', alignItems: 'center', gap: 10, fontSize: '.78rem', margin: '8px 0', fontFamily: 'Space Mono, monospace' }}>
                      <span style={{ color: row.color, fontWeight: 800 }}>{row.g}</span>
                      <div style={{ height: 7, borderRadius: 999, background: 'var(--surface)', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: row.w, borderRadius: 999, background: row.color, transition: 'width 1s ease' }}/>
                      </div>
                      <span style={{ color: 'var(--muted)', textAlign: 'right' }}>{row.count}</span>
                    </div>
                  ))}
                </div>
              ),
            },
          ].map((card, i) => (
            <div key={card.num} style={{ height: '82vh', display: 'flex', alignItems: 'flex-start' }}>
              <div
                data-stack-card
                style={{
                  position: 'sticky', top: 110, width: '100%',
                  borderRadius: 44, border: '2px solid #2c2c33', background: 'var(--bg-elevated)',
                  padding: 34, transformOrigin: 'top center',
                  boxShadow: '0 30px 60px -30px rgba(0,0,0,.7)',
                  transition: 'transform .3s ease, opacity .3s ease',
                  animation: 'cardStackIn .8s ease both',
                  animationDelay: `${i * 120}ms`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', marginBottom: 28 }}>
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 800, fontSize: 'clamp(2rem,5vw,3.4rem)', color: '#3a3a42' }}>{card.num}</span>
                  <div>
                    <div style={{ fontSize: '.68rem', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--cyan)', fontWeight: 700, fontFamily: 'Space Mono, monospace' }}>{card.tag}</div>
                    <div style={{ fontSize: 'clamp(1.2rem,3vw,1.9rem)', fontWeight: 700, textTransform: 'uppercase', fontFamily: 'JetBrains Mono, monospace' }}>{card.title}</div>
                  </div>
                  <a href="#" style={{
                    marginLeft: 'auto', border: '2px solid var(--border-strong)', borderRadius: 999,
                    padding: '9px 18px', fontSize: '.7rem', letterSpacing: '.1em', textTransform: 'uppercase',
                    color: 'inherit', textDecoration: 'none', fontFamily: 'Space Mono, monospace',
                    transition: '.2s',
                  }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,.06)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >Live Preview</a>
                </div>
                {card.content}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ QUICKSTART ═══ */}
      <section id="quickstart" style={{ padding: '120px 24px 40px', maxWidth: 1080, margin: '0 auto' }}>
        <div className="reveal" ref={el => { if (el) addReveal(el as HTMLElement) }}
             style={{ fontSize: '.72rem', letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--cyan)', fontWeight: 700, marginBottom: 8, fontFamily: 'Space Mono, monospace' }}>
          Setup
        </div>
        <h2 className="reveal" ref={el => { if (el) addReveal(el as HTMLElement) }}
            style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)', textTransform: 'uppercase', marginTop: 8, fontFamily: 'JetBrains Mono, monospace', fontWeight: 800 }}>
          Quickstart
        </h2>
        <p className="reveal" ref={el => { if (el) addReveal(el as HTMLElement) }}
           style={{ marginTop: 12, maxWidth: 640, color: 'var(--muted)', fontSize: '.92rem', lineHeight: 1.8, fontFamily: 'Space Mono, monospace' }}>
          Run it against a simulator first. No hardware required to see the scoring pipeline end to end.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, marginTop: 36 }}>
          {[
            { title: 'Install', code: 'python3 -m venv .venv\n.venv/bin/pip install -r requirements.txt' },
            { title: 'Run pipeline', code: '.venv/bin/python simulator_demo.py' },
            { title: 'Collector', code: '.venv/bin/python -m collector.main \\\n  --backend simulator --no-publish' },
            { title: 'Dashboard', code: 'cd poc\n../.venv/bin/python -m uvicorn api:app --port 8080' },
          ].map((term, i) => (
            <div key={term.title} className="reveal" ref={el => { if (el) addReveal(el as HTMLElement) }}
                 style={{
                   borderRadius: 16, overflow: 'hidden', background: 'var(--bg-elevated)',
                   border: '1px solid var(--border)',
                   transition: '.2s', animationDelay: `${i * 80}ms`,
                 }}
                 onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-strong)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)' }}
                 onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(0)' }}
            >
              <div style={{
                padding: '12px 16px', fontSize: '.66rem', textTransform: 'uppercase',
                letterSpacing: '.08em', color: 'var(--muted)', borderBottom: '1px solid var(--border)',
                display: 'flex', gap: 8, alignItems: 'center', fontFamily: 'Space Mono, monospace',
              }}>
                {['#f87171', '#fbbf24', '#34d399'].map((c, j) => (
                  <span key={j} style={{ width: 8, height: 8, borderRadius: 999, background: c }}/>
                ))}
                <span style={{ marginLeft: 8 }}>{term.title}</span>
              </div>
              <pre style={{
                padding: '16px', fontSize: '.78rem', overflow: 'auto', whiteSpace: 'pre',
                fontFamily: 'JetBrains Mono, monospace', color: 'var(--text)', lineHeight: 1.7, margin: 0,
              }}>{term.code}</pre>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginTop: 44 }}>
          <button style={{
            borderRadius: 999, padding: '15px 30px', fontSize: '.8rem', letterSpacing: '.1em',
            textTransform: 'uppercase', fontWeight: 700, color: '#fff', cursor: 'pointer',
            border: '2px solid rgba(255,255,255,.75)',
            background: 'linear-gradient(123deg,#2a0407 7%,#ff3b3b 40%,#b0270f 72%,#ff8a3d 100%)',
            boxShadow: '0 4px 18px rgba(255,59,59,.35)',
            transition: 'transform .2s ease',
            fontFamily: 'Space Mono, monospace',
          }}
            onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-2px)')}
            onMouseLeave={e => (e.currentTarget.style.transform = 'translateY(0)')}
          >Get Started</button>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer style={{
        borderTop: '1px solid var(--border)', padding: '56px 24px 34px',
        textAlign: 'center', marginTop: 60,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', fontWeight: 700, letterSpacing: '.1em', fontFamily: 'Space Mono, monospace' }}>
          <svg width="20" height="20" viewBox="0 0 32 32" fill="none">
            <circle cx="16" cy="16" r="14" stroke="currentColor" strokeOpacity=".35" strokeWidth="1.4"/>
            <path d="M4 16H11L14 8L18 24L21 16H28" stroke="#ff3b3b" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          GPU DIAGNOSTICS
        </div>
        <p style={{ maxWidth: 420, margin: '14px auto 0', fontSize: '.82rem', color: 'var(--muted)', fontFamily: 'Space Mono, monospace' }}>
          Diagnostics for fleets that can't afford to guess.
        </p>
        <div style={{ display: 'flex', gap: 24, justifyContent: 'center', flexWrap: 'wrap', margin: '18px 0', fontSize: '.78rem', color: 'var(--muted)', fontFamily: 'Space Mono, monospace' }}>
          {['Scoring', 'Diagnostics', 'Quickstart', 'Sign In'].map(l => (
            <a key={l} href="#" style={{ color: 'inherit', textDecoration: 'none', transition: 'color .2s' }}
               onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
               onMouseLeave={e => (e.currentTarget.style.color = 'var(--muted)')}
            >{l}</a>
          ))}
        </div>
        <p style={{ color: 'rgba(244,244,247,.3)', fontSize: '.72rem', marginTop: 10, fontFamily: 'Space Mono, monospace' }}>
          © 2026 GPU DIAGNOSTICS.
        </p>
      </footer>

    </div>
  )
}