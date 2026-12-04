/* @zeravyn/sdk: the ZERAVYN public API from Node 18+ or the browser.
   No dependencies and no keys. Every call is a read (Hyperintelligence, Markets, Launch Intelligence, agents, verified
   contracts), except ask(), which asks the AI a question about a token and is rate limited per connection. */

export const DEFAULT_BASE = "https://zeravyn.trade";
/** score bands, the same as the site */
export const LABELS = [[75, "Strong"], [60, "Good"], [45, "Mixed"], [30, "Risky"], [0, "Danger"]];
export const labelOf = (score) => (LABELS.find(([min]) => Number(score) >= min) || LABELS[LABELS.length - 1])[1];

export class ZeravynError extends Error {
  constructor(message, status = 0, path = "") {
    super(message);
    this.name = "ZeravynError";
    this.status = status;
    this.path = path;
  }
}

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const SLUG = /^[a-z0-9-]{2,24}$/;
const isAddress = (s) => ADDR.test(String(s || "").trim());
function address(a, what) {
  const s = String(a || "").trim();
  if (!ADDR.test(s)) throw new ZeravynError(`Not a ${what}: ${s || "(empty)"}`);
  return s;
}
function slug(s) {
  const v = String(s || "").trim().toLowerCase().replace(/^@/, "");
  if (!SLUG.test(v)) throw new ZeravynError(`Not an agent name: ${s || "(empty)"}`);
  return v;
}

/**
 * @param {object} [opts]
 * @param {string} [opts.baseUrl]   defaults to https://zeravyn.trade
 * @param {typeof fetch} [opts.fetch]
 * @param {number} [opts.timeoutMs] defaults to 20000
 * @param {Record<string,string>} [opts.headers]
 */
export function createClient({ baseUrl = DEFAULT_BASE, fetch: doFetch = globalThis.fetch, timeoutMs = 20_000, headers = {} } = {}) {
  if (typeof doFetch !== "function") throw new Error("No fetch available: use Node 18 or newer, or pass { fetch }.");
  const base = String(baseUrl).replace(/\/+$/, "").replace(/\/api$/, "");

  async function call(method, path, { query, body } = {}) {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(query || {})) if (v != null && v !== "") url.searchParams.set(k, String(v));
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res;
    try {
      res = await doFetch(url, {
        method,
        headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctl.signal,
      });
    } catch (e) {
      const msg = e?.name === "AbortError" ? `No answer from ${url.host} in ${Math.round(timeoutMs / 1000)} s` : `Could not reach ${url.host}: ${e?.message || e}`;
      throw new ZeravynError(msg, 0, path);
    } finally {
      clearTimeout(timer);
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    if (!res.ok) throw new ZeravynError(data?.error || `HTTP ${res.status}`, res.status, path);
    if (data == null) throw new ZeravynError("The answer was not JSON.", res.status, path);
    return data;
  }
  const get = (path, query) => call("GET", path, { query });

  const client = {
    baseUrl: base,

    // ---- Hyperintelligence
    /** the read of a token: score 0-100, label, confidence, flags and the reasons behind the score */
    read: async (ca) => get(`/api/intel/${address(ca, "token contract")}`),
    /** the AI's read of a token, written by the brain you pick (claude, gpt, deepseek, gemini, llama) */
    aiRead: async (ca, { brain } = {}) => get(`/api/intel/${address(ca, "token contract")}/ai`, { brain }),
    /** ask the AI a question about a token (rate limited: 8 questions per 10 minutes per connection) */
    ask: async (ca, question) => call("POST", `/api/intel/${address(ca, "token contract")}/ask`, { body: { q: String(question || "") } }),
    /** the Hyperintelligence alert feed */
    feed: async ({ view } = {}) => get("/api/intel/feed", { view }),
    /** the AI brains an agent can think with */
    brains: async () => (await get("/api/brains")).brains || [],

    // ---- Markets (every Montra token on Elysium paired with HYPE)
    markets: async ({ sort, stage, search, limit, page, socials } = {}) =>
      get("/api/tokens", { sort, stage, search, limit, page, socials: socials ? 1 : undefined }),
    token: async (ca) => get(`/api/token/${address(ca, "token contract")}`),
    /** a ticker, a name or a contract: the matching tokens, exact ticker matches first, then the most traded (24h volume, then market cap) */
    findToken: async (query) => {
      const q = String(query || "").trim().replace(/^\$/, "");
      if (!q) throw new ZeravynError("Give a ticker, a name or a contract.");
      if (isAddress(q)) return [await client.token(q)];
      const { tokens = [] } = await get("/api/tokens", { search: q.slice(0, 60), limit: 30 });
      const up = q.toUpperCase();
      return tokens.slice().sort((a, b) =>
        (String(b.symbol).toUpperCase() === up) - (String(a.symbol).toUpperCase() === up) || (b.volume24hUsd || 0) - (a.volume24hUsd || 0) || (b.marketCapUsd || 0) - (a.marketCapUsd || 0));
    },

    // ---- Launch
    /** the pre-flight read before a launch: tokens already using the ticker or name, today's pace, graduations, tax tiers */
    launchIntel: async ({ symbol, name } = {}) => get("/api/launch/intel", { symbol, name }),
    /** tokens launched through ZERAVYN */
    launches: async () => (await get("/api/launches")).launches || [],
    launchTerms: async () => get("/api/launch/terms"),

    // ---- Agents
    agents: async () => (await get("/api/agents")).agents || [],
    /** one agent with its signed decision log */
    agent: async (name) => get(`/api/agents/${slug(name)}`),
    agentOf: async (owner) => (await get(`/api/agents/by-owner/${address(owner, "wallet address")}`)).agent || null,

    // ---- Wallets
    profile: async (wallet) => get(`/api/profile/${address(wallet, "wallet address")}`),
    /** HYPE on Elysium */
    balance: async (wallet) => get(`/api/balance/${address(wallet, "wallet address")}`),

    // ---- The platform
    hypePrice: async () => (await get("/api/hype")).price,
    stats: async () => get("/api/stats"),
    config: async () => get("/api/config"),
    /** ZERAVYN's own contracts and whether the explorer shows their source as verified */
    verifiedContracts: async () => (await get("/api/verify/sources")).contracts || [],
  };
  return client;
}

/** a client for https://zeravyn.trade */
export const zeravyn = createClient();
export default createClient;
