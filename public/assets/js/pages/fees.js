import { mountShell, api, $, esc, fmtNum, fmtUsd, short, copy, wallet, openWalletModal, toast, tokenUrl } from "/assets/js/core.js";

mountShell();
const { ethers } = window;

/* ------------------------------------------------------------------ the wings: fee flowing from the eye to each wing */
const EYE = [205, 140];
const TIPS = { holders: [73.9, 15.4], burn: [335.7, 15.3], ops: [15.2, 125.1], promo: [394.7, 125.4], montra: [57.2, 248.2], trade: [352.8, 248.2] };
const COLOR = { holders: "#97FCE4", burn: "#a48dff", ops: "#7fe0ff", promo: "#7fe0ff", montra: "#6f8a8f", trade: "#ffffff" };
// particles per lane, in step with the share each lane carries
const COUNT = { trade: 7, ops: 8, promo: 8, holders: 4, burn: 2, montra: 2 };
function lanePath(role) {
  const [tx, ty] = TIPS[role], [ex, ey] = EYE;
  const [ax, ay, bx, by] = role === "trade" ? [tx, ty, ex, ey] : [ex, ey, tx, ty];
  // a gentle curve, bowing away from the body like a feather's line
  const mx = (ax + bx) / 2, my = (ay + by) / 2, nx = -(by - ay) * 0.12, ny = (bx - ax) * 0.12;
  return `M${ax},${ay} Q${(mx + nx).toFixed(1)},${(my + ny).toFixed(1)} ${bx},${by}`;
}
async function drawWings() {
  const svg = $("#wingSvg");
  let d = "";
  try { const t = await (await fetch("/assets/brand/mark.svg?v=4")).text(); d = (t.match(/ d="([^"]+)"/) || [])[1] || ""; } catch {}
  const lanes = Object.keys(TIPS).map((r) => `<path id="lane-${r}" class="lane" d="${lanePath(r)}" stroke="${COLOR[r]}"/>`).join("");
  const dots = Object.entries(COUNT).map(([r, n]) => Array.from({ length: n }, (_, i) => {
    const dur = r === "trade" ? 2.0 : 2.4, begin = -(dur * i) / n;
    return `<circle r="${r === "trade" ? 2.2 : 2.6}" fill="${COLOR[r]}"><animateMotion dur="${dur}s" begin="${begin.toFixed(2)}s" repeatCount="indefinite" rotate="auto"><mpath href="#lane-${r}"/></animateMotion><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.8;1" dur="${dur}s" begin="${begin.toFixed(2)}s" repeatCount="indefinite"/></circle>`;
  }).join("")).join("");
  const tipsMarks = Object.entries(TIPS).map(([r, [x, y]]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="none" stroke="${COLOR[r]}" stroke-width="1.2" opacity=".9"><animate attributeName="r" values="3.5;6;3.5" dur="2.4s" repeatCount="indefinite"/></circle>`).join("");
  svg.innerHTML = `<defs>
      <linearGradient id="wingFill" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#97FCE4" stop-opacity=".07"/><stop offset=".5" stop-color="#97FCE4" stop-opacity=".22"><animate attributeName="offset" values="-.2;1.2" dur="5s" repeatCount="indefinite"/></stop><stop offset="1" stop-color="#97FCE4" stop-opacity=".07"/></linearGradient>
      <radialGradient id="eyeGlow"><stop offset="0" stop-color="#97FCE4" stop-opacity=".55"/><stop offset="1" stop-color="#97FCE4" stop-opacity="0"/></radialGradient>
    </defs>
    <g class="silhouette-g"><path class="silhouette" fill-rule="evenodd" d="${d}"/><path class="glow" fill-rule="evenodd" d="${d}"/></g>
    <circle cx="${EYE[0]}" cy="${EYE[1]}" r="46" fill="url(#eyeGlow)"/>
    ${lanes}${tipsMarks}${dots}
    <circle class="eye-ring" cx="${EYE[0]}" cy="${EYE[1]}" r="18"/>`;
}

/* ------------------------------------------------------------------ live numbers */
const n = (v) => Number(v || 0);
const hype = (v, dp = 4) => `${fmtNum(n(v), n(v) >= 100 ? 1 : dp)} HYPE`;
const ago = (ms) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
const until = (ms) => { const s = Math.round((ms - Date.now()) / 1000); if (s <= 0) return "due now"; const m = Math.floor(s / 60); return m >= 60 ? `in ${Math.floor(m / 60)} h ${m % 60} min` : `in ${m} min ${s % 60}s`; };
let F = null;

function recipient(role) { return (F?.recipients || []).find((r) => r.role === role) || F?.plan.find((p) => p.role === role) || {}; }
function paint() {
  const f = F, live = f.deployed && f.bound && f.ca;
  const st = $("#state");
  st.classList.toggle("live", !!live);
  st.querySelector("span").textContent = live ? `Live · read ${ago(f.at)}` : f.deployed ? "Contracts deployed · live when $ZERAV launches" : "Contracts not deployed yet";
  const usd = (h) => (f.hypeUsd ? ` · ${fmtUsd(n(h) * f.hypeUsd)}` : "");
  const B = f.contracts?.burner || {}, H = f.contracts?.holderShare || {};
  const ops = recipient("ops"), promo = recipient("promo");
  $("#vHold").textContent = f.bound ? `${hype(H.totalPaid)} paid · ${fmtNum(H.rounds || 0)} round${H.rounds === 1 ? "" : "s"}` : "starts at launch";
  $("#vBurn").textContent = f.bound ? `${fmtNum(n(B.totalBurned), 0)} $ZERAV burned` : "starts at launch";
  $("#vOps").textContent = f.bound ? `${hype(n(ops.collected) + n(ops.owed))} so far` : "starts at launch";
  $("#vPromo").textContent = f.bound ? `${hype(n(promo.collected) + n(promo.owed))} so far` : "starts at launch";
  $("#vIn").textContent = f.bound ? `${hype(f.creatorFeesHype)} creator fees in${usd(f.creatorFeesHype)}` : "the first trade starts it";

  const supply = f.token?.supply ? n(f.token.supply) : null, burnedPct = supply != null ? (1 - supply / 1e9) * 100 : null;
  const nextBurn = B.lastRun ? B.lastRun + 3600e3 : null, nextRound = H.lastRun ? H.lastRun + 3600e3 : null;
  const card = (title, big, rows, addr, note) => `<div class="fz-card"><h3>${title}</h3><div class="big">${big}</div><dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>${addr ? `<div class="addr">${esc(addr)} <button class="btn btn--sm btn--ghost" data-copy="${esc(addr)}" type="button" style="min-height:24px;padding:0 8px;font-size:9.5px">Copy</button></div>` : ""}<p class="note">${note}</p></div>`;
  $("#cards").innerHTML = [
    card("Operations and team · 40%", hype(n(ops.collected) + n(ops.owed), 3), [["Collected", hype(ops.collected)], ["Waiting in the split", hype(ops.owed)]], ops.address, "A team wallet. The team collects it whenever it likes and pays salaries and running costs from it."),
    card("Promotion · 40%", hype(n(promo.collected) + n(promo.owed), 3), [["Collected", hype(promo.collected)], ["Waiting in the split", hype(promo.owed)]], promo.address, "A team wallet for listings, DEX, campaigns and other promotion. Collected freely by the team."),
    card("Buyback and burn · 5%", `${fmtNum(n(B.totalBurned), 0)} burned`, [["HYPE spent", hype(B.totalSpent)], ["Runs", fmtNum(B.runs || 0)], ["Supply burned", burnedPct != null ? `${burnedPct.toFixed(4)}%` : "—"], ["Next run", f.bound ? (nextBurn ? until(nextBurn) : "first hour after launch") : "after launch"], ["Waiting", hype(B.balance)]], B.address, "A contract. Each hour it buys $ZERAV in its own Montra pool and burns everything it buys. It has no withdrawal function."),
    card("Holders worth $25+ · 15%", `${hype(H.totalPaid, 3)} paid`, [["Rounds", fmtNum(H.rounds || 0)], ["Next round", f.bound ? (nextRound ? until(nextRound) : "first hour after launch") : "after launch"], ["Waiting for the next round", hype(n(H.balance) - n(H.totalClaimable))], ["Held for wallets to claim", hype(H.totalClaimable)]], H.address, "A contract. Each hour it pays HYPE to wallets worth $25+ at this check and the one before, by balance. It has no withdrawal function."),
  ].join("");
  $$copy();

  const ev = f.events || [];
  $("#logN").textContent = ev.length ? `${ev.length} latest` : "burns, holder rounds, collections";
  const row = (e) => {
    const k = { burn: "Burn", round: "Holder round", roundStart: "Round opened", collect: e.role === "ops" ? "Ops collected" : e.role === "promo" ? "Promo collected" : "Collected", claim: "Claimed" }[e.type] || e.type;
    const what = e.type === "burn" ? `${hype(e.hypeIn)} → ${fmtNum(n(e.tokens), 0)} $ZERAV burned`
      : e.type === "round" ? `${hype(e.paid)} to ${e.paidCount} holder${e.paidCount === 1 ? "" : "s"}${n(e.carried) > 0 ? ` · ${hype(e.carried)} carried over` : ""}`
      : e.type === "roundStart" ? `${hype(e.budget)} budget · ${e.holders} wallets · $25 = ${fmtNum(n(e.minBalance), 0)} $ZERAV at ${e.priceUsd ? fmtUsd(e.priceUsd, { dp: 8 }) : "?"}`
      : e.type === "collect" ? hype(e.amount) : e.type === "claim" ? `${hype(e.amount)} by ${short(e.holder)}` : "";
    return `<div class="log-row"><small>${e.at ? ago(e.at) : `block ${fmtNum(e.block)}`}</small><span class="k">${k}</span><span>${what}</span><code>${esc(e.tx)}</code></div>`;
  };
  if (ev.length) $("#log").innerHTML = ev.map(row).join("");

  const S = f.splitter;
  $("#rules").innerHTML = [
    ["The split is fixed at launch", `Montra's split contract${S ? ` <code>${esc(S)}</code>` : ""} holds the four shares (40 / 40 / 5 / 15). Montra lets nobody change them after launch, the team included. Check: <code>cast call ${S ? short(S) : "&lt;splitter&gt;"} "shares()(uint16[])"</code> and <code>"recipients()(address[])"</code>.`],
    ["Burn and holder contracts cannot be emptied", `Neither <code>${esc(B.address || "")}</code> nor <code>${esc(H.address || "")}</code> has a withdrawal function. HYPE leaves the first only to buy $ZERAV that is burned in the same transaction, and the second only to pay holders. Their code on chain matches the source byte for byte.`],
    ["Once an hour, capped", `Each contract runs at most once an hour (<code>INTERVAL = 1 hours</code>). One burn spends at most ${fmtNum(n(B.maxPerRun), 2)} HYPE, and the keeper sets the minimum $ZERAV it accepts, so a run that would be front-run reverts.`],
    ["Holders: $25+, by balance", `A wallet qualifies when its $ZERAV is worth $25 or more at this check and the one before. Each pays budget × balance ÷ total, with the balance read from the token at payout. Nobody can be paid twice in a round, and a round can never pay more than its budget. The team's wallets and the two contracts are excluded.`],
    ["Who presses the button", `A keeper wallet <code>${esc(f.contracts?.keeper || "")}</code> runs both every hour. It holds no fees and cannot move them, only trigger the two contracts. Every round's list, threshold and price are events anyone can check against the holders at that block.`],
    ["Team wallets", `Operations <code>${esc(ops.address || "the launching wallet")}</code> and promotion <code>${esc(promo.address || "")}</code> collect their 40% each whenever they choose. That is 80% of the creator fee, shown here as it moves.`],
  ].map(([h, b]) => `<div><b>${h}</b>${b}</div>`).join("");
  paintMine();
}
function $$copy() { document.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copy(b.dataset.copy, "Address copied"))); }

