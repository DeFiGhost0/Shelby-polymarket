
"use client";

// useState — lets a component "remember" data that can change
// useEffect — lets you run code when the page loads or data changes
// useCallback — optimises functions so they don't re-create every render
import { useState, useEffect, useCallback } from "react";

// These are animation tools from the framer-motion library
// motion.div = a <div> that can animate
// AnimatePresence = handles animations when elements appear/disappear
import { motion, AnimatePresence } from "framer-motion";

// Icons from lucide-react — each is a React component that renders an SVG icon
import {
  TrendingUp,    // upward arrow chart icon
  TrendingDown,  // downward arrow chart icon
  Minus,         // flat line icon
  RefreshCw,     // circular refresh arrow icon
  Activity,      // heartbeat/activity icon
  Shield,        // shield icon (for trust/security)
  Zap,           // lightning bolt (for speed)
  ChevronDown,   // downward chevron (for dropdowns)
  ExternalLink,  // arrow leaving box (for external links)
  AlertCircle,   // circle with ! (for warnings)
} from "lucide-react";

// Recharts — a charting library built for React
// Each import is a piece of a chart you can compose together
import {
  LineChart,      // the overall chart container
  Line,           // the line itself
  XAxis,          // the horizontal axis
  YAxis,          // the vertical axis
  Tooltip,        // the popup when you hover
  ResponsiveContainer, // makes chart resize with its parent element
  Area,           // filled area under the line
  AreaChart,      // chart type that uses Area instead of Line
} from "recharts";

interface Signal {
  priceVelocity: number;      // how fast price is moving (e.g. 0.0003)
  bidAskImbalance: number;    // order book pressure (-1 to +1)
  volumeWeightedPrice: number; // average price weighted by volume
  trendDirection: "up" | "down" | "neutral"; // only these 3 strings allowed
}

interface Prediction {
  conditionId: string;        // unique market ID from Polymarket
  question: string;           // the market question
  capturedAt: string;         // ISO timestamp when data was captured
  currentPrice: number;       // current implied probability (0-1)
  predictedPrice: number;     // model's prediction (0-1)
  confidence: number;         // model confidence (0-1)
  recommendation: "YES" | "NO" | "HOLD"; // only these 3 values allowed
  signals: Signal;            // the 4 signals that drove the prediction
  history: number[];          // array of past prices for the chart
}

