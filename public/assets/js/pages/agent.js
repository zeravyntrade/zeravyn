/* ZERAVYN Hyperintelligence · Agent Trade (/agent)
   - Intel feed: every new and trending launch on Elysium, read and scored by lib/intel.mjs on the server.
   - Your agent: a wallet whose key is derived from a signature of the visitor's own wallet. The key is never stored or
     sent: it lives in this tab's memory while the page is open, and the same signature rebuilds it anywhere. The agent
     trades through Montra's LaunchRouter by the visitor's rules, signing from this browser. ZERAVYN's server never holds it. */
import { mountShell, api, wallet, openWalletModal, requireWallet, toast, copy, esc, short, fmtNum, fmtUsd, safeUrl, identicon, squarePic, $, $$, ELYSIUM } from "/assets/js/core.js";
import { scoreRing, flagChips, FLAG_LABEL } from "/assets/js/intel-ui.js";

mountShell();

const { ethers } = window;
const EXPLORER = "https://elysium.kinetiq.xyz/explorer";
const ROUTER = "0xc6E9a8E1a99023B67067B8A3605403b8d7B3A157";
const SERIOUS = ["creatorSold", "creatorHeavy", "whale", "sniped", "dead", "dumping"];
const CLAIM_MIN = ethers.parseEther("0.002"); // the agent's share must reach this before a claim is worth its gas
// a hiccup in the RPC while waiting must not turn a mined transaction into an error (a buy would go unrecorded):
// ask for the receipt again, from our own RPC, for up to two minutes
async function mined(t) {
  for (let i = 0; i < 60; i++) {
    try { const rc = await provider.getTransactionReceipt(t.hash); if (rc) return rc; } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`The transaction was sent, but no receipt came back in two minutes: ${t.hash}`);
}
const GAS_RESERVE = "0.01";            // HYPE the agent never spends on a buy: it pays for its own sells and approvals
const TICK_MS = 12_000;
const CONF = { low: 0, medium: 1, high: 2 };
const ROUTER_ABI = [
  "function quoteExactIn(tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks) key,bool zeroForOne,uint128 amountIn) returns (uint256)",
  "function swapExactIn(tuple(tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks) key,bool zeroForOne,uint128 amountIn,uint128 minAmountOut,address recipient,uint256 deadline) s) payable returns (uint256 amountOut)",
  "event Swapped(bytes32 indexed poolId,address indexed sender,address indexed recipient,bool zeroForOne,uint256 amountIn,uint256 amountOut)",
  "error TooLittleReceived(uint256 amountOut,uint256 minAmountOut)",
  "error Expired()",
  "error IncorrectValue()",
];
const ERC20 = ["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)", "function transfer(address,uint256) returns (bool)"];
const DEFAULT_RULES = { brain: "claude", perBuy: 0.05, maxPositions: 3, dailyCap: 0.3, minScore: 70, confidence: "medium", maxAgeMin: 120, tp: 50, sl: 25, maxHoldH: 12, slippage: 5, aiCheck: true, exitOnDanger: true, onlyZeravyn: false };
const MSG = (owner) => `ZERAVYN Hyperintelligence agent wallet\n\nSign this only on zeravyn.trade. This signature is the key to your agent wallet: anyone who has it controls the HYPE and tokens in that wallet.\n\nOwner: ${owner.toLowerCase()}\nVersion: 1`;
const LS = { rec: (o) => `zeravyn.agent.${o.toLowerCase()}`, rules: (a) => `zeravyn.agent.rules.${a.toLowerCase()}`, state: (a) => `zeravyn.agent.state.${a.toLowerCase()}` };

let provider = null;
// ?debug writes every step of the engine to the console
const DBG = new URLSearchParams(location.search).has("debug");
const dbg = (...a) => { if (DBG) console.log("[agent]", new Date().toISOString().slice(11, 19), ...a); };
// every call the engine makes to ZERAVYN's API gives up after 20 s, so one slow answer never stalls the agent
const apiT = (path, opts = {}) => api(path, { ...opts, signal: AbortSignal.timeout(20_000) });
const S = { agent: null, owner: null, running: false, busy: false, bal: null, rules: { ...DEFAULT_RULES }, state: null, keys: new Map(), intel: new Map(), timer: null, wake: null, quiet: {}, confirm: null };

