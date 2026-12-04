/* The token page (/t/<contract>): a live chart, buy and sell through Montra's
   LaunchRouter from the visitor's own wallet, and their position with profit
   and loss in HYPE and in dollars. Every number is read from Montra's public
   API or from Elysium; nothing here is estimated or stored about the visitor. */
import { mountIntelCard } from "/assets/js/intel-ui.js";
import { mountShell, api, $, $$, esc, fmtNum, fmtUsd, fmtPrice, fmtPct, fmtCompact, short, safeUrl, ipfsToHttp, wallet, openWalletModal, requireWallet, toast, copy, tokenUrl, identicon, ico, ELYSIUM, rememberToken } from "/assets/js/core.js";

mountShell();

const { ethers } = window;
const EXPLORER = "https://elysium.kinetiq.xyz/explorer";
const ROUTER = "0xc6E9a8E1a99023B67067B8A3605403b8d7B3A157";
const HOOK = "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC";
const LENS = "0xb4c202910C40C3A83F6C55683460790AaEc487d4";
const GAS_KEEP = ethers.parseEther("0.003");
const SWAP_ABI = [
  "function swapExactIn(tuple(tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks) key,bool zeroForOne,uint128 amountIn,uint128 minAmountOut,address recipient,uint256 deadline) s) payable returns (uint256 amountOut)",
  "event Swapped(bytes32 indexed poolId,address indexed sender,address indexed recipient,bool zeroForOne,uint256 amountIn,uint256 amountOut)",
  "error TooLittleReceived(uint256 amountOut,uint256 minAmountOut)",
  "error Expired()",
  "error IncorrectValue()",
];
const readProvider = new ethers.JsonRpcProvider(ELYSIUM.rpc, ELYSIUM.chainId, { staticNetwork: true });
const lens = new ethers.Contract(LENS, ["function creatorClaimable(address hook,bytes32 poolId) view returns (uint256)"], readProvider);

const PATH = location.pathname.match(/^(?:\/app)?\/t\/(0x[0-9a-fA-F]{40})(?:\/(buy|sell)\/([0-9.]{1,12}))?\/?$/) || [];
const raw = PATH[1];
const CA = raw ? ethers.getAddress(raw.toLowerCase()) : null;

let card = null;          // Montra token card
let hypeUsd = null;       // HYPE price in dollars, from the card's quote
let side = "buy";
let slip = 3;             // percent
let iv = localStorage.getItem("zeravyn.iv2") || "1s";
let view = localStorage.getItem("zeravyn.view") || "price";
let me = null;            // wallet data on this token: balances, allowance, trades
let exact = null;         // an exact amount picked with Max / a percent (bigint), kept until the field is typed in
let lastQuote = null;
let busy = false;
let valueNow = null;      // HYPE the whole balance sells for right now
let recentTrades = [];

/* ------------------------------------------------------------------ format */
const wei = (x) => (x == null ? null : Number(ethers.formatUnits(BigInt(x), 18)));
function fmtH(n, sign = false) {
  if (n == null || !isFinite(n)) return "—";
  const a = Math.abs(n);
  const dp = a === 0 ? 2 : a >= 1000 ? 1 : a >= 1 ? 3 : a >= 0.01 ? 4 : 6;
  const s = a.toLocaleString("en-US", { minimumFractionDigits: Math.min(dp, 2), maximumFractionDigits: dp });
  return (n < 0 ? "−" : sign && n > 0 ? "+" : "") + s + " HYPE";
}
const fmtU = (n, sign = false) => (n == null || !isFinite(n) ? "—" : (sign && n > 0 ? "+" : "") + fmtUsd(n, { dp: Math.abs(n) >= 1000 ? 0 : 2 }));
const fmtT = (n) => (n == null || !isFinite(n) ? "—" : Math.abs(n) >= 1e4 ? fmtCompact(n) : fmtNum(n, Math.abs(n) >= 100 ? 0 : 2));
const cls = (n) => (n > 0 ? "up" : n < 0 ? "dn" : "");
const sym = () => "$" + (card?.symbol || "TOKEN");
const circ = () => (card ? (Number(BigInt(card.supply || 0) - BigInt(card.burned || 0)) / 1e18) : 0);
function ago(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return Math.floor(s) + "s";
  if (s < 3600) return Math.floor(s / 60) + "m";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  return Math.floor(s / 86400) + "d";
}
/** a decimal string for an input field, at most `dp` decimals, never in exponent form */
function toField(v, dp = 6) {
  const s = ethers.formatUnits(v, 18);
  const [i, f = ""] = s.split(".");
  const ft = f.slice(0, dp).replace(/0+$/, "");
  return ft ? `${i}.${ft}` : i;
}
function friendly(e) {
  const m = e?.shortMessage || e?.reason || e?.info?.error?.message || e?.message || String(e);
  if (e?.code === "ACTION_REJECTED" || e?.code === 4001 || /user (rejected|denied)/i.test(m)) return "You declined it in your wallet. Nothing was sent.";
  if (/TooLittleReceived/i.test(m) || e?.revert?.name === "TooLittleReceived") return "The price moved more than your slippage allows. Nothing was traded: try again or raise the slippage.";
  if (/insufficient funds/i.test(m)) return "Not enough HYPE for this trade plus gas.";
  if (/Expired/i.test(m)) return "The trade expired before it was mined. Nothing was traded: try again.";
  return m.length > 220 ? m.slice(0, 220) + "…" : m;
}

/* ------------------------------------------------------------------ header + stats */
// the token's art: Montra's copy once it has indexed it; right after a launch, the art the creator just uploaded
let shownImg = null;
function paintImage() {
  const fresh = (() => { try { return sessionStorage.getItem("zeravyn.img." + CA.toLowerCase()); } catch { return null; } })();
  const img = safeUrl(card?.imageUrl) || fresh || "";
  if (img === shownImg) return;
  shownImg = img;
  $("#tkImg").outerHTML = img
    ? `<img id="tkImg" src="${esc(img)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="ph" id="tkImg">${identicon(CA, 64)}</span>`;
  const el = $("#tkImg");
  if (img && el) el.onerror = () => { shownImg = null; el.outerHTML = `<span class="ph" id="tkImg">${identicon(CA, 64)}</span>`; };
}
function paintHead() {
  const t = card;
  document.title = `${sym()} · ${t.name || t.symbol} · Trade on ZERAVYN`;
  rememberToken(t);
  paintImage();
  $("#tkName").innerHTML = `${esc(t.name || t.symbol)}<small>${esc(sym())}</small>`;
  $("#tkCaTxt").textContent = CA;
  $("#tkCa").onclick = () => copy(CA, "Contract address copied");
  $("#chPair").textContent = `${sym()} / HYPE`;
  const md = t.metadata || {};
  const socials = [["X", md.twitter], ["Telegram", md.telegram], ["Website", md.website], ["Discord", md.discord]].filter(([, u]) => safeUrl(u));
  const ext = ico.arrowUR.replace("<svg", '<svg width="11" height="11"');
  const out = [["Montra", tokenUrl(CA)], ["fomo", `https://fomo.family/tokens/elysium/${CA}`], ["Pump.fun", `https://pump.fun/coin/${CA}`], ["GMGN", `https://gmgn.ai/elysium/token/${CA}`], ["Explorer", `${EXPLORER}/address/${CA}`]];
  $("#tkLinks").innerHTML = [...socials.map(([k, u]) => `<a class="btn btn--sm btn--ghost" href="${esc(safeUrl(u))}" target="_blank" rel="noopener noreferrer">${k} ${ext}</a>`),
    ...out.map(([k, u]) => `<a class="btn btn--sm btn--ghost" href="${esc(u)}" target="_blank" rel="noopener">${k} ${ext}</a>`)].join("");
}

