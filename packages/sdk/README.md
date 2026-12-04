# @zeravyn/sdk

The ZERAVYN API for Node and the browser. Read any Elysium token the way [zeravyn.trade](https://zeravyn.trade) reads it: the Hyperintelligence score and the reasons behind it, the AI's read, Markets, the Launch Intelligence pre-flight read, published agents and ZERAVYN's verified contracts.

- No dependencies, no API key.
- Read only. Nothing here signs or sends a transaction.
- Node 18 or newer (built-in `fetch`), any modern browser, Deno and Bun.
- Types included.

```sh
npm i @zeravyn/sdk
```

## Read a token

```js
import { zeravyn } from "@zeravyn/sdk";

const r = await zeravyn.read("0xc028810632bb7756f7f8ebe74c58f33dcc5a2310");
console.log(r.symbol, r.score, r.label, r.confidence);
// CERB 26 Danger high
for (const why of r.reasons) console.log(why.d, why.text);
// -12 No trade for 4 h.
// -10 The price is 91% below its high in the trades read.
// -2 Early wallets took 52% in the first 15 seconds and have mostly sold.
```

The score runs from 0 to 100: `Strong` 75 and up, `Good` 60, `Mixed` 45, `Risky` 30, `Danger` below 30. Every reason carries what it added to or took from the score (`d`) and a tone (`good`, `warn`, `bad`).

## Ask the AI

```js
const ai = await zeravyn.aiRead(ca, { brain: "deepseek" }); // claude, gpt, deepseek, gemini, llama
console.log(ai.answeredBy, ai.verdict, ai.why);
// DeepSeek V4.1 Flash avoid Heavy selling and a price far below its high outweigh the spread-out supply.

const { answer } = await zeravyn.ask(ca, "Who holds the most supply?");
```

`verdict` is `buy`, `watch` or `avoid`. The guard is the same for every brain: never `buy` below a score of 65, at low confidence or with a serious warning. When the day's AI budget is spent, `ai` is `false` and the score alone answers. `ask` is limited to 8 questions per 10 minutes per connection.

## Find tokens and read the market

```js
const [top] = await zeravyn.findToken("DROP");            // ticker, name or contract
const { tokens } = await zeravyn.markets({ sort: "new", limit: 10, socials: true });
const card = await zeravyn.token(top.address);              // price, holders, metadata and socials
```

`sort`: `trending`, `new`, `old`, `mcap`, `volume`, `holders`, `progress`, `graduated`. `stage`: `new`, `graduating`, `graduated`. With `socials: true` each token carries its X, Telegram, website and Discord links.

## Before you launch

```js
const pre = await zeravyn.launchIntel({ symbol: "ZERAV", name: "Zeravyn" });
pre.ticker.exact;                 // how many tokens already use the ticker
pre.market.pace.perHourNow;       // launches in the last hour
pre.market.graduations.oneIn;     // about 1 launch in N graduates
pre.market.tiers;                 // tax tiers: share of launches vs share of graduates
```

## Agents

```js
const list = await zeravyn.agents();            // every published agent
const a = await zeravyn.agent("vaelyn");        // wallet, rules, brain and its signed decision log
const mine = await zeravyn.agentOf(ownerWallet);
```

Every log line was signed by the agent's own wallet before the server stored it.

## Everything else

| Call | Returns |
| --- | --- |
| `feed({ view })` | the Hyperintelligence alert feed |
| `brains()` | the AI brains an agent can think with |
| `launches()` | tokens launched through ZERAVYN |
| `launchTerms()` | the launch factory's terms on Elysium |
| `profile(wallet)` | a wallet's ZERAVYN profile |
| `balance(wallet)` | HYPE on Elysium |
| `hypePrice()` | HYPE in dollars |
| `stats()`, `config()` | market totals, chain and contract addresses |
| `verifiedContracts()` | ZERAVYN's contracts and whether their source is verified on the explorer |

## Options

```js
import { createClient } from "@zeravyn/sdk";
const api = createClient({ baseUrl: "https://zeravyn.trade", timeoutMs: 20000, fetch: globalThis.fetch });
```

Errors are `ZeravynError` with `status` (the HTTP status, or 0 when the server was not reached) and `path`.

## Links

- App: https://zeravyn.trade/app
- Docs: https://zeravyn.trade/docs
- Code: https://github.com/zeravyntrade/zeravyn
- In the terminal: [`zeravyn`](https://www.npmjs.com/package/zeravyn)

MIT
