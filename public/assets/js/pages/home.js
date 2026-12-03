import { mountShell, mountArt, Halftone, api, drawChart, fmtUsd, fmtNum, fmtPct, fmtCompact, fmtPrice, short, esc, ipfsToHttp, tokenUrl, tradeUrl, ico, $, $$ } from "/assets/js/core.js";

mountShell();
["i1", "i2", "i3", "i4"].forEach((id) => { const el = document.getElementById(id); if (el) el.innerHTML = id === "i2" ? ico.chevR : ico.arrowUR; });
["li1", "li2", "li3"].forEach((id) => { const el = document.getElementById(id); if (el) el.outerHTML = ico.arrowUp; });

/* ------------------------------------------------------------------ hero wall */
const SLIDES = [
  { src: "/assets/img/h2-angel2.jpg", video: "/assets/video/h2-angel2.mp4", cap: "Carried by the crowd" },
  { src: "/assets/img/h2-dragon.jpg", video: "/assets/video/h2-dragon.mp4", cap: "Fire in the arena" },
  { src: "/assets/img/h2-crowd.jpg", video: "/assets/video/h2-crowd.mp4", cap: "Agents on stage, people in charge" },
  { src: "/assets/img/h2-cables.jpg", video: "/assets/video/h2-cables.mp4", cap: "Liquidity, routed by hand" },
  { src: "/assets/img/h2-city.jpg", video: "/assets/video/h2-city.mp4", cap: "A whole city of markets" },
  { src: "/assets/img/h2-trader.jpg", video: "/assets/video/h2-trader.mp4", cap: "People set the plan" },
  { src: "/assets/img/h2-planet.jpg", video: "/assets/video/h2-planet.mp4", cap: "A market in your palm" },
  { src: "/assets/img/h2-agents.jpg", video: "/assets/video/h2-agents.mp4", cap: "Agents read the tape so you don't have to" },
  { src: "/assets/img/h2-curtain.jpg", video: "/assets/video/h2-curtain.mp4", cap: "Every launch gets a stage" },
  { src: "/assets/img/h2-storm.jpg", video: "/assets/video/h2-storm.mp4", cap: "Order out of the chaos" },
  { src: "/assets/img/h2-stadium.jpg", video: "/assets/video/h2-stadium.mp4", cap: "Walk out to a full house" },
  { src: "/assets/img/h2-scales.jpg", video: "/assets/video/h2-scales.mp4", cap: "Fair by design" },
  { src: "/assets/img/h2-corridor.jpg", video: "/assets/video/h2-corridor.mp4", cap: "The long road, lit" },
  { src: "/assets/img/h2-touch.jpg", video: "/assets/video/h2-touch.mp4", cap: "Human intent, machine precision" },
  { src: "/assets/img/h2-trench.jpg", video: "/assets/video/h2-trench.mp4", cap: "Built for the trenches" },
  { src: "/assets/img/h2-columns.jpg", video: "/assets/video/h2-columns.mp4", cap: "Built to last" },
  { src: "/assets/img/h2-coins.jpg", video: "/assets/video/h2-coins.mp4", cap: "Fees that stack up" },
  { src: "/assets/img/h2-facade.jpg", video: "/assets/video/h2-facade.mp4", cap: "Every window a market" },
  { src: "/assets/img/h2-stairs.jpg", video: "/assets/video/h2-stairs.mp4", cap: "Every step compounds" },
  { src: "/assets/img/h2-console.jpg", video: "/assets/video/h2-console.mp4", cap: "One desk, every market" },
  { src: "/assets/img/h2-pyramid.jpg", video: "/assets/video/h2-pyramid.mp4", cap: "Signal over noise" },
  { src: "/assets/img/h2-ring.jpg", video: "/assets/video/h2-ring.mp4", cap: "Better together" },
];
const INTERVAL = 8000;
const fill = $("#wFill"), cap = $("#wallCap"), hero = $(".hero");
hero.classList.toggle("is-center", !!SLIDES[0].center);
function runFill() {
  fill.style.transition = "none"; fill.style.transform = "scaleX(0)";
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transition = `transform ${INTERVAL}ms linear`; fill.style.transform = "scaleX(1)"; }));
}
const wall = new Halftone($("#wall"), SLIDES.map((s) => ({ img: s.src, video: s.video })), {
  cell: 5, base: 1.15, interval: INTERVAL,
  onSlide: (i) => { hero.classList.toggle("is-center", !!SLIDES[i].center); cap.textContent = `${String(i + 1).padStart(2, "0")} / ${String(SLIDES.length).padStart(2, "0")} · ${SLIDES[i].cap}`; runFill(); },
});
window.__wall = wall;
cap.textContent = `01 / ${String(SLIDES.length).padStart(2, "0")} · ${SLIDES[0].cap}`;
runFill();
$("#wPrev").onclick = () => wall.prev();
$("#wNext").onclick = () => wall.next();
addEventListener("keydown", (e) => { if (scrollY < innerHeight * 0.6 && !e.target.closest("input,textarea")) { if (e.key === "ArrowRight") wall.next(); if (e.key === "ArrowLeft") wall.prev(); } });
addEventListener("halftone:wake", () => wall.loop?.());
mountArt();