function paintStats() {
  const t = card;
  const pHype = Number(t.price);
  const mcH = Number(t.marketCap);
  const st = t.graduation?.stage;
  const stage = st === "graduated" ? "Graduated" : st === "graduating" ? "Graduating" : `On curve ${((t.graduation?.progressBps || 0) / 100).toFixed(0)}%`;
  const route = { creator: "to the creator", holders: "to holders", splitter: "through a split", wallet: "to a wallet" }[t.recipientKind] || "";
  const cells = [
    ["Price", fmtPrice(t.priceUsd), `${pHype ? pHype.toPrecision(4) : "—"} HYPE`],
    ["Market cap", fmtUsd(t.marketCapUsd, { compact: true }), fmtH(mcH)],
    ["24h", `<span class="${cls(t.change24hPct)}">${fmtPct(t.change24hPct)}</span>`, `vol ${fmtUsd(t.volume24hUsd, { compact: true })}`],
    ["1h volume", fmtUsd(t.volume1hUsd, { compact: true }), `${fmtNum(t.traders1h || 0)} traders`],
    ["Holders", fmtNum(t.holders), `${fmtNum(t.swaps)} swaps`],
    ["Stage", stage, t.launchedAt ? `launched ${ago(t.launchedAt)} ago` : ""],
    ["Fee", t.totalFeePips != null ? (t.totalFeePips / 1e4).toFixed(t.totalFeePips % 100 ? 2 : 0) + "%" : "—", route],
  ];
  $("#tkStats").innerHTML = cells.map(([k, v, e]) => `<div><small>${k}</small><b>${v}</b><em>${e || "&nbsp;"}</em></div>`).join("");
}

async function loadCard() {
  card = await api(`/api/token/${CA}`);
  hypeUsd = card.quote?.usd || hypeUsd;
}

/* ------------------------------------------------------------------ chart (canvas candles) */
const IVS = { "1s": 1e3, "15s": 15e3, "1m": 60e3, "5m": 300e3, "15m": 900e3, "1h": 3600e3, "4h": 14400e3, "1d": 86400e3 };
const CH = { data: [], count: 96, end: 0, hover: -1, my: 0, drag: null, seq: 0 };

async function loadCandles() {
  const my = ++CH.seq;
  const r = await api(`/api/token/${CA}/candles?interval=${iv}`);
  if (my !== CH.seq) return;
  const step = IVS[iv];
  const src = (r.candles || []).map((c) => {
    const u = c.quoteUsd || hypeUsd || 0;
    return { t: c.t, o: Number(c.open) * u, h: Number(c.high) * u, l: Number(c.low) * u, c: Number(c.close) * u, v: Number(c.volumeQuote) / 1e18, n: c.trades || 0 };
  }).filter((c) => c.t && isFinite(c.c)).sort((a, b) => a.t - b.t);
  // candles packed back to back (periods with no trade are skipped, like most DEX charts), each opening at the last close
  const out = [];
  for (const c of src) {
    const prev = out[out.length - 1];
    if (prev) { c.o = prev.c; c.h = Math.max(c.h, c.o); c.l = Math.min(c.l, c.o); }
    out.push(c);
  }
  CH.data = out.slice(-3000);
  CH.end = Math.min(CH.end, Math.max(0, CH.data.length - 10));
  drawChart();
}

function fmtAxis(v) {
  if (view === "mcap") return fmtUsd(v, { compact: true });
  return fmtPrice(v);
}
function timeLabel(t, prevT) {
  const d = new Date(t);
  const day = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (iv === "1d") return day;
  const hm = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  return prevT != null && new Date(prevT).getDate() !== d.getDate() ? day : hm;
}

