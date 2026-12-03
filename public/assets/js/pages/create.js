// Create wizard — two modes on one page:
//   /launch       the ZERAVYN launchpad: deploys a token now, from the
//                 user's own wallet, through Montra's LaunchFactory on Elysium.
//   /bundles/new  a community bundle: same identity + funding terms. Bundle
//                 vault contracts are not on chain yet, so step 4 saves a draft
//                 (or hands the identity over to the launchpad).
import { mountShell, api, wallet, requireWallet, openWalletModal, toast, copy, esc, safeUrl, short, fmtNum, fmtUsd, fmtPct, ipfsToHttp, tokenUrl, tradeUrl, ico, identicon, $, $$, ELYSIUM, appPath, routePath } from "/assets/js/core.js";

mountShell();
const E = window.ethers;
const MODE = routePath().startsWith("/launch") ? "launch" : "bundle";
const KEY = `zeravyn.draft.${MODE}`;
const HOLDERS = "0x0000000000000000000000000000000000000001";
const SYSTEM = ["0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15", "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1", "0x775f596B9D78aDDC48cAf7fC5316D79d2D4Fa68E", "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC", "0xc6E9a8E1a99023B67067B8A3605403b8d7B3A157"].map((a) => a.toLowerCase());
const FACTORY = "0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15";
// buyback and burn: one contract per token, its address known before launch (ZeravynBurnerFactory on Elysium)
const BURN_FACTORY = "0xA8087060F6c6BD59179738ec4962F2f5C00F08BD";
const burnIface = new E.Interface(["function predict(address owner,bytes32 salt) view returns (address)"]);
const predictIface = new E.Interface(["function predictTokenAddress(address sender,bytes32 salt,uint256 configId) view returns (address)"]);
const SOCIALS = "tuple(string telegram,string twitter,string discord,string website,string extra)";
const LAUNCH_PARAMS = `tuple(string name,string symbol,string metadataURI,tuple(string logo,string description,${SOCIALS} socials) profile,uint256 configId,uint256 supply,bytes32 salt,address[] feeRecipients,uint16[] feeShares,uint256 firstBuyAmount,uint256 firstBuyMinOut,tuple(uint256 deadline,uint8 v,bytes32 r,bytes32 s) permit)`;
const factoryIface = new E.Interface([
  `function launch(${LAUNCH_PARAMS} p) payable returns (address token,bytes32 poolId)`,
  "event TokenLaunched(address indexed token,address indexed creator,bytes32 indexed poolId,uint256 configId,address quote,bool quoteIsCurrency0,uint256 supply,int24 startTick,address feeRecipient,bool feeLocked,uint256 firstBuyIn,uint256 firstBuyOut)",
  "error LaunchesPaused()", "error ConfigDisabled()", "error InvalidConfigId()", "error QuoteNotEnabled()", "error IncorrectValue()", "error FirstBuySlippage()",
  "error SupplyOutOfRange()", "error SupplyNotWholeCoins()", "error InvalidFeeRoute()", "error InvalidFeeRecipient()",
]);

/* ------------------------------------------------------------------ state */
const blank = {
  name: "", symbol: "", description: "", website: "", twitter: "", telegram: "", discord: "", farcaster: "",
  image: null, imageName: "", protect: true,
  // launch
  tax: 10000, snipe: 0, firstBuy: "", feeRoute: "dev", feeTo: "", slippage: 3,
  split: [{ who: "me", to: "", pct: "50" }, { who: "address", to: "", pct: "50" }],
  burn: 0, siteLink: true,
  agentSlug: "",       // set when the launch comes from a published agent (its page links the token afterwards)
  // bundle
  target: "50", windowH: 72, access: "open", allowlist: "", teamShare: 0,
};
let S = { ...blank, ...(JSON.parse(localStorage.getItem(KEY) || "null") || {}), ack: false };
const handoff = JSON.parse(localStorage.getItem("zeravyn.handoff") || "null");
if (MODE === "launch" && handoff) { S = { ...S, ...handoff }; localStorage.removeItem("zeravyn.handoff"); queueMicrotask(() => save()); }
let step = 0;
let TERMS = null, HYPE = null, deployed = null, busy = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* image too large for storage: keep in memory */ const { image, ...rest } = S; localStorage.setItem(KEY, JSON.stringify(rest)); } };

const COPY = {
  launch: {
    crumb: "Launchpad", title: "Give it wings.",
    sub: "Deploy a token on Elysium from your own wallet, with Launch Intelligence reading it beside the form. One transaction opens its Uniswap v4 pool through Montra, locks the whole supply in it, and runs your first buy.",
    steps: [["Identity", () => `${S.name || "unnamed"} · ${S.symbol ? "$" + S.symbol : "—"}`], ["Launch setup", () => `${S.tax / 1e4}% tax · ${S.firstBuy ? S.firstBuy + " HYPE" : "no first buy"}`], ["Preview", () => "Listing and token page"], ["Deploy", () => "Final terms and costs"]],
    aside: [["Start with the identity", "Choose the name and ticker people will trade. You'll set the tax and first buy next, then review everything before you sign."], ["Set the launch terms", "Pick a tax tier and an optional anti-snipe window, decide who earns the creator fees, and add a first buy if you want one."], ["Check the listing", "This is how the token will appear on ZERAVYN and on Montra. Everything here is written on chain at launch."], ["Sign and deploy", "Your wallet signs one transaction on Elysium. Nothing is sent until you confirm it."]],
    yours: "Your launches",
  },
  bundle: {
    crumb: "Create a bundle", title: "Give your idea a market.",
    sub: "Create a bundle your community can fund. When it launches, the capital goes to work with ZERAVYN's market-making agents.",
    steps: [["Identity", () => `${S.name || "unnamed"} · ${S.symbol ? "$" + S.symbol : "—"}`], ["Launch setup", () => `${S.target || "—"} HYPE · ${S.windowH} h`], ["Preview", () => "Listing and bundle page"], ["Deploy", () => "Final terms and costs"]],
    aside: [["Start with the identity", "Choose the name and ticker people will trade. You'll set the funding terms next, then review the whole bundle before deployment."], ["Set the funding terms", "Choose a target in HYPE, how long backers have to fund it, who may fund, and the token's tax."], ["Check the bundle page", "This is how backers will find your bundle and how the token will list once it launches."], ["Final terms", "Review the raise, the fee split and what happens if the target is missed."]],
    yours: "Your bundles",
  },
}[MODE];

$("#crumbA").textContent = COPY.crumb; $("#crumbA").href = MODE === "launch" ? "/launch" : "/bundles/new";
$("#title").textContent = COPY.title; $("#sub").textContent = COPY.sub; $("#yoursH").textContent = COPY.yours;
document.title = (MODE === "launch" ? "Launch" : "Create a bundle") + " · ZERAVYN";
$("#guide").innerHTML = `Launch guide ${ico.arrowUR}`;

/* ------------------------------------------------------------------ data */
api("/api/launch/terms").then((t) => { TERMS = t; if (!rowFor()) { S.snipe = 0; } render(); }).catch(() => { TERMS = null; render(); });
api("/api/hype").then((r) => { HYPE = r.price; render(); }).catch(() => {});

function rowFor(tax = S.tax, snipe = S.snipe) {
  if (!TERMS) return null;
  return TERMS.rows.find((r) => r.totalFeePips === tax && (snipe > 0 ? r.earlyBuyFeeWindow === snipe && r.earlyBuyFeeStartPips > r.totalFeePips : r.earlyBuyFeeWindow === 0)) || null;
}
/* Constant-product view of Montra's opening position: virtual HYPE depth Q0 = supply / 1.0001^startTick. */
function q0(row) { return 1e9 / Math.pow(1.0001, row?.startTick ?? 169800); }
function firstBuyEstimate(hype, row) {
  const Q = q0(row), T = 1e9, fee = (row?.totalFeePips ?? S.tax) / 1e6;
  const inEff = hype * (1 - fee);
  const out = T - (Q * T) / (Q + inEff);
  return { tokens: out, share: out / T };
}
function fdvAfterHype(hype, row) { const Q = q0(row), fee = (row?.totalFeePips ?? S.tax) / 1e6; const x = Q + hype * (1 - fee); return (x * x) / Q; }

