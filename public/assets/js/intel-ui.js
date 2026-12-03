/* ZERAVYN Hyperintelligence, shared UI: the score ring, flag chips, and the read card used on
   token pages and the Agent page. Every number comes from /api/intel (lib/intel.mjs on the server). */
import { api, esc, $ } from "/assets/js/core.js";

export const TONE = { Strong: "#97FCE4", Good: "#7fe0ff", Mixed: "#ffc46b", Risky: "#ff9a6b", Danger: "#ff5c7c" };
export const FLAG_LABEL = {
  creatorSold: "Creator sold", creatorHeavy: "Creator holds a lot", whale: "Concentrated", sniped: "Snipers holding",
  dead: "Quiet", dumping: "Dumping", highTax: "High tax", burn: "Burn on", zeravyn: "ZERAVYN launch",
};
const GOOD_FLAGS = new Set(["burn", "zeravyn"]);

export function scoreRing(score, label, size = 56) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, col = TONE[label] || "#7fe0ff";
  const dash = Math.max(0, Math.min(1, (score || 0) / 100)) * c;
  return `<span class="ring" style="width:${size}px;height:${size}px" title="Hyperintelligence score ${score} of 100: ${esc(label)}">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#0b2a24" stroke-width="4"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dash} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>
    <b style="color:${col};font-size:${Math.round(size * 0.34)}px">${score ?? "—"}</b></span>`;
}
export const flagChips = (flags = []) => flags.filter((f) => FLAG_LABEL[f]).map((f) => `<span class="iflag ${GOOD_FLAGS.has(f) ? "is-good" : "is-bad"}">${FLAG_LABEL[f]}</span>`).join("");
const ago = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
const VERDICT = { buy: "Buy signal", watch: "Watch", avoid: "Avoid" };

/** The Hyperintelligence card on a token page: score, reasons, the AI's read, and questions. */
export function mountIntelCard(host, ca) {
  host.innerHTML = `<div class="tcard__h"><span><b>Hyperintelligence</b></span><span id="inConf">reading…</span></div>
    <div class="intel"><div id="inBody"><p class="intel__note">Reading the token from Montra and the chain…</p></div>
      <form class="intel__ask" id="inAsk"><input id="inQ" maxlength="300" placeholder="Ask about this token: who holds it, is the creator selling…" autocomplete="off"><button class="btn btn--sm" type="submit">Ask</button></form>
      <div class="intel__ans" id="inAns" hidden></div>
      <p class="intel__note" id="inNote">Fixed rules over live data from Montra and Elysium. The AI writes from those facts only. <a class="ulink" href="/docs/hyperintelligence">How it works</a> · <a class="ulink" href="/agent">Agent Trade</a></p></div>`;
  $("#inAsk", host).onsubmit = async (e) => {
    e.preventDefault();
    const q = $("#inQ", host).value.trim(), out = $("#inAns", host), btn = $("#inAsk button", host);
    if (q.length < 3) return;
    out.hidden = false; out.innerHTML = `<p class="intel__note">Thinking…</p>`; btn.disabled = true;
    try { const r = await api(`/api/intel/${ca}/ask`, { method: "POST", body: JSON.stringify({ q }) }); out.innerHTML = `<small>${esc(q)}</small>${String(r.answer || "").split("\n").filter(Boolean).map((l) => `<p>${esc(l.replace(/\*\*/g, ""))}</p>`).join("")}`; }
    catch (err) { out.innerHTML = `<p class="intel__note" style="color:#ff9a8a">${esc(err.message)}</p>`; }
    finally { btn.disabled = false; }
  };
  let read = null, ai = null, aiBusy = false;
  const paint = () => {
    if (!read) return;
    $("#inConf", host).textContent = `${read.confidence} confidence`;
    const why = read.reasons.slice(0, 6).map((x) => `<li class="t-${x.tone}"><span>${x.d > 0 ? "+" : ""}${x.d}</span>${esc(x.text)}</li>`).join("") || `<li class="t-warn"><span>0</span>Not enough trading yet to read much.</li>`;
    const aiHtml = ai
      ? `<div class="intel__ai"><small>AI read${ai.ai ? ` · ${esc(String(ai.model || "").split("/").pop())}` : ""}</small>${ai.read ? `<p>${esc(ai.read)}</p>` : ""}<div class="verdict v-${ai.verdict}"><b>${VERDICT[ai.verdict] || ai.verdict}</b>${ai.why ? `<span>${esc(ai.why)}</span>` : ""}</div></div>`
      : `<div class="intel__ai"><small>AI read</small><p class="intel__note">${aiBusy ? "The AI is reading the facts above…" : "Loading…"}</p></div>`;
    $("#inBody", host).innerHTML = `
      <div class="intel__top">${scoreRing(read.score, read.label, 64)}<div><b class="intel__lab" style="color:${TONE[read.label]}">${esc(read.label)}</b>
        <small>Score ${read.score} of 100 · read ${ago(read.at)}${read.confidence === "low" ? " · early read" : ""}</small><div class="iflags">${flagChips(read.flags)}</div></div></div>
      <ul class="intel__why">${why}</ul>
      ${aiHtml}${read.missing?.length ? `<p class="intel__note">Not read this time: ${esc(read.missing.join(", "))}.</p>` : ""}`;
  };
  const loadRead = async () => { try { read = await api(`/api/intel/${ca}`); paint(); } catch (e) { if (!read) $("#inBody", host).innerHTML = `<p class="intel__note">Hyperintelligence could not read this token right now (${esc(e.message)}).</p>`; } };
  const loadAi = async () => {
    if (aiBusy) return;
    aiBusy = true; paint();
    try { ai = await api(`/api/intel/${ca}/ai`); } catch { ai = null; }
    aiBusy = false; paint();
  };
  loadRead().then(loadAi);
  // the read follows the market: every 30 s; the AI's read every 3 minutes
  setInterval(() => { if (!document.hidden) loadRead(); }, 30_000);
  setInterval(() => { if (!document.hidden) loadAi(); }, 180_000);
  return { refresh: loadRead };
}
