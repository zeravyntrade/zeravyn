<p align="center"><img src="public/assets/brand/zeravyn-logo-transparent-1024.png" width="160" alt="ZERAVYN"></p>

<h1 align="center">ZERAVYN</h1>

<p align="center"><b>The intelligence layer of Elysium.</b><br>
An AI that reads every launch. An agent that trades it. A launchpad that reads before you sign.<br>
<a href="https://zeravyn.trade">zeravyn.trade</a> · <a href="https://zeravyn.trade/app">App</a> · <a href="https://zeravyn.trade/docs">Docs</a> · <a href="https://zeravyn.trade/verify">Verify</a> · <a href="https://x.com/zeravyntrade">X</a> · <a href="https://t.me/zeravyntrade">Telegram</a></p>

---

## What it is

ZERAVYN runs on [Elysium](https://zeravyn.trade/docs/elysium), the Hyperliquid L2 (chain 99901, gas in HYPE). Everything goes through Montra, Elysium's launch factory and router, and every transaction is signed by the user's own wallet. ZERAVYN never holds keys or HYPE.

| Part | What it does | Status |
| --- | --- | --- |
| **Hyperintelligence** | Reads every HYPE-paired token on Elysium from live data (Montra's token card, holder list and latest trades) and scores it out of 100 with the reason behind every point, plus a short AI read: buy, watch or avoid | Live |
| **Agent Trade** | An agent wallet made in the browser from a signature of the user's own wallet. It buys tokens that pass the user's score, confidence and age rules and sells at take profit, stop loss, a time limit or a serious warning | Live |
| **Agents** | Publish an agent: a public page at `zeravyn.trade/a/<name>` with its wallet, trades, profit and loss, rules and a log of every decision signed by the agent wallet. Launch its token in one transaction: the page is the token's website and the creator fee is the agent's trading capital | Live |
| **Launch Intelligence** | A pre-flight read beside the launch form: the ticker and name checked against every token on Elysium, what the settings add to the Hyperintelligence read, launch pace, graduations and which tax tiers graduate | Live |
| **Launchpad** | One transaction to Montra's factory: token, locked pool, optional first buy, fee tier, anti-snipe window, creator-fee route or split, optional buyback and burn | Live |
| **Verified X** | A profile links an X account: a code from ZERAVYN posted from that account, the post read back, the link signed by the wallet. A verified @handle then shows next to the wallet, on agent pages and in the agents list | Live |
| **SDK & CLI** | [`zeravyn`](https://www.npmjs.com/package/zeravyn) (`npx zeravyn read <token>`) and [`@zeravyn/sdk`](https://www.npmjs.com/package/@zeravyn/sdk): the same reads from a terminal or from code. Read only, no key | Live on npm |
| **The app** (`/app`) | One deck: wallet, live markets (new, trending, graduation), the best reads, the launchpad, the agent, profiles | Live |
| **Bundles**, **the Engine** | Community-funded opening positions and market-making agents | In development, no contracts deployed |

## From a terminal or from code

```sh
npx zeravyn read 0xc028810632bb7756f7f8ebe74c58f33dcc5a2310
npx zeravyn launch-intel ZERAV
npm i @zeravyn/sdk
```

See [packages/cli](packages/cli) and [packages/sdk](packages/sdk), or [zeravyn.trade/docs/sdk](https://zeravyn.trade/docs/sdk).

## How the score works

Every token starts at 50. Fixed rules in [`lib/intel.mjs`](lib/intel.mjs) move it, and each move is listed with the number behind it: the creator selling or moving tokens, a heavy creator wallet, holder concentration, early wallets that still hold, the last 15 minutes of buys and sells, activity, distance from the high, buyback and burn, a locked fee split, tax, graduation. A serious warning (creator sold, heavy creator wallet, a whale, snipers, a dead or dumping chart) holds the score at 55. Confidence depends on how many trades and minutes there are to read.

The AI read is written from the same facts only, never from a token's own description, and cannot say buy below 65, at low confidence or with a serious warning.

A score reads what already happened. It is not a promise about what a price will do.

## Launch Intelligence

[`lib/launchintel.mjs`](lib/launchintel.mjs) counts from Montra's live API:

- **Identity**: tokens on Elysium that already use the ticker or the name (exact matches).
- **Opening read**: the same rules applied to the launch settings before the token exists (a held first buy, burn, split, tax, anti-snipe).
- **Elysium now**: launches per hour across the newest 300 against the 24 h average, graduations in the last 24 h and the median time to graduate, and each tax tier's share of launches against its share of graduations.

## Contracts

ZERAVYN re-reads Montra's addresses from the registry rather than trusting a table.

| Montra (Elysium, 99901) | Address |
| --- | --- |
| LaunchpadRegistry | `0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7` |
| LaunchFactory | `0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15` |
| LaunchRouter | `0xc6E9a8E1a99023B67067B8A3605403b8d7B3A157` |
| LaunchLens | `0xb4c202910C40C3A83F6C55683460790AaEc487d4` |
| Hook | `0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC` |

| ZERAVYN (Elysium, 99901) | Address | Source |
| --- | --- | --- |
| ZeravynBurnerFactory (buyback and burn per launch) | `0xA8087060F6c6BD59179738ec4962F2f5C00F08BD` | [verified](https://elysium.kinetiq.xyz/explorer/address/0xA8087060F6c6BD59179738ec4962F2f5C00F08BD) |
| ZeravynLaunchBurner implementation | `0x21093cf45c99c9c370adA17B8e260450e8288ADb` | [verified](https://elysium.kinetiq.xyz/explorer/address/0x21093cf45c99c9c370adA17B8e260450e8288ADb) |
| ZeravynBurner ($ZERAV buyback and burn) | `0x4e994A5Dcd932f9d80F2ee76186936DB43B25a05` | [verified](https://elysium.kinetiq.xyz/explorer/address/0x4e994A5Dcd932f9d80F2ee76186936DB43B25a05) |
| ZeravynHolderShare ($ZERAV holder share) | `0xea16b42a7B9ef4a6b9389e1699B161dDF1886a90` | [verified](https://elysium.kinetiq.xyz/explorer/address/0xea16b42a7B9ef4a6b9389e1699B161dDF1886a90) |

The contracts' source is in [`contracts/src`](contracts/src) (Solidity 0.8.26, optimizer 200 runs, `evm_version` cancun, see `contracts/foundry.toml`) and verified on Elysium's explorer.

| HyperEVM (999) | Address |
| --- | --- |
| Elysium inbox (deposits) | `0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff` |

Live checks of every address above, the factory's launch menu and the latest test run are on [zeravyn.trade/verify](https://zeravyn.trade/verify).

## Run it

Node 22 or newer, no build step, no framework.

```sh
npm ci
node server.mjs            # http://127.0.0.1:9360
```

Optional `.env` next to `server.mjs`:

```sh
PORT=9360
RPC_URL=https://rpc.elysium.kinetiq.xyz   # comma-separated list, tried in order
```

The AI read needs an OpenRouter key (`OPENROUTER_API_KEY`); without one, scores and reasons still work.

| Path | What it is |
| --- | --- |
| `server.mjs` | Static pages plus a JSON API: Montra market data (cached), HYPE price from Hyperliquid, launch terms read from the factory, verified launch records, Hyperintelligence, Launch Intelligence, profiles |
| `lib/intel.mjs` | Hyperintelligence: facts, the fixed scoring rules, the AI read, the live feed |
| `lib/launchintel.mjs` | Launch Intelligence |
| `lib/profiles.mjs` | Wallet profiles, changed only with a signature from that wallet |
| `lib/agents.mjs` | Published agents: pages, signed logs, the agent's token link |
| `lib/brains.mjs` | The AI brains an agent can think with (Claude, GPT, DeepSeek, Gemini, Llama through OpenRouter) |
| `packages/cli/` | The `zeravyn` command line, published on npm |
| `packages/sdk/` | `@zeravyn/sdk`, the API client, published on npm (no dependencies, types included) |
| `public/` | The site and the app: plain HTML, CSS and ES modules. `assets/js/core.js` holds the shell, the wallet connection (EIP-1193 / EIP-6963) and the halftone renderer |
| `public/assets/js/pages/create.js` | The launch wizard: encodes `LaunchFactory.launch` and hands it to the user's wallet |
| `public/assets/js/pages/agent.js` | Agent Trade: the agent wallet and its trading loop, in the browser |
| `public/assets/js/pages/docs-content.js` | Every docs page, the source of truth for what is live |

## Safety

ZERAVYN is experimental software on a young network. You can lose everything you put in, most new tokens lose most of their value, and a launch or a score on ZERAVYN is not an endorsement. ZERAVYN will never ask for a seed phrase or a private key, and admins never DM first. Read the [risk disclosure](https://zeravyn.trade/risk).

## License

[MIT](LICENSE)
