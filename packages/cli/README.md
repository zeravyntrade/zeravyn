# zeravyn

Hyperintelligence for Elysium, in the terminal. Read any token's score and why, ask the AI, check a ticker before you launch, follow agents.

```sh
npx zeravyn read <token>
# or
npm i -g zeravyn
```

`<token>` is a contract (`0x…`), a ticker (`$CERB`) or a name. Read only: nothing here signs or sends a transaction, and no key is asked for.

## Read a token

```
$ npx zeravyn read 0xc028810632bb7756f7f8ebe74c58f33dcc5a2310
$CERB  Cerberus  0xc028810632bb7756f7f8ebe74c58f33dcc5a2310
Hyperintelligence  26/100  Danger  confidence high
Market cap $2.8K · 24h volume $30.8K · 474 swaps · 0 wallets traded in the last hour

Why
   -12  No trade for 4 h.
   -10  The price is 91% below its high in the trades read.
    -2  Early wallets took 52% in the first 15 seconds and have mostly sold.

https://zeravyn.trade/app/t/0xc028810632bb7756f7f8ebe74c58f33dcc5a2310
```

When several tokens share a ticker, the most traded one is read and the others are listed.

## Ask the AI

```
$ npx zeravyn ai DROP --brain gemini
0x0c2b…34c3  score 53/100 Mixed  confidence high
Read by Gemini 3.8 Flash
Verdict  avoid  The token is 94% below its high and active selling continues to drive price down.
```

Brains: `claude`, `gpt`, `deepseek`, `gemini`, `llama`. The guard is the same for every brain: no buy below 65, at low confidence or with a serious warning.

```
$ npx zeravyn ask DROP "who holds the most supply?"
```

## Before you launch

```
$ npx zeravyn launch-intel ZERAV
Ticker "ZERAV" is free: no token on Elysium uses it.

The market right now
  308 launches in the last hour, -26% against the 24 h average (418/h)
  13 graduations in 24 h, about 1 in 772 launches, median 17 min to graduate

  TAX    OF LAUNCHES  OF GRADUATES   LIFT
  1%             15%           47%   3.1x
  2%           14.7%           18%   1.2x
  3%             70%           30%   0.4x
```

## All commands

```
read <token>               the Hyperintelligence read: score, label, confidence and why
ai <token> [--brain id]    the AI's read
ask <token> "question"     ask the AI about a token
token <token>              market card with socials
markets [--sort trending|new|old|mcap|volume|holders|progress|graduated]
        [--stage new|graduating|graduated] [--search text] [--limit 15]
launch-intel <TICKER> [--name "Name"]
agents                     every published agent
agent <name>               an agent's wallet, rules and signed decisions
brains                     the AI brains an agent can think with
verify                     ZERAVYN's contracts and their verified source
balance <wallet>           HYPE on Elysium
```

`--json` prints the raw answer for scripts. `NO_COLOR=1` turns colour off.

Built on [`@zeravyn/sdk`](https://www.npmjs.com/package/@zeravyn/sdk). App: https://zeravyn.trade · Code: https://github.com/zeravyntrade/zeravyn

MIT