/* ------------------------------------------------------------------ format */
const wei = (x) => (x == null ? 0 : Number(ethers.formatEther(BigInt(x))));
const fmtH = (x, dp = 4) => `${fmtNum(wei(x), dp)} HYPE`;
const fmtT = (x) => { const n = wei(x); return n >= 1e6 ? fmtNum(n / 1e6, 2) + "M" : n >= 1e3 ? fmtNum(n / 1e3, 1) + "K" : fmtNum(n, 2); };
const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`; };
const ageOf = (t) => (t ? ago(t) + " old" : "");
const tx = (h) => (h ? ` <a href="${EXPLORER}/tx/${h}" target="_blank" rel="noopener">${h.slice(0, 10)}…</a>` : "");
const pctS = (n) => (n == null || !isFinite(n) ? "—" : `${n >= 0 ? "+" : ""}${fmtNum(n, Math.abs(n) < 10 ? 1 : 0)}%`);
function friendly(e) {
  const m = e?.shortMessage || e?.reason || e?.info?.error?.message || e?.message || String(e);
  if (/insufficient funds/i.test(m)) return "Not enough HYPE in the agent for this trade and its gas.";
  if (/TooLittleReceived/i.test(m) || e?.revert?.name === "TooLittleReceived") return "The price moved past your slippage; nothing was traded.";
  if (/user rejected|denied/i.test(m)) return "You declined it in your wallet.";
  return m.replace(/\(action=.*$/, "").slice(0, 220);
}

/* ------------------------------------------------------------------ tabs */
function showTab(t) {
  if (t === "feed") try { localStorage.setItem("zeravyn.guide.read", "1"); } catch {}
  $$(".ag-tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
  $("#tabFeed").hidden = t !== "feed";
  $("#tabAgent").hidden = t !== "agent";
  history.replaceState(null, "", t === "agent" ? "#agent" : location.pathname);
  dispatchEvent(new Event("zeravyn:route"));
  if (t === "feed") loadFeed();
}
// the app's rail links here with #agent or #feed
addEventListener("hashchange", () => showTab(location.hash === "#agent" ? "agent" : "feed"));
$$(".ag-tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));

/* ------------------------------------------------------------------ feed */
let view = "score";
async function loadFeed() {
  try { paintFeed(await api(`/api/intel/feed?view=${view}`)); }
  catch (e) { $("#feed").innerHTML = `<div class="empty-f">The feed did not load (${esc(e.message)}). It retries in a few seconds.</div>`; }
}
function paintFeed(f) {
  $("#fstat").textContent = f.at ? `${f.count} tokens read · updated ${ago(f.at)} ago` : "Reading Elysium…";
  if (!f.entries.length) {
    $("#feed").innerHTML = `<div class="empty-f">${view === "zeravyn" ? 'No token launched on ZERAVYN is trading yet. <a class="ulink" href="/launch">Launch one</a>.' : "Nothing read yet. The first launches appear within a minute."}</div>`;
    return;
  }
  $("#feed").innerHTML = f.entries.map((e) => {
    const img = safeUrl(e.imageUrl);
    const nums = [["Mcap", e.mcapUsd != null ? fmtUsd(e.mcapUsd, { compact: true }) : "—"], ["1h vol", e.volume1hUsd != null ? fmtUsd(e.volume1hUsd, { compact: true }) : "—"], ["Traders 1h", e.traders1h ?? "—"], ["1h", `<span class="${e.change1h > 0 ? "up" : e.change1h < 0 ? "dn" : ""}">${pctS(e.change1h)}</span>`]];
    return `<a class="frow" href="/t/${esc(e.address)}">
      ${scoreRing(e.score, e.label, 48)}
      <div class="fid">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">${identicon(e.address, 36)}</span>`}
        <div style="min-width:0"><b>$${esc(e.symbol)}</b><span class="nm">${esc(e.name)} · ${ageOf(e.launchedAt)}${e.confidence === "low" ? " · early read" : ""}</span><div class="iflags">${flagChips(e.flags)}</div></div></div>
      <div class="fwhy">${(e.top || []).slice(0, 2).map((x) => `<div class="t-${x.tone}">${esc(x.text)}</div>`).join("") || "<div>Not traded yet.</div>"}</div>
      <div class="fnums">${nums.map(([k, v]) => `<div><small>${k}</small>${v}</div>`).join("")}</div>
    </a>`;
  }).join("");
}
$("#views").addEventListener("click", (e) => {
  const b = e.target.closest("[data-v]"); if (!b) return;
  view = b.dataset.v;
  $$("#views button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  loadFeed();
});
setInterval(() => { if (!document.hidden && !$("#tabFeed").hidden) loadFeed(); }, 20_000);

/* ------------------------------------------------------------------ agent: key, state */
const loadJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
function save() { if (S.agent) localStorage.setItem(LS.state(S.agent.address), JSON.stringify(S.state)); }
const today = () => new Date().toISOString().slice(0, 10);
function rollDay() { if (S.state.day !== today()) { S.state.day = today(); S.state.spent = "0"; } }
function addLog(kind, text, hash = null) {
  const t = Date.now();
  S.state.log.unshift({ t, kind, text, tx: hash });
  if (PUB.rec) PUB.outbox.push({ t, kind, text: plain(text).slice(0, 300), tx: hash || null });
  S.state.log = S.state.log.slice(0, 200);
  save(); paintLog();
}
// the same note at most once per 10 minutes (waiting for HYPE, daily limit…)
function note(key, text) { if ((S.quiet[key] || 0) > Date.now()) return; S.quiet[key] = Date.now() + 600_000; addLog("info", text); }

async function signFor(owner) {
  const msg = ethers.hexlify(ethers.toUtf8Bytes(MSG(owner)));
  return wallet.provider.request({ method: "personal_sign", params: [msg, owner] });
}
const keyFrom = (sig) => ethers.keccak256(ethers.concat([ethers.toUtf8Bytes("zeravyn-agent-v1:"), sig]));

async function unlock() {
  if (!wallet.address) return openWalletModal();
  const owner = wallet.address;
  const rec = loadJson(LS.rec(owner), null);
  const btn = $("#agGo"); if (btn) { btn.disabled = true; btn.textContent = "Sign in your wallet…"; }
  try {
    const sig = await signFor(owner);
    const w = new ethers.Wallet(keyFrom(sig), provider);
    if (rec?.address) {
      // the same signature must rebuild the same wallet, or the funds in the first one would be out of reach
      if (w.address.toLowerCase() !== rec.address.toLowerCase()) throw new Error("This signature made a different agent wallet than before. Use the same wallet app you created the agent with.");
    } else {
      if (btn) btn.textContent = "Sign once more to confirm…";
      const again = await signFor(owner);
      if (again.toLowerCase() !== sig.toLowerCase()) throw new Error("Your wallet signs this message differently each time, so it cannot rebuild an agent key. Use MetaMask, Rabby or another wallet that signs the same way every time.");
      localStorage.setItem(LS.rec(owner), JSON.stringify({ address: w.address, created: Date.now() }));
    }
    S.agent = w; S.owner = owner;
    loadPub();
    S.rules = { ...DEFAULT_RULES, ...loadJson(LS.rules(w.address), {}) };
    S.state = { positions: [], closed: [], cool: {}, log: [], day: today(), spent: "0", ...loadJson(LS.state(w.address), {}) };
    if (!rec?.address) addLog("info", `Agent wallet created: ${w.address}. Send it HYPE on Elysium to start.`);
    toast("Agent unlocked");
    await refreshBalance();
    paintAll();
  } catch (e) {
    toast(friendly(e), true);
    paintWallet();
  }
}
function lock(reason) {
  stop(false);
  PUB.rec = null; PUB.outbox = []; PUB.editing = false;
  S.agent = null; S.owner = null; S.state = null; S.bal = null; S.confirm = null;
  if (reason) toast(reason);
  paintAll();
}

async function refreshBalance() { if (S.agent) S.bal = await provider.getBalance(S.agent.address).catch(() => S.bal); }

/* ------------------------------------------------------------------ chain helpers */
async function poolKey(ca) {
  const lc = ca.toLowerCase();
  if (!S.keys.has(lc)) S.keys.set(lc, (await apiT(`/api/token/${lc}/quote?side=buy&amount=1000000000000000`)).key);
  return S.keys.get(lc);
}
async function quote(ca, buy, amount) {
  const router = new ethers.Contract(ROUTER, ROUTER_ABI, provider);
  return router.quoteExactIn.staticCall(await poolKey(ca), buy, amount);
}
async function intelFor(ca, maxAgeMs) {
  const lc = ca.toLowerCase(), hit = S.intel.get(lc);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.v;
  const v = await apiT(`/api/intel/${lc}`).catch(() => null);
  if (v) S.intel.set(lc, { at: Date.now(), v });
  return v;
}
const minOut = (out) => (out * BigInt(10000 - Math.round(S.rules.slippage * 100))) / 10000n;
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 300);
function swappedOut(router, rc, fallback) {
  for (const l of rc?.logs || []) { try { const ev = router.interface.parseLog(l); if (ev?.name === "Swapped") return ev.args.amountOut; } catch {} }
  return fallback;
}

/* ------------------------------------------------------------------ trading */
async function buy(e, r, per) {
  const lc = e.address.toLowerCase(), sym = e.symbol;
  dbg("buy: quoting", sym);
  const out = await quote(lc, true, per).catch(() => { throw new Error("Montra's router could not quote this token right now."); });
  dbg("buy: quote", out.toString());
  if (out === 0n) throw new Error(`The pool would give nothing for ${fmtH(per)}.`);
  const router = new ethers.Contract(ROUTER, ROUTER_ABI, S.agent);
  const tok = new ethers.Contract(e.address, ERC20, provider);
  const before = await tok.balanceOf(S.agent.address);
  const args = { key: await poolKey(lc), zeroForOne: true, amountIn: per, minAmountOut: minOut(out), recipient: S.agent.address, deadline: deadline() };
  const gas = await router.swapExactIn.estimateGas(args, { value: per });
  const t = await router.swapExactIn(args, { value: per, gasLimit: (gas * 13n) / 10n });
  addLog("info", `Buying $${esc(sym)} with ${fmtH(per)}…`, t.hash);
  const rc = await mined(t);
  if (rc?.status !== 1) throw new Error(`The buy of $${sym} reverted. Nothing was traded.`);
  const after = await tok.balanceOf(S.agent.address);
  // what the position sells for right after the buy: take profit and stop loss count from here, so the buy and sell tax alone never trigger them
  const entry = await quote(lc, false, after).catch(() => per);
  S.state.positions.push({ ca: ethers.getAddress(lc), symbol: sym, name: e.name, image: e.imageUrl || null, tokens: after.toString(), bought: (after - before).toString(), cost: per.toString(), entry: entry.toString(), value: entry.toString(), pnl: (wei(entry) / wei(per) - 1) * 100, openedAt: Date.now(), buyTx: t.hash, score: r.score, label: r.label });
  S.state.spent = (BigInt(S.state.spent) + per).toString();
  S.state.cool[lc] = Date.now() + 6 * 3600_000;
  const why = (r.reasons || []).filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 2).map((x) => x.text).join(" ");
  addLog("buy", `Bought ${fmtT(after - before)} $${esc(sym)} for ${fmtH(per)} · Hyperintelligence ${r.score}/100 (${esc(r.label)}, ${esc(r.confidence)} confidence)${why ? ` · ${esc(why)}` : ""}`, t.hash);
}

async function sell(p, why) {
  const tok = new ethers.Contract(p.ca, ERC20, S.agent);
  const amt = await tok.balanceOf(S.agent.address);
  if (amt === 0n) return close(p, { soldFor: null, reason: "no tokens left in the agent" });
  if ((await tok.allowance(S.agent.address, ROUTER)) < amt) {
    const a = await tok.approve(ROUTER, ethers.MaxUint256);
    addLog("info", `Letting Montra's router sell $${esc(p.symbol)} (once per token).`, a.hash);
    const arc = await mined(a);
    if (arc?.status !== 1) throw new Error("The approval reverted.");
  }
  const out = await quote(p.ca, false, amt);
  const router = new ethers.Contract(ROUTER, ROUTER_ABI, S.agent);
  const args = { key: await poolKey(p.ca), zeroForOne: false, amountIn: amt, minAmountOut: minOut(out), recipient: S.agent.address, deadline: deadline() };
  const gas = await router.swapExactIn.estimateGas(args);
  const t = await router.swapExactIn(args, { gasLimit: (gas * 13n) / 10n });
  addLog("info", `Selling $${esc(p.symbol)}: ${esc(why)}…`, t.hash);
  const rc = await mined(t);
  if (rc?.status !== 1) throw new Error(`The sell of $${p.symbol} reverted. Nothing was traded.`);
  const got = swappedOut(router, rc, out);
  const pnl = (wei(got) / wei(p.cost) - 1) * 100;
  close(p, { soldFor: got.toString(), reason: why, tx: t.hash, pnl });
  addLog("sell", `Sold $${esc(p.symbol)} for ${fmtH(got)} · ${pctS(pnl)} · ${esc(why)}`, t.hash);
}