/* ------------------------------------------------------------------ validation */
const bytes = (s) => new TextEncoder().encode(s || "").length;
function urlOk(u) { if (!u) return true; return !!safeUrl(u) && u.length <= 256; }
function issues(upTo = step) {
  const out = [];
  if (upTo >= 0) {
    if (!S.name.trim()) out.push("Enter a token name.");
    else if (bytes(S.name) > 64) out.push("The name is over 64 bytes.");
    if (!/^[A-Za-z0-9]{1,16}$/.test(S.symbol)) out.push("Enter a ticker using 1–16 letters or numbers.");
    if (!S.image) out.push("Upload the token's artwork. It's committed with the launch and can't be added later.");
    for (const k of ["website", "twitter", "telegram", "discord", "farcaster"]) if (!(k === "website" && MODE === "launch" && S.siteLink) && !urlOk(S[k])) out.push(`The ${k === "twitter" ? "X" : k} link must be a full https:// URL under 256 characters.`);
    if (bytes(S.description) > 2048) out.push("The description is over 2,048 bytes.");
  }
  if (upTo >= 1) {
    if (MODE === "launch") {
      if (TERMS && !rowFor()) out.push("That tax and anti-snipe combination isn't offered by the factory right now. Pick another.");
      if (S.firstBuy && !(Number(S.firstBuy) > 0)) out.push("The first buy must be a positive HYPE amount, or empty.");
      if (S.feeRoute === "address") {
        if (!E.isAddress(S.feeTo)) out.push("Enter the wallet address that should earn the creator fees.");
        else if (SYSTEM.includes(S.feeTo.toLowerCase())) out.push("That address is one of Montra's own contracts; the factory refuses it.");
      }
      if (S.feeRoute === "split") out.push(...splitProblems());
      if (burnOn()) {
        const b = Number(S.burn), c = creatorPct();
        if (!(b > 0) || Math.abs(b * 100 - Math.round(b * 100)) > 1e-6) out.push("Buyback & burn: enter a share of every trade above 0%, with two decimals at most.");
        else if (b >= c) out.push(`Buyback & burn can take at most part of the creator fee, which is ${c}% of every trade at this tax.`);
        if (S.feeRoute === "split" && splitRows().length > 3) out.push("With buyback & burn on, a split can name at most 3 other recipients (4 in all).");
      }
    } else {
      if (!(Number(S.target) >= 1)) out.push("Set a funding target of at least 1 HYPE.");
      if (Number(S.target) > 700) out.push("A bundle's hard cap is 700 HYPE.");
      if (S.access === "allow") {
        const lines = S.allowlist.split(/\n+/).map((l) => l.trim()).filter(Boolean);
        if (!lines.length) out.push("Add at least one allowlisted wallet, or open the bundle to everyone.");
        const badL = lines.filter((l) => !E.isAddress(l.split(/[,\s]+/)[0]));
        if (badL.length) out.push(`${badL.length} allowlist line${badL.length > 1 ? "s don't" : " doesn't"} start with a valid address.`);
      }
    }
  }
  if (upTo >= 3 && MODE === "launch" && !S.ack) out.push("Tick the box confirming the identity is permanent once deployed.");
  return out;
}

/* ------------------------------------------------------------------ creator-fee split (2 to 4 recipients, locked at launch) */
const splitRows = () => (Array.isArray(S.split) && S.split.length ? S.split : blank.split);
const splitTotal = () => Math.round(splitRows().reduce((a, r) => a + (Number(String(r.pct).replace(",", ".")) || 0), 0) * 100) / 100;
function splitProblems() {
  const rows = splitRows(), out = [];
  if (rows.length < 2 || rows.length > 4) out.push("A split pays 2 to 4 recipients.");
  const seen = new Set();
  rows.forEach((r, i) => {
    const n = i + 1;
    if (r.who === "address") {
      if (!E.isAddress(r.to || "")) out.push(`Split recipient ${n}: enter a wallet address.`);
      else if (SYSTEM.includes(r.to.toLowerCase())) out.push(`Split recipient ${n} is one of Montra's own contracts; the factory refuses it.`);
      else if (r.to.toLowerCase() === HOLDERS) out.push(`Split recipient ${n}: pick "Holders" instead of pasting Montra's holders marker.`);
    }
    const key = r.who === "address" ? String(r.to || "").toLowerCase() : r.who === "me" ? (wallet.address || "me").toLowerCase() : "holders";
    if (key && seen.has(key)) out.push(`Split recipient ${n} is listed twice; merge the shares into one line.`);
    seen.add(key);
    const pct = Number(String(r.pct).replace(",", "."));
    if (!(pct > 0)) out.push(`Split recipient ${n} needs a share above 0%.`);
    else if (Math.abs(pct * 100 - Math.round(pct * 100)) > 1e-6) out.push(`Split recipient ${n}: keep shares to two decimals at most.`);
  });
  const t = splitTotal();
  if (Math.abs(t - 100) > 1e-6) out.push(`The split's shares add up to ${t}%, not 100%.`);
  return out;
}
/* ------------------------------------------------------------------ buyback & burn */
const creatorPct = () => { const r = rowFor(); return Math.round((S.tax - (r ? r.protocolFeePips : 4000)) / 100) / 100; };
const burnOn = () => MODE === "launch" && Number(S.burn) > 0;
/** the burner's share of the creator fee, in basis points */
const burnBps = () => Math.min(9999, Math.max(1, Math.round((Number(S.burn) / creatorPct()) * 10000)));
const routeWord = () => ({ dev: "your wallet", address: "the wallet you named", split: "your split", holders: "the token's holders" })[S.feeRoute];
/** the launch's fee recipients and shares, with the burner added (and the others scaled down) when buyback & burn is on */
function feeParams(from, burner) {
  let recipients = [], shares = [];
  if (S.feeRoute === "holders") { recipients = [HOLDERS]; shares = [10000]; }
  else if (S.feeRoute === "split") ({ recipients, shares } = splitParams(from));
  else if (S.feeRoute === "address" && S.feeTo.toLowerCase() !== from.toLowerCase()) { recipients = [E.getAddress(S.feeTo)]; shares = [10000]; }
  if (!burner) return { recipients, shares };
  if (!recipients.length) { recipients = [E.getAddress(from)]; shares = [10000]; }
  const b = burnBps(), rest = 10000 - b;
  const scaled = shares.map((x) => Math.floor((x * rest) / 10000));
  scaled[scaled.length - 1] += rest - scaled.reduce((a, x) => a + x, 0);
  return { recipients: [...recipients, burner], shares: [...scaled, b] };
}
function burnLabel() {
  if (!burnOn()) return "Off";
  return `${S.burn}% of every trade (${(burnBps() / 100).toFixed(2).replace(/\.00$/, "")}% of the creator fee), hourly`;
}

