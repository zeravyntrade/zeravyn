import { mountShell, api, $, esc, fmtNum, fmtUsd, fmtPrice, short, safeUrl, wallet, openWalletModal, requireWallet, toast, tokenUrl, tradeUrl, ELYSIUM } from "/assets/js/core.js";
import { ago, feePct, stageTag, bindCopy, css } from "/assets/js/pages/tokens-ui.js";

mountShell();
document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

const HOOK = "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC";
const LENS = "0xb4c202910C40C3A83F6C55683460790AaEc487d4";
const { ethers } = window;
const readProvider = new ethers.JsonRpcProvider(ELYSIUM.rpc, ELYSIUM.chainId, { staticNetwork: true });
const lens = new ethers.Contract(LENS, ["function creatorClaimable(address hook,bytes32 poolId) view returns (uint256)"], readProvider);

const root = $("#root");
bindCopy(root);
// Read-only view of any address: /portfolio?address=0x…
const viewParam = new URLSearchParams(location.search).get("address");
const viewAddr = viewParam && /^0x[0-9a-fA-F]{40}$/.test(viewParam) ? viewParam : null;
let seq = 0;

const tokCell = (t) => `<div class="tok">${safeUrl(t.imageUrl) ? `<img src="${esc(safeUrl(t.imageUrl))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="ph">${esc((t.symbol || "?").slice(0, 2))}</span>`}<div><b>${esc(t.name || t.symbol || short(t.address || t.token))}</b><div class="mono" style="font-size:11px;color:var(--text-muted)">$${esc(t.symbol || "—")} · ${esc(short(t.address || t.token))}</div></div></div>`;
const sec = (id, title, note, inner) => `<section class="psec" id="${id}"><div class="psec__h"><h2>${title}</h2><span>${note}</span></div>${inner}</section>`;
const loading = '<div class="skel" style="height:120px"></div>';

function connectPrompt() {
  root.innerHTML = `<div class="connect-hero"><h2>Connect a wallet to see your portfolio.</h2>
    <p>Positions, the tokens you launched and the creator fees waiting for you, read from Elysium. Nothing is stored about you.</p>
    <button class="btn btn--lg" id="cBtn" type="button">Connect wallet</button></div>`;
  $("#cBtn").onclick = openWalletModal;
}