function close(p, { soldFor, reason, tx: hash = null, pnl = null }) {
  S.state.positions = S.state.positions.filter((x) => x !== p);
  S.state.closed.unshift({ ...p, soldFor, reason, sellTx: hash, pnl, closedAt: Date.now() });
  S.state.closed = S.state.closed.slice(0, 100);
  save();
}

async function checkExit(p) {
  const R = S.rules;
  const held = await new ethers.Contract(p.ca, ERC20, provider).balanceOf(S.agent.address);
  if (held === 0n) { close(p, { soldFor: null, reason: "the tokens left the agent wallet" }); addLog("info", `$${esc(p.symbol)} is no longer in the agent wallet; the position is closed.`); return; }
  p.tokens = held.toString();
  const out = await quote(p.ca, false, held);
  p.value = out.toString(); p.pnl = (wei(out) / wei(p.cost) - 1) * 100; p.quotedAt = Date.now();
  const move = (wei(out) / wei(p.entry || p.cost) - 1) * 100;
  let why = null;
  if (move >= R.tp) why = `take profit: ${pctS(move)} since the buy`;
  else if (move <= -R.sl) why = `stop loss: ${pctS(move)} since the buy`;
  else if (R.maxHoldH > 0 && Date.now() - p.openedAt > R.maxHoldH * 3600_000) why = `held for ${R.maxHoldH} h`;
  else if (R.exitOnDanger) {
    const r = await intelFor(p.ca, 60_000);
    const bad = (r?.flags || []).filter((f) => SERIOUS.includes(f));
    if (bad.length) why = `warning: ${bad.map((f) => FLAG_LABEL[f]).join(", ").toLowerCase()}`;
  }
  if (why) await sell(p, why);
}

async function tryEntry() {
  const R = S.rules, st = S.state;
  const per = ethers.parseEther(String(R.perBuy)), reserve = ethers.parseEther(GAS_RESERVE);
  if (S.bal == null || S.bal < per + reserve) return note("fund", `Waiting for HYPE: the agent has ${fmtH(S.bal || 0n)}; each buy needs ${R.perBuy} HYPE plus ${GAS_RESERVE} kept for gas.`);
  if (BigInt(st.spent) + per > ethers.parseEther(String(R.dailyCap))) return note("cap", `Daily limit reached: ${fmtH(st.spent)} of ${R.dailyCap} HYPE spent today. It resumes at 00:00 UTC.`);
  const feed = await apiT(`/api/intel/feed?view=${R.onlyZeravyn ? "zeravyn" : "score"}`);
  const held = new Set(st.positions.map((p) => p.ca.toLowerCase()));
  // never its own token: the agent trades the market, it does not buy what its creator fee comes from
  const own = String(PUB.rec?.token?.ca || "").toLowerCase();
  const now = Date.now();
  const c = feed.entries.find((e) => e.score >= R.minScore && CONF[e.confidence] >= CONF[R.confidence]
    && (!e.launchedAt || (now - e.launchedAt) / 60_000 <= R.maxAgeMin) && !held.has(e.address.toLowerCase()) && e.address.toLowerCase() !== own
    && !((st.cool[e.address.toLowerCase()] || 0) > now) && !e.flags.some((f) => SERIOUS.includes(f)) && (!R.onlyZeravyn || e.zeravyn));
  dbg("candidate", c ? `${c.symbol} ${c.score}` : "none", "of", feed.entries.length);
  if (!c) return;
  const lc = c.address.toLowerCase();
  // the feed can be a few minutes old: read the token again before spending anything
  const r = await intelFor(lc, 0);
  if (!r || r.score < R.minScore || CONF[r.confidence] < CONF[R.confidence] || r.flags.some((f) => SERIOUS.includes(f))) {
    st.cool[lc] = now + 15 * 60_000;
    return addLog("skip", `$${esc(c.symbol)}: a fresh read gives ${r ? `${r.score} (${esc(r.label)})` : "nothing"}, which no longer meets your rules.`);
  }
  if (R.aiCheck) {
    const ai = await apiT(`/api/intel/${lc}/ai?brain=${encodeURIComponent(R.brain || "claude")}`);
    const who = ai.ai ? esc(ai.answeredBy || ai.brainLabel || "the AI") : "the score alone (the AI is resting)";
    if (ai.verdict !== "buy") { st.cool[lc] = now + 30 * 60_000; return addLog("skip", `$${esc(c.symbol)} scored ${r.score}, but ${who} says ${esc(ai.verdict)}${ai.why ? `: ${esc(ai.why)}` : "."}`); }
    addLog("info", `$${esc(c.symbol)}: ${who} says buy${ai.why ? `: ${esc(ai.why)}` : "."}`);
  }
  try { await buy(c, r, per); }
  catch (e) { st.cool[lc] = now + 10 * 60_000; addLog("error", `$${esc(c.symbol)}: ${esc(friendly(e))} It moves on to the next token.`); }
}