const MOCK_DATA: Prediction[] = [
  {
    conditionId: "0xabc001",
    question: "Will the Federal Reserve cut rates before September 2026?",
    capturedAt: new Date(Date.now() - 45000).toISOString(),
    currentPrice: 0.612,
    predictedPrice: 0.671,
    confidence: 0.74,
    recommendation: "YES",
    signals: { priceVelocity: 0.0003, bidAskImbalance: 0.42, volumeWeightedPrice: 0.635, trendDirection: "up" },
    history: [0.54,0.55,0.57,0.56,0.58,0.60,0.59,0.61,0.62,0.61,0.63,0.612],
  },
  {
    conditionId: "0xabc002",
    question: "Will Bitcoin exceed $120,000 by end of 2026?",
    capturedAt: new Date(Date.now() - 60000).toISOString(),
    currentPrice: 0.483,
    predictedPrice: 0.451,
    confidence: 0.68,
    recommendation: "NO",
    signals: { priceVelocity: -0.0002, bidAskImbalance: -0.31, volumeWeightedPrice: 0.471, trendDirection: "down" },
    history: [0.52,0.51,0.50,0.51,0.50,0.49,0.50,0.48,0.49,0.47,0.48,0.483],
  },
  {
    conditionId: "0xabc003",
    question: "Will there be a G7 summit agreement on AI regulation in 2026?",
    capturedAt: new Date(Date.now() - 30000).toISOString(),
    currentPrice: 0.510,
    predictedPrice: 0.515,
    confidence: 0.42,
    recommendation: "HOLD",
    signals: { priceVelocity: 0.00001, bidAskImbalance: 0.04, volumeWeightedPrice: 0.512, trendDirection: "neutral" },
    history: [0.49,0.50,0.51,0.50,0.51,0.52,0.51,0.50,0.51,0.51,0.510,0.510],
  },
  {
    conditionId: "0xabc004",
    question: "Will Ethereum ETF staking approval happen before Q3 2026?",
    capturedAt: new Date(Date.now() - 90000).toISOString(),
    currentPrice: 0.738,
    predictedPrice: 0.791,
    confidence: 0.81,
    recommendation: "YES",
    signals: { priceVelocity: 0.0005, bidAskImbalance: 0.61, volumeWeightedPrice: 0.762, trendDirection: "up" },
    history: [0.65,0.67,0.68,0.69,0.70,0.71,0.70,0.72,0.73,0.72,0.74,0.738],
  },
  {
    conditionId: "0xabc005",
    question: "Will US inflation (CPI) drop below 2.5% in 2026?",
    capturedAt: new Date(Date.now() - 120000).toISOString(),
    currentPrice: 0.327,
    predictedPrice: 0.298,
    confidence: 0.63,
    recommendation: "NO",
    signals: { priceVelocity: -0.0001, bidAskImbalance: -0.22, volumeWeightedPrice: 0.314, trendDirection: "down" },
    history: [0.36,0.35,0.34,0.35,0.34,0.33,0.34,0.33,0.32,0.33,0.33,0.327],
  },
  {
    conditionId: "0xabc006",
    question: "Will any new country adopt Bitcoin as legal tender in 2026?",
    capturedAt: new Date(Date.now() - 75000).toISOString(),
    currentPrice: 0.188,
    predictedPrice: 0.194,
    confidence: 0.38,
    recommendation: "HOLD",
    signals: { priceVelocity: 0.00005, bidAskImbalance: 0.08, volumeWeightedPrice: 0.191, trendDirection: "neutral" },
    history: [0.17,0.18,0.18,0.19,0.18,0.19,0.19,0.18,0.19,0.19,0.188,0.188],
  },
];

/**
 * Converts a decimal (0.612) to a percentage string ("61.2%")
 * toFixed(1) means "show 1 decimal place"
 */
function toPercent(v: number): string {
  return (v * 100).toFixed(1) + "%";
}

/**
 * Calculates the difference between predicted and current price
 * Returns it as a signed string like "+5.9pp" or "-3.2pp"
 * "pp" = percentage points
 */
function deltaStr(curr: number, pred: number): string {
  const d = (pred - curr) * 100;
  return (d >= 0 ? "+" : "") + d.toFixed(1) + "pp";
}

/**
 * Returns "up", "down", or "flat" based on comparing two numbers
 * This tells us which direction the model thinks price will move
 */
function direction(curr: number, pred: number): "up" | "down" | "flat" {
  const d = pred - curr;
  if (d > 0.01) return "up";
  if (d < -0.01) return "down";
  return "flat";
}

/**
 * Converts a past ISO timestamp into a human-readable "time ago" string
 * e.g. "45s ago" or "3m ago"
 *
 * Math.floor() rounds DOWN to nearest whole number
 * Date.now() = current time in milliseconds
 * new Date(iso).getTime() = converts ISO string to milliseconds
 */
function timeAgo(iso: string): string {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  return `${Math.floor(secs / 3600)}h ago`;
}

/**
 * BADGE COMPONENT
 * Renders a coloured pill showing YES / NO / HOLD
 *
 * { rec }: Prediction["recommendation"]
 *   → "rec" is the prop name
 *   → Prediction["recommendation"] is its type (must be "YES", "NO", or "HOLD")
 */
function Badge({ rec }: { rec: Prediction["recommendation"] }) {
 
  const styles = {
    YES:  "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30",
    NO:   "bg-red-500/20 text-red-300 border border-red-500/30",
    HOLD: "bg-amber-500/20 text-amber-300 border border-amber-500/30",
  };

  return (
    <span className={`text-xs font-bold px-2 py-0.5 rounded tracking-widest ${styles[rec]}`}>
      {rec}
    </span>
  );
}