/* ------------------------------------------------------------------ lookups, claim, collect */
async function lookup(addr) {
  const r = await api(`/api/fees/holder/${addr}`);
  return r;
}
$("#lkBtn").onclick = async () => {
  const a = $("#lk").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return toast("Paste a full 0x address", true);
  $("#lkRes").textContent = "Reading…";
  try {
    const r = await lookup(a);
    $("#lkRes").innerHTML = `<dl>
      <div><dt>$ZERAV balance</dt><dd>${r.balance != null ? fmtNum(n(r.balance), 0) : "—"}</dd></div>
      <div><dt>Worth</dt><dd>${r.valueUsd != null ? fmtUsd(r.valueUsd) : "—"}</dd></div>
      <div><dt>Qualifies now ($25+)</dt><dd>${r.eligibleNow == null ? "after launch" : r.eligibleNow ? "yes" : "not yet"}</dd></div>
      <div><dt>Received so far</dt><dd>${hype(r.received)}</dd></div>
      <div><dt>Waiting to be claimed</dt><dd>${hype(r.claimable)}</dd></div></dl>`;
  } catch (e) { $("#lkRes").textContent = `Could not read that right now (${e.message}).`; }
};
async function paintMine() {
  const a = wallet.address;
  if (!a) { $("#mineTxt").textContent = "Connect a wallet to see your share, claim a payout that could not be pushed to you, or, for the team's two wallets, collect their part of the split."; $("#mineAct").innerHTML = `<button class="btn btn--sm" id="mineConnect" type="button">Connect wallet</button>`; $("#mineConnect").onclick = openWalletModal; return; }
  const me = a.toLowerCase();
  const slot = (F?.recipients || []).find((r) => r.address.toLowerCase() === me && (r.role === "ops" || r.role === "promo"));
  let r = null; try { r = await lookup(a); } catch {}
  const parts = [`<b>${short(a)}</b>`];
  if (r) parts.push(`${r.balance != null ? fmtNum(n(r.balance), 0) + " $ZERAV" : ""}${r.valueUsd != null ? ` (${fmtUsd(r.valueUsd)})` : ""} · received ${hype(r.received)}`);
  if (slot) parts.push(`This is the team's ${slot.role === "ops" ? "operations" : "promotion"} wallet: ${hype(slot.owed)} waiting in the split.`);
  $("#mineTxt").innerHTML = parts.join("<br>");
  const btns = [];
  if (slot) btns.push(`<button class="btn btn--sm" id="doCollect" type="button">Collect ${hype(slot.owed)}</button>`);
  if (r && n(r.claimable) > 0) btns.push(`<button class="btn btn--sm" id="doClaim" type="button">Claim ${hype(r.claimable)}</button>`);
  $("#mineAct").innerHTML = btns.join(" ") || `<span style="font-size:12.5px;color:var(--text-muted)">Nothing to collect or claim. Holder payouts arrive in your wallet on their own.</span>`;
  $("#doCollect") && ($("#doCollect").onclick = () => send(async (s) => {
    const sp = new ethers.Contract(F.splitter, ["function distribute() returns (uint256)", "function owed(address) view returns (uint256)", "function collect(address to,uint256 amount) returns (uint256)"], s);
    try { await (await sp.distribute()).wait(); } catch {}
    const owed = await sp.owed(a);
    if (owed === 0n) throw new Error("Nothing waiting in the split right now.");
    return sp.collect(a, owed);
  }, "Collected"));
  $("#doClaim") && ($("#doClaim").onclick = () => send((s) => new ethers.Contract(F.contracts.holderShare.address, ["function claim(address to) returns (uint256)"], s).claim(a), "Claimed"));
}
async function send(fn, done) {
  try {
    if (wallet.chainId !== 99901) await wallet.switchChain();
    const s = await new ethers.BrowserProvider(wallet.provider).getSigner();
    const tx = await fn(s);
    toast(`Sent: ${tx.hash.slice(0, 12)}…`);
    const rc = await tx.wait();
    if (rc?.status !== 1) throw new Error("The transaction reverted.");
    toast(done);
    await load(true);
  } catch (e) { toast(e?.shortMessage || e?.reason || e?.message || "Failed", true); }
}

async function load() {
  try { F = await api("/api/fees"); paint(); }
  catch (e) { $("#state span").textContent = `Could not read the contracts right now (${e.message}). Retrying…`; }
}
wallet.on(() => F && paintMine());
await drawWings();
await load();
setInterval(() => { if (!document.hidden) load(); }, 30000);
setInterval(() => { if (F && F.deployed) { const st = $("#state span"); if (st && F.bound && F.ca) st.textContent = `Live · read ${ago(F.at)}`; } }, 1000);