/** feeRecipients / feeShares for the split, in basis points that add up to exactly 10,000 */
function splitParams(from) {
  const rows = splitRows();
  const recipients = rows.map((r) => (r.who === "me" ? E.getAddress(from) : r.who === "holders" ? HOLDERS : E.getAddress(r.to)));
  if (new Set(recipients.map((a) => a.toLowerCase())).size !== recipients.length) throw new Error("The split names the same recipient twice (your connected wallet may be listed as an address too).");
  const shares = rows.map((r) => Math.round(Number(String(r.pct).replace(",", ".")) * 100));
  if (shares.reduce((a, b) => a + b, 0) !== 10000) throw new Error("The split's shares must add up to exactly 100%.");
  return { recipients, shares };
}
function splitLabel(full = false) {
  return splitRows().map((r) => `${r.who === "me" ? "You" : r.who === "holders" ? "Holders" : full ? r.to : short(r.to || "")} ${r.pct || 0}%`).join(" · ");
}
function splitHtml() {
  const rows = splitRows();
  const t = splitTotal();
  return `<div class="srows">${rows.map((r, i) => `<div class="srow">
      <div class="opts opts--sm" data-sw="${i}">${[["me", "Me"], ["address", "Wallet"], ["holders", "Holders"]].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${r.who === v}">${l}</button>`).join("")}</div>
      ${r.who === "address" ? `<div class="input srow__to"><input data-st="${i}" placeholder="0x…" value="${esc(r.to || "")}" spellcheck="false"></div>` : `<div class="srow__fix">${r.who === "me" ? "The deploying wallet" : "Everyone holding the token"}</div>`}
      <div class="input srow__pct"><input data-sp="${i}" inputmode="decimal" value="${esc(r.pct)}" placeholder="0"><span class="unit">%</span></div>
      ${rows.length > 2 ? `<button class="srow__x" type="button" data-sx="${i}" aria-label="Remove recipient">×</button>` : '<span class="srow__x" aria-hidden="true"></span>'}
    </div>`).join("")}
    <div class="srow__foot"><button class="btn btn--sm btn--ghost" type="button" data-sadd ${rows.length >= 4 ? "disabled" : ""}>Add recipient</button><span id="splitTot" class="${Math.abs(t - 100) < 1e-6 ? "ok" : "bad"}">Total ${t}%</span></div>
  </div>`;
}

/* ------------------------------------------------------------------ preview + steps */
function paintPreview() {
  $("#pvName").textContent = S.name || "Your token";
  $("#pvTick").textContent = S.symbol ? "$" + S.symbol.toUpperCase() : "Ticker";
  $("#pvDesc").textContent = S.description || "Your token description will appear here.";
  $("#pvImg").innerHTML = S.image ? `<img src="${S.image}" alt="">` : "—";
  $("#pvState").textContent = deployed ? "Live" : "Draft";
}
function paintSteps() {
  $("#steps").innerHTML = COPY.steps.map(([t, d], i) => `<button type="button" data-i="${i}" ${i === step ? 'aria-current="step"' : ""} ${i > step && issues(i - 1).length ? "disabled" : ""}><b>${i + 1} · ${t}</b><span>${esc(d())}</span></button>`).join("");
  $$("#steps button").forEach((b) => (b.onclick = () => { const i = +b.dataset.i; if (i <= step || !issues(i - 1).length) go(i); }));
  $("#crumbB").textContent = `Step ${step + 1} of 4`;
  $("#asideH").textContent = COPY.aside[step][0]; $("#asideP").textContent = COPY.aside[step][1];
}
function paintBefore() {
  const list = issues(step);
  const b = $("#before");
  if (deployed) { b.style.display = "none"; return; }
  b.style.display = "";
  b.className = "before" + (list.length ? "" : " ok");
  b.innerHTML = list.length ? `<b>Before continuing</b><ul>${list.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<b>Ready</b><ul><li>${step < 3 ? "Everything on this step checks out." : MODE === "launch" ? "Review the terms, then sign the deployment in your wallet." : "Review the terms, then save the bundle."}</li></ul>`;
  const n = $("#next");
  n.textContent = step === 0 ? "Continue to setup" : step === 1 ? "Continue to preview" : step === 2 ? "Continue to deploy" : MODE === "launch" ? "Deploy token" : "Save bundle draft";
  n.disabled = !!list.length || busy;
  n.style.display = deployed ? "none" : "";
  $("#back").style.visibility = step === 0 || deployed ? "hidden" : "visible";
}
function go(i) { step = Math.max(0, Math.min(3, i)); render(); scrollTo({ top: 0, behavior: "smooth" }); }
$("#back").onclick = () => go(step - 1);
$("#next").onclick = () => { if (step < 3) go(step + 1); else MODE === "launch" ? deploy() : saveBundle(); };

/* ------------------------------------------------------------------ stages */
const field = (id, label, inner, extra = "") => `<div class="field"><label for="${id}">${label}${extra}</label>${inner}</div>`;
// each community link with its own mark, so it is clear at a glance which box is which
const LINK_ICON = {
  website: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.8 2.6 15.2 0 18M12 3c-2.6 2.8-2.6 15.2 0 18"/></svg>',
  twitter: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/></svg>',
  telegram: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 3.6 2.9 10.8c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.4-1.5zM8.3 13.6l9.6-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.4-1.6-4.9z"/></svg>',
  discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.6 5.3A16.5 16.5 0 0 0 15.5 4l-.5 1a15 15 0 0 0-6 0L8.5 4a16.5 16.5 0 0 0-4.1 1.3C1.8 9.2 1.1 13 1.4 16.7a16.6 16.6 0 0 0 5 2.5l1.1-1.7a10.7 10.7 0 0 1-1.7-.8l.4-.3a11.8 11.8 0 0 0 11.6 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.7a16.6 16.6 0 0 0 5-2.5c.4-4.3-.6-8-2.9-11.4zM8.7 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>',
  farcaster: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h14v18h-2.6v-7.2a4.4 4.4 0 0 0-8.8 0V21H5V3z"/></svg>',
};
const linkRow = (k, label) => `<div class="field"><div class="input"><span class="pre"><i class="ic">${LINK_ICON[k] || ""}</i>${label}</span><input id="f_${k}" data-k="${k}" placeholder="https://" value="${esc(S[k])}" inputmode="url"></div></div>`;

function stageIdentity() {
  return `<div class="panel">
    <h2 class="panel__h">Identity</h2>
    <p class="intro">The name, ticker and artwork are required. Add community links to help people recognize your token.</p>
    <div class="lock">${ico.lock}<div><b>Editable now. Permanent when deployed.</b><p>Deploying locks your token's name, ticker, description, artwork and community links. Check them carefully: these details cannot be changed afterwards.</p></div></div>
    <div class="fgrid">
      <div>
        ${field("f_name", "Name <small>Required</small>", `<div class="input"><input id="f_name" data-k="name" maxlength="64" placeholder="Your token's name" value="${esc(S.name)}"></div>`)}
        ${field("f_symbol", "Ticker <small>Required</small>", `<div class="input"><span class="unit">$</span><input id="f_symbol" data-k="symbol" maxlength="16" placeholder="TICKER" value="${esc(S.symbol)}" style="text-transform:uppercase"><span class="badge">ALIAS</span></div>`)}
        ${MODE === "bundle" ? `<div class="dashed"><div class="flabel" style="margin:0">Protect this ticker <span class="tag" style="font-family:var(--mono);font-size:9px">SOON</span></div><p>If the agents hold enough supply when the token graduates, the registry reserves the ticker for it.</p><label class="check"><input type="checkbox" id="f_protect" ${S.protect ? "checked" : ""}> Protect the ticker when it graduates</label></div>` : ""}
        <div class="flabel">Token artwork <small>Required</small></div>
        <label class="imgdrop" id="artDrop" for="f_img">
          <div class="art"><div class="art__box" id="artBox">${S.image ? `<img src="${S.image}" alt="">` : "—"}</div><span id="artName">${S.image ? esc(S.imageName || "artwork") : "Drag an image here, or click to choose one"}</span></div>
          <span class="imgdrop__cta">${S.image ? "Drop another image to replace it" : "Drop image here · or click to upload"}</span>
          <input type="file" id="f_img" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
        </label>
        <p class="hint">PNG, JPEG, WebP or GIF. Maximum 2 MB. Square works best. You can also paste an image.</p>
      </div>
      <div>
        <div class="flabel">Community links <small>Optional · permanent on-chain</small></div>
        <p class="hint" style="margin:0 0 14px">Stored on the token contract for good. Use permanent, group-specific URLs, not vanity links or temporary invites.</p>
        ${MODE === "launch" && S.siteLink ? `<div class="field"><div class="input" style="opacity:.75"><span class="pre"><i class="ic">${LINK_ICON.website || ""}</i>Website</span><input value="zeravyn.trade/t/ + the token's address (filled in at launch)" disabled></div></div>` : linkRow("website", "Website")}
        ${MODE === "launch" ? `<label class="check" style="margin:-6px 0 14px"><input type="checkbox" id="f_siteLink" ${S.siteLink ? "checked" : ""}> Use the token's own page on ZERAVYN as its website (chart, buy and sell, fees)</label>` : ""}
        ${linkRow("twitter", "X")}${linkRow("telegram", "Telegram")}${linkRow("discord", "Discord")}${linkRow("farcaster", "Farcaster")}
        ${field("f_description", "Description", `<div class="input"><textarea id="f_description" data-k="description" maxlength="2048" placeholder="What is this token, and who is it for?">${esc(S.description)}</textarea></div>`)}
      </div>
    </div>
  </div>`;
}

function opts(name, list, cur, isDisabled = () => false) {
  return `<div class="opts" data-opt="${name}">${list.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}" ${isDisabled(v) ? "disabled" : ""}>${l}</button>`).join("")}</div>`;
}

function stageSetupLaunch() {
  const tiers = TERMS ? [...new Set(TERMS.rows.map((r) => r.totalFeePips))].sort((a, b) => a - b) : [10000, 20000, 30000, 50000, 100000];
  const wins = TERMS ? [0, ...new Set(TERMS.rows.filter((r) => r.totalFeePips === S.tax && r.earlyBuyFeeWindow > 0).map((r) => r.earlyBuyFeeWindow))].sort((a, b) => a - b) : [0];
  const row = rowFor();
  const fb = Number(S.firstBuy) || 0;
  const est = fb > 0 ? firstBuyEstimate(fb, row) : null;
  const fdv = fdvAfterHype(fb, row);
  const usd = (h) => (HYPE ? fmtUsd(h * HYPE, { dp: 2 }) : fmtNum(h, 2) + " HYPE");
  const wl = (s) => (s === 0 ? "None" : s >= 60 ? s / 60 + " min" : s + " s");
  return `<div class="panel">
    <h2 class="panel__h">Launch setup</h2>
    <p class="intro">These terms are read live from Montra's factory on Elysium and fixed at launch. ${TERMS ? `Launch fee today: <b style="color:var(--text-strong)">${Number(TERMS.launchFeeWei) === 0 ? "0 HYPE" : fmtNum(Number(TERMS.launchFeeWei) / 1e18, 4) + " HYPE"}</b>.` : '<span style="color:var(--amber)">The factory did not answer; terms will be re-read before you sign.</span>'}</p>
    <div class="field"><div class="flabel">Tax on every buy and sell</div>${opts("tax", tiers.map((t) => [t, t / 1e4 + "%"]), S.tax)}
      <p class="hint">Montra keeps ${row ? row.protocolFeePips / 1e4 : 0.4}% of every trade. The rest goes to the fee recipient below.</p></div>
    <div class="field"><div class="flabel">Anti-snipe window <small>Optional</small></div>${opts("snipe", wins.map((w) => [w, wl(w)]), S.snipe)}
      <p class="hint">${S.snipe ? `Buys in the first ${wl(S.snipe)} pay a fee that starts at ${row ? row.earlyBuyFeeStartPips / 1e4 : 99}% and falls in a straight line to ${S.tax / 1e4}%. Your own first buy runs inside the launch transaction.` : "No early-buy fee: the tax tier applies from the first block."}</p></div>
    <div class="fgrid">
      <div>
        ${field("f_firstBuy", "First buy <small>Optional · HYPE</small>", `<div class="input"><input id="f_firstBuy" data-k="firstBuy" inputmode="decimal" placeholder="0.0" value="${esc(S.firstBuy)}"><span class="unit">HYPE</span><button class="max" id="fbMax" type="button">MAX</button></div>`)}
        <div class="est"><div><small>Tokens</small><b>${est ? fmtNum(est.tokens) : "—"}</b></div><div><small>Share of supply</small><b>${est ? fmtPct(est.share * 100, 2).replace("+", "") : "—"}</b></div><div><small>FDV after</small><b>${usd(fdv)}</b></div></div>
        <p class="hint">Estimate from the pool's opening curve${HYPE ? ` at ${fmtUsd(HYPE, { dp: 2 })} per HYPE` : ""}. The buy executes in the same transaction as the launch. MAX uses your HYPE on Elysium minus ${FB_MAX_KEEP} kept for gas (the launch, then selling and claiming).</p>
        <div class="bridgebox" id="bridgeBox"></div>
        ${field("f_slip", "Slippage guard", `<div class="input"><input id="f_slip" data-k="slippage" inputmode="decimal" value="${esc(S.slippage)}"><span class="unit">%</span></div>`)}
      </div>
      <div>
        <div class="flabel">Who earns the creator fees</div>
        ${opts("feeRoute", [["dev", "My wallet"], ["address", "Another wallet"], ["split", "Split"], ["holders", "Token holders"]], S.feeRoute)}
        ${S.feeRoute === "address" ? `<div class="field" style="margin-top:14px"><div class="input"><input id="f_feeTo" data-k="feeTo" placeholder="0x…" value="${esc(S.feeTo)}" spellcheck="false"></div></div>` : ""}
        ${S.feeRoute === "split" ? splitHtml() : ""}
        <p class="hint">${S.feeRoute === "holders" ? "Fees stream to everyone holding the token. This route is locked at launch." : S.feeRoute === "address" ? "That wallet claims the creator fees. You can hand the route over later from the token." : S.feeRoute === "split" ? `The creator fee (${(S.tax - (row ? row.protocolFeePips : 4000)) / 1e4}% of every trade) is shared between 2 to 4 recipients: you, other wallets, and the token's holders. Montra deploys a split contract at launch and locks the shares; nobody can change them later. Each wallet collects its own share from the token's trade page.` : "The deploying wallet claims the creator fees from Portfolio or the token's trade page."}</p>
        <div class="flabel" style="margin-top:22px">Buyback &amp; burn <small>Optional</small></div>
        ${opts("burn", [[0, "Off"], [0.25, "0.25%"], [0.5, "0.5%"], [1, "1%"]], S.burn, (v) => Number(v) >= creatorPct())}
        <div class="field" style="margin-top:10px"><div class="input" style="max-width:220px"><input id="f_burn" data-k="burn" inputmode="decimal" placeholder="or type a share" value="${S.burn ? esc(S.burn) : ""}"><span class="unit">% of every trade</span></div></div>
        <p class="hint">${burnOn() ? `${esc(S.burn)}% of every trade buys $${esc((S.symbol || "TOKEN").toUpperCase())} back in its own pool and burns it, at most once an hour. That is ${(burnBps() / 100).toFixed(2).replace(/\.00$/, "")}% of the creator fee (${creatorPct()}% of every trade); the rest goes to ${routeWord()}. A contract made for this token does it: ZERAVYN's keeper runs it every hour and you can run it too. Nobody can take its HYPE out, and it burns only the tokens it buys, never yours.` : `Turn it on to spend part of the creator fee (${creatorPct()}% of every trade at this tax) buying the token back and burning it, every hour, by contract.`}</p>
        <div class="split"><div><small>Opening FDV</small><b>${usd(q0(row))}</b></div><div><small>Graduation line</small><b>${usd(q0(row) * 16.8)}</b></div><div><small>Supply</small><b>1B</b></div></div>
      </div>
    </div>
  </div>`;
}

function stageSetupBundle() {
  const t = Number(S.target) || 0;
  const fee = t * 0.05, buy = t - fee;
  const row = rowFor(S.tax, 0);
  const share = buy > 0 ? firstBuyEstimate(buy, row).share : 0;
  const backers = 80 - Number(S.teamShare);
  const usd = (h) => (HYPE ? fmtUsd(h * HYPE, { dp: 0 }) : fmtNum(h, 2) + " HYPE");
  return `<div class="panel">
    <h2 class="panel__h">Launch setup</h2>
    <p class="intro">Backers fund in HYPE. If the target isn't met before the deadline, every backer can claim a full refund.</p>
    <div class="fgrid">
      <div>
        ${field("f_target", "Funding target <small>HYPE</small>", `<div class="input"><input id="f_target" data-k="target" inputmode="decimal" value="${esc(S.target)}"><span class="unit">HYPE</span></div>`)}
        <p class="hint" style="margin-top:-8px">≈ ${usd(t)} · up to 1% over target accepted · hard cap 700 HYPE</p>
        <div class="field" style="margin-top:16px"><div class="flabel">Funding window</div>${opts("windowH", [[24, "24 h"], [48, "48 h"], [72, "72 h"], [168, "7 days"]], S.windowH)}</div>
        <div class="field"><div class="flabel">Who can fund</div>${opts("access", [["open", "Free for all"], ["allow", "Allowlist"]], S.access)}</div>
        ${S.access === "allow" ? field("f_allowlist", "Allowlist <small>one wallet per line, optional allowance after a comma</small>", `<div class="input"><textarea id="f_allowlist" data-k="allowlist" placeholder="0xabc…, 5&#10;0xdef…" spellcheck="false">${esc(S.allowlist)}</textarea></div>`) : ""}
      </div>
      <div>
        <div class="field"><div class="flabel">Token tax</div>${opts("tax", [[10000, "1%"], [20000, "2%"], [30000, "3%"], [50000, "5%"], [100000, "10%"]], S.tax)}</div>
        <div class="field"><div class="flabel">Team share <small>out of the backers' 80%</small></div>${opts("teamShare", [[0, "0%"], [5, "5%"], [10, "10%"], [15, "15%"], [25, "25%"]], S.teamShare)}</div>
        <div class="split"><div><small>Backers</small><b>${backers}%</b></div><div><small>Team</small><b>${S.teamShare}%</b></div><div><small>ZERAVYN</small><b>20%</b></div></div>
        <div class="est"><div><small>Raise fee (5%)</small><b>${fmtNum(fee, 2)} HYPE</b></div><div><small>Opening buy</small><b>${fmtNum(buy, 2)} HYPE</b></div><div><small>Supply captured</small><b>${buy > 0 ? (share * 100).toFixed(1) + "%" : "—"}</b></div></div>
        <p class="hint">The opening buy is placed in locked agent vaults. Estimate from the pool's opening curve.</p>
      </div>
    </div>
  </div>`;
}

function listingCard() {
  const img = S.image ? `<img src="${S.image}" alt="">` : identicon(S.symbol || "x");
  return `<article class="card" style="max-width:460px">
    <div class="card__head"><div class="card__img">${img}</div><div>
      <div class="card__title"><h3>${esc(S.name || "Your token")}</h3><span class="tick">$${esc((S.symbol || "TICKER").toUpperCase())}</span><img class="glyph" src="/assets/brand/mark.png?v=4" alt=""><span class="tag ${MODE === "launch" ? "tag--live" : ""}">${MODE === "launch" ? "On curve" : "Filling"}</span></div>
      <div class="launched"><span class="on">Launched on <b>Montra</b></span>Paired with HYPE</div></div></div>
    <div class="card__ca">0x····…····</div>
    <p class="card__desc">${esc(S.description || "Your token description will appear here.")}</p>
    ${MODE === "bundle" ? `<div class="card__hero"><small>Raising</small><b>0 / ${esc(S.target || "—")} HYPE</b></div><div class="prog"><i style="width:2%"></i></div><div class="prog-l">${S.windowH} h to fund · ${S.access === "open" ? "Free for all" : "Allowlist"}</div>` : `<div class="card__hero"><small>Opening market cap</small><b>${HYPE ? fmtUsd(fdvAfterHype(Number(S.firstBuy) || 0, rowFor()) * HYPE, { dp: 0 }) : "—"}</b></div>`}
    <div class="kv"><div><small>Trading fee</small><b>${S.tax / 1e4}%</b></div><div><small>${MODE === "bundle" ? "Team share" : "Anti-snipe"}</small><b>${MODE === "bundle" ? S.teamShare + "%" : S.snipe ? S.snipe + "s" : "None"}</b></div><div><small>Fees to</small><b>${MODE === "bundle" ? "Backers" : { dev: "Creator", address: "Wallet", holders: "Holders", split: "Split" }[S.feeRoute]}</b></div></div>
    <div class="socials">${["website", "twitter", "telegram", "discord", "farcaster"].filter((k) => S[k]).map((k) => `<a href="${esc(safeUrl(S[k]))}" target="_blank" rel="noopener">${{ website: "W", twitter: "X", telegram: "T", discord: "D", farcaster: "F" }[k]}</a>`).join("") || '<span class="hint" style="margin:0">No links</span>'}</div>
    <div class="card__btns"><span class="btn btn--sm">${MODE === "bundle" ? "Bundle" : "Token"}</span><span class="btn btn--sm">Copy CA</span></div>
  </article>`;
}

function stagePreview() {
  return `<div class="panel"><h2 class="panel__h">Preview</h2>
    <p class="intro">How the listing will look once it is live. Name, ticker, artwork, description and links are written on chain and can't change after deployment.</p>
    <div style="display:grid;grid-template-columns:minmax(0,460px) 1fr;gap:24px;align-items:start" class="pv-grid">
      ${listingCard()}
      <div class="sum">
        <div><span>Network</span><b>Elysium · chain 99901</b></div>
        <div><span>Launchpad</span><b>Montra LaunchFactory</b></div>
        <div><span>Pair</span><b>HYPE</b></div>
        <div><span>Supply</span><b>1,000,000,000</b></div>
        <div><span>Tax</span><b>${S.tax / 1e4}%</b></div>
        ${MODE === "launch" ? `<div><span>Anti-snipe</span><b>${S.snipe ? S.snipe + " s" : "None"}</b></div><div><span>First buy</span><b>${S.firstBuy ? esc(S.firstBuy) + " HYPE" : "None"}</b></div><div><span>Creator fees to</span><b>${S.feeRoute === "dev" ? "Your wallet" : S.feeRoute === "holders" ? "Token holders" : S.feeRoute === "split" ? esc(splitLabel()) : esc(short(S.feeTo))}</b></div><div><span>Buyback &amp; burn</span><b>${esc(burnLabel())}</b></div>`
          : `<div><span>Target</span><b>${esc(S.target)} HYPE</b></div><div><span>Window</span><b>${S.windowH} h</b></div><div><span>Access</span><b>${S.access === "open" ? "Free for all" : "Allowlist"}</b></div><div><span>Team share</span><b>${S.teamShare}%</b></div>`}
      </div>
    </div></div>`;
}

function stageDeploy() {
  if (deployed) return deployedView();
  if (MODE === "bundle") {
    return `<div class="panel"><h2 class="panel__h">Deploy</h2>
      <div class="notice" style="margin-bottom:20px"><b>Bundle vaults are not on Elysium yet.</b> The contracts that hold a raise, refund it and lock it into agent vaults are still in development, so a bundle can't take funds today. Save this bundle and it will be ready to deploy the day vaults go live, or launch the token now on the launchpad with the same identity.</div>
      <div class="sum">
        <div><span>Raise target</span><b>${esc(S.target)} HYPE</b></div>
        <div><span>Raise fee at launch</span><b>5% · ${fmtNum((Number(S.target) || 0) * 0.05, 2)} HYPE</b></div>
        <div><span>Creator fees</span><b>${80 - S.teamShare}% backers · ${S.teamShare}% team · 20% ZERAVYN</b></div>
        <div><span>If the target is missed</span><b>Full refund, claimed by each backer</b></div>
        <div><span>After launch</span><b>No withdrawals · capital trades in agent vaults</b></div>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:22px"><button class="btn btn--ghost" type="button" id="handoff">Launch it now on the launchpad</button></div>
    </div>`;
  }
  const row = rowFor();
  const fb = Number(S.firstBuy) || 0;
  const fee = TERMS ? Number(TERMS.launchFeeWei) / 1e18 : 0;
  return `<div class="panel"><h2 class="panel__h">Deploy</h2>
    <p class="intro">Your wallet signs one transaction to Montra's LaunchFactory (<a class="ulink" href="/docs/contracts">${short(FACTORY)}</a>) on Elysium. It creates the token, opens its pool, locks the supply and runs your first buy.</p>
    <div class="sum">
      <div><span>Token</span><b>${esc(S.name)} · $${esc(S.symbol.toUpperCase())}</b></div>
      <div><span>Factory row</span><b>${row ? "#" + row.id : "—"} · ${S.tax / 1e4}% tax${S.snipe ? " · " + S.snipe + "s anti-snipe" : ""}</b></div>
      <div><span>Launch fee</span><b>${fmtNum(fee, 4)} HYPE</b></div>
      <div><span>First buy</span><b>${fb ? fmtNum(fb, 4) + " HYPE" : "None"}</b></div>
      <div><span>Total sent with the transaction</span><b>${fmtNum(fee + fb, 4)} HYPE${HYPE ? " · " + fmtUsd((fee + fb) * HYPE, { dp: 2 }) : ""}</b></div>
      <div><span>Creator fees to</span><b>${S.feeRoute === "dev" ? "Deploying wallet" : S.feeRoute === "holders" ? "Token holders (locked)" : S.feeRoute === "split" ? esc(splitLabel(true)) + " (locked)" : esc(S.feeTo)}</b></div>
      ${MODE === "launch" ? `<div><span>Buyback &amp; burn</span><b>${esc(burnLabel())}${burnOn() ? " (locked)" : ""}</b></div><div><span>Website</span><b>${S.siteLink ? "zeravyn.trade/t/ + the token's address" : esc(S.website || "None")}</b></div>` : ""}
      <div><span>Gas</span><b>Paid in HYPE, estimated by your wallet</b></div>
    </div>
    <div class="bridgebox" id="bridgeBox" style="margin-top:18px"></div>
    <label class="check" style="margin:20px 0 4px"><input type="checkbox" id="ack" ${S.ack ? "checked" : ""}> I understand the name, ticker, artwork, description and links are permanent once deployed.</label>
    <div class="log" id="log" style="display:none"></div>
  </div>`;
}

function deployedView() {
  const d = deployed;
  return `<div class="ok-box"><span class="kick">Deployed on Elysium</span><h3>$${esc(S.symbol.toUpperCase())} is live.</h3>
    <p style="margin:0;color:var(--text-body)">The pool is open and trading through Montra. Share the contract address with your community.</p>
    <div class="ca">${esc(d.token)}</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn btn--mint" href="${tradeUrl(d.token)}">Trade on ZERAVYN</a>
      <a class="btn btn--ghost" href="${tokenUrl(d.token)}" target="_blank" rel="noopener">Montra ${ico.arrowUR}</a>
      <button class="btn" type="button" id="copyCa">Copy CA</button>
      <a class="btn btn--ghost" href="/portfolio#launches">Your launches</a>
      <a class="btn btn--ghost" href="/bundles">See it in Bundles</a>
    </div>
    ${/^0x[0-9a-fA-F]{40}$/.test(d.token) ? '<p class="hint" id="goTrade" style="margin:14px 0 0"></p>' : ""}
    ${d.burner ? `<p class="hint" style="margin:14px 0 0">Buyback &amp; burn (${esc(String(d.burnPct))}% of every trade): contract <span class="mono">${esc(d.burner)}</span>. ZERAVYN's keeper switches it on within a minute; the token's page shows every burn.</p>` : ""}
    <div class="log" style="margin-top:20px">tx  ${esc(d.tx)}\nblock ${esc(String(d.block || "—"))}${d.recordError ? `\n<span class="err">Listing on ZERAVYN pending: ${esc(d.recordError)}</span>` : ""}</div>
  </div>`;
}

/* ------------------------------------------------------------------ Launch Intelligence */
// A pre-flight read of this launch: the ticker and name already on Elysium, what the settings add to the
// Hyperintelligence read (the same fixed rules lib/intel.mjs scores with), and the market now, all from live data.
let LI = null, liT = null, liAsked = "";
function fetchLI(now = false) {
  if (MODE !== "launch") return;
  clearTimeout(liT);
  liT = setTimeout(async () => {
    const q = `symbol=${encodeURIComponent(S.symbol || "")}&name=${encodeURIComponent((S.name || "").trim())}`;
    if (q === liAsked && LI) return paintLI();
    liAsked = q;
    try { const r = await api(`/api/launch/intel?${q}`); if (q === liAsked) { LI = r; paintLI(); } } catch { if (!LI) paintLI(); }
  }, now ? 0 : 650);
}
// HYPE that buys a given share of supply at the opening price (inverse of firstBuyEstimate)
function hypeForShare(share, row) { const Q = q0(row), fee = (row?.totalFeePips ?? S.tax) / 1e6; return (Q * share) / (1 - share) / (1 - fee); }
function openingRead() {
  const row = rowFor(), fb = Number(S.firstBuy) || 0, rows = [];
  const share = fb > 0 ? firstBuyEstimate(fb, row).share * 100 : 0;
  const lo = hypeForShare(0.001, row), hi = hypeForShare(0.07, row), cap = hypeForShare(0.15, row);
  const h = (x) => fmtNum(x, x < 1 ? 3 : 2);
  if (share < 0.1) rows.push({ d: 0, tone: "warn", t: `${fb > 0 ? `Your first buy takes about <em>${fmtNum(share, 3)}%</em> of supply.` : "No first buy."} A creator who bought at least 0.1% and still holds it gets <em>+6</em>: about <em>${h(lo)} HYPE</em> at this tier.` });
  else if (share <= 7) rows.push({ d: 6, tone: "good", t: `Your first buy takes about <em>${fmtNum(share, 2)}%</em> of supply. Held, it reads <em>+6</em>. Up to ${h(hi)} HYPE stays under 7%.` });
  else if (share <= 15) rows.push({ d: 0, tone: "warn", t: `About <em>${fmtNum(share, 1)}%</em> of supply in your wallet: <em>+6</em> for holding, <em>−6</em> for a heavy creator wallet. Under ${h(hi)} HYPE keeps the +6 alone.` });
  else rows.push({ d: -8, tone: "bad", t: `About <em>${fmtNum(share, 1)}%</em> of supply in your wallet: <em>+6 −14</em> and a serious warning that holds the score at 55. Above ${h(cap)} HYPE crosses 15%.` });
  if (S.tax >= 100000) rows.push({ d: -8, tone: "bad", t: `A <em>10%</em> tax reads <em>−8</em>: quick trades get expensive.` });
  if (S.burn > 0) rows.push({ d: 5, tone: "good", t: `Buyback and burn by contract (<em>${S.burn}%</em> of every trade) reads <em>+5</em>.` });
  else rows.push({ d: 0, tone: "", t: `Buyback and burn would add <em>+5</em> to every read.` });
  if (S.feeRoute === "split") rows.push({ d: 2, tone: "good", t: `The creator fee goes to a split locked at launch: <em>+2</em>.` });
  // buyback & burn names the burn contract beside the creator in the fee split, so the split is there either way
  else if (S.burn > 0) rows.push({ d: 2, tone: "good", t: `With buyback and burn on, the creator fee is a split locked at launch (its recipient and the burn contract): <em>+2</em>.` });
  else rows.push({ d: 0, tone: "", t: `A creator-fee split locked at launch would add <em>+2</em>.` });
  if (S.snipe > 0) rows.push({ d: 0, tone: "good", t: `Anti-snipe on: buys in the first <em>${S.snipe >= 60 ? S.snipe / 60 + " min" : S.snipe + " s"}</em> pay up to 99%. Early wallets that still hold over 8% read <em>−10</em>; nobody but you in the first 15 seconds reads <em>+4</em>.` });
  else rows.push({ d: 0, tone: "warn", t: `No anti-snipe window. If wallets that buy in the first 15 seconds still hold over 8%, the read is <em>−10</em> with a serious warning.` });
  return rows;
}
function paintLI() {
  const box = $("#lintel");
  if (!box) return;
  if (MODE !== "launch" || deployed) { box.hidden = true; return; }
  box.hidden = false;
  const liQ = `symbol=${encodeURIComponent(S.symbol || "")}&name=${encodeURIComponent((S.name || "").trim())}`;
  if (liQ !== liAsked) fetchLI(!LI);
  const m = LI?.market, tk = LI?.ticker, nm = LI?.name;
  const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 3600 ? Math.max(1, Math.round(s / 60)) + " min ago" : Math.round(s / 3600) + " h ago"; };
  const match = (x) => `<a class="li-match" href="${appPath("/t/" + x.address)}" target="_blank" rel="noopener"><span>$${esc(x.symbol)} · ${esc((x.name || "").slice(0, 18))}</span><span>${x.marketCapUsd != null ? fmtUsd(x.marketCapUsd, { compact: true }) : "—"} · ${ago(x.launchedAt)}</span></a>`;
  const usedBy = (r, what) => (r.exact ? `${r.capped ? "At least " : ""}<em>${r.exact}</em> token${r.exact === 1 ? "" : "s"} on Elysium already use${r.exact === 1 ? "s" : ""} this ${what}.` : `No token on Elysium uses this ${what} yet.`);
  let idHtml = "";
  if (S.symbol && tk) idHtml += `<div class="li-row ${tk.exact ? "warn" : "good"}"><b>$</b><span>${usedBy(tk, `ticker ($${esc(S.symbol)})`)}${tk.exact ? " Traders searching it will find those first." : ""}</span></div>${(tk.top || []).map(match).join("")}`;
  if ((S.name || "").trim() && nm) idHtml += `<div class="li-row ${nm.exact ? "warn" : "good"}"><b>Aa</b><span>${usedBy(nm, "name")}</span></div>${nm.exact && !tk?.exact ? (nm.top || []).map(match).join("") : ""}`;
  if (!idHtml) idHtml = `<div class="li-row"><b>$</b><span>Type a name and ticker: they are checked against every token on Elysium.</span></div>`;
  const rows = openingRead(), tot = rows.reduce((a, r) => a + r.d, 0);
  const readHtml = rows.map((r) => `<div class="li-row ${r.tone}"><b>${r.d > 0 ? "+" + r.d : r.d < 0 ? r.d : "·"}</b><span>${r.t}</span></div>`).join("")
    + `<div class="li-tot"><span>What your settings add to the read</span><b>${tot > 0 ? "+" : ""}${tot}</b></div>`;
  let mkHtml = `<p class="li-foot" style="padding:0">Reading Elysium…</p>`;
  if (m) {
    const me = m.tiers.find((t) => t.tier === S.tax);
    mkHtml = `<div class="li-kv">
        <div><span>Launches/h</span><b>${m.pace.perHourNow ?? "—"}</b></div>
        <div><span>Grads 24h</span><b>${m.graduations.last24h}</b>${m.graduations.oneIn ? `<small>1 in ${fmtNum(m.graduations.oneIn)}</small>` : ""}</div>
        <div><span>To graduate</span><b>${m.graduations.medianMinutes != null ? m.graduations.medianMinutes + " min" : "—"}</b><small>median</small></div>
      </div>
      ${m.pace.vsAvgPct != null ? `<div class="li-row ${m.pace.vsAvgPct >= 0 ? "good" : ""}" style="margin-top:8px"><b>${m.pace.vsAvgPct >= 0 ? "+" : ""}${m.pace.vsAvgPct}%</b><span>Launch pace against the 24-hour average (${m.pace.perHourAvg}/h). More launches means more competition for the same buyers.</span></div>` : ""}
      <table class="li-tiers"><thead><tr><th>Tax</th><th>Launches</th><th>Graduations</th><th></th></tr></thead><tbody>
        ${m.tiers.filter((t) => t.launchesPct > 0 || t.graduationsPct > 0).map((t) => `<tr class="${t.tier === S.tax ? "on" : ""}"><td>${t.pct}%</td><td>${t.launchesPct}%</td><td>${t.graduationsPct}%</td><td class="${t.lift >= 1.2 ? "up" : t.lift != null && t.lift < 0.8 ? "dn" : ""}">${t.lift != null ? t.lift + "×" : "—"}</td></tr>`).join("")}
      </tbody></table>
      ${me && me.lift != null ? `<div class="li-row ${me.lift >= 1.2 ? "good" : me.lift < 0.8 ? "warn" : ""}" style="margin-top:6px"><b>${me.lift}×</b><span>Your <em>${me.pct}%</em> tier is ${me.launchesPct}% of the last ${m.sample.launches} launches and ${me.graduationsPct}% of the last ${m.sample.graduations} graduations.</span></div>` : ""}`;
  }
  box.innerHTML = `<div class="li-h"><span class="li-k">Launch Intelligence</span><h4>Pre-flight read</h4><p>Your launch, checked against live Elysium data before you sign.</p></div>
    <div class="li-s"><small><span>Identity</span><span>Montra search</span></small>${idHtml}</div>
    <div class="li-s"><small><span>Opening read</span><span>Hyperintelligence rules</span></small>${readHtml}</div>
    <div class="li-s"><small><span>Elysium now</span><span>${m ? "Montra · live" : ""}</span></small>${mkHtml}</div>
    <p class="li-foot">Counted from Montra's live data and the fixed rules Hyperintelligence scores with. It reads what has happened; it cannot tell you what a launch will do. <a href="/docs/launch-intelligence">How it works</a></p>`;
}

/* ------------------------------------------------------------------ render + bind */
function render() {
  const st = $("#stage");
  st.innerHTML = [stageIdentity, MODE === "launch" ? stageSetupLaunch : stageSetupBundle, stagePreview, stageDeploy][step]();
  bind();
  paintSteps(); paintPreview(); paintBefore(); paintLI();
  if (MODE === "launch" && (step === 1 || step === 3) && !deployed) paintBridge();
}
function bind() {
  $$("#stage [data-k]").forEach((el) => {
    el.addEventListener("input", () => {
      let v = el.value;
      if (el.dataset.k === "symbol") { v = v.replace(/[^A-Za-z0-9]/g, "").toUpperCase(); if (v !== el.value) el.value = v; }
      S[el.dataset.k] = v; save();
      paintPreview(); paintBefore(); paintSteps();
      if (["symbol", "name"].includes(el.dataset.k)) fetchLI();
      if (el.dataset.k === "firstBuy") paintLI();
      if (["firstBuy", "target"].includes(el.dataset.k)) softRefresh(el);
    });
  });
  $$("#stage [data-opt]").forEach((g) => $$("button", g).forEach((b) => (b.onclick = () => {
    const k = g.dataset.opt; let v = b.dataset.v;
    if (["tax", "snipe", "windowH", "teamShare", "burn"].includes(k)) v = Number(v);
    S[k] = v;
    if (k === "tax" && MODE === "launch" && !rowFor()) S.snipe = 0;
    save(); render();
  })));
  // MAX first buy: the Elysium balance, less the launch fee and a little gas for the launch and what comes after
  const mx = $("#fbMax");
  if (mx) mx.onclick = async () => {
    if (!wallet.address) return openWalletModal();
    mx.disabled = true;
    try {
      const ely = await elysiumBalance(wallet.address);
      const fee = TERMS ? Number(TERMS.launchFeeWei) / 1e18 : 0;
      const m = Math.floor((ely - fee - FB_MAX_KEEP) * 1e4) / 1e4;
      if (!(m > 0)) return toast(`Not enough HYPE on Elysium for a first buy: ${fmtNum(ely, 4)} HYPE, and ${FB_MAX_KEEP} stays for gas.`, true);
      S.firstBuy = String(m); save(); render();
    } catch { toast("Could not read your Elysium balance right now.", true); }
    finally { const b = $("#fbMax"); if (b) b.disabled = false; }
  };
  // creator-fee split rows
  const rowsNow = () => (S.split = splitRows().map((r) => ({ ...r })));
  $$("#stage [data-sw]").forEach((g) => $$("button", g).forEach((b) => (b.onclick = () => { rowsNow()[+g.dataset.sw].who = b.dataset.v; save(); render(); })));
  $$("#stage [data-st]").forEach((el) => el.addEventListener("input", () => { rowsNow()[+el.dataset.st].to = el.value.trim(); save(); paintBefore(); paintSteps(); }));
  $$("#stage [data-sp]").forEach((el) => el.addEventListener("input", () => {
    rowsNow()[+el.dataset.sp].pct = el.value.replace(",", ".").replace(/[^\d.]/g, ""); save();
    const t = splitTotal(), tot = $("#splitTot");
    if (tot) { tot.textContent = `Total ${t}%`; tot.className = Math.abs(t - 100) < 1e-6 ? "ok" : "bad"; }
    paintBefore(); paintSteps();
  }));
  $$("#stage [data-sx]").forEach((b) => b.onclick = () => { rowsNow().splice(+b.dataset.sx, 1); save(); render(); });
  $("#stage [data-sadd]")?.addEventListener("click", () => { const r = rowsNow(); if (r.length < 4) { r.push({ who: "address", to: "", pct: "" }); save(); render(); } });
  $("#f_siteLink")?.addEventListener("change", (e) => { S.siteLink = e.target.checked; save(); render(); });
  $("#f_burn")?.addEventListener("change", () => render());
  $("#f_protect")?.addEventListener("change", (e) => { S.protect = e.target.checked; save(); });
  $("#ack")?.addEventListener("change", (e) => { S.ack = e.target.checked; save(); paintBefore(); });
  $("#f_img")?.addEventListener("change", onImage);
  // drag and drop (and paste) an image onto the artwork box
  const drop = $("#artDrop");
  if (drop) {
    const on = (e) => { e.preventDefault(); drop.classList.add("is-over"); };
    const off = () => drop.classList.remove("is-over");
    drop.addEventListener("dragenter", on); drop.addEventListener("dragover", on);
    drop.addEventListener("dragleave", off); drop.addEventListener("dragend", off);
    drop.addEventListener("drop", (e) => { e.preventDefault(); off(); useImage([...(e.dataTransfer?.files || [])].find((f) => f.type.startsWith("image/"))); });
  }
  $("#handoff")?.addEventListener("click", () => {
    const { name, symbol, description, website, twitter, telegram, discord, farcaster, image, imageName, tax } = S;
    localStorage.setItem("zeravyn.handoff", JSON.stringify({ name, symbol, description, website, twitter, telegram, discord, farcaster, image, imageName, tax }));
    location.href = appPath("/launch");
  });
  $("#copyCa")?.addEventListener("click", () => copy(deployed.token, "Contract address copied"));
}
// paste an image (a screenshot, a copied file) while the identity step is open
addEventListener("paste", (e) => { if (step !== 0) return; const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); useImage(f); } });
// a file dropped next to the box would otherwise open in the tab and lose the form
addEventListener("dragover", (e) => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); });
addEventListener("drop", (e) => { if (e.dataTransfer?.types?.includes("Files") && !e.target.closest?.("#artDrop")) e.preventDefault(); });
let softT;
function softRefresh(el) {
  clearTimeout(softT);
  softT = setTimeout(() => {
    const pos = el.selectionStart, id = el.id;
    render();
    const n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} }
  }, 450);
}
function onImage(e) { useImage(e.target.files?.[0]); }
function useImage(f) {
  if (!f) return;
  if (f.size > 2 * 1024 * 1024) return toast("That image is over 2 MB.", true);
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) return toast("PNG, JPEG, WebP or GIF only.", true);
  const r = new FileReader();
  r.onload = () => { S.image = r.result; S.imageName = f.name; save(); render(); };
  r.readAsDataURL(f);
}