/* ------------------------------------------------------------------ ticker (newest tokens) */
async function ticker() {
  try {
    const { tokens = [] } = await api("/api/tokens?sort=new&limit=24");
    const items = tokens.map((t) => {
      const ch = t.change24hPct;
      return `<a href="${tradeUrl(t.address)}">${t.imageUrl ? `<img src="${esc(ipfsToHttp(t.imageUrl))}" alt="" loading="lazy">` : ""}<b>$${esc(t.symbol)}</b><span>${esc(fmtUsd(t.marketCapUsd, { compact: true }))}</span>${ch != null ? `<span class="${ch >= 0 ? "up" : "dn"}">${fmtPct(ch)}</span>` : ""}</a>`;
    });
    $("#ticker").innerHTML = items.join("") || '<span style="color:var(--text-faint);font-family:var(--mono);font-size:11px">No data from Elysium right now.</span>';
  } catch { $("#ticker").innerHTML = '<span style="color:var(--text-faint);font-family:var(--mono);font-size:11px">Elysium feed unavailable right now.</span>'; }
}
ticker(); setInterval(ticker, 60000);

/* ------------------------------------------------------------------ economy tiles */
let STATS = null;
const dayLbl = (d) => { const dt = new Date(d + "T00:00:00Z"); return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); };
const relLbl = (n) => (i) => (i === n - 1 ? "now" : `${n - 1 - i}d`);

function tileSet(el, { v, p, pClass = "", s }) {
  $("[data-v]", el).textContent = v;
  const pill = $("[data-p]", el); pill.textContent = p || ""; pill.className = "pill " + pClass; pill.style.display = p ? "" : "none";
  $("[data-s]", el).textContent = s;
}
function segs(el, fn) {
  $$(".seg button", el).forEach((b) => b.onclick = () => { $$(".seg button", el).forEach((x) => x.removeAttribute("aria-pressed")); b.setAttribute("aria-pressed", "true"); fn(b.dataset.r); });
}

