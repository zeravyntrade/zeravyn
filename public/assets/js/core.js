/* ZERAVYN core: shell (header/footer), wallet on Elysium, halftone art
   renderer, number formatting, SVG charts. Plain ES module, no framework. */

export const ELYSIUM = {
  chainId: 99901,
  hex: "0x1863d",
  name: "Elysium",
  symbol: "HYPE",
  rpc: "https://rpc.elysium.kinetiq.xyz",
};
export const MONTRA = "https://montramarkets.xyz";
export const tokenUrl = (ca) => `${MONTRA}/token/${String(ca).toLowerCase()}`;
/** the token page on ZERAVYN: chart, buy and sell, profit and loss (inside the app when the visitor is in it) */
export const tradeUrl = (ca) => appPath(`/t/${ca}`);

/* the app (/app/…): the same pages inside the app shell. Links to those pages stay in the app. */
export const APP = /^\/app(\/|$)/.test(location.pathname);
const APP_RE = /^\/(t\/0x[0-9a-fA-F]{40}(\/(buy|sell)\/[0-9.]{1,12})?|launch|discover|fund|portfolio|fees|agent|agents|a\/[a-z0-9-]{2,24}|bundles|bundles\/new|verify|roadmap)$/;
export function appPath(href) {
  if (!APP || typeof href !== "string" || !href.startsWith("/") || href.startsWith("/app")) return href;
  const m = href.match(/^([^?#]*)(.*)$/);
  return APP_RE.test(m[1].replace(/\/$/, "")) ? "/app" + href : href;
}
/** the pathname without the /app prefix, so pages read their route the same way on the site and in the app */
export const routePath = () => location.pathname.replace(/^\/app(?=\/|$)/, "") || "/";
/** tokens opened recently, for the app's rail (public data only: address, ticker, image) */
export function rememberToken(t) {
  if (!t?.address) return;
  try {
    const list = JSON.parse(localStorage.getItem("zeravyn.recent") || "[]").filter((x) => x.address.toLowerCase() !== t.address.toLowerCase());
    list.unshift({ address: t.address, symbol: String(t.symbol || "").slice(0, 16), imageUrl: safeUrl(t.imageUrl) || "" });
    localStorage.setItem("zeravyn.recent", JSON.stringify(list.slice(0, 5)));
    dispatchEvent(new Event("zeravyn:recent"));
  } catch {}
}

const GLYPH = "/assets/brand/mark.png?v=4";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export { $, $$ };

/* ------------------------------------------------------------------ format */
export function fmtUsd(n, { compact = false, dp } = {}) {
  if (n == null || !isFinite(n)) return "—";
  if (n === 0) return "$0";
  const a = Math.abs(n);
  if (compact) {
    if (a >= 1e9) return (n < 0 ? "−$" : "$") + (a / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return (n < 0 ? "−$" : "$") + (a / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return (n < 0 ? "−$" : "$") + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + "K";
  }
  const d = dp ?? (a >= 100 ? 0 : a >= 1 ? 2 : 4);
  return (n < 0 ? "−$" : "$") + a.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function fmtNum(n, dp = 0) {
  if (n == null || !isFinite(n)) return "—";
  return Number(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}
export function fmtCompact(n) {
  if (n == null || !isFinite(n)) return "—";
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return fmtNum(n, a < 10 ? 2 : 0);
}
/** Small prices: $0.0₄7884 like the reference terminal style. */
export function fmtPrice(p) {
  if (p == null || !isFinite(p) || p <= 0) return "—";
  if (p >= 0.01) return "$" + p.toLocaleString("en-US", { maximumSignificantDigits: 4 });
  const s = p.toFixed(20);
  const m = s.match(/^0\.(0+)(\d{4})/);
  if (!m) return "$" + p.toPrecision(4);
  const zeros = m[1].length;
  const sub = String(zeros).split("").map((d) => "₀₁₂₃₄₅₆₇₈₉"[d]).join("");
  return `$0.0${sub}${m[2]}`;
}
export function fmtPct(n, dp = 1) {
  if (n == null || !isFinite(n)) return "—";
  return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(dp) + "%";
}
export const short = (a) => (a ? a.slice(0, 6) + "…" + a.slice(-4) : "");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function safeUrl(u) {
  try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch { return ""; }
}
export function ipfsToHttp(u) {
  if (!u) return "";
  if (u.startsWith("ipfs://")) return "https://ipfs.io/ipfs/" + u.slice(7);
  return safeUrl(u);
}

/* ------------------------------------------------------------------ api */
export async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { "content-type": "application/json" }, ...opts });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

/* ------------------------------------------------------------------ toast */
let toastT;
export function toast(msg, err = false) {
  let t = $(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.toggle("err", !!err);
  t.classList.add("is-on");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("is-on"), 3800);
}
export async function copy(text, label = "Copied") {
  try { await navigator.clipboard.writeText(text); toast(label); } catch { toast("Copy failed", true); }
}

/* ------------------------------------------------------------------ icons */
export const ico = {
  arrowUR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"><path d="M9 5h10v10M19 5L6 18"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"><path d="M9 5l7 7-7 7"/></svg>',
  chevD: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"><path d="M5 9l7 7 7-7"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M8 4h8v7H8zM4 20v-4h16v4"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/><path d="M12 15v2"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M7 17L17 7M9 7h8v8"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/></svg>',
  gh: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.6a10.4 10.4 0 0 0-3.3 20.3c.5.1.7-.2.7-.5v-1.8c-2.9.6-3.5-1.4-3.5-1.4-.5-1.2-1.2-1.5-1.2-1.5-.9-.6.1-.6.1-.6 1 .1 1.6 1.1 1.6 1.1.9 1.6 2.5 1.1 3.1.9.1-.7.4-1.1.7-1.4-2.3-.3-4.7-1.2-4.7-5.1 0-1.1.4-2.1 1.1-2.8-.1-.3-.5-1.3.1-2.8 0 0 .9-.3 2.9 1.1a10 10 0 0 1 5.2 0c2-1.4 2.9-1.1 2.9-1.1.6 1.5.2 2.5.1 2.8.7.8 1.1 1.7 1.1 2.8 0 4-2.4 4.8-4.7 5.1.4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10.4 10.4 0 0 0 12 1.6z"/></svg>',
  tg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.5 3.6 2.9 10.8c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.4-1.5zM8.3 13.6l9.6-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4-1.6-4.9z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/></svg>',
};
export const X_URL = "https://x.com/zeravyntrade";
export const TG_URL = "https://t.me/zeravyntrade";
export const GH_URL = "https://github.com/zeravyntrade/zeravyn";

/* ------------------------------------------------------------------ shell */
// trading, launching, the agent and the wallet pages live in the app (/app); the site header keeps the reading pages
const NAV = [
  { href: "/fees", label: "Fees" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/verify", label: "Verify" },
  { href: "/docs", label: "Docs" },
];

function headerHtml() {
  const path = location.pathname.replace(/\/$/, "") || "/";
  const nav = NAV.map((n) => {
    const on = path === n.href || (n.href !== "/" && path.startsWith(n.href + "/") && !(n.href === "/bundles" && path === "/bundles/new" && false));
    return `<a href="${n.href}"${on ? ' aria-current="page"' : ""}${n.isNew ? ' class="is-new"' : ""}>${n.label}</a>`;
  }).join("");
  return `<header class="bar" id="bar">
    <a class="bar__mark" href="/" aria-label="ZERAVYN home"><img src="${GLYPH}" alt="" width="46" height="32">ZERAVYN</a>
    <button class="bar__ca" id="barCa" type="button" hidden title="Copy the $ZERAV contract"><span class="k">$ZERAV</span><code></code>${ico.copy.replace("<svg", '<svg width="13" height="13"')}</button>
    <nav class="bar__nav" aria-label="Primary">${nav}</nav>
    <div class="bar__right">
      <div class="bar__social">
        <a class="bar__ico" href="${X_URL}" target="_blank" rel="noopener" aria-label="ZERAVYN on X">${ico.x.replace("<svg", '<svg width="15" height="15"')}</a>
        <a class="bar__ico" id="barTg" href="${TG_URL}" target="_blank" rel="noopener" aria-label="ZERAVYN on Telegram">${ico.tg.replace("<svg", '<svg width="16" height="16"')}</a>
        <a class="bar__ico" href="${GH_URL}" target="_blank" rel="noopener" aria-label="ZERAVYN on GitHub">${ico.gh.replace("<svg", '<svg width="15" height="15"')}</a>
      </div>
      <span class="bar__sep" aria-hidden="true"></span>
      <a class="bar__app" href="/app">${appIco.deck.replace("<svg", '<svg width="15" height="15"')}<span>Open app</span></a>
      <button class="bar__wallet" id="walletBtn" type="button" aria-haspopup="true"><img src="${GLYPH}" alt=""><span class="lbl">Connect wallet</span></button>
      <button class="bar__menu" id="menuBtn" type="button" aria-label="Menu">Menu</button>
    </div>
    <div class="drop" id="acctDrop"></div>
  </header>`;
}

function footerHtml() {
  const col = (h, items) => `<div><h4>${h}</h4><ul>${items.map(([t, href, soon]) => `<li>${href ? `<a href="${href}">${t}</a>` : `<span>${t}</span>`}${soon ? "<em>Coming soon</em>" : ""}</li>`).join("")}</ul></div>`;
  return `<footer class="foot">
    <div class="foot__art"></div>
    <div class="foot__grid">
      <div class="foot__brand"><a href="/"><img src="${GLYPH}" alt="">ZERAVYN</a><span>Elysium · Hyperliquid</span></div>
      ${col("App", [["Dashboard", "/app"], ["Markets", "/app/discover"], ["Launch a Token", "/app/launch"], ["Hyperintelligence", "/app/agent#feed"], ["Agent Trade", "/app/agent#agent"], ["Portfolio", "/app/portfolio"]])}
      ${col("Bundles", [["Explore Bundles", "/app/bundles"], ["Create a Bundle", "/app/bundles/new"], ["Fund a Bundle", "/app/fund"], ["Learn More", "/docs/bundles"]])}
      ${col("Agents", [["Every agent", "/app/agents"], ["Build your agent", "/app/agent#agent"], ["Launch your agent", "/docs/launch-your-agent"], ["How Hyperintelligence reads", "/docs/hyperintelligence"]])}
      ${col("Wallet", [["Your Positions", "/app/portfolio"], ["Claim Fees", "/app/portfolio#fees"], ["Your Launches", "/app/portfolio#launches"], ["Fund your wallet", "/app/fund"]])}
      ${col("Resources", [["Docs", "/docs"], ["$ZERAV fees", "/fees"], ["Roadmap", "/roadmap"], ["Verify", "/verify"], ["Contracts", "/docs/contracts"], ["Brand kit", null, 1], ["Risk disclosure", "/risk"]])}
      <div class="foot__social"><h4>Community</h4><ul><li><a href="${X_URL}" target="_blank" rel="noopener">${ico.x.replace("<svg", '<svg width="13" height="13"')}X · @zeravyntrade</a></li><li><a id="footTg" href="${TG_URL}" target="_blank" rel="noopener">${ico.tg.replace("<svg", '<svg width="13" height="13"')}<span>Telegram</span></a></li><li><a href="https://t.me/zeravAgent_bot" target="_blank" rel="noopener">${ico.tg.replace("<svg", '<svg width="13" height="13"')}Ask the ZERAVYN agent</a></li><li><a href="${GH_URL}" target="_blank" rel="noopener">${ico.gh.replace("<svg", '<svg width="13" height="13"')}GitHub · zeravyntrade</a></li></ul></div>
      <div class="foot__risk"><h4>Risk disclosure</h4><p>ZERAVYN is experimental software on a young network. Capital committed to a bundle is not returned, trading fees are not guaranteed, you can lose everything you put in, and nothing here is investment advice. <a class="ulink" href="/risk">Read the full risk disclosure</a></p></div>
    </div>
    <div class="foot__base">
      <span class="chip"><b>E</b>Built on Elysium · chain 99901</span>
      <span class="chip"><b>H</b>Settles to Hyperliquid (HyperEVM)</span>
      <span class="chip"><b>M</b>Tokens launch through Montra</span>
    </div>
  </footer>`;
}

// zeravyn.trade/<any page>#profile or #verify-x=<handle> opens the profile form (at the X step), once a wallet is connected
function deepProfile() {
  const m = /^#(profile|verify-x(?:=([A-Za-z0-9_]{1,15}))?)$/.exec(location.hash);
  if (!m) return;
  const go = () => { if (!wallet.address) return false; history.replaceState(null, "", location.pathname + location.search); openProfileModal({ xHandle: m[2] || "" }); return true; };
  setTimeout(() => { if (go()) return; const off = wallet.on(() => { if (go()) off(); }); openWalletModal(); }, 1200);
}
addEventListener("load", deepProfile);
export function mountShell({ footer = true } = {}) {
  if (APP) return mountApp();
  document.body.insertAdjacentHTML("afterbegin", ICO_DEFS + headerHtml());
  if (footer) document.body.insertAdjacentHTML("beforeend", footerHtml());
  const bar = $("#bar");
  const onScroll = () => bar.classList.toggle("is-stuck", scrollY > 30);
  onScroll(); addEventListener("scroll", onScroll, { passive: true });
  $("#menuBtn").onclick = () => bar.classList.toggle("is-open");
  $("#walletBtn").onclick = () => {
    if (!wallet.address) return openWalletModal();
    if (wallet.chainId !== ELYSIUM.chainId) return wallet.switchChain().then(() => toast("Wallet on Elysium")).catch((e) => toast(e?.message || "Switch refused", true));
    toggleDrop();
  };
  document.addEventListener("click", (e) => { if (!e.target.closest("#acctDrop,#walletBtn")) $("#acctDrop").classList.remove("is-open"); });
  wallet.restore();
  reveal();
  siteLinks();
}

/* ------------------------------------------------------------------ app shell
   A rail on the left (groups: deck, trade, launch, wallet), a top bar with token search, the HYPE price and the
   wallet, and a tab bar on phones. The icons are drawn from the mark: chrome-mint glyphs cut by one feather slit. */
const G = (d, extra = "") => `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="url(#zIco)" mask="url(#zCut)">${d}</g>${extra}</svg>`;
export const appIco = {
  deck: G('<path fill-rule="evenodd" d="M3 12c2.6-4.2 5.6-6 9-6s6.4 1.8 9 6c-2.6 4.2-5.6 6-9 6s-6.4-1.8-9-6zM12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM12 10.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z"/><path d="M.8 5.2l5.6 3-1.2-3.9zM23.2 5.2l-5.6 3 1.2-3.9zM.8 18.8l5.6-3-1.2 3.9zM23.2 18.8l-5.6-3 1.2 3.9z"/>'),
  markets: G('<path d="M5.2 3.5h1.6V7H9v8.5H6.8V20H5.2v-4.5H3V7h2.2zM11.2 2h1.6v4H15v6h-2.2v5h-1.6v-5H9V6h2.2zM17.2 7h1.6v3.5H21V18h-2.2v3h-1.6v-3H15v-7.5h2.2z"/>'),
  intel: G('<path d="M4.9 18.4A9 9 0 1 1 19.1 18.4l-2.1-1.9a6.2 6.2 0 1 0-10 0z"/><path d="M11 13.2l5.6-6.1 1.3 1.2-5.8 6z"/><circle cx="12" cy="13.6" r="2.3"/>'),
  agents: G('<circle cx="12" cy="6.2" r="3.1"/><circle cx="5.4" cy="17" r="3.1"/><circle cx="18.6" cy="17" r="3.1"/><path d="M10.6 8.9 6.9 14.3l-1.2-.8 3.7-5.4zM13.4 8.9l3.7 5.4 1.2-.8-3.7-5.4zM8.6 16.3h6.8v1.4H8.6z" opacity=".8"/>'),
  agent: G('<circle cx="12" cy="12" r="4.8"/><circle cx="20.2" cy="6.6" r="1.7"/><path fill-rule="evenodd" d="M1.6 15.4c-.9-2.3 3.1-6.1 8.9-8.4 5.8-2.3 11.3-2.3 12.2 0 .9 2.3-3.1 6.1-8.9 8.4-5.8 2.3-11.3 2.3-12.2 0zM3.3 14.8c.6 1.3 4.8 1.1 9.6-.8 4.8-1.9 8-4.6 7.4-5.9-.6-1.3-4.8-1.1-9.6.8-4.8 1.9-8 4.6-7.4 5.9z"/>'),
  launch: G('<path d="M3.5 20.5C4 12 9.5 4.6 20.5 3.5c-.6 3.6-2.9 6-6.4 7.2 1.3.1 2.4.3 3.3.7-1.9 2.7-4.6 4.1-8 4.3 1 .4 1.8.8 2.4 1.3C9.6 19 6.9 20.2 3.5 20.5z"/>'),
  bundles: G('<path d="M12 2.5l9.5 4.8L12 12.1 2.5 7.3z"/><path d="M4.5 10.6L12 14.4l7.5-3.8 2 1L12 16.4l-9.5-4.8z"/><path d="M4.5 15L12 18.8l7.5-3.8 2 1L12 20.8 2.5 16z"/>'),
  portfolio: G('<path fill-rule="evenodd" d="M3 7.5A2.5 2.5 0 0 1 5.5 5H17v2.5h1.5A2.5 2.5 0 0 1 21 10v8.5A2.5 2.5 0 0 1 18.5 21h-13A2.5 2.5 0 0 1 3 18.5zM15.2 12.2H21v4.6h-5.8a2.3 2.3 0 0 1 0-4.6zM16.4 14.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0z"/>'),
  fund: G('<path d="M10.6 2.5h2.8v7.8H17L12 15.8 7 10.3h3.6z"/><path d="M3 13.5h3V18h12v-4.5h3V21H3z"/>'),
  verify: G('<path fill-rule="evenodd" d="M12 1.8l8.6 3.4v6.1c0 5.3-3.6 9.4-8.6 10.9C7 20.7 3.4 16.6 3.4 11.3V5.2zM10.6 12.9l-2.7-2.7-1.8 1.8 4.5 4.5 7.3-7.3-1.8-1.8z"/>'),
  roadmap: G('<path d="M4 3h2.2v18H4z"/><path d="M7.2 4h11.6l-2.6 3.4 2.6 3.4H7.2z"/><path d="M7.2 13.2h7.6l-1.8 2.4 1.8 2.4H7.2z" opacity=".75"/>'),
  docs: G('<path fill-rule="evenodd" d="M5 2.5h9.5L19 7v14.5H5zM13.5 3.8V8H18zM7.8 11.2h8.4v1.6H7.8zM7.8 14.4h8.4V16H7.8zM7.8 17.6h5.6v1.6H7.8z"/>'),
  fees: G('<path fill-rule="evenodd" d="M12 5.8a6.2 6.2 0 1 0 0 12.4a6.2 6.2 0 1 0 0-12.4zM12 7.5a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM12 9.3a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 1 0 0-5.4z"/><path d="M.6 8.4l4.6 1.8v1.7L.6 11zM1.6 12.7l3.6.5v1.6l-3.6-.5zM23.4 8.4l-4.6 1.8v1.7l4.6-.9zM22.4 12.7l-3.6.5v1.6l3.6-.5z"/>'),
};
const ICO_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <linearGradient id="zIco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4fffc"/><stop offset=".42" stop-color="#97fce4"/><stop offset=".5" stop-color="#2a8c7e"/><stop offset=".62" stop-color="#5fd8c4"/><stop offset="1" stop-color="#b6c8ff"/></linearGradient>
  <mask id="zCut" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/><path d="M-2 19.2L26 8.6" stroke="#000" stroke-width="1.15"/></mask>
</defs></svg>`;
const sIco = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
  site: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>',
  fold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 5l-7 7 7 7"/></svg>',
  burger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 6h18M3 12h18M3 18h12"/></svg>',
};
const recentPicAsked = new Set();
const RAIL = [
  ["01", "Deck", [["/app", "deck", "Dashboard"]]],
  ["02", "Trade", [["/app/discover", "markets", "Markets"], ["/app/agent#feed", "intel", "Hyperintelligence"]]],
  ["03", "Agents", [["/app/agent#agent", "agent", "Agent Trade"], ["/app/agents", "agents", "All agents"]]],
  ["04", "Launch", [["/app/launch", "launch", "Launch a token"], ["/app/bundles", "bundles", "Bundles", "Soon"]]],
  ["05", "Wallet", [["/app/fund", "fund", "Fund"], ["/app/portfolio", "portfolio", "Portfolio"]]],
  ["06", "Trust", [["/app/verify", "verify", "Verify"], ["/app/fees", "fees", "$ZERAV fees"], ["/app/roadmap", "roadmap", "Roadmap"], ["/docs", "docs", "Docs"]]],
];
const TABS = [["/app", "deck", "Deck"], ["/app/discover", "markets", "Markets"], ["/app/launch", "launch", "Launch"], ["/app/agent#agent", "agent", "Agent"], ["/app/portfolio", "portfolio", "Wallet"]];
function routeName() {
  const r = routePath();
  if (r === "/") return "Dashboard";
  if (r.startsWith("/t/")) return "Trade";
  if (r.startsWith("/a/")) return "Agent";
  if (r === "/agents") return "Agents";
  if (r === "/agent") return location.hash === "#agent" ? "Agent Trade" : "Hyperintelligence";
  return { "/discover": "Markets", "/launch": "Launch a token", "/bundles": "Bundles", "/bundles/new": "New bundle", "/portfolio": "Portfolio", "/fund": "Fund", "/fees": "$ZERAV fees", "/verify": "Verify", "/roadmap": "Roadmap" }[r] || "ZERAVYN";
}
function railOn(href) {
  const [p, h] = href.split("#");
  const here = location.pathname.replace(/\/$/, "") || "/";
  if (p === "/app/agent") return here === p && (h === "agent") === (location.hash === "#agent");
  if (p === "/app/bundles") return here === p || here === "/app/bundles/new";
  if (p === "/app/agents") return here === p || here.startsWith("/app/a/");
  return here === p;
}
function appChrome() {
  const item = ([href, k, label, tag]) => `<a class="zrail__a" href="${href}" data-k="${k}"><i class="aico">${appIco[k]}</i><b>${label}</b>${tag ? `<em${tag === "Soon" ? ' class="soon"' : ""}>${tag}</em>` : ""}</a>`;
  const rail = `<aside class="zrail" id="zrail" aria-label="App">
    <a class="zrail__brand" href="/" aria-label="ZERAVYN home"><span class="zrail__mark"><img src="${GLYPH}" alt="" width="46" height="32"></span><span class="zrail__word">ZERAVYN<small>App · Elysium</small></span></a>
    <nav class="zrail__nav">${RAIL.map(([n, h, items]) => `<div class="zrail__grp"><span class="zrail__h"><i>${n}</i>${h}</span>${items.map(item).join("")}</div>`).join("")}
      <div class="zrail__grp" id="railRecent" hidden><span class="zrail__h"><i>${String(RAIL.length + 1).padStart(2, "0")}</i>Recent</span><div id="railRecentList"></div></div>
    </nav>
    <div class="zrail__foot">
      <div class="zrail__net" title="Elysium, chain 99901"><i class="zrail__pulse"></i><span>Elysium</span><b id="railBlock">…</b></div>
      <div class="zrail__links"><a href="/">${sIco.site}<span>Website</span></a><a href="/risk"><span>Risk</span></a>
        <a href="${X_URL}" target="_blank" rel="noopener" aria-label="X">${ico.x}</a><a id="barTg" href="${TG_URL}" target="_blank" rel="noopener" aria-label="Telegram">${ico.tg}</a><a href="${GH_URL}" target="_blank" rel="noopener" aria-label="GitHub">${ico.gh}</a></div>
      <button class="zrail__fold" id="railFold" type="button" aria-label="Collapse the menu">${sIco.fold}</button>
    </div>
  </aside>`;
  const top = `<header class="top" id="bar">
    <button class="top__burger" id="menuBtn" type="button" aria-label="Menu">${sIco.burger}</button>
    <a class="top__brand" href="/" aria-label="ZERAVYN home"><img src="${GLYPH}" alt="" width="46" height="32"></a>
    <div class="top__crumb"><small>ZERAVYN App</small><b id="topCrumb">${routeName()}</b></div>
    <div class="top__search" id="topSearch">${sIco.search}<input id="appSearch" type="search" autocomplete="off" spellcheck="false" placeholder="Search a token: name, ticker or contract" aria-label="Search a token"><kbd>/</kbd><div class="top__res" id="appRes" role="listbox" hidden></div></div>
    <button class="bar__ca" id="barCa" type="button" hidden title="Copy the $ZERAV contract"><span class="k">$ZERAV</span><code></code>${ico.copy.replace("<svg", '<svg width="13" height="13"')}</button>
    <button class="top__px" id="topBal" type="button" hidden title="Your HYPE on Elysium"><small>Balance</small><b id="topPx">—</b></button>
    <a class="btn btn--sm btn--ghost top__launch" href="/app/launch">${appIco.launch.replace("<svg", '<svg width="15" height="15"')}Launch</a>
    <button class="bar__wallet" id="walletBtn" type="button" aria-haspopup="true"><img src="${GLYPH}" alt=""><span class="lbl">Connect wallet</span></button>
    <div class="drop" id="acctDrop"></div>
  </header>`;
  const tabs = `<nav class="tabbar" aria-label="App">${TABS.map(([href, k, label]) => `<a href="${href}" data-k="${k}"><i class="aico">${appIco[k]}</i><span>${label}</span></a>`).join("")}</nav>`;
  return ICO_DEFS + rail + top + tabs + '<div class="zrail__scrim" id="railScrim"></div>';
}
function paintRail() {
  $$(".zrail__a,.tabbar a").forEach((a) => a.toggleAttribute("aria-current", railOn(a.getAttribute("href"))));
  const c = $("#topCrumb"); if (c) c.textContent = routeName();
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem("zeravyn.recent") || "[]").slice(0, 4); } catch {}
  const box = $("#railRecent");
  // a token visited before Montra had indexed its picture: look it up once and keep it
  for (const t of recent.filter((x) => !x.imageUrl && !recentPicAsked.has(x.address.toLowerCase()))) {
    recentPicAsked.add(t.address.toLowerCase());
    api(`/api/tokens?search=${t.address}&limit=1`).then((j) => {
      const hit = (j?.tokens || []).find((x) => String(x.address || "").toLowerCase() === t.address.toLowerCase());
      if (!hit?.imageUrl) return;
      const all = JSON.parse(localStorage.getItem("zeravyn.recent") || "[]");
      const row = all.find((x) => x.address.toLowerCase() === t.address.toLowerCase());
      if (row) { row.imageUrl = hit.imageUrl; localStorage.setItem("zeravyn.recent", JSON.stringify(all)); paintRail(); }
    }).catch(() => {});
  }
  if (box) {
    box.hidden = !recent.length;
    $("#railRecentList").innerHTML = recent.map((t) => `<a class="zrail__a zrail__tok" href="/app/t/${esc(t.address)}"${location.pathname.toLowerCase().startsWith("/app/t/" + t.address.toLowerCase()) ? " aria-current" : ""}>${t.imageUrl ? `<img src="${esc(t.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">${esc((t.symbol || "?").slice(0, 2))}</span>`}<b>$${esc(t.symbol || short(t.address))}</b></a>`).join("");
  }
}
function appSearch() {
  const inp = $("#appSearch"), res = $("#appRes"), box = $("#topSearch");
  let seq = 0, timer = null, items = [], sel = 0;
  const go = (it) => { if (it) location.href = `/app/t/${it.address}`; };
  const paint = () => {
    res.hidden = !items.length && !inp.value.trim();
    if (!items.length) { res.innerHTML = inp.value.trim() ? `<div class="top__none">No Elysium token matches "${esc(inp.value.trim().slice(0, 40))}".</div>` : ""; return; }
    res.innerHTML = items.map((t, i) => `<a class="top__hit${i === sel ? " is-sel" : ""}" href="/app/t/${esc(t.address)}" role="option">${safeUrl(t.imageUrl) ? `<img src="${esc(safeUrl(t.imageUrl))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">${esc((t.symbol || "?").slice(0, 2))}</span>`}<span><b>$${esc(t.symbol || "?")}</b><small>${esc(t.name || "")}</small></span><span class="r"><b>${t.marketCapUsd != null ? fmtUsd(t.marketCapUsd, { compact: true }) : "—"}</b><small>${esc(short(t.address))}</small></span></a>`).join("");
  };
  const run = async () => {
    const q = inp.value.trim(), my = ++seq;
    if (!q) { items = []; return paint(); }
    if (/^0x[0-9a-fA-F]{40}$/.test(q)) {
      const card = await api(`/api/token/${q}`).catch(() => null);
      if (my !== seq) return;
      items = [card?.address ? card : { address: q, symbol: "Open", name: "this contract" }]; sel = 0; return paint();
    }
    const r = await api(`/api/tokens?search=${encodeURIComponent(q.replace(/^\$/, "").slice(0, 40))}&limit=7`).catch(() => ({ tokens: [] }));
    if (my !== seq) return;
    items = r.tokens || []; sel = 0; paint();
  };
  inp.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 220); });
  inp.addEventListener("focus", () => { box.classList.add("is-focus"); if (inp.value.trim()) paint(); });
  inp.addEventListener("blur", () => setTimeout(() => { box.classList.remove("is-focus"); res.hidden = true; }, 160));
  inp.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (items.length) { sel = (sel + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length; paint(); } }
    else if (e.key === "Enter") { e.preventDefault(); if (items.length) go(items[sel]); else run().then(() => go(items[0])); }
    else if (e.key === "Escape") { inp.blur(); }
  });
  addEventListener("keydown", (e) => { if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); inp.focus(); } });
}
function appLive() {
  let last = null, lastAddr = null;
  const bal = async () => {
    const box = $("#topBal"), el = $("#topPx");
    if (!box || !el) return;
    const a = wallet.address;
    if (!a) { box.hidden = true; last = null; lastAddr = null; return; }
    box.hidden = false;
    if (a !== lastAddr) { el.textContent = "—"; last = null; lastAddr = a; }
    if (document.hidden) return;
    const [b, price] = await Promise.all([wallet.balance(), api("/api/hype").then((r) => r.price).catch(() => null)]);
    if (wallet.address !== a || b == null) return;
    el.innerHTML = `${fmtNum(b, b >= 1000 ? 0 : b >= 100 ? 2 : 4)} HYPE${price > 0 ? ` <i>(${esc(fmtUsd(b * price, { dp: 2 }))})</i>` : ""}`;
    if (last != null && b !== last) { el.classList.remove("up", "down"); void el.offsetWidth; el.classList.add(b > last ? "up" : "down"); }
    last = b;
  };
  $("#topBal").onclick = (e) => { e.stopPropagation(); $("#walletBtn").click(); };
  wallet.on(() => bal());
  addEventListener("focus", () => bal());
  const blk = async () => {
    if (document.hidden) return;
    try {
      const r = await fetch(ELYSIUM.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }), signal: AbortSignal.timeout(8000) }).then((x) => x.json());
      const n = parseInt(r.result, 16);
      if (n > 0) { $("#railBlock").textContent = "#" + fmtNum(n); $(".zrail__net").classList.remove("is-down"); }
    } catch { $(".zrail__net")?.classList.add("is-down"); }
  };
  bal(); blk();
  setInterval(bal, 15_000); setInterval(blk, 6_000);
}
function mountApp() {
  document.body.classList.add("is-app");
  document.body.insertAdjacentHTML("afterbegin", appChrome());
  if (localStorage.getItem("zeravyn.rail") === "fold") document.body.classList.add("zrail-fold");
  // links to pages that live in the app stay in the app (pages keep their plain /launch, /t/… links)
  const fix = (e) => { const a = e.target.closest?.("a[href]"); if (!a) return; const h = a.getAttribute("href"); const n = appPath(h); if (n !== h) a.setAttribute("href", n); };
  for (const t of ["pointerdown", "mouseover", "focusin", "click", "auxclick", "contextmenu"]) document.addEventListener(t, fix, true);
  // a rail link to the page already open (only the hash differs): no reload, the page reacts to hashchange
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a.zrail__a,.tabbar a"); if (!a) return;
    document.body.classList.remove("zrail-open");
  });
  $("#railFold").onclick = () => { const f = document.body.classList.toggle("zrail-fold"); localStorage.setItem("zeravyn.rail", f ? "fold" : "open"); };
  $("#menuBtn").onclick = () => document.body.classList.toggle("zrail-open");
  $("#railScrim").onclick = () => document.body.classList.remove("zrail-open");
  $("#walletBtn").onclick = () => {
    if (!wallet.address) return openWalletModal();
    if (wallet.chainId !== ELYSIUM.chainId) return wallet.switchChain().then(() => toast("Wallet on Elysium")).catch((e) => toast(e?.message || "Switch refused", true));
    toggleDrop();
  };
  document.addEventListener("click", (e) => { if (!e.target.closest("#acctDrop,#walletBtn")) $("#acctDrop").classList.remove("is-open"); });
  const bar = $("#bar");
  const onScroll = () => bar.classList.toggle("is-stuck", scrollY > 8);
  onScroll(); addEventListener("scroll", onScroll, { passive: true });
  for (const ev of ["hashchange", "zeravyn:route", "zeravyn:recent"]) addEventListener(ev, paintRail);
  paintRail();
  if (matchMedia("(max-width:600px)").matches) $("#appSearch").placeholder = "Search a token or contract";
  appSearch();
  appLive();
  wallet.restore();
  reveal();
  siteLinks();
}

/* official links and the $ZERAV contract, from config/site.json (one place, also read by the Telegram bot) */
async function siteLinks() {
  let c = null;
  try { c = await (await fetch("/api/site", { cache: "no-store" })).json(); } catch { return; }
  const tgA = $("#footTg");
  if (tgA && c.telegram) { tgA.href = c.telegram; tgA.querySelector("span").textContent = "Telegram community"; }
  const tgB = $("#barTg");
  if (tgB && c.telegram) tgB.href = c.telegram;
  if (!/^0x[0-9a-fA-F]{40}$/.test(c.ca || "")) return;
  const copy = async (btn) => { try { await navigator.clipboard.writeText(c.ca); btn.classList.add("is-copied"); setTimeout(() => btn.classList.remove("is-copied"), 1400); } catch {} };
  const chip = $("#barCa");
  if (chip) { chip.querySelector("code").textContent = c.ca; chip.hidden = false; chip.onclick = () => copy(chip); }
  for (const box of [$("#heroCa")]) if (box) { box.querySelector("code").textContent = c.ca; box.classList.add("is-live"); box.onclick = () => copy(box); box.title = "Copy the $ZERAV contract"; }
  // hero: a copy button and where to buy (every one of these lists Elysium tokens by their contract address)
  const hc = $("#heroCopy");
  if (hc) { hc.hidden = false; hc.onclick = (e) => { e.stopPropagation(); copy($("#heroCa")); }; }
  const hb = $("#heroBuy");
  if (hb) {
    const ca = c.ca, lc = ca.toLowerCase();
    const where = [["Buy on ZERAVYN", `/t/${ca}`, true], ["Montra", `https://montramarkets.xyz/token/${lc}`], ["fomo", `https://fomo.family/tokens/elysium/${ca}`], ["Pump.fun", `https://pump.fun/coin/${ca}`], ["GMGN", `https://gmgn.ai/elysium/token/${ca}`]];
    hb.innerHTML = where.map(([t, u, own]) => `<a class="btn btn--sm ${own ? "btn--mint" : "btn--ghost"}" href="${u}"${own ? "" : ' target="_blank" rel="noopener"'}>${t}${own ? "" : ` ${ico.arrowUR.replace("<svg", '<svg width="11" height="11"')}`}</a>`).join("");
    hb.hidden = false;
  }
}

function toggleDrop() {
  const d = $("#acctDrop");
  const a = wallet.address;
  const pr = a ? PROF.get(a.toLowerCase())?.p : null;
  d.innerHTML = a
    ? `<div class="drop__me">${avatarHtml(pr, a, 40)}<span><b>${esc(pr?.name || "No name yet")}${offMark(pr)}</b><small>${short(a)} · ${wallet.chainId === ELYSIUM.chainId ? "Elysium" : "Wrong network"}</small>${xBadge(pr)}</span></div>
       <button id="dropProf">${pr?.name ? "Edit profile" : "Set up your profile"}</button>
       <div class="row"><span id="dropBal">…</span><small>HYPE on Elysium</small></div><hr>
       <a href="${appPath("/portfolio")}">Portfolio</a><a href="${appPath("/portfolio")}#launches">Your launches</a><a href="${appPath("/fund")}">Fund your wallet</a>
       ${wallet.chainId !== ELYSIUM.chainId ? '<button id="dropSwitch">Switch to Elysium</button>' : ""}
       <button id="dropCopy">Copy address</button><button id="dropOut">Disconnect</button>`
    : `<button id="dropConnect">Connect wallet</button><hr><a href="/docs">Docs</a><a href="/risk">Risk disclosure</a>`;
  d.classList.toggle("is-open");
  $("#dropConnect")?.addEventListener("click", openWalletModal);
  $("#dropOut")?.addEventListener("click", () => { wallet.disconnect(); d.classList.remove("is-open"); });
  $("#dropCopy")?.addEventListener("click", () => copy(a, "Address copied"));
  $("#dropProf")?.addEventListener("click", () => { d.classList.remove("is-open"); openProfileModal(); });
  $("#dropSwitch")?.addEventListener("click", () => wallet.switchChain().catch((e) => toast(e.message, true)));
  if (a) Promise.all([wallet.balance(), api("/api/hype").then((r) => r.price).catch(() => null)]).then(([b, price]) => { const el = $("#dropBal"); if (el) el.innerHTML = b == null ? "—" : `${fmtNum(b, 4)} HYPE${price > 0 ? ` <i class="usd">(${esc(fmtUsd(b * price, { dp: 2 }))})</i>` : ""}`; });
}

/* ------------------------------------------------------------------ profiles
   A name, picture, bio and X handle per wallet (lib/profiles.mjs). Saving signs the exact fields with personal_sign:
   free, no transaction, and nobody else can change a wallet's profile. */
const PROF = new Map();
export async function getProfile(addr, fresh = false) {
  if (!addr) return null;
  const k = addr.toLowerCase(), c = PROF.get(k);
  if (c && !fresh && Date.now() - c.at < 120_000) return c.p;
  try { const p = await api(`/api/profile/${addr}`); PROF.set(k, { p, at: Date.now() }); return p; } catch { return c?.p || null; }
}
/** the Official mark: only on the team's own wallets (config/team.json, decided by the server) */
export const offMark = (p, s = 14) => (p?.official && p?.name
  ? `<span class="offm" title="Official ZERAVYN wallet" aria-label="Official"><svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="#97FCE4" d="M12 1.5l3 3.2 4.3-.4.4 4.3 3.2 3-3.2 3.4-.4 4.3-4.3-.4-3 3.1-3.1-3.1-4.3.4-.4-4.3L.9 11.6l3.3-3 .3-4.3 4.4.4z"/><path fill="#012a24" d="M10.4 15.6l-3.5-3.5 1.6-1.6 1.9 1.9 5.1-5.1 1.6 1.6z"/></svg></span>`
  : "");
/** a verified X account (proved with a signed code posted from that account): a link, or a plain mark inside links */
const XV_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5l3 3.2 4.3-.4.4 4.3 3.2 3-3.2 3.4-.4 4.3-4.3-.4-3 3.1-3.1-3.1-4.3.4-.4-4.3L.9 11.6l3.2-3 .4-4.3 4.3.4z"/><path d="M7.6 12.2l3 3 5.8-6" fill="none" stroke="#001512" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export function xBadge(p, { link = true } = {}) {
  const h = p?.xVerified?.handle;
  if (!h || !/^[A-Za-z0-9_]{1,15}$/.test(h)) return "";
  const inner = `${XV_ICON}@${esc(h)}`;
  return link ? `<a class="xvb" href="https://x.com/${esc(h)}" target="_blank" rel="noopener" title="X account verified on ZERAVYN">${inner}</a>` : `<span class="xvb" title="X account verified on ZERAVYN">${inner}</span>`;
}
export function avatarHtml(p, addr, size = 28) {
  return p?.avatar ? `<img class="pfp" src="${esc(p.avatar)}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px">` : `<span class="pfp" style="width:${size}px;height:${size}px">${identicon(addr || "x", size)}</span>`;
}
function askProfile(p) {
  // on the app's dashboard (never over a launch or a trade), a wallet without a name is offered the profile form once
  if (!APP || routePath() !== "/" || !p || p.name || !wallet.address) return;
  const k = "zeravyn.pask." + wallet.address.toLowerCase();
  if (localStorage.getItem(k)) return;
  localStorage.setItem(k, "1");
  setTimeout(() => openProfileModal({ first: true }), 700);
}
const NAME_OK = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/;
const enc = new TextEncoder();
const toHex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (u8) => toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", u8)));
const b64bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export async function squarePic(file) {
  if (!/^image\//.test(file.type)) throw new Error("Pick an image file.");
  if (file.size > 15e6) throw new Error("That picture is over 15 MB.");
  let src;
  try { src = await createImageBitmap(file); } catch { src = await loadImg(URL.createObjectURL(file)); }
  const w = src.width, h = src.height, s = Math.min(w, h), c = document.createElement("canvas");
  c.width = c.height = 320;
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  g.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 320, 320);
  let url = c.toDataURL("image/webp", 0.86);
  if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", 0.88);
  return url;
}
export async function openProfileModal({ first = false, xHandle = "" } = {}) {
  if (!wallet.address) return openWalletModal();
  const addr = wallet.address.toLowerCase();
  const p = (await getProfile(addr, true)) || {};
  let pic = p.avatar ? "keep" : null, preview = p.avatar || null;
  $("#profModal")?.remove();
  const m = document.createElement("div");
  m.className = "modal is-open"; m.id = "profModal";
  m.innerHTML = `<div class="modal__box prof" role="dialog" aria-modal="true" aria-labelledby="pfT"><button class="modal__x" type="button" aria-label="Close">×</button>
    <span class="prof__k">${first ? "Welcome to ZERAVYN" : "Profile"}</span>
    <h3 id="pfT">${first ? "Set up your profile" : "Your profile"}</h3>
    <p>Your name and picture show next to your wallet across ZERAVYN. Saving asks your wallet for a signature: free, no transaction.</p>
    <div class="prof__row">
      <button class="prof__pic" id="pfPic" type="button" aria-label="Choose a picture"><span id="pfPrev"></span><em>Change</em></button>
      <div class="prof__meta"><b>${short(addr)}</b><small>PNG, JPEG or WebP. Cropped to a square.</small><div><button type="button" class="prof__lnk" id="pfUp">Upload picture</button><button type="button" class="prof__lnk" id="pfRm">Remove</button></div></div>
      <input type="file" id="pfFile" accept="image/png,image/jpeg,image/webp" hidden>
    </div>
    <label class="prof__f"><span>Name</span><input id="pfName" maxlength="24" autocomplete="nickname" spellcheck="false" placeholder="How people see you" value="${esc(p.name || "")}"><small>2 to 24 letters, numbers, spaces, dots, dashes or underscores.</small></label>
    <div class="prof__f"><span>X account <em>optional · verified</em></span><div id="pfXBox"></div></div>
    <label class="prof__f"><span>Bio <em>optional</em></span><input id="pfBio" maxlength="160" placeholder="One line about you" value="${esc(p.bio || "")}"><small><b id="pfBioN">0</b> / 160</small></label>
    <div class="notice notice--err prof__err" id="pfErr" hidden></div>
    <div class="prof__btns"><button class="btn btn--mint" type="button" id="pfSave">Save profile</button><button class="btn btn--ghost" type="button" id="pfSkip">${first ? "Skip for now" : "Cancel"}</button></div></div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".modal__x")) close(); });
  const onKey = (e) => { if (e.key === "Escape" && document.body.contains(m)) { close(); removeEventListener("keydown", onKey); } };
  addEventListener("keydown", onKey);
  $("#pfSkip", m).onclick = close;
  const paintPic = () => { $("#pfPrev", m).innerHTML = preview ? `<img src="${esc(preview)}" alt="">` : identicon(addr, 84); $("#pfRm", m).hidden = !preview; };
  const bioN = () => { $("#pfBioN", m).textContent = $("#pfBio", m).value.length; };
  const err = (t) => { const e = $("#pfErr", m); e.hidden = !t; e.textContent = t || ""; };
  paintPic(); bioN();
  $("#pfBio", m).oninput = bioN;
  // X: post a code from the account, paste the post, sign. The badge shows only once the server has read the post back.
  const sign = (msg) => (wallet.provider || window.ethereum).request({ method: "personal_sign", params: ["0x" + toHex(enc.encode(msg)), wallet.address] });
  const refused = (e) => e?.code === 4001 || /reject|denied/i.test(e?.message || "");
  const keep = (saved) => { Object.assign(p, saved); PROF.set(addr, { p: saved, at: Date.now() }); paintWallet(); dispatchEvent(new CustomEvent("zeravyn:profile", { detail: saved })); };
  const paintX = (step = 0, handle = "", code = null) => {
    const box = $("#pfXBox", m);
    if (p.xVerified) {
      box.innerHTML = `<div class="xl xl--on">${xBadge(p)}<small>Verified ${esc(new Date(p.xVerified.at).toISOString().slice(0, 10))} · <a href="${esc(p.xVerified.tweet)}" target="_blank" rel="noopener">the post</a></small><button type="button" class="prof__lnk" id="pfXOff">Unlink</button></div>`;
      $("#pfXOff", m).onclick = async (e) => {
        const b = e.currentTarget; b.disabled = true; b.textContent = "Sign in your wallet…"; err("");
        try { const issued = new Date().toISOString(); const signature = await sign(`ZERAVYN X unlink\nWallet: ${addr}\nIssued: ${issued}`); keep(await api("/api/profile/x/unlink", { method: "POST", body: JSON.stringify({ address: addr, issued, signature }) })); toast("X account unlinked"); paintX(); }
        catch (x) { err(refused(x) ? "Signature refused. Nothing changed." : x?.message || "Unlinking failed."); b.disabled = false; b.textContent = "Unlink"; }
      };
      return;
    }
    if (step === 0) {
      box.innerHTML = `<div class="xl"><span class="prof__x"><b>@</b><input id="pfXH" maxlength="40" spellcheck="false" placeholder="your X handle" value="${esc((p.x || "").replace(/^@/, ""))}"></span><button type="button" class="btn btn--sm" id="pfXGo">Verify</button></div><small class="xl__note">A verified @handle shows next to your wallet, your agent and your launches, so people know who is behind them.</small>`;
      $("#pfXH", m).oninput = (e) => { const v = e.target.value.replace(/^@+/, ""); if (v !== e.target.value) e.target.value = v; };
      $("#pfXGo", m).onclick = async () => {
        const h = $("#pfXH", m).value.trim().replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];
        if (!/^[A-Za-z0-9_]{1,15}$/.test(h)) return err("An X handle is up to 15 letters, numbers or underscores.");
        err("");
        try { paintX(1, h, await api(`/api/profile/${addr}/xcode`)); } catch (x) { err(x?.message || "Could not get a code. Try again."); }
      };
      return;
    }
    box.innerHTML = `<div class="xl__steps">
      <div class="xl__s"><b>1</b><div><p>Post this from <strong>@${esc(handle)}</strong>. Keep the code in it.</p><textarea readonly rows="4" id="pfXT">${esc(code.text)}</textarea>
        <div class="row"><a class="btn btn--sm btn--mint" href="https://x.com/intent/post?text=${encodeURIComponent(code.text)}" target="_blank" rel="noopener">Post on X</a><button type="button" class="btn btn--sm btn--ghost" id="pfXCopy">Copy text</button></div></div></div>
      <div class="xl__s"><b>2</b><div><p>Paste the link of your post, then sign. Free, no transaction.</p><input id="pfXU" spellcheck="false" placeholder="https://x.com/${esc(handle)}/status/…">
        <div class="row"><button type="button" class="btn btn--sm btn--mint" id="pfXOk">Check and sign</button><button type="button" class="prof__lnk" id="pfXBack">Change handle</button></div></div></div></div>`;
    $("#pfXCopy", m).onclick = () => copy(code.text, "Post text copied");
    $("#pfXBack", m).onclick = () => { err(""); paintX(0); };
    $("#pfXOk", m).onclick = async (e) => {
      const b = e.currentTarget, tweet = $("#pfXU", m).value.trim();
      if (!/^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status(es)?\/\d+/.test(tweet)) return err(`Paste the link of your post, like https://x.com/${handle}/status/1234567890.`);
      if (!wallet.address || wallet.address.toLowerCase() !== addr) return err("The connected wallet changed. Close this and open it again.");
      err(""); b.disabled = true; b.textContent = "Sign in your wallet…";
      try {
        const issued = new Date().toISOString();
        const signature = await sign(`ZERAVYN X link\nWallet: ${addr}\nX: @${handle}\nCode: ${code.code}\nIssued: ${issued}`);
        b.textContent = "Reading your post…";
        keep(await api("/api/profile/x", { method: "POST", body: JSON.stringify({ address: addr, handle, tweet, issued, signature }) }));
        toast(`@${p.xVerified?.handle || handle} verified`);
        paintX();
      } catch (x) { err(refused(x) ? "Signature refused. Nothing was saved." : x?.message || "Verifying failed."); b.disabled = false; b.textContent = "Check and sign"; }
    };
  };
  paintX();
  // opened from a link like zeravyn.trade/app#verify-x=handle: straight to the X step with the handle filled in
  if (xHandle && !p.xVerified && $("#pfXH", m)) { $("#pfXH", m).value = xHandle; $("#pfXGo", m).click(); }
  const pick = () => $("#pfFile", m).click();
  $("#pfPic", m).onclick = pick; $("#pfUp", m).onclick = pick;
  $("#pfRm", m).onclick = () => { pic = null; preview = null; paintPic(); };
  $("#pfFile", m).onchange = async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try { err(""); pic = await squarePic(f); preview = pic; paintPic(); } catch (x) { err(x.message || "That picture could not be read."); }
  };
  m.addEventListener("dragover", (e) => { e.preventDefault(); });
  m.addEventListener("drop", async (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) { try { err(""); pic = await squarePic(f); preview = pic; paintPic(); } catch (x) { err(x.message); } } });
  setTimeout(() => $("#pfName", m).focus(), 50);
  $("#pfSave", m).onclick = async () => {
    const btn = $("#pfSave", m);
    const name = $("#pfName", m).value.trim().replace(/\s+/g, " ");
    const x = p.xVerified?.handle || "";
    const bio = $("#pfBio", m).value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    if (!NAME_OK.test(name)) return err("A name is 2 to 24 letters, numbers, spaces, dots, dashes or underscores.");
    if (x && !/^[A-Za-z0-9_]{1,15}$/.test(x)) return err("An X handle is up to 15 letters, numbers or underscores.");
    if (!wallet.address || wallet.address.toLowerCase() !== addr) return err("The connected wallet changed. Close this and open it again.");
    err(""); btn.disabled = true; btn.textContent = "Sign in your wallet…";
    try {
      const picHash = pic === "keep" ? p.picHash || "none" : pic ? await sha256(b64bytes(pic.split(",")[1])) : "none";
      const issued = new Date().toISOString();
      const msg = `ZERAVYN profile\nWallet: ${addr}\nName: ${name}\nX: ${x || "none"}\nBio SHA-256: ${await sha256(enc.encode(bio))}\nPicture SHA-256: ${picHash}\nIssued: ${issued}`;
      const signature = await (wallet.provider || window.ethereum).request({ method: "personal_sign", params: ["0x" + toHex(enc.encode(msg)), wallet.address] });
      btn.textContent = "Saving…";
      const saved = await api("/api/profile", { method: "POST", body: JSON.stringify({ address: addr, name, x, bio, picture: pic, issued, signature }) });
      PROF.set(addr, { p: saved, at: Date.now() });
      paintWallet();
      dispatchEvent(new CustomEvent("zeravyn:profile", { detail: saved }));
      toast("Profile saved");
      close();
    } catch (e) {
      err(e?.code === 4001 || /reject|denied/i.test(e?.message || "") ? "Signature refused. Nothing was saved." : e?.message || "Saving failed.");
      btn.disabled = false; btn.textContent = "Save profile";
    }
  };
}

