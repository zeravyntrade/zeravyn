// ZERAVYN server: static pages + a small API over real data.
//  - Elysium (chain 99901) over JSON-RPC: balances, launch terms, launch receipts
//  - Montra's public API (the launchpad tokens launch through): stats, tokens, wallets
//  - Hyperliquid's info API: HYPE price and candles
// Nothing here invents numbers: a source that does not answer yields an error
// or an empty list, and the page shows that.

import http from "node:http";
import { readFile, writeFile, stat, mkdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { JsonRpcProvider, Contract, Interface, getAddress, isAddress, formatEther, Network, AbiCoder, keccak256 } from "ethers";
import { makeIntel } from "./lib/intel.mjs";
import { makeProfiles } from "./lib/profiles.mjs";
import { makeLaunchIntel } from "./lib/launchintel.mjs";
import { makeAgents } from "./lib/agents.mjs";
import { BRAINS } from "./lib/brains.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUB = join(ROOT, "public");
const DATA = join(ROOT, "data");

// .env (optional): PORT, RPC_URL, PUBLIC_RPC. secrets/web.env (optional, never in the repo): OPENROUTER_API_KEY for Hyperintelligence
for (const f of [join(ROOT, ".env"), join(ROOT, "secrets", "web.env")]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
// the site's AI spend has its own daily cap, apart from the Telegram bot's
process.env.LLM_DAILY_USD = process.env.LLM_WEB_DAILY_USD || "3";
const PORT = Number(process.env.PORT || 9360);
const RPCS = (process.env.RPC_URL || "https://rpc.elysium.kinetiq.xyz").split(",").map((s) => s.trim()).filter(Boolean);
const MONTRA_API = "https://api.montramarkets.xyz";
const HL_INFO = "https://api.hyperliquid.xyz/info";

const CHAIN_ID = 99901;
const ADDR = {
  registry: "0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7",
  factory: "0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15",
  router: "0xc6E9a8E1a99023B67067B8A3605403b8d7B3A157",
  lens: "0xb4c202910C40C3A83F6C55683460790AaEc487d4",
  hook: "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11",
};
const ZERO = "0x0000000000000000000000000000000000000000";

const LAUNCH_CONFIG_TYPE =
  "tuple(uint256 moduleSetId,address quote,uint256 baseSupply,int24 tickSpacing,int24 startTick,uint24 graduationTicks,uint24 lpLineTicks,uint24 totalFeePips,uint24 totalFeeMinPips,uint24 protocolFeePips,uint24 lpFeePips,uint24 earlyBuyFeeStartPips,uint32 earlyBuyFeeWindow,address liquidityPolicy,bool liquiditySealed,uint32 streamDuration,uint16 pushBountyBps,uint128 pushFloor,bool enabled,bool exists)";
const factoryIface = new Interface([
  "function launchFee() view returns (uint256)",
  "function launchEnabled() view returns (bool)",
  "function configCount() view returns (uint256)",
  `function getConfig(uint256 id) view returns (${LAUNCH_CONFIG_TYPE})`,
  "event TokenLaunched(address indexed token,address indexed creator,bytes32 indexed poolId,uint256 configId,address quote,bool quoteIsCurrency0,uint256 supply,int24 startTick,address feeRecipient,bool feeLocked,uint256 firstBuyIn,uint256 firstBuyOut)",
]);
const mcIface = new Interface([
  "function aggregate3(tuple(address target,bool allowFailure,bytes callData)[] calls) payable returns (tuple(bool success,bytes returnData)[] returnData)",
]);

const network = Network.from(CHAIN_ID);
const providers = RPCS.map((u) => new JsonRpcProvider(u, network, { staticNetwork: network, batchMaxCount: 1 }));
async function rpc(fn) {
  let last;
  for (const p of providers) {
    for (let a = 0; a < 2; a++) {
      try { return await fn(p); } catch (e) { last = e; await sleep(300 * (a + 1)); }
    }
  }
  throw last;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------------------------------------------------------- cache */
const cache = new Map();
async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v;
  if (hit?.p) return hit.p;
  const p = fn().then((v) => { cache.set(key, { at: Date.now(), v }); return v; })
    .catch((e) => { if (hit) { cache.set(key, { ...hit, p: null }); return hit.v; } cache.delete(key); throw e; });
  cache.set(key, { ...(hit || { at: 0 }), p });
  return p;
}

async function getJson(url, opts = {}, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
      const t = await r.text();
      let j; try { j = JSON.parse(t); } catch { j = null; }
      if (r.ok && j && !j.error) return j;
      last = new Error(j?.error || `HTTP ${r.status}`);
      if (r.status === 404) break;
    } catch (e) { last = e; }
    await sleep(500 * (i + 1));
  }
  throw last;
}
const montra = (path) => getJson(MONTRA_API + path);
const hl = (body) => getJson(HL_INFO, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/* ---------------------------------------------------------------- data */
async function hypePrice() {
  return cached("hype", 15_000, async () => {
    const mids = await hl({ type: "allMids" });
    const p = Number(mids?.HYPE);
    if (!(p > 0)) throw new Error("no HYPE mid");
    return p;
  });
}

const RANGES = {
  "24h": { ms: 864e5, interval: "15m" },
  "7d": { ms: 7 * 864e5, interval: "1h" },
  "30d": { ms: 30 * 864e5, interval: "4h" },
  all: { ms: 0, interval: "1d" },
};
async function hypeCandles(range) {
  const R = RANGES[range] || RANGES["7d"];
  return cached("candles:" + range, range === "24h" ? 60_000 : 300_000, async () => {
    const end = Date.now();
    const start = R.ms ? end - R.ms : Date.UTC(2024, 10, 29);
    const rows = await hl({ type: "candleSnapshot", req: { coin: "HYPE", interval: R.interval, startTime: start, endTime: end } });
    return rows.map((c) => ({ t: c.t, c: Number(c.c), v: Number(c.v) }));
  });
}

async function montraStats() {
  return cached("mstats", 60_000, async () => {
    const [stats, daily] = await Promise.all([montra("/api/stats"), montra("/api/stats/daily")]);
    // fold the per-quote daily rows into one row per day (HYPE-quote numbers in HYPE; launches/swaps across all quotes)
    const byDay = new Map();
    for (const r of daily.days || []) {
      const d = byDay.get(r.day) || { day: r.day, launches: 0, swaps: 0, hypeVolume: 0, hypeFees: 0, hypeProtocol: 0 };
      d.launches += r.launches || 0;
      d.swaps += r.swaps || 0;
      if (r.quote === ZERO) {
        d.hypeVolume += Number(r.volume) / 1e18;
        d.hypeFees += Number(r.fees) / 1e18;
        d.hypeProtocol += Number(r.protocolFees) / 1e18;
      }
      byDay.set(r.day, d);
    }
    const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
    return {
      totals: {
        tokensLaunched: stats.tokensLaunched, launched24h: stats.launched24h, holders: stats.holders,
        volumeUsd: stats.volumeUsd, volume24hUsd: stats.volume24hUsd, feesUsd: stats.feesUsd, fees24hUsd: stats.fees24hUsd,
        swaps: stats.swaps, swaps24h: stats.swaps24h,
      },
      days,
      at: Date.now(),
    };
  });
}

async function readMany(calls) {
  const data = mcIface.encodeFunctionData("aggregate3", [calls.map((c) => ({ target: c.target, allowFailure: true, callData: c.data }))]);
  const raw = await rpc((p) => p.call({ to: ADDR.multicall3, data }));
  const [res] = mcIface.decodeFunctionResult("aggregate3", raw);
  return res.map((r) => (r.success ? r.returnData : null));
}

async function launchTerms() {
  return cached("terms", 60_000, async () => {
    const head = await readMany([
      { target: ADDR.factory, data: factoryIface.encodeFunctionData("configCount") },
      { target: ADDR.factory, data: factoryIface.encodeFunctionData("launchFee") },
      { target: ADDR.factory, data: factoryIface.encodeFunctionData("launchEnabled") },
    ]);
    if (head.some((x) => !x)) throw new Error("The launch factory did not answer.");
    const count = Number(factoryIface.decodeFunctionResult("configCount", head[0])[0]);
    const fee = factoryIface.decodeFunctionResult("launchFee", head[1])[0];
    const enabled = factoryIface.decodeFunctionResult("launchEnabled", head[2])[0];
    const rows = [];
    const ids = Array.from({ length: Math.min(count, 400) }, (_, i) => i);
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const out = await readMany(chunk.map((id) => ({ target: ADDR.factory, data: factoryIface.encodeFunctionData("getConfig", [id]) })));
      out.forEach((r, k) => {
        if (!r) return;
        const c = factoryIface.decodeFunctionResult("getConfig", r)[0];
        if (!c.exists || !c.enabled || c.quote !== ZERO || Number(c.moduleSetId) !== 0) return;
        rows.push({
          id: chunk[k], totalFeePips: Number(c.totalFeePips), protocolFeePips: Number(c.protocolFeePips),
          earlyBuyFeeStartPips: Number(c.earlyBuyFeeStartPips), earlyBuyFeeWindow: Number(c.earlyBuyFeeWindow),
          startTick: Number(c.startTick), tickSpacing: Number(c.tickSpacing), graduationTicks: Number(c.graduationTicks),
          baseSupply: c.baseSupply.toString(),
        });
      });
    }
    return { chainId: CHAIN_ID, factory: ADDR.factory, launchFeeWei: fee.toString(), launchEnabled: enabled, rows, at: Date.now() };
  });
}

