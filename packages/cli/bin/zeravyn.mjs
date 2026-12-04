#!/usr/bin/env node
/* zeravyn: Hyperintelligence in the terminal. Every command is a read of the public ZERAVYN API; nothing here signs or
   sends a transaction, and no key is asked for. */
import { readFileSync } from "node:fs";
import { createClient, ZeravynError } from "@zeravyn/sdk";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

// ---------------------------------------------------------------- arguments
const argv = process.argv.slice(2);
const opts = {}, pos = [];
const VALUED = new Set(["base", "brain", "sort", "stage", "limit", "search", "name", "page"]);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "-h") opts.help = true;
  else if (a === "-v") opts.version = true;
  else if (a.startsWith("--")) {
    const [k, v] = a.slice(2).split(/=(.*)/s);
    if (VALUED.has(k)) opts[k] = v ?? argv[++i];
    else opts[k] = true;
  } else pos.push(a);
}

// ---------------------------------------------------------------- output
const TTY = process.stdout.isTTY && !process.env.NO_COLOR && !opts.json;
const paint = (code) => (s) => (TTY ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const c = {
  mint: paint("38;2;151;252;228"), amber: paint("38;2;255;196;87"), red: paint("38;2;255;107;107"),
  dim: paint("2"), bold: paint("1"), violet: paint("38;2;181;156;255"),
};
const toneOf = (label) => (label === "Strong" || label === "Good" ? c.mint : label === "Mixed" ? c.amber : c.red);
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
const usd = (n, compact = true) => {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  n = Number(n);
  if (compact && Math.abs(n) >= 1000) return "$" + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  if (Math.abs(n) >= 1) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n === 0) return "$0";
  return "$" + n.toPrecision(3);
};
const num = (n) => (n == null || !Number.isFinite(Number(n)) ? "—" : Number(n).toLocaleString("en-US"));
const ago = (ms) => {
  if (!ms) return "—";
  const m = Math.max(0, (Date.now() - ms) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const mins = (m) => (m == null ? "—" : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`);
const pad = (s, n, right = false) => {
  s = String(s ?? "");
  const len = [...s.replace(/\x1b\[[0-9;]*m/g, "")].length;
  if (len > n) { const cut = [...s].slice(0, n - 1).join(""); return cut + "…"; }
  return right ? " ".repeat(n - len) + s : s + " ".repeat(n - len);
};
// piped into head or less that closed early: stop quietly
process.stdout.on("error", (e) => { if (e.code === "EPIPE") process.exit(0); throw e; });
const out = (s = "") => process.stdout.write(s + "\n");
const fail = (msg) => { process.stderr.write(c.red("zeravyn: ") + msg + "\n"); process.exit(1); };

const api = createClient({ baseUrl: opts.base || process.env.ZERAVYN_BASE || undefined });
const SITE = api.baseUrl;

// a ticker, a name or a contract → one token address (the largest exact ticker match when several share it)
async function resolve(q) {
  if (!q) fail("Give a token: a contract (0x…), a ticker ($ABC) or a name.");
  if (/^0x[0-9a-fA-F]{40}$/.test(q)) return { ca: q, note: "" };
  if (/^0x[0-9a-fA-F]*$/i.test(q)) fail(`Not a contract: ${q} (a contract is 0x and 40 hex characters).`);
  const list = await api.findToken(q);
  if (!list.length) fail(`No token on Elysium matches "${q}".`);
  const up = q.replace(/^\$/, "").toUpperCase();
  const exact = list.filter((t) => String(t.symbol).toUpperCase() === up);
  const pick = exact[0] || list[0];
  const note = exact.length > 1
    ? c.dim(`${exact.length} tokens use $${up}; reading the most traded. Others: ${exact.slice(1, 4).map((t) => `${short(t.address)} (${usd(t.marketCapUsd)})`).join(", ")}. Pass a contract to pick one.`)
    : "";
  return { ca: pick.address, note };
}

// ---------------------------------------------------------------- commands
const commands = {
  async read([q]) {
    const { ca, note } = await resolve(q);
    const r = await api.read(ca);
    if (opts.json) return out(JSON.stringify(r, null, 2));
    if (note) out(note);
    out(`${c.bold("$" + r.symbol)}  ${r.name}  ${c.dim(r.address)}`);
    const t = toneOf(r.label);
    out(`Hyperintelligence  ${t(c.bold(`${r.score}/100  ${r.label}`))}  ${c.dim(`confidence ${r.confidence}`)}`);
    out(c.dim(`Market cap ${usd(r.mcapUsd)} · 24h volume ${usd(r.volume24hUsd)} · ${num(r.swaps)} swaps · ${num(r.traders1h)} wallets traded in the last hour`));
    out(c.dim(`Launched ${mins(r.ageMin)} ago · last trade ${r.lastTradeMin == null ? "—" : mins(r.lastTradeMin) + " ago"} · ${r.stage}${r.progressPct != null && r.stage !== "graduated" ? ` ${Number(r.progressPct).toFixed(1)}%` : ""}`));
    if (r.reasons?.length) {
      out("");
      out(c.bold("Why"));
      for (const x of r.reasons) {
        const col = x.tone === "good" ? c.mint : x.tone === "warn" ? c.amber : c.red;
        out(`  ${col(pad((x.d > 0 ? "+" : "") + x.d, 4, true))}  ${x.text}`);
      }
    }
    if (r.missing?.length) out(c.dim(`\nNot read yet: ${r.missing.join(", ")}`));
    out(c.dim(`\n${SITE}/app/t/${r.address}`));
  },

  async ai([q]) {
    const { ca, note } = await resolve(q);
    const r = await api.aiRead(ca, { brain: opts.brain });
    if (opts.json) return out(JSON.stringify(r, null, 2));
    if (note) out(note);
    const t = toneOf(r.label);
    out(`${c.bold(short(r.address))}  score ${t(`${r.score}/100 ${r.label}`)}  ${c.dim(`confidence ${r.confidence}`)}`);
    if (!r.ai) out(c.amber("The AI is resting (daily budget spent); this is the score alone."));
    else out(c.violet(`Read by ${r.answeredBy || r.brainLabel}${r.fallback ? ` (in place of ${r.brainLabel})` : ""}`));
    const v = r.verdict === "buy" ? c.mint : r.verdict === "watch" ? c.amber : c.red;
    out(`Verdict  ${v(c.bold(r.verdict))}${r.why ? `  ${r.why}` : ""}`);
    if (r.read) { out(""); out(r.read); }
    out(c.dim("\nThe guard is the same for every brain: no buy below 65, at low confidence or with a serious warning."));
  },

  async ask([q, ...rest]) {
    const question = rest.join(" ").trim();
    if (!question) fail('Usage: zeravyn ask <token> "your question"');
    const { ca, note } = await resolve(q);
    const r = await api.ask(ca, question);
    if (opts.json) return out(JSON.stringify(r, null, 2));
    if (note) out(note);
    out(r.answer);
  },

  async markets() {
    const limit = Math.min(60, Math.max(1, Number(opts.limit) || 15));
    const r = await api.markets({ sort: opts.sort || "trending", stage: opts.stage, search: opts.search, limit, page: opts.page, socials: !!opts.socials });
    if (opts.json) return out(JSON.stringify(r, null, 2));
    out(c.dim(`${num(r.total)} tokens on Elysium · ${opts.sort || "trending"}${opts.stage ? ` · ${opts.stage}` : ""}${opts.search ? ` · "${opts.search}"` : ""}`));
    out(c.dim(`${pad("#", 3)} ${pad("TICKER", 11)} ${pad("NAME", 20)} ${pad("MCAP", 9, true)} ${pad("VOL 24H", 9, true)} ${pad("HOLDERS", 8, true)} ${pad("AGE", 11, true)}  ${pad("STAGE", 10)} CONTRACT`));
    r.tokens.forEach((t, i) => {
      out(`${pad(i + 1, 3)} ${c.bold(pad("$" + t.symbol, 11))} ${pad(t.name, 20)} ${pad(usd(t.marketCapUsd), 9, true)} ${pad(usd(t.volume24hUsd), 9, true)} ${pad(num(t.holders), 8, true)} ${pad(ago(t.launchedAt), 11, true)}  ${pad(t.graduation?.stage || "", 10)} ${c.dim(t.address)}`);
    });
  },

  async token([q]) {
    const { ca, note } = await resolve(q);
    const t = await api.token(ca);
    if (opts.json) return out(JSON.stringify(t, null, 2));
    if (note) out(note);
    const md = t.metadata || {};
    out(`${c.bold("$" + t.symbol)}  ${t.name}  ${c.dim(t.address)}`);
    if (t.description || md.description) out(c.dim((t.description || md.description).slice(0, 280)));
    out("");
    out(`Price ${usd(t.priceUsd, false)} · market cap ${usd(t.marketCapUsd)} · 24h volume ${usd(t.volume24hUsd)}`);
    out(`${num(t.holders)} holders · ${num(t.swaps)} swaps · launched ${ago(t.launchedAt)} · last trade ${ago(t.lastTradeAt)}`);
    out(`Stage ${t.graduation?.stage || "—"}${t.graduation?.stage !== "graduated" ? ` (${((t.graduation?.progressBps || 0) / 100).toFixed(1)}% to graduation)` : ""} · trading fee ${(t.totalFeePips / 10000).toFixed(2).replace(/\.00$/, "")}%`);
    const soc = [["X", md.twitter], ["Telegram", md.telegram], ["Website", md.website], ["Discord", md.discord]].filter(([, u]) => /^https?:\/\//i.test(u || ""));
    if (soc.length) { out(""); for (const [k, u] of soc) out(`${pad(k, 9)} ${u}`); }
    out(c.dim(`\n${SITE}/app/t/${t.address}`));
  },

  async "launch-intel"([sym]) {
    if (!sym && !opts.name) fail('Usage: zeravyn launch-intel <TICKER> [--name "Token name"]');
    const r = await api.launchIntel({ symbol: sym ? sym.replace(/^\$/, "") : undefined, name: opts.name });
    if (opts.json) return out(JSON.stringify(r, null, 2));
    const same = (label, x) => {
      if (!x) return;
      if (!x.exact) return out(`${label} ${c.mint(`"${x.query}" is free: no token on Elysium uses it.`)}`);
      out(`${label} ${c.amber(`${x.capped ? "over " : ""}${num(x.exact)} token${x.exact > 1 ? "s" : ""} already use "${x.query}".`)}`);
      for (const t of x.top || []) out(c.dim(`    $${pad(t.symbol, 10)} ${pad(t.name, 20)} ${pad(usd(t.marketCapUsd), 9, true)}  ${pad(t.stage, 10)} ${ago(t.launchedAt)}  ${t.address}`));
    };
    same("Ticker", r.ticker);
    same("Name  ", r.name);
    const m = r.market;
    if (m) {
      out("");
      out(c.bold("The market right now"));
      out(`  ${num(m.pace.perHourNow)} launches in the last hour, ${m.pace.vsAvgPct >= 0 ? "+" : ""}${m.pace.vsAvgPct}% against the 24 h average (${num(m.pace.perHourAvg)}/h)`);
      out(`  ${num(m.graduations.last24h)} graduations in 24 h${m.graduations.oneIn ? `, about 1 in ${num(m.graduations.oneIn)} launches` : ""}${m.graduations.medianMinutes != null ? `, median ${mins(m.graduations.medianMinutes)} to graduate` : ""}`);
      if (m.tiers?.length) {
        out("");
        out(c.dim(`  ${pad("TAX", 5)} ${pad("OF LAUNCHES", 12, true)} ${pad("OF GRADUATES", 13, true)} ${pad("LIFT", 6, true)}`));
        for (const t of m.tiers) out(`  ${pad(t.pct + "%", 5)} ${pad(t.launchesPct + "%", 12, true)} ${pad(t.graduationsPct + "%", 13, true)} ${pad(t.lift != null ? t.lift + "x" : "—", 6, true)}`);
        out(c.dim(`  sample: the last ${num(m.sample.launches)} launches and ${num(m.sample.graduations)} graduates`));
      }
    }
    out(c.dim(`\nLaunch with this read beside the form: ${SITE}/app/launch`));
  },

  async agents() {
    const list = await api.agents();
    if (opts.json) return out(JSON.stringify(list, null, 2));
    if (!list.length) return out(`No agent is published yet. Build one: ${SITE}/app/agent#agent`);
    for (const a of list) {
      out(`${c.bold(pad(a.name, 16))} ${pad("$" + a.ticker, 10)} ${a.running ? c.mint(pad("trading", 8)) : c.dim(pad("idle", 8))} ${pad(a.rules?.aiCheck ? a.brain : "rules only", 22)} ${a.token?.ca ? c.dim(a.token.ca) : c.dim("token not launched")}`);
      if (a.lastLog) out(c.dim(`    ${ago(a.lastLog.t)}: ${a.lastLog.text.slice(0, 110)}`));
    }
  },

  async agent([name]) {
    if (!name) fail("Usage: zeravyn agent <name>");
    const a = await api.agent(name);
    if (opts.json) return out(JSON.stringify(a, null, 2));
    const bal = await api.balance(a.agent).catch(() => null);
    out(`${c.bold(a.name)}  $${a.ticker}  ${a.running ? c.mint("trading now") : c.dim("idle · last seen " + ago(a.heartbeatAt))}`);
    if (a.persona) out(c.dim(a.persona));
    out("");
    out(`Agent wallet  ${a.agent}${bal ? `  (${bal.hype.toFixed(4)} HYPE)` : ""}`);
    out(`Owner         ${a.owner}${a.official ? c.mint("  Official") : ""}`);
    out(`Thinks with   ${a.rules?.aiCheck ? a.brain : "Hyperintelligence rules only"}`);
    const R = a.rules || {};
    out(`Rules         ${R.perBuy} HYPE a buy · up to ${R.maxPositions} positions · ${R.dailyCap} HYPE a day · score ≥ ${R.minScore} · take profit ${R.tp}% · stop ${R.sl}%`);
    if (a.token?.ca) out(`Token         $${a.token.symbol || a.ticker}  ${a.token.ca}`);
    const log = (a.log || []).slice(0, Math.min(40, Number(opts.limit) || 10));
    if (log.length) {
      out("");
      out(c.bold("Last decisions") + c.dim("  (signed by the agent wallet)"));
      for (const e of log) {
        const col = e.kind === "buy" || e.kind === "sell" ? c.mint : e.kind === "skip" ? c.dim : e.kind === "error" ? c.red : (s) => s;
        out(`  ${c.dim(pad(ago(e.t), 11))} ${col(pad(e.kind, 5))} ${e.text}`);
      }
    }
    out(c.dim(`\n${SITE}/a/${a.slug}`));
  },

  async brains() {
    const list = await api.brains();
    if (opts.json) return out(JSON.stringify(list, null, 2));
    for (const b of list) out(`${pad(b.id, 9)} ${c.bold(pad(b.label, 22))} ${c.dim(b.maker)}`);
    out(c.dim("\nPick one for an agent in Agent Trade, or pass --brain to `zeravyn ai`."));
  },

  async verify() {
    const list = await api.verifiedContracts();
    if (opts.json) return out(JSON.stringify(list, null, 2));
    for (const k of list) {
      out(`${k.verified ? c.mint("verified") : c.amber("pending ")}  ${c.bold(pad(k.label, 24))} ${k.address}`);
      out(c.dim(`          ${k.role}`));
    }
    out(c.dim(`\nSource on the Elysium explorer; the full list with tx links: ${SITE}/verify`));
  },

  async balance([wallet]) {
    if (!wallet) fail("Usage: zeravyn balance <wallet address>");
    const [b, price] = await Promise.all([api.balance(wallet), api.hypePrice().catch(() => null)]);
    if (opts.json) return out(JSON.stringify({ ...b, usd: price ? b.hype * price : null }, null, 2));
    out(`${b.hype.toFixed(4)} HYPE${price ? c.dim(` (${usd(b.hype * price, false)})`) : ""} on Elysium`);
  },
};

const HELP = `${c.bold("zeravyn")} ${c.dim("v" + VERSION)}  Hyperintelligence for Elysium, in the terminal

${c.bold("Usage")}  zeravyn <command> [args] [--json]

  read <token>               the Hyperintelligence read: score, label, confidence and why
  ai <token> [--brain id]    the AI's read (claude, gpt, deepseek, gemini, llama)
  ask <token> "question"     ask the AI about a token
  token <token>              market card with socials
  markets [--sort trending|new|old|mcap|volume|holders|progress|graduated]
          [--stage new|graduating|graduated] [--search text] [--limit 15]
  launch-intel <TICKER> [--name "Name"]
                             the pre-flight read before a launch
  agents                     every published agent
  agent <name>               an agent's wallet, rules and signed decisions
  brains                     the AI brains an agent can think with
  verify                     ZERAVYN's contracts and their verified source
  balance <wallet>           HYPE on Elysium

  <token> is a contract (0x…), a ticker ($CERB) or a name.
  --json prints the raw answer · --base <url> another server · NO_COLOR=1 plain text

Read only: nothing here signs or sends a transaction.  ${SITE}/docs/sdk`;

(async () => {
  if (opts.version) return out(VERSION);
  const cmd = pos.shift();
  if (!cmd || opts.help || cmd === "help") return out(HELP);
  const run = commands[cmd];
  if (!run) fail(`Unknown command "${cmd}". Run zeravyn --help.`);
  try { await run(pos); }
  catch (e) { fail(e instanceof ZeravynError ? e.message : e?.message || String(e)); }
})();