function drawChart() {
  const host = $("#chart"), cv = $("#cv");
  const W = host.clientWidth, H = host.clientHeight;
  if (!W || !H) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  host.querySelector(".empty-c")?.remove();
  $("#chUnit").textContent = view === "mcap" ? "market cap in USD" : "price in USD";
  const d = CH.data;
  if (!d.length) { host.insertAdjacentHTML("beforeend", '<div class="empty-c">No trades in this window yet.</div>'); $("#tip").textContent = ""; return; }
  const k = view === "mcap" ? circ() : 1;
  const padR = 84, padB = 22, padT = Math.max(34, ($("#tip").offsetHeight || 0) + 16);
  const iw = W - padR, ih = H - padT - padB;
  const volH = Math.round(ih * 0.17), ph = ih - volH - 8;
  const n = Math.max(40, Math.min(CH.count, d.length));
  const endIdx = d.length - CH.end;
  const start = Math.max(0, endIdx - n);
  const vis = d.slice(start, endIdx);
  const stepX = iw / n, off = n - vis.length;
  const bw = Math.max(1, Math.min(14, stepX * 0.68));
  let hi = -Infinity, lo = Infinity, vmax = 0;
  for (const c of vis) { hi = Math.max(hi, c.h * k); lo = Math.min(lo, c.l * k); vmax = Math.max(vmax, c.v); }
  if (!(hi > lo)) { hi = hi * 1.05 || 1; lo = lo * 0.95; }
  const pad = (hi - lo) * 0.08; hi += pad; lo = Math.max(0, lo - pad);
  const Y = (v) => padT + ((hi - v) / (hi - lo)) * ph;
  const X = (i) => (i + off + 0.5) * stepX;
  const css = getComputedStyle(document.body);
  const UP = css.getPropertyValue("--up").trim() || "#5fe3a1", DN = css.getPropertyValue("--down").trim() || "#ff7a7a";
  const LAB = css.getPropertyValue("--text-muted").trim() || "#7fa59c";
  g.font = "10px 'Martian Mono', ui-monospace, monospace";
  // grid + price axis
  g.strokeStyle = "rgba(151,252,228,.07)"; g.lineWidth = 1; g.fillStyle = LAB; g.textBaseline = "middle";
  const lastY = CH.end === 0 ? Y(d[d.length - 1].c * k) : -99;
  for (let i = 0; i <= 4; i++) {
    const v = hi - ((hi - lo) * i) / 4, y = Math.round(Y(v)) + 0.5;
    g.beginPath(); g.moveTo(0, y); g.lineTo(iw, y); g.stroke();
    if (Math.abs(y - lastY) > 16) g.fillText(fmtAxis(v), iw + 8, y);
  }
  // time axis
  g.textBaseline = "alphabetic";
  const every = Math.max(1, Math.round(110 / stepX));
  for (let i = vis.length - 1; i >= 0; i -= every) {
    const x = X(i);
    if (x < 30) break;
    g.fillStyle = LAB; g.textAlign = "center";
    g.fillText(timeLabel(vis[i].t, i - every >= 0 ? vis[i - every].t : null), x, H - 6);
    g.strokeStyle = "rgba(151,252,228,.04)"; g.beginPath(); g.moveTo(Math.round(x) + 0.5, padT); g.lineTo(Math.round(x) + 0.5, padT + ih); g.stroke();
  }
  g.textAlign = "left";
  // volume
  const vb = padT + ih;
  vis.forEach((c, i) => {
    if (!(c.v > 0) || !vmax) return;
    const h = Math.max(1, (c.v / vmax) * volH);
    g.fillStyle = c.c >= c.o ? "rgba(111,240,210,.28)" : "rgba(255,111,145,.28)";
    g.fillRect(X(i) - bw / 2, vb - h, bw, h);
  });
  // candles
  vis.forEach((c, i) => {
    const x = Math.round(X(i)) + 0.5, up = c.c >= c.o;
    g.strokeStyle = g.fillStyle = up ? UP : DN;
    g.beginPath(); g.moveTo(x, Y(c.h * k)); g.lineTo(x, Y(c.l * k)); g.stroke();
    const y1 = Y(Math.max(c.o, c.c) * k), y2 = Y(Math.min(c.o, c.c) * k);
    g.fillRect(x - bw / 2, y1, bw, Math.max(1, y2 - y1));
  });
  // the connected wallet's own trades
  const mine = me?.trades || [];
  if (mine.length && vis.length) {
    const step = IVS[iv], t0 = vis[0].t, t1 = vis[vis.length - 1].t + step;
    for (const tr of mine) {
      if (tr.t < t0 || tr.t >= t1) continue;
      const i = Math.floor((tr.t - t0) / step);
      const c = vis[Math.min(vis.length - 1, Math.max(0, i))];
      if (!c) continue;
      const x = X(Math.min(vis.length - 1, Math.max(0, i)));
      g.fillStyle = tr.isBuy ? UP : DN;
      g.beginPath();
      if (tr.isBuy) { const y = Y(c.l * k) + 12; g.moveTo(x, y - 6); g.lineTo(x - 5, y + 3); g.lineTo(x + 5, y + 3); }
      else { const y = Y(c.h * k) - 12; g.moveTo(x, y + 6); g.lineTo(x - 5, y - 3); g.lineTo(x + 5, y - 3); }
      g.closePath(); g.fill();
    }
  }
  // last price
  if (CH.end === 0) {
    const lc = d[d.length - 1], y = Math.round(Y(lc.c * k)) + 0.5, up = lc.c >= lc.o;
    g.setLineDash([3, 4]); g.strokeStyle = up ? UP : DN; g.beginPath(); g.moveTo(0, y); g.lineTo(iw, y); g.stroke(); g.setLineDash([]);
    g.fillStyle = up ? UP : DN; g.fillRect(iw + 2, y - 9, padR - 4, 18);
    g.fillStyle = "#001a14"; g.textBaseline = "middle"; g.fillText(fmtAxis(lc.c * k), iw + 7, y);
  }
  // crosshair
  const hv = CH.hover - start;
  const shown = hv >= 0 && hv < vis.length ? vis[hv] : vis[vis.length - 1];
  if (hv >= 0 && hv < vis.length) {
    const x = Math.round(X(hv)) + 0.5;
    g.strokeStyle = "rgba(151,252,228,.35)"; g.setLineDash([2, 3]);
    g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ih); g.stroke();
    if (CH.my > padT && CH.my < padT + ph) {
      const y = Math.round(CH.my) + 0.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(iw, y); g.stroke();
      g.setLineDash([]); g.fillStyle = "#0b3a31"; g.fillRect(iw + 2, y - 9, padR - 4, 18);
      g.fillStyle = "#e9fffa"; g.textBaseline = "middle"; g.fillText(fmtAxis(hi - ((CH.my - padT) / ph) * (hi - lo)), iw + 7, y);
    }
    g.setLineDash([]);
  }
  if (shown) {
    const ch = shown.o ? (shown.c / shown.o - 1) * 100 : 0;
    const when = new Date(shown.t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    $("#tip").innerHTML = `${esc(when)} &nbsp;O <b>${fmtAxis(shown.o * k)}</b> H <b>${fmtAxis(shown.h * k)}</b> L <b>${fmtAxis(shown.l * k)}</b> C <b class="${cls(ch)}">${fmtAxis(shown.c * k)}</b> <span class="${cls(ch)}">${fmtPct(ch, 2)}</span> &nbsp;Vol <b>${fmtH(shown.v)}</b>`;
  }
}

function bindChart() {
  $("#ivs").innerHTML = Object.keys(IVS).map((k) => `<button type="button" data-iv="${k}" aria-pressed="${k === iv}">${k}</button>`).join("")
    + `<span style="width:10px"></span><button type="button" data-view="price" aria-pressed="${view === "price"}">Price</button><button type="button" data-view="mcap" aria-pressed="${view === "mcap"}">MCap</button>`;
  $("#ivs").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.iv) { iv = b.dataset.iv; localStorage.setItem("zeravyn.iv2", iv); CH.end = 0; CH.count = 96; loadCandles().catch(() => {}); }
    if (b.dataset.view) { view = b.dataset.view; localStorage.setItem("zeravyn.view", view); drawChart(); }
    $$("#ivs button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.iv ? x.dataset.iv === iv : x.dataset.view === view)));
  };
  const cv = $("#cv");
  const idxAt = (clientX) => {
    const r = cv.getBoundingClientRect();
    const n = Math.max(40, Math.min(CH.count, CH.data.length));
    const iw = r.width - 84, endIdx = CH.data.length - CH.end, start = Math.max(0, endIdx - n), off = n - (endIdx - start);
    return start + Math.floor(((clientX - r.left) / (iw / n))) - off;
  };
  cv.addEventListener("pointermove", (e) => {
    const r = cv.getBoundingClientRect();
    if (CH.drag) {
      const n = Math.max(40, Math.min(CH.count, CH.data.length));
      const dx = e.clientX - CH.drag.x, per = (r.width - 84) / n;
      CH.end = Math.max(0, Math.min(CH.data.length - 10, CH.drag.end + Math.round(dx / per)));
    }
    CH.hover = idxAt(e.clientX); CH.my = e.clientY - r.top; drawChart();
  });
  cv.addEventListener("pointerdown", (e) => { CH.drag = { x: e.clientX, end: CH.end }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointerup", () => { CH.drag = null; });
  cv.addEventListener("pointerleave", () => { CH.hover = -1; CH.drag = null; drawChart(); });
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    CH.count = Math.max(20, Math.min(Math.max(20, CH.data.length), Math.round(CH.count * (e.deltaY > 0 ? 1.15 : 0.87))));
    drawChart();
  }, { passive: false });
  cv.style.cursor = "crosshair";
  new ResizeObserver(() => drawChart()).observe($("#chart"));
}