/* everything the /verify page shows, read live from the chains and the public APIs (15 s cache) */
const HYPEREVM_RPC = "https://rpc.hyperliquid.xyz/evm";
const INBOX = "0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff";
const IMPL_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";
const hevm = new JsonRpcProvider(HYPEREVM_RPC, Network.from(999), { staticNetwork: Network.from(999), batchMaxCount: 1 });
async function verifyFacts() {
  return cached("verify", 15_000, async () => {
    const at = Date.now();
    const settle = (p) => p.then((v) => v, () => null);
    const [block, code, impl, terms, hBlock, inboxCode, price, own] = await Promise.all([
      settle(rpc((p) => p.getBlock("latest"))), settle(rpc((p) => p.getCode(ADDR.factory))), settle(rpc((p) => p.getStorage(ADDR.factory, IMPL_SLOT))),
      settle(launchTerms()), settle(hevm.getBlockNumber()), settle(hevm.getCode(INBOX)), settle(hypePrice()), readLaunches(),
    ]);
    let cfg = {}; try { cfg = JSON.parse(readFileSync(join(ROOT, "config", "site.json"), "utf8")); } catch {}
    const ca = /^0x[0-9a-fA-F]{40}$/.test(cfg.ca || "") ? cfg.ca : "";
    let token = null;
    if (ca) {
      const [tcode, card] = await Promise.all([settle(rpc((p) => p.getCode(ca))), settle(montra("/api/tokens/" + ca.toLowerCase()))]);
      token = { ca, codeBytes: tcode ? (tcode.length - 2) / 2 : null, name: card?.name ?? null, symbol: card?.symbol ?? null, holders: card?.holders ?? null, feeTierPct: card?.totalFeePips != null ? card.totalFeePips / 10000 : null,
        feeRecipient: card?.recipientKind ?? null, creator: card?.creator ?? null, poolId: card?.poolId ?? null, montraUrl: "https://montramarkets.xyz/token/" + ca.toLowerCase() };
    }
    const tiers = terms ? [...new Set(terms.rows.map((r) => r.totalFeePips / 1e4))].sort((a, b) => a - b) : [];
    const snipe = terms ? [...new Set(terms.rows.map((r) => r.earlyBuyFeeWindow).filter(Boolean))].sort((a, b) => a - b) : [];
    return {
      at,
      elysium: block ? { chainId: CHAIN_ID, block: block.number, blockTime: block.timestamp * 1000 } : null,
      factory: { address: ADDR.factory, codeBytes: code ? (code.length - 2) / 2 : null, implementation: impl ? getAddress("0x" + impl.slice(26)) : null,
        launchEnabled: terms?.launchEnabled ?? null, launchFeeWei: terms?.launchFeeWei ?? null, rows: terms?.rows.length ?? null, feeTiersPct: tiers, antiSnipeSeconds: snipe },
      addresses: ADDR,
      inbox: { address: INBOX, chain: "HyperEVM (999)", codeBytes: inboxCode ? (inboxCode.length - 2) / 2 : null, hyperevmBlock: hBlock },
      launches: { count: own.length, latest: own.slice(0, 10).map((l) => ({ tx: l.tx, token: l.token, block: l.block, at: l.at })) },
      token,
      sources: { hypeUsd: price, hyperliquid: price != null, montra: terms != null || !!token, elysiumRpc: !!block },
      notLive: ["Bundle vaults", "Engine agents", "Momentum Funds"],
    };
  });
}

/* $ZERAV creator-fee split, read live: the Montra splitter (40/40/5/15, fixed at launch), the burner and the holder
   share. Totals come from contract state; the activity log from their events, indexed from the deploy block. */
