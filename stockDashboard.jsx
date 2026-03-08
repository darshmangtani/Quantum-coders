import { useState, useEffect, useCallback, useRef } from "react";
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

// ─── CONSTANTS & INITIAL DATA ────────────────────────────────────────────────
const INITIAL_BALANCE = 100000;
const STOCKS = [
  { symbol: "AAPL", name: "Apple Inc.", sector: "Technology", basePrice: 189.5 },
  { symbol: "MSFT", name: "Microsoft Corp.", sector: "Technology", basePrice: 415.2 },
  { symbol: "GOOGL", name: "Alphabet Inc.", sector: "Technology", basePrice: 175.8 },
  { symbol: "AMZN", name: "Amazon.com Inc.", sector: "Consumer", basePrice: 198.4 },
  { symbol: "NVDA", name: "NVIDIA Corp.", sector: "Technology", basePrice: 875.3 },
  { symbol: "TSLA", name: "Tesla Inc.", sector: "Automotive", basePrice: 248.7 },
  { symbol: "META", name: "Meta Platforms", sector: "Technology", basePrice: 502.1 },
  { symbol: "JPM", name: "JPMorgan Chase", sector: "Finance", basePrice: 198.6 },
  { symbol: "V", name: "Visa Inc.", sector: "Finance", basePrice: 275.4 },
  { symbol: "JNJ", name: "Johnson & Johnson", sector: "Healthcare", basePrice: 158.2 },
  { symbol: "WMT", name: "Walmart Inc.", sector: "Retail", basePrice: 68.9 },
  { symbol: "NFLX", name: "Netflix Inc.", sector: "Entertainment", basePrice: 625.8 },
];

const SECTOR_COLORS = {
  Technology: "#6366f1", Finance: "#f59e0b", Healthcare: "#10b981",
  Consumer: "#f97316", Automotive: "#ef4444", Entertainment: "#8b5cf6",
  Retail: "#06b6d4",
};

// ─── FINANCIAL CALCULATIONS ───────────────────────────────────────────────────
const calcPortfolioValue = (holdings, prices) =>
  Object.entries(holdings).reduce((sum, [sym, h]) => sum + h.qty * (prices[sym] || 0), 0);

const calcStockPL = (holding, currentPrice) => {
  const currentVal = holding.qty * currentPrice;
  const costBasis = holding.qty * holding.avgPrice;
  return { pl: currentVal - costBasis, pct: ((currentVal - costBasis) / costBasis) * 100, currentVal };
};

const calcTotalPL = (holdings, prices) => {
  let totalCost = 0, totalVal = 0;
  Object.entries(holdings).forEach(([sym, h]) => {
    totalCost += h.qty * h.avgPrice;
    totalVal += h.qty * (prices[sym] || 0);
  });
  return { pl: totalVal - totalCost, pct: totalCost ? ((totalVal - totalCost) / totalCost) * 100 : 0 };
};

// ─── PRICE SIMULATION ────────────────────────────────────────────────────────
const simulatePriceChange = (price) => {
  const change = (Math.random() - 0.48) * 0.012;
  return Math.max(price * 0.5, price * (1 + change));
};

const initPrices = () =>
  STOCKS.reduce((acc, s) => ({ ...acc, [s.symbol]: s.basePrice }), {});

// ─── STORAGE ─────────────────────────────────────────────────────────────────
const load = (key, fallback) => {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
};
const save = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} };