async function tick() {
  if (!S.running || S.busy || !S.agent) { dbg("tick skipped:", S.busy ? "a trade is in progress" : "stopped"); return; }
  S.busy = true;
  dbg("tick start");
  try {
    rollDay();
    await refreshBalance();
    for (const p of [...S.state.positions]) {
      try { await checkExit(p); } catch (e) { note("x" + p.ca, `$${esc(p.symbol)}: ${esc(friendly(e))} It tries again.`); }
    }
    await refreshBalance();
    if (S.state.positions.length < S.rules.maxPositions) await tryEntry();
    await claimTokenFees().catch((e) => note("claim", `Creator fees: ${esc(friendly(e))}`));
    await refreshBalance();
  } catch (e) { note("tick", esc(friendly(e))); }
  finally { S.busy = false; dbg("tick end"); save(); paintWallet(); paintPositions(); }
}
/* one tab drives the agent: a Web Lock held while it runs, so a second tab can neither start it nor trade beside it */
const RUN_LOCK = (a) => `zeravyn.agent.run.${a.toLowerCase()}`;
const ELSEWHERE = "This agent is running in another tab. Use that tab, or stop it there first.";
let releaseRun = null;
const takeRunLock = (a) => !navigator.locks ? Promise.resolve(true) : new Promise((res) => {
  navigator.locks.request(RUN_LOCK(a), { ifAvailable: true }, (l) => { if (!l) return res(false); res(true); return new Promise((r) => { releaseRun = r; }); });
});
async function runningElsewhere() {
  if (S.running || !S.agent || !navigator.locks?.query) return false;
  try { return (await navigator.locks.query()).held.some((l) => l.name === RUN_LOCK(S.agent.address)); } catch { return false; }
}
// a tab that is not running follows the one that is: its positions, log and rules update when another tab saves them
addEventListener("storage", (e) => {
  if (!S.agent || S.running || !e.newValue) return;
  try {
    if (e.key === LS.state(S.agent.address)) { S.state = { ...S.state, ...JSON.parse(e.newValue) }; paintWallet(); paintPositions(); paintLog(); }
    else if (e.key === LS.rules(S.agent.address)) { S.rules = { ...DEFAULT_RULES, ...JSON.parse(e.newValue) }; if (!$("#rules")?.contains(document.activeElement)) paintRules(); }
  } catch {}
});
async function start() {
  if (!S.agent || S.running || S.starting) return;
  S.starting = true;
  const got = await takeRunLock(S.agent.address).finally(() => { S.starting = false; });
  if (!got) return toast(ELSEWHERE, true);
  if (!S.agent) { releaseRun?.(); releaseRun = null; return; }
  S.running = true;
  const brain = (BRAINS.find((b) => b.id === S.rules.brain) || BRAINS[0]).label;
  addLog("info", `Agent on: ${S.rules.perBuy} HYPE per buy, score ${S.rules.minScore}+, take profit ${S.rules.tp}%, stop loss ${S.rules.sl}%${S.rules.aiCheck ? `, thinking with ${brain} before every buy` : ", Hyperintelligence rules only"}.`);
  try { S.wake = await navigator.wakeLock?.request("screen"); } catch {}
  clearInterval(S.timer);
  S.timer = setInterval(tick, TICK_MS);
  paintWallet();
  tick();
}
function stop(log = true) {
  if (!S.running) return;
  S.running = false;
  clearInterval(S.timer); S.timer = null;
  releaseRun?.(); releaseRun = null;
  try { S.wake?.release(); } catch {}
  if (log && S.state) addLog("info", "Agent off. Open positions stay in the agent wallet.");
  paintWallet();
  // the public page hears "stopped" first; then, with another wallet connected, the agent locks
  const sent = flushLog(true);
  if (log && ownerAway()) sent.finally(() => { if (!S.running && ownerAway()) lock("The agent stopped while another wallet is connected, so it locked itself."); });
}
// one action at a time with the engine: wait for the current tick, then run
async function manual(fn) {
  if (await runningElsewhere()) return toast(ELSEWHERE, true);
  if (S.busy) toast("The agent is finishing a trade; yours runs right after it.");
  while (S.busy) await new Promise((r) => setTimeout(r, 300));
  S.busy = true;
  try { await fn(); } catch (e) { addLog("error", esc(friendly(e))); toast(friendly(e), true); }
  finally { S.busy = false; await refreshBalance(); save(); paintAll(); }
}