/* ------------------------------------------------------------------ wallet (EIP-1193 + EIP-6963) */
const providers = new Map();
addEventListener("eip6963:announceProvider", (e) => { const d = e.detail; if (d?.info?.uuid) providers.set(d.info.uuid, d); });
dispatchEvent(new Event("eip6963:requestProvider"));

export const wallet = {
  address: null,
  chainId: null,
  provider: null,
  listeners: new Set(),
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  emit() { this.listeners.forEach((f) => { try { f(this); } catch (e) { console.error(e); } }); paintWallet(); },
  async connect(p) {
    p = p || window.ethereum;
    if (!p) throw new Error("No browser wallet found. Install MetaMask, Rabby or another EVM wallet.");
    const accts = await p.request({ method: "eth_requestAccounts" });
    this.provider = p;
    this.address = accts?.[0] || null;
    this.chainId = parseInt(await p.request({ method: "eth_chainId" }), 16);
    this.bind();
    localStorage.setItem("zeravyn.wallet", "1");
    this.emit();
    if (this.chainId !== ELYSIUM.chainId) await this.switchChain().catch(() => {});
    return this.address;
  },
  bind() {
    if (!this.provider || this._bound === this.provider) return;
    this._bound = this.provider;
    this.provider.on?.("accountsChanged", (a) => { this.address = a?.[0] || null; this.emit(); });
    this.provider.on?.("chainChanged", (c) => { this.chainId = parseInt(c, 16); this.emit(); });
  },
  async restore() {
    if (localStorage.getItem("zeravyn.wallet") !== "1") return;
    const p = [...providers.values()][0]?.provider || window.ethereum;
    if (!p) return;
    try {
      const accts = await p.request({ method: "eth_accounts" });
      if (accts?.[0]) {
        this.provider = p; this.address = accts[0];
        this.chainId = parseInt(await p.request({ method: "eth_chainId" }), 16);
        this.bind(); this.emit();
      }
    } catch {}
  },
  disconnect() { this.address = null; localStorage.removeItem("zeravyn.wallet"); this.emit(); },
  async switchChain() {
    const p = this.provider || window.ethereum;
    try {
      await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ELYSIUM.hex }] });
    } catch (e) {
      if (e?.code === 4902 || /Unrecognized chain|not been added/i.test(e?.message || "")) {
        await p.request({ method: "wallet_addEthereumChain", params: [{ chainId: ELYSIUM.hex, chainName: "Elysium", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: [ELYSIUM.rpc] }] });
      } else throw e;
    }
    this.chainId = parseInt(await p.request({ method: "eth_chainId" }), 16);
    this.emit();
  },
  async balance() {
    if (!this.address) return null;
    try {
      const r = await api(`/api/balance/${this.address}`);
      return r.hype;
    } catch { return null; }
  },
};