const slotIface = new Interface([
  "function splitter() view returns (address)", "function token() view returns (address)", "function admin() view returns (address)", "function keeper() view returns (address)",
  "function totalCollected() view returns (uint256)", "function lastRun() view returns (uint256)", "function shareBps() view returns (uint16)",
  "function maxPerRun() view returns (uint256)", "function totalSpent() view returns (uint256)", "function totalBurned() view returns (uint256)", "function runs() view returns (uint256)",
  "function totalPaid() view returns (uint256)", "function totalClaimable() view returns (uint256)", "function roundCount() view returns (uint256)", "function claimable(address) view returns (uint256)",
  "function rounds(uint256) view returns (uint256 budget,uint256 declaredTotal,uint256 minBalance,uint256 paidBalance,uint256 paidAmount,uint64 startedAt,uint32 holders,uint32 paidCount,address last,bool open)",
  "event BuybackBurn(uint256 indexed run,uint256 hypeIn,uint256 tokensBurned,uint256 totalSpent,uint256 totalBurned,uint256 supplyAfter)",
  "event RoundStarted(uint256 indexed round,uint256 budget,uint256 declaredTotal,uint256 minBalance,uint32 holders,uint256 priceUsdE18,uint256 hypeUsdE8)",
  "event RoundFinished(uint256 indexed round,uint32 paidCount,uint256 paidAmount,uint256 carriedOver)",
  "event Paid(uint256 indexed round,address indexed holder,uint256 balance,uint256 amount,bool pushed)",
  "event Claimed(address indexed holder,address to,uint256 amount)",
]);
const splitIface = new Interface([
  "function recipients() view returns (address[])", "function shares() view returns (uint16[])", "function owed(address) view returns (uint256)", "function totalOwed() view returns (uint256)",
  "event Collected(address recipient,address to,uint256 amount)", "event Distributed(uint256 amount)",
]);
const ercIface = new Interface(["function totalSupply() view returns (uint256)", "function balanceOf(address) view returns (uint256)"]);
const readFees = () => { try { return JSON.parse(readFileSync(join(ROOT, "config", "fees.json"), "utf8")); } catch { return null; } };
const siteCa = () => { try { const c = JSON.parse(readFileSync(join(ROOT, "config", "site.json"), "utf8")); return /^0x[0-9a-fA-F]{40}$/.test(c.ca || "") ? c.ca : ""; } catch { return ""; } };
async function callMany(calls) {
  const out = await readMany(calls.map(([target, iface, fn, args = []]) => ({ target, data: iface.encodeFunctionData(fn, args) })));
  return out.map((r, i) => { if (!r) return null; try { const [, iface, fn] = calls[i]; const d = iface.decodeFunctionResult(fn, r); return d.length === 1 ? d[0] : d; } catch { return null; } });
}
// event index: from the deploy block on, kept in data/fees-index.json
const FEES_INDEX = join(DATA, "fees-index.json");
let feeIdx = null;
const blockTimes = new Map();
async function blockTime(n) {
  if (blockTimes.has(n)) return blockTimes.get(n);
  const b = await rpc((p) => p.getBlock(n)).catch(() => null);
  const t = b ? b.timestamp * 1000 : null;
  if (t) { blockTimes.set(n, t); if (blockTimes.size > 4000) blockTimes.delete(blockTimes.keys().next().value); }
  return t;
}
async function indexFeeEvents(cfg, splitter) {
  if (!feeIdx) { try { feeIdx = JSON.parse(await readFile(FEES_INDEX, "utf8")); } catch { feeIdx = null; } }
  if (!feeIdx || feeIdx.burner !== cfg.burner) feeIdx = { burner: cfg.burner, cursor: cfg.deployBlock - 1, events: [] };
  const latest = await rpc((p) => p.getBlockNumber());
  if (latest <= feeIdx.cursor) return feeIdx.events;
  const addrs = [cfg.burner, cfg.holderShare, ...(splitter ? [splitter] : [])];
  const roleOf = (a) => { a = a.toLowerCase(); return a === cfg.burner.toLowerCase() ? "burn" : a === cfg.holderShare.toLowerCase() ? "holders" : a === (cfg.promo || "").toLowerCase() ? "promo" : a === (cfg.ops || "").toLowerCase() ? "ops" : "other"; };
  for (let from = feeIdx.cursor + 1; from <= latest; ) {
    const to = Math.min(latest, from + 2_000_000);
    const logs = await rpc((p) => p.getLogs({ address: addrs, fromBlock: from, toBlock: to }));
    for (const l of logs) {
      let ev = null;
      const src = l.address.toLowerCase();
      try { ev = (src === (splitter || "").toLowerCase() ? splitIface : slotIface).parseLog(l); } catch {}
      if (!ev) continue;
      const base = { block: l.blockNumber, tx: l.transactionHash, at: await blockTime(l.blockNumber) };
      if (ev.name === "BuybackBurn") feeIdx.events.push({ ...base, type: "burn", run: Number(ev.args.run), hypeIn: formatEther(ev.args.hypeIn), tokens: formatEther(ev.args.tokensBurned) });
      else if (ev.name === "RoundFinished") feeIdx.events.push({ ...base, type: "round", round: Number(ev.args.round), paidCount: Number(ev.args.paidCount), paid: formatEther(ev.args.paidAmount), carried: formatEther(ev.args.carriedOver) });
      else if (ev.name === "RoundStarted") feeIdx.events.push({ ...base, type: "roundStart", round: Number(ev.args.round), budget: formatEther(ev.args.budget), holders: Number(ev.args.holders), minBalance: formatEther(ev.args.minBalance), priceUsd: Number(ev.args.priceUsdE18) / 1e18, hypeUsd: Number(ev.args.hypeUsdE8) / 1e8 });
      else if (ev.name === "Collected" && ev.args.length === 3) feeIdx.events.push({ ...base, type: "collect", role: roleOf(ev.args.recipient), recipient: ev.args.recipient, amount: formatEther(ev.args.amount) });
      else if (ev.name === "Claimed") feeIdx.events.push({ ...base, type: "claim", holder: ev.args.holder, amount: formatEther(ev.args.amount) });
    }
    feeIdx.cursor = to;
    from = to + 1;
  }
  feeIdx.events = feeIdx.events.slice(-2000);
  await mkdir(DATA, { recursive: true });
  await writeFile(FEES_INDEX, JSON.stringify(feeIdx));
  return feeIdx.events;
}
async function feesFacts() {
  return cached("fees", 20_000, async () => {
    const cfg = readFees();
    const ca = siteCa();
    const plan = [
      { role: "ops", label: "Operations and team", shareBps: 4000, address: cfg?.ops || null, kind: "wallet" },
      { role: "promo", label: "Promotion", shareBps: 4000, address: cfg?.promo || null, kind: "wallet" },
      { role: "burn", label: "Buyback and burn", shareBps: 500, address: cfg?.burner || null, kind: "contract" },
      { role: "holders", label: "Holders worth $25+", shareBps: 1500, address: cfg?.holderShare || null, kind: "contract" },
    ];
    const base = { at: Date.now(), tierPct: 3, montraPct: 0.4, creatorPct: 2.6, intervalSec: 3600, minUsd: 25, plan, deployed: !!cfg?.burner, ca: ca || null, hypeUsd: await hypePrice().catch(() => null) };
    if (!cfg?.burner) return base;
    const B = cfg.burner, H = cfg.holderShare;
    const [bSplit, bCol, bSpent, bBurned, bRuns, bLast, bMax, hCol, hPaid, hClaim, hRounds, hLast, bAdmin, bKeeper] = await callMany([
      [B, slotIface, "splitter"], [B, slotIface, "totalCollected"], [B, slotIface, "totalSpent"], [B, slotIface, "totalBurned"], [B, slotIface, "runs"], [B, slotIface, "lastRun"], [B, slotIface, "maxPerRun"],
      [H, slotIface, "totalCollected"], [H, slotIface, "totalPaid"], [H, slotIface, "totalClaimable"], [H, slotIface, "roundCount"], [H, slotIface, "lastRun"], [B, slotIface, "admin"], [B, slotIface, "keeper"],
    ]);
    const [bBal, hBal, kBal] = await Promise.all([B, H, cfg.keeper].map((a) => rpc((p) => p.getBalance(a)).catch(() => null)));
    const splitter = bSplit && bSplit !== ZERO ? bSplit : null;
    let keeperState = null; try { keeperState = JSON.parse(readFileSync(join(ROOT, "data-bot", "fee-keeper.json"), "utf8")); } catch {}
    const out = {
      ...base, bound: !!splitter, splitter, keeperState: keeperState && { at: keeperState.at, check: keeperState.check || null, burn: keeperState.burn || null, share: keeperState.share || null },
      contracts: {
        burner: { address: B, deployTx: cfg.txs?.burner, balance: bBal != null ? formatEther(bBal) : null, totalCollected: bCol != null ? formatEther(bCol) : null, totalSpent: bSpent != null ? formatEther(bSpent) : null, totalBurned: bBurned != null ? formatEther(bBurned) : null, runs: bRuns != null ? Number(bRuns) : null, lastRun: bLast ? Number(bLast) * 1000 : 0, maxPerRun: bMax != null ? formatEther(bMax) : null },
        holderShare: { address: H, deployTx: cfg.txs?.holderShare, balance: hBal != null ? formatEther(hBal) : null, totalCollected: hCol != null ? formatEther(hCol) : null, totalPaid: hPaid != null ? formatEther(hPaid) : null, totalClaimable: hClaim != null ? formatEther(hClaim) : null, rounds: hRounds != null ? Number(hRounds) : null, lastRun: hLast ? Number(hLast) * 1000 : 0 },
        admin: bAdmin || cfg.admin, keeper: bKeeper || cfg.keeper, keeperGas: kBal != null ? formatEther(kBal) : null,
      },
    };
    if (splitter) {
      const [rec, sh] = await callMany([[splitter, splitIface, "recipients"], [splitter, splitIface, "shares"]]);
      const owed = rec ? await callMany(rec.map((r) => [splitter, splitIface, "owed", [r]])) : [];
      const events = await indexFeeEvents(cfg, splitter).catch(() => feeIdx?.events || []);
      const collectedBy = {};
      for (const e of events) if (e.type === "collect") collectedBy[e.recipient.toLowerCase()] = (collectedBy[e.recipient.toLowerCase()] || 0) + Number(e.amount);
      const roleOf = (a) => plan.find((x) => x.address && x.address.toLowerCase() === a.toLowerCase())?.role || (cfg.ops && cfg.ops.toLowerCase() === a.toLowerCase() ? "ops" : "ops");
      out.recipients = (rec || []).map((r, i) => ({ address: r, role: roleOf(r), shareBps: Number(sh?.[i] || 0), owed: owed[i] != null ? formatEther(owed[i]) : null, collected: collectedBy[r.toLowerCase()] || 0 }));
      out.creatorFeesHype = out.recipients.reduce((t, r) => t + Number(r.owed || 0) + r.collected, 0);
      out.events = events.slice(-60).reverse();
      out.burnCount = events.filter((e) => e.type === "burn").length;
    }
    if (ca) {
      const card = await montra("/api/tokens/" + ca.toLowerCase()).catch(() => null);
      const [supply] = await callMany([[ca, ercIface, "totalSupply"]]);
      out.token = { ca, symbol: card?.symbol || "ZERAV", priceUsd: card?.priceUsd ?? null, marketCapUsd: card?.marketCapUsd ?? null, holders: card?.holders ?? null, supply: supply != null ? formatEther(supply) : null, initialSupply: "1000000000" };
    }
    return out;
  });
}
async function holderLookup(addr) {
  const cfg = readFees();
  if (!cfg?.holderShare) return { deployed: false };
  const ca = siteCa();
  const [claim] = await callMany([[cfg.holderShare, slotIface, "claimable", [addr]]]);
  const events = feeIdx?.events || [];
  let balance = null, valueUsd = null;
  if (ca) {
    const [bal] = await callMany([[ca, ercIface, "balanceOf", [addr]]]);
    const card = await montra("/api/tokens/" + ca.toLowerCase()).catch(() => null);
    balance = bal != null ? formatEther(bal) : null;
    valueUsd = balance != null && card?.priceUsd ? Number(balance) * card.priceUsd : null;
  }
  // payouts to this address, from the Paid events of the holder share
  const logs = await rpc((p) => p.getLogs({ address: cfg.holderShare, fromBlock: cfg.deployBlock, toBlock: "latest", topics: [slotIface.getEvent("Paid").topicHash, null, "0x" + addr.toLowerCase().slice(2).padStart(64, "0")] })).catch(() => []);
  let received = 0; const rounds = [];
  for (const l of logs) { const ev = slotIface.parseLog(l); received += Number(formatEther(ev.args.amount)); rounds.push({ round: Number(ev.args.round), amount: formatEther(ev.args.amount), pushed: ev.args.pushed, tx: l.transactionHash }); }
  return { address: addr, balance, valueUsd, eligibleNow: valueUsd != null ? valueUsd >= 25 : null, received, rounds: rounds.slice(-20).reverse(), claimable: claim != null ? formatEther(claim) : "0", lastRoundCount: events.filter((e) => e.type === "round").length };
}

