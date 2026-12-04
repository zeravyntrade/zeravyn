import { mountShell, api, $, esc, fmtNum, fmtUsd, short, copy, tokenUrl } from "/assets/js/core.js";

mountShell();

const HEVM_SCAN = "https://hyperevmscan.io";
const ago = (ms) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`; };
const pill = (ok, yes, no) => `<span class="pill ${ok ? "ok" : "no"}"><i></i>${ok ? yes : no}</span>`;
const code = (a) => `<code>${esc(a)}</code>`;
const fmtWindow = (s) => (s >= 60 ? `${s / 60} min` : `${s} s`);

let tests = null, live = null, agents = null;
const EXPLORER = "https://elysium.kinetiq.xyz/explorer";
async function loadLive() {
  try { live = await (await fetch("/assets/verify/live.json", { cache: "no-store" })).json(); } catch { live = null; }
  paintLive();
}
function paintLive() {
  if (!live?.runs?.length) { $("#lts").innerHTML = `<div style="padding:18px;font-size:14px;color:var(--text-muted)">The list could not be loaded.</div>`; return; }
  $("#ltNote").textContent = live.note || "";
  $("#ltWhen").textContent = `updated ${live.updated}`;
  $("#lts").innerHTML = live.runs.map((r) => `<div class="lt"><div><small>${esc(r.date)}</small><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p>${r.links?.length ? `<div class="lk">${r.links.map(([t, u]) => `<a class="ulink" href="${esc(u)}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ""}>${esc(t)}</a>`).join("")}</div>` : ""}</div>
    <ol>${(r.txs || []).map(([t, h]) => `<li><i>✓</i><span>${esc(t)}</span><a href="${EXPLORER}/tx/${esc(h)}" target="_blank" rel="noopener">${esc(h.slice(0, 18))}…${esc(h.slice(-6))}</a></li>`).join("")}</ol></div>`).join("");
}
async function loadAgents() {
  try { agents = await api("/api/agents"); } catch { agents = null; }
  if (lastV) paint(lastV);
}
let lastV = null;
async function loadTests() {
  try { tests = await (await fetch("/assets/verify/tests.json", { cache: "no-store" })).json(); } catch { tests = null; }
  paintTests();
}

function claims(v) {
  const f = v.factory, t = v.token, n = v.launches.count;
  const feeHype = f.launchFeeWei != null ? Number(f.launchFeeWei) / 1e18 : null;
  return [
    ["Your keys and your HYPE stay in your wallet.",
      `${pill(true, "by design", "")}<br>ZERAVYN's server holds <b>no signing keys</b>. Every launch, deposit and fee claim is a transaction <b>your own wallet</b> signs and sends. The server only reads public data and stores records of launches it has verified on chain.`,
      `Your wallet shows where a transaction goes before you sign. A launch goes to Montra's factory ${code(short(f.address))}, a deposit to Elysium's inbox ${code(short(v.inbox.address))} on HyperEVM, a fee claim to Montra's hook ${code(short(v.addresses.hook))}. Anything else is not ZERAVYN.`],
    ["ZERAVYN adds no fee to a launch.",
      `${pill(feeHype != null, "read live", "unreadable")}<br>Montra's launch fee right now: <b>${feeHype == null ? "?" : feeHype === 0 ? "0 HYPE" : feeHype + " HYPE"}</b>, read from the factory. The transaction value is that fee plus your optional first buy, nothing else.`,
      `${code("cast call " + short(f.address) + ' "launchFee()(uint256)"')} returns the same number. Compare it with the value your wallet shows.`],
    ["The launch terms are Montra's, read before every launch.",
      `${pill(f.launchEnabled === true, f.launchEnabled ? "launches open" : "", "launches paused")}<br><b>${fmtNum(f.rows || 0)} HYPE launch rows</b> live: fee tiers <b>${(f.feeTiersPct || []).join(", ")}%</b>, anti-snipe windows ${(f.antiSnipeSeconds || []).map(fmtWindow).join(", ") || "none"}. The wizard only offers combinations the factory enables, and re-reads them the moment you deploy.`,
      `<a href="/api/launch/terms" target="_blank" rel="noopener">/api/launch/terms</a> lists every row; ${code("getConfig(id)")} on the factory returns the same.`],
    ["The factory is Montra's real contract.",
      `${pill(f.codeBytes > 0 && !!f.implementation, "code on chain", "no code")}<br>Proxy at ${code(f.address)} (${fmtNum(f.codeBytes)} bytes), implementation ${code(f.implementation || "?")}, read from the EIP-1967 slot. Registry ${code(v.addresses.registry)}.`,
      `The same registry is the one address Montra tells apps to hard-code. Use Montra's real site, <a href="https://montramarkets.xyz" target="_blank" rel="noopener">montramarkets.xyz</a>; look-alike domains exist.`],
    ["Every launch is simulated before you sign.",
      `${pill(true, "in the wizard", "")}<br>Before your wallet opens, the launchpad runs the exact transaction as a simulation against the factory. A revert stops the launch with the factory's own reason, so a launch that would fail never reaches your wallet.`,
      `The wizard's log prints <b>Simulation passed</b> with the gas before it asks you to sign. The end-to-end run below does this on every launch row.`],
    ["Only real launches are recorded.",
      `${pill(true, n ? `${n} recorded` : "none yet", "")}<br>${n ? `<b>${n}</b> launch${n === 1 ? "" : "es"} through ZERAVYN, each recorded only after its receipt showed ${code("TokenLaunched")} from the factory:<br>${v.launches.latest.map((l) => `<a class="ulink" href="${tokenUrl(l.token)}" target="_blank" rel="noopener">${short(l.token)}</a> · block ${fmtNum(l.block)}`).join("<br>")}` : "No token has been launched through ZERAVYN yet. A record is only written after its receipt shows <code>TokenLaunched</code> from the factory; a hash for anything else is refused."}`,
      `<a href="/api/launches" target="_blank" rel="noopener">/api/launches</a> lists them with transaction hashes, to check on any Elysium RPC.`],
    ["Deposits use Elysium's own inbox.",
      `${pill(v.inbox.codeBytes > 0, "code on HyperEVM", "unreadable")}<br>The Fund page calls ${code("depositEth()")} on ${code(v.inbox.address)} on HyperEVM (${fmtNum(v.inbox.codeBytes)} bytes, block ${fmtNum(v.inbox.hyperevmBlock)}). The same amount lands at the same address on Elysium, 1:1. No swap, no relayer, no ZERAVYN contract in between.`,
      `<a href="${HEVM_SCAN}/address/${v.inbox.address}" target="_blank" rel="noopener">Open the inbox on HyperEVMScan</a>.`],
    ["The numbers are read, never written in.",
      `${pill(v.sources.elysiumRpc && v.sources.montra && v.sources.hyperliquid, "all sources answering", "a source is down")}<br>Elysium RPC ${v.sources.elysiumRpc ? "answering" : "down"} · Montra API ${v.sources.montra ? "answering" : "down"} · Hyperliquid ${v.sources.hyperliquid ? `HYPE ${fmtUsd(v.sources.hypeUsd)}` : "down"}. Market numbers are cached for 15 to 60 seconds, never edited. When a source is down the site says so instead of guessing.`,
      `Every number on the site comes from a route you can call: <a href="/api/stats" target="_blank" rel="noopener">/api/stats</a>, <a href="/api/tokens?limit=5" target="_blank" rel="noopener">/api/tokens</a>, <a href="/api/hype" target="_blank" rel="noopener">/api/hype</a>.`],
    ["There is one $ZERAV contract.",
      t ? `${pill(t.codeBytes > 0, "live on Elysium", "no code")}<br>${code(t.ca)}<br>${esc(t.name || "")} ($${esc(t.symbol || "ZERAV")}) · ${t.holders != null ? fmtNum(t.holders) + " holders" : ""}${t.feeTierPct != null ? ` · ${t.feeTierPct}% fee tier` : ""}${t.feeRecipient ? ` · creator fees to ${esc(t.feeRecipient)}` : ""}`
        : `${pill(false, "", "not launched yet")}<br>$ZERAV has not launched. The contract is announced in the <a class="ulink" href="https://t.me/zeravyntrade" target="_blank" rel="noopener">Telegram group</a> and on <a class="ulink" href="https://x.com/zeravyntrade" target="_blank" rel="noopener">X</a> first. Any address posted before that is fake.`,
      t ? `The site, the footer and @zeravAgent_bot all read it from one file. <a href="${t.montraUrl}" target="_blank" rel="noopener">Open it on Montra</a>.` : "Once launched it appears here, in the site header and footer and in the bot's /ca at the same moment, from one file."],
    ["Agents trade from their own wallets, and sign what they decide.",
      (() => { const list = Array.isArray(agents) ? agents : agents?.agents; if (!list) return `${pill(false, "", "not loaded")}<br>The agent list could not be read.`;
        const on = list.filter((a) => a.running).length, withTok = list.filter((a) => a.token).length;
        return `${pill(list.length > 0, `${list.length} published · ${on} running now`, "none yet")}<br>${list.slice(0, 6).map((a) => `<a class="ulink" href="/a/${esc(a.slug)}">${esc(a.name)}</a> ${code(short(a.agent))}${a.token ? ` · $${esc(a.token.symbol || a.ticker)}` : ""} · ${esc(a.brain || "")}`).join("<br>")}<br>${withTok} with a token whose creator fee goes to the agent.`; })(),
      `Each agent page lists every buy, sell and skip with its reason; the server stores a log line only after checking the agent wallet's signature on it. ${code("npx zeravyn agent vaelyn")} prints the same log.`],
    ["It is tested end to end.",
      tests ? `${pill(tests.failed === 0, `${tests.passed}/${tests.total} passed`, `${tests.failed} failing`)}<br>The last run on <b>${new Date(tests.at).toUTCString().replace(" GMT", " UTC")}</b> checked the API (${tests.groups.api.passed}/${tests.groups.api.total}), on-chain simulations (${tests.groups.chain.passed}/${tests.groups.chain.total}) and the pages and flows in a browser (${tests.groups.browser.passed}/${tests.groups.browser.total}).`
        : `${pill(false, "", "report not loaded")}<br>The test report could not be read.`,
      `Every check is listed below with its result. No transaction was signed or sent.`],
  ];
}