async function tileA(range = "7d") {
  const el = $("#tA");
  try {
    const { candles, price } = await api(`/api/hype/candles?range=${range}`);
    if (!candles?.length) throw new Error("no candles");
    const first = candles[0].c, last = price || candles.at(-1).c;
    const ch = ((last - first) / first) * 100;
    tileSet(el, { v: fmtUsd(last, { dp: 2 }), p: `${ch >= 0 ? "+" : "−"}${fmtUsd(Math.abs(last - first), { dp: 2 }).replace("−", "")} · ${fmtPct(ch)}`, pClass: ch < 0 ? "pill--down" : "", s: `Hyperliquid spot · ${range === "all" ? "since listing" : "over " + range.toUpperCase()}` });
    const lbl = candles.map((c) => { const d = new Date(c.t); return range === "24h" ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); });
    drawChart($("[data-c]", el), {
      labels: lbl,
      series: [
        { kind: "bars", values: candles.map((c) => c.v), color: "#3c5566", axis: "r", opacity: 0.55 },
        { kind: "line", values: candles.map((c) => c.c), color: "var(--aqua)", fill: true, floor: "auto", width: 1.7 },
      ],
      fmtL: (v) => "$" + (v >= 100 ? v.toFixed(0) : v.toFixed(1)), fmtR: fmtCompact,
      tipFmt: (i) => `<small>${lbl[i]}</small>${fmtUsd(candles[i].c, { dp: 3 })} · vol ${fmtCompact(candles[i].v)} HYPE`,
    });
  } catch (e) {
    tileSet(el, { v: "—", s: "Hyperliquid did not answer. Retrying shortly." });
    setTimeout(() => tileA(range), 15000);
  }
}

function daysWindow(n) { const d = STATS.days; return d.slice(Math.max(0, d.length - n)); }
function running(vals) { let s = 0; return vals.map((v) => (s += v)); }

function tileB(n = 7) {
  const el = $("#tB"), w = daysWindow(+n);
  const vals = w.map((d) => d.launches);
  const total = vals.reduce((a, b) => a + b, 0);
  tileSet(el, { v: fmtNum(total), p: "+" + fmtNum(STATS.totals.launched24h), s: `${fmtNum(STATS.totals.launched24h)} launched in the last 24h` });
  const lbl = w.map((d) => dayLbl(d.day));
  drawChart($("[data-c]", el), { labels: w.length > 8 ? lbl : w.map((_, i) => relLbl(w.length)(i)), series: [{ kind: "bars", values: vals, color: "var(--aqua)" }, { kind: "line", values: running(vals), color: "var(--mint)", axis: "r", fill: true, fillOpacity: 0.12 }], tipFmt: (i) => `<small>${lbl[i]}</small>${fmtNum(vals[i])} launched` });
}

function tileC(n = 7) {
  const el = $("#tC"), w = daysWindow(+n), px = STATS.hypeUsd || 0;
  const vals = w.map((d) => Math.max(0, d.hypeFees - d.hypeProtocol) * px);
  const total = vals.reduce((a, b) => a + b, 0);
  const lastDay = vals.at(-1) || 0;
  tileSet(el, { v: fmtUsd(total), p: "+" + fmtUsd(lastDay, { compact: true }), s: `${fmtUsd(total, { compact: true })} earned by creators over ${w.length}d` });
  const lbl = w.map((d) => dayLbl(d.day));
  drawChart($("[data-c]", el), { labels: w.length > 8 ? lbl : w.map((_, i) => relLbl(w.length)(i)), series: [{ kind: "bars", values: vals, color: "var(--aqua)" }, { kind: "line", values: running(vals), color: "var(--mint)", axis: "r", fill: true, fillOpacity: 0.12 }], fmtL: (v) => fmtUsd(v, { compact: true }), fmtR: (v) => fmtUsd(v, { compact: true }), tipFmt: (i) => `<small>${lbl[i]}</small>${fmtUsd(vals[i])} to creators` });
}