/* ------------------------------------------------------------------ paint */
function kpis() {
  const st = S.state;
  const inPos = st.positions.reduce((t, p) => t + BigInt(p.value || p.cost), 0n);
  const unreal = st.positions.reduce((t, p) => t + (wei(p.value || p.cost) - wei(p.cost)), 0);
  const real = st.closed.reduce((t, p) => t + (p.soldFor != null ? wei(p.soldFor) - wei(p.cost) : 0), 0);
  const pnl = unreal + real;
  return `<div class="kpis">
    <div><small>HYPE in agent</small><b>${S.bal != null ? fmtH(S.bal) : "—"}</b><em>${GAS_RESERVE} kept for gas</em></div>
    <div><small>In positions</small><b>${fmtH(inPos)}</b><em>${st.positions.length} open</em></div>
    <div><small>Profit and loss</small><b class="${pnl > 0 ? "up" : pnl < 0 ? "dn" : ""}">${pnl >= 0 ? "+" : ""}${fmtNum(pnl, 4)} HYPE</b><em>${st.closed.filter((p) => p.soldFor != null).length} closed trades</em></div>
    <div><small>Spent today</small><b>${fmtH(st.spent, 3)}</b><em>of ${S.rules.dailyCap} HYPE</em></div></div>`;
}
function paintWallet() {
  const box = $("#agWallet");
  $("#agState").textContent = S.agent ? (S.running ? "running" : "unlocked") : "locked";
  if (!wallet.address) {
    box.innerHTML = `<p>Connect your wallet to create your agent, or to unlock the one you already have.</p><div class="row"><button class="btn btn--mint" type="button" id="agConnect">Connect wallet</button></div>`;
    $("#agConnect").onclick = openWalletModal;
    return;
  }
  if (!S.agent) {
    const rec = loadJson(LS.rec(wallet.address), null);
    box.innerHTML = rec?.address
      ? `<p>Your agent wallet <span class="addr">${esc(rec.address)}</span> is locked. Sign the same message as before to unlock it: free, no transaction.</p><div class="row"><button class="btn btn--mint" type="button" id="agGo">Unlock agent</button></div>`
      : `<p>Create an agent wallet that trades for you by your rules. Your wallet signs a message twice (free, no transaction): the signature becomes the agent's key, made in this browser and never stored. Signing the same message again rebuilds the same agent on any device.</p><div class="row"><button class="btn btn--mint" type="button" id="agGo">Create agent wallet</button></div>`;
    $("#agGo").onclick = unlock;
    return;
  }
  const a = S.agent.address;
  const c = S.confirm;
  // the box repaints on every balance and state change: keep what was typed in the amount field, and its focus
  const was = $("#agAmt"), typed = was?.value || "", focused = !!was && document.activeElement === was;
  box.innerHTML = `
    <div class="row" style="justify-content:space-between"><div style="min-width:0"><small class="fstat">Agent wallet · owned by ${esc(short(S.owner))}</small><div class="addr">${esc(a)}</div></div>
      <div class="row"><button class="btn btn--sm btn--ghost" type="button" id="agCopy">Copy</button><a class="btn btn--sm btn--ghost" href="${EXPLORER}/address/${a}" target="_blank" rel="noopener">Explorer</a></div></div>
    ${kpis()}
    <div class="row" style="justify-content:space-between">
      <span class="status${S.running ? " on" : ""}"><i></i>${S.running ? `Running${S.away ? ` for ${esc(short(S.owner))} · another wallet is connected` : ""} · checks every ${TICK_MS / 1000} s while this page is open` : "Stopped"}</span>
      <div class="row">${S.running ? `<button class="btn btn--sm" type="button" id="agStop">Stop agent</button>` : `<button class="btn btn--sm btn--mint" type="button" id="agStart">Start agent</button>`}</div>
    </div>
    <div class="topup"><div class="input"><input id="agAmt" inputmode="decimal" placeholder="0.1" autocomplete="off"><span class="unit">HYPE</span></div><button class="btn btn--sm" type="button" id="agFund">Send from my wallet</button></div>
    <div class="row">
      <button class="btn btn--sm btn--ghost" type="button" id="agSellAll"${S.state.positions.length ? "" : " disabled"}>${c === "sellAll" ? "Tap again: sell every position" : "Sell everything"}</button>
      <button class="btn btn--sm btn--ghost" type="button" id="agWithdraw">${c === "withdraw" ? `Tap again: send ${S.bal != null ? fmtH(S.bal) : "the HYPE"} to ${esc(short(S.owner))}` : "Withdraw HYPE to my wallet"}</button>
      <button class="btn btn--sm btn--ghost" type="button" id="agLock">Lock</button>
    </div>`;
  const amt = $("#agAmt");
  if (typed) amt.value = typed;
  if (focused) { amt.focus(); amt.setSelectionRange(amt.value.length, amt.value.length); }
  $("#agCopy").onclick = () => copy(a, "Agent address copied");
  $("#agStart")?.addEventListener("click", start);
  $("#agStop")?.addEventListener("click", () => stop());
  $("#agLock").onclick = () => lock("Agent locked. Sign again to unlock it.");
  $("#agFund").onclick = () => fund();
  const twice = (k, fn) => () => { if (S.confirm !== k) { S.confirm = k; paintWallet(); setTimeout(() => { if (S.confirm === k) { S.confirm = null; paintWallet(); } }, 6000); return; } S.confirm = null; fn(); };
  $("#agSellAll").onclick = twice("sellAll", () => manual(async () => { for (const p of [...S.state.positions]) if (S.state.positions.includes(p)) await sell(p, "sold by you"); }));
  $("#agWithdraw").onclick = twice("withdraw", () => manual(withdraw));
}
function paintPositions() {
  const box = $("#agPos");
  if (!S.agent) { box.innerHTML = `<div class="empty-f">Unlock your agent to see its positions.</div>`; $("#posN").textContent = ""; return; }
  const ps = S.state.positions;
  $("#posN").textContent = `${ps.length} open · ${S.state.closed.length} closed`;
  const closed = S.state.closed.slice(0, 8);
  if (!ps.length && !closed.length) { box.innerHTML = `<div class="empty-f">No trades yet. Start the agent and it buys the first token that meets your rules.</div>`; return; }
  box.innerHTML = `<table class="tbl"><thead><tr><th>Token</th><th>Cost</th><th>Value now</th><th>P&amp;L</th><th>Held</th><th></th></tr></thead><tbody>
    ${ps.map((p, i) => `<tr><td><a href="/t/${esc(p.ca)}">$${esc(p.symbol)}</a></td><td>${fmtH(p.cost)}</td><td>${fmtH(p.value || p.cost)}</td><td class="${p.pnl > 0 ? "up" : p.pnl < 0 ? "dn" : ""}">${pctS(p.pnl)}</td><td>${ago(p.openedAt)}</td>
      <td><div class="act"><button type="button" data-sell="${i}">Sell</button><button type="button" data-send="${i}">Send to my wallet</button></div></td></tr>`).join("")}
    ${closed.map((p) => `<tr style="opacity:.62"><td><a href="/t/${esc(p.ca)}">$${esc(p.symbol)}</a></td><td>${fmtH(p.cost)}</td><td>${p.soldFor != null ? fmtH(p.soldFor) : "—"}</td><td class="${p.pnl > 0 ? "up" : p.pnl < 0 ? "dn" : ""}">${pctS(p.pnl)}</td><td>closed ${ago(p.closedAt)} ago</td><td style="white-space:normal;max-width:220px">${esc(p.reason || "")}</td></tr>`).join("")}
  </tbody></table>`;
  const still = (p) => S.state.positions.includes(p);
  $$("[data-sell]", box).forEach((b) => (b.onclick = () => { const p = S.state.positions[+b.dataset.sell]; if (p) manual(() => (still(p) ? sell(p, "sold by you") : toast("That position is already closed."))); }));
  $$("[data-send]", box).forEach((b) => (b.onclick = () => { const p = S.state.positions[+b.dataset.send]; if (p) manual(() => (still(p) ? sendTokens(p) : toast("That position is already closed."))); }));
}
function paintLog() {
  const box = $("#agLog");
  if (!S.agent) { box.innerHTML = ""; return; }
  box.innerHTML = S.state.log.length ? S.state.log.map((l) => `<div><time>${new Date(l.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}</time><span class="${l.kind}">${l.text}${tx(l.tx)}</span></div>`).join("") : `<div><time></time><span class="skip">Nothing yet.</span></div>`;
}
const FIELDS = [
  ["perBuy", "HYPE per buy", "0.001", "25", "The agent spends this on each token it buys."],
  ["maxPositions", "Open positions at most", "1", "10", ""],
  ["dailyCap", "HYPE to spend per day at most", "0.001", "250", "Counted in UTC days."],
  ["minScore", "Minimum score", "40", "95", "Hyperintelligence score out of 100."],
  ["maxAgeMin", "Only tokens younger than (minutes)", "1", "10080", ""],
  ["tp", "Take profit (%)", "5", "1000", ""],
  ["sl", "Stop loss (%)", "5", "90", "Take profit and stop loss count from what a position sells for right after its buy, so the tax alone never triggers them."],
  ["maxHoldH", "Sell after (hours, 0 = never)", "0", "720", ""],
  ["slippage", "Slippage (%)", "1", "20", "New tokens move fast: 3 to 8% is usual."],
];
function paintRules() {
  const f = $("#rules");
  if (!S.agent) { f.innerHTML = `<p class="hint" style="margin:0">Unlock your agent to set its rules. They are saved in this browser for this agent.</p>`; $("#rulesSaved").textContent = ""; return; }
  const R = S.rules;
  const inp = ([k, label, min, max, hint]) => `<div class="field"><label for="r_${k}">${label}</label><div class="input"><input id="r_${k}" name="${k}" inputmode="decimal" value="${esc(R[k])}" data-min="${min}" data-max="${max}"></div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
  f.innerHTML = `
    <div class="field"><label>AI brain</label><div class="bpick" role="radiogroup" aria-label="AI brain">${BRAINS.map((x) => `<label class="bpick__o"><input type="radio" name="brain" value="${esc(x.id)}"${(R.brain || "claude") === x.id ? " checked" : ""}><img src="/assets/img/brains/${esc(x.id)}.svg" alt="" width="22" height="22"><span><b>${esc(x.label)}</b><small>${esc(x.maker)}</small></span></label>`).join("")}</div><p class="hint">The model that writes the AI read before each buy. ZERAVYN pays for it. The score and the safety rules are the same for every brain.</p></div>
    <label class="check"><input type="checkbox" name="aiCheck"${R.aiCheck ? " checked" : ""}> Ask the AI brain before every buy</label>
    <div class="two">${inp(FIELDS[0])}${inp(FIELDS[1])}</div>
    ${inp(FIELDS[2])}
    <div class="two">${inp(FIELDS[3])}<div class="field"><label for="r_conf">Confidence at least</label><div class="input"><select id="r_conf" name="confidence">${["medium", "high", "low"].map((c) => `<option value="${c}"${R.confidence === c ? " selected" : ""}>${c === "low" ? "low (early reads)" : c}</option>`).join("")}</select></div></div></div>
    ${inp(FIELDS[4])}
    <div class="two">${inp(FIELDS[5])}${inp(FIELDS[6])}</div>
    <div class="two">${inp(FIELDS[7])}${inp(FIELDS[8])}</div>
    <label class="check"><input type="checkbox" name="exitOnDanger"${R.exitOnDanger ? " checked" : ""}> Sell when a serious warning appears</label>
    <label class="check"><input type="checkbox" name="onlyZeravyn"${R.onlyZeravyn ? " checked" : ""}> Only tokens launched on ZERAVYN</label>
    <p class="hint hint--err" id="rulesErr" hidden></p>
    <button class="btn btn--mint" type="submit">Save rules</button>`;
}
$("#rules").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!S.agent) return;
  const f = e.currentTarget, next = { ...S.rules }, errs = [];
  for (const [k, label] of FIELDS) {
    const el = f.elements[k], v = Number(String(el.value).replace(",", "."));
    if (!isFinite(v) || v < Number(el.dataset.min) || v > Number(el.dataset.max)) errs.push(`${label}: between ${el.dataset.min} and ${el.dataset.max}.`);
    else next[k] = ["maxPositions", "minScore", "maxAgeMin", "maxHoldH"].includes(k) ? Math.round(v) : v;
  }
  if (next.dailyCap < next.perBuy) errs.push("The daily limit must be at least one buy.");
  next.confidence = f.elements.confidence.value;
  next.brain = BRAIN_IDS.includes(f.elements.brain?.value) ? f.elements.brain.value : "claude";
  for (const k of ["aiCheck", "exitOnDanger", "onlyZeravyn"]) next[k] = f.elements[k].checked;
  const err = $("#rulesErr");
  if (errs.length) { err.hidden = false; err.textContent = errs.join(" "); err.scrollIntoView({ block: "center", behavior: "smooth" }); toast("Rules not saved: check the field in red", true); return; }
  err.hidden = true;
  S.rules = next;
  localStorage.setItem(LS.rules(S.agent.address), JSON.stringify(next));
  // the confirmation shows where the member is looking: on the button itself, in a toast, and in the card header
  $("#rulesSaved").textContent = "saved";
  const sb = f.querySelector('button[type="submit"]');
  if (sb) { sb.textContent = "Rules saved"; sb.classList.add("is-saved"); clearTimeout(sb._t); sb._t = setTimeout(() => { sb.textContent = "Save rules"; sb.classList.remove("is-saved"); }, 2600); }
  toast(`Rules saved: ${next.perBuy} HYPE per buy, score ${next.minScore}+`);
  setTimeout(() => ($("#rulesSaved").textContent = ""), 2600);
  addLog("info", `Rules saved: ${next.perBuy} HYPE per buy, at most ${next.maxPositions} open, ${next.dailyCap} HYPE a day, score ${next.minScore}+ (${next.confidence} confidence), take profit ${next.tp}%, stop loss ${next.sl}%.`);
  paintWallet();
});
function paintAll() { paintWallet(); paintPositions(); paintLog(); paintRules(); paintPub(); }

/* ------------------------------------------------------------------ money in and out */
async function fund() {
  const v = String($("#agAmt").value || "").replace(",", ".").trim();
  if (!(Number(v) > 0)) return toast("Enter how much HYPE to send to the agent.", true);
  try {
    await requireWallet();
    const signer = await new ethers.BrowserProvider(wallet.provider).getSigner();
    const t = await signer.sendTransaction({ to: S.agent.address, value: ethers.parseEther(v) });
    addLog("info", `Sending ${esc(v)} HYPE from your wallet to the agent…`, t.hash);
    const rc = await mined(t);
    if (rc?.status !== 1) throw new Error("The transfer reverted.");
    addLog("info", `${esc(v)} HYPE arrived in the agent wallet.`, t.hash);
    $("#agAmt").value = "";
    await refreshBalance(); paintWallet();
  } catch (e) { toast(friendly(e), true); }
}
async function withdraw() {
  const bal = await provider.getBalance(S.agent.address);
  const fee = await provider.getFeeData();
  const maxFee = fee.maxFeePerGas ?? fee.gasPrice;
  const value = bal - 21000n * maxFee;
  if (value <= 0n) throw new Error("The agent has no HYPE to send beyond the gas for the transfer.");
  const opts = fee.maxFeePerGas != null ? { maxFeePerGas: maxFee, maxPriorityFeePerGas: fee.maxPriorityFeePerGas ?? 0n } : { gasPrice: maxFee };
  const t = await S.agent.sendTransaction({ to: S.owner, value, gasLimit: 21000n, ...opts });
  addLog("info", `Sending ${fmtH(value)} back to your wallet…`, t.hash);
  const rc = await mined(t);
  if (rc?.status !== 1) throw new Error("The transfer reverted.");
  addLog("info", `${fmtH(value)} is back in ${esc(short(S.owner))}.`, t.hash);
}
async function sendTokens(p) {
  const tok = new ethers.Contract(p.ca, ERC20, S.agent);
  const amt = await tok.balanceOf(S.agent.address);
  if (amt > 0n) {
    const t = await tok.transfer(S.owner, amt);
    addLog("info", `Sending ${fmtT(amt)} $${esc(p.symbol)} to your wallet…`, t.hash);
    const rc = await mined(t);
    if (rc?.status !== 1) throw new Error("The transfer reverted.");
  }
  close(p, { soldFor: null, reason: "sent to your wallet" });
  addLog("info", `$${esc(p.symbol)} is in your wallet now; the agent no longer tracks it.`);
}

/* ------------------------------------------------------------------ publish: a public page, a signed log, its own token */
// The page lives at zeravyn.trade/a/<slug>. Publishing signs the same text twice: once with your wallet, once with the
// agent wallet (lib/agents.mjs checks both). The log the page shows is signed by the agent wallet before it is sent.
const HOOK = "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC", LENS = "0xb4c202910C40C3A83F6C55683460790AaEc487d4";
const PUB = { rec: null, outbox: [], editing: false, pic: undefined, lastBeat: 0, lastClaim: 0, busy: false };
const plain = (h) => { const d = document.createElement("div"); d.innerHTML = String(h); return d.textContent.replace(/\s+/g, " ").trim(); };
const slugOf = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
const hex = (u8) => [...new Uint8Array(u8)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (data) => hex(await crypto.subtle.digest("SHA-256", typeof data === "string" ? new TextEncoder().encode(data) : data));
const RULE_KEYS = ["perBuy", "maxPositions", "dailyCap", "minScore", "maxAgeMin", "tp", "sl", "maxHoldH", "slippage"];
// the brains ZERAVYN pays for (lib/brains.mjs); the list comes from /api/brains
let BRAINS = [{ id: "claude", label: "Claude Haiku 5.5", maker: "Anthropic" }, { id: "gpt", label: "GPT-6 Luna", maker: "OpenAI" }, { id: "deepseek", label: "DeepSeek V4.1 Flash", maker: "DeepSeek" }, { id: "gemini", label: "Gemini 3.8 Flash", maker: "Google" }, { id: "llama", label: "Llama 4 Maverick", maker: "Meta" }];
let BRAIN_IDS = BRAINS.map((b) => b.id);
api("/api/brains").then((r) => { if (r?.brains?.length) { BRAINS = r.brains; BRAIN_IDS = BRAINS.map((b) => b.id); paintRules(); } }).catch(() => {});
function canonRules(r) {
  const out = {};
  for (const k of RULE_KEYS) out[k] = Number(r[k]);
  out.confidence = ["low", "medium", "high"].includes(r.confidence) ? r.confidence : "medium";
  for (const k of ["aiCheck", "exitOnDanger", "onlyZeravyn"]) out[k] = !!r[k];
  out.brain = BRAIN_IDS.includes(r.brain) ? r.brain : "claude";
  return out;
}
const agentMsg = (o) => `ZERAVYN agent\nOwner: ${o.owner}\nAgent wallet: ${o.agent}\nName: ${o.name}\nTicker: ${o.ticker}\nPage: zeravyn.trade/a/${o.slug}\nPersona SHA-256: ${o.personaHash}\nRules SHA-256: ${o.rulesHash}\nPicture SHA-256: ${o.picHash}\nIssued: ${o.issued}`;
const logMsg = (o) => `ZERAVYN agent log\nAgent wallet: ${o.agent}\nRunning: ${o.running ? "yes" : "no"}\nEntries SHA-256: ${o.entriesHash}\nIssued: ${o.issued}`;

async function loadPub() {
  if (!S.owner) return;
  try { const r = await api(`/api/agents/by-owner/${S.owner}`); PUB.rec = r.agent && r.agent.agent.toLowerCase() === S.agent?.address.toLowerCase() ? r.agent : null; }
  catch { PUB.rec = null; }
  paintPub();
}
function paintPub() {
  const box = $("#agPub");
  if (!box) return;
  if (!S.agent) { $("#pubState").textContent = "a public page and its own token"; box.innerHTML = `<p class="pub-note">Unlock your agent to publish it: a live public page at zeravyn.trade/a/&lt;name&gt; with every trade and the Hyperintelligence read behind it, and a token you can launch for it.</p>`; return; }
  const r = PUB.rec;
  if (r && !PUB.editing) {
    $("#pubState").textContent = r.token ? "published · token live" : "published";
    box.innerHTML = `<div class="pub-me"><span class="pic">${r.avatar ? `<img src="${esc(r.avatar)}" alt="">` : identicon(r.agent, 72)}</span>
        <div><h4>${esc(r.name)}<small>$${esc(r.ticker)}</small></h4><p>${esc(r.persona || "")}</p></div></div>
      <div class="row"><a class="btn btn--sm btn--mint" href="/app/a/${esc(r.slug)}">Open its page</a>
        ${r.token ? `<a class="btn btn--sm" href="/app/t/${esc(r.token.ca)}">Trade $${esc(r.token.symbol || r.ticker)}</a>` : `<button class="btn btn--sm" type="button" id="pubLaunch">Launch its token</button>`}
        <button class="btn btn--sm btn--ghost" type="button" id="pubEdit">Edit</button></div>
      <p class="pub-note">${r.token ? `The token's creator fee goes to this agent wallet; while the agent runs it collects it as trading capital.` : `Launching opens the launchpad with the agent's name, ticker and picture filled in. The token's website is the agent's page, and its creator fee goes to the agent wallet. You still review and sign it yourself.`} The page shows what the agent does while this tab runs it, signed by the agent wallet.</p>`;
    $("#pubEdit").onclick = () => { PUB.editing = true; PUB.pic = undefined; paintPub(); };
    $("#pubLaunch")?.addEventListener("click", launchToken);
    return;
  }
  $("#pubState").textContent = r ? "editing" : "a public page and its own token";
  const v = r || { name: "", ticker: "", persona: "" };
  const picHtml = PUB.pic ? `<img src="${esc(PUB.pic)}" alt="">` : r?.avatar && PUB.pic === undefined ? `<img src="${esc(r.avatar)}" alt="">` : identicon(S.agent.address, 56);
  box.innerHTML = `<form class="pub-f" id="pubForm">
      <div class="two"><div><label for="pubName">Name</label><input id="pubName" maxlength="24" value="${esc(v.name)}" placeholder="VAELYN" ${r?.token ? "disabled" : ""}></div>
        <div><label for="pubTicker">Ticker</label><input id="pubTicker" maxlength="10" value="${esc(v.ticker)}" placeholder="VAELYN"></div></div>
      <div><label for="pubPersona">Persona · one line</label><textarea id="pubPersona" maxlength="200" placeholder="The keeper: buys only the cleanest reads and never chases.">${esc(v.persona)}</textarea></div>
      <div class="pub-pic"><span class="pic" id="pubPicView">${picHtml}</span><div><input type="file" id="pubPic" accept="image/png,image/jpeg,image/webp" hidden><button class="btn btn--sm btn--ghost" type="button" id="pubPicBtn">Upload picture</button><p class="pub-note">PNG, JPEG or WebP, cropped to a square.</p></div></div>
      <p class="pub-note">Its page: <b style="color:var(--text-strong)" id="pubSlug">zeravyn.trade/a/${esc(slugOf(v.name) || "…")}</b>. Publishing asks your wallet for a signature (free, no transaction) and the agent signs the same text. The rules on the right are published with it.</p>
      <p class="pub-err" id="pubErr" hidden></p>
      <div class="row"><button class="btn btn--mint" type="submit" id="pubGo">${r ? "Save changes" : "Publish agent"}</button>${r ? `<button class="btn btn--ghost" type="button" id="pubCancel">Cancel</button>` : ""}</div>
    </form>`;
  $("#pubName").oninput = (e) => { $("#pubSlug").textContent = "zeravyn.trade/a/" + (slugOf(e.target.value) || "…"); if (!$("#pubTicker").dataset.touched) $("#pubTicker").value = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10); };
  $("#pubTicker").oninput = (e) => { e.target.dataset.touched = "1"; e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10); };
  $("#pubPicBtn").onclick = () => $("#pubPic").click();
  $("#pubPic").onchange = async (e) => { const f = e.target.files?.[0]; if (!f) return; try { PUB.pic = await squarePic(f); $("#pubPicView").innerHTML = `<img src="${PUB.pic}" alt="">`; } catch (err) { toast(err.message, true); } };
  $("#pubCancel")?.addEventListener("click", () => { PUB.editing = false; paintPub(); });
  $("#pubForm").onsubmit = (e) => { e.preventDefault(); publish(); };
}
async function publish() {
  const err = $("#pubErr"), go = $("#pubGo");
  const show = (m) => { err.hidden = false; err.textContent = m; };
  err.hidden = true;
  const r = PUB.rec;
  const name = (r?.token ? r.name : $("#pubName").value).trim().replace(/\s+/g, " "), ticker = $("#pubTicker").value.trim(), persona = $("#pubPersona").value.trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/.test(name)) return show("A name is 2 to 24 letters, numbers, spaces, dots, dashes or underscores.");
  if (!/^[A-Z0-9]{2,10}$/.test(ticker)) return show("A ticker is 2 to 10 capital letters or numbers.");
  const slug = slugOf(name);
  const owner = S.owner.toLowerCase(), agent = S.agent.address.toLowerCase();
  const rules = canonRules(S.rules);
  let picture = null, picHash = "none";
  if (PUB.pic) { picture = PUB.pic; const b64 = PUB.pic.split(",")[1]; picHash = await sha(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); }
  else if (PUB.pic === undefined && r?.avatar) { picture = "keep"; picHash = r.picHash || "none"; }
  const issued = new Date().toISOString();
  const msg = agentMsg({ owner, agent, name, ticker, slug, personaHash: await sha(persona), rulesHash: await sha(JSON.stringify(rules)), picHash, issued });
  go.disabled = true; go.textContent = "Sign in your wallet…";
  try {
    const ownerSig = await wallet.provider.request({ method: "personal_sign", params: [ethers.hexlify(ethers.toUtf8Bytes(msg)), S.owner] });
    const agentSig = await S.agent.signMessage(msg);
    go.textContent = "Publishing…";
    PUB.rec = await api("/api/agents", { method: "POST", body: JSON.stringify({ owner, agent, name, ticker, persona, rules, picture, issued, ownerSig, agentSig }) });
    PUB.editing = false; PUB.pic = undefined;
    toast(`Published: zeravyn.trade/a/${PUB.rec.slug}`);
    addLog("info", `Published as ${esc(PUB.rec.name)} ($${esc(PUB.rec.ticker)}): zeravyn.trade/a/${esc(PUB.rec.slug)}`);
    paintPub(); flushLog(true);
  } catch (e) { show(friendly(e)); go.disabled = false; go.textContent = r ? "Save changes" : "Publish agent"; }
}
// the launchpad opens with the agent filled in: its page as the website, its wallet as the fee recipient
async function launchToken() {
  const r = PUB.rec;
  if (!r) return;
  let image = null;
  if (r.avatar) {
    try {
      const b = await fetch(r.avatar).then((x) => x.blob());
      image = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); });
    } catch {}
  }
  const page = `https://zeravyn.trade/a/${r.slug}`;
  const handoff = {
    name: r.name, symbol: r.ticker,
    description: `${r.persona ? r.persona + " " : ""}${r.name} is a ZERAVYN agent: it trades Elysium with Hyperintelligence by published rules, and every trade, with the read behind it, is on its page: zeravyn.trade/a/${r.slug}. The creator fee goes to the agent wallet as trading capital.`.slice(0, 2000),
    website: page, siteLink: false, feeRoute: "address", feeTo: S.agent.address,
    ...(image ? { image, imageName: `${r.slug}.png` } : {}), agentSlug: r.slug,
  };
  localStorage.setItem("zeravyn.handoff", JSON.stringify(handoff));
  if (S.running) toast("The agent keeps running in this tab only: the launchpad opens in a new tab.");
  window.open("/app/launch", S.running ? "_blank" : "_self");
}
// the signed log: new lines every 15 seconds, and a heartbeat every minute while the agent runs
async function flushLog(force = false) {
  // the record and the key are taken now: a lock right after this call clears both, and the last entries still go out
  const r = PUB.rec, ag = S.agent, running = S.running;
  if (!r || !ag || PUB.busy) return;
  const beatDue = Date.now() - PUB.lastBeat > 60_000;
  if (!PUB.outbox.length && !force && !(S.running && beatDue)) return;
  PUB.busy = true;
  const entries = PUB.outbox.splice(0, 40);
  try {
    const issued = new Date().toISOString();
    const msg = logMsg({ agent: ag.address.toLowerCase(), entriesHash: await sha(JSON.stringify(entries)), running, issued });
    const signature = await ag.signMessage(msg);
    await api(`/api/agents/${r.slug}/log`, { method: "POST", body: JSON.stringify({ entries, running, issued, signature }) });
    PUB.lastBeat = Date.now();
  } catch (e) {
    if (!/400|older|too old|not signed/i.test(String(e?.message))) PUB.outbox.unshift(...entries);
  } finally { PUB.busy = false; }
}
setInterval(() => flushLog(false), 15_000);
// the agent token's creator fee, when it pays this agent wallet directly: collected every 10 minutes while running
async function claimTokenFees() {
  const r = PUB.rec;
  if (!r?.token?.ca || Date.now() - PUB.lastClaim < 10 * 60_000) return;
  PUB.lastClaim = Date.now();
  const card = await apiT(`/api/token/${r.token.ca}`);
  if (!card?.poolId) return;
  const me = S.agent.address.toLowerCase(), sym = esc(r.token.symbol || r.ticker);
  const lens = new ethers.Contract(LENS, ["function creatorClaimable(address hook,bytes32 poolId) view returns (uint256)"], provider);
  const atHook = await lens.creatorClaimable(HOOK, card.poolId);
  // the creator fee paid straight to the agent wallet
  if (String(card.recipient || "").toLowerCase() === me) {
    if (atHook < CLAIM_MIN) return;
    const hook = new ethers.Contract(HOOK, ["function claim(bytes32 poolId,address to) returns (uint256)"], S.agent);
    const t = await hook.claim(card.poolId, S.agent.address);
    const rc = await mined(t);
    if (rc?.status !== 1) throw new Error("The claim reverted.");
    return addLog("claim", `Collected ${fmtH(atHook)} of $${sym} creator fees as trading capital.`, t.hash);
  }
  // paid through a split (buyback and burn on): the split pulls the fee from Montra, then the agent takes its own share
  const sp = card.splitter, i = (sp?.recipients || []).findIndex((x) => String(x).toLowerCase() === me);
  if (!sp?.address || i < 0) return;
  const split = new ethers.Contract(sp.address, ["function owed(address) view returns (uint256)", "function distribute() returns (uint256)", "function collect(address to,uint256 amount) returns (uint256)"], S.agent);
  const share = BigInt(sp.shares[i]);
  if ((atHook * share) / 10000n + (await split.owed(S.agent.address)) < CLAIM_MIN) return;
  if (atHook > 0n) { const d = await split.distribute(); const drc = await mined(d); if (drc?.status !== 1) throw new Error("Moving the fee into the split reverted."); }
  const owed = await split.owed(S.agent.address);
  if (owed === 0n) return;
  const t = await split.collect(S.agent.address, owed);
  const rc = await mined(t);
  if (rc?.status !== 1) throw new Error("The claim reverted.");
  const pct = (Number(share) / 100).toFixed(2);
  addLog("claim", `Collected ${fmtH(owed)} of $${sym} creator fees (its ${pct}% of the split) as trading capital.`, t.hash);
}