/* ------------------------------------------------------------------ trades */
async function loadTrades() {
  const r = await api(`/api/token/${CA}/trades`);
  recentTrades = r.trades || [];
  paintTrades();
}
function paintTrades() {
  const u = hypeUsd || 0;
  const mine = (wallet.address || "").toLowerCase();
  $("#trN").textContent = recentTrades.length ? `last ${recentTrades.length}` : "";
  if (!recentTrades.length) { $("#trades").innerHTML = '<div style="padding:16px;font-size:13px;color:var(--text-muted)">No trades yet.</div>'; return; }
  $("#trades").innerHTML = `<table><thead><tr><th>Age</th><th>Side</th><th>HYPE</th><th>USD</th><th>${esc(sym())}</th><th>Price</th><th>Trader</th><th>Tx</th></tr></thead><tbody>${recentTrades.map((t) => {
    const q = wei(t.quoteAmount), tok = wei(t.tokenAmount), you = t.sender && t.sender.toLowerCase() === mine;
    return `<tr class="${you ? "me" : ""}"><td>${ago(t.t)}</td><td class="side ${t.isBuy ? "up" : "dn"}">${t.isBuy ? "BUY" : "SELL"}</td><td>${fmtNum(q, q >= 100 ? 1 : 4)}</td><td>${u ? fmtUsd(q * u, { dp: 2 }) : "—"}</td><td>${fmtT(tok)}</td><td>${u ? fmtPrice(Number(t.price) * u) : "—"}</td><td>${you ? '<b style="color:var(--mint)">you</b>' : `<a class="ulink" href="/portfolio?address=${esc(t.sender)}">${esc(short(t.sender))}</a>`}</td><td><a class="ulink" href="${EXPLORER}/tx/${esc(t.txHash)}" target="_blank" rel="noopener">${esc(String(t.txHash).slice(0, 8))}</a></td></tr>`;
  }).join("")}</tbody></table>`;
}

/* ------------------------------------------------------------------ wallet on this token */
async function loadMe() {
  if (!wallet.address) { me = null; valueNow = null; paintPanel(); paintPosition(); paintFees(); return; }
  const who = wallet.address;
  const r = await api(`/api/token/${CA}/wallet/${who}`);
  if (wallet.address !== who) return;
  me = r;
  const bal = BigInt(me.tokens || 0);
  valueNow = bal > 0n ? await api(`/api/token/${CA}/quote?side=sell&amount=${bal}`).then((q) => wei(q.amountOut)).catch(() => null) : 0;
  paintPanel(); paintPosition(); paintFees(); drawChart();
}

/** average-cost position from the wallet's trades (oldest first) and its balance on chain right now */
function position() {
  const tr = (me?.trades || []).slice().sort((a, b) => a.t - b.t);
  let qty = 0, cost = 0, spent = 0, got = 0, realized = 0, bought = 0, sold = 0;
  for (const t of tr) {
    const q = wei(t.quoteAmount), n = wei(t.tokenAmount);
    if (t.isBuy) { qty += n; cost += q; spent += q; bought += n; }
    else {
      const take = Math.min(n, qty), basis = qty > 0 ? cost * (take / qty) : 0;
      realized += q - basis; cost -= basis; qty -= take; got += q; sold += n;
    }
  }
  const bal = wei(me?.tokens || 0) || 0;
  // tokens moved in without a trade have no known cost: they are shown apart, not counted as profit
  const held = Math.min(bal, qty);
  const share = bal > 0 ? held / bal : 0;
  const basisHeld = qty > 0 ? cost * (held / qty) : 0;
  const valueHeld = valueNow != null ? valueNow * share : null;
  const unrealized = valueHeld != null ? valueHeld - basisHeld : null;
  const total = unrealized != null ? realized + unrealized : null;
  const untracked = Math.max(0, bal - held);
  return { trades: tr.length, bal, spent, got, realized, unrealized, total, basisHeld, bought, sold, untracked, untrackedValue: valueNow != null ? valueNow * (1 - share) : null, avgEntry: bought > 0 ? spent / bought : null };
}

function paintPosition() {
  const box = $("#pos");
  if (!wallet.address) { $("#posWho").textContent = ""; box.innerHTML = '<p class="note">Connect a wallet to see your balance and your profit and loss in HYPE and dollars.</p>'; return; }
  $("#posWho").innerHTML = `${esc(short(wallet.address))}${me?.isCreator ? ' · <b style="color:var(--mint)">creator</b>' : ""}`;
  if (!me) { box.innerHTML = '<p class="note">Reading your wallet…</p>'; return; }
  const p = position();
  const u = hypeUsd || 0;
  if (!p.trades && !p.bal) { box.innerHTML = `<p class="note">This wallet has not traded ${esc(sym())} and holds none. Buy above and your position shows up here.</p>`; return; }
  const pct = p.total != null && p.spent > 0 ? (p.total / p.spent) * 100 : null;
  const noBuys = !p.spent && !p.got;
  const valUsd = valueNow != null && u ? valueNow * u : null;
  const avgUsd = p.avgEntry != null && u ? p.avgEntry * u : null;
  box.innerHTML = (noBuys
    ? `<div class="pbig"><b style="font-size:20px">No buys recorded</b></div><p class="note" style="margin:0">Montra has no buy or sell of ${esc(sym())} from this wallet, so there is no cost to measure profit against. What the balance is worth is below.</p>`
    : `<div class="pbig"><b class="${cls(p.total)}">${fmtH(p.total, true)}</b><span class="${cls(p.total)}">${pct != null ? fmtPct(pct, 1) : ""}</span></div>
    <div class="pbig" style="margin-top:-4px"><span class="${cls(p.total)}" style="font-size:15px">${u ? fmtU(p.total * u, true) : "—"}</span><span style="color:var(--text-muted)">total profit and loss</span></div>`) + `
    <dl>
      <div><dt>Holding</dt><dd>${fmtT(p.bal)} ${esc(sym())}</dd></div>
      <div><dt>Worth if sold now</dt><dd>${fmtH(valueNow)}<br><span style="color:var(--text-muted)">${valUsd != null ? fmtU(valUsd) : "—"}</span></dd></div>
      ${p.untracked > 0.5 && !noBuys ? `<div><dt>Of which no recorded buy</dt><dd>${fmtT(p.untracked)} ${esc(sym())}<br><span style="color:var(--text-muted)">${fmtH(p.untrackedValue)}, left out of profit and loss</span></dd></div>` : ""}
      ${noBuys ? "" : `<div><dt>Unrealized</dt><dd class="${cls(p.unrealized)}">${fmtH(p.unrealized, true)} · ${u && p.unrealized != null ? fmtU(p.unrealized * u, true) : "—"}</dd></div>
      <div><dt>Realized (sold)</dt><dd class="${cls(p.realized)}">${fmtH(p.realized, true)} · ${u ? fmtU(p.realized * u, true) : "—"}</dd></div>
      <div><dt>HYPE spent buying</dt><dd>${fmtH(p.spent)} · ${u ? fmtU(p.spent * u) : "—"}</dd></div>
      <div><dt>HYPE back from sells</dt><dd>${fmtH(p.got)} · ${u ? fmtU(p.got * u) : "—"}</dd></div>
      <div><dt>Average entry</dt><dd>${avgUsd != null ? fmtPrice(avgUsd) : "—"}${avgUsd != null && circ() ? `<br><span style="color:var(--text-muted)">MC ${fmtUsd(avgUsd * circ(), { compact: true })}</span>` : ""}</dd></div>
      <div><dt>Trades counted</dt><dd>${fmtNum(p.trades)}</dd></div>`}
    </dl>
    <p class="note">Worth if sold now is a live quote from Montra's router for your whole balance, after the pool fee and price impact. Dollar figures use today's HYPE price (${u ? fmtUsd(u, { dp: 2 }) : "—"}).${p.untracked > 0.5 && !noBuys ? ` ${fmtT(p.untracked)} ${esc(sym())} came in without a recorded buy (a transfer, or a buy older than Montra lists), so they are left out of profit and loss.` : ""}${me.partial ? " This wallet has more trades than Montra lists (the last 100), so the oldest ones are not counted." : ""}${!me.tradesKnown ? " Montra's trade history did not answer, so profit and loss may be incomplete." : ""}</p>`;
}