/* second candles from the token's latest trades (Montra serves 200 a page, older pages by ?before=<id>) */
async function tradeCandles(token, step, pages) {
  const all = [];
  let before = null;
  for (let i = 0; i < pages; i++) {
    const r = await montra(`/api/tokens/${token}/trades?limit=200${before ? `&before=${before}` : ""}`).catch(() => null);
    const t = r?.trades || [];
    all.push(...t);
    if (t.length < 200) break;
    before = t[t.length - 1].id;
  }
  const card = await cached("tok:" + token, 15_000, () => montra("/api/tokens/" + token)).catch(() => null);
  const usd = card?.quote?.usd || null;
  const byT = new Map();
  for (const x of all.sort((a, b) => a.t - b.t || a.block - b.block || a.logIndex - b.logIndex)) {
    const k = Math.floor(x.t / step) * step, p = Number(x.price), q = Number(x.quoteAmount) / 1e18;
    if (!(p > 0)) continue;
    const c = byT.get(k);
    if (!c) byT.set(k, { t: k, open: p, high: p, low: p, close: p, volumeQuote: q, trades: 1 });
    else { c.high = Math.max(c.high, p); c.low = Math.min(c.low, p); c.close = p; c.volumeQuote += q; c.trades++; }
  }
  return [...byT.values()].map((c) => ({ ...c, open: String(c.open), high: String(c.high), low: String(c.low), close: String(c.close), volumeQuote: String(Math.round(c.volumeQuote * 1e18)), quoteUsd: usd }));
}

/* a token's pool key (checked against its poolId) and live quotes from Montra's LaunchRouter */
const routerIface = new Interface([
  "function quoteExactIn(tuple(address currency0,address currency1,uint24 fee,int24 tickSpacing,address hooks) key,bool zeroForOne,uint128 amountIn) returns (uint256)",
]);
const tokIface = new Interface(["function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function hook() view returns (address)"]);
async function poolKeyFor(token) {
  return cached("key:" + token.toLowerCase(), 3_600_000, async () => {
    const card = await montra("/api/tokens/" + token.toLowerCase());
    const [hook] = await callMany([[token, tokIface, "hook"]]);
    const spacings = [...new Set([200, ...((await launchTerms().catch(() => ({ rows: [] }))).rows || []).map((r) => r.tickSpacing)])];
    const coder = AbiCoder.defaultAbiCoder();
    for (const ts of spacings) {
      const key = { currency0: ZERO, currency1: token, fee: 0x800000, tickSpacing: ts, hooks: hook || ADDR.hook };
      const id = keccak256(coder.encode(["address", "address", "uint24", "int24", "address"], [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks]));
      if (!card.poolId || id.toLowerCase() === String(card.poolId).toLowerCase()) return { key, poolId: id, quote: card.quote?.symbol || "HYPE", quoteNative: card.quote?.native !== false };
    }
    throw new Error("Could not match this token's pool.");
  });
}
async function quoteFor(token, side, amount) {
  const { key, quoteNative } = await poolKeyFor(token);
  if (!quoteNative) throw new Error("This token is not paired with HYPE.");
  const data = routerIface.encodeFunctionData("quoteExactIn", [key, side === "buy", amount]);
  const out = await rpc((p) => p.call({ to: ADDR.router, data }));
  return { side, amountIn: amount.toString(), amountOut: routerIface.decodeFunctionResult("quoteExactIn", out)[0].toString(), key, router: ADDR.router };
}
async function walletOnToken(token, who) {
  const lc = token.toLowerCase();
  const [[bal, allowance], hype, wt, card] = await Promise.all([
    callMany([[token, tokIface, "balanceOf", [who]], [token, tokIface, "allowance", [who, ADDR.router]]]),
    rpc((p) => p.getBalance(who)).catch(() => null),
    cached("wt:" + who.toLowerCase(), 3_000, () => montra(`/api/wallets/${who.toLowerCase()}/trades`)).catch(() => null),
    cached("tok:" + lc, 15_000, () => montra("/api/tokens/" + lc)).catch(() => null),
  ]);
  // Montra lists a wallet's last 100 trades across every token; the launch's first buy is one of them
  const all = wt?.trades || [];
  const trades = all.filter((t) => String(t.token).toLowerCase() === lc)
    .map((t) => ({ t: t.t, isBuy: !!t.isBuy, quoteAmount: t.quoteAmount, tokenAmount: t.tokenAmount, price: t.price, txHash: t.txHash }));
  const oldest = all.length ? Math.min(...all.map((t) => t.t || Infinity)) : null;
  const partial = all.length >= 100 && !!card?.launchedAt && oldest > card.launchedAt;
  return {
    tokens: bal != null ? bal.toString() : null, allowance: allowance != null ? allowance.toString() : null, hype: hype != null ? hype.toString() : null,
    trades, tradesKnown: wt != null, partial, isCreator: !!card?.creator && card.creator.toLowerCase() === who.toLowerCase(),
  };
}

/* buyback & burn: one ZeravynLaunchBurner per token, named in the launch's split before it exists (config/burn.json) */
const BURN = (() => { try { return JSON.parse(readFileSync(join(ROOT, "config", "burn.json"), "utf8")); } catch { return null; } })();
const BURNERS = join(DATA, "burners.json");
/* Markets: each token's socials (X, Telegram, website, Discord), read from its metadata. A list waits at most 2.5 s for
   the tokens it has not read yet; the rest arrive in the background and show on the next load. Kept for an hour. */