/* ------------------------------------------------------------------ boot */
// a running agent keeps trading when another wallet is connected: its key lives in this tab and never needed the
// connected wallet after the unlock. A stopped agent locks, so the next person at this browser has to sign again.
const ownerAway = () => !!S.agent && (!wallet.address || wallet.address.toLowerCase() !== S.owner.toLowerCase());
wallet.on(() => {
  if (!ownerAway()) { S.away = false; return paintWallet(); }
  if (S.running) { if (!S.away) toast(`Another wallet is connected. The agent keeps running for ${short(S.owner)} in this tab.`); S.away = true; return paintWallet(); }
  lock("Your wallet changed, so the agent locked itself.");
});
addEventListener("beforeunload", (e) => { if (S.running) { e.preventDefault(); e.returnValue = ""; } });
(async () => {
  const cfg = await api("/api/config").catch(() => ({}));
  provider = new ethers.JsonRpcProvider(cfg.rpc || ELYSIUM.rpc, ELYSIUM.chainId, { staticNetwork: true });
  paintAll();
  showTab(location.hash === "#agent" ? "agent" : "feed");
  // positions keep their value fresh on screen even when the agent is stopped
  setInterval(async () => {
    if (!S.agent || S.running || S.busy || document.hidden || !S.state.positions.length) return;
    if (await runningElsewhere()) return;
    for (const p of S.state.positions) { try { const held = await new ethers.Contract(p.ca, ERC20, provider).balanceOf(S.agent.address); if (held > 0n) { const out = await quote(p.ca, false, held); p.value = out.toString(); p.pnl = (wei(out) / wei(p.cost) - 1) * 100; } } catch {} }
    await refreshBalance(); save(); paintWallet(); paintPositions();
  }, 20_000);
})();