/**
 * TREND ICON COMPONENT
 * Shows an animated arrow icon based on direction
 *
 * "dir" prop can only be "up", "down", or "flat"
 *
 * animate={{ y: [0, -3, 0] }}
 * → This is framer-motion animation syntax
 * → It means: move 0px down, then -3px up, then 0px down (bounces)
 *
 * transition={{ repeat: Infinity, duration: 1.5 }}
 * → repeat forever, each cycle takes 1.5 seconds
 */
function TrendIcon({ dir }: { dir: "up" | "down" | "flat" }) {
  if (dir === "up") return (
    <motion.div animate={{ y: [0, -3, 0] }} transition={{ repeat: Infinity, duration: 1.5 }}>
      <TrendingUp className="w-5 h-5 text-emerald-400" />
    </motion.div>
  );
  if (dir === "down") return (
    <motion.div animate={{ y: [0, 3, 0] }} transition={{ repeat: Infinity, duration: 1.5 }}>
      <TrendingDown className="w-5 h-5 text-red-400" />
    </motion.div>
  );
  return <Minus className="w-5 h-5 text-zinc-500" />;
}

/**
 * MINI CHART COMPONENT
 * A small sparkline chart showing price history
 *
 * PROPS:
 * - history: number[]  → array of prices like [0.54, 0.55, 0.57, ...]
 * - rec: "YES"|"NO"|"HOLD"  → determines chart colour
 *
 * HOW RECHARTS WORKS:
 * 1. ResponsiveContainer → makes chart fill its parent div's width
 * 2. AreaChart → the overall chart, receives "data" array
 * 3. Area → the actual line + filled area underneath
 * 4. Tooltip → popup on hover
 *
 * data.map() → transforms the history array into the format recharts needs
 * [0.54, 0.55] → [{ v: 54 }, { v: 55 }]  (recharts wants objects)
 */
