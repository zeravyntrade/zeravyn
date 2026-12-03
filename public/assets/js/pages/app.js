/* ZERAVYN app · Dashboard (/app)
   One deck over live data only: Hyperliquid (HYPE), Montra (stats, tokens, wallets), Elysium (balances, claimable fees),
   Hyperintelligence (/api/intel). The agent card reads what Agent Trade keeps in this browser (public addresses only). */
import { mountShell, Halftone, mountArt, api, drawChart, wallet, openWalletModal, openProfileModal, getProfile, avatarHtml, offMark, appIco, esc, safeUrl, fmtUsd, fmtNum, fmtPct, fmtCompact, short, identicon, $, $$, ELYSIUM } from "/assets/js/core.js";
import { scoreRing, flagChips, TONE } from "/assets/js/intel-ui.js";

mountShell();
const { ethers } = window;
const HOOK = "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC";
const LENS = "0xb4c202910C40C3A83F6C55683460790AaEc487d4";
const HYPEREVM_RPC = "https://rpc.hyperliquid.xyz/evm";
const AMOUNTS = ["0.05", "0.1", "0.5", "1"];
let HYPE = null;                 // HYPE in USD
let INTEL = new Map();           // address → feed entry
let qb = localStorage.getItem("zeravyn.qb");
if (!AMOUNTS.includes(qb)) qb = "0.1";

/* ------------------------------------------------------------------ helpers */
const ago = (ms) => { if (!ms) return "—"; const s = Math.max(0, (Date.now() - ms) / 1000); return s < 60 ? Math.floor(s) + "s" : s < 3600 ? Math.floor(s / 60) + "m" : s < 86400 ? Math.floor(s / 3600) + "h" : Math.floor(s / 86400) + "d"; };
const img = (t, size = 42) => { const u = safeUrl(t?.imageUrl); return u ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{innerHTML:this.dataset.fb}))" data-fb="${esc(identicon(t.address || t.symbol, size))}">` : identicon(t?.address || t?.symbol || "x", size); };
const icoSm = (k, s = 16) => appIco[k].replace("<svg", `<svg width="${s}" height="${s}"`);
const tradeHref = (ca, q = "") => `/app/t/${ca}${q}`;
const rpcRead = new ethers.JsonRpcProvider(ELYSIUM.rpc, ELYSIUM.chainId, { staticNetwork: true });
const lens = new ethers.Contract(LENS, ["function creatorClaimable(address hook,bytes32 poolId) view returns (uint256)"], rpcRead);

/** numbers that count up to their value the first time they are shown */
function countUp(el, to, fmt, ms = 1100) {
  if (!el) return;
  if (!(to > 0) || matchMedia("(prefers-reduced-motion:reduce)").matches || el.dataset.done) { el.textContent = fmt(to); el.dataset.done = "1"; return; }
  el.dataset.done = "1";
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/** a tiny line under a stat (SVG) */
function spark(svg, vals, color = "var(--mint)") {
  if (!svg || !vals?.length) return;
  const w = 200, h = 22, max = Math.max(...vals), min = Math.min(...vals), span = max - min || 1;
  const pts = vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * w},${h - 2 - ((v - min) / span) * (h - 4)}`).join(" ");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/><polygon points="0,${h} ${pts} ${w},${h}" fill="${color}" opacity=".1"/>`;
}

// icons on the hero buttons and the agent orb
$$("[data-ico]").forEach((el) => { const k = el.dataset.ico; if (!appIco[k]) return; if (el.classList.contains("aico")) el.innerHTML = appIco[k]; else el.insertAdjacentHTML("afterbegin", icoSm(k)); });

/* ------------------------------------------------------------------ hero art + strip */
new Halftone($("#dkArt"), ["/assets/img/h2-angel2.jpg", "/assets/img/h2-trader.jpg", "/assets/img/h2-console.jpg"], { cell: 4, base: 1.1, interval: 9000 });
mountArt(document);