/* ------------------------------------------------------------------ bundle draft */
function saveBundle() {
  const list = JSON.parse(localStorage.getItem("zeravyn.bundles") || "[]");
  const id = S.id || "b" + Date.now().toString(36);
  S.id = id;
  const { image, ...meta } = S;
  const entry = { ...meta, hasImage: !!image, savedAt: Date.now() };
  const i = list.findIndex((b) => b.id === id);
  if (i >= 0) list[i] = entry; else list.unshift(entry);
  localStorage.setItem("zeravyn.bundles", JSON.stringify(list.slice(0, 20)));
  save();
  toast("Bundle saved on this device. It deploys when vaults go live.");
  paintYours();
}

/* ------------------------------------------------------------------ launch (real transaction) */
function logLine(msg, cls = "") { const l = $("#log"); if (!l) return; l.style.display = "block"; l.innerHTML += `${cls ? `<span class="${cls}">` : ""}${esc(msg)}${cls ? "</span>" : ""}\n`; l.scrollTop = l.scrollHeight; }
function decodeErr(e) {
  const data = e?.data || e?.info?.error?.data || e?.error?.data;
  if (typeof data === "string" && data.startsWith("0x")) { try { const p = factoryIface.parseError(data); if (p) return `The factory refused the launch: ${p.name}.`; } catch {} }
  if (e?.code === "ACTION_REJECTED" || e?.code === 4001) return "You rejected the transaction in your wallet.";
  if (/insufficient funds/i.test(e?.message || "")) return "Not enough HYPE on Elysium for the first buy plus gas. Fund your wallet first (Fund page).";
  return e?.shortMessage || e?.reason || e?.message || "The launch failed.";
}
async function deploy() {
  if (busy) return;
  if (!S.ack) return toast("Tick the confirmation first.", true);
  busy = true; paintBefore();
  $("#log") && ($("#log").innerHTML = "");
  try {
    logLine("Connecting wallet…");
    const from = await requireWallet();
    if (wallet.chainId !== ELYSIUM.chainId) throw new Error("Switch your wallet to Elysium.");
    logLine(`Wallet ${short(from)} on Elysium.`, "ok");

    logLine("Reading the launch terms from the factory…");
    TERMS = await api("/api/launch/terms");
    if (!TERMS.launchEnabled) throw new Error("Montra has paused launches right now.");
    const row = rowFor();
    if (!row) throw new Error("That tax and anti-snipe combination is no longer offered. Go back and pick another.");
    logLine(`Row #${row.id}: ${row.totalFeePips / 1e4}% tax${row.earlyBuyFeeWindow ? `, ${row.earlyBuyFeeWindow}s anti-snipe` : ""}.`, "ok");

    const bp = new E.BrowserProvider(wallet.provider);
    const signer = await bp.getSigner();
    const readCall = async (to, iface, fn, args) => iface.decodeFunctionResult(fn, await bp.call({ to, data: iface.encodeFunctionData(fn, args) }))[0];
    const salt = E.hexlify(E.randomBytes(32));
    const predicted = E.getAddress(await readCall(FACTORY, predictIface, "predictTokenAddress", [from, salt, row.id]));
    logLine(`The token's address will be ${predicted}.`, "ok");
    const website = S.siteLink ? `https://zeravyn.trade/t/${predicted}` : S.website.trim();
    let burner = null;
    if (burnOn()) {
      burner = E.getAddress(await readCall(BURN_FACTORY, burnIface, "predict", [from, salt]));
      logLine(`Buyback & burn contract: ${burner} (${(burnBps() / 100).toFixed(2)}% of the creator fee).`, "ok");
    }

    logLine("Uploading the artwork…");
    const blob = await (await fetch(S.image)).blob();
    const img = await fetch("/api/meta/image", { method: "POST", body: blob }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Image upload failed."); return j; });
    logLine(`Artwork stored: ${img.uri}`, "ok");

    logLine("Writing the metadata document…");
    const doc = await api("/api/meta/doc", { method: "POST", body: JSON.stringify({ name: S.name.trim(), symbol: S.symbol.toUpperCase(), description: S.description.trim(), image: img.uri, website, twitter: S.twitter.trim(), telegram: S.telegram.trim(), discord: S.discord.trim() }) });
    logLine(`Metadata stored: ${doc.uri}`, "ok");

    const fb = Number(S.firstBuy) || 0;
    const firstBuyWei = fb > 0 ? E.parseEther(String(fb)) : 0n;
    let minOut = 0n;
    if (fb > 0) {
      const est = firstBuyEstimate(fb, row).tokens;
      const slip = Math.min(50, Math.max(0.5, Number(S.slippage) || 3));
      minOut = E.parseUnits(Math.floor(est * (1 - slip / 100)).toString(), 18);
    }
    const { recipients, shares } = feeParams(from, burner);
    const params = {
      name: S.name.trim(), symbol: S.symbol.toUpperCase(), metadataURI: doc.uri,
      profile: { logo: img.uri, description: S.description.trim(), socials: { telegram: S.telegram.trim(), twitter: S.twitter.trim(), discord: S.discord.trim(), website, extra: S.farcaster.trim() } },
      configId: row.id, supply: BigInt(row.baseSupply), salt,
      feeRecipients: recipients, feeShares: shares, firstBuyAmount: firstBuyWei, firstBuyMinOut: minOut,
      permit: { deadline: 0n, v: 0, r: E.ZeroHash, s: E.ZeroHash },
    };
    const value = BigInt(TERMS.launchFeeWei) + firstBuyWei;
    const data = factoryIface.encodeFunctionData("launch", [params]);

    logLine("Simulating the launch…");
    let gas;
    try { gas = await bp.estimateGas({ from, to: FACTORY, data, value }); }
    catch (e) { throw new Error(decodeErr(e)); }
    logLine(`Simulation passed · gas ≈ ${gas.toString()}`, "ok");

    logLine("Confirm the transaction in your wallet…");
    const tx = await signer.sendTransaction({ to: FACTORY, data, value, gasLimit: (gas * 130n) / 100n });
    logLine(`Sent: ${tx.hash}`, "ok");
    const rc = await tx.wait();
    if (rc.status !== 1) throw new Error("The launch transaction reverted.");
    const log = rc.logs.find((l) => l.address.toLowerCase() === FACTORY.toLowerCase() && l.topics[0] === factoryIface.getEvent("TokenLaunched").topicHash);
    const ev = log ? factoryIface.parseLog(log) : null;
    deployed = { tx: tx.hash, block: rc.blockNumber, token: ev ? ev.args.token : "(see transaction)", burner, burnPct: burner ? S.burn : 0 };
    if (ev && E.getAddress(ev.args.token) !== predicted) logLine(`Note: the token landed at ${ev.args.token}, not the predicted ${predicted}.`, "err");
    logLine(`Launched: ${deployed.token}`, "ok");
    try { await api("/api/launches", { method: "POST", body: JSON.stringify({ tx: tx.hash }) }); }
    catch (e) { deployed.recordError = e.message; }
    // an agent's token: link it to the agent's page (the server checks on Montra that this wallet created it)
    if (S.agentSlug && /^0x[0-9a-fA-F]{40}$/.test(deployed.token)) {
      logLine(`Linking $${S.symbol.toUpperCase()} to its agent's page, zeravyn.trade/a/${S.agentSlug}…`);
      try { await api(`/api/agents/${S.agentSlug}/token`, { method: "POST", body: JSON.stringify({ ca: deployed.token }) }); logLine("Linked: the agent's page shows its token now.", "ok"); }
      catch (e) { logLine(`The agent page will pick the token up later: ${e.message}`, "err"); }
    }
    // the token page shows this art until Montra has indexed its own copy
    try { if (ev && S.image) sessionStorage.setItem("zeravyn.img." + String(ev.args.token).toLowerCase(), S.image); } catch {}
    localStorage.removeItem(KEY);
    toast(`$${S.symbol.toUpperCase()} is live on Elysium`);
    busy = false; render(); paintYours();
    // straight to the token's trade page: chart, buy and sell, profit and loss
    if (/^0x[0-9a-fA-F]{40}$/.test(deployed.token)) {
      let n = 4;
      const tick = () => { const el = $("#goTrade"); if (el) el.textContent = n > 0 ? `Opening the trade page in ${n}s…` : "Opening the trade page…"; if (n-- <= 0) location.href = tradeUrl(deployed.token) + "?new=1"; else setTimeout(tick, 1000); };
      tick();
    }
  } catch (e) {
    busy = false;
    logLine(decodeErr(e), "err");
    toast(decodeErr(e), true);
    paintBefore();
  }
}

/* ------------------------------------------------------------------ HYPE for the first buy: bridge it in from HyperEVM here */
// A wallet with HYPE on HyperEVM but not enough on Elysium can move it across without leaving the launch: Elysium's own
// rollup inbox (depositEth), 1:1 to the same address, usually within a minute. Nothing else is in between.
const HYPEREVM = { chainId: 999, hex: "0x3e7", rpc: "https://rpc.hyperliquid.xyz/evm", explorer: "https://hyperevmscan.io" };
const INBOX = "0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff", DEPOSIT_ETH = "0x439370b1";
const GAS_KEEP = 0.006, HEVM_RESERVE = 0.005, FB_MAX_KEEP = 0.01;
let bridging = false;
async function hyperEvmBalance(addr) {
  const r = await fetch(HYPEREVM.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [addr, "latest"] }) }).then((x) => x.json());
  if (!r.result) throw new Error("HyperEVM did not answer");
  return Number(E.formatEther(BigInt(r.result)));
}
const elysiumBalance = async (addr) => (await api(`/api/balance/${addr}`)).hype;
let bridgeSeq = 0;
async function paintBridge() {
  let box = $("#bridgeBox");
  if (!box) return;
  const fb = Number(S.firstBuy) || 0, fee = TERMS ? Number(TERMS.launchFeeWei) / 1e18 : 0;
  const need = fb + fee + GAS_KEEP;
  if (!wallet.address) {
    box.innerHTML = `<div class="bridge"><div><b>HYPE on Elysium</b><span>Connect your wallet to check it covers ${fb ? "the first buy and " : ""}gas. HYPE on HyperEVM can be bridged in right here.</span></div><button class="btn btn--sm" type="button" id="brConnect">Connect wallet</button></div>`;
    $("#brConnect").onclick = openWalletModal;
    return;
  }
  box.innerHTML = `<div class="bridge"><div><b>HYPE on Elysium</b><span>Reading your balances…</span></div></div>`;
  const mine = ++bridgeSeq;
  const [e, h] = await Promise.allSettled([elysiumBalance(wallet.address), hyperEvmBalance(wallet.address)]);
  if (mine !== bridgeSeq) return;                      // a newer read (the form re-rendered) owns the box now
  box = $("#bridgeBox");
  if (!box) return;
  const ely = e.status === "fulfilled" ? e.value : null, hevm = h.status === "fulfilled" ? h.value : null;
  if (ely == null) { box.innerHTML = `<div class="bridge"><div><b>HYPE on Elysium</b><span>Could not read your balance right now.</span></div></div>`; return; }
  const short = need - ely;
  const line = `On Elysium <b>${fmtNum(ely, 4)} HYPE</b>${hevm != null ? ` · on HyperEVM <b>${fmtNum(hevm, 4)} HYPE</b>` : ""}`;
  if (short <= 0) { box.innerHTML = `<div class="bridge is-ok"><div><b>Enough HYPE on Elysium</b><span>${line}. This launch needs about ${fmtNum(need, 4)} HYPE${fb ? ` (${fmtNum(fb, 4)} first buy + gas)` : " for gas"}.</span></div></div>`; return; }
  const amount = Math.ceil((short + 0.001) * 10000) / 10000;
  if (hevm != null && hevm - HEVM_RESERVE >= amount) {
    box.innerHTML = `<div class="bridge is-short"><div><b>${fmtNum(short, 4)} HYPE short on Elysium</b><span>${line}. Bridge ${fmtNum(amount, 4)} HYPE from HyperEVM through Elysium's own inbox: 1:1 to your address, usually within a minute. Your wallet will switch to HyperEVM to sign, then back.</span></div><button class="btn btn--sm btn--mint" type="button" id="brGo">Bridge ${fmtNum(amount, 4)} HYPE to Elysium</button></div><div class="log" id="brLog" style="display:none"></div>`;
    $("#brGo").onclick = () => bridgeIn(amount);
  } else {
    box.innerHTML = `<div class="bridge is-short"><div><b>${fmtNum(short, 4)} HYPE short on Elysium</b><span>${line}. ${hevm != null ? `There is not enough HYPE on HyperEVM either (keep ${HEVM_RESERVE} there for gas).` : ""} Move HYPE from Hyperliquid to HyperEVM first, then bridge it in on <a class="ulink" href="/fund">Fund</a>, or lower the first buy.</span></div></div>`;
  }
}
function brSay(t, cls = "") { const l = $("#brLog"); if (!l) return; l.style.display = "block"; l.innerHTML += `${cls ? `<span class="${cls}">` : ""}${esc(t)}${cls ? "</span>" : ""}\n`; }
async function bridgeIn(amount) {
  if (bridging) return;
  bridging = true;
  const btn = $("#brGo"); if (btn) { btn.disabled = true; btn.textContent = "Bridging…"; }
  try {
    const p = wallet.provider || window.ethereum;
    const before = await elysiumBalance(wallet.address).catch(() => null);
    brSay("Switching your wallet to HyperEVM…");
    try { await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HYPEREVM.hex }] }); }
    catch (e) {
      if (e?.code === 4902 || /Unrecognized chain|not been added/i.test(e?.message || "")) await p.request({ method: "wallet_addEthereumChain", params: [{ chainId: HYPEREVM.hex, chainName: "HyperEVM", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: [HYPEREVM.rpc], blockExplorerUrls: [HYPEREVM.explorer] }] });
      else throw e;
    }
    const signer = await new E.BrowserProvider(p).getSigner();
    brSay(`Depositing ${amount} HYPE through the Elysium inbox… confirm it in your wallet.`);
    const tx = await signer.sendTransaction({ to: INBOX, data: DEPOSIT_ETH, value: E.parseEther(String(amount)) });
    brSay(`Sent: ${tx.hash}`, "ok");
    const rc = await tx.wait();
    if (rc?.status !== 1) throw new Error("The deposit reverted on HyperEVM.");
    brSay("Confirmed on HyperEVM. Switching back to Elysium…", "ok");
    await wallet.switchChain().catch(() => {});
    brSay("Waiting for it to land on Elysium…");
    const start = Date.now();
    while (Date.now() - start < 180_000) {
      await new Promise((r) => setTimeout(r, 4000));
      const now = await elysiumBalance(wallet.address).catch(() => null);
      if (now != null && before != null && now >= before + amount * 0.999) { brSay(`Arrived. Elysium balance: ${fmtNum(now, 4)} HYPE.`, "ok"); toast("HYPE is on Elysium: you can launch"); break; }
    }
  } catch (e) {
    const msg = e?.code === 4001 || e?.code === "ACTION_REJECTED" ? "You rejected it in your wallet." : /insufficient funds/i.test(e?.message || "") ? "Not enough HYPE on HyperEVM for this amount plus gas." : e?.shortMessage || e?.message || "The bridge failed.";
    brSay(msg, "err"); toast(msg, true);
    await wallet.switchChain().catch(() => {});
  } finally {
    bridging = false;
    setTimeout(() => paintBridge(), 1500);
  }
}