function MiniChart({ history, rec }: { history: number[]; rec: Prediction["recommendation"] }) {
  const color = rec === "YES" ? "#10b981" : rec === "NO" ? "#ef4444" : "#f59e0b";

  /**
   * .map((val, i) => ...)
   * .map() loops over every item in an array and transforms it
   * val = the current item (e.g. 0.54)
   * i = the index/position (e.g. 0, 1, 2...)
   * Returns a new array with the transformed items
   */
  const data = history.map((val, i) => ({ i, v: parseFloat((val * 100).toFixed(1)) }));

  return (
    <ResponsiveContainer width="100%" height={64}>
      <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        {/* defs = SVG definitions, used to define the gradient */}
        <defs>
          {/* linearGradient = fades from color at top to transparent at bottom */}
          <linearGradient id={`g-${rec}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.3} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        {/* Hide both axes for a clean sparkline look */}
        <XAxis dataKey="i" hide />
        <YAxis domain={["auto", "auto"]} hide />
        <Tooltip
          contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 6, fontSize: 11 }}
          labelStyle={{ display: "none" }}
          formatter={(v) => [v != null ? `${Number(v).toFixed(1)}%` : "0%", ""]}
        />
        <Area
          type="monotone"        // smooth curved line
          dataKey="v"            // which field in data to use
          stroke={color}         // line colour
          strokeWidth={1.5}      // line thickness in pixels
          fill={`url(#g-${rec})`} // fill with our gradient defined above
          dot={false}            // don't show dots on data points
          animationDuration={800} // animate drawing the line over 800ms
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/**
 * MARKET CARD COMPONENT
 * The main card UI for each prediction.
 * Receives a full Prediction object as a prop.
 *
 * DESTRUCTURING:
 * function MarketCard({ prediction }: { prediction: Prediction })
 * { prediction } = "pull out the 'prediction' field from the props object"
 * This is a shorthand for: function MarketCard(props) { const prediction = props.prediction }
 */
function MarketCard({ prediction, index }: { prediction: Prediction; index: number }) {
  /**
   * useState — React's way to store data that can change
   *
   * const [expanded, setExpanded] = useState(false)
   *
   * - expanded = current value (starts as false = card is collapsed)
   * - setExpanded = function to update the value
   * - useState(false) = initial value is false
   *
   * When you call setExpanded(true), React re-renders the component
   * with the new value. This is how interactive UI works in React.
   */
  const [expanded, setExpanded] = useState(false);

  const dir = direction(prediction.currentPrice, prediction.predictedPrice);
  const delta = deltaStr(prediction.currentPrice, prediction.predictedPrice);

  /**
   * TAILWIND CSS LOOKUP TABLE
   * Same pattern as Badge — pick the right styles based on recommendation
   */
  const borderColor = {
    YES:  "border-emerald-500/20 hover:border-emerald-500/40",
    NO:   "border-red-500/20 hover:border-red-500/40",
    HOLD: "border-amber-500/20 hover:border-amber-500/40",
  }[prediction.recommendation];

  return (
    /**
     * motion.div — an animated div from framer-motion
     *
     * initial={{ opacity: 0, y: 20 }}
     * → starts invisible (opacity 0) and 20px below final position
     *
     * animate={{ opacity: 1, y: 0 }}
     * → animates to fully visible and in normal position
     *
     * transition={{ delay: index * 0.08 }}
     * → each card delays slightly more than the previous one
     * → creates a "staggered" reveal effect (cards appear one after another)
     *
     * whileHover={{ scale: 1.01 }}
     * → card slightly grows when you hover over it
     */
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.4 }}
      whileHover={{ scale: 1.01 }}
      className={`relative bg-zinc-900 border rounded-xl p-5 cursor-pointer transition-colors duration-200 ${borderColor}`}
      onClick={() => setExpanded(!expanded)}
      /**
       * onClick={() => setExpanded(!expanded)}
       * When clicked: set expanded to the OPPOSITE of its current value
       * !expanded = "not expanded"
       * If expanded is false → !false = true (opens card)
       * If expanded is true  → !true = false (closes card)
       */
    >
      {/* TOP ROW: question + badge */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <p className="text-sm text-zinc-200 font-medium leading-snug flex-1 line-clamp-2">
          {prediction.question}
        </p>
        <Badge rec={prediction.recommendation} />
      </div>

      {/* PRICE ROW */}
      <div className="flex items-end gap-3 mb-3">
        <div className="flex items-center gap-2">
          <TrendIcon dir={dir} />
          {/**
           * text-3xl = large font size
           * font-mono = monospace font (all characters same width, good for numbers)
           * tabular-nums = numbers align vertically (important for price displays)
           */}
          <span className="text-3xl font-mono font-bold text-white tabular-nums">
            {toPercent(prediction.currentPrice)}
          </span>
        </div>
        <div className="pb-1 flex items-center gap-2">
          <span className="text-zinc-500 text-sm">→</span>
          <span className="text-sm font-mono text-zinc-400">
            {toPercent(prediction.predictedPrice)}
          </span>
          <span className={`text-xs font-mono font-bold ${
            dir === "up" ? "text-emerald-400" : dir === "down" ? "text-red-400" : "text-zinc-500"
          }`}>
            {delta}
          </span>
        </div>
      </div>

      {/* MINI CHART */}
      <MiniChart history={prediction.history} rec={prediction.recommendation} />

      {/* CONFIDENCE BAR */}
      <div className="mt-3 flex items-center gap-3">
        <div className="flex-1 h-1 bg-zinc-800 rounded-full overflow-hidden">
          {/**
           * style={{ width: `${prediction.confidence * 100}%` }}
           * Inline style — sets width dynamically based on confidence value
           * 0.74 confidence → "74%" width
           * Template literal `${...}%` builds the string: "74%"
           */}
          <motion.div
            className="h-full bg-zinc-400 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${prediction.confidence * 100}%` }}
            transition={{ delay: index * 0.08 + 0.3, duration: 0.6 }}
          />
        </div>
        <span className="text-xs font-mono text-zinc-500">
          {Math.round(prediction.confidence * 100)}% conf
        </span>
        <span className="text-xs text-zinc-600">{timeAgo(prediction.capturedAt)}</span>
      </div>

      {/**
       * EXPANDABLE SIGNALS SECTION
       *
       * AnimatePresence — framer-motion wrapper needed for exit animations
       * Without this, elements just disappear instead of animating out
       *
       * {expanded && <motion.div>...</motion.div>}
       * → Only renders this div when expanded is true
       * → When expanded becomes false, AnimatePresence handles the exit animation
       */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="mt-4 pt-4 border-t border-zinc-800 grid grid-cols-2 gap-3">
              {/**
               * SIGNAL BREAKDOWN — shows the 4 model signals
               * Each "signal pill" is the same layout, just different data
               */}
              <SignalPill
                label="Bid/Ask Imbalance"
                value={`${prediction.signals.bidAskImbalance >= 0 ? "+" : ""}${(prediction.signals.bidAskImbalance * 100).toFixed(0)}%`}
                positive={prediction.signals.bidAskImbalance > 0}
              />
              <SignalPill
                label="Trend Direction"
                value={prediction.signals.trendDirection}
                positive={prediction.signals.trendDirection === "up"}
              />
              <SignalPill
                label="VW Price"
                value={toPercent(prediction.signals.volumeWeightedPrice)}
                positive={prediction.signals.volumeWeightedPrice > prediction.currentPrice}
              />
              <SignalPill
                label="Stored on Shelby"
                value="✓ on-chain"
                positive={true}
              />
            </div>
            <p className="mt-3 text-xs text-zinc-600 leading-relaxed">
              Data captured at {new Date(prediction.capturedAt).toLocaleTimeString()} and committed
              to the Aptos blockchain via Shelby. Blob: polymarket/latest/{prediction.conditionId.slice(0, 10)}…
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EXPAND INDICATOR — rotating chevron arrow */}
      <motion.div
        className="absolute bottom-3 right-4 text-zinc-600"
        animate={{ rotate: expanded ? 180 : 0 }}
        transition={{ duration: 0.2 }}
      >
        <ChevronDown className="w-4 h-4" />
      </motion.div>
    </motion.div>
  );
}

/**
 * SIGNAL PILL COMPONENT
 * A small data chip showing one signal value
 */
function SignalPill({ label, value, positive }: {
  label: string;
  value: string;
  positive: boolean;
}) {
  return (
    <div className="bg-zinc-800/60 rounded-lg p-2.5">
      <p className="text-xs text-zinc-500 mb-1">{label}</p>
      <p className={`text-sm font-mono font-medium ${positive ? "text-emerald-400" : "text-red-400"}`}>
        {value}
      </p>
    </div>
  );
}

export default function Home() {
  /**
   * STATE VARIABLES
   * These are all the "memory slots" this page needs:
   *
   * predictions — the array of market predictions (initially empty)
   * loading — is data currently being fetched? (starts true)
   * filter — which recommendation to show ("ALL", "YES", "NO", "HOLD")
   * sortBy — how to sort the table ("confidence" or "delta")
   * walletConnected — has user connected their Aptos wallet?
   * lastUpdated — when was the data last refreshed?
   * activeTab — which tab is selected ("cards" or "table")
   */
  const [predictions, setPredictions]       = useState<Prediction[]>([]);
  const [loading, setLoading]               = useState(true);
  const [filter, setFilter]                 = useState<"ALL" | "YES" | "NO" | "HOLD">("ALL");
  const [sortBy, setSortBy]                 = useState<"confidence" | "delta">("confidence");
  const [walletConnected, setWalletConnected] = useState(false);
  const [lastUpdated, setLastUpdated]       = useState<string>("");
  const [activeTab, setActiveTab]           = useState<"cards" | "table">("cards");

  /**
   * useCallback — a performance optimisation
   * Wraps a function so it's not re-created on every render
   * Only re-creates if the items in [] change (empty = never re-creates)
   *
   * This function simulates loading data from Shelby.
   * In production, replace the mock with:
   *   const res = await fetch('/api/predictions')
   *   const data = await res.json()
   *   setPredictions(data)
   */
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("http://localhost:4000/api/predictions");
      const json = await res.json();
      setPredictions(json.data);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      console.error("Could not load data:", err);
      // If Node.js server is not running, fall back to mock data
      setPredictions(MOCK_DATA);
      setLastUpdated(new Date().toLocaleTimeString());
    }
    setLoading(false);
  }, []);

  /**
   * useEffect — runs code when the component mounts (appears on screen)
   * and sets up auto-refresh every 30 seconds
   *
   * The function inside runs ONCE when the page first loads.
   * setInterval runs loadData every 30,000ms (30 seconds)
   *
   * The "return" is a cleanup function — it runs when the component
   * unmounts (user leaves the page) to prevent memory leaks.
   * clearInterval stops the auto-refresh when the page is closed.
   *
   * [loadData] = dependency array — re-run effect if loadData changes
   */
  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 30_000);
    return () => clearInterval(interval);
  }, [loadData]);

  /**
   * DERIVED STATE — calculated from existing state, no useState needed
   *
   * .filter() — keeps only items that match a condition
   * If filter is "ALL", keep everything (returns true for all)
   * Otherwise, keep only predictions where recommendation matches filter
   *
   * .sort() — sorts array by a comparator function
   * (a, b) => b.confidence - a.confidence
   * → If result is positive, b comes first (highest confidence first)
   * → This sorts in DESCENDING order (high to low)
   */
  const filtered = predictions
    .filter((p) => filter === "ALL" || p.recommendation === filter)
    .sort((a, b) => {
      if (sortBy === "confidence") return b.confidence - a.confidence;
      // Sort by absolute delta (largest moves first)
      return Math.abs(b.predictedPrice - b.currentPrice) - Math.abs(a.predictedPrice - a.currentPrice);
    });

  // Quick stats — .filter().length counts matching items
  const yesCount  = predictions.filter((p) => p.recommendation === "YES").length;
  const noCount   = predictions.filter((p) => p.recommendation === "NO").length;
  const holdCount = predictions.filter((p) => p.recommendation === "HOLD").length;
  const avgConf   = predictions.length
    ? predictions.reduce((sum, p) => sum + p.confidence, 0) / predictions.length
    : 0;
  /**
   * .reduce((sum, p) => sum + p.confidence, 0)
   * reduce() collapses an array into a single value
   * - sum = running total (starts at 0)
   * - p = current item
   * - sum + p.confidence = add this item's confidence to the total
   * Then divide by predictions.length to get the average
   */

   /**
   * TAILWIND CSS CLASSES USED HERE:
   * min-h-screen  = at least 100% of viewport height
   * bg-zinc-950   = very dark background
   * text-zinc-100 = light text
   * flex          = flexbox layout
   * items-center  = vertically centre children
   * gap-4         = 16px gap between children
   * grid          = CSS grid layout
   * grid-cols-2   = 2 equal columns
   */
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">

      {/* ── HEADER ── */}
      <header className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-sm sticky top-0 z-50">
        {/**
         * backdrop-blur-sm = blurs content behind the header
         * sticky top-0 = stays at the top when you scroll
         * z-50 = sits on top of other elements (z-index: 50)
         */}
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Animated logo dot */}
            <motion.div
              className="w-2 h-2 rounded-full bg-emerald-400"
              animate={{ scale: [1, 1.4, 1] }}
              transition={{ repeat: Infinity, duration: 2 }}
            />
            <span className="font-bold text-white tracking-tight">
              Shelby <span className="text-zinc-500">×</span> Polymarket
            </span>
            <span className="hidden sm:block text-xs font-mono text-zinc-600 bg-zinc-800 px-2 py-0.5 rounded">
              AI PREDICTIONS
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Last updated timestamp */}
            {lastUpdated && (
              <span className="hidden sm:block text-xs font-mono text-zinc-600">
                updated {lastUpdated}
              </span>
            )}

            {/* Refresh button */}
            <button
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-2 text-xs font-mono text-zinc-400 border border-zinc-700 hover:border-zinc-500 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40"
            >
              {/**
               * motion.div animate={{ rotate: 360 }} — spins when loading
               * The condition: loading ? {...} : {}
               * Ternary operator: condition ? valueIfTrue : valueIfFalse
               */}
              <motion.div animate={loading ? { rotate: 360 } : { rotate: 0 }}
                transition={{ duration: 1, repeat: loading ? Infinity : 0, ease: "linear" }}>
                <RefreshCw className="w-3.5 h-3.5" />
              </motion.div>
              {loading ? "loading..." : "refresh"}
            </button>

            {/* Wallet connect button — simulated for now */}
            <button
              onClick={() => setWalletConnected(!walletConnected)}
              className={`flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-lg border transition-all ${
                walletConnected
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : "bg-zinc-800 text-zinc-300 border-zinc-700 hover:border-zinc-500"
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              {walletConnected ? "connected" : "connect wallet"}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">

        {/* ── STATS STRIP ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {/**
           * Array of stat objects — we .map() over them to render each card
           * This avoids writing the same card HTML 4 times
           */}
          {[
            { label: "MARKETS", value: predictions.length, icon: <Activity className="w-4 h-4" />, color: "text-zinc-300" },
            { label: "BUY SIGNALS", value: yesCount, icon: <TrendingUp className="w-4 h-4" />, color: "text-emerald-400" },
            { label: "SELL SIGNALS", value: noCount, icon: <TrendingDown className="w-4 h-4" />, color: "text-red-400" },
            { label: "AVG CONFIDENCE", value: `${Math.round(avgConf * 100)}%`, icon: <Zap className="w-4 h-4" />, color: "text-amber-400" },
          ].map((stat, i) => (
            /**
             * key={i} — React requires a unique "key" when rendering lists
             * Helps React efficiently update only changed items
             */
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="bg-zinc-900 border border-zinc-800 rounded-xl p-4"
            >
              <div className={`flex items-center gap-2 mb-2 ${stat.color}`}>
                {stat.icon}
                <span className="text-xs font-mono tracking-wider text-zinc-500">{stat.label}</span>
              </div>
              <p className={`text-2xl font-mono font-bold ${stat.color}`}>
                {loading ? <span className="animate-pulse text-zinc-700">—</span> : stat.value}
              </p>
              {/**
               * loading ? <loading state> : <real value>
               * animate-pulse = Tailwind class that makes element fade in/out
               * This shows a placeholder while data loads
               */}
            </motion.div>
          ))}
        </div>

        {/* ── TOOLBAR: Tabs + Filters + Sort ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">

          {/* Tab switcher */}
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded-lg p-1 gap-1">
            {(["cards", "table"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-1.5 text-xs font-mono rounded-md transition-all ${
                  activeTab === tab
                    ? "bg-zinc-700 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filter buttons */}
            {(["ALL", "YES", "NO", "HOLD"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`text-xs font-mono px-3 py-1.5 rounded-lg border transition-all ${
                  filter === f
                    ? "bg-zinc-700 text-white border-zinc-600"
                    : "text-zinc-500 border-zinc-800 hover:border-zinc-600 hover:text-zinc-300"
                }`}
              >
                {f}
                {f !== "ALL" && (
                  <span className="ml-1.5 text-zinc-600">
                    {f === "YES" ? yesCount : f === "NO" ? noCount : holdCount}
                  </span>
                )}
              </button>
            ))}

            {/* Sort dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "confidence" | "delta")}
              className="text-xs font-mono bg-zinc-900 border border-zinc-800 text-zinc-400 px-3 py-1.5 rounded-lg outline-none cursor-pointer hover:border-zinc-600 transition-colors"
            >
              <option value="confidence">↓ confidence</option>
              <option value="delta">↓ signal strength</option>
            </select>
          </div>
        </div>

        {/* ── LOADING STATE ── */}
        {loading && predictions.length === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              /**
               * [...Array(6)] creates an array of 6 empty items
               * .map() renders 6 skeleton cards
               *
               * animate-pulse = pulsing grey placeholder (skeleton loading)
               */
              <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 animate-pulse">
                <div className="h-4 bg-zinc-800 rounded mb-3 w-3/4" />
                <div className="h-4 bg-zinc-800 rounded mb-5 w-1/2" />
                <div className="h-8 bg-zinc-800 rounded mb-3" />
                <div className="h-16 bg-zinc-800 rounded mb-3" />
                <div className="h-1 bg-zinc-800 rounded" />
              </div>
            ))}
          </div>
        )}

        {/* ── CARDS VIEW ── */}
        {!loading && activeTab === "cards" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.length === 0 ? (
              <div className="col-span-3 text-center py-20 text-zinc-600">
                <AlertCircle className="w-8 h-8 mx-auto mb-3" />
                <p className="font-mono text-sm">no markets match this filter</p>
              </div>
            ) : (
              filtered.map((p, i) => (
                <MarketCard key={p.conditionId} prediction={p} index={i} />
              ))
            )}
          </div>
        )}

        {/* ── TABLE VIEW ── */}
        {!loading && activeTab === "table" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden"
          >
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-800/40">
                  {["Market", "Current", "Predicted", "Δ Move", "Confidence", "Trend", "Signal"].map((h) => (
                    <th key={h} className="text-left text-xs font-mono text-zinc-500 tracking-wider px-5 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/**
                 * AnimatePresence + motion.tr = each row animates in
                 * layout prop = smooth animation when rows reorder
                 */}
                <AnimatePresence>
                  {filtered.map((p, i) => {
                    const dir = direction(p.currentPrice, p.predictedPrice);
                    return (
                      <motion.tr
                        key={p.conditionId}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: i * 0.04 }}
                        layout
                        className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors"
                      >
                        <td className="px-5 py-3.5 max-w-xs">
                          <p className="text-zinc-200 font-medium truncate text-xs">{p.question}</p>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-zinc-300">{toPercent(p.currentPrice)}</td>
                        <td className="px-5 py-3.5 font-mono text-zinc-300">{toPercent(p.predictedPrice)}</td>
                        <td className={`px-5 py-3.5 font-mono font-bold ${
                          dir === "up" ? "text-emerald-400" : dir === "down" ? "text-red-400" : "text-zinc-500"
                        }`}>
                          {deltaStr(p.currentPrice, p.predictedPrice)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="w-16 h-1 bg-zinc-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-zinc-400 rounded-full"
                                style={{ width: `${p.confidence * 100}%` }}
                              />
                            </div>
                            <span className="font-mono text-xs text-zinc-500">
                              {Math.round(p.confidence * 100)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-zinc-500 text-xs font-mono">{p.signals.trendDirection}</td>
                        <td className="px-5 py-3.5"><Badge rec={p.recommendation} /></td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </motion.div>
        )}

        {/* ── DISCLAIMER ── */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="mt-10 p-4 bg-zinc-900/60 border border-zinc-800 rounded-xl flex items-start gap-3"
        >
          <AlertCircle className="w-4 h-4 text-zinc-600 mt-0.5 shrink-0" />
          <p className="text-xs text-zinc-600 leading-relaxed">
            Predictions are generated by an AI model and stored on the{" "}
            <span className="text-zinc-400">Shelby decentralised network</span>, committed to the{" "}
            <span className="text-zinc-400">Aptos blockchain</span>. Market data sourced from{" "}
            <span className="text-zinc-400">Polymarket CLOB API</span>. This is not financial advice.
            Regulatory note: This interface is read-only — no orders are placed.
          </p>
        </motion.div>

      </main>
    </div>
  );
}