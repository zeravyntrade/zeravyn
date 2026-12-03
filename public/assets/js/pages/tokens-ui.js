/* Shared token card / row renderers for Bundles, Discover and Portfolio.
   Every field comes from a Montra token card (api.montramarkets.xyz) or a
   token detail read; missing values render as "—". */
import { esc, safeUrl, fmtUsd, fmtPrice, fmtPct, fmtNum, fmtCompact, short, identicon, tokenUrl, tradeUrl, copy } from "/assets/js/core.js";

const GLYPH = "/assets/brand/mark.png?v=4";

// a token's socials as icon links: from the Markets list (t.socials) or its metadata (token detail, launches)
const SOC_ICO = {
  twitter: ['X', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/></svg>'],
  telegram: ['Telegram', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.5 3.6 2.9 10.8c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.4-1.5zM8.3 13.6l9.6-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4-1.6-4.9z"/></svg>'],
  website: ['Website', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/></svg>'],
  discord: ['Discord', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.6 5.3A16.6 16.6 0 0 0 15.5 4l-.5 1a15.4 15.4 0 0 0-6 0l-.5-1a16.6 16.6 0 0 0-4.1 1.3C1.8 9.2 1.1 13 1.4 16.7a16.7 16.7 0 0 0 5 2.5l1.1-1.7c-.6-.2-1.2-.5-1.7-.9l.4-.3a11.9 11.9 0 0 0 11.6 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.7a16.7 16.7 0 0 0 5-2.5c.4-4.3-.6-8-3-11.4zM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>'],
};
export function socialLinks(t, meta = null) {
  const s = t?.socials || meta || t?.metadata || {};
  return Object.entries(SOC_ICO).map(([k, [label, svg]]) => {
    const u = safeUrl(s[k]);
    return u ? `<a href="${esc(u)}" target="_blank" rel="noopener nofollow" title="${esc(label)}" aria-label="${esc(label)}">${svg}</a>` : "";
  }).join("");
}

export function ago(ms) {
  if (!ms) return "—";
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return Math.floor(s) + "s ago";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
}
const wei = (x) => (x == null ? null : Number(x) / 1e18);
export const feePct = (pips) => (pips == null ? "—" : (pips / 1e4).toFixed(pips % 100 ? 2 : 0) + "%");
const routeLabel = (k) => ({ creator: "Creator", holders: "Holders", splitter: "Split", wallet: "Wallet" })[k] || "—";

export function stageTag(t) {
  const st = t?.graduation?.stage;
  if (st === "graduated") return '<span class="tag tag--grad">Graduated</span>';
  if (st === "graduating") return '<span class="tag tag--live">Graduating</span>';
  return '<span class="tag tag--live">On curve</span>';
}

export function imgHtml(t, size = 56) {
  const u = safeUrl(t?.imageUrl);
  return u
    ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{innerHTML:this.dataset.fb}))" data-fb="${esc(identicon(t.address || t.symbol, size))}">`
    : identicon(t?.address || t?.symbol || "x", size);
}

function chg(t) {
  const c = t?.change24hPct;
  if (c == null || !isFinite(c)) return "";
  return ` <span class="${c < 0 ? "dn" : "up"}">${fmtPct(c)}</span> <em>24h</em>`;
}

/**
 * A token as a market card.
 *  opts.detail  — /api/token detail (adds description, socials, creator fees)
 *  opts.hero    — "fees" (creator fees, needs detail) | "mcap"
 *  opts.ours    — launched through ZERAVYN
 */
export function tokenCard(t, { detail = null, hero = "mcap", ours = false, burnPct = null } = {}) {
  if (!t) return "";
  const d = detail || {};
  const meta = d.metadata || {};
  const desc = d.description || meta.description || "";
  const quote = t.quote?.symbol || "HYPE";
  const usd = t.quote?.usd || null;
  const grad = t.graduation || {};
  const notGrad = grad.stage !== "graduated";
  const prog = Math.max(0, Math.min(100, (grad.progressBps || 0) / 100));
  let heroHtml;
  if (hero === "fees" && d.stats) {
    const earned = wei(d.stats.creatorFees) ?? 0;
    const claimed = wei(d.stats.creatorClaimed) ?? 0;
    heroHtml = `<div class="card__hero"><small>Creator fees earned</small><b>${fmtNum(earned, earned >= 100 ? 0 : 3)} ${esc(quote)}</b></div>
      <div class="kv kv--2"><div><small>Unclaimed (indexed)</small><b>${fmtNum(Math.max(0, earned - claimed), 3)} ${esc(quote)}</b></div><div><small>In dollars</small><b>${usd ? fmtUsd(earned * usd) : "—"}</b><div class="tiny">at today's ${esc(quote)} price</div></div></div>`;
  } else {
    heroHtml = `<div class="card__hero"><small>Market cap</small><b>${fmtUsd(t.marketCapUsd, { dp: 0 })}</b></div>
      <div class="kv kv--2"><div><small>24h volume</small><b>${fmtUsd(t.volume24hUsd, { dp: 0 })}</b></div><div><small>Holders</small><b>${fmtNum(t.holders)}</b><div class="tiny">${fmtNum(t.swaps)} swaps so far</div></div></div>`;
  }
  const socials = socialLinks(t, detail ? meta : null);
  const metaLine = desc
    ? `<p class="card__desc">${esc(desc)}</p>`
    : `<p class="card__desc">Launched ${ago(t.launchedAt)} · ${fmtNum(t.traders1h || 0)} wallets traded in the last hour · last trade ${ago(t.lastTradeAt)}</p>`;
  return `<article class="card" data-ca="${esc(t.address)}">
    <div class="card__head">
      <div class="card__img">${imgHtml(t)}</div>
      <div style="min-width:0">
        <div class="card__title"><h3 title="${esc(t.name)}">${esc(t.name)}</h3><span class="tick">$${esc(t.symbol)}</span><img class="glyph" src="${GLYPH}" alt="">${stageTag(t)}</div>
        <div class="launched"><span class="on">Launched on <b>Montra</b></span><span>Paired with ${esc(quote)}</span>${ours ? '<span class="tag tag--live">via ZERAVYN</span>' : ""}${burnPct ? `<span class="tag tag--burn">Buyback &amp; burn ${esc(String(burnPct))}%</span>` : ""}</div>
      </div>
    </div>
    <div class="card__ca"><span>${esc(short(t.address))}</span>${socials ? `<span class="socials">${socials}</span>` : ""}</div>
    ${metaLine}
    ${heroHtml}
    ${notGrad ? `<div class="prog"><i style="width:${prog.toFixed(1)}%"></i></div><div class="prog-l">Graduation progress ${prog.toFixed(1)}%</div>` : ""}
    <div class="kv"><div><small>Price</small><b>${fmtPrice(t.priceUsd)}${chg(t)}</b></div><div><small>1h volume</small><b>${fmtUsd(t.volume1hUsd, { compact: true })}</b></div><div><small>Trend</small><b>${t.trend == null ? "—" : fmtNum(t.trend, 1)}</b></div></div>
    <div class="kv"><div><small>Fee route</small><b>${routeLabel(t.recipientKind)}</b></div><div><small>Trading fee</small><b>${feePct(t.totalFeePips)}</b></div><div><small>Liquidity</small><b>${t.liquiditySealed ? "Sealed" : "Open"}</b></div></div>
    <div class="card__btns">
      <a class="btn btn--sm btn--mint" href="${esc(tradeUrl(t.address))}">Trade</a>
      <a class="btn btn--sm" href="${esc(tokenUrl(t.address))}" target="_blank" rel="noopener">Montra</a>
      <button class="btn btn--sm" type="button" data-copy="${esc(t.address)}">Copy CA</button>
    </div>
  </article>`;
}

export function tokenRows(list, { ours = false } = {}) {
  if (!list.length) return "";
  return `<div class="scrollx"><table class="rows"><thead><tr><th>Token</th><th>Stage</th><th>Price</th><th>24h</th><th>Market cap</th><th>24h volume</th><th>Holders</th><th>Fee</th><th>Launched</th><th></th></tr></thead><tbody>
  ${list.map((t) => `<tr>
    <td><div class="tok">${safeUrl(t.imageUrl) ? `<img src="${esc(safeUrl(t.imageUrl))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">${esc((t.symbol || "?").slice(0, 2))}</span>`}<div><b>${esc(t.name)}</b>${socialLinks(t) ? `<span class="tsoc">${socialLinks(t)}</span>` : ""}<div class="mono" style="font-size:11px;color:var(--text-muted)">$${esc(t.symbol)} · ${esc(short(t.address))}${ours ? " · via ZERAVYN" : ""}</div></div></div></td>
    <td>${stageTag(t)}</td>
    <td class="num">${fmtPrice(t.priceUsd)}</td>
    <td class="num" style="color:${t.change24hPct == null ? "var(--text-muted)" : t.change24hPct < 0 ? "var(--down)" : "var(--up)"}">${t.change24hPct == null ? "—" : fmtPct(t.change24hPct)}</td>
    <td class="num">${fmtUsd(t.marketCapUsd, { compact: true })}</td>
    <td class="num">${fmtUsd(t.volume24hUsd, { compact: true })}</td>
    <td class="num">${fmtNum(t.holders)}</td>
    <td class="num">${feePct(t.totalFeePips)}</td>
    <td class="num">${ago(t.launchedAt)}</td>
    <td><div style="display:flex;gap:6px"><a class="btn btn--sm" href="${esc(tradeUrl(t.address))}">Trade</a><button class="btn btn--sm btn--ghost" type="button" data-copy="${esc(t.address)}">CA</button></div></td>
  </tr>`).join("")}</tbody></table></div>`;
}

export function skeletonCards(n = 6) {
  return `<div class="cards">${Array.from({ length: n }, () => `<article class="card"><div class="card__head"><div class="card__img skel"></div><div style="flex:1"><div class="skel" style="height:18px;width:60%;margin-bottom:10px"></div><div class="skel" style="height:14px;width:40%"></div></div></div><div class="skel" style="height:70px;margin:22px 0"></div><div class="skel" style="height:44px"></div></article>`).join("")}</div>`;
}

/** Delegated copy buttons. */
export function bindCopy(root) {
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy]");
    if (b) copy(b.dataset.copy, "Contract address copied");
  });
}

