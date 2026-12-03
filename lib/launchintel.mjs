/* ZERAVYN Launch Intelligence: a pre-flight read of a launch from live Elysium data (Montra's API).
   Everything here is counted from real tokens, never estimated:
   · ticker and name: the tokens on Elysium that already use them (Montra's search, exact matches only)
   · the market now: launches per hour from the newest 300 launches, against the 24 h average
   · graduations: how many crossed the line in the last 24 h, and the median time it took (last 100 graduations)
   · tax tiers: each tier's share of recent launches against its share of recent graduations */
const ZERO = "0x0000000000000000000000000000000000000000";
const TIERS = [10000, 20000, 30000, 50000, 100000];
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (n) => Math.round(n * 10) / 10;

export function makeLaunchIntel({ montra, cached, stats }) {
  // the market read is served from memory and refreshed in the background, so nobody waits on Montra
  let last = null, busy = null;
  async function market() {
    if (last && Date.now() - last.at < 10 * 60_000) return last;
    if (!busy) busy = build().then((v) => { last = v; return v; }).finally(() => { busy = null; });
    return last || busy;
  }
  async function build() {
    return (async () => {
      const [grads, ...pages] = await Promise.all([
        montra(`/api/tokens?stage=graduated&sort=new&limit=100&quote=${ZERO}`),
        ...[1, 2, 3].map((p) => montra(`/api/tokens?sort=new&limit=100&page=${p}&quote=${ZERO}`).catch(() => ({ tokens: [] }))),
      ]);
      const g = (grads.tokens || []).filter((t) => t.graduation?.graduatedAt);
      const launches = pages.flatMap((p) => p.tokens || []);
      const now = Date.now();
      // pace: the newest launches over the time they span
      const ts = launches.map((t) => t.launchedAt).filter(Boolean);
      const spanH = ts.length > 1 ? (Math.max(...ts) - Math.min(...ts)) / 3_600_000 : null;
      const perHourNow = spanH ? Math.round(ts.length / spanH) : null;
      let launched24h = null;
      try { launched24h = (await stats())?.totals?.launched24h ?? null; } catch {}
      const perHourAvg = launched24h ? Math.round(launched24h / 24) : null;
      // graduations
      const g24 = g.filter((t) => now - t.graduation.graduatedAt < 86_400_000).length;
      const minsToGrad = g.map((t) => (t.graduation.graduatedAt - t.launchedAt) / 60_000).filter((m) => m > 0);
      // tiers: share of launches against share of graduations
      const share = (list, tier) => (list.length ? (list.filter((t) => t.totalFeePips === tier).length / list.length) * 100 : 0);
      const tiers = TIERS.map((tier) => {
        const l = share(launches, tier), gr = share(g, tier);
        return { tier, pct: tier / 1e4, launchesPct: r1(l), graduationsPct: r1(gr), lift: l > 0 ? r1(gr / l) : null };
      });
      return {
        sample: { launches: launches.length, graduations: g.length },
        pace: { perHourNow, perHourAvg, vsAvgPct: perHourNow && perHourAvg ? Math.round((perHourNow / perHourAvg - 1) * 100) : null },
        graduations: {
          last24h: g24,
          oneIn: launched24h && g24 ? Math.round(launched24h / g24) : null,
          medianMinutes: minsToGrad.length ? Math.round(median(minsToGrad)) : null,
        },
        tiers,
        at: now,
      };
    })();
  }

  const pick = (t) => ({ address: t.address, symbol: t.symbol, name: t.name, marketCapUsd: t.marketCapUsd ?? null, launchedAt: t.launchedAt, stage: t.graduation?.stage || null });
  async function lookup(kind, q) {
    const v = String(q || "").trim();
    if (!v) return null;
    return cached(`lintel:${kind}:${v.toLowerCase()}`, 60_000, async () => {
      const r = await montra(`/api/tokens?search=${encodeURIComponent(v.slice(0, 40))}&limit=60&quote=${ZERO}`);
      const same = (r.tokens || []).filter((t) => String(kind === "symbol" ? t.symbol : t.name || "").toLowerCase() === v.toLowerCase());
      same.sort((a, b) => (b.marketCapUsd || 0) - (a.marketCapUsd || 0));
      return { query: v, exact: same.length, capped: (r.tokens || []).length >= 60, top: same.slice(0, 3).map(pick) };
    });
  }

  async function read({ symbol, name }) {
    const [m, s, n] = await Promise.all([market().catch(() => null), lookup("symbol", symbol).catch(() => null), lookup("name", name).catch(() => null)]);
    return { market: m, ticker: s, name: n, at: Date.now() };
  }
  return { read, market };
}