// ─── PRICE HISTORY ───────────────────────────────────────────────────────────
const initHistory = (prices) => {
  const now = Date.now();
  return STOCKS.reduce((acc, s) => {
    acc[s.symbol] = Array.from({ length: 20 }, (_, i) => ({
      t: now - (19 - i) * 30000,
      price: prices[s.symbol] * (1 + (Math.random() - 0.5) * 0.04),
    }));
    return acc;
  }, {});
};

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function App() {
  const [dark, setDark] = useState(() => load("dark", true));
  const [balance, setBalance] = useState(() => load("balance", INITIAL_BALANCE));
  const [holdings, setHoldings] = useState(() => load("holdings", {}));
  const [txHistory, setTxHistory] = useState(() => load("txHistory", []));
  const [prices, setPrices] = useState(() => load("prices", initPrices()));
  const [priceHistory, setPriceHistory] = useState(() => initHistory(load("prices", initPrices())));
  const [tab, setTab] = useState("market");
  const [selectedStock, setSelectedStock] = useState(null);
  const [tradeQty, setTradeQty] = useState("");
  const [tradeType, setTradeType] = useState("buy");
  const [searchQ, setSearchQ] = useState("");
  const [sortBy, setSortBy] = useState("symbol");
  const [sortDir, setSortDir] = useState("asc");
  const [toast, setToast] = useState(null);
  const [perfData, setPerfData] = useState([{ t: Date.now(), val: load("balance", INITIAL_BALANCE) }]);
  const [priceChanges, setPriceChanges] = useState({});
  const tickRef = useRef(0);

  // Persist
  useEffect(() => { save("balance", balance); }, [balance]);
  useEffect(() => { save("holdings", holdings); }, [holdings]);
  useEffect(() => { save("txHistory", txHistory); }, [txHistory]);
  useEffect(() => { save("prices", prices); }, [prices]);

  // Price tick
  useEffect(() => {
    const interval = setInterval(() => {
      tickRef.current++;
      setPrices(prev => {
        const next = { ...prev };
        const changes = {};
        STOCKS.forEach(s => {
          const old = prev[s.symbol];
          next[s.symbol] = simulatePriceChange(old);
          changes[s.symbol] = next[s.symbol] - old;
        });
        setPriceChanges(changes);
        setPriceHistory(ph => {
          const now = Date.now();
          const updated = { ...ph };
          STOCKS.forEach(s => {
            updated[s.symbol] = [...(ph[s.symbol] || []).slice(-49), { t: now, price: next[s.symbol] }];
          });
          return updated;
        });
        return next;
      });
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Portfolio perf tracking
  useEffect(() => {
    const pv = calcPortfolioValue(holdings, prices);
    setPerfData(prev => {
      const entry = { t: Date.now(), val: balance + pv };
      const next = [...prev.slice(-59), entry];
      return next;
    });
  }, [prices, balance, holdings]);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const executeTrade = useCallback(() => {
    const qty = parseInt(tradeQty);
    if (!selectedStock || isNaN(qty) || qty <= 0) { showToast("Enter a valid quantity", "error"); return; }
    const price = prices[selectedStock];
    const cost = qty * price;

    if (tradeType === "buy") {
      if (cost > balance) { showToast("Insufficient funds", "error"); return; }
      setBalance(b => b - cost);
      setHoldings(h => {
        const existing = h[selectedStock] || { qty: 0, avgPrice: 0 };
        const totalQty = existing.qty + qty;
        const avgPrice = (existing.qty * existing.avgPrice + cost) / totalQty;
        return { ...h, [selectedStock]: { qty: totalQty, avgPrice } };
      });
      setTxHistory(tx => [{ id: Date.now(), type: "BUY", symbol: selectedStock, qty, price, total: cost, ts: new Date().toISOString() }, ...tx.slice(0, 99)]);
      showToast(`Bought ${qty} ${selectedStock} @ $${price.toFixed(2)}`);
    } else {
      const owned = holdings[selectedStock]?.qty || 0;
      if (qty > owned) { showToast(`You only own ${owned} shares`, "error"); return; }
      const proceeds = qty * price;
      setBalance(b => b + proceeds);
      setHoldings(h => {
        const remaining = h[selectedStock].qty - qty;
        if (remaining === 0) { const { [selectedStock]: _, ...rest } = h; return rest; }
        return { ...h, [selectedStock]: { ...h[selectedStock], qty: remaining } };
      });
      setTxHistory(tx => [{ id: Date.now(), type: "SELL", symbol: selectedStock, qty, price, total: proceeds, ts: new Date().toISOString() }, ...tx.slice(0, 99)]);
      showToast(`Sold ${qty} ${selectedStock} @ $${price.toFixed(2)}`, "info");
    }
    setTradeQty("");
  }, [selectedStock, tradeQty, tradeType, prices, balance, holdings, showToast]);

  const resetPortfolio = () => {
    if (!confirm("Reset everything to starting balance of $100,000?")) return;
    setBalance(INITIAL_BALANCE);
    setHoldings({});
    setTxHistory([]);
    setPerfData([{ t: Date.now(), val: INITIAL_BALANCE }]);
    save("balance", INITIAL_BALANCE); save("holdings", {}); save("txHistory", []);
    showToast("Portfolio reset successfully");
  };

  const portfolioValue = calcPortfolioValue(holdings, prices);
  const totalAccountValue = balance + portfolioValue;
  const { pl: totalPL, pct: totalPLPct } = calcTotalPL(holdings, prices);
  const totalGainFromStart = totalAccountValue - INITIAL_BALANCE;
  const totalGainPct = (totalGainFromStart / INITIAL_BALANCE) * 100;

  const filteredStocks = STOCKS
    .filter(s => s.symbol.includes(searchQ.toUpperCase()) || s.name.toLowerCase().includes(searchQ.toLowerCase()))
    .sort((a, b) => {
      let va = sortBy === "price" ? prices[a.symbol] : sortBy === "change" ? priceChanges[a.symbol] || 0 : a[sortBy] || a.symbol;
      let vb = sortBy === "price" ? prices[b.symbol] : sortBy === "change" ? priceChanges[b.symbol] || 0 : b[sortBy] || b.symbol;
      if (typeof va === "string") return sortDir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === "asc" ? va - vb : vb - va;
    });

  const d = dark;
  const bg = d ? "bg-[#0a0e1a]" : "bg-[#f0f4ff]";
  const card = d ? "bg-[#111827] border-[#1e2a3a]" : "bg-white border-gray-200";
  const text = d ? "text-gray-100" : "text-gray-900";
  const muted = d ? "text-gray-400" : "text-gray-500";
  const border = d ? "border-[#1e2a3a]" : "border-gray-200";
  const hover = d ? "hover:bg-[#1a2535]" : "hover:bg-blue-50";
  const input = d ? "bg-[#0d1526] border-[#2a3a50] text-gray-100 placeholder-gray-600" : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-400";
  const tabBg = d ? "bg-[#0d1526]" : "bg-gray-100";

  const fmtUSD = (v) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(v);
  const fmtPct = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;

  const PLBadge = ({ val, pct, showPct = true }) => (
    <span className={`font-bold ${val >= 0 ? "text-emerald-400" : "text-red-400"}`}>
      {val >= 0 ? "▲" : "▼"} {fmtUSD(Math.abs(val))}
      {showPct && <span className="text-xs ml-1 opacity-80">{fmtPct(pct)}</span>}
    </span>
  );

  const selectedInfo = STOCKS.find(s => s.symbol === selectedStock);
  const selectedHolding = holdings[selectedStock];

  const pieData = Object.entries(holdings).map(([sym, h]) => ({
    name: sym, value: h.qty * (prices[sym] || 0),
  })).filter(d => d.value > 0);
  const PIE_COLORS = ["#6366f1", "#f59e0b", "#10b981", "#f97316", "#ef4444", "#8b5cf6", "#06b6d4"];

  return (
    <div className={`min-h-screen ${bg} ${text} font-mono`} style={{ fontFamily: "'IBM Plex Mono', 'Courier New', monospace" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-track { background: transparent; } ::-webkit-scrollbar-thumb { background: #2a3a50; border-radius: 2px; }
        .ticker-flash-green { animation: flashGreen 0.5s ease; }
        .ticker-flash-red { animation: flashRed 0.5s ease; }
        @keyframes flashGreen { 0%,100% { background: transparent; } 50% { background: rgba(16,185,129,0.2); } }
        @keyframes flashRed { 0%,100% { background: transparent; } 50% { background: rgba(239,68,68,0.2); } }
        .trade-btn { transition: all 0.15s; } .trade-btn:hover { transform: translateY(-1px); filter: brightness(1.1); }
        .stock-row { transition: background 0.15s; cursor: pointer; }
        .slide-in { animation: slideIn 0.25s ease; }
        @keyframes slideIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .pulse-dot { animation: pulseDot 2s infinite; }
        @keyframes pulseDot { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
      `}</style>

      {/* HEADER */}
      <header className={`sticky top-0 z-50 ${d ? "bg-[#080c18]/95" : "bg-white/95"} backdrop-blur border-b ${border} px-4 py-3`}>
        <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-sm">TS</div>
            <div>
              <div className="font-bold text-sm tracking-wider" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>TRADESIM</div>
              <div className={`text-[10px] ${muted} tracking-widest`}>VIRTUAL TRADING</div>
            </div>
          </div>

          {/* Summary strip */}
          <div className="hidden md:flex items-center gap-6">
            {[
              { label: "BALANCE", val: fmtUSD(balance), col: "" },
              { label: "PORTFOLIO", val: fmtUSD(portfolioValue), col: "" },
              { label: "TOTAL", val: fmtUSD(totalAccountValue), col: totalGainFromStart >= 0 ? "text-emerald-400" : "text-red-400" },
              { label: "P&L", val: `${totalGainFromStart >= 0 ? "+" : ""}${fmtUSD(totalGainFromStart)}`, col: totalGainFromStart >= 0 ? "text-emerald-400" : "text-red-400" },
            ].map(({ label, val, col }) => (
              <div key={label} className="text-center">
                <div className={`text-[9px] tracking-widest ${muted}`}>{label}</div>
                <div className={`text-sm font-bold ${col}`}>{val}</div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="pulse-dot w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
              <span className={muted}>LIVE</span>
            </div>
            <button onClick={() => setDark(d => !d)} className={`p-2 rounded border ${border} ${hover} text-xs transition-colors`}>
              {dark ? "☀" : "☾"}
            </button>
            <button onClick={resetPortfolio} className={`px-3 py-1.5 rounded border ${border} text-[10px] tracking-wider ${hover} transition-colors text-red-400 border-red-900`}>
              RESET
            </button>
          </div>
        </div>
      </header>

      {/* TABS */}
      <div className={`sticky top-[57px] z-40 ${d ? "bg-[#080c18]/95" : "bg-white/95"} backdrop-blur border-b ${border}`}>
        <div className="max-w-[1400px] mx-auto px-4 flex gap-1 py-2">
          {["market", "portfolio", "charts", "history"].map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded text-[11px] tracking-widest font-medium transition-all ${tab === t ? "bg-indigo-600 text-white" : `${muted} ${hover}`}`}>
              {t.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-4 py-4">

        {/* ── MARKET TAB ── */}
        {tab === "market" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Stock list */}
            <div className={`lg:col-span-2 rounded-xl border ${card} overflow-hidden`}>
              <div className={`px-4 py-3 border-b ${border} flex items-center gap-3`}>
                <span className="text-[11px] tracking-widest font-semibold">MARKET WATCH</span>
                <div className="flex-1 relative">
                  <input value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search stocks..."
                    className={`w-full pl-3 pr-3 py-1 rounded border text-[11px] ${input} focus:outline-none focus:border-indigo-500`} />
                </div>
                <select value={sortBy} onChange={e => setSortBy(e.target.value)}
                  className={`text-[10px] px-2 py-1 rounded border ${input} focus:outline-none`}>
                  <option value="symbol">SYMBOL</option>
                  <option value="name">NAME</option>
                  <option value="price">PRICE</option>
                  <option value="change">CHANGE</option>
                </select>
                <button onClick={() => setSortDir(d => d === "asc" ? "desc" : "asc")}
                  className={`text-xs px-2 py-1 rounded border ${border} ${hover}`}>{sortDir === "asc" ? "↑" : "↓"}</button>
              </div>

              {/* Table header */}
              <div className={`grid grid-cols-[2fr_1fr_1fr_1fr_80px] px-4 py-2 text-[9px] tracking-widest ${muted} border-b ${border}`}>
                <span>STOCK</span><span className="text-right">PRICE</span><span className="text-right">CHANGE</span><span className="text-right">OWNED</span><span className="text-center">TRADE</span>
              </div>

              <div className="overflow-y-auto max-h-[520px]">
                {filteredStocks.map(s => {
                  const change = priceChanges[s.symbol] || 0;
                  const changePct = prices[s.symbol] ? (change / (prices[s.symbol] - change)) * 100 : 0;
                  const owned = holdings[s.symbol]?.qty || 0;
                  const isSelected = selectedStock === s.symbol;
                  return (
                    <div key={s.symbol} onClick={() => { setSelectedStock(s.symbol); setTradeQty(""); }}
                      className={`stock-row grid grid-cols-[2fr_1fr_1fr_1fr_80px] px-4 py-3 border-b ${border} ${isSelected ? (d ? "bg-indigo-900/30 border-l-2 border-l-indigo-500" : "bg-indigo-50 border-l-2 border-l-indigo-500") : hover} ${change > 0 ? "ticker-flash-green" : change < 0 ? "ticker-flash-red" : ""}`}>
                      <div>
                        <div className="text-sm font-bold">{s.symbol}</div>
                        <div className={`text-[10px] ${muted}`}>{s.name}</div>
                        <div className="mt-0.5">
                          <span className="text-[9px] px-1.5 py-0.5 rounded" style={{ background: SECTOR_COLORS[s.sector] + "30", color: SECTOR_COLORS[s.sector] }}>{s.sector}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold">${prices[s.symbol]?.toFixed(2)}</div>
                      </div>
                      <div className="text-right">
                        <div className={`text-sm font-bold ${change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {change >= 0 ? "+" : ""}{change.toFixed(2)}
                        </div>
                        <div className={`text-[10px] ${change >= 0 ? "text-emerald-500" : "text-red-500"}`}>{fmtPct(changePct)}</div>
                      </div>
                      <div className="text-right">
                        {owned > 0 ? <span className="text-indigo-400 font-bold text-sm">{owned}</span> : <span className={`text-[11px] ${muted}`}>—</span>}
                      </div>
                      <div className="text-center flex gap-1 justify-center">
                        <button onClick={e => { e.stopPropagation(); setSelectedStock(s.symbol); setTradeType("buy"); setTradeQty(""); }}
                          className="px-2 py-1 bg-emerald-600/80 hover:bg-emerald-500 text-white text-[9px] rounded trade-btn">B</button>
                        <button onClick={e => { e.stopPropagation(); setSelectedStock(s.symbol); setTradeType("sell"); setTradeQty(""); }}
                          disabled={!owned}
                          className="px-2 py-1 bg-red-600/80 hover:bg-red-500 text-white text-[9px] rounded trade-btn disabled:opacity-30">S</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Trade panel */}
            <div className="flex flex-col gap-4">
              {/* Trade box */}
              <div className={`rounded-xl border ${card} p-4`}>
                {selectedStock ? (
                  <div className="slide-in">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <div className="text-xl font-bold">{selectedStock}</div>
                        <div className={`text-[11px] ${muted}`}>{selectedInfo?.name}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold">${prices[selectedStock]?.toFixed(2)}</div>
                        <div className={`text-xs ${(priceChanges[selectedStock] || 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                          {fmtPct(prices[selectedStock] ? ((priceChanges[selectedStock] || 0) / (prices[selectedStock] - (priceChanges[selectedStock] || 0))) * 100 : 0)}
                        </div>
                      </div>
                    </div>

                    {/* Mini chart */}
                    <div className="h-24 mb-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={priceHistory[selectedStock] || []}>
                          <defs>
                            <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <Area type="monotone" dataKey="price" stroke="#6366f1" strokeWidth={1.5} fill="url(#cg)" dot={false} />
                          <YAxis domain={['auto', 'auto']} hide />
                          <Tooltip contentStyle={{ background: d ? "#111827" : "#fff", border: "1px solid #1e2a3a", borderRadius: 4, fontSize: 10 }}
                            formatter={v => [`$${v.toFixed(2)}`, ""]} labelFormatter={() => ""} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    {selectedHolding && (
                      <div className={`p-3 rounded-lg border ${border} mb-4 text-[11px]`}>
                        <div className={`${muted} mb-2 tracking-widest`}>YOUR POSITION</div>
                        <div className="grid grid-cols-2 gap-2">
                          <div><span className={muted}>Qty:</span> <span className="font-bold">{selectedHolding.qty}</span></div>
                          <div><span className={muted}>Avg:</span> <span className="font-bold">${selectedHolding.avgPrice.toFixed(2)}</span></div>
                          <div><span className={muted}>Value:</span> <span className="font-bold">{fmtUSD(selectedHolding.qty * prices[selectedStock])}</span></div>
                          <div>
                            {(() => { const { pl, pct } = calcStockPL(selectedHolding, prices[selectedStock]); return <PLBadge val={pl} pct={pct} />; })()}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Trade inputs */}
                    <div className="flex gap-2 mb-3">
                      {["buy", "sell"].map(t => (
                        <button key={t} onClick={() => setTradeType(t)}
                          className={`flex-1 py-2 rounded text-[11px] tracking-widest font-bold transition-all trade-btn ${tradeType === t ? t === "buy" ? "bg-emerald-600 text-white" : "bg-red-600 text-white" : `border ${border} ${muted} ${hover}`}`}>
                          {t.toUpperCase()}
                        </button>
                      ))}
                    </div>

                    <input type="number" min="1" value={tradeQty} onChange={e => setTradeQty(e.target.value)}
                      placeholder="Quantity" className={`w-full px-3 py-2 rounded border text-sm ${input} focus:outline-none focus:border-indigo-500 mb-2`} />

                    {tradeQty && !isNaN(parseInt(tradeQty)) && parseInt(tradeQty) > 0 && (
                      <div className={`text-[10px] ${muted} mb-2 text-center`}>
                        Total: <span className="font-bold text-indigo-400">{fmtUSD(parseInt(tradeQty) * prices[selectedStock])}</span>
                        {tradeType === "buy" && <span className="ml-2">(Avail: {fmtUSD(balance)})</span>}
                        {tradeType === "sell" && selectedHolding && <span className="ml-2">(Owned: {selectedHolding.qty})</span>}
                      </div>
                    )}

                    <button onClick={executeTrade}
                      className={`w-full py-2.5 rounded font-bold text-sm tracking-wider trade-btn ${tradeType === "buy" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-red-600 hover:bg-red-500"} text-white`}>
                      {tradeType === "BUY" ? "CONFIRM BUY" : `CONFIRM ${tradeType.toUpperCase()}`}
                    </button>
                  </div>
                ) : (
                  <div className={`text-center py-12 ${muted} text-sm`}>
                    <div className="text-3xl mb-3 opacity-30">📊</div>
                    <div className="tracking-wider text-xs">SELECT A STOCK TO TRADE</div>
                  </div>
                )}
              </div>

              {/* Account summary */}
              <div className={`rounded-xl border ${card} p-4`}>
                <div className={`text-[9px] tracking-widest ${muted} mb-3`}>ACCOUNT SUMMARY</div>
                {[
                  { label: "Cash Balance", val: fmtUSD(balance), col: "text-indigo-400" },
                  { label: "Portfolio Value", val: fmtUSD(portfolioValue), col: "" },
                  { label: "Total Account Value", val: fmtUSD(totalAccountValue), col: "font-bold" },
                  { label: "Overall P&L", val: `${totalGainFromStart >= 0 ? "+" : ""}${fmtUSD(totalGainFromStart)}`, col: totalGainFromStart >= 0 ? "text-emerald-400 font-bold" : "text-red-400 font-bold" },
                  { label: "Return", val: fmtPct(totalGainPct), col: totalGainPct >= 0 ? "text-emerald-400" : "text-red-400" },
                ].map(({ label, val, col }) => (
                  <div key={label} className={`flex justify-between items-center py-2 border-b ${border} last:border-0 text-sm`}>
                    <span className={`text-[11px] ${muted}`}>{label}</span>
                    <span className={col}>{val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── PORTFOLIO TAB ── */}
        {tab === "portfolio" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <div className={`rounded-xl border ${card} overflow-hidden`}>
                <div className={`px-4 py-3 border-b ${border} text-[11px] tracking-widest font-semibold`}>HOLDINGS</div>
                {Object.keys(holdings).length === 0 ? (
                  <div className={`py-16 text-center ${muted} text-sm`}>
                    <div className="text-4xl mb-3 opacity-20">💼</div>
                    <div>No positions. Start trading in the Market tab.</div>
                  </div>
                ) : (
                  <>
                    <div className={`grid grid-cols-[2fr_1fr_1fr_1fr_1fr] px-4 py-2 text-[9px] tracking-widest ${muted} border-b ${border}`}>
                      <span>STOCK</span><span className="text-right">QTY</span><span className="text-right">AVG COST</span><span className="text-right">CURR PRICE</span><span className="text-right">P&L</span>
                    </div>
                    {Object.entries(holdings).map(([sym, h]) => {
                      const { pl, pct, currentVal } = calcStockPL(h, prices[sym] || 0);
                      const info = STOCKS.find(s => s.symbol === sym);
                      return (
                        <div key={sym} className={`grid grid-cols-[2fr_1fr_1fr_1fr_1fr] px-4 py-3 border-b ${border} ${hover} cursor-pointer`}
                          onClick={() => { setSelectedStock(sym); setTab("market"); }}>
                          <div>
                            <div className="font-bold">{sym}</div>
                            <div className={`text-[10px] ${muted}`}>{info?.name}</div>
                            <div className="text-[10px] text-indigo-400 mt-0.5">{fmtUSD(currentVal)}</div>
                          </div>
                          <div className="text-right font-bold">{h.qty}</div>
                          <div className="text-right">
                            <div className="text-sm">${h.avgPrice.toFixed(2)}</div>
                            <div className={`text-[10px] ${muted}`}>{fmtUSD(h.qty * h.avgPrice)}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-bold">${(prices[sym] || 0).toFixed(2)}</div>
                          </div>
                          <div className="text-right">
                            <div className={`font-bold text-sm ${pl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                              {pl >= 0 ? "+" : ""}{fmtUSD(pl)}
                            </div>
                            <div className={`text-[10px] ${pl >= 0 ? "text-emerald-500" : "text-red-500"}`}>{fmtPct(pct)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              {/* Pie chart */}
              {pieData.length > 0 && (
                <div className={`rounded-xl border ${card} p-4`}>
                  <div className={`text-[9px] tracking-widest ${muted} mb-3`}>ALLOCATION</div>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                          labelLine={false} fontSize={9}>
                          {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={v => fmtUSD(v)} contentStyle={{ background: d ? "#111827" : "#fff", border: "1px solid #1e2a3a", fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* P&L Summary */}
              <div className={`rounded-xl border ${card} p-4`}>
                <div className={`text-[9px] tracking-widest ${muted} mb-3`}>P&L SUMMARY</div>
                <div className="space-y-3">
                  <div className={`p-3 rounded-lg border ${border} text-center`}>
                    <div className={`text-[9px] ${muted} tracking-widest`}>UNREALIZED P&L</div>
                    <div className={`text-xl font-bold mt-1 ${totalPL >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {totalPL >= 0 ? "+" : ""}{fmtUSD(totalPL)}
                    </div>
                    <div className={`text-xs ${totalPL >= 0 ? "text-emerald-500" : "text-red-500"}`}>{fmtPct(totalPLPct)}</div>
                  </div>
                  <div className={`p-3 rounded-lg border ${border} text-center`}>
                    <div className={`text-[9px] ${muted} tracking-widest`}>TOTAL RETURN</div>
                    <div className={`text-xl font-bold mt-1 ${totalGainFromStart >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                      {totalGainFromStart >= 0 ? "+" : ""}{fmtUSD(totalGainFromStart)}
                    </div>
                    <div className={`text-xs ${totalGainFromStart >= 0 ? "text-emerald-500" : "text-red-500"}`}>{fmtPct(totalGainPct)}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── CHARTS TAB ── */}
        {tab === "charts" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Portfolio performance */}
            <div className={`rounded-xl border ${card} p-4`}>
              <div className={`text-[9px] tracking-widest ${muted} mb-4`}>ACCOUNT VALUE OVER TIME</div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={perfData}>
                    <defs>
                      <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={d ? "#1e2a3a" : "#e5e7eb"} />
                    <XAxis dataKey="t" tickFormatter={t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      tick={{ fontSize: 9, fill: d ? "#4b5563" : "#9ca3af" }} />
                    <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 9, fill: d ? "#4b5563" : "#9ca3af" }} />
                    <Tooltip contentStyle={{ background: d ? "#111827" : "#fff", border: "1px solid #1e2a3a", borderRadius: 6, fontSize: 11 }}
                      formatter={v => [fmtUSD(v), "Account Value"]} labelFormatter={t => new Date(t).toLocaleTimeString()} />
                    <Area type="monotone" dataKey="val" stroke="#6366f1" strokeWidth={2} fill="url(#pg)" dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Individual stock charts */}
            {(selectedStock ? [selectedStock] : STOCKS.slice(0, 3).map(s => s.symbol)).map(sym => {
              const c = (priceChanges[sym] || 0);
              const upColor = "#10b981"; const downColor = "#ef4444";
              const lineColor = c >= 0 ? upColor : downColor;
              return (
                <div key={sym} className={`rounded-xl border ${card} p-4`}>
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <span className="font-bold">{sym}</span>
                      <span className={`text-[10px] ml-2 ${muted}`}>{STOCKS.find(s => s.symbol === sym)?.name}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">${prices[sym]?.toFixed(2)}</div>
                      <div className={`text-xs ${c >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                        {c >= 0 ? "+" : ""}{c.toFixed(3)}
                      </div>
                    </div>
                  </div>
                  <div className="h-36">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={priceHistory[sym] || []}>
                        <YAxis domain={['auto', 'auto']} hide />
                        <Tooltip contentStyle={{ background: d ? "#111827" : "#fff", border: "none", borderRadius: 4, fontSize: 10 }}
                          formatter={v => [`$${v.toFixed(2)}`, ""]} labelFormatter={() => ""} />
                        <Line type="monotone" dataKey="price" stroke={lineColor} strokeWidth={1.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === "history" && (
          <div className={`rounded-xl border ${card} overflow-hidden`}>
            <div className={`px-4 py-3 border-b ${border} flex items-center justify-between`}>
              <span className="text-[11px] tracking-widest font-semibold">TRANSACTION HISTORY</span>
              <span className={`text-[10px] ${muted}`}>{txHistory.length} transactions</span>
            </div>
            {txHistory.length === 0 ? (
              <div className={`py-16 text-center ${muted} text-sm`}>
                <div className="text-4xl mb-3 opacity-20">📋</div>
                <div>No transactions yet. Make your first trade!</div>
              </div>
            ) : (
              <>
                <div className={`grid grid-cols-[1fr_1fr_1fr_1fr_1fr_1fr] px-4 py-2 text-[9px] tracking-widest ${muted} border-b ${border}`}>
                  <span>TYPE</span><span>SYMBOL</span><span className="text-right">QTY</span><span className="text-right">PRICE</span><span className="text-right">TOTAL</span><span className="text-right">TIME</span>
                </div>
                <div className="overflow-y-auto max-h-[600px]">
                  {txHistory.map(tx => (
                    <div key={tx.id} className={`grid grid-cols-[1fr_1fr_1fr_1fr_1fr_1fr] px-4 py-3 border-b ${border} text-sm ${hover}`}>
                      <span className={`text-[11px] font-bold tracking-wider ${tx.type === "BUY" ? "text-emerald-400" : "text-red-400"}`}>{tx.type}</span>
                      <span className="font-bold">{tx.symbol}</span>
                      <span className="text-right">{tx.qty}</span>
                      <span className="text-right">${tx.price.toFixed(2)}</span>
                      <span className={`text-right font-bold ${tx.type === "BUY" ? "text-red-400" : "text-emerald-400"}`}>
                        {tx.type === "BUY" ? "-" : "+"}{fmtUSD(tx.total)}
                      </span>
                      <span className={`text-right text-[10px] ${muted}`}>{new Date(tx.ts).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* TOAST */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-2xl text-sm font-medium slide-in ${toast.type === "error" ? "bg-red-600 text-white" : toast.type === "info" ? "bg-indigo-600 text-white" : "bg-emerald-600 text-white"}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
