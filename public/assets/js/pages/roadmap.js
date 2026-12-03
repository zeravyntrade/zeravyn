/* The roadmap page: config/roadmap.json through /api/roadmap (the Telegram agent reads the same file). */
import { mountShell, api, $, $$, esc, ico } from "/assets/js/core.js";

mountShell();

const LABEL = { live: "Live", cooking: "Cooking", planned: "Planned" };
const fmtDate = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const chip = (it) => `<span class="chip ${esc(it.status)}"><i></i>${LABEL[it.status] || esc(it.status)}${it.status === "live" && it.date ? ` · ${fmtDate(it.date)}` : ""}</span>`;
const phaseState = (p) => {
  const live = p.items.filter((i) => i.status === "live").length;
  if (live === p.items.length) return { key: "live", text: `${live} of ${live} live` };
  if (p.items.some((i) => i.status === "cooking")) return { key: "cooking", text: `${live} of ${p.items.length} live · cooking` };
  return { key: "planned", text: "Planned" };
};

let data = null, cur = 0;
function paintRail() {
  $("#rail").innerHTML = data.phases.map((p, i) => {
    const live = p.items.filter((x) => x.status === "live").length;
    const st = phaseState(p);
    return `<button role="tab" type="button" data-i="${i}" aria-selected="${i === cur}"><small>Phase ${p.n}</small><b>${esc(p.name)}</b><span class="rprog"><i style="width:${(live / p.items.length) * 100}%"></i></span><span class="st">${esc(st.text)}</span></button>`;
  }).join("");
  $$("#rail button").forEach((b) => (b.onclick = () => { cur = +b.dataset.i; history.replaceState(null, "", `#phase-${data.phases[cur].n}`); paint(); }));
}
function paint() {
  paintRail();
  const p = data.phases[cur];
  const live = p.items.filter((x) => x.status === "live").length;
  const st = phaseState(p);
  const ext = ico.arrowUR.replace("<svg", '<svg width="11" height="11"');
  $("#phase").innerHTML = `<div class="phase__h"><div><span class="chip ${st.key}"><i></i>Phase ${p.n} · ${LABEL[st.key] || st.text}</span><h2>${esc(p.name)}</h2><p>${esc(p.tagline)}</p></div><div class="count"><b>${live}/${p.items.length}</b>live</div></div>
    <div class="items">${p.items.map((it, i) => `<div class="item ${it.status === "live" ? "is-live" : ""}"><span class="no">${String(p.n)}.${String(i + 1).padStart(2, "0")}</span><div><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></div>
      <div class="meta">${chip(it)}${it.link && it.status === "live" ? `<a class="ulink" href="${esc(it.link)}"${/^https?:/.test(it.link) ? ' target="_blank" rel="noopener"' : ""}>Open ${ext}</a>` : ""}</div></div>`).join("")}</div>`;
}

async function boot() {
  try { data = await api("/api/roadmap"); }
  catch (e) { $("#phase").innerHTML = `<div class="notice notice--err" style="margin:20px">The roadmap did not load: ${esc(e.message)}</div>`; return; }
  const want = Number((location.hash.match(/phase-(\d)/) || [])[1]);
  const firstOpen = data.phases.findIndex((p) => p.items.some((i) => i.status !== "live"));
  cur = want ? Math.max(0, data.phases.findIndex((p) => p.n === want)) : Math.max(0, firstOpen);
  $("#rmFoot").innerHTML = `${esc(data.intro)} <a class="ulink" href="/verify">See the checks</a>. Updated ${fmtDate(data.updated)}.`;
  paint();
}
boot();