function tileD(n = 7) {
  const el = $("#tD"), w = daysWindow(+n), px = STATS.hypeUsd || 0;
  const vals = w.map((d) => d.hypeVolume * px);
  const total = vals.reduce((a, b) => a + b, 0);
  const own = STATS.zeravyn?.launches || 0;
  tileSet(el, { v: fmtUsd(total), p: "+" + fmtUsd(STATS.totals.volume24hUsd, { compact: true }), s: `${fmtUsd(STATS.totals.volume24hUsd)} in the last 24h · ${fmtNum(own)} launch${own === 1 ? "" : "es"} via ZERAVYN` });
  const lbl = w.map((d) => dayLbl(d.day));
  drawChart($("[data-c]", el), { labels: lbl, series: [{ kind: "bars", values: vals, color: "var(--mint)", opacity: 0.85 }, { kind: "line", values: running(vals), color: "#d9fff6", axis: "r", fill: true, fillOpacity: 0.08 }], fmtL: (v) => fmtUsd(v, { compact: true }), fmtR: (v) => fmtUsd(v, { compact: true }), ticksX: 5, tipFmt: (i) => `<small>${lbl[i]}</small>${fmtUsd(vals[i])} traded` });
}

async function stats() {
  try {
    STATS = await api("/api/stats");
    if (!STATS.days?.length) throw new Error("no days");
    tileB(); tileC(); tileD();
    segs($("#tB"), tileB); segs($("#tC"), tileC); segs($("#tD"), tileD);
    $("#src").textContent = `Live · Hyperliquid info API and Montra on Elysium · updated ${new Date(STATS.at).toISOString().slice(11, 16)} UTC · values in USD at today's HYPE price (${fmtUsd(STATS.hypeUsd, { dp: 2 })}).`;
    if (window.__calcPx == null && STATS.hypeUsd) { window.__calcPx = STATS.hypeUsd; calc(); }
  } catch {
    ["#tB", "#tC", "#tD"].forEach((s) => tileSet($(s), { v: "—", s: "Elysium data unavailable. Retrying shortly." }));
    setTimeout(stats, 20000);
  }
}
segs($("#tA"), tileA);
let lastW = innerWidth;
addEventListener("resize", () => { if (Math.abs(innerWidth - lastW) < 40) return; lastW = innerWidth; clearTimeout(window.__rz); window.__rz = setTimeout(() => { const r = $("#tA .seg [aria-pressed=true]")?.dataset.r; tileA(r); if (STATS) { tileB($("#tB .seg [aria-pressed=true]").dataset.r); tileC($("#tC .seg [aria-pressed=true]").dataset.r); tileD($("#tD .seg [aria-pressed=true]").dataset.r); } drawCompare(); }, 250); });
const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); tileA("7d"); stats(); } }, { rootMargin: "300px" });
io.observe($("#tiles"));

/* ------------------------------------------------------------------ reward calculator
   Montra opens each pool as one constant-product position over the whole
   supply. With virtual quote depth Q0 (≈42.4 HYPE for the standard row) and
   fraction f of supply bought at the open:
     cost  = Q0·f/(1−f) / (1 − fee)      FDV after = Q0/(1−f)²      agents hold f·FDV
   Graduation is a price line at 16.8× the opening, i.e. f ≥ 1 − 1/√16.8.        */
const Q0 = 42.4, SUPPLY = 1e9, FEE = 0.01, GRAD_F = 1 - 1 / Math.sqrt(16.8);
const grid = $("#cGrid"); grid.innerHTML = "<i></i>".repeat(96);
function calc() {
  const pct = +$("#cRange").value, f = pct / 100, px = window.__calcPx;
  $("#cRange").style.setProperty("--p", ((pct - 1) / 90) * 100 + "%");
  $("#cPct").textContent = pct; $("#cPct2").textContent = pct + "%";
  $("#cTok").textContent = fmtNum(SUPPLY * f);
  const on = Math.round(96 * f);
  $$("#cGrid i").forEach((c, i) => c.classList.toggle("on", i < on));
  $("#cPhase").textContent = f >= GRAD_F ? "Past graduation line" : "Opening range";
  const costH = (Q0 * f) / (1 - f) / (1 - FEE), fdvH = Q0 / (1 - f) ** 2, agentH = f * fdvH;
  if (px) {
    $("#cCost").textContent = fmtUsd(costH * px, { dp: 2 });
    $("#cFdv").textContent = fmtUsd(fdvH * px, { dp: 2 });
    $("#cAgent").textContent = fmtUsd(agentH * px, { dp: 2 });
  } else {
    $("#cCost").textContent = fmtNum(costH, 2) + " HYPE";
    $("#cFdv").textContent = fmtNum(fdvH, 2) + " HYPE";
    $("#cAgent").textContent = fmtNum(agentH, 2) + " HYPE";
  }
}
$("#cRange").addEventListener("input", calc);
calc();
api("/api/hype").then((r) => { window.__calcPx = r.price; calc(); }).catch(() => {});