function paintWallet() {
  const b = $("#walletBtn");
  if (!b) return;
  if (wallet.address) {
    const wrong = wallet.chainId !== ELYSIUM.chainId;
    const c = PROF.get(wallet.address.toLowerCase());
    const pr = c?.p;
    b.dataset.connected = "1";
    b.innerHTML = `${wrong ? '<span class="dot warn"></span>' : avatarHtml(pr, wallet.address, 22)}<span class="lbl">${wrong ? "Wrong network" : pr?.name ? `<span class="lbl__n">${esc(pr.name)}${offMark(pr, 13)}</span><small>${esc(short(wallet.address))}</small>` : esc(short(wallet.address))}</span>${wrong || pr?.name ? "" : offMark(pr, 13)}${ico.chevD.replace("<svg", '<svg width="13" height="13"')}`;
    if (!c) { const a = wallet.address; getProfile(a).then((x) => { if (x && wallet.address === a) { paintWallet(); askProfile(x); } }); }
  } else {
    delete b.dataset.connected;
    b.innerHTML = `<img src="${GLYPH}" alt=""><span class="lbl">Connect wallet</span>`;
  }
}

export function openWalletModal() {
  let m = $("#walletModal");
  if (!m) {
    m = document.createElement("div");
    m.className = "modal"; m.id = "walletModal";
    m.innerHTML = `<div class="modal__box" role="dialog" aria-modal="true" aria-labelledby="wmT"><button class="modal__x" aria-label="Close">×</button>
      <h3 id="wmT">Connect a wallet</h3><p>ZERAVYN runs on Elysium, Hyperliquid's L2 (chain 99901, gas in HYPE). Your wallet will be asked to add or switch to it.</p>
      <div class="wl" id="wl"></div><p class="hint" style="margin-top:14px">No wallet yet? Any EVM wallet works: MetaMask, Rabby, OKX, Coinbase Wallet.</p></div>`;
    document.body.appendChild(m);
    m.addEventListener("click", (e) => { if (e.target === m || e.target.closest(".modal__x")) m.classList.remove("is-open"); });
  }
  dispatchEvent(new Event("eip6963:requestProvider"));
  const list = [...providers.values()];
  const wl = $("#wl", m);
  if (list.length) {
    wl.innerHTML = list.map((d, i) => `<button data-i="${i}"><img src="${esc(d.info.icon)}" alt="">${esc(d.info.name)}<small>Detected</small></button>`).join("");
  } else if (window.ethereum) {
    wl.innerHTML = `<button data-i="-1"><img src="/assets/brand/favicon.png?v=4" alt="">Browser wallet<small>Detected</small></button>`;
  } else {
    wl.innerHTML = `<div class="notice">No browser wallet detected in this browser.</div>`;
  }
  $$("button[data-i]", wl).forEach((b) => b.onclick = async () => {
    const i = +b.dataset.i;
    try { await wallet.connect(i >= 0 ? list[i].provider : window.ethereum); m.classList.remove("is-open"); toast("Wallet connected"); }
    catch (e) { toast(e?.shortMessage || e?.message || "Connection refused", true); }
  });
  m.classList.add("is-open");
}