const SOC = new Map(), SOC_PENDING = new Map();
function socOf(md) {
  const s = {};
  for (const k of ["twitter", "telegram", "website", "discord"]) {
    let v = String(md?.[k] || "").trim();
    if (!v) continue;
    if (k === "twitter" && /^@?\w{1,15}$/.test(v)) v = "https://x.com/" + v.replace(/^@/, "");
    else if (k === "telegram" && /^@?\w{4,32}$/.test(v)) v = "https://t.me/" + v.replace(/^@/, "");
    else if (!/^https?:\/\//i.test(v) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)) v = "https://" + v;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(v)) s[k] = v.slice(0, 256);
  }
  return s;
}
function socFetch(ca) {
  if (SOC_PENDING.has(ca)) return SOC_PENDING.get(ca);
  const p = cached("tok:" + ca, 15_000, () => montra("/api/tokens/" + ca))
    .then((c) => { SOC.set(ca, { at: Date.now(), s: socOf(c?.metadata) }); })
    .catch(() => { SOC.set(ca, { at: Date.now() - 50 * 60_000, s: SOC.get(ca)?.s || {} }); })
    .finally(() => SOC_PENDING.delete(ca));
  SOC_PENDING.set(ca, p);
  return p;
}
async function withSocials(r) {
  const toks = Array.isArray(r?.tokens) ? r.tokens : null;
  if (!toks) return r;
  const now = Date.now();
  const stale = toks.map((t) => String(t.address || "").toLowerCase()).filter((ca) => { const e = SOC.get(ca); return !e || now - e.at > 3_600_000; });
  if (stale.length) {
    const run = (async () => { for (let i = 0; i < stale.length; i += 8) await Promise.all(stale.slice(i, i + 8).map(socFetch)); })();
    await Promise.race([run, new Promise((done) => setTimeout(done, 2500))]);
  }
  if (SOC.size > 5000) for (const k of [...SOC.keys()].slice(0, 1000)) SOC.delete(k);
  return { ...r, tokens: toks.map((t) => ({ ...t, socials: SOC.get(String(t.address || "").toLowerCase())?.s || null })) };
}

const LAUNCH_PARAMS_TYPE = "tuple(string name,string symbol,string metadataURI,tuple(string logo,string description,tuple(string telegram,string twitter,string discord,string website,string extra) socials) profile,uint256 configId,uint256 supply,bytes32 salt,address[] feeRecipients,uint16[] feeShares,uint256 firstBuyAmount,uint256 firstBuyMinOut,tuple(uint256 deadline,uint8 v,bytes32 r,bytes32 s) permit)";
const launchIface = new Interface([`function launch(${LAUNCH_PARAMS_TYPE} p) payable returns (address token,bytes32 poolId)`]);
const burnFacIface = new Interface(["function predict(address owner,bytes32 salt) view returns (address)", "function burnerOfToken(address) view returns (address)"]);
const burnerIface = new Interface([
  "function shareBps() view returns (uint16)", "function maxPerRun() view returns (uint256)", "function lastRun() view returns (uint256)", "function runs() view returns (uint256)",
  "function totalCollected() view returns (uint256)", "function totalSpent() view returns (uint256)", "function totalBurned() view returns (uint256)", "function owner() view returns (address)",
  "event BuybackBurn(uint256 indexed run,uint256 hypeIn,uint256 tokensBurned,uint256 totalSpent,uint256 totalBurned,uint256 supplyAfter)",
]);
const owedIface = new Interface(["function owed(address) view returns (uint256)"]);
async function readBurners() { try { return JSON.parse(await readFile(BURNERS, "utf8")); } catch { return []; } }
/** If the launch named its creator's burner (factory.predict(creator, salt)) in the split, remember it so the keeper deploys it. */
async function registerBurner(txHash, rec, rc) {
  if (!BURN?.factory) return null;
  const tx = await rpc((pr) => pr.getTransaction(txHash));
  let lp;
  try { lp = launchIface.decodeFunctionData("launch", tx.data)[0]; } catch { return null; }
  const [pred] = await callMany([[BURN.factory, burnFacIface, "predict", [rec.creator, lp.salt]]]);
  if (!pred) return null;
  const burner = getAddress(pred);
  const i = lp.feeRecipients.findIndex((a) => getAddress(a) === burner);
  if (i < 0) return null;
  const log = rc.logs.find((l) => getAddress(l.address) === getAddress(ADDR.factory) && l.topics[0] === factoryIface.getEvent("TokenLaunched").topicHash);
  const ev = factoryIface.parseLog(log);
  const row = ((await launchTerms().catch(() => ({ rows: [] }))).rows || []).find((r) => r.id === rec.configId);
  const entry = {
    token: rec.token, owner: rec.creator, salt: lp.salt, burner, splitter: getAddress(ev.args.feeRecipient), tickSpacing: row?.tickSpacing ?? 200,
    shareBps: Number(lp.feeShares[i]), totalFeePips: row?.totalFeePips ?? null, protocolFeePips: row?.protocolFeePips ?? null, tx: txHash, block: rc.blockNumber, at: Date.now(),
  };
  const list = await readBurners();
  if (!list.some((b) => b.burner === burner)) { list.unshift(entry); await mkdir(DATA, { recursive: true }); await writeFile(BURNERS, JSON.stringify(list, null, 2)); }
  return entry;
}
async function burnInfo(token) {
  const list = await readBurners();
  const e = list.find((b) => b.token.toLowerCase() === token.toLowerCase()) || null;
  let burner = e?.burner || null;
  if (!burner && BURN?.factory) { const [x] = await callMany([[BURN.factory, burnFacIface, "burnerOfToken", [token]]]); if (x && x !== ZERO) burner = getAddress(x); }
  if (!burner) return { active: false, factory: BURN?.factory || null };
  const code = await rpc((pr) => pr.getCode(burner)).catch(() => "0x");
  const deployed = !!code && code !== "0x";
  const base = { active: true, burner, deployed, factory: BURN?.factory || null, owner: e?.owner || null, salt: e?.salt || null, splitter: e?.splitter || null, tickSpacing: e?.tickSpacing ?? 200, shareBps: e?.shareBps ?? null, totalFeePips: e?.totalFeePips ?? null, protocolFeePips: e?.protocolFeePips ?? null, intervalSec: 3600 };
  if (!deployed) return base;
  const fns = ["shareBps", "maxPerRun", "lastRun", "runs", "totalCollected", "totalSpent", "totalBurned", "owner"];
  const r = await callMany(fns.map((f) => [burner, burnerIface, f]));
  const v = Object.fromEntries(fns.map((f, i) => [f, r[i]]));
  const bal = await rpc((pr) => pr.getBalance(burner)).catch(() => null);
  const [owed] = e?.splitter ? await callMany([[e.splitter, owedIface, "owed", [burner]]]) : [null];
  let burns = [];
  try {
    const from = e?.block || BURN?.deployBlock || 0;
    const logs = await rpc((pr) => pr.getLogs({ address: burner, topics: [burnerIface.getEvent("BuybackBurn").topicHash], fromBlock: from, toBlock: "latest" }));
    burns = logs.slice(-12).reverse().map((l) => { const x = burnerIface.parseLog(l).args; return { run: Number(x.run), hypeIn: formatEther(x.hypeIn), burned: formatEther(x.tokensBurned), supplyAfter: formatEther(x.supplyAfter), tx: l.transactionHash, block: l.blockNumber }; });
  } catch {}
  return {
    ...base, owner: v.owner ? getAddress(v.owner) : base.owner, shareBps: v.shareBps != null ? Number(v.shareBps) : base.shareBps,
    maxPerRun: v.maxPerRun != null ? formatEther(v.maxPerRun) : null, lastRun: v.lastRun != null ? Number(v.lastRun) * 1000 : null,
    nextRunAt: v.lastRun != null ? (Number(v.lastRun) + 3600) * 1000 : null, runs: v.runs != null ? Number(v.runs) : 0,
    totalCollected: v.totalCollected != null ? formatEther(v.totalCollected) : "0", totalSpent: v.totalSpent != null ? formatEther(v.totalSpent) : "0", totalBurned: v.totalBurned != null ? formatEther(v.totalBurned) : "0",
    balance: bal != null ? formatEther(bal) : null, owed: owed != null ? formatEther(owed) : null, burns,
  };
}

/* launches made through ZERAVYN, verified against the chain */
const LAUNCHES = join(DATA, "launches.json");
async function readLaunches() { try { return JSON.parse(await readFile(LAUNCHES, "utf8")); } catch { return []; } }
async function recordLaunch(tx) {
  if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) throw new Error("Not a transaction hash.");
  const list = await readLaunches();
  if (list.some((l) => l.tx.toLowerCase() === tx.toLowerCase())) return list.find((l) => l.tx.toLowerCase() === tx.toLowerCase());
  let rc = null;
  for (let i = 0; i < 20 && !rc; i++) { rc = await rpc((p) => p.getTransactionReceipt(tx)).catch(() => null); if (!rc) await sleep(1500); }
  if (!rc) throw new Error("The transaction is not on Elysium yet.");
  if (rc.status !== 1) throw new Error("The transaction reverted.");
  if (getAddress(rc.to) !== getAddress(ADDR.factory)) throw new Error("That transaction did not call the launch factory.");
  const log = rc.logs.find((l) => getAddress(l.address) === getAddress(ADDR.factory) && l.topics[0] === factoryIface.getEvent("TokenLaunched").topicHash);
  if (!log) throw new Error("No TokenLaunched event in that transaction.");
  const ev = factoryIface.parseLog(log);
  const rec = {
    tx, block: rc.blockNumber, token: getAddress(ev.args.token), creator: getAddress(ev.args.creator), poolId: ev.args.poolId,
    configId: Number(ev.args.configId), firstBuyIn: formatEther(ev.args.firstBuyIn), at: Date.now(),
  };
  try { const b = await registerBurner(tx, rec, rc); if (b) rec.burner = b.burner; } catch {}
  list.unshift(rec);
  await mkdir(DATA, { recursive: true });
  await writeFile(LAUNCHES, JSON.stringify(list, null, 2));
  // an agent's token links itself here: the receipt proves who launched it, so a slow Montra index cannot leave it unlinked
  try {
    const sym = await rpc((p) => new Contract(rec.token, ["function symbol() view returns (string)"], p).symbol());
    const a = await agents.linkLaunch({ creator: rec.creator, token: rec.token, symbol: sym });
    if (a) rec.agent = a.slug;
  } catch {}
  return rec;
}

/* ---------------------------------------------------------------- http */
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".ico": "image/x-icon", ".mp4": "video/mp4", ".txt": "text/plain; charset=utf-8" };
const PAGES = {
  "/": "index.html", "/bundles": "bundles.html", "/bundles/new": "create.html", "/launch": "create.html",
  "/discover": "discover.html", "/fund": "fund.html", "/portfolio": "portfolio.html", "/risk": "risk.html", "/docs": "docs.html", "/verify": "verify.html", "/fees": "fees.html", "/roadmap": "roadmap.html", "/agent": "agent.html",
};

function send(res, code, body, type = "application/json") {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const ok = (res, j) => send(res, 200, j);
const bad = (res, msg, code = 400) => send(res, code, { error: msg });

async function body(req, max = 2.2 * 1024 * 1024) {
  const tooBig = () => Object.assign(new Error("Body too large."), { status: 413 });
  // refuse on the declared size before reading anything; if it lies, stop reading and drop the connection
  if (Number(req.headers["content-length"] || 0) > max) throw tooBig();
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) { req.unpipe?.(); req.pause(); throw tooBig(); } chunks.push(c); }
  return Buffer.concat(chunks);
}

/* per-visitor limit for the write endpoints (uploads, metadata, launch records). Behind Caddy the visitor's IP is the
   last X-Forwarded-For entry; Caddy does not trust a client-sent header, so it cannot be spoofed from outside. */