/* ------------------------------------------------------------------ compare (illustration) */
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function drawCompare() {
  const mk = (host, kind) => {
    const W = host.clientWidth || 520, H = 220, padB = 26, padT = 34;
    const r = rng(kind === "a" ? 7 : 11);
    const N = 120, peakAt = 52;
    const ys = [];
    for (let i = 0; i < N; i++) {
      let y;
      if (kind === "a") {
        if (i <= peakAt) y = 0.18 + 0.62 * Math.pow(i / peakAt, 1.25) + (r() - 0.5) * 0.04;
        else y = 0.06 + 0.64 * Math.exp(-(i - peakAt) / 16) + (r() - 0.5) * 0.05;
      } else {
        if (i <= peakAt) y = 0.16 + 0.6 * Math.pow(i / peakAt, 1.15) + (r() - 0.5) * 0.04;
        else if (i < 78) y = 0.76 - 0.42 * Math.sin(((i - peakAt) / 26) * Math.PI / 2) + (r() - 0.5) * 0.05;
        else y = 0.34 + 0.52 * ((i - 78) / (N - 78)) + (r() - 0.5) * 0.05;
      }
      ys.push(Math.max(0.03, y));
    }
    const peak = Math.max(...ys.slice(0, peakAt + 2));
    const X = (i) => 8 + (i / (N - 1)) * (W - 16), Y = (v) => padT + (1 - v) * (H - padT - padB);
    const line = ys.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
    const col = kind === "a" ? "var(--sell)" : "var(--aqua)";
    let marks = "";
    if (kind === "b") {
      for (let i = 4; i < N; i += 5) {
        const sell = ys[i + 2] < ys[i] ? 0 : 1, up = (i + 1) % 2;
        const y = Y(ys[i] + (up ? 0.045 : -0.045));
        marks += `<rect x="${X(i) - 1.6}" y="${y - 1.6}" width="3.2" height="3.2" fill="${up ? "var(--sell)" : "var(--aqua)"}" opacity=".9"/>`;
      }
    }
    const floor = kind === "b" ? `<path d="M${X(0)} ${Y(0.12)} L${X(N - 1)} ${Y(0.42)}" stroke="var(--aqua)" stroke-dasharray="4 3" fill="none" opacity=".8"/><text x="${X(N - 1) - 4}" y="${Y(0.42) - 6}" text-anchor="end" font-family="Martian Mono" font-size="8.5" fill="var(--aqua)">SELL FLOOR</text><path d="M${X(0)} ${Y(0.1)} L${X(N - 1)} ${Y(0.24)}" stroke="#d9fff6" fill="none" opacity=".7"/><text x="${X(N - 1) - 4}" y="${Y(0.24) + 13}" text-anchor="end" font-family="Martian Mono" font-size="8.5" fill="#d9fff6">ABSOLUTE FLOOR</text>` : "";
    const lastPct = (ys.at(-1) / peak) * 100;
    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="height:220px">
      <defs><linearGradient id="cg${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${kind === "a" ? "#8f7dff" : "#50d2c1"}" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>
      <line x1="8" x2="${W - 8}" y1="${Y(0.24)}" y2="${Y(0.24)}" stroke="var(--chart-grid)" stroke-dasharray="1 6"/>
      <path d="${line}L${X(N - 1)} ${H - padB}L${X(0)} ${H - padB}Z" fill="url(#cg${kind})"/>
      ${floor}
      <path d="${line}" fill="none" stroke="${col}" stroke-width="1.6" class="cmp-line"/>
      ${marks}
      <line x1="${X(peakAt)}" x2="${X(peakAt)}" y1="${Y(peak) + 4}" y2="${H - padB}" stroke="var(--keyline)" stroke-dasharray="2 3"/>
      <rect x="${X(peakAt) - 3.5}" y="${Y(peak) - 3.5}" width="7" height="7" fill="${kind === "a" ? "var(--sell)" : "var(--aqua)"}"/>
      <text x="${X(peakAt)}" y="${Y(peak) - 10}" text-anchor="middle" font-family="Martian Mono" font-size="8.5" fill="#e9fffa">${kind === "a" ? "DUMP" : "LOCKED"}</text>
      <rect x="${X(0) - 3}" y="${Y(ys[0]) - 3}" width="6" height="6" fill="var(--aqua)"/>
      <text x="${X(0) + 2}" y="${Y(ys[0]) + 16}" font-family="Martian Mono" font-size="8.5" fill="#e9fffa">${kind === "a" ? "DEV BUNDLE" : "ZERAVYN BUNDLE"}</text>
      <text x="${X(peakAt)}" y="${H - 8}" text-anchor="middle" font-family="Martian Mono" font-size="8.5" fill="var(--chart-lab)">LOCAL TOP</text>
    </svg>`;
    const p = host.querySelector(".cmp-line"); const L = p.getTotalLength();
    p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.style.transition = "stroke-dashoffset 2.4s cubic-bezier(.2,.7,.1,1)";
    return { p, lastPct };
  };
  const a = mk($("#chartA"), "a"), b = mk($("#chartB"), "b");
  $("#cmpA").textContent = a.lastPct.toFixed(1) + "% of peak";
  $("#cmpB").textContent = b.lastPct.toFixed(1) + "% of peak";
  const play = () => [a.p, b.p].forEach((p) => (p.style.strokeDashoffset = 0));
  const ob = new IntersectionObserver(([e]) => { if (e.isIntersecting) { play(); ob.disconnect(); } }, { threshold: 0.3 });
  ob.observe($("#compare .compare"));
}
drawCompare();

/* ------------------------------------------------------------------ launch terms (live) */
(async () => {
  try {
    const t = await api("/api/launch/terms");
    const T = $("#terms");
    const set = (k, v) => { const el = $(`[data-k=${k}]`, T); if (el) el.innerHTML = v; };
    set("fee", Number(t.launchFeeWei) === 0 ? "0 HYPE" : fmtNum(Number(t.launchFeeWei) / 1e18, 4) + " HYPE");
    set("supply", t.rows[0] ? fmtNum(Number(BigInt(t.rows[0].baseSupply) / 10n ** 18n)) : "—");
    const tiers = [...new Set(t.rows.map((r) => r.totalFeePips))].sort((a, b) => a - b);
    set("tiers", tiers.map((p) => `<em>${p / 1e4}%</em>`).join(""));
    const wins = [...new Set(t.rows.map((r) => r.earlyBuyFeeWindow).filter((x) => x > 0))].sort((a, b) => a - b);
    set("snipe", wins.length ? "none, " + wins.map((s) => (s >= 60 ? s / 60 + "m" : s + "s")).join(", ") : "none");
    const proto = [...new Set(t.rows.map((r) => r.protocolFeePips))];
    set("proto", proto.map((p) => p / 1e4 + "%").join(" / "));
    set("factory", `<a class="ulink" href="/docs/contracts">${short(t.factory)}</a>`);
    if (!t.launchEnabled) set("fee", "Launches paused by Montra");
  } catch {
    $("#terms [data-k=fee]").textContent = "Factory unreachable right now";
  }
})();