/* ------------------------------------------------------------------ pulse: HYPE chart and Montra stats */
let range = "24h";
async function pulse() {
  try {
    const { candles, price } = await api(`/api/hype/candles?range=${range}`);
    if (!candles?.length) throw new Error("no candles");
    HYPE = price || candles.at(-1).c;
    const first = candles[0].o ?? candles[0].c, ch = ((HYPE - first) / first) * 100;
    $("#pPx").textContent = fmtUsd(HYPE, { dp: 2 });
    $("#pCh").innerHTML = `<span class="${ch < 0 ? "dn" : "up"}">${ch >= 0 ? "+" : ""}${fmtPct(ch)}</span>`;
    $("#pSub").textContent = `Hyperliquid spot · ${range.toUpperCase()}`;
    $("#sHype").innerHTML = `${fmtUsd(HYPE, { dp: 2 })}<em class="${ch < 0 ? "dn" : "up"}">${ch >= 0 ? "+" : ""}${fmtPct(ch)}</em>`;
    const lbl = candles.map((c) => { const d = new Date(c.t); return range === "24h" ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); });
    for (const d of $$("#pChart > div")) d.outerHTML = "";
    drawChart($("#pChart"), {
      labels: lbl,
      series: [
        { kind: "bars", values: candles.map((c) => c.v), color: "#3c5566", axis: "r", opacity: 0.5 },
        { kind: "line", values: candles.map((c) => c.c), color: "var(--mint)", fill: true, floor: "auto", width: 1.8 },
      ],
      fmtL: (v) => "$" + (v >= 100 ? v.toFixed(0) : v.toFixed(1)), fmtR: fmtCompact, ticksX: 4,
      tipFmt: (i) => `<small>${lbl[i]}</small>${fmtUsd(candles[i].c, { dp: 3 })} · vol ${fmtCompact(candles[i].v)} HYPE`,
    });
    paintWallet();
  } catch {
    $("#pChart").innerHTML = `<div class="dk-empty">Hyperliquid did not answer. Retrying shortly.</div>`;
    setTimeout(pulse, 15000);
  }
}
$$("#pRange button").forEach((b) => b.onclick = () => { $$("#pRange button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); range = b.dataset.r; pulse(); });

async function stats() {
  try {
    const s = await api("/api/stats");
    const t = s.totals || {}, days = (s.days || []).slice(-14), px = s.hypeUsd || HYPE || 0;
    countUp($("#pVol"), t.volume24hUsd, (v) => fmtUsd(v, { compact: true }));
    countUp($("#pLau"), t.launched24h, (v) => fmtNum(v));
    countUp($("#pFee"), t.fees24hUsd, (v) => fmtUsd(v, { compact: true }));
    countUp($("#pHold"), t.holders, (v) => fmtNum(v));
    countUp($("#sVol"), t.volume24hUsd, (v) => fmtUsd(v, { compact: true }));
    countUp($("#sLaunch"), t.launched24h, (v) => fmtNum(v));
    countUp($("#sSwaps"), t.swaps24h, (v) => fmtNum(v));
    countUp($("#eSwaps"), t.swaps24h, (v) => fmtNum(v));
    countUp($("#eLaunch"), t.launched24h, (v) => fmtNum(v));
    spark($("#spVol"), days.map((d) => d.hypeVolume * px));
    spark($("#spLau"), days.map((d) => d.launches), "var(--cyan)");
    spark($("#spFee"), days.map((d) => d.hypeFees * px), "var(--violet-2)");
    spark($("#spSw"), days.map((d) => d.swaps), "var(--aqua)");
    $("#lOwn").textContent = fmtNum(s.zeravyn?.launches || 0) + " launch" + ((s.zeravyn?.launches || 0) === 1 ? "" : "es");
  } catch {}
}

/* ------------------------------------------------------------------ live markets */
const seen = { colNew: new Set(), colTrend: new Set(), colGrad: new Set() };
function paintQb() {
  $("#qbAmt").innerHTML = AMOUNTS.map((a) => `<button type="button" data-a="${a}" aria-pressed="${a === qb}">${a}</button>`).join("");
}
$("#qbAmt").addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  qb = b.dataset.a; localStorage.setItem("zeravyn.qb", qb); paintQb();
  $$(".mk__buy").forEach((a) => { a.dataset.href = tradeHref(a.dataset.ca, `/buy/${qb}?src=deck`); a.querySelector("span").textContent = qb; });
});
function mkRow(t, col) {
  const intel = INTEL.get(t.address.toLowerCase());
  const grad = t.graduation?.stage === "graduating" || col === "colGrad";
  const prog = Math.min(100, (t.graduation?.progressBps || 0) / 100);
  const isNew = seen[col].size && !seen[col].has(t.address);
  const done = t.graduation?.stage === "graduated";
  return `<a class="mk${isNew ? " is-new" : ""}" href="${tradeHref(t.address)}">
    <span class="mk__img">${img(t)}${intel ? `<span class="mk__sc" style="--c:${TONE[intel.label] || "#7fe0ff"}" title="Hyperintelligence ${intel.score}/100 · ${esc(intel.label)}">${intel.score}</span>` : ""}</span>
    <span class="mk__t"><b>$${esc(t.symbol || "?")}</b><span>${esc(t.name || "")}</span></span>
    <span class="mk__mc">${fmtUsd(t.marketCapUsd, { compact: true })}<small>MC</small></span>
    <span class="mk__s">${done && col === "colGrad" ? '<em style="color:var(--violet-2)">graduated</em> · ' : ""}${ago(t.launchedAt)} · <em>${fmtNum(t.traders1h || 0)}</em> traders · <em>${fmtUsd(t.volume1hUsd || 0, { compact: true })}</em> vol</span>
    <span class="mk__buy" role="link" data-href="${tradeHref(t.address, `/buy/${qb}?src=deck`)}" data-ca="${esc(t.address)}" title="Opens the trade page with ${qb} HYPE filled in. You confirm in your wallet.">${icoSm("launch", 11)}<span>${qb}</span></span>
    ${grad || done ? `<span class="mk__bar${done ? " is-done" : ""}" title="${done ? "Graduated" : `Curve progress ${prog.toFixed(0)}%`}"><i style="width:${done ? 100 : prog}%"></i></span>` : ""}
  </a>`;
}
// the quick-buy chip sits inside the row link: it opens the trade page with the amount filled in
document.addEventListener("click", (e) => {
  const b = e.target.closest(".mk__buy"); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  // ?src=deck: the trade page knows this came from the deck, not from the Telegram bot
  location.href = tradeHref(b.dataset.ca, `/buy/${qb}?src=deck`);
}, true);
async function markets() {
  const q = [["colNew", "sort=new&limit=12"], ["colTrend", "sort=trending&limit=12"], ["colGrad", "stage=graduating&sort=progress&limit=12"]];
  await Promise.all(q.map(async ([id, qs]) => {
    try {
      let { tokens = [] } = await api(`/api/tokens?${qs}`);
      // few tokens sit on the curve's last leg at once: the column continues with the latest graduations
      if (id === "colGrad" && tokens.length < 12) {
        const g = await api(`/api/tokens?stage=graduated&sort=new&limit=${12 - tokens.length}`).catch(() => ({ tokens: [] }));
        tokens = tokens.concat(g.tokens || []);
      }
      $("#" + id).innerHTML = tokens.length ? tokens.map((t) => mkRow(t, id)).join("") : `<div class="dk-empty">Nothing here right now.</div>`;
      tokens.forEach((t) => seen[id].add(t.address));
    } catch { if (!$("#" + id + " .mk")) $("#" + id).innerHTML = `<div class="dk-empty">Montra did not answer. Retrying.</div>`; }
  }));
  $("#mkAt").textContent = "· live";
}

/* ------------------------------------------------------------------ Hyperintelligence */
async function intel() {
  try {
    const f = await api("/api/intel/feed?view=score");
    const e = f.entries || [];
    INTEL = new Map(e.map((x) => [x.address.toLowerCase(), x]));
    countUp($("#sRead"), e.length, (v) => `${fmtNum(v)} tokens`);
    countUp($("#eRead"), e.length, (v) => fmtNum(v));
    const top = e.slice(0, 8);
    $("#itBody").innerHTML = top.length ? top.map((x) => `<a class="it" href="${tradeHref(x.address)}">
        ${scoreRing(x.score, x.label, 52)}
        <span class="it__t"><b>$${esc(x.symbol || "?")}</b><span>${esc(x.name || "")}</span><em style="color:${TONE[x.label] || "var(--text-muted)"}">${esc(x.label)} · ${esc(x.confidence)}</em></span>
        <span class="it__r">${fmtUsd(x.mcapUsd, { compact: true })}<small>${ago(x.launchedAt)} old</small></span>
        <span class="it__w">${esc(x.top?.[0]?.text || "")}${x.flags?.length ? ` <span class="iflags" style="display:inline-flex;margin:0">${flagChips(x.flags)}</span>` : ""}</span>
      </a>`).join("") : `<div class="dk-empty">Hyperintelligence is reading the newest launches. The best reads show here in a minute.</div>`;
  } catch { $("#itBody").innerHTML = `<div class="dk-empty">Hyperintelligence did not answer. Retrying.</div>`; }
}

/* ------------------------------------------------------------------ launchpad terms */
async function terms() {
  try {
    const t = await api("/api/launch/terms");
    const fee = Number(BigInt(t.launchFeeWei || "0")) / 1e18;
    $("#lFee").textContent = fee > 0 ? fmtNum(fee, 4) + " HYPE" : "Free";
    const taxes = [...new Set((t.rows || []).map((r) => r.totalFeePips / 1e4))].sort((a, b) => a - b);
    $("#lTax").textContent = taxes.length ? taxes.map((x) => x + "%").join(" · ") : "—";
  } catch {}
}

/* ------------------------------------------------------------------ wallet, launches, agent, positions */
let W = null, wseq = 0;
async function loadWallet() {
  const addr = wallet.address, my = ++wseq;
  if (!addr) { W = null; paintWallet(); paintAgent(); paintMine(); paintGuide(); return; }
  const get = (k) => api(`/api/wallet/${addr}/${k}`);
  const evm = fetch(HYPEREVM_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [addr, "latest"] }), signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((r) => Number(BigInt(r.result)) / 1e18);
  const [bal, hold, lau, lanes, trades, hevm] = await Promise.allSettled([api(`/api/balance/${addr}`), get("holdings"), get("launches"), get("lanes"), get("trades"), evm]);
  if (my !== wseq) return;
  const v = (r) => (r.status === "fulfilled" ? r.value : null);
  W = { addr, bal: v(bal)?.hype ?? null, hold: (v(hold)?.holdings || []).slice().sort((a, b) => (b.valueUsd || 0) - (a.valueUsd || 0)), launches: v(lau)?.tokens || [], lanes: v(lanes)?.tokens || [], trades: v(trades)?.trades || [], hevm: v(hevm), claim: null };
  paintWallet(); paintMine(); paintAgent(); paintGuide();
  // creator fees waiting, read live from the hook through the lens
  const pools = W.lanes.filter((t) => t.poolId && t.recipient && t.recipient.toLowerCase() === addr.toLowerCase());
  if (pools.length) {
    const r = await Promise.allSettled(pools.map((t) => lens.creatorClaimable(HOOK, t.poolId)));
    if (my !== wseq) return;
    W.claim = r.reduce((s, x) => s + (x.status === "fulfilled" ? Number(ethers.formatEther(x.value)) : 0), 0);
  } else W.claim = 0;
  paintWallet();
}

function paintWallet() {
  const body = $("#wBody");
  if (!wallet.address) {
    $("#wTitle").textContent = "Open your deck"; $("#wWho").textContent = "";
    body.innerHTML = `<div class="dk-connect"><h3>Connect a wallet to see your positions, launches and fees.</h3>
      <p>Read straight from Elysium and Montra. ZERAVYN never holds your funds or keys.</p>
      <div class="dk-btns" style="margin-top:4px"><button class="btn btn--lg btn--mint" type="button" id="wConnect">Connect wallet</button><a class="btn btn--lg btn--ghost" href="/app/fund">Fund a wallet</a></div>
      <div class="dk-feat"><div><i class="aico">${appIco.portfolio}</i>Positions with live value</div><div><i class="aico">${appIco.fees}</i>Creator fees to claim</div><div><i class="aico">${appIco.agent}</i>Your agent at a glance</div></div></div>`;
    $("#wConnect").onclick = openWalletModal;
    return;
  }
  paintWho();
  if (!W || W.addr !== wallet.address) { body.innerHTML = `<div class="skel" style="height:220px"></div>`; return; }
  const px = HYPE || 0;
  const hypeUsd = W.bal != null && px ? W.bal * px : null;
  const tokUsd = W.hold.reduce((s, x) => s + (x.valueUsd || 0), 0);
  const total = (hypeUsd || 0) + tokUsd;
  const share = total > 0 ? (hypeUsd || 0) / total : 0;
  const C = 2 * Math.PI * 48;
  body.innerHTML = `<div class="dk-wtop"><div class="dk-total"><small>Elysium wallet · HYPE + tokens</small><b id="wTotal">${fmtUsd(total)}</b><span>${px ? "≈ " + fmtNum(total / px, 4) + " HYPE" : ""}</span></div>
      <div class="dk-donut"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="48" fill="none" stroke="#0b2a24" stroke-width="9"/>
        <circle cx="55" cy="55" r="48" fill="none" stroke="var(--violet)" stroke-width="9" stroke-dasharray="${C} ${C}"/>
        <circle cx="55" cy="55" r="48" fill="none" stroke="var(--mint)" stroke-width="9" stroke-dasharray="${total > 0 ? share * C : 0} ${C}"/></svg>
        <span><span><b>${total > 0 ? Math.round(share * 100) + "%" : "—"}</b>in HYPE</span></span></div></div>
    <div class="dk-rows">
      <div class="dk-row" style="--c:var(--mint)"><i></i><span>HYPE on Elysium</span><span class="v">${W.bal != null ? fmtNum(W.bal, 4) : "—"}</span><span class="u">${hypeUsd != null ? fmtUsd(hypeUsd) : "—"}</span></div>
      <div class="dk-row" style="--c:var(--violet)"><i></i><span>Tokens held · ${fmtNum(W.hold.length)}</span><span class="v"><a href="/app/portfolio">View</a></span><span class="u">${fmtUsd(tokUsd)}</span></div>
      <div class="dk-row" style="--c:var(--amber)"><i></i><span>Creator fees to claim</span><span class="v">${W.claim == null ? "reading…" : fmtNum(W.claim, 4) + " HYPE"}</span><span class="u">${W.claim > 0 ? '<a href="/app/portfolio#fees">Claim</a>' : W.claim == null ? "" : "—"}</span></div>
      <div class="dk-row" style="--c:var(--cyan)"><i></i><span>HYPE on HyperEVM</span><span class="v">${W.hevm != null ? fmtNum(W.hevm, 4) : "—"}</span><span class="u">${W.hevm > 0.001 ? '<a href="/app/fund">Bring over</a>' : "—"}</span></div>
    </div>
    <div class="dk-btns"><a class="btn btn--mint" href="/app/fund">Fund</a><a class="btn btn--ghost" href="/app/portfolio">Portfolio</a><a class="btn btn--ghost" href="/app/portfolio#launches">Your launches</a></div>`;
  const tt = $("#wTotal"); if (tt) { tt.dataset.done = ""; countUp(tt, total, (x) => fmtUsd(x)); }
  // your launches on the launchpad card
  $("#lMine").innerHTML = W.launches.length ? `<span class="dk-k" style="padding-bottom:8px">Your launches</span>` + W.launches.slice(0, 3).map((t) => `<a href="${tradeHref(t.address)}">${img(t, 28)}<span><b>$${esc(t.symbol)}</b> ${esc(t.name || "")}</span><span class="r">${fmtUsd(t.marketCapUsd, { compact: true })}</span></a>`).join("") : "";
}

/* the wallet card's title: the profile's picture and name, and a way to edit them */
async function paintWho() {
  const a = wallet.address; if (!a) return;
  const p = await getProfile(a);
  if (wallet.address !== a) return;
  $("#wTitle").innerHTML = `<span class="dk-me">${avatarHtml(p, a, 38)}<span>${p?.name ? esc(p.name) + offMark(p, 16) : "Your wallet"}<small>${esc(short(a))}${wallet.chainId === ELYSIUM.chainId ? " · Elysium" : " · wrong network"}${p?.x ? ` · <a href="https://x.com/${esc(p.x)}" target="_blank" rel="noopener">@${esc(p.x)}</a>` : ""}</small></span></span>`;
  $("#wWho").innerHTML = `<button class="dk-edit" type="button" id="wEdit">${p?.name ? "Edit profile" : "Set up profile"}</button>`;
  $("#wEdit").onclick = () => openProfileModal();
}
addEventListener("zeravyn:profile", () => paintWho());

function agentRecord() {
  if (!wallet.address) return null;
  try {
    const rec = JSON.parse(localStorage.getItem(`zeravyn.agent.${wallet.address.toLowerCase()}`) || "null");
    if (!rec?.address) return null;
    const st = JSON.parse(localStorage.getItem(`zeravyn.agent.state.${rec.address.toLowerCase()}`) || "{}");
    const rules = JSON.parse(localStorage.getItem(`zeravyn.agent.rules.${rec.address.toLowerCase()}`) || "{}");
    return { ...rec, positions: st.positions || [], closed: st.closed || [], rules };
  } catch { return null; }
}
async function paintAgent() {
  const box = $("#agBody"), rec = agentRecord();
  $("#agOrb").classList.toggle("on", !!rec);
  if (!rec) {
    box.innerHTML = `<span class="dk-status"><i></i>${wallet.address ? "No agent yet" : "Connect to see your agent"}</span><h3>Let it trade the reads.</h3>
      <p>Your agent buys what Hyperintelligence scores well and sells on your take-profit and stop-loss, from its own wallet keyed by your signature.</p>
      <div class="dk-btns"><a class="btn btn--sm btn--mint" href="/app/agent#agent">${wallet.address ? "Create your agent" : "Open Agent Trade"}</a></div>`;
    return;
  }
  const r = rec.rules || {};
  box.innerHTML = `<span class="dk-status on"><i></i>Agent ${esc(short(rec.address))}</span><h3 id="agBal">… HYPE</h3>
    <p>${fmtNum(rec.positions.length)} open position${rec.positions.length === 1 ? "" : "s"} · ${fmtNum(rec.closed.length)} closed · ${r.perBuy ?? 0.05} HYPE per buy · score ${r.minScore ?? 70}+. It runs while its page is open.</p>
    <div class="dk-btns"><a class="btn btn--sm btn--mint" href="/app/agent#agent">Open your agent</a></div>`;
  try { const b = await api(`/api/balance/${rec.address}`); const el = $("#agBal"); if (el) el.textContent = fmtNum(b.hype, 4) + " HYPE"; } catch {}
}

function paintMine() {
  const box = $("#dkMine");
  if (!W || !wallet.address) { box.hidden = true; return; }
  box.hidden = false;
  $("#mPos").innerHTML = W.hold.length ? W.hold.slice(0, 7).map((t) => `<div class="ps">${img(t, 34)}<span><b>$${esc(t.symbol)}</b><small>${fmtNum(Number(t.balance) / 1e18, 0)} · ${esc(t.name || "")}</small></span><span class="v">${fmtUsd(t.valueUsd, { dp: 2 })}<small>${fmtNum(Number(t.value), 4)} HYPE</small></span><span class="a"><a href="${tradeHref(t.address)}">Trade</a><a href="${tradeHref(t.address, "/sell/50")}">Sell 50%</a></span></div>`).join("")
    : `<div class="dk-empty">No positions yet. Pick a token from the live markets above.</div>`;
  $("#mTr").innerHTML = W.trades.length ? W.trades.slice(0, 8).map((t) => { const q = Number(t.quoteAmount) / 10 ** (t.quote?.decimals ?? 18); return `<div class="tr"><span class="s ${t.isBuy ? "buy" : "sell"}">${t.isBuy ? "BUY" : "SELL"}</span><span><b style="color:var(--text-strong)">$${esc(t.symbol)}</b> <span class="mono" style="font-size:10.5px;color:var(--text-muted)">${esc(short(t.token))}</span></span><span class="v">${fmtNum(q, 4)} HYPE<small>${ago(t.t)} ago</small></span></div>`; }).join("")
    : `<div class="dk-empty">No trades yet.</div>`;
}

/* ------------------------------------------------------------------ boot + refresh */
paintQb();
pulse(); stats(); terms();
intel().then(markets);
paintWallet(); paintAgent();
wallet.on(() => loadWallet());
setInterval(() => { if (!document.hidden) markets(); }, 15_000);
setInterval(() => { if (!document.hidden) intel(); }, 45_000);
setInterval(() => { if (!document.hidden) stats(); }, 120_000);
setInterval(() => { if (!document.hidden && wallet.address) loadWallet(); }, 60_000);

/* ------------------------------------------------------------------ start here: six steps, ticked from live data */
const GUIDE_OFF = "zeravyn.guide.off";
let guideAgent = { addr: null, rec: null };
async function paintGuide() {
  const box = $("#gdSteps");
  if (!box) return;
  const off = localStorage.getItem(GUIDE_OFF) === "1";
  $("#dkGuide").hidden = off; $("#gdShow").hidden = !off;
  if (off) return;
  const a = wallet.address?.toLowerCase() || null;
  let prof = null;
  if (a) { try { prof = await getProfile(a); } catch {} }
  if (a && guideAgent.addr !== a) { guideAgent = { addr: a, rec: null }; try { guideAgent.rec = (await api(`/api/agents/by-owner/${a}`)).agent; } catch {} }
  const agentWallet = a ? (() => { try { return JSON.parse(localStorage.getItem(`zeravyn.agent.${a}`) || "null"); } catch { return null; } })() : null;
  const read = localStorage.getItem("zeravyn.guide.read") === "1";
  const steps = [
    { t: "Connect your wallet", p: "MetaMask or Rabby on Elysium. ZERAVYN never holds your keys.", done: !!a, act: a ? null : ["Connect", () => openWalletModal()] },
    { t: "Set your profile", p: "A name and a picture next to your wallet, saved with a free signature.", done: !!prof?.name, act: a ? ["Set it up", () => openProfileModal({})] : null },
    { t: "Read the market", p: "Hyperintelligence scores every launch with the reason behind every point.", done: read, href: "/app/agent#feed", mark: "read", label: "Open Hyperintelligence" },
    { t: "Make a first trade", p: "Quick buy from a market row, or any token page. You sign every trade.", done: !!(W?.trades?.length), href: "/app/discover", label: "Open markets" },
    { t: "Build your agent", p: "An agent wallet that trades by your rules, then publish it with its own page.", done: !!guideAgent.rec || !!agentWallet?.address, href: guideAgent.rec ? `/app/a/${guideAgent.rec.slug}` : "/app/agent#agent", label: guideAgent.rec ? "Open its page" : "Build it" },
    { t: "Launch a token", p: "Yours, or your agent's. Launch Intelligence reads it before you sign.", done: !!(W?.launches?.length) || !!guideAgent.rec?.token, href: "/app/launch", label: "Open the launchpad" },
  ];
  const n = steps.filter((x) => x.done).length, next = steps.findIndex((x) => !x.done);
  $("#gdN").textContent = n === steps.length ? "All six done" : `${n} of ${steps.length} done`;
  $("#gdBar").style.width = (n / steps.length) * 100 + "%";
  box.innerHTML = steps.map((x, i) => `<li class="${x.done ? "done" : ""}${i === next ? " next" : ""}"><span class="n">Step ${i + 1}<span class="ck">${x.done ? '<svg width="11" height="11" viewBox="0 0 24 24"><path fill="currentColor" d="M9.6 17.6 4 12l1.8-1.8 3.8 3.8 8.6-8.6L20 7.2z"/></svg>' : ""}</span></span><b>${esc(x.t)}</b><p>${esc(x.p)}</p>${x.act ? `<button type="button" class="go" data-i="${i}">${esc(x.act[0])} →</button>` : x.href ? `<a href="${x.href}"${x.mark ? ` data-mark="${x.mark}"` : ""}>${esc(x.label)} →</a>` : ""}</li>`).join("");
  box.querySelectorAll("button.go").forEach((b) => (b.onclick = () => steps[+b.dataset.i].act[1]()));
  box.querySelectorAll("[data-mark]").forEach((l) => l.addEventListener("click", () => localStorage.setItem("zeravyn.guide." + l.dataset.mark, "1")));
}
$("#gdHide").onclick = () => { localStorage.setItem(GUIDE_OFF, "1"); paintGuide(); };
$("#gdShow").onclick = () => { localStorage.removeItem(GUIDE_OFF); paintGuide(); };
addEventListener("zeravyn:profile", () => paintGuide());
paintGuide();