/* ------------------------------------------------------------------ creator fees */
async function paintFees() {
  const t = card; if (!t) return;
  $("#feeCard").hidden = false;
  const s = t.stats || {};
  const isRecipient = wallet.address && t.recipient && t.recipient.toLowerCase() === wallet.address.toLowerCase() && t.recipientKind !== "holders";
  $("#feeKind").textContent = { creator: "paid to the creator", holders: "paid to holders", splitter: "through a split", wallet: "paid to a wallet" }[t.recipientKind] || "";
  const u = hypeUsd || 0;
  const earned = wei(s.creatorFees || 0);
  let claimable = null;
  if (t.poolId && t.recipientKind !== "holders") claimable = await lens.creatorClaimable(HOOK, t.poolId).then((x) => wei(x)).catch(() => null);
  const ourCa = (window.__siteCa || "").toLowerCase();
  // a split: who gets what, and the connected wallet's own share
  const sp = t.recipientKind === "splitter" && t.splitter?.address ? t.splitter : null;
  const me_ = (wallet.address || "").toLowerCase();
  const myIdx = sp ? (sp.recipients || []).findIndex((a) => a.toLowerCase() === me_) : -1;
  let myOwed = null;
  if (sp && myIdx >= 0) myOwed = await new ethers.Contract(sp.address, ["function owed(address) view returns (uint256)"], readProvider).owed(wallet.address).then((x) => wei(x)).catch(() => null);
  const myPending = sp && myIdx >= 0 && claimable != null ? claimable * (sp.shares[myIdx] / 10000) : 0;
  const splitHtml = sp ? `<div style="border-top:1px solid var(--hairline);padding-top:10px;display:grid;gap:6px">
      <div style="font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-faint)">The split, locked at launch</div>
      <dl>${(sp.recipients || []).map((a, i) => `<div><dt>${a.toLowerCase() === CA.toLowerCase() ? "Token holders" : a.toLowerCase() === me_ ? "You" : `<a class="ulink" href="${EXPLORER}/address/${esc(a)}" target="_blank" rel="noopener">${esc(short(a))}</a>`}</dt><dd>${(sp.shares[i] / 100).toFixed(sp.shares[i] % 100 ? 2 : 0)}%</dd></div>`).join("")}</dl>
      ${myIdx >= 0 ? `<dl><div><dt>Your share waiting</dt><dd>${fmtH((myOwed || 0) + myPending)} · ${u ? fmtU(((myOwed || 0) + myPending) * u) : "—"}</dd></div></dl>
      <button class="btn btn--mint" id="collectBtn" type="button" ${(myOwed || 0) + myPending > 0 ? "" : "disabled"}>Collect my share</button>` : ""}
    </div>` : "";
  $("#fees").innerHTML = `<dl>
      <div><dt>Earned since launch</dt><dd>${fmtH(earned)} · ${u ? fmtU(earned * u) : "—"}</dd></div>
      <div><dt>Waiting to be claimed</dt><dd>${claimable != null ? `${fmtH(claimable)} · ${u ? fmtU(claimable * u) : "—"}` : t.recipientKind === "holders" ? "pushed to holders" : "—"}</dd></div>
      <div><dt>Paid to</dt><dd><a class="ulink" href="${EXPLORER}/address/${esc(t.recipient)}" target="_blank" rel="noopener">${esc(short(t.recipient))}</a></dd></div>
    </dl>
    ${isRecipient ? `<button class="btn btn--mint" id="claimBtn" type="button" ${claimable > 0 ? "" : "disabled"}>Claim ${claimable > 0 ? fmtH(claimable) : "creator fees"}</button>` : ""}
    ${splitHtml}
    ${t.recipientKind === "splitter" ? `<p class="note">The creator fee goes to a split contract; each wallet in the split collects its own share${myIdx >= 0 ? " with the button above" : ""}${ourCa === CA.toLowerCase() ? ' (see also the <a class="ulink" href="/fees">$ZERAV fees page</a>)' : ""}.</p>` : ""}`;
  const col = $("#collectBtn");
  if (col) col.onclick = async () => {
    try {
      const who = await requireWallet();
      col.disabled = true; col.textContent = "Confirm in your wallet…";
      const signer = await new ethers.BrowserProvider(wallet.provider).getSigner();
      const split = new ethers.Contract(sp.address, ["function distribute() returns (uint256)", "function owed(address) view returns (uint256)", "function collect(address to,uint256 amount) returns (uint256)"], signer);
      // pull the pool's creator fees into the split first, then take this wallet's part
      if (myPending > 0) { const d = await split.distribute(); col.textContent = "Moving fees into the split…"; await d.wait(); }
      const owed = await split.owed(who);
      if (owed === 0n) throw new Error("Nothing waiting for this wallet in the split right now.");
      col.textContent = "Confirm the collect…";
      const tx = await split.collect(who, owed);
      col.textContent = "Collecting…";
      const rc = await tx.wait();
      if (rc?.status !== 1) throw new Error("The collect reverted.");
      toast(`Collected ${fmtH(wei(owed))}`);
      paintFees();
    } catch (e) { toast(friendly(e), true); col.disabled = false; col.textContent = "Collect my share"; }
  };
  const cb = $("#claimBtn");
  if (cb) cb.onclick = async () => {
    try {
      const who = await requireWallet();
      cb.disabled = true; cb.textContent = "Confirm in your wallet…";
      const signer = await new ethers.BrowserProvider(wallet.provider).getSigner();
      const hook = new ethers.Contract(HOOK, ["function claim(bytes32 poolId,address to) returns (uint256)"], signer);
      const tx = await hook.claim(t.poolId, who);
      cb.textContent = "Claiming…";
      const rc = await tx.wait();
      if (rc?.status !== 1) throw new Error("The claim reverted.");
      toast("Creator fees claimed");
      loadMe().catch(() => {}); paintFees();
    } catch (e) { toast(friendly(e), true); cb.disabled = false; cb.textContent = "Claim creator fees"; }
  };
}