export const css = `
[hidden]{display:none!important}
.card .tiny{font-size:11px;color:var(--text-muted);margin-top:5px}
.view-toggle{display:inline-flex}
.view-toggle button{font-family:var(--mono);font-weight:700;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--text-body);background:#041a17;border:1px solid var(--keyline);padding:12px 18px;cursor:pointer;position:relative}
.view-toggle button+button{border-left:0}
.view-toggle button[aria-pressed=true]{background:#08241f;color:var(--text-strong)}
.view-toggle button[aria-pressed=true]:after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;background:var(--mint)}
.filters-btn{display:inline-flex;align-items:center;gap:12px;height:44px;padding:0 18px;border:1px solid var(--keyline);background:#000403;color:var(--text-strong);font-family:var(--mono);font-weight:700;font-size:11.5px;letter-spacing:.06em;cursor:pointer}
.filters-btn svg{width:13px;height:13px;color:var(--mint)}
.filters-btn[aria-expanded=true]{border-color:var(--mint)}
.filter-row{display:none;gap:8px;flex-wrap:wrap;align-items:center;border:1px solid var(--keyline);background:#000403;padding:12px 14px;margin:-8px 0 20px}
.filter-row.is-open{display:flex}
.filter-row span{font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-muted);margin-right:6px}
.chipbtn{font-family:var(--mono);font-size:11px;color:var(--text-body);background:#041a17;border:1px solid var(--keyline);padding:7px 11px;cursor:pointer}
.chipbtn[aria-pressed=true]{border-color:var(--mint);color:var(--mint);background:#0b302a}
.note-line{font-family:var(--mono);font-size:11px;color:var(--text-muted);margin:-6px 0 20px;letter-spacing:.02em}
.more{display:flex;justify-content:center;margin-top:28px}
.empty .btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
@media (max-width:860px){.search{margin-left:0;max-width:none}}
`;
