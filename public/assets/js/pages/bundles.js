import { mountShell, api, $, $$, esc, fmtNum } from "/assets/js/core.js";
import { tokenCard, tokenRows, skeletonCards, bindCopy, css } from "/assets/js/pages/tokens-ui.js";

mountShell();
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const state = { tab: "explore", view: "cards", stage: "all", q: "", sort: "mcap", launches: null, details: new Map() };
const list = $("#list");
bindCopy(list);

async function load() {
  list.innerHTML = skeletonCards(3);
  try {
    const r = await api("/api/launches");
    state.launches = r.launches || [];
  } catch (e) {
    state.launches = [];
    $("#sLaunchedSub").textContent = "Could not read launches: " + e.message;
  }
  $("#sLaunched").textContent = fmtNum(state.launches.length);
  $("#cLaunched").textContent = fmtNum(state.launches.length);
  // token details (description, socials, creator fees) for our own launches: few, so fetch each
  await Promise.all(state.launches.slice(0, 30).map(async (l) => {
    try { state.details.set(l.token.toLowerCase(), await api(`/api/token/${l.token}`)); } catch {}
  }));
  render();
}

function launchedTokens() {
  let arr = state.launches.map((l) => {
    const d = state.details.get(l.token.toLowerCase());
    const card = l.card || d || null;
    return card ? { ...card, _l: l } : { address: l.token, name: "Pending index", symbol: "—", launchedAt: l.at, _l: l };
  });
  const q = state.q.trim().toLowerCase();
  if (q) arr = arr.filter((t) => [t.name, t.symbol, t.address].some((x) => String(x || "").toLowerCase().includes(q)));
  if (state.stage === "graduated") arr = arr.filter((t) => t.graduation?.stage === "graduated");
  if (state.stage === "curve") arr = arr.filter((t) => t.graduation?.stage !== "graduated");
  const key = { mcap: "marketCapUsd", volume: "volume24hUsd", new: "launchedAt", holders: "holders" }[state.sort];
  arr.sort((a, b) => (b[key] || 0) - (a[key] || 0));
  return arr;
}

function empty(kind) {
  if (kind === "explore") return `<div class="empty"><h3>No bundle is raising yet.</h3>
    <p>Bundles pool HYPE from a community to buy a token's opening position, then lock it in agent vaults that make the market and pay backers a share of creator fees. The vault contracts open with the first bundle. Draft one now, or launch a token directly.</p>
    <div class="btns"><a class="btn" href="/bundles/new">Create bundle</a><a class="btn btn--ghost" href="/launch">Launch on the launchpad</a><a class="btn btn--ghost" href="/discover">Discover live Elysium tokens</a></div></div>`;
  if (kind === "refunds") return `<div class="empty"><h3>No refunds.</h3><p>A bundle refunds when it misses its target or deadline, or its creator stands it down. No bundle has been refunded.</p><div class="btns"><a class="btn btn--ghost" href="/docs/bundles">How refunds work</a></div></div>`;
  return `<div class="empty"><h3>Nothing launched through ZERAVYN yet.</h3><p>Tokens launched on the ZERAVYN launchpad appear here once their launch transaction is confirmed on Elysium.</p><div class="btns"><a class="btn" href="/launch">Launch a token</a></div></div>`;
}

function render() {
  $$(".tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === state.tab)));
  $$(".view-toggle button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
  $$("#filterRow .chipbtn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.stage === state.stage)));
  const cl = $("#countLine");
  if (state.tab === "explore") {
    cl.innerHTML = `0 explore bundles <span>· fullest raise first</span>`;
    list.innerHTML = empty("explore");
    return;
  }
  if (state.tab === "refunds") {
    cl.innerHTML = `0 refunded bundles <span>· most recent first</span>`;
    list.innerHTML = empty("refunds");
    return;
  }
  if (!state.launches) { list.innerHTML = skeletonCards(3); return; }
  const arr = launchedTokens();
  const sortLbl = { mcap: "largest market cap first", volume: "most 24h volume first", new: "newest first", holders: "most holders first" }[state.sort];
  cl.innerHTML = `${arr.length} launched <span>· ${esc(sortLbl)}</span>`;
  if (!state.launches.length) { list.innerHTML = empty("launched"); return; }
  if (!arr.length) { list.innerHTML = `<div class="empty"><h3>No match.</h3><p>Nothing launched through ZERAVYN matches that search or filter.</p></div>`; return; }
  list.innerHTML = state.view === "rows"
    ? tokenRows(arr, { ours: true })
    : `<div class="cards">${arr.map((t) => tokenCard(t, { detail: state.details.get(String(t.address).toLowerCase()), hero: "fees", ours: true })).join("")}</div>`;
}

$$(".tabs button").forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; render(); }));
$$(".view-toggle button").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; render(); }));
$$("#filterRow .chipbtn").forEach((b) => (b.onclick = () => { state.stage = b.dataset.stage; render(); }));
$("#filtersBtn").onclick = (e) => {
  const open = $("#filterRow").classList.toggle("is-open");
  e.currentTarget.setAttribute("aria-expanded", String(open));
};
$("#sort").onchange = (e) => { state.sort = e.target.value; render(); };
const q = $("#q");
q.oninput = () => { state.q = q.value; if (state.tab !== "launched" && q.value) state.tab = "launched"; render(); };
addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== q && !/input|textarea|select/i.test(document.activeElement?.tagName || "")) { e.preventDefault(); q.focus(); }
  if (e.key === "Escape" && document.activeElement === q) { q.value = ""; state.q = ""; render(); q.blur(); }
});

render();
load();