/* ------------------------------------------------------------------ buyback & burn */
let burnInfo = null;
async function loadBurn() {
  burnInfo = await api(`/api/token/${CA}/burn`).catch(() => null);
  paintBurn();
}
function paintBurn() {
  const b = burnInfo, t = card;
  if (!b?.active || !t) { $("#burnCard").hidden = true; return; }
  $("#burnCard").hidden = false;
  const u = hypeUsd || 0;
  const total = b.totalFeePips ?? t.totalFeePips ?? 0, proto = b.protocolFeePips ?? t.pool?.protocolFeePips ?? 4000;
  const pct = b.shareBps != null ? (b.shareBps / 10000) * ((total - proto) / 1e4) : null;
  $("#burnKind").textContent = pct != null ? `${pct.toFixed(pct * 100 % 1 ? 3 : 2).replace(/0+$/, "").replace(/\.$/, "")}% of every trade` : "";
  const supply = Number(BigInt(t.supply || 0)) / 1e18;
  const burned = Number(b.totalBurned || 0), spent = Number(b.totalSpent || 0);
  const waiting = (Number(b.balance || 0) + Number(b.owed || 0));
  const mine = wallet.address && b.owner && wallet.address.toLowerCase() === b.owner.toLowerCase();
  let status;
  if (!b.deployed) status = "Waiting for ZERAVYN's keeper to switch it on";
  else if (!b.runs) status = "On · first burn when enough fees have come in";
  else { const left = b.nextRunAt ? b.nextRunAt - Date.now() : 0; status = left > 0 ? `On · next run in ${Math.ceil(left / 60000)} min` : "On · due now"; }
  $("#burn").innerHTML = `<dl>
      <div><dt>Status</dt><dd>${esc(status)}</dd></div>
      <div><dt>Burned so far</dt><dd>${fmtT(burned)} ${esc(sym())}${supply ? `<br><span style="color:var(--text-muted)">${((burned / supply) * 100).toFixed(3)}% of supply</span>` : ""}</dd></div>
      <div><dt>HYPE spent buying back</dt><dd>${fmtH(spent)} · ${u ? fmtU(spent * u) : "—"}</dd></div>
      <div><dt>Runs</dt><dd>${fmtNum(b.runs || 0)}</dd></div>
      ${b.deployed ? `<div><dt>Waiting to be spent</dt><dd>${fmtH(waiting)}</dd></div>` : ""}
      <div><dt>Contract</dt><dd><a class="ulink" href="${EXPLORER}/address/${esc(b.burner)}" target="_blank" rel="noopener">${esc(short(b.burner))}</a></dd></div>
    </dl>
    ${(b.burns || []).length ? `<div style="display:grid;gap:4px;border-top:1px solid var(--hairline);padding-top:8px">${b.burns.slice(0, 5).map((x) => `<div style="display:flex;justify-content:space-between;gap:8px;font-family:var(--mono);font-size:11px;color:var(--text-body)"><span>#${x.run} · ${fmtH(Number(x.hypeIn))}</span><span>${fmtT(Number(x.burned))} burned · <a class="ulink" href="${EXPLORER}/tx/${esc(x.tx)}" target="_blank" rel="noopener">tx</a></span></div>`).join("")}</div>` : ""}
    ${!b.deployed && b.salt && b.splitter ? `<button class="btn btn--sm" id="burnActivate" type="button">Switch it on now</button>` : ""}
    ${b.deployed && mine ? `<button class="btn btn--sm" id="burnNow" type="button" ${b.nextRunAt && b.nextRunAt > Date.now() ? "disabled" : ""}>${b.nextRunAt && b.nextRunAt > Date.now() ? `Burn now (in ${Math.ceil((b.nextRunAt - Date.now()) / 60000)} min)` : "Burn now"}</button>` : ""}
    <p class="note">Part of the creator fee buys ${esc(sym())} back in its own pool and burns it, at most once an hour, by a contract made for this token. Nobody can take its HYPE out, and it burns only the tokens it buys.${mine ? " You launched this token: you can also run it yourself once an hour." : ""}</p>`;
  const now = $("#burnNow");
  if (now) now.onclick = async () => {
    try {
      await requireWallet();
      now.disabled = true; now.textContent = "Quoting…";
      // what the run will spend: the fees waiting for this burner (in the contract, in the split, and still in the pool's hook)
      const reader = new ethers.Contract(LENS, ["function creatorClaimable(address hook,bytes32 poolId) view returns (uint256)"], readProvider);
      const pending = t.poolId ? await reader.creatorClaimable(HOOK, t.poolId).catch(() => 0n) : 0n;
      let amount = ethers.parseEther(b.balance || "0") + ethers.parseEther(b.owed || "0") + (pending * BigInt(b.shareBps || 0)) / 10000n;
      const cap = ethers.parseEther(String(b.maxPerRun || "5"));
      if (amount > cap) amount = cap;
      if (amount <= 0n) throw new Error("No fees have reached the burner yet.");
      const q = await api(`/api/token/${CA}/quote?side=buy&amount=${amount}`);
      const minOutPerHype = (BigInt(q.amountOut) * 95n * 10n ** 18n) / (100n * amount);
      now.textContent = "Confirm in your wallet…";
      const signer = await new ethers.BrowserProvider(wallet.provider).getSigner();
      const burner = new ethers.Contract(b.burner, ["function run(uint256 minOutPerHype) returns (uint256)"], signer);
      const tx = await burner.run(minOutPerHype);
      now.textContent = "Buying back and burning…";
      const rc = await tx.wait();
      if (rc?.status !== 1) throw new Error("The run reverted.");
      toast(`Bought back and burned ${sym()}`);
      setTimeout(() => { loadBurn(); loadCard().then(paintStats).catch(() => {}); }, 2500);
    } catch (e) { toast(friendly(e), true); now.disabled = false; now.textContent = "Burn now"; }
  };
  const act = $("#burnActivate");
  if (act) act.onclick = async () => {
    try {
      await requireWallet();
      act.disabled = true; act.textContent = "Confirm in your wallet…";
      const signer = await new ethers.BrowserProvider(wallet.provider).getSigner();
      const f = new ethers.Contract(b.factory, ["function deploy(address owner,bytes32 salt,address splitter,int24 tickSpacing) returns (address)"], signer);
      const tx = await f.deploy(b.owner, b.salt, b.splitter, b.tickSpacing);
      act.textContent = "Switching on…";
      const rc = await tx.wait();
      if (rc?.status !== 1) throw new Error("The transaction reverted.");
      toast("Buyback & burn is on");
      loadBurn();
    } catch (e) { toast(friendly(e), true); act.disabled = false; act.textContent = "Switch it on now"; }
  };
}

/* ------------------------------------------------------------------ trade panel */
const hypeBal = () => BigInt(me?.hype || 0);
const tokBal = () => BigInt(me?.tokens || 0);

function paintPanel() {
  const buy = side === "buy";
  $("#tBuy").setAttribute("aria-pressed", String(buy));
  $("#tSell").setAttribute("aria-pressed", String(!buy));
  $("#unit").textContent = buy ? "HYPE" : sym();
  $("#quick").innerHTML = (buy ? ["0.1", "0.5", "1", "5", "Max"] : ["10%", "25%", "50%", "75%", "Max"]).map((k) => `<button type="button" data-q="${k}">${k}</button>`).join("");
  if (!wallet.address) $("#bal").textContent = "connect a wallet";
  else if (!me) $("#bal").textContent = "reading…";
  else $("#bal").innerHTML = buy
    ? `${fmtH(wei(hypeBal()))}${hypeUsd ? ` <span style="color:var(--text-muted)">· ${fmtU(wei(hypeBal()) * hypeUsd)}</span>` : ""}`
    : `${fmtT(wei(tokBal()))} ${esc(sym())}`;
  paintGo();
}

