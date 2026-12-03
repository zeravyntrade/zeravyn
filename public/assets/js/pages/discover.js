import { mountShell, api, $, $$, esc, fmtNum, fmtUsd, fmtCompact } from "/assets/js/core.js";
import { tokenCard, tokenRows, skeletonCards, bindCopy, css } from "/assets/js/pages/tokens-ui.js";

mountShell();
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const BOARDS = {
  trending: { sort: "trending", label: "trending now" },
  new: { sort: "new", label: "newest first" },
  graduating: { stage: "graduating", sort: "progress", label: "closest to graduation first" },
  graduated: { stage: "graduated", sort: "graduated", label: "latest graduates first" },
  volume: { sort: "volume", label: "most 24h volume first" },
  holders: { sort: "holders", label: "most holders first" },
};
const state = { k: "trending", view: "cards", q: "", page: 1, pages: 1, total: 0, items: [], seq: 0 };
const list = $("#list");
bindCopy(list);

async function stats() {
  try {
    const s = await api("/api/stats");
    const t = s.totals || {};
    $("#sTokens").textContent = fmtNum(t.tokensLaunched);
    $("#sTokensSub").textContent = `${fmtNum(t.launched24h)} in the last 24h`;
    $("#sVol").textContent = fmtUsd(t.volume24hUsd, { dp: 0 });
    $("#sVolSub").textContent = `${fmtUsd(t.volumeUsd, { compact: true })} all time · ${fmtCompact(t.swaps24h)} swaps 24h`;
    $("#sHolders").textContent = fmtNum(t.holders);
    $("#sHoldersSub").textContent = s.hypeUsd ? `HYPE ${fmtUsd(s.hypeUsd, { dp: 2 })} on Hyperliquid` : " ";
  } catch (e) {
    $("#sTokensSub").textContent = "Stats unavailable: " + e.message;
  }
}

async function load(append = false) {
  const seq = ++state.seq;
  const b = BOARDS[state.k];
  const p = new URLSearchParams({ limit: "24", page: String(state.page), socials: "1" });
  if (b.sort) p.set("sort", b.sort);
  if (b.stage) p.set("stage", b.stage);
  if (state.q.trim()) p.set("search", state.q.trim());
  if (!append) list.innerHTML = skeletonCards(6);
  $("#more").hidden = true;
  try {
    const r = await api("/api/tokens?" + p.toString());
    if (seq !== state.seq) return;
    state.items = append ? state.items.concat(r.tokens || []) : r.tokens || [];
    state.pages = r.pages || 1; state.total = r.total || state.items.length;
    render();
  } catch (e) {
    if (seq !== state.seq) return;
    list.innerHTML = `<div class="notice notice--err"><b>The market feed did not answer.</b> ${esc(e.message)}. <button class="btn btn--sm btn--ghost" id="retry" type="button" style="margin-left:10px">Retry</button></div>`;
    $("#retry").onclick = () => load(append);
  }
}

function render() {
  $$(".tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === state.k)));
  $$(".view-toggle button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
  $("#countLine").innerHTML = `${fmtNum(state.total)} tokens <span>· ${esc(BOARDS[state.k].label)}${state.q ? ` · matching “${esc(state.q)}”` : ""}</span>`;
  if (!state.items.length) {
    list.innerHTML = `<div class="empty"><h3>No tokens here.</h3><p>${state.q ? "Nothing on Elysium matches that search." : "This board is empty right now."}</p></div>`;
  } else {
    list.innerHTML = state.view === "rows" ? tokenRows(state.items) : `<div class="cards">${state.items.map((t) => tokenCard(t)).join("")}</div>`;
  }
  $("#more").hidden = !(state.page < state.pages);
}

$$(".tabs button").forEach((b) => (b.onclick = () => { if (state.k === b.dataset.k) return; state.k = b.dataset.k; state.page = 1; load(); }));
$$(".view-toggle button").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; render(); }));
$("#more").onclick = () => { state.page++; load(true); };
const q = $("#q");
let deb;
q.oninput = () => { clearTimeout(deb); deb = setTimeout(() => { state.q = q.value; state.page = 1; load(); }, 350); };
addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== q && !/input|textarea|select/i.test(document.activeElement?.tagName || "")) { e.preventDefault(); q.focus(); }
  if (e.key === "Escape" && document.activeElement === q) { q.value = ""; state.q = ""; state.page = 1; load(); q.blur(); }
});

// tokens launched from this launchpad, newest first (test launches are left out)
async function ours() {
  try {
    const r = await api("/api/launches");
    const l = (r.launches || []).filter((x) => x.card && !x.hidden);
    const box = $("#ours");
    if (!l.length) { box.hidden = true; return; }
    $("#oursN").textContent = `${fmtNum(l.length)} token${l.length > 1 ? "s" : ""}`;
    $("#oursList").innerHTML = l.map((x) => tokenCard(x.card, { ours: true, burnPct: x.burn?.pctOfVolume || null })).join("");
    box.hidden = false;
  } catch { /* the board stays hidden when the list does not answer */ }
}
bindCopy($("#oursList"));

stats();
load();
ours();
setInterval(() => { if (!document.hidden) ours(); }, 30_000);
