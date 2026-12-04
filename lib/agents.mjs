/* ZERAVYN published agents: an Agent Trade wallet with a name, a face, a strategy and a public page (zeravyn.trade/a/<slug>).
   · Publishing needs two signatures over the same text: the owner's wallet, and the agent wallet itself (its key is made in
     the owner's browser from the owner's signature), so a page can only be made by whoever controls both.
   · The agent's log (what it bought or sold, and why) is signed by the agent wallet; the server only keeps what verifies.
   · Balances, holdings and trades on the page are read live from Elysium and Montra, never from this file.
   · An agent's token is linked only after Montra shows the owner or the agent wallet as its creator. */
import { readFile, writeFile, unlink, rename, mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { verifyMessage, getAddress, isAddress } from "ethers";
import { BRAINS, DEFAULT_BRAIN, brainOf } from "./brains.mjs";

const sha = (b) => createHash("sha256").update(b).digest("hex");
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/;
const TICKER_RE = /^[A-Z0-9]{2,10}$/;
const RESERVED = /(zerav|official|admin|support|moderator|montra|elysium|kinetiq|hyperliquid|airdrop|giveaway)/;
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/[013457]/g, (d) => ({ 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" })[d]);
const MAX_PIC = 300 * 1024;
const RULE_KEYS = { perBuy: [0.001, 25], maxPositions: [1, 20], dailyCap: [0.001, 250], minScore: [1, 99], maxAgeMin: [1, 10080], tp: [1, 1000], sl: [1, 99], maxHoldH: [0, 720], slippage: [0.1, 50] };
const KINDS = new Set(["buy", "sell", "skip", "info", "error", "claim"]);
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status, user: true });

export const slugOf = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);

/** the exact text both wallets sign; the browser builds the same string */
export function agentMessage({ owner, agent, name, ticker, slug, personaHash, rulesHash, picHash, issued }) {
  return `ZERAVYN agent\nOwner: ${owner}\nAgent wallet: ${agent}\nName: ${name}\nTicker: ${ticker}\nPage: zeravyn.trade/a/${slug}\nPersona SHA-256: ${personaHash}\nRules SHA-256: ${rulesHash}\nPicture SHA-256: ${picHash}\nIssued: ${issued}`;
}
export function logMessage({ agent, entriesHash, running, issued }) {
  return `ZERAVYN agent log\nAgent wallet: ${agent}\nRunning: ${running ? "yes" : "no"}\nEntries SHA-256: ${entriesHash}\nIssued: ${issued}`;
}
/** rules as signed: a fixed key order, so the browser and the server hash the same JSON */
export function canonRules(r = {}) {
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(RULE_KEYS)) {
    const v = Number(r[k]);
    if (!Number.isFinite(v) || v < lo || v > hi) throw fail(`Rule ${k} is out of range.`);
    out[k] = v;
  }
  out.confidence = ["low", "medium", "high"].includes(r.confidence) ? r.confidence : "medium";
  for (const k of ["aiCheck", "exitOnDanger", "onlyZeravyn"]) out[k] = !!r[k];
  out.brain = BRAINS.some((b) => b.id === r.brain) ? r.brain : DEFAULT_BRAIN;
  return out;
}
function sniff(buf) {
  if (buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47) return ["image/png", "png"];
  if (buf.length > 2 && buf.readUInt16BE(0) === 0xffd8) return ["image/jpeg", "jpg"];
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return ["image/webp", "webp"];
  return [null, null];
}
const cleanText = (s, n) => String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, n);