function amountIn() {
  if (exact != null) return exact;
  const s = $("#amt").value.trim().replace(/,/g, ".");
  if (!s) return 0n;
  if (!/^\d*\.?\d*$/.test(s)) return null;
  try { return ethers.parseUnits(s.length > 1 && s.startsWith(".") ? "0" + s : s, 18); } catch { return null; }
}

function paintGo() {
  const go = $("#go");
  go.classList.toggle("b", side === "buy"); go.classList.toggle("s", side === "sell");
  const set = (txt, dis = false) => { go.textContent = txt; go.disabled = dis; };
  if (busy) return;
  if (card && card.quote?.native === false) return set("This token is not paired with HYPE", true);
  if (!wallet.address) return set("Connect wallet");
  if (wallet.chainId !== ELYSIUM.chainId) return set("Switch to Elysium");
  const a = amountIn();
  if (a == null) return set("Enter a valid amount", true);
  if (a === 0n) return set("Enter an amount", true);
  if (!me) return set("Reading your wallet…", true);
  if (side === "buy") {
    if (a > hypeBal()) return set("Not enough HYPE", true);
    return set(`Buy ${sym()}`);
  }
  if (a > tokBal()) return set(`Not enough ${sym()}`, true);
  return set(BigInt(me.allowance || 0) < a ? `Approve and sell ${sym()}` : `Sell ${sym()}`);
}

let qT, qSeq = 0;
function requote() {
  clearTimeout(qT);
  paintGo();
  const a = amountIn();
  const set = (o, m, p) => { $("#qOut").innerHTML = o; $("#qMin").innerHTML = m; $("#qPx").innerHTML = p; };
  if (!a || a <= 0n) { lastQuote = null; set("—", "—", "—"); return; }
  set("…", "…", "…");
  const my = ++qSeq, sd = side;
  qT = setTimeout(async () => {
    try {
      const q = await api(`/api/token/${CA}/quote?side=${sd}&amount=${a}`);
      if (my !== qSeq) return;
      lastQuote = q;
      const out = BigInt(q.amountOut), min = (out * BigInt(10000 - slip * 100)) / 10000n;
      const u = hypeUsd || 0;
      const inN = wei(a), outN = wei(out), minN = wei(min);
      if (sd === "buy") {
        const px = outN > 0 ? (inN / outN) * u : null;
        const impact = card?.priceUsd && px ? (px / card.priceUsd - 1) * 100 : null;
        set(`${fmtT(outN)} ${esc(sym())}${u ? ` <span style="color:var(--text-muted)">· ${fmtU(inN * u)} in</span>` : ""}`,
          `${fmtT(minN)} ${esc(sym())}`,
          `${px ? fmtPrice(px) : "—"}${impact != null ? ` <span style="color:var(--text-muted)">· ${fmtPct(impact, 2)} vs last, fee included</span>` : ""}`);
      } else {
        const px = inN > 0 ? (outN / inN) * u : null;
        const impact = card?.priceUsd && px ? (px / card.priceUsd - 1) * 100 : null;
        set(`${fmtH(outN)}${u ? ` <span style="color:var(--text-muted)">· ${fmtU(outN * u)}</span>` : ""}`,
          `${fmtH(minN)}`,
          `${px ? fmtPrice(px) : "—"}${impact != null ? ` <span style="color:var(--text-muted)">· ${fmtPct(impact, 2)} vs last, fee included</span>` : ""}`);
      }
    } catch (e) {
      if (my !== qSeq) return;
      lastQuote = null;
      set(`<span style="color:#ff9a8a">${esc(friendly(e))}</span>`, "—", "—");
    }
  }, 260);
}

function log(html, kind = "") { $("#txlog").innerHTML += `<div class="${kind}">${html}</div>`; }

async function execute() {
  if (busy) return;
  if (!wallet.address) return openWalletModal();
  const go = $("#go");
  try {
    await requireWallet();
    const from = wallet.address;
    const a = amountIn();
    if (!a || a <= 0n) return;
    busy = true; go.disabled = true;
    $("#txlog").innerHTML = "";
    const signer = await new ethers.BrowserProvider(wallet.provider).getSigner();
    const buy = side === "buy";
    if (!buy && BigInt(me?.allowance || 0) < a) {
      go.textContent = "Approve in your wallet…";
      log(`Approving Montra's router to move your ${esc(sym())} (once).`);
      const tok = new ethers.Contract(CA, ["function approve(address spender,uint256 amount) returns (bool)"], signer);
      const atx = await tok.approve(ROUTER, ethers.MaxUint256);
      log(`approve <a class="ulink" href="${EXPLORER}/tx/${atx.hash}" target="_blank" rel="noopener">${atx.hash.slice(0, 14)}…</a>`);
      const arc = await atx.wait();
      if (arc?.status !== 1) throw new Error("The approval reverted.");
      me.allowance = ethers.MaxUint256.toString();
      log("Approved.", "ok");
    }
    go.textContent = "Quoting…";
    const q = await api(`/api/token/${CA}/quote?side=${side}&amount=${a}`);
    const out = BigInt(q.amountOut);
    if (out === 0n) throw new Error("The pool would give nothing back for this amount.");
    const min = (out * BigInt(10000 - slip * 100)) / 10000n;
    const router = new ethers.Contract(ROUTER, SWAP_ABI, signer);
    const args = { key: q.key, zeroForOne: buy, amountIn: a, minAmountOut: min, recipient: from, deadline: BigInt(Math.floor(Date.now() / 1000) + 600) };
    const ov = buy ? { value: a } : {};
    const gas = await router.swapExactIn.estimateGas(args, ov);
    go.textContent = "Confirm in your wallet…";
    const tx = await router.swapExactIn(args, { ...ov, gasLimit: (gas * 13n) / 10n });
    go.textContent = buy ? "Buying…" : "Selling…";
    log(`${buy ? "buy" : "sell"} <a class="ulink" href="${EXPLORER}/tx/${tx.hash}" target="_blank" rel="noopener">${tx.hash.slice(0, 14)}…</a>`);
    const rc = await tx.wait();
    if (rc?.status !== 1) throw new Error("The trade reverted. Nothing was traded.");
    let got = out;
    for (const l of rc.logs || []) { try { const ev = router.interface.parseLog(l); if (ev?.name === "Swapped") got = ev.args.amountOut; } catch {} }
    const msg = buy ? `Bought ${fmtT(wei(got))} ${sym()} for ${fmtH(wei(a))}` : `Sold ${fmtT(wei(a))} ${sym()} for ${fmtH(wei(got))}`;
    log(esc(msg) + ".", "ok");
    toast(msg);
    exact = null; $("#amt").value = ""; requote();
    busy = false;
    await Promise.allSettled([loadMe(), loadTrades(), loadCard().then(() => { paintStats(); })]);
    setTimeout(() => loadCandles().catch(() => {}), 2500);
  } catch (e) {
    log(esc(friendly(e)), "err");
    toast(friendly(e), true);
  } finally {
    busy = false; paintGo();
  }
}