function paint(v) {
  lastV = v;
  $("#live").innerHTML = `<span><i></i>Live · read ${ago(v.at)}</span>${v.elysium ? `<span>Elysium block ${fmtNum(v.elysium.block)}</span>` : ""}${v.sources.hypeUsd ? `<span>HYPE ${fmtUsd(v.sources.hypeUsd)}</span>` : ""}`;
  $("#tBlock").textContent = v.elysium ? fmtNum(v.elysium.block) : "unreadable";
  $("#tBlockS").innerHTML = v.elysium ? `chain 99901 · block made ${ago(v.elysium.blockTime)}` : "the Elysium RPC did not answer";
  $("#tLaunch").innerHTML = v.factory.launchEnabled ? `<span class="ok">Open</span>` : v.factory.launchEnabled === false ? "Paused" : "?";
  $("#tLaunchS").textContent = `${fmtNum(v.factory.rows || 0)} rows · launch fee ${v.factory.launchFeeWei === "0" ? "0" : Number(v.factory.launchFeeWei || 0) / 1e18} HYPE`;
  $("#tToken").textContent = v.token ? short(v.token.ca) : "Not launched";
  $("#tTokenS").textContent = v.token ? `${v.token.holders != null ? fmtNum(v.token.holders) + " holders · " : ""}on Elysium` : "announced in the group and on X first";
  $("#claims").innerHTML = claims(v).map(([h, ev, how], i) => `<div class="claim"><small>${String(i + 1).padStart(2, "0")}</small><h3>${h}</h3><div class="ev">${ev}</div><div class="how">${how}</div></div>`).join("");
}
function paintTests() {
  if (!tests) { $("#tTests").textContent = "?"; $("#tTestsS").textContent = "report not loaded"; $("#tests").innerHTML = `<div style="padding:18px;font-size:14px;color:var(--text-muted)">The report could not be loaded.</div>`; return; }
  $("#tTests").innerHTML = `<span class="${tests.failed ? "" : "ok"}">${tests.passed}/${tests.total}</span>`;
  $("#tTestsS").textContent = `passed · ${new Date(tests.at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  $("#tstWhen").textContent = new Date(tests.at).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const G = tests.groups;
  $("#tests").innerHTML = `<div class="tests__sum"><div><b>${G.api.passed}/${G.api.total}</b>API routes and error cases</div><div><b>${G.chain.passed}/${G.chain.total}</b>On-chain simulations</div><div><b>${G.browser.passed}/${G.browser.total}</b>Pages and flows in a browser</div></div>
    <details><summary>Every check (${tests.total})</summary><ol>${tests.results.map((r) => `<li><i class="${r.ok ? "" : "no"}">${r.ok ? "✓" : "✗"}</i><small>${esc(r.group)}</small><span>${esc(r.name)}${r.detail ? `<em>${esc(r.detail)}</em>` : ""}</span></li>`).join("")}</ol></details>`;
}

async function load() {
  try { const v = await api("/api/verify"); window.__verify = v; paint(v); }
  catch (e) { $("#live").innerHTML = `<span>Could not read the chains right now (${esc(e.message)}). Retrying…</span>`; }
}
$("#copyCmds").onclick = () => copy($("#cmds").innerText, "Commands copied");
loadLive(); loadAgents();
await loadTests();
await load();
setInterval(() => { if (!document.hidden) load(); }, 20000);
setInterval(() => { if (window.__verify) $("#live span").innerHTML = `<i></i>Live · read ${ago(window.__verify.at)}`; }, 1000);

/* ------------------------------------------------------------------ verified source on Elysium's explorer */
(async () => {
  const box = document.getElementById("srcs");
  if (!box) return;
  try {
    const r = await fetch("/api/verify/sources").then((x) => x.json());
    const rows = r.contracts || [];
    if (!rows.length) { box.innerHTML = `<div style="padding:18px;font-size:14px;color:var(--text-muted)">No contracts listed.</div>`; return; }
    const e = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    box.innerHTML = rows.map((c) => `<div class="src">
      <div><b>${e(c.label)}</b><small>${e(c.role)}</small></div>
      <code><a href="${e(c.explorer)}" target="_blank" rel="noopener">${e(c.address)}</a>${c.compiler ? `<small>${e(c.compiler)} · optimizer 200 runs · <a class="ulink" href="https://github.com/zeravyntrade/zeravyn/blob/main/${e(c.file)}" target="_blank" rel="noopener">source on GitHub</a></small>` : ""}</code>
      <span class="src__st${c.verified ? "" : " no"}"><i></i>${c.verified ? "Source verified" : c.verified === false ? "Not verified" : "Explorer busy"}</span>
    </div>`).join("");
    const w = document.getElementById("srcWhen"); if (w && r.at) w.textContent = "Elysium explorer · checked " + new Date(r.at).toISOString().slice(11, 16) + " UTC";
  } catch { box.innerHTML = `<div style="padding:18px;font-size:14px;color:var(--text-muted)">The explorer did not answer. Each address above links to it directly.</div>`; }
})();
