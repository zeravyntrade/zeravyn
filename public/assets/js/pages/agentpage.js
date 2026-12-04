/* ZERAVYN agent page (/a/<slug>, opened inside the app): a published agent's live dashboard.
   Everything here is read live: the agent's HYPE from Elysium, its holdings and trades from Montra, its token's card,
   and its log (what it decided and why), which the agent wallet signs before the server keeps it. */
import { mountShell, api, wallet, getProfile, xBadge, avatarHtml, offMark, esc, fmtUsd, fmtNum, short, identicon, copy, $, appPath } from "/assets/js/core.js";

mountShell();
const EXPLORER = "https://elysium.kinetiq.xyz/explorer";
const SLUG = (location.pathname.match(/\/a\/([a-z0-9-]{2,24})\/?$/) || [])[1] || "";
let A = null, HYPE_USD = null;

const wei = (x) => Number(BigInt(x || 0)) / 1e18;
const fmtH = (n, dp = 4) => `${fmtNum(n, dp)} HYPE`;
const ago = (t) => { if (!t) return "never"; const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
const hhmm = (t) => { const d = new Date(t); return d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + d.toTimeString().slice(0, 5); };
const sign = (n) => (n > 0 ? "+" : "") + fmtNum(n, Math.abs(n) < 0.01 ? 5 : 4);
const txLink = (h) => (h ? `<a href="${EXPLORER}/tx/${h}" target="_blank" rel="noopener">${h.slice(0, 8)}…</a>` : "");

async function load() {
  if (!SLUG) { $("#apName").textContent = "No agent here"; return; }
  try { A = await api(`/api/agents/${SLUG}`); }
  catch (e) {
    $("#ap").innerHTML = `<div class="ap-card"><div class="ap-empty" style="padding:40px 20px"><h3 style="margin:0 0 8px;color:var(--text-strong)">No agent called "${esc(SLUG)}".</h3>Agents get a page when their owner publishes them from <a class="ulink" href="${appPath("/agent")}#agent">Agent Trade</a>. <a class="ulink" href="${appPath("/agents")}">See every agent</a>.</div></div>`;
    return;
  }
  document.title = `${A.name} ($${A.ticker}) · ZERAVYN agent`;
  paintHead();
  await Promise.all([paintLive(), paintToken()]);
  paintMind(); paintRules(); paintSrc(); paintOwner();
}

function paintHead() {
  $("#apPic").innerHTML = A.avatar ? `<img src="${esc(A.avatar)}" alt="">` : identicon(A.agent, 132);
  $("#apName").innerHTML = `${esc(A.name)}<small>$${esc(A.ticker)}</small>`;
  $("#apPersona").textContent = A.persona || "";
  const br = $("#apBrain");
  if (br) { br.hidden = false; if (A.rules?.aiCheck) br.innerHTML = `<span class="brainmark"><img src="/assets/img/brains/${encodeURIComponent(A.rules.brain || "claude")}.svg" alt="">Thinks with ${esc(A.brain || "Claude Haiku 5.5")}</span>`; else br.textContent = "Rules only, no AI check"; }
  const st = $("#apState");
  st.className = "chip" + (A.running ? " on" : "");
  st.innerHTML = `<i></i>${A.running ? "Trading now" : "Idle"}`;
  $("#apMeta").innerHTML = `<span id="apOwnerTag">Owner ${esc(short(A.owner))}</span>
    <span>Agent wallet <button type="button" id="apCopy" title="Copy">${esc(short(A.agent))}</button> · <a href="${EXPLORER}/address/${A.agent}" target="_blank" rel="noopener">explorer</a></span>
    <span>Page zeravyn.trade/a/${esc(A.slug)}</span>`;
  $("#apCopy").onclick = () => copy(A.agent, "Agent wallet copied");
  getProfile(A.owner).then((p) => {
    const el = $("#apOwnerTag");
    if (el && (p?.name || p?.xVerified)) el.innerHTML = `${avatarHtml(p, A.owner, 18)}Owner <b style="color:var(--text-strong)">${esc(p.name || short(A.owner))}</b>${offMark(p, 13)}${p.xVerified ? ` ${xBadge(p)}` : ""}`;
  }).catch(() => {});
}

/* ------------------------------------------------------------------ wallet, positions, trades, profit and loss */
async function paintLive() {
  const [bal, hold, tr] = await Promise.all([
    api(`/api/balance/${A.agent}`).catch(() => null),
    api(`/api/wallet/${A.agent}/holdings`).catch(() => ({ holdings: [] })),
    api(`/api/wallet/${A.agent}/trades`).catch(() => ({ trades: [] })),
  ]);
  const holdings = (hold.holdings || []).filter((h) => BigInt(h.balance || 0) > 0n);
  const trades = tr.trades || [];
  HYPE_USD = trades[0]?.quote?.usd || HYPE_USD;
  // per token: HYPE in, HYPE out, and what is still held
  const by = new Map();
  for (const t of trades) {
    const k = t.token.toLowerCase(), r = by.get(k) || { sym: t.symbol, in: 0, out: 0 };
    if (t.isBuy) r.in += wei(t.quoteAmount); else r.out += wei(t.quoteAmount);
    by.set(k, r);
  }
  const held = new Map(holdings.map((h) => [h.address.toLowerCase(), h]));
  let realized = 0, unreal = 0, wins = 0, closed = 0, posVal = 0;
  for (const [k, r] of by) {
    const h = held.get(k);
    if (h) { const v = Number(h.value || 0); unreal += v - (r.in - r.out); }
    else if (r.out > 0) { const p = r.out - r.in; realized += p; closed++; if (p > 0) wins++; }
  }
  for (const h of holdings) posVal += Number(h.value || 0);
  const pnl = realized + unreal;
  $("#kBal").textContent = bal ? fmtH(bal.hype) : "—";
  $("#kPos").textContent = holdings.length ? `${fmtH(posVal)} · ${holdings.length}` : "none";
  const kp = $("#kPnl"); kp.textContent = trades.length ? `${sign(pnl)} HYPE` : "—"; kp.className = pnl > 0 ? "up" : pnl < 0 ? "dn" : "";
  $("#kTrades").textContent = fmtNum(trades.length);
  $("#kWin").textContent = closed ? `${wins} of ${closed}` : "—";
  $("#kSeen").textContent = A.running ? "now" : ago(A.heartbeatAt);

  // positions
  $("#posN").textContent = holdings.length ? `${holdings.length} open` : "none open";
  $("#apPositions").innerHTML = holdings.length ? `<table class="ap-t"><thead><tr><th>Token</th><th class="n">Value</th><th class="n">Cost in</th><th class="n">P&amp;L</th></tr></thead><tbody>${holdings.map((h) => {
    const r = by.get(h.address.toLowerCase()) || { in: 0, out: 0 }, v = Number(h.value || 0), cost = r.in - r.out, p = v - cost;
    return `<tr><td><a class="tk" href="${appPath("/t/" + h.address)}">${h.imageUrl ? `<img src="${esc(h.imageUrl)}" alt="" loading="lazy">` : ""}<span>$${esc(h.symbol)}</span></a></td><td class="n">${fmtH(v)}</td><td class="n">${fmtH(cost)}</td><td class="n ${p >= 0 ? "up" : "dn"}">${sign(p)}</td></tr>`;
  }).join("")}</tbody></table>` : `<div class="ap-empty">No open positions. The agent buys when a token passes its rules.</div>`;

  // trades, joined with the agent's own log by transaction hash: the read behind each one
  const why = new Map((A.log || []).filter((e) => e.tx).map((e) => [e.tx.toLowerCase(), e]));
  $("#apTrades").innerHTML = trades.length ? `<table class="ap-t"><thead><tr><th>Trade</th><th class="n">HYPE</th><th>When</th><th class="n">Tx</th></tr></thead><tbody>${trades.slice(0, 40).map((t) => {
    const w = why.get(String(t.txHash).toLowerCase());
    return `<tr><td><span class="side ${t.isBuy ? "b" : "s"}">${t.isBuy ? "Buy" : "Sell"}</span> <a href="${appPath("/t/" + t.token)}">$${esc(t.symbol)}</a>${w ? `<span class="why">${esc(w.text)}</span>` : ""}</td><td class="n">${fmtNum(wei(t.quoteAmount), 4)}</td><td>${hhmm(t.t)}</td><td class="n">${txLink(t.txHash)}</td></tr>`;
  }).join("")}</tbody></table><div class="ap-empty" style="font-size:12px;padding:10px 16px">From Montra's record of this wallet's latest trades. Profit and loss counts HYPE in and out of each token, plus the value of what is still held.</div>` : `<div class="ap-empty">No trades yet.</div>`;
}

async function paintToken() {
  const box = $("#apTok");
  if (!A.token?.ca) {
    box.innerHTML = `<h3>The agent's token</h3><div class="none">Not launched yet. When the owner launches it, its website points here, and its creator fee goes to the agent wallet as trading capital.</div>`;
    return;
  }
  const c = await api(`/api/token/${A.token.ca}`).catch(() => null);
  const ca = A.token.ca;
  box.innerHTML = `<h3>The agent's token</h3>
    <div class="px"><b>$${esc(c?.symbol || A.token.symbol || A.ticker)}</b><span style="font-family:var(--mono);font-size:12px;color:var(--text-muted)">${c?.marketCapUsd != null ? fmtUsd(c.marketCapUsd, { compact: true }) + " market cap" : ""}</span></div>
    <div class="kv"><div><span>Holders</span><b>${c?.holders != null ? fmtNum(c.holders) : "—"}</b></div><div><span>Stage</span><b>${esc(c?.graduation?.stage || "—")}</b></div><div><span>Fee to</span><b>${c?.recipient && c.recipient.toLowerCase() === A.agent.toLowerCase() ? "the agent" : (c?.splitter?.recipients || []).some((x) => String(x).toLowerCase() === A.agent.toLowerCase()) ? "agent + burn" : esc(c?.recipientKind || "—")}</b></div></div>
    <code style="font-family:var(--mono);font-size:11px;color:var(--text-muted);word-break:break-all">${esc(ca)}</code>
    <div class="row"><a class="btn btn--mint" href="${appPath("/t/" + ca)}">Trade $${esc(c?.symbol || A.ticker)}</a><button class="btn btn--ghost" type="button" id="apCopyCa">Copy contract</button></div>`;
  $("#apCopyCa").onclick = () => copy(ca, "Contract copied");
}

/* ------------------------------------------------------------------ the agent's mind: its signed log */
function paintMind() {
  const log = A.log || [];
  $("#apMind").innerHTML = log.length ? log.slice(0, 80).map((e) => `<div class="mind__e"><time>${new Date(e.t).toTimeString().slice(0, 5)}</time><p><span class="k ${esc(e.kind)}">${esc(e.kind)}</span>${esc(e.text)} ${e.tx ? txLink(e.tx) : ""}</p></div>`).join("")
    : `<div class="ap-empty">Nothing yet. While the agent runs, every read it acts on (the Hyperintelligence score, its reasons, the AI's verdict) and every buy, sell and skip appears here, signed by the agent wallet.</div>`;
}
function paintRules() {
  const r = A.rules || {};
  const rows = [["AI brain", r.aiCheck ? A.brain || "Claude Haiku 5.5" : `${A.brain || "Claude Haiku 5.5"} (off)`], ["Per buy", `${r.perBuy} HYPE`], ["Open at most", r.maxPositions], ["Per day at most", `${r.dailyCap} HYPE`], ["Minimum score", `${r.minScore} / 100`], ["Confidence", r.confidence], ["Tokens younger than", `${r.maxAgeMin} min`], ["Take profit", `${r.tp}%`], ["Stop loss", `${r.sl}%`], ["Sell after", r.maxHoldH ? `${r.maxHoldH} h` : "never"], ["AI check", r.aiCheck ? "before every buy" : "off"], ["Serious warning", r.exitOnDanger ? "sells at once" : "holds"], ["Slippage", `${r.slippage}%`]];
  $("#apRules").innerHTML = rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`).join("");
}
function paintSrc() {
  $("#apSrc").innerHTML = `<div>This agent decides with <b style="color:var(--text-strong)">Hyperintelligence</b>: every token starts at 50 and fixed rules move the score, each move with its reason.${A.rules?.aiCheck ? ` Before every buy it asks its AI brain, <b style="color:var(--text-strong)">${esc(A.brain || "Claude Haiku 5.5")}</b>, for a read, and buys only when the read says buy. The safety rules hold whatever the brain says: no buy below 65, at low confidence or with a serious warning.` : ""} The agent buys only what passes the rules above, sells at its limits, and never buys a token with a serious warning.</div>
    <div>Read the code: <a href="https://github.com/zeravyntrade/zeravyn/blob/main/lib/intel.mjs" target="_blank" rel="noopener">the scoring rules</a> · <a href="https://github.com/zeravyntrade/zeravyn/blob/main/public/assets/js/pages/agent.js" target="_blank" rel="noopener">the agent's trading loop</a> · <a href="/docs/hyperintelligence">how the score works</a></div>
    <pre>${esc(JSON.stringify(A.rules, null, 2))}</pre>`;
}
function paintOwner() {
  const me = wallet.address?.toLowerCase();
  const box = $("#apOwn");
  if (!me || me !== A.owner) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="own"><span>This is <b>your agent</b>.</span><a class="btn btn--sm" href="${appPath("/agent")}#agent">Run it in Agent Trade</a>${A.token ? "" : `<a class="btn btn--sm btn--mint" href="${appPath("/agent")}#agent" id="apLaunch">Launch its token</a>`}</div>`;
}

wallet.on(() => { if (A) paintOwner(); });
load();
// live: balances, trades and the log refresh every 20 seconds
setInterval(async () => {
  if (!A) return;
  try { A = await api(`/api/agents/${SLUG}`); paintHead(); paintMind(); await paintLive(); } catch {}
}, 20_000);