function bindPanel() {
  $("#tBuy").onclick = () => { if (side !== "buy") { side = "buy"; exact = null; $("#amt").value = ""; paintPanel(); requote(); } };
  $("#tSell").onclick = () => { if (side !== "sell") { side = "sell"; exact = null; $("#amt").value = ""; paintPanel(); requote(); } };
  $("#amt").addEventListener("input", () => { exact = null; requote(); });
  $("#quick").addEventListener("click", (e) => {
    const b = e.target.closest("[data-q]"); if (!b) return;
    const k = b.dataset.q;
    if (!wallet.address && (k === "Max" || k.endsWith("%"))) return openWalletModal();
    if (side === "buy") {
      if (k === "Max") {
        const m = hypeBal() - GAS_KEEP;
        if (m <= 0n) { toast("Not enough HYPE: 0.003 HYPE stays in your wallet for gas.", true); return; }
        exact = m; $("#amt").value = toField(m, 6);
      } else { exact = null; $("#amt").value = k; }
    } else {
      const bal = tokBal();
      if (bal === 0n) { toast(`This wallet holds no ${sym()}.`, true); return; }
      const pct = k === "Max" ? 100n : BigInt(parseInt(k, 10));
      exact = pct === 100n ? bal : (bal * pct) / 100n;
      $("#amt").value = toField(exact, 2);
    }
    requote();
  });
  $$(".slip button").forEach((b) => b.onclick = () => { slip = +b.dataset.s; $$(".slip button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); requote(); });
  $("#go").onclick = () => {
    if (!wallet.address) return openWalletModal();
    if (wallet.chainId !== ELYSIUM.chainId) return wallet.switchChain().catch((e) => toast(friendly(e), true));
    execute();
  };
}

/* ------------------------------------------------------------------ links that fill the panel */
// ?side=buy&amount=0.1 or ?side=sell&pct=25|50|75|100 (the Telegram bot opens these). They only fill the panel:
// the visitor still checks it, presses Buy or Sell and signs in their own wallet.
const LINK = new URLSearchParams(location.search);
// /t/<ca>/buy/0.5 and /t/<ca>/sell/50: the form the bot uses (wallet apps keep a path more reliably than a query)
if (PATH[2]) { LINK.set("side", PATH[2]); LINK.set(PATH[2] === "buy" ? "amount" : "pct", PATH[3]); if (!LINK.get("src")) LINK.set("src", "tg"); }
let linkPct = LINK.get("side") === "sell" && ["25", "50", "75", "100"].includes(LINK.get("pct")) ? Number(LINK.get("pct")) : null;
function applyLink() {
  const sd = LINK.get("side");
  if (sd === "sell") $("#tSell").click();
  else if (sd === "buy") {
    $("#tBuy").click();
    const a = String(LINK.get("amount") || "");
    if (/^\d{1,4}(\.\d{1,6})?$/.test(a) && Number(a) > 0) { exact = null; $("#amt").value = a; requote(); }
  }
  if (LINK.get("src") === "tg" && (sd === "buy" || sd === "sell"))
    $(".tk-head").insertAdjacentHTML("beforebegin", `<div class="notice" style="margin-bottom:18px"><b style="color:var(--mint)">Opened from the ZERAVYN bot.</b> Check the amount in the trade panel, then press ${sd === "buy" ? "Buy" : "Sell"} and confirm in your wallet. Nothing happens until you sign.</div>`);
  // on a phone the trade panel sits under the chart: bring it into view, since that is what the link was opened for
  if ((sd === "buy" || sd === "sell") && matchMedia("(max-width:1100px)").matches)
    setTimeout(() => { const el = $(".side-col"); if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 76, behavior: "smooth" }); }, 600);
}
// a sell share needs the balance: filled once the wallet's balance is known
function applyLinkPct() {
  if (!linkPct || side !== "sell" || !me || BigInt(me.tokens || 0) === 0n) return;
  const b = $(`#quick [data-q="${linkPct === 100 ? "Max" : linkPct + "%"}"]`);
  if (b) { b.click(); linkPct = null; }
}

/* ------------------------------------------------------------------ boot */
async function boot() {
  if (!CA) {
    $(".page__in").innerHTML = `<div class="empty" style="padding:80px 0"><h3>Not a token address.</h3><p>Token pages live at /t/ followed by the contract address.</p><div class="btns"><a class="btn" href="/discover">Discover tokens</a></div></div>`;
    return;
  }
  // a token launched seconds ago: Montra may still be indexing it, so wait for it (up to a minute)
  const fresh = new URLSearchParams(location.search).has("new");
  if (fresh) {
    for (let i = 0; i < 20; i++) {
      try { await loadCard(); break; } catch {}
      $("#tkName").textContent = "Montra is indexing your token…";
      await new Promise((r) => setTimeout(r, 3000));
    }
    history.replaceState(null, "", location.pathname);
  }
  try { if (!card) await loadCard(); }
  catch (e) {
    $(".page__in").innerHTML = `<div class="empty" style="padding:80px 0"><h3>Montra does not list this token.</h3><p>${esc(CA)} is not a Montra launch on Elysium, or Montra did not answer (${esc(e.message)}).</p><div class="btns"><a class="btn" href="/discover">Discover tokens</a><a class="btn btn--ghost" href="${esc(tokenUrl(CA))}" target="_blank" rel="noopener">Open on Montra</a></div></div>`;
    return;
  }
  fetch("/api/site").then((r) => r.json()).then((s) => { window.__siteCa = s.ca || ""; paintFees(); }).catch(() => {});
  paintHead(); paintStats(); bindChart(); bindPanel(); paintPanel(); paintPosition();
  mountIntelCard($("#intelCard"), CA);
  applyLink();
  if (fresh) $(".tk-head").insertAdjacentHTML("beforebegin", `<div class="notice" style="margin-bottom:18px"><b style="color:var(--mint)">${esc(sym())} is live on Elysium.</b> Share the contract address above with your community. Buy and sell from the panel on the right; your profit and loss shows under it.</div>`);
  await Promise.allSettled([loadCandles(), loadTrades(), loadMe(), loadBurn()]);
  paintFees();
  applyLinkPct();
  // live: trades every 5 s, the card every 15 s, candles every 15–30 s, the wallet every 12 s (paused while the tab is hidden)
  let tick = 0;
  setInterval(() => {
    if (document.hidden || busy) return;
    tick++;
    loadTrades().catch(() => {});
    if (tick % 3 === 0) loadCard().then(() => { paintStats(); paintImage(); }).catch(() => {});
    if (iv !== "1s" && iv !== "15s" && tick % (iv === "1m" ? 2 : 4) === 0) loadCandles().catch(() => {});
    if (tick % 3 === 1) loadMe().catch(() => {});
    if (tick % 6 === 2) loadBurn().catch(() => {});
  }, 5000);
  // second candles move with every trade: refresh them every 2.5 s
  setInterval(() => { if (!document.hidden && !busy && (iv === "1s" || iv === "15s")) loadCandles().catch(() => {}); }, 2500);
}

let lastAddr;
wallet.on(() => {
  if (wallet.address === lastAddr) { paintGo(); return; }
  lastAddr = wallet.address;
  me = null; valueNow = null; exact = null;
  paintPanel(); paintPosition();
  if (card) loadMe().then(applyLinkPct).catch(() => {});
  paintTrades();
});
boot();