/* ------------------------------------------------------------------ your launches / bundles */
async function paintYours() {
  const body = $("#yoursBody");
  if (MODE === "bundle") {
    const list = JSON.parse(localStorage.getItem("zeravyn.bundles") || "[]");
    body.className = list.length ? "" : "mini";
    body.innerHTML = list.length
      ? `<div class="mini-list">${list.map((b) => `<a href="#" data-id="${esc(b.id)}"><span class="ph">${identicon(b.symbol || "x", 26)}</span><span>${esc(b.name || "unnamed")} · $${esc(b.symbol || "—")}</span><small style="margin-left:auto;font-family:var(--mono);font-size:9.5px;color:var(--text-muted)">DRAFT</small></a>`).join("")}</div><p class="hint">Saved on this device. Deploys when bundle vaults go live.</p>`
      : "No bundles saved on this device yet.";
    $$("#yoursBody a[data-id]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); const b = list.find((x) => x.id === a.dataset.id); if (b) { S = { ...S, ...b }; save(); go(0); } }));
    return;
  }
  if (!wallet.address) { body.className = "mini"; body.innerHTML = `Connect a wallet to see the launches it created. <button class="btn btn--sm" style="margin:10px 0 0" id="yc">Connect</button>`; $("#yc").onclick = openWalletModal; return; }
  body.className = "mini"; body.textContent = "Loading…";
  try {
    const r = await api(`/api/wallet/${wallet.address}/launches`);
    const list = r.tokens || r.launches || [];
    body.className = "";
    body.innerHTML = list.length
      ? `<div class="mini-list">${list.slice(0, 6).map((t) => `<a href="${tradeUrl(t.address)}">${t.imageUrl ? `<img src="${esc(ipfsToHttp(t.imageUrl))}" alt="">` : `<span class="ph">${identicon(t.address, 26)}</span>`}<span>${esc(t.name)} · $${esc(t.symbol)}</span></a>`).join("")}</div>`
      : `<div class="mini">This wallet hasn't launched a token on Elysium yet.</div>`;
  } catch { body.className = "mini"; body.textContent = "Couldn't load launches right now."; }
}
wallet.on(paintYours);
wallet.on(() => { if (MODE === "launch" && (step === 1 || step === 3) && !deployed && !bridging) paintBridge(); });
paintYours();
render();
// a prepared launch: /launch?preset=<id> fills the form (name, ticker, art, links, terms); nothing is sent until you sign
(async () => {
  const id = new URLSearchParams(location.search).get("preset");
  if (MODE !== "launch" || !id || !/^[a-z0-9-]{1,40}$/.test(id)) return;
  try {
    const pre = await api(`/api/preset/${id}`);
    S = { ...blank, ...pre, ack: false };
    save(); step = 0; render();
    toast(`Prepared launch loaded: ${S.name}`);
  } catch (e) { toast(`Preset "${id}" not found`, true); }
})();