export function makeAgents(dataDir, { teamFile = null, montra } = {}) {
  const file = join(dataDir, "agents.json"), dir = join(dataDir, "agent-pics");
  let db = null, chain = Promise.resolve();
  const official = (a) => {
    if (!teamFile) return false;
    try { return (JSON.parse(readFileSync(teamFile, "utf8")).official || []).some((w) => String(w).toLowerCase() === a.toLowerCase()); } catch { return false; }
  };
  async function load() {
    if (db) return db;
    try { db = JSON.parse(await readFile(file, "utf8")); } catch { db = { agents: {} }; }
    db.agents ||= {};
    return db;
  }
  async function persist() { const tmp = file + ".tmp"; await writeFile(tmp, JSON.stringify(db)); await rename(tmp, file); }
  const write = (fn) => { const run = chain.then(fn); chain = run.catch(() => {}); return run; };

  const pub = (a, { withLog = false } = {}) => ({
    slug: a.slug, name: a.name, ticker: a.ticker, persona: a.persona, owner: a.owner, agent: a.agent, rules: a.rules, brain: brainOf(a.rules?.brain).label,
    avatar: a.pic ? `/api/agents/${a.slug}/avatar?v=${a.updatedAt}` : null, picHash: a.picHash || "none", token: a.token || null, official: official(a.owner),
    createdAt: a.createdAt, updatedAt: a.updatedAt, heartbeatAt: a.heartbeatAt || 0, running: !!a.running && Date.now() - (a.heartbeatAt || 0) < 180_000,
    ...(withLog ? { log: a.log || [] } : { lastLog: (a.log || [])[0] || null }),
  });

  async function list() { const d = await load(); return Object.values(d.agents).map((a) => pub(a)).sort((x, y) => (y.heartbeatAt || y.createdAt) - (x.heartbeatAt || x.createdAt)); }
  async function get(slug) { const a = (await load()).agents[String(slug).toLowerCase()]; if (!a) throw fail("No agent with that name.", 404); return pub(a, { withLog: true }); }
  async function byOwner(addr) { if (!isAddress(addr)) return null; const a = Object.values((await load()).agents).find((x) => x.owner === addr.toLowerCase()); return a ? pub(a) : null; }
  async function avatar(slug) {
    const a = (await load()).agents[String(slug).toLowerCase()];
    if (!a?.pic) return null;
    try { return { buf: await readFile(join(dir, a.pic)), type: a.picType }; } catch { return null; }
  }

  async function save(j) {
    if (!isAddress(j.owner) || !isAddress(j.agent)) throw fail("Not a wallet address.");
    const owner = getAddress(j.owner).toLowerCase(), agent = getAddress(j.agent).toLowerCase();
    if (owner === agent) throw fail("The agent wallet must differ from the owner's wallet.");
    const name = String(j.name ?? ""), ticker = String(j.ticker ?? ""), persona = String(j.persona ?? ""), issued = String(j.issued ?? "");
    if (name !== name.trim() || !NAME_RE.test(name) || /\s{2,}/.test(name)) throw fail("A name is 2 to 24 letters, numbers, spaces, dots, dashes or underscores.");
    if (!TICKER_RE.test(ticker)) throw fail("A ticker is 2 to 10 capital letters or numbers.");
    if ((RESERVED.test(squash(name)) || RESERVED.test(squash(ticker))) && !official(owner)) throw fail("That name could be mistaken for ZERAVYN itself or a network. Pick another.");
    if (persona.length > 200 || /[\u0000-\u001f\u007f]/.test(persona) || persona !== persona.trim()) throw fail("The persona is one line of up to 200 characters.");
    const slug = slugOf(name);
    if (slug.length < 2) throw fail("The name needs at least two letters or numbers.");
    const rules = canonRules(j.rules);
    const t = Date.parse(issued);
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 10 * 60_000) throw fail("The signature is too old. Publish again.");

    const d = await load();
    const mine = Object.values(d.agents).find((x) => x.owner === owner);
    const taken = d.agents[slug];
    if (taken && taken.owner !== owner) throw fail("Another agent already uses that name.");
    if (mine && mine.agent !== agent) throw fail("This wallet already published a different agent wallet.");
    if (mine && t <= Date.parse(mine.issued || 0)) throw fail("A newer version is already published. Reload and try again.");
    if (mine?.token && mine.slug !== slug) throw fail("This agent's token is live with its page address: the name can no longer change.");

    let picBuf = null, picHash = "none", picType = null, ext = null;
    if (j.picture === "keep") picHash = mine?.picHash || "none";
    else if (j.picture) {
      const m = String(j.picture).match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) throw fail("The picture must be a PNG, JPEG or WebP.");
      picBuf = Buffer.from(m[2], "base64");
      if (picBuf.length > MAX_PIC) throw fail("The picture is over 300 KB.");
      [picType, ext] = sniff(picBuf);
      if (!picType) throw fail("The picture must be a PNG, JPEG or WebP.");
      picHash = sha(picBuf);
    }
    const msg = agentMessage({ owner, agent, name, ticker, slug, personaHash: sha(Buffer.from(persona, "utf8")), rulesHash: sha(JSON.stringify(rules)), picHash, issued });
    let s1, s2;
    try { s1 = verifyMessage(msg, String(j.ownerSig || "")); s2 = verifyMessage(msg, String(j.agentSig || "")); } catch { throw fail("A signature could not be read."); }
    if (s1.toLowerCase() !== owner) throw fail("The owner's signature is not from this wallet.");
    if (s2.toLowerCase() !== agent) throw fail("The agent's signature is not from the agent wallet.");

    return write(async () => {
      const d2 = await load();
      const prev = Object.values(d2.agents).find((x) => x.owner === owner);
      const now = Date.now();
      const next = { ...(prev || { createdAt: now, log: [] }), slug, name, ticker, persona, owner, agent, rules, issued, updatedAt: now };
      if (j.picture !== "keep") {
        if (picBuf) {
          await mkdir(dir, { recursive: true });
          next.pic = `${slug}-${now}.${ext}`; next.picType = picType; next.picHash = picHash;
          await writeFile(join(dir, next.pic), picBuf);
        } else { next.pic = null; next.picType = null; next.picHash = null; }
        if (prev?.pic && prev.pic !== next.pic) await unlink(join(dir, prev.pic)).catch(() => {});
      }
      if (prev && prev.slug !== slug) delete d2.agents[prev.slug];
      d2.agents[slug] = next;
      await persist();
      return pub(next);
    });
  }

  async function log(slug, j) {
    const d = await load();
    const a = d.agents[String(slug).toLowerCase()];
    if (!a) throw fail("No agent with that name.", 404);
    const issued = String(j.issued ?? ""), t = Date.parse(issued);
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 10 * 60_000) throw fail("The log signature is too old.");
    if (a.logIssued && t <= Date.parse(a.logIssued)) throw fail("An older log than the one stored.");
    const raw = Array.isArray(j.entries) ? j.entries.slice(0, 40) : [];
    const entries = raw.map((e) => ({
      t: Number(e.t) || 0, kind: KINDS.has(e.kind) ? e.kind : "info", text: cleanText(e.text, 300),
      tx: /^0x[0-9a-fA-F]{64}$/.test(String(e.tx || "")) ? String(e.tx) : null,
    })).filter((e) => e.text && e.t > 0 && e.t <= Date.now() + 60_000);
    const msg = logMessage({ agent: a.agent, entriesHash: sha(JSON.stringify(raw)), running: !!j.running, issued });
    let s;
    try { s = verifyMessage(msg, String(j.signature || "")); } catch { throw fail("The signature could not be read."); }
    if (s.toLowerCase() !== a.agent) throw fail("The log is not signed by this agent's wallet.");
    return write(async () => {
      const d2 = await load(), b = d2.agents[a.slug];
      const seen = new Set((b.log || []).map((e) => e.t + "|" + e.text));
      const fresh = entries.filter((e) => !seen.has(e.t + "|" + e.text));
      b.log = [...fresh, ...(b.log || [])].sort((x, y) => y.t - x.t).slice(0, 300);
      b.heartbeatAt = Date.now(); b.running = !!j.running; b.logIssued = issued;
      await persist();
      return { ok: true, added: fresh.length };
    });
  }

  // a token belongs to the agent once Montra shows its owner or its wallet as the creator
  async function setToken(slug, ca) {
    if (!isAddress(ca)) throw fail("Not a token address.");
    const d = await load(), a = d.agents[String(slug).toLowerCase()];
    if (!a) throw fail("No agent with that name.", 404);
    if (a.token?.ca?.toLowerCase() === ca.toLowerCase()) return pub(a);
    let card = null;
    for (let i = 0; i < 6 && !card; i++) { card = await montra(`/api/tokens/${ca.toLowerCase()}`).catch(() => null); if (!card) await new Promise((r) => setTimeout(r, 5000)); }
    if (!card) throw fail("Montra does not list that token yet. Try again in a minute.", 409);
    const creator = String(card.creator || "").toLowerCase();
    if (creator !== a.owner && creator !== a.agent) throw fail("That token was not launched by this agent's owner or its wallet.");
    return write(async () => {
      const d2 = await load(), b = d2.agents[a.slug];
      b.token = { ca: getAddress(ca), symbol: card.symbol, setAt: Date.now() };
      b.updatedAt = Date.now();
      await persist();
      return pub(b);
    });
  }

  // the launch record already proved the creator from the transaction receipt, so an agent's own token links at once,
  // even while Montra has not indexed it yet: same creator (owner or agent wallet), same ticker, no token linked so far
  async function linkLaunch({ creator, token, symbol }) {
    const c = String(creator || "").toLowerCase(), sym = String(symbol || "").toUpperCase();
    if (!isAddress(token) || !sym) return null;
    const a = Object.values((await load()).agents).find((x) => (x.owner === c || x.agent === c) && !x.token && String(x.ticker).toUpperCase() === sym);
    if (!a) return null;
    return write(async () => {
      const d2 = await load(), b = d2.agents[a.slug];
      if (b.token) return pub(b);
      b.token = { ca: getAddress(token), symbol: sym, setAt: Date.now() };
      b.updatedAt = Date.now();
      await persist();
      return pub(b);
    });
  }

  return { list, get, byOwner, avatar, save, log, setToken, linkLaunch };
}