async function render() {
  const addr = viewAddr || wallet.address;
  const my = ++seq;
  if (!addr) { $("#who").textContent = "Your positions, launches and creator fees on Elysium."; return connectPrompt(); }
  const own = wallet.address && wallet.address.toLowerCase() === addr.toLowerCase();
  $("#who").innerHTML = `${viewAddr && !own ? "Viewing" : "Wallet"} <span class="mono" style="font-size:13px;color:var(--text-strong)">${esc(short(addr))}</span> on Elysium${viewAddr && !own ? " · read only" : ""}`;
  root.innerHTML = `<div class="stats">
      <div><small>HYPE on Elysium</small><b id="pBal">—</b><div class="sub" id="pBalSub">&nbsp;</div></div>
      <div><small>Holdings value</small><b id="pVal">—</b><div class="sub" id="pValSub">&nbsp;</div></div>
      <div><small>Tokens launched</small><b id="pLaunch">—</b><div class="sub" id="pLaunchSub">&nbsp;</div></div>
    </div>
    ${sec("positions", "Positions", "tokens this wallet holds", `<div id="posBox">${loading}</div>`)}
    ${sec("launches", "Your launches", "tokens this wallet created", `<div id="lauBox">${loading}</div>`)}
    ${sec("fees", "Creator fees", "pools whose creator fees this wallet is paid", `<div id="feeBox">${loading}</div>`)}
    ${sec("trades", "Recent trades", "last 100 across every token", `<div id="trdBox">${loading}</div>`)}`;
  if (location.hash) setTimeout(() => document.querySelector(location.hash)?.scrollIntoView(), 50);

  const get = (k) => api(`/api/wallet/${addr}/${k}`);
  const [bal, hold, lau, lanes, trades, hype] = await Promise.allSettled([api(`/api/balance/${addr}`), get("holdings"), get("launches"), get("lanes"), get("trades"), api("/api/hype")]);
  if (my !== seq) return;
  const hypeUsd = hype.status === "fulfilled" ? hype.value.price : null;

  // header strip
  if (bal.status === "fulfilled") {
    $("#pBal").textContent = fmtNum(bal.value.hype, 4) + " HYPE";
    $("#pBalSub").textContent = hypeUsd ? fmtUsd(bal.value.hype * hypeUsd) : " ";
  } else $("#pBalSub").textContent = "Elysium did not answer";

  // positions
  if (hold.status === "fulfilled") {
    const h = (hold.value.holdings || []).slice().sort((a, b) => (b.valueUsd || 0) - (a.valueUsd || 0));
    const total = h.reduce((s, x) => s + (x.valueUsd || 0), 0);
    $("#pVal").textContent = fmtUsd(total, { dp: 0 });
    $("#pValSub").textContent = `${fmtNum(hold.value.total ?? h.length)} tokens`;
    $("#posBox").innerHTML = h.length
      ? `<div class="scrollx"><table class="rows"><thead><tr><th>Token</th><th>Balance</th><th>Price</th><th>Value</th><th>Stage</th><th></th></tr></thead><tbody>${h.map((t) => `<tr><td>${tokCell(t)}</td><td class="num">${fmtNum(Number(t.balance) / 1e18, 0)}</td><td class="num">${fmtPrice(t.priceUsd)}</td><td class="num">${fmtUsd(t.valueUsd, { dp: 2 })}<div style="font-size:10.5px;color:var(--text-muted)">${fmtNum(Number(t.value), 4)} HYPE</div></td><td>${stageTag(t)}</td><td><a class="btn btn--sm" href="${esc(tradeUrl(t.address))}">Trade</a></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><h3>No positions.</h3><p>This wallet holds no Elysium launch tokens right now.</p><div class="btns"><a class="btn btn--ghost" href="/discover">Discover tokens</a></div></div>`;
  } else { $("#posBox").innerHTML = `<div class="notice notice--err">Positions unavailable: ${esc(hold.reason?.message)}</div>`; }

  // launches
  if (lau.status === "fulfilled") {
    const l = lau.value.tokens || [];
    $("#pLaunch").textContent = fmtNum(lau.value.total ?? l.length);
    $("#pLaunchSub").textContent = l.length ? `latest ${ago(Math.max(...l.map((x) => x.launchedAt || 0)))}` : "none yet";
    $("#lauBox").innerHTML = l.length
      ? `<div class="scrollx"><table class="rows"><thead><tr><th>Token</th><th>Market cap</th><th>24h volume</th><th>Holders</th><th>Fee</th><th>Fees to</th><th>Launched</th><th></th></tr></thead><tbody>${l.map((t) => `<tr><td>${tokCell(t)}</td><td class="num">${fmtUsd(t.marketCapUsd, { compact: true })}</td><td class="num">${fmtUsd(t.volume24hUsd, { compact: true })}</td><td class="num">${fmtNum(t.holders)}</td><td class="num">${feePct(t.totalFeePips)}</td><td class="num">${esc(t.recipientKind || "—")}</td><td class="num">${ago(t.launchedAt)}</td><td><div style="display:flex;gap:6px"><a class="btn btn--sm" href="${esc(tradeUrl(t.address))}">Trade</a><button class="btn btn--sm btn--ghost" type="button" data-copy="${esc(t.address)}">CA</button></div></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><h3>No launches yet.</h3><p>Tokens this wallet launches on Elysium show up here.</p><div class="btns"><a class="btn" href="/launch">Launch a token</a></div></div>`;
  } else { $("#lauBox").innerHTML = `<div class="notice notice--err">Launches unavailable: ${esc(lau.reason?.message)}</div>`; }

  // creator fees (lanes) + live claimable from the chain
  if (lanes.status === "fulfilled") {
    const ln = lanes.value.tokens || [];
    if (!ln.length) {
      $("#feeBox").innerHTML = `<div class="empty"><h3>No creator fees routed here.</h3><p>When a pool's creator fees pay this wallet, directly or through a split, it is listed here with what you can claim.</p></div>`;
    } else {
      $("#feeBox").innerHTML = `<div class="scrollx"><table class="rows"><thead><tr><th>Token</th><th>Route</th><th>Claimable now</th><th>Value</th><th></th></tr></thead><tbody>${ln.map((t, i) => {
        const direct = t.poolId && t.recipient && t.recipient.toLowerCase() === addr.toLowerCase();
        return `<tr><td>${tokCell(t)}</td><td class="num">${esc(t.recipientKind || "—")}${direct ? "" : '<div style="font-size:10.5px;color:var(--text-muted)">paid through a split</div>'}</td><td class="num" id="cl${i}">reading…</td><td class="num" id="cv${i}">—</td><td>${direct && own ? `<button class="btn btn--sm" type="button" data-claim="${esc(t.poolId)}" data-i="${i}">Claim</button>` : direct ? '<span class="mono" style="font-size:10.5px;color:var(--text-muted)">connect this wallet to claim</span>' : '<span class="mono" style="font-size:10.5px;color:var(--text-muted)">claim from the splitter</span>'}</td></tr>`;
      }).join("")}</tbody></table></div>`;
      ln.forEach(async (t, i) => {
        if (!t.poolId) { $("#cl" + i).textContent = "—"; return; }
        try {
          const wei = await lens.creatorClaimable(HOOK, t.poolId);
          if (my !== seq) return;
          const v = Number(ethers.formatEther(wei));
          $("#cl" + i).textContent = fmtNum(v, 4) + " HYPE";
          $("#cv" + i).textContent = hypeUsd ? fmtUsd(v * hypeUsd) : "—";
          const b = root.querySelector(`[data-claim][data-i="${i}"]`);
          if (b && !(v > 0)) b.disabled = true;
        } catch { const el = $("#cl" + i); if (el) el.textContent = "—"; }
      });
    }
  } else { $("#feeBox").innerHTML = `<div class="notice notice--err">Creator fees unavailable: ${esc(lanes.reason?.message)}</div>`; }

  // trades
  if (trades.status === "fulfilled") {
    const tr = (trades.value.trades || []).slice(0, 50);
    $("#trdBox").innerHTML = tr.length
      ? `<div class="scrollx"><table class="rows"><thead><tr><th>When</th><th>Token</th><th>Side</th><th>HYPE</th><th>Tokens</th><th>Price</th><th>Tx</th></tr></thead><tbody>${tr.map((t) => {
          const q = Number(t.quoteAmount) / 10 ** (t.quote?.decimals ?? 18);
          const px = Number(t.price) * (t.quote?.usd || 0);
          return `<tr><td class="num">${ago(t.t)}</td><td><b style="color:var(--text-strong)">$${esc(t.symbol)}</b> <span class="mono" style="font-size:11px;color:var(--text-muted)">${esc(short(t.token))}</span></td><td><span class="side ${t.isBuy ? "buy" : "sell"}">${t.isBuy ? "BUY" : "SELL"}</span></td><td class="num">${fmtNum(q, 4)}</td><td class="num">${fmtNum(Number(t.tokenAmount) / 1e18, 0)}</td><td class="num">${px ? fmtPrice(px) : "—"}</td><td class="num">${esc(String(t.txHash || "").slice(0, 10))}…</td></tr>`;
        }).join("")}</tbody></table></div>`
      : `<div class="empty"><h3>No trades.</h3><p>This wallet has not traded an Elysium launch token.</p></div>`;
  } else { $("#trdBox").innerHTML = `<div class="notice notice--err">Trades unavailable: ${esc(trades.reason?.message)}</div>`; }
}

root.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-claim]");
  if (!b) return;
  try {
    const me = await requireWallet();
    b.disabled = true; b.textContent = "Claiming…";
    const provider = new ethers.BrowserProvider(wallet.provider);
    const signer = await provider.getSigner();
    const hook = new ethers.Contract(HOOK, ["function claim(bytes32 poolId,address to) returns (uint256)"], signer);
    const tx = await hook.claim(b.dataset.claim, me);
    toast("Claim sent: " + tx.hash.slice(0, 12) + "…");
    const rc = await tx.wait();
    if (rc?.status !== 1) throw new Error("The claim reverted.");
    toast("Creator fees claimed");
    render();
  } catch (err) {
    toast(err?.shortMessage || err?.reason || err?.message || "Claim failed", true);
    b.disabled = false; b.textContent = "Claim";
  }
});

wallet.on(() => render());
render();