const HITS = new Map();
function clientIp(req) {
  const ra = req.socket.remoteAddress || "";
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
  return (/^(::ffff:)?127\.0\.0\.1$|^::1$/.test(ra) && xff.length) ? xff[xff.length - 1] : ra;
}
function limited(req, bucket, max, windowMs) {
  const key = bucket + "|" + clientIp(req), now = Date.now();
  const arr = (HITS.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { HITS.set(key, arr); return true; }
  arr.push(now); HITS.set(key, arr);
  if (HITS.size > 5000) for (const [k, v] of HITS) if (!v.length || now - v[v.length - 1] > 3_600_000) HITS.delete(k);
  return false;
}

const WALLET_KINDS = new Set(["holdings", "launches", "lanes", "earned", "trades"]);
const TOKEN_SORTS = new Set(["trending", "new", "old", "mcap", "volume", "holders", "progress", "graduated"]);

async function handleApi(req, res, url) {
  const p = url.pathname;
  try {
    if (p === "/api/config") return ok(res, { chainId: CHAIN_ID, addresses: ADDR, rpc: process.env.PUBLIC_RPC || "https://rpc.elysium.kinetiq.xyz" });
    if (p === "/api/site") {
      // official links and the $ZERAV contract (config/site.json, shared with the Telegram bot; set-ca writes it at launch)
      let c = {}; try { c = JSON.parse(readFileSync(join(ROOT, "config", "site.json"), "utf8")); } catch {}
      const ca = /^0x[0-9a-fA-F]{40}$/.test(c.ca || "") ? c.ca : "";
      const link = (u) => (/^https:\/\/(x\.com|t\.me)\/[A-Za-z0-9_+\/-]{2,64}$/.test(u || "") ? u : "");
      return ok(res, { ca, ticker: "ZERAV", x: link(c.x) || "https://x.com/zeravyntrade", telegram: link(c.telegram), bot: link(c.bot) || "https://t.me/zeravAgent_bot" });
    }
    if (p === "/api/hype") return ok(res, { price: await hypePrice() });
    if (p === "/api/hype/candles") return ok(res, { range: url.searchParams.get("range") || "7d", candles: await hypeCandles(url.searchParams.get("range") || "7d"), price: await hypePrice().catch(() => null) });
    if (p === "/api/stats") {
      const [m, price] = await Promise.all([montraStats(), hypePrice().catch(() => null)]);
      const own = await readLaunches();
      return ok(res, { ...m, hypeUsd: price, zeravyn: { launches: own.length } });
    }
    if (p === "/api/tokens") {
      const q = new URLSearchParams();
      const sort = url.searchParams.get("sort"); if (sort && TOKEN_SORTS.has(sort)) q.set("sort", sort);
      const stage = url.searchParams.get("stage"); if (stage && /^(new|graduating|graduated)$/.test(stage)) q.set("stage", stage);
      const search = url.searchParams.get("search"); if (search) q.set("search", search.slice(0, 60));
      const limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 24)); q.set("limit", String(limit));
      const page = Math.max(1, Number(url.searchParams.get("page")) || 1); if (page > 1) q.set("page", String(page));
      q.set("quote", ZERO);
      const key = "tokens:" + q.toString();
      const list = await cached(key, 20_000, () => montra("/api/tokens?" + q.toString()));
      return ok(res, url.searchParams.get("socials") === "1" ? await withSocials(list) : list);
    }
    let m;
    // Hyperintelligence: the feed, a token's read, the AI's read of it, and questions about it
    if (p === "/api/intel/feed") return ok(res, intel.feedList(String(url.searchParams.get("view") || "score")));
    if ((m = p.match(/^\/api\/intel\/(0x[0-9a-fA-F]{40})$/))) return ok(res, await cached("intel:" + m[1].toLowerCase(), 20_000, () => intel.read(m[1])));
    if ((m = p.match(/^\/api\/intel\/(0x[0-9a-fA-F]{40})\/ai$/))) {
      if (limited(req, "ai", 120, 10 * 60_000)) return bad(res, "Too many requests from this connection. Try again in a few minutes.", 429);
      return ok(res, await intel.aiRead(m[1], String(url.searchParams.get("brain") || "")));
    }
    if ((m = p.match(/^\/api\/intel\/(0x[0-9a-fA-F]{40})\/ask$/)) && req.method === "POST") {
      if (limited(req, "ask", 8, 10 * 60_000)) return bad(res, "That is 8 questions in 10 minutes. Give it a few minutes.", 429);
      const q = String(JSON.parse((await body(req, 4096)).toString("utf8") || "{}").q || "").trim();
      if (q.length < 3) return bad(res, "Ask a question about this token.");
      return ok(res, await intel.ask(m[1], q));
    }
    if ((m = p.match(/^\/api\/token\/(0x[0-9a-fA-F]{40})$/))) return ok(res, await cached("tok:" + m[1].toLowerCase(), 15_000, () => montra("/api/tokens/" + m[1].toLowerCase())));
    if ((m = p.match(/^\/api\/wallet\/(0x[0-9a-fA-F]{40})\/([a-z]+)$/))) {
      if (!WALLET_KINDS.has(m[2])) return bad(res, "Unknown wallet view.", 404);
      return ok(res, await cached(`w:${m[1].toLowerCase()}:${m[2]}`, 15_000, () => montra(`/api/wallets/${m[1].toLowerCase()}/${m[2]}`)));
    }
    if ((m = p.match(/^\/api\/balance\/(0x[0-9a-fA-F]{40})$/))) {
      const wei = await rpc((pr) => pr.getBalance(m[1]));
      return ok(res, { hype: Number(formatEther(wei)), wei: wei.toString() });
    }
    if (p === "/api/launch/terms") return ok(res, await launchTerms());
    if (p === "/api/verify/sources") return ok(res, await verifiedSources());
    if (p === "/api/brains") return ok(res, { brains: BRAINS.map(({ id, label, maker }) => ({ id, label, maker })) });
    // Launch Intelligence: the pre-flight read of a launch (ticker and name already in use, the market now, graduations, tiers)
    if (p === "/api/launch/intel") {
      if (limited(req, "lintel", 90, 10 * 60_000)) return bad(res, "Too many requests from this connection. Try again in a few minutes.", 429);
      const symbol = String(url.searchParams.get("symbol") || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
      const name = String(url.searchParams.get("name") || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40);
      return ok(res, await launchIntel.read({ symbol, name }));
    }
    if (p === "/api/verify") return ok(res, await verifyFacts());
    if (p === "/api/fees") return ok(res, await feesFacts());
    // the token page: trades, candles, a live quote from Montra's router, a wallet's balances
    if ((m = p.match(/^\/api\/token\/(0x[0-9a-fA-F]{40})\/trades$/))) return ok(res, await cached("tt:" + m[1].toLowerCase(), 4_000, () => montra(`/api/tokens/${m[1].toLowerCase()}/trades?limit=50`)));
    if ((m = p.match(/^\/api\/token\/(0x[0-9a-fA-F]{40})\/candles$/))) {
      const iv = /^(1s|15s|1m|5m|15m|1h|4h|1d)$/.test(url.searchParams.get("interval") || "") ? url.searchParams.get("interval") : "5m";
      if (iv === "1s" || iv === "15s") return ok(res, await cached(`tc:${m[1].toLowerCase()}:${iv}`, iv === "1s" ? 2_000 : 5_000, () => tradeCandles(m[1].toLowerCase(), iv === "1s" ? 1000 : 15000, iv === "1s" ? 3 : 5).then((candles) => ({ interval: iv, candles }))));
      return ok(res, await cached(`tc:${m[1].toLowerCase()}:${iv}`, iv === "1m" ? 10_000 : 30_000, () => montra(`/api/tokens/${m[1].toLowerCase()}/candles?interval=${iv}`)));
    }
    if ((m = p.match(/^\/api\/token\/(0x[0-9a-fA-F]{40})\/quote$/))) {
      const side = url.searchParams.get("side") === "sell" ? "sell" : "buy";
      const amt = String(url.searchParams.get("amount") || "");
      if (!/^\d{1,40}$/.test(amt) || BigInt(amt) === 0n) return bad(res, "amount must be a positive integer in wei");
      return ok(res, await quoteFor(getAddress(m[1]), side, BigInt(amt)));
    }
    if ((m = p.match(/^\/api\/token\/(0x[0-9a-fA-F]{40})\/wallet\/(0x[0-9a-fA-F]{40})$/))) return ok(res, await walletOnToken(getAddress(m[1]), getAddress(m[2])));
    if ((m = p.match(/^\/api\/token\/(0x[0-9a-fA-F]{40})\/burn$/))) return ok(res, await cached("burn:" + m[1].toLowerCase(), 8_000, () => burnInfo(getAddress(m[1]))));
    if (p === "/api/burn/config") return ok(res, BURN || {});
    if (p === "/api/roadmap") { try { return ok(res, JSON.parse(await readFile(join(ROOT, "config", "roadmap.json"), "utf8"))); } catch { return bad(res, "No roadmap yet.", 404); } }
    if ((m = p.match(/^\/api\/preset\/([a-z0-9-]{1,40})$/))) {
      try { return ok(res, JSON.parse(await readFile(join(ROOT, "config", "presets", m[1] + ".json"), "utf8"))); } catch { return bad(res, "No such preset.", 404); }
    }
    if ((m = p.match(/^\/api\/fees\/holder\/(0x[0-9a-fA-F]{40})$/))) return ok(res, await cached("fh:" + m[1].toLowerCase(), 15_000, () => holderLookup(getAddress(m[1]))));
    // profiles: read by anyone, changed only with the wallet's signature
    if ((m = p.match(/^\/api\/profile\/(0x[0-9a-fA-F]{40})$/))) return ok(res, await profiles.get(m[1]));
    if ((m = p.match(/^\/api\/profile\/(0x[0-9a-fA-F]{40})\/avatar$/))) {
      const a = await profiles.avatar(m[1]);
      if (!a) return bad(res, "No picture.", 404);
      res.writeHead(200, { "content-type": a.type, "cache-control": "public, max-age=604800, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" });
      return res.end(a.buf);
    }
    // published agents
    if (p === "/api/agents" && req.method === "GET") return ok(res, { agents: await agents.list() });
    if ((m = p.match(/^\/api\/agents\/by-owner\/(0x[0-9a-fA-F]{40})$/))) return ok(res, { agent: await agents.byOwner(m[1]) });
    if ((m = p.match(/^\/api\/agents\/([a-z0-9-]{2,24})\/avatar$/))) {
      const a = await agents.avatar(m[1]);
      if (!a) return bad(res, "No picture.", 404);
      res.writeHead(200, { "content-type": a.type, "cache-control": "public, max-age=604800, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" });
      return res.end(a.buf);
    }
    if ((m = p.match(/^\/api\/agents\/([a-z0-9-]{2,24})$/)) && req.method === "GET") {
      try { return ok(res, await agents.get(m[1])); } catch (e) { if (e.user) return bad(res, e.message, e.status || 400); throw e; }
    }
    if (p === "/api/agents" && req.method === "POST") {
      if (limited(req, "agsave", 8, 10 * 60_000)) return bad(res, "Too many publishes from this connection. Try again in a few minutes.", 429);
      const j = JSON.parse((await body(req, 600 * 1024)).toString("utf8") || "{}");
      try { return ok(res, await agents.save(j)); } catch (e) { if (e.user) return bad(res, e.message, e.status || 400); throw e; }
    }
    if ((m = p.match(/^\/api\/agents\/([a-z0-9-]{2,24})\/log$/)) && req.method === "POST") {
      if (limited(req, "aglog", 240, 10 * 60_000)) return bad(res, "Too many log posts from this connection.", 429);
      const j = JSON.parse((await body(req, 64 * 1024)).toString("utf8") || "{}");
      try { return ok(res, await agents.log(m[1], j)); } catch (e) { if (e.user) return bad(res, e.message, e.status || 400); throw e; }
    }
    if ((m = p.match(/^\/api\/agents\/([a-z0-9-]{2,24})\/token$/)) && req.method === "POST") {
      if (limited(req, "agtok", 20, 10 * 60_000)) return bad(res, "Too many requests from this connection.", 429);
      const j = JSON.parse((await body(req, 4 * 1024)).toString("utf8") || "{}");
      try { return ok(res, await agents.setToken(m[1], String(j.ca || ""))); } catch (e) { if (e.user) return bad(res, e.message, e.status || 400); throw e; }
    }
    if ((m = p.match(/^\/api\/profile\/(0x[0-9a-fA-F]{40})\/xcode$/)) && req.method === "GET") {
      try { return ok(res, await profiles.xCode(m[1])); } catch (e) { if (e.user) return bad(res, e.message, 400); throw e; }
    }
    if ((p === "/api/profile/x" || p === "/api/profile/x/unlink") && req.method === "POST") {
      if (limited(req, "xlink", 12, 10 * 60_000)) return bad(res, "Too many tries from this connection. Wait a few minutes.", 429);
      const j = JSON.parse((await body(req, 8 * 1024)).toString("utf8") || "{}");
      try { return ok(res, p === "/api/profile/x" ? await profiles.linkX(j, readTweet) : await profiles.unlinkX(j)); } catch (e) { if (e.user) return bad(res, e.message, 400); throw e; }
    }
    if (p === "/api/profile" && req.method === "POST") {
      if (limited(req, "prof", 8, 10 * 60_000)) return bad(res, "Too many profile saves from this connection. Try again in a few minutes.", 429);
      const j = JSON.parse((await body(req, 600 * 1024)).toString("utf8") || "{}");
      try { return ok(res, await profiles.save(j)); } catch (e) { if (e.user) return bad(res, e.message, 400); throw e; }
    }
    if (req.method === "POST" && limited(req, p === "/api/launches" ? "rec" : "meta", p === "/api/launches" ? 12 : 20, 10 * 60_000))
      return bad(res, "Too many requests from this connection. Try again in a few minutes.", 429);
    if (p === "/api/meta/image" && req.method === "POST") {
      const buf = await body(req);
      if (!buf.length) return bad(res, "Empty image.");
      const type = sniff(buf);
      if (!/^image\/(png|jpeg|webp|gif)$/.test(type)) return bad(res, "PNG, JPEG, WebP or GIF only.");
      const r = await fetch(MONTRA_API + "/api/metadata/image", { method: "POST", headers: { "content-type": type }, body: buf, signal: AbortSignal.timeout(60000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.uri) return bad(res, `The image host refused the upload (${r.status}): ${j.error || "no URI"}`, 502);
      return ok(res, { uri: j.uri, url: j.url || null });
    }
    if (p === "/api/meta/doc" && req.method === "POST") {
      const j0 = JSON.parse((await body(req, 64 * 1024)).toString("utf8") || "{}");
      const doc = { name: String(j0.name || "").trim().slice(0, 64), symbol: String(j0.symbol || "").trim().slice(0, 16), description: String(j0.description || "").slice(0, 2048), image: String(j0.image || "") };
      for (const k of ["website", "twitter", "telegram", "discord"]) if (j0[k]) doc[k] = String(j0[k]).slice(0, 256);
      if (!doc.name || !doc.symbol || !doc.image) return bad(res, "Name, symbol and image are required.");
      const r = await fetch(MONTRA_API + "/api/metadata", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(doc), signal: AbortSignal.timeout(60000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.uri) return bad(res, `The metadata host refused the document (${r.status}): ${j.error || "no URI"}`, 502);
      return ok(res, { uri: j.uri });
    }
    if (p === "/api/launches" && req.method === "GET") {
      const list = await readLaunches();
      const burners = await readBurners();
      let hide = [];
      try { hide = (JSON.parse(await readFile(join(ROOT, "config", "showcase.json"), "utf8")).hidden || []).map((a) => String(a).toLowerCase()); } catch {}
      const enriched = await Promise.all(list.slice(0, 60).map(async (l) => {
        const card = await cached("tok:" + l.token.toLowerCase(), 30_000, () => montra("/api/tokens/" + l.token.toLowerCase())).catch(() => null);
        const b = burners.find((x) => x.token.toLowerCase() === l.token.toLowerCase());
        const burn = b ? { burner: b.burner, shareBps: b.shareBps, pctOfVolume: b.totalFeePips != null ? Math.round((b.shareBps / 10000) * ((b.totalFeePips - (b.protocolFeePips ?? 4000)) / 1e4) * 1000) / 1000 : null } : null;
        // test launches stay off Discover (their own page still works): listed in config/showcase.json, or named "test"
        const hidden = hide.includes(l.token.toLowerCase()) || /\btest\b/i.test(`${card?.name || ""} ${card?.symbol || ""}`);
        return { ...l, card, burn, hidden };
      }));
      return ok(res, { launches: enriched });
    }
    if (p === "/api/launches" && req.method === "POST") {
      const j = JSON.parse((await body(req, 4096)).toString("utf8") || "{}");
      return ok(res, await recordLaunch(String(j.tx || "")));
    }
    return bad(res, "Not found", 404);
  } catch (e) {
    if (e?.status === 413) { res.setHeader("connection", "close"); bad(res, "That upload is over 2 MB.", 413); req.destroy(); return; }
    if (e instanceof SyntaxError) return bad(res, "Malformed JSON.", 400);
    return bad(res, e?.shortMessage || e?.message || "Upstream error", 502);
  }
}

function sniff(buf) {
  if (buf.length > 3 && buf.toString("ascii", 0, 4) === "GIF8") return "image/gif";
  if (buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47) return "image/png";
  if (buf.length > 2 && buf.readUInt16BE(0) === 0xffd8) return "image/jpeg";
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return "application/octet-stream";
}

async function serveFile(res, file, status = 200, req = null) {
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error("nf");
    const ext = extname(file).toLowerCase();
    const range = req?.headers?.range?.match(/^bytes=(\d*)-(\d*)$/);
    if (ext === ".mp4") {
      const buf = await readFile(file);
      let start = 0, end = buf.length - 1;
      if (range) { start = range[1] ? Number(range[1]) : buf.length - Number(range[2]); end = range[1] && range[2] ? Math.min(Number(range[2]), end) : end; }
      if (start > end || start < 0) { res.writeHead(416, { "content-range": `bytes */${buf.length}` }); return res.end(), true; }
      res.writeHead(range ? 206 : 200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": end - start + 1, ...(range ? { "content-range": `bytes ${start}-${end}/${buf.length}` } : {}), "cache-control": "public, max-age=604800" });
      res.end(buf.subarray(start, end + 1));
      return true;
    }
    const buf = await readFile(file);
    res.writeHead(status, {
      "content-type": TYPES[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : /\/assets\/(img|fonts|vendor|brand)\//.test(file) ? "public, max-age=604800" : "no-cache",
      "x-content-type-options": "nosniff",
    });
    res.end(buf);
    return true;
  } catch { return false; }
}

const TOKEN_PATH = /^\/t\/0x[0-9a-fA-F]{40}(\/(buy|sell)\/[0-9.]{1,12})?$/;
const AGENT_PATH = /^\/a\/[a-z0-9-]{2,24}$/;
const APP_PAGES = new Set(["/launch", "/discover", "/fund", "/portfolio", "/fees", "/agent", "/bundles", "/bundles/new", "/verify", "/roadmap"]);
const TO_APP = new Set(["/launch", "/discover", "/fund", "/portfolio", "/agent", "/bundles", "/bundles/new"]);
// same page, marked as the app before the first paint so the layout does not jump when the shell mounts
async function serveAppFile(res, file) {
  try {
    const html = (await readFile(file, "utf8")).replace("<body>", '<body class="is-app">').replace(/<title>([^<]*?)(?: · ZERAVYN)?<\/title>/, (m, t) => `<title>${t === "ZERAVYN" ? t : t + " · ZERAVYN"} App</title>`);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" });
    res.end(html);
    return true;
  } catch { return false; }
}

const server = http.createServer((req, res) => route(req, res).catch(() => { try { if (!res.headersSent) send(res, 500, "Server error", "text/plain"); else res.end(); } catch {} }));
async function route(req, res) {
  let url;
  try { url = new URL(req.url, "http://x"); } catch { return send(res, 400, "Bad request", "text/plain"); }
  if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);
  let path;
  try { path = decodeURIComponent(url.pathname).replace(/\/+$/, "") || "/"; } catch { return send(res, 400, "Bad request", "text/plain"); }
  if (path.includes("\0")) return send(res, 400, "Bad request", "text/plain");
  // the trading, launch and wallet pages live in the app now: old links (the bot's, shared ones) land there
  if (TO_APP.has(path) || TOKEN_PATH.test(path) || AGENT_PATH.test(path) || path === "/agents") { res.writeHead(302, { location: "/app" + path + url.search, "cache-control": "no-cache" }); return res.end(); }
  if (PAGES[path] && (await serveFile(res, join(PUB, PAGES[path])))) return;
  // the app: the dashboard plus the trading, launch and wallet pages inside the app shell
  if (path === "/app/docs" || path.startsWith("/app/docs/")) { res.writeHead(302, { location: path.slice(4) + url.search, "cache-control": "no-cache" }); return res.end(); }
  if (path === "/app" || path.startsWith("/app/")) {
    const sub = path.slice(4) || "/";
    const file = sub === "/" ? "app.html" : APP_PAGES.has(sub) ? PAGES[sub] : TOKEN_PATH.test(sub) ? "token.html" : AGENT_PATH.test(sub) ? "agentpage.html" : sub === "/agents" ? "agents.html" : null;
    if (file && (await serveAppFile(res, join(PUB, file)))) return;
  }
  if (path.startsWith("/docs/") && (await serveFile(res, join(PUB, "docs.html")))) return;
  if (TOKEN_PATH.test(path) && (await serveFile(res, join(PUB, "token.html")))) return;
  const file = normalize(join(PUB, path));
  if (!file.startsWith(PUB)) return send(res, 403, "Forbidden", "text/plain");
  if (await serveFile(res, file, 200, req)) return;
  if (!(await serveFile(res, join(PUB, "404.html"), 404))) send(res, 404, "Not found", "text/plain");
}
const profiles = makeProfiles(DATA, join(ROOT, "config", "team.json"));
// a public post read back without an X API key: X's own embed data (the syndication route its embeds use), then oEmbed
async function readTweet(id) {
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  try {
    const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, { headers: { "user-agent": "Mozilla/5.0 ZERAVYN" }, signal: AbortSignal.timeout(10000) });
    if (r.ok) { const j = await r.json(); if (j?.user?.screen_name) return { handle: j.user.screen_name, id: j.user.id_str || null, text: j.text || "" }; }
  } catch {}
  try {
    const r = await fetch(`https://publish.twitter.com/oembed?url=${encodeURIComponent(`https://twitter.com/i/status/${id}`)}&omit_script=1`, { redirect: "follow", signal: AbortSignal.timeout(10000) });
    if (r.ok) {
      const j = await r.json();
      const handle = String(j.author_url || "").split("/").filter(Boolean).pop();
      const text = String(j.html || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
      if (handle) return { handle, id: null, text };
    }
  } catch {}
  return null;
}
const launchIntel = makeLaunchIntel({ montra, cached, stats: montraStats });
// published agents: a page per agent at /a/<slug> (lib/agents.mjs)
const agents = makeAgents(DATA, { teamFile: join(ROOT, "config", "team.json"), montra });

/* ZERAVYN's own contracts on Elysium and whether Elysium's explorer shows their source as verified (read live, kept 6 h;
   the explorer is often busy, so the last good answer stays until a new one comes) */
const EXPLORER = "https://elysium.kinetiq.xyz/explorer";
const OWN_CONTRACTS = [
  { key: "burnerFactory", label: "ZeravynBurnerFactory", role: "Makes one buyback-and-burn contract per launch", file: "contracts/src/ZeravynLaunchBurner.sol" },
  { key: "burnerImpl", label: "ZeravynLaunchBurner", role: "The buyback-and-burn contract each launch gets (implementation)", file: "contracts/src/ZeravynLaunchBurner.sol" },
  { key: "zeravBurner", label: "ZeravynBurner", role: "$ZERAV: 5% of every trade bought back and burned, hourly", file: "contracts/src/ZeravynBurner.sol" },
  { key: "zeravHolders", label: "ZeravynHolderShare", role: "$ZERAV: 15% of every trade paid to holders worth $25 or more", file: "contracts/src/ZeravynHolderShare.sol" },
];
let SOURCES = null;
async function verifiedSources() {
  if (SOURCES && Date.now() - SOURCES.at < 6 * 3600_000) return SOURCES;
  let burnCfg = null, feeCfg = null;
  try { burnCfg = JSON.parse(readFileSync(join(ROOT, "config", "burn.json"), "utf8")); } catch {}
  try { feeCfg = JSON.parse(readFileSync(join(ROOT, "config", "fees.json"), "utf8")); } catch {}
  const addr = { burnerFactory: burnCfg?.factory, burnerImpl: burnCfg?.implementation, zeravBurner: feeCfg?.burner, zeravHolders: feeCfg?.holderShare };
  const prev = new Map((SOURCES?.contracts || []).map((c) => [c.key, c]));
  const out = [];
  for (const c of OWN_CONTRACTS) {
    const a = addr[c.key];
    if (!a) continue;
    let row = { ...c, address: a, explorer: `${EXPLORER}/address/${a}`, verified: null, name: null, compiler: null };
    try {
      const r = await fetch(`${EXPLORER}/api?module=contract&action=getsourcecode&address=${a}`, { headers: { "user-agent": "Mozilla/5.0 zeravyn-verify" }, signal: AbortSignal.timeout(15000) }).then((x) => x.json());
      const s = Array.isArray(r.result) ? r.result[0] : null;
      if (r.status === "1" && s) row = { ...row, verified: !!s.SourceCode, name: s.ContractName || null, compiler: s.CompilerVersion || null };
      else if (prev.get(c.key)?.verified != null) row = { ...prev.get(c.key) };
    } catch { if (prev.get(c.key)) row = { ...prev.get(c.key) }; }
    out.push(row);
    await new Promise((r) => setTimeout(r, 400));
  }
  SOURCES = { contracts: out, at: Date.now() };
  return SOURCES;
}
// warm the market read at start and keep it fresh (every 9 minutes)
setTimeout(() => launchIntel.market().catch(() => {}), 5_000);
setInterval(() => launchIntel.market().catch(() => {}), 9 * 60_000).unref?.();
/* Hyperintelligence (lib/intel.mjs): the AI client is the Telegram bot's, loaded after the env files above */
const llm = await import("./bot/llm.mjs");
llm.initLlm(DATA);
async function hiddenFromFeed(r) {
  let sc = {};
  try { sc = JSON.parse(await readFile(join(ROOT, "config", "showcase.json"), "utf8")); } catch {}
  const low = (l) => (l || []).map((a) => String(a).toLowerCase());
  return low(sc.hidden).includes(String(r.address).toLowerCase()) || low(sc.quietCreators).includes(String(r.creator?.address || "").toLowerCase()) || /\btest\b/i.test(`${r.name} ${r.symbol}`);
}
const intel = makeIntel({ montra, cached, burnInfo, readLaunches, isHidden: hiddenFromFeed, dataDir: DATA, llm });
if (process.env.INTEL_FEED !== "off") intel.startFeed();

server.listen(PORT, "127.0.0.1", () => console.log(`ZERAVYN on http://127.0.0.1:${PORT}  rpc=${RPCS.map((u) => u.replace(/\/[^/]{12,}$/, "/***")).join(",")}`));