export async function requireWallet() {
  if (!wallet.address) { openWalletModal(); throw new Error("Connect a wallet first."); }
  if (wallet.chainId !== ELYSIUM.chainId) await wallet.switchChain();
  return wallet.address;
}

/* ------------------------------------------------------------------ reveal */
export function reveal() {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$(".reveal").forEach((el) => io.observe(el));
}

/* ------------------------------------------------------------------ halftone art
   Every illustration is drawn through a WebGL halftone: a dot lattice whose
   dots grow with the image's light, a slow drift, a light sweep and a soft
   shimmer, so stills read as moving screens. Two textures cross-fade cell by
   cell (the hero wall uses it to change slides). */
const VERT = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}`;
const FRAG = `precision highp float;varying vec2 v;
uniform sampler2D A;uniform sampler2D B;uniform vec2 R;uniform vec2 IA;uniform vec2 IB;uniform float T;uniform float X;uniform float C;uniform vec2 M;uniform float S;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 cover(vec2 uv,vec2 img){float ra=R.x/R.y,ri=img.x/img.y;vec2 s=ra>ri?vec2(1.,ri/ra):vec2(ra/ri,1.);return (uv-.5)*s+.5;}
vec3 tap(sampler2D t,vec2 img,vec2 uv){float z=1.06+.025*sin(T*.07);vec2 d=vec2(sin(T*.05),cos(T*.043))*.012+M*.012;vec2 q=(cover(uv,img)-.5)/z+.5+d;return texture2D(t,clamp(q,0.,1.)).rgb;}
void main(){
  vec2 px=v*R;
  float cs=C;
  vec2 cell=floor(px/cs);vec2 cen=(cell+.5)*cs;vec2 cuv=cen/R;
  float n=h(floor(px/(cs*6.)));
  float sw=step(n*.85+.1,X);
  vec3 ca=tap(A,IA,cuv);vec3 cb=tap(B,IB,cuv);
  vec3 col=mix(ca,cb,sw);
  vec3 base=mix(tap(A,IA,v),tap(B,IB,v),sw);
  float lum=dot(col,vec3(.299,.587,.114));
  float sweep=smoothstep(.0,.35,1.-abs(fract((v.x*.6+v.y*.4)-T*.035)*2.-1.)*3.)*.35;
  float sh=.85+.15*sin(T*1.3+h(cell)*6.283);
  float r=clamp(sqrt(lum)*1.12*sh+sweep*.25,0.,1.)*.5*cs*1.05;
  float d=length(px-cen);
  float dot1=1.-smoothstep(r-.9,r+.4,d);
  vec3 lit=col*(1.25+sweep)+vec3(.04,.07,.06)*lum;
  vec3 o=mix(base*.32*S,lit,dot1);
  float sl=.94+.06*sin(px.y*3.14159);
  o*=sl;
  gl_FragColor=vec4(o,1.);
}`;

const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = rej; i.src = src; });

export class Halftone {
  constructor(host, srcs, { cell = 5, base = 1, interval = 0, onSlide } = {}) {
    this.host = host; this.slides = [].concat(srcs).map((x) => (typeof x === "string" ? { img: x } : x));
    this.srcs = this.slides.map((x) => x.img); this.vids = []; this.cellPx = cell; this.base = base; this.lastVid = 0;
    this.interval = interval; this.onSlide = onSlide;
    this.idx = 0; this.mix = 1; this.mouse = [0, 0]; this.visible = true; this.t0 = performance.now();
    this.canvas = document.createElement("canvas");
    host.prepend(this.canvas);
    this.gl = this.canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false, powerPreference: "low-power" });
    if (!this.gl) return this.fallback();
    this.init().catch(() => this.fallback());
  }
  fallback() {
    this.canvas.remove();
    const img = document.createElement("img"); img.src = this.srcs[0]; img.alt = ""; img.className = "wall__fallback"; img.loading = "lazy";
    this.host.prepend(img);
  }
  async init() {
    const gl = this.gl;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(["A", "B", "R", "IA", "IB", "T", "X", "C", "M", "S"].map((k) => [k, gl.getUniformLocation(p, k)]));
    this.tex = [gl.createTexture(), gl.createTexture()];
    this.imgs = [];
    const first = await loadImg(this.srcs[0]);
    this.imgs[0] = first;
    this.upload(0, first); this.upload(1, first);
    this.size = [[first.naturalWidth, first.naturalHeight], [first.naturalWidth, first.naturalHeight]];
    this.srcs.slice(1).forEach((s, i) => loadImg(s).then((im) => (this.imgs[i + 1] = im)).catch(() => {}));
    gl.uniform1i(this.u.A, 0); gl.uniform1i(this.u.B, 1);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.host);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; const v = this.vids[this.idx]; if (this.visible) { v?.play().catch(() => {}); this.loop(); } else v?.pause(); }, { rootMargin: "100px" }).observe(this.host);
    this.video(0); this.video(1 % this.slides.length);
    this.host.addEventListener("pointermove", (e) => { const r = this.host.getBoundingClientRect(); this.mouse = [((e.clientX - r.left) / r.width - 0.5), ((e.clientY - r.top) / r.height - 0.5)]; });
    if (this.interval) this.timer = setInterval(() => this.next(), this.interval);
    this.loop();
  }
  /** Lazily create the looping video for slide i (muted, inline), if it has one. */
  video(i) {
    const sl = this.slides[i];
    if (!sl?.video || this.vids[i] || matchMedia("(prefers-reduced-motion: reduce)").matches) return this.vids[i] || null;
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("playsinline", ""); v.setAttribute("muted", "");
    v.src = sl.video;
    if (i === this.idx) v.addEventListener("canplay", () => v.play().catch(() => {}), { once: true });
    this.vids[i] = v;
    return v;
  }
  ready(v) { return v && v.readyState >= 2 && v.videoWidth > 0; }
  upload(unit, img) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.tex[unit]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.6);
    const w = Math.max(2, Math.round(this.host.clientWidth * dpr)), h = Math.max(2, Math.round(this.host.clientHeight * dpr));
    this.canvas.width = w; this.canvas.height = h;
    this.canvas.style.width = "100%"; this.canvas.style.height = "100%";
    this.dpr = dpr;
    this.gl?.viewport(0, 0, w, h);
  }
  go(i) {
    if (!this.imgs) return;
    const n = this.srcs.length;
    i = ((i % n) + n) % n;
    const im = this.imgs[i];
    if (!im || i === this.idx) return;
    // B becomes the current (shown at mix=1); copy current into A, new into B, sweep mix 0→1
    const cur = this.imgs[this.idx], cv = this.vids[this.idx];
    if (this.ready(cv)) { this.upload(0, cv); this.size[0] = [cv.videoWidth, cv.videoHeight]; setTimeout(() => cv.pause(), 1600); }
    else { this.upload(0, cur); this.size[0] = [cur.naturalWidth, cur.naturalHeight]; }
    const nv = this.video(i);
    if (nv) { try { nv.currentTime = 0; } catch {} nv.play().catch(() => {}); }
    this.upload(1, im); this.size[1] = [im.naturalWidth, im.naturalHeight];
    this.video((i + 1) % this.slides.length);
    this.idx = i; this.mix = 0; this.mixStart = performance.now();
    this.onSlide?.(i);
    if (this.interval) { clearInterval(this.timer); this.timer = setInterval(() => this.next(), this.interval); }
  }
  next() { this.go(this.idx + 1); }
  prev() { this.go(this.idx - 1); }
  loop() {
    if (this.raf || !this.gl) return;
    const step = (now) => {
      this.raf = null;
      if (!this.visible || document.hidden) return;
      const gl = this.gl, u = this.u;
      if (this.mix < 1) this.mix = Math.min(1, (now - this.mixStart) / 1400);
      const v = this.vids[this.idx];
      if (this.ready(v) && now - this.lastVid > 33) {
        if (v.paused) v.play().catch(() => {});
        this.upload(1, v); this.size[1] = [v.videoWidth, v.videoHeight]; this.lastVid = now;
      }
      gl.uniform2f(u.R, this.canvas.width, this.canvas.height);
      gl.uniform2f(u.IA, ...this.size[0]); gl.uniform2f(u.IB, ...this.size[1]);
      gl.uniform1f(u.T, (now - this.t0) / 1000);
      gl.uniform1f(u.X, this.mix * 1.05);
      gl.uniform1f(u.C, this.cellPx * this.dpr);
      gl.uniform2f(u.M, this.mouse[0], this.mouse[1]);
      gl.uniform1f(u.S, this.base);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) dispatchEvent(new Event("halftone:wake")); });

/** Mount halftone art on every [data-art] element. */
export function mountArt(root = document) {
  $$("[data-art]", root).forEach((el) => {
    if (el._ht) return;
    el._ht = new Halftone(el, el.dataset.art.split(","), { cell: +(el.dataset.cell || 4), base: +(el.dataset.base || 1.1) });
    addEventListener("halftone:wake", () => el._ht.loop?.());
  });
}

/* ------------------------------------------------------------------ charts (SVG) */
const NS = "http://www.w3.org/2000/svg";
function niceMax(v) { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }

/**
 * Line / bars chart in the reference's instrument style.
 *  series: [{ kind:"line"|"bars"|"area", values:[...], color, axis:"l"|"r", fill }]
 *  labels: x labels (array, same length as values)
 */
export function drawChart(host, { series, labels, fmtL = fmtCompact, fmtR = fmtCompact, ticksX = 3, tipFmt } = {}) {
  host.querySelector("svg")?.remove();
  const W = host.clientWidth || 600, H = host.clientHeight || 230;
  const padL = 44, padR = series.some((s) => s.axis === "r") ? 48 : 12, padT = 10, padB = 18;
  const iw = W - padL - padR, ih = H - padT - padB;
  const n = Math.max(...series.map((s) => s.values.length));
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const maxOf = (ax) => niceMax(Math.max(0, ...series.filter((s) => (s.axis || "l") === ax).flatMap((s) => s.values.filter(Number.isFinite))));
  const minOf = (ax) => { const vs = series.filter((s) => (s.axis || "l") === ax && s.kind === "line" && s.floor === "auto").flatMap((s) => s.values.filter(Number.isFinite)); return vs.length ? Math.min(...vs) * 0.97 : 0; };
  const ax = { l: { max: maxOf("l"), min: minOf("l") }, r: { max: maxOf("r"), min: minOf("r") } };
  if (ax.l.min) ax.l.max = Math.max(...series.filter((s) => (s.axis || "l") === "l").flatMap((s) => s.values.filter(Number.isFinite))) * 1.02;
  const X = (i) => padL + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const Y = (v, a = "l") => padT + ih - ((v - ax[a].min) / ((ax[a].max - ax[a].min) || 1)) * ih;
  // grid
  for (let k = 0; k <= 2; k++) {
    const y = padT + (ih * k) / 2;
    svg.appendChild(el("line", { x1: padL, x2: W - padR, y1: y, y2: y, stroke: "var(--chart-grid)", "stroke-dasharray": "1 7", "stroke-width": 1.2 }));
    const vl = ax.l.max - ((ax.l.max - ax.l.min) * k) / 2;
    const tl = el("text", { x: padL - 8, y: y + 3, "text-anchor": "end", fill: "var(--chart-lab)", "font-family": "Martian Mono", "font-size": 8.5 });
    tl.textContent = fmtL(vl); svg.appendChild(tl);
    if (padR > 20) {
      const vr = ax.r.max - ((ax.r.max - ax.r.min) * k) / 2;
      const tr = el("text", { x: W - padR + 8, y: y + 3, fill: series.find((s) => s.axis === "r")?.color || "var(--chart-lab)", "font-family": "Martian Mono", "font-size": 8.5 });
      tr.textContent = fmtR(vr); svg.appendChild(tr);
    }
  }
  // x labels
  if (labels?.length) {
    const idxs = ticksX === 3 ? [0, Math.floor((n - 1) / 2), n - 1] : Array.from({ length: ticksX }, (_, k) => Math.round((k * (n - 1)) / (ticksX - 1)));
    idxs.forEach((i, k) => {
      const t = el("text", { x: X(i), y: H - 3, "text-anchor": k === 0 ? "start" : k === idxs.length - 1 ? "end" : "middle", fill: "var(--chart-lab)", "font-family": "Martian Mono", "font-size": 8.5 });
      t.textContent = labels[i] ?? ""; svg.appendChild(t);
    });
  }
  const defs = el("defs", {}); svg.appendChild(defs);
  series.forEach((s, si) => {
    const a = s.axis || "l";
    if (s.kind === "bars") {
      const bw = Math.max(2, (iw / n) * 0.62);
      s.values.forEach((v, i) => {
        if (!(v > 0)) return;
        const x = X(i) - bw / 2, y = Y(v, a);
        const r = el("rect", { x: Math.max(padL, x), y, width: bw, height: Math.max(1, padT + ih - y), fill: s.color, opacity: s.opacity ?? 0.92 });
        r.style.transformOrigin = `0 ${padT + ih}px`; r.style.transform = "scaleY(0)"; r.style.transition = `transform .8s cubic-bezier(.2,.7,.1,1) ${i * 12}ms`;
        svg.appendChild(r);
        requestAnimationFrame(() => requestAnimationFrame(() => (r.style.transform = "scaleY(1)")));
      });
    } else {
      const pts = s.values.map((v, i) => (Number.isFinite(v) ? [X(i), Y(v, a)] : null)).filter(Boolean);
      if (!pts.length) return;
      const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
      if (s.fill) {
        const gid = "g" + Math.random().toString(36).slice(2);
        const g = el("linearGradient", { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
        g.appendChild(el("stop", { offset: 0, "stop-color": s.color, "stop-opacity": s.fillOpacity ?? 0.28 }));
        g.appendChild(el("stop", { offset: 1, "stop-color": s.color, "stop-opacity": 0.02 }));
        defs.appendChild(g);
        svg.appendChild(el("path", { d: d + `L${pts.at(-1)[0]} ${padT + ih}L${pts[0][0]} ${padT + ih}Z`, fill: `url(#${gid})` }));
      }
      const path = el("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width ?? 1.6, "stroke-linejoin": "round", opacity: s.opacity ?? 1 });
      svg.appendChild(path);
      const len = path.getTotalLength?.() || 0;
      if (len) { path.style.strokeDasharray = len; path.style.strokeDashoffset = len; path.style.transition = "stroke-dashoffset 1.6s cubic-bezier(.2,.7,.1,1)"; requestAnimationFrame(() => requestAnimationFrame(() => (path.style.strokeDashoffset = 0))); }
      if (si === 0 || s.dot) svg.appendChild(el("circle", { cx: pts.at(-1)[0], cy: pts.at(-1)[1], r: 2.6, fill: s.color }));
    }
  });
  // hover
  const tip = host.querySelector(".chart-tip") || Object.assign(document.createElement("div"), { className: "chart-tip" });
  host.appendChild(tip);
  const cross = el("line", { y1: padT, y2: padT + ih, stroke: "var(--keyline)", "stroke-dasharray": "2 3", opacity: 0 });
  svg.appendChild(cross);
  svg.addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((x - padL) / iw) * (n - 1))));
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("opacity", 1);
    tip.style.display = "block";
    tip.style.left = (X(i) / W) * 100 + "%"; tip.style.top = "12%";
    tip.innerHTML = tipFmt ? tipFmt(i) : `<small>${labels?.[i] ?? ""}</small>${series.map((s) => esc(fmtL(s.values[i]))).join(" · ")}`;
  });
  svg.addEventListener("pointerleave", () => { tip.style.display = "none"; cross.setAttribute("opacity", 0); });
  host.appendChild(svg);
}

/* identicon for tokens without art */
export function identicon(seed, size = 56) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const cells = []; for (let i = 0; i < 15; i++) cells.push((h >> i) & 1);
  const hue = 150 + (h % 120);
  const col = `hsl(${hue} 85% 72%)`;
  let r = ""; const s = size / 5;
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (cells[y * 3 + x]) { r += `<rect x="${x * s}" y="${y * s}" width="${s}" height="${s}"/>`; if (x < 2) r += `<rect x="${(4 - x) * s}" y="${y * s}" width="${s}" height="${s}"/>`; }
  return `<svg viewBox="0 0 ${size} ${size}" width="100%" height="100%" fill="${col}"><rect width="${size}" height="${size}" fill="#000403"/>${r}</svg>`;
}
