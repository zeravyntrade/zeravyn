/* ZERAVYN docs content. Each page: slug, title, dek, body (HTML with h2[id]).
   Status language matters: the launchpad is live; bundle vaults, the Engine's
   agents and Momentum Funds are in development and not deployed. */

const LIVE = '<span class="status live">Live</span>';
const DEV = '<span class="status dev">In development</span>';

const exampleCards = `
<div class="ex-cards" aria-hidden="true">
  <div class="ex">
    <div class="ex__head"><span class="ex__av">OR</span><div><div class="ex__tk">$ORBIT</div><div class="ex__by">@sundial · Open to all</div></div></div>
    <div class="ex__fill">
      <div class="st"><span>FILLING</span><b>38%</b></div>
      <div class="ex__amt">190 HYPE<small>of 500 HYPE</small></div>
      <div class="ex__bar"><i style="width:38%"></i></div>
      <div class="ex__meta"><span>44 backers</span><span>4d left</span></div>
    </div>
    <div class="ex__act"><span>FULL TARGET REQUIRED</span><button type="button" tabindex="-1">Back</button></div>
    <div class="ex__kv"><div><small>TARGET</small><b>500 HYPE</b></div><div><small>BACKERS</small><b>44</b></div></div>
  </div>
  <div class="ex">
    <div class="ex__head"><span class="ex__av">KE</span><div><div class="ex__tk">$KELP</div><div class="ex__by">@tidepool · Allowlist only</div></div></div>
    <div class="ex__fill">
      <div class="st"><span>FILLING</span><b>81%</b></div>
      <div class="ex__amt">324 HYPE<small>of 400 HYPE</small></div>
      <div class="ex__bar"><i style="width:81%"></i></div>
      <div class="ex__meta"><span>117 backers</span><span class="hot">14h left</span></div>
    </div>
    <div class="ex__act"><span>ALLOWLIST ONLY</span><button type="button" tabindex="-1">Back</button></div>
    <div class="ex__kv"><div><small>TARGET</small><b>400 HYPE</b></div><div><small>BACKERS</small><b>117</b></div></div>
  </div>
</div>
<p class="ex-cap">Example bundles, illustrative only. These are not real raises.</p>`;

export const GROUPS = [
  {
    label: "Introduction",
    pages: [
      {
        slug: "",
        title: "What ZERAVYN is",
        dek: "The intelligence layer of Elysium: an AI that reads every launch, an agent that trades it, a launchpad that reads before you sign.",
        body: `
<p>ZERAVYN is the intelligence layer of Elysium, the Hyperliquid L2. <a href="/docs/hyperintelligence">Hyperintelligence</a> is the brain: it reads every HYPE-paired launch the moment it trades and scores it with the reason behind every point. <a href="/docs/agent-trade">Agents</a> act on it: an agent wallet you control trades by your rules, and <a href="/docs/launch-your-agent">any agent can be published and launched as a token</a> with its own live page. <a href="/docs/launch-intelligence">Launch Intelligence</a> checks every launch against live data beside the launch form, before you sign.</p>
<p>Underneath, ZERAVYN is a token launch platform with two parts. The <a href="/docs/launchpad">launchpad</a> ${LIVE} lets anyone launch a token from their own wallet in one transaction. <a href="/docs/bundles">Bundles</a> ${DEV} let a community fund a token's opening position together, lock that capital in vaults, and hand it to market-making agents that trade within fixed limits for the life of the token.</p>
<p>The winged mark comes from the idea behind it: lift a launch out of the trenches and keep it rising. Launches usually spend their energy in the first hour. ZERAVYN is built so the opening capital keeps working long after that.</p>
<h2 id="opening">Turning the opening buy into a foundation</h2>
<p>Most launches open with a burst of buying from the team and a handful of fast wallets, who then sell into everyone who arrives later. The opening position becomes the largest source of selling pressure the token will ever face.</p>
<p>A bundle reverses that. Backers pool funds before launch, the pooled funds buy the opening position, and the tokens bought go into vaults that have no withdrawal function. Instead of selling the supply, agents use it to provide liquidity and trade inside hourly caps. Backers do not receive tokens to dump; they receive a share of the token's creator fees for as long as it trades.</p>
<h2 id="status">What is live and what is not</h2>
<table>
  <thead><tr><th>Part</th><th>Status</th><th>What you can do today</th></tr></thead>
  <tbody>
    <tr><td>Launchpad</td><td>${LIVE}</td><td>Launch a token on Elysium through Montra, from your own wallet, at <a href="/launch">/launch</a>.</td></tr>
    <tr><td>Bundles and vaults</td><td>${DEV}</td><td>Draft a bundle at <a href="/bundles/new">/bundles/new</a>. Funding and deployment open when the vault contracts are deployed and published.</td></tr>
    <tr><td>The Engine (agents)</td><td>${DEV}</td><td>Read how the agents are designed to trade in <a href="/docs/engine">The Engine</a>.</td></tr>
    <tr><td>Momentum Funds</td><td>${DEV}</td><td>Nothing yet. They will let people hold a share of many bundles at once.</td></tr>
  </tbody>
</table>
<p>ZERAVYN will not describe a part as running before its contracts are on chain and their addresses are listed in <a href="/docs/contracts">Contracts</a>.</p>
<h2 id="start">Where to start</h2>
<ul>
  <li><b>Launching a token now:</b> read <a href="/docs/launching">Launching a token</a>, then open <a href="/launch">the launchpad</a>.</li>
  <li><b>Backing launches:</b> read <a href="/docs/bundles">What a bundle is</a> and <a href="/docs/fees">Fees</a>.</li>
  <li><b>Trading tokens:</b> start with <a href="/docs/for/traders">If you trade</a> and <a href="/docs/mcap">Market cap and FDV</a>.</li>
  <li><b>New to Elysium:</b> see <a href="/docs/elysium">Elysium</a> and <a href="/docs/bridging">Moving HYPE to Elysium</a>.</li>
</ul>
<p>Unfamiliar terms are collected in the <a href="/docs/glossary">glossary</a>. Before you put money in, read <a href="/docs/risks">What can go wrong</a>.</p>`,
      },
      {
        slug: "why",
        title: "Why the opening bundle matters",
        dek: "The first minutes decide who owns a token, and who sells it.",
        body: `
<p>A token's supply is distributed in its first minutes. Whoever buys in that window holds a large share at the lowest prices, and what they do next shapes the chart for weeks.</p>
<h2 id="problem">The usual pattern</h2>
<p>On an open launchpad the opening buys come from three places: the creator's own first buy, a set of wallets the creator controls, and automated buyers watching for new pools. All three are positioned to sell. As soon as real buyers arrive, that early supply meets them as selling, and the price falls in a shape traders recognise immediately.</p>
<ul>
  <li>The early supply is concentrated, so a few wallets can move the price.</li>
  <li>Its owners paid very little, so almost any price is a profit.</li>
  <li>Nothing stops them selling all at once.</li>
</ul>
<h2 id="different">What a bundle changes</h2>
<p>A bundle keeps the useful part, a deep opening position bought at launch prices, and removes the incentive to dump it.</p>
<ul>
  <li><b>The supply is locked.</b> Tokens bought with bundle capital sit in vaults with no withdrawal path for backers, the creator or ZERAVYN.</li>
  <li><b>Selling is capped.</b> Agents can only trade within hourly limits, so the bundle can never be unloaded in a single move.</li>
  <li><b>Backers are paid in fees.</b> Their return comes from the token's trading activity, which aligns them with a token that keeps trading rather than one that spikes.</li>
</ul>
<h2 id="limits">What it cannot do</h2>
<p>A well-run opening does not create demand. If nobody wants to hold or trade a token, locked capital and careful agents will not change that. A bundle removes one specific failure, the opening dump; it does not guarantee success.</p>`,
      },
    ],
  },
  {
    label: "Who it's for",
    pages: [
      {
        slug: "for/traders",
        title: "If you trade",
        dek: "What to look at before you buy a token launched through ZERAVYN.",
        body: `
<p>Every token launched through ZERAVYN trades in a standard Montra pool on Elysium. You can buy and sell it on Montra or through any router that supports Uniswap v4 pools. ZERAVYN does not run its own exchange.</p>
<h2 id="read">Reading a token</h2>
<ul>
  <li><b>Market cap and volume</b> tell you size and activity. See <a href="/docs/mcap">Market cap and FDV</a>.</li>
  <li><b>Heat</b> summarises how actively it is trading right now. See <a href="/docs/heat">Heat</a>.</li>
  <li><b>Fee tier</b> is the total tax on every buy and sell, between 1% and 10%. It is set at launch and can only be lowered afterwards.</li>
  <li><b>Fee recipient</b> shows where creator fees go: the creator, another wallet, a split, or the token's holders.</li>
</ul>
<h2 id="antisnipe">Anti-snipe windows</h2>
<p>Some launches open with an anti-snipe window. During it the buy fee starts at 99% and falls in a straight line to the normal tier over the chosen period, between five seconds and thirty minutes. Buying in the first seconds of such a launch costs almost everything you send. Check the window before you buy a brand-new token.</p>
<h2 id="bundled">Bundled tokens</h2>
<p>When bundles go live, a bundled token's opening supply will sit in vaults rather than in team wallets. You will be able to see how much the vaults hold and the hourly limits they trade under. Until then, every token you see on ZERAVYN was launched directly through the launchpad and has no vault behind it.</p>`,
      },
      {
        slug: "for/backers",
        title: "If you back a bundle",
        dek: "What you put in, what you get back, and what you give up.",
        body: `
<div class="callout warn"><p><b>Bundles are in development.</b> Funding opens when the vault contracts are deployed and listed in <a href="/docs/contracts">Contracts</a>. This page describes how backing is designed to work.</p></div>
<h2 id="what">What backing means</h2>
<p>You send HYPE to a bundle before its token launches. If the bundle reaches its target and launches, your HYPE becomes part of the opening position held by the vaults, and you hold a claim on the bundle's share of creator fees in proportion to what you put in.</p>
<h2 id="return">How you are paid</h2>
<ul>
  <li>Fees are paid in HYPE and start accruing from the launch block.</li>
  <li>By default 80% of the token's creator fees go to the bundle's claims and 20% to ZERAVYN. A team share, if the creator set one, comes out of the 80%.</li>
  <li>You can collect whenever you like from the bundle's page.</li>
</ul>
<h2 id="giveup">What you give up</h2>
<p>Your contribution cannot be withdrawn after launch. It is the agents' trading capital, and the vaults have no withdrawal function. A claim is not a token and cannot be sold back for your HYPE. If you want exposure to the token's price, buy the token.</p>
<h2 id="refund">When you get it all back</h2>
<p>If the bundle misses its target by the deadline, is not launched in time after reaching it, or is withdrawn by its creator before launch, every backer can claim a full refund. No fee is taken before launch.</p>`,
      },
      {
        slug: "for/launchers",
        title: "If you launch a token",
        dek: "Two routes: launch directly today, or raise a bundle when vaults go live.",
        body: `
<h2 id="direct">Launch directly ${LIVE}</h2>
<p>The <a href="/launch">launchpad</a> launches your token through Montra in one transaction signed by your own wallet. You choose the name, ticker, artwork, links, fee tier, anti-snipe window, an optional first buy and where creator fees go. The token and its pool exist the moment the transaction confirms. Step-by-step: <a href="/docs/launching">Launching a token</a>.</p>
<h2 id="bundle">Raise a bundle ${DEV}</h2>
<p>With a bundle, your community funds the opening position instead of you. You set a target in HYPE, a funding deadline, whether it is open to everyone or an allowlist, and an optional team share. When the target is met the token launches with that capital locked in vaults and managed by the Engine.</p>
<ul>
  <li>You do not need to fund the opening yourself.</li>
  <li>The opening supply cannot be dumped by anyone, including you.</li>
  <li>Your share comes from fees, through the team share you set.</li>
</ul>
<h2 id="choose">Which to choose</h2>
<p>If you want to launch now and keep full control of fees, launch directly. If you have a community willing to commit capital and you want the opening to be credibly locked, prepare a bundle draft and launch it once vaults are deployed.</p>`,
      },
      {
        slug: "for/communities",
        title: "If you run a community",
        dek: "Using bundles to turn a group's support into a token's foundation.",
        body: `
<p>Communities, collectives and projects that already have an audience are the natural creators of bundles. The bundle lets members commit together, on equal terms, before anything trades.</p>
<h2 id="terms">Equal terms for every backer</h2>
<p>There is no price curve inside a bundle. Two members who put in the same amount hold the same claim, whether they joined on the first day or the last. Nobody gets a better entry by being faster.</p>
<h2 id="allowlist">Allowlists</h2>
<p>A bundle can be open to all or limited to an allowlist with a fixed allowance per wallet. Allowances are written when the bundle is created and cannot be changed later, so members can verify the terms before they commit.</p>
<h2 id="tools">What ZERAVYN provides</h2>
<ul>
  <li>A public bundle page showing the target, progress, backers and deadline.</li>
  <li>Fee distribution to every claim without manual payouts.</li>
  <li>A launch that uses the community's funds exactly as configured, with no discretionary step in between.</li>
</ul>
<p>Bundles are ${DEV}. You can prepare the identity and terms now at <a href="/bundles/new">/bundles/new</a>.</p>`,
      },
    ],
  },
  {
    label: "Core concepts",
    pages: [
      {
        slug: "bundles",
        title: "What a bundle is",
        dek: "Pooled funding for one launch, locked capital, and a claim on fees.",
        body: `
<div class="callout warn"><p><b>In development.</b> Bundle vault contracts are not deployed yet. This page describes the design that funding and deployment will follow.</p></div>
<p>A bundle pools HYPE from many backers to launch a single token. The pooled HYPE buys the token's opening position at launch, and both the tokens and any unspent HYPE stay in the bundle's vaults as the agents' trading capital. In return, backers share the token's creator fees.</p>
<h2 id="funding">Funding</h2>
<p>Every bundle has a target in HYPE, a funding deadline and an access mode: open to all, or allowlist only. Contributions are recorded one for one as claims. A bundle may accept slightly more than its target so the last contribution does not have to land exactly on it, and every bundle has a hard cap it can never exceed.</p>
<p>While a bundle is raising, contributions cannot be pulled out. They come back only through a refund if the bundle does not launch.</p>
${exampleCards}
<h2 id="launch">Launch</h2>
<p>Once the target is met, the creator launches the bundle. The token's name, ticker, artwork, fee tier and launch settings were fixed when the bundle was created, so the launch cannot change them. At launch ZERAVYN's one-time fee of 5% of the raise is taken, and the rest buys the opening position in the token's Montra pool for the vaults.</p>
<h2 id="refunds">Refunds</h2>
<p>A backer can reclaim their full contribution if:</p>
<ul>
  <li>the target was not reached by the funding deadline;</li>
  <li>the target was reached but the bundle was not launched before its launch deadline;</li>
  <li>the creator withdrew the bundle before launch.</li>
</ul>
<p>Refunds are complete because no fee is taken before launch. Each backer claims their own refund and pays that transaction's gas. After launch there is no refund.</p>
<h2 id="stages">From funding to live</h2>
<table>
  <thead><tr><th>Stage</th><th>What happens</th></tr></thead>
  <tbody>
    <tr><td>Draft</td><td>The creator sets identity and terms. Nothing is on chain yet.</td></tr>
    <tr><td>Funding</td><td>Backers contribute HYPE until the target is met or the deadline passes.</td></tr>
    <tr><td>Funded</td><td>The target is met. The bundle waits for launch, which must happen before the launch deadline.</td></tr>
    <tr><td>Live</td><td>The token is launched, the opening position sits in the vaults, the agents begin trading and fees start accruing to claims.</td></tr>
    <tr><td>Refunding</td><td>The bundle did not launch. Every backer can claim back their full contribution.</td></tr>
  </tbody>
</table>
<p>How fees are split is covered in <a href="/docs/fees">Fees</a>; how the vault capital is traded is covered in <a href="/docs/engine">The Engine</a>.</p>`,
      },
      {
        slug: "curve",
        title: "The curve",
        dek: "How price moves in a Montra pool, and what the landing-page calculator assumes.",
        body: `
<p>There is no bonding curve that later migrates to an exchange. A Montra launch opens a Uniswap v4 pool immediately and places the token's entire supply, 1,000,000,000 tokens, into it as one locked liquidity position starting at the opening price and extending upward. Every trade, from the first to the last, happens in that pool.</p>
<h2 id="shape">The shape of the price</h2>
<p>Because the whole supply sits on one side of a single position, buying behaves very much like a constant-product pool with a small amount of virtual quote liquidity, called <code>Q0</code>. For the standard HYPE rows, Q0 is about <b>42.4 HYPE</b>. That figure is not money anyone deposited; it is the depth implied by the opening price and the position's liquidity.</p>
<p>If buyers take a fraction <code>f</code> of the supply out of the pool:</p>
<div class="formula">cost to buy f of supply  ≈  Q0 · f / (1 − f)<br>price afterwards         ≈  Q0 / (T0 · (1 − f)²)<br>FDV afterwards           ≈  Q0 / (1 − f)²</div>
<p>where <code>T0</code> is the total supply. The opening FDV is therefore about Q0 itself. These figures are before fees; the pool's fee tier adds its percentage on top of each buy.</p>
<h2 id="example">A worked example</h2>
<table>
  <thead><tr><th>Supply bought (f)</th><th>Cost before fees</th><th>FDV afterwards</th></tr></thead>
  <tbody>
    <tr><td>10%</td><td>≈ 4.7 HYPE</td><td>≈ 52.3 HYPE</td></tr>
    <tr><td>20%</td><td>≈ 10.6 HYPE</td><td>≈ 66.3 HYPE</td></tr>
    <tr><td>50%</td><td>≈ 42.4 HYPE</td><td>≈ 169.6 HYPE</td></tr>
    <tr><td>75%</td><td>≈ 127.2 HYPE</td><td>≈ 678.4 HYPE</td></tr>
  </tbody>
</table>
<h2 id="graduation">Graduation</h2>
<p>On Montra, graduation is a price line, not a migration. A token graduates when its price reaches 16.8 times the opening price. In the approximation above that happens when roughly three quarters of the supply has left the pool. Nothing moves when it happens; the pool simply keeps trading.</p>
<h2 id="calculator">The landing-page calculator</h2>
<p>The "Create your perfect market" calculator on the home page uses exactly these formulas with Q0 = 42.4 HYPE and the live HYPE price from Hyperliquid. It is an approximation: the real pool is a concentrated position, the fee tier applies on every buy, and other buyers may trade in the same block. Use it to understand the shape, not to quote an exact cost.</p>`,
      },
      {
        slug: "fees",
        title: "Fees",
        dek: "What is charged, by whom, and where it goes.",
        body: `
<h2 id="zerav">$ZERAV's own fee ${LIVE}</h2>
<p>$ZERAV trades on Montra's 3% tier: Montra keeps 0.4% of every buy and sell, and the 2.6% creator fee is divided by Montra's FeeSplitter contract on shares fixed at launch, which nobody can change afterwards, the team included.</p>
<table><thead><tr><th>Share of the creator fee</th><th>Of every trade</th><th>Goes to</th></tr></thead><tbody>
<tr><td>40%</td><td>1.04%</td><td>Operations and team: a team wallet for salaries and running costs</td></tr>
<tr><td>40%</td><td>1.04%</td><td>Promotion: a team wallet for listings, DEX and marketing</td></tr>
<tr><td>15%</td><td>0.39%</td><td>ZeravynHolderShare: HYPE to holders worth $25+, every hour</td></tr>
<tr><td>5%</td><td>0.13%</td><td>ZeravynBurner: buys $ZERAV and burns it, every hour</td></tr>
</tbody></table>
<p>The holder contract pays wallets worth at least $25 of $ZERAV at that hourly check and the one before, in proportion to their balance read on chain at payout, straight into the wallet. The burner buys in $ZERAV's own pool, capped per run, and burns everything it buys in the same transaction. Neither contract has a withdrawal function, and both run at most once an hour. Live numbers, every burn and every holder round: <a href="/fees">zeravyn.trade/fees</a>.</p>

<h2 id="launchpad">Direct launches ${LIVE}</h2>
<p>A direct launch from the ZERAVYN launchpad goes straight to Montra's factory from your wallet. ZERAVYN adds no fee of its own to a direct launch today. You pay:</p>
<ul>
  <li><b>Gas</b> in HYPE on Elysium, usually a small fraction of a cent at current base fees.</li>
  <li><b>Montra's launch fee</b>, which is zero today. The launchpad reads it from the factory before every launch and shows it in the final step.</li>
  <li><b>Your first buy</b>, if you choose to make one, priced by the pool like any other buy.</li>
</ul>
<h2 id="trading">Trading fees on every token</h2>
<p>Every Montra pool charges a total fee on each buy and sell, chosen at launch from 1%, 2%, 3%, 5% or 10%. Montra keeps 0.4% of every trade. The remainder is the creator fee and goes to the fee recipient set at launch.</p>
<table>
  <thead><tr><th>Tier</th><th>Montra's share</th><th>Creator fee</th></tr></thead>
  <tbody>
    <tr><td>1%</td><td>0.4%</td><td>0.6%</td></tr>
    <tr><td>2%</td><td>0.4%</td><td>1.6%</td></tr>
    <tr><td>3%</td><td>0.4%</td><td>2.6%</td></tr>
    <tr><td>5%</td><td>0.4%</td><td>4.6%</td></tr>
    <tr><td>10%</td><td>0.4%</td><td>9.6%</td></tr>
  </tbody>
</table>
<p>The tier can be lowered after launch but never raised.</p>
<h2 id="bundles">Bundle fees ${DEV}</h2>
<ul>
  <li><b>Raise fee:</b> 5% of the amount raised, taken once at launch. Nothing is taken if a bundle refunds.</li>
  <li><b>Creator fee split:</b> the bundle receives the token's creator fees. By default 80% is shared across backers' claims and 20% goes to ZERAVYN.</li>
  <li><b>Team share:</b> a creator may reserve a team share. It is a claim alongside the backers and comes out of the 80%, not out of ZERAVYN's part.</li>
</ul>
<p>Fees are paid in HYPE. Claims accrue from the launch block and can be collected at any time.</p>`,
      },
    ],
  },
  {
    label: "Hyperintelligence",
    pages: [
      {
        slug: "hyperintelligence",
        title: "Hyperintelligence",
        dek: "How ZERAVYN reads a token: the data, the score, the AI read, and what none of it can tell you.",
        body: `
<p>Hyperintelligence reads any HYPE-paired token on Elysium from live data and gives it a score out of 100 with the reasons behind every point. It runs on every token page, on the <a href="/agent">Intel feed</a> for new and trending launches, and inside <a href="/docs/agent-trade">Agent Trade</a>.</p>
<h2 id="data">What it reads</h2>
<ul>
  <li><b>Montra's API</b>: the token card (price, market cap, volume, traders in the last hour, holders, tax, graduation), the holder list with each wallet's share, and the latest trades (up to 600).</li>
  <li><b>ZERAVYN's own records</b>: whether the token launched here, and its buyback and burn contract if it has one.</li>
</ul>
<p>Nothing is estimated. If a source does not answer, that part of the read is left out and the card says what was not read.</p>
<h2 id="score">How the score is built</h2>
<p>Every token starts at 50. Fixed rules move it up or down, and each move is listed with the number behind it:</p>
<table>
  <thead><tr><th>What it checks</th><th>Moves the score</th></tr></thead>
  <tbody>
    <tr><td>The creator sold, or moved out, what they bought</td><td>−4 to −22 (from a little to half or more); +6 if they bought at least 0.1% and still hold it</td></tr>
    <tr><td>The creator holds more than 7% or 15% of supply</td><td>−6 or −14</td></tr>
    <tr><td>The top 10 wallets hold more than 35% or 55%; or under 22% across 30+ holders</td><td>−6 or −14; +8</td></tr>
    <tr><td>One wallet (not the creator) holds more than 12%</td><td>−8</td></tr>
    <tr><td>Wallets that bought in the first 15 seconds still hold more than 8%</td><td>−10 (only when every trade was read)</td></tr>
    <tr><td>The last 15 minutes: buyers lead (62%+ of the HYPE, 4+ wallets) or sellers lead</td><td>+10 or −10</td></tr>
    <tr><td>Wallets trading in the last hour: 12+ or 40+</td><td>+4 or +8</td></tr>
    <tr><td>No trade for 20 minutes, or for an hour</td><td>−5 or −12</td></tr>
    <tr><td>Holders: 50+ or 150+; under 10 after 30 minutes</td><td>+3 or +6; −5</td></tr>
    <tr><td>The price is 35% or 60% below its high in the trades read</td><td>−5 or −10</td></tr>
    <tr><td>Up 50%+ in the last hour and close to its high</td><td>+4</td></tr>
    <tr><td>Buyback and burn by contract; creator fee in a locked split</td><td>+5; +2</td></tr>
    <tr><td>A tax of 10% or more; over 30% of liquidity outside Montra's pool</td><td>−8; −4</td></tr>
    <tr><td>Crossed the graduation line, or halfway there</td><td>+4 or +2</td></tr>
  </tbody>
</table>
<p>Labels: <b>Strong</b> 75+, <b>Good</b> 60+, <b>Mixed</b> 45+, <b>Risky</b> 30+, <b>Danger</b> below 30. A serious warning (creator sold, creator holds a lot, concentrated supply, snipers holding, trading gone quiet, price far below its high) holds the score at 55 at most, whatever else looks fine.</p>
<p><b>Confidence</b> says how much trading the read stands on: low under 15 trades or 3 minutes, medium under 80 trades or 20 minutes, high after that. A young token's read changes fast.</p>
<h2 id="ai">The AI read</h2>
<p>An AI model (through OpenRouter) writes two or three sentences from the same facts, and a signal: buy, watch or avoid. It sees only the facts above, never the token's description, and token names are treated as data. It cannot say buy below a score of 65, at low confidence, or with a serious warning: the server turns that into watch. You can also ask it questions about a token from its card.</p>
<h2 id="limits">What it cannot tell you</h2>
<p>A score reads what already happened. It cannot see a creator's other wallets, a coordinated group, or what the next buyer will do. A high score is not a promise that a price will rise.</p>`,
      },
      {
        slug: "agent-trade",
        title: "Agent Trade",
        dek: "An agent wallet you control, trading new launches by your rules from your own browser.",
        body: `
<p><a href="/agent">Agent Trade</a> gives you a wallet that trades for you. It buys tokens that meet your Hyperintelligence rules and sells them at your take profit, stop loss or time limit.</p>
<h2 id="wallet">The agent wallet</h2>
<ul>
  <li>Your own wallet signs a fixed message (free, no transaction). The agent's key is made from that signature, in your browser.</li>
  <li>The key is never stored and never sent anywhere, to ZERAVYN or anyone else. It lives in the tab while the page is open. Signing the same message again rebuilds the same agent on any device.</li>
  <li>The first time, your wallet signs twice to prove it signs the same way every time; otherwise the agent could not be rebuilt.</li>
  <li>Anyone who has that signature controls the agent wallet, so sign it only on zeravyn.trade, and fund the agent only with what you are ready to let it trade.</li>
</ul>
<h2 id="rules">Your rules</h2>
<ul>
  <li><b>HYPE per buy</b>, <b>open positions at most</b> and <b>HYPE per day at most</b> (UTC days).</li>
  <li><b>Minimum score</b> and <b>confidence</b>, and <b>only tokens younger than</b> a number of minutes. Tokens with a serious warning are never bought.</li>
  <li><b>Take profit</b> and <b>stop loss</b>, counted from what a position sells for right after its buy, so the buy and sell tax alone never trigger them. <b>Sell after</b> a number of hours.</li>
  <li><b>AI brain</b>: the model that writes the AI read before each buy, chosen from Claude Haiku 5.5 (Anthropic), GPT-6 Luna (OpenAI), DeepSeek V4.1 Flash, Gemini 3.8 Flash (Google) and Llama 4 Maverick (Meta). ZERAVYN pays for it, inside the site's daily AI budget. The score and the safety rules are the same for every brain.</li>
  <li><b>Ask the AI brain before every buy</b>: the agent buys only when its brain's read says buy. If the day's AI budget runs out, the verdict follows the score alone, and the log says so.</li>
  <li><b>Sell when a serious warning appears</b> on a token it holds.</li>
</ul>
<h2 id="loop">How it trades</h2>
<p>While the page is open, every 12 seconds the agent checks each position (sell if a rule says so), then, if it has room and HYPE, takes the best token on the Intel feed that meets your rules. Before it spends anything it reads the token again, because the feed can be minutes old. A token that fails is skipped for a while. It always keeps 0.01 HYPE for gas, and it never buys its own token. Every buy, approval and sell is a transaction from the agent wallet through Montra's router, linked in Activity.</p>
<p>An agent runs in one tab at a time: another tab of the same agent cannot start it or trade beside it, and follows its positions instead. Switching your wallet app to another account does not stop a running agent, since its key lives in the tab; stopping it while another account is connected locks it.</p>
<h2 id="app">In the app</h2>
<p>The ZERAVYN app (<a href="/app">zeravyn.trade/app</a>) puts everything on one deck: your wallet's value, live markets in three columns (New pairs, Trending, Graduation) with a quick-buy amount, the best Hyperintelligence reads, the launchpad and your agent. Every token row opens its trade page inside the app; the quick-buy chip opens it with that amount of HYPE filled in, and you still confirm in your wallet. Search any token by name, ticker or contract from the bar at the top, or press <code>/</code>.</p>
<p>After you connect, you can set a profile: a name, a picture and a one-line bio. Saving asks your wallet to sign a message (free, no transaction), so only your wallet can change your profile. You can also link your X account: post a short text with a code from that account, paste the post's link and sign. ZERAVYN reads the post back, and a verified @handle then shows next to your wallet, on your agent's page and in the agents list. One X account verifies one wallet; a handle without the mark is not verified. Names that could pass for the ZERAVYN team are refused, except on the team's own wallets, which carry an Official mark next to the name.</p>
<h2 id="telegram">From Telegram</h2>
<p>The ZERAVYN bot (<a href="https://t.me/zeravAgent_bot">@zeravAgent_bot</a>) trades the same way, in a private chat. Paste a contract address, or send <code>/buy</code> with a contract or ticker and an amount, or <code>/sell</code> with a share (25, 50, 75 or 100%). You get the token's Hyperintelligence read, a live quote from Montra's router, and a button that opens the token's page in MetaMask with the side and amount filled in. You check it and sign in your own wallet. <code>/wallet</code> links your wallet's public address so the bot can show your balances (<code>/positions</code>) and sell exact shares; it is read-only. The bot never holds, asks for or needs a key, and it warns you if you paste one.</p>
<h2 id="out">Getting out</h2>
<p>Stop the agent any time; positions stay in the agent wallet. Sell one position or all of them, send a token to your own wallet, or withdraw the HYPE to your wallet. The agent trades only while the page is open: close the tab and it stops.</p>
<div class="callout warn"><p>New tokens can fall to zero within minutes. The agent follows your rules; it cannot know the future. Fund it only with HYPE you are ready to lose.</p></div>`,
      },
      {
        slug: "launch-your-agent",
        title: "Launch your agent",
        dek: "Publish your agent with a live public page, then launch its token: the page is the token's website and the creator fee is the agent's capital.",
        body: `
<p>An agent you run in <a href="/app/agent#agent">Agent Trade</a> can be published. It gets a name, a picture, a one-line persona and a public page at <code>zeravyn.trade/a/&lt;name&gt;</code>. Then it can have its own token, launched through the launchpad in one transaction. Every published agent is listed on <a href="/app/agents">Agents</a>.</p>
<h2 id="publish">Publishing</h2>
<ul>
  <li>Unlock your agent, fill in the name, ticker, persona and picture under <b>Publish your agent</b>, and press Publish.</li>
  <li>Your wallet signs the text (free, no transaction), and the agent wallet signs the same text. The server keeps the page only when both signatures check out, so nobody can publish a page for someone else's agent.</li>
  <li>The agent's rules are published with it, exactly as they are set, including its AI brain: the page says which model it thinks with.</li>
</ul>
<h2 id="page">The agent's page</h2>
<ul>
  <li><b>Its wallet</b>: the HYPE it holds and its open positions, read live from Elysium and Montra.</li>
  <li><b>Its trades</b>: Montra's record of the agent wallet's latest trades, each joined with the read behind it.</li>
  <li><b>Its mind</b>: every decision the agent logs while it runs (the Hyperintelligence score, the strongest reasons, the AI's verdict when the AI check is on, every buy, sell and skip). The agent wallet signs each batch before it is sent, and the server keeps only what verifies.</li>
  <li><b>Profit and loss</b>: HYPE in and out of each token, plus the value of what is still held.</li>
  <li><b>Its strategy and its code</b>: the published rules, and links to the scoring rules and the trading loop on GitHub.</li>
</ul>
<h2 id="token">Its token</h2>
<p><b>Launch its token</b> opens the launchpad with the agent's name, ticker, picture and persona filled in. The token's website is set to the agent's page and its creator fee to the agent wallet. You review every field, see the Launch Intelligence read, and sign the launch yourself. Once Montra shows your wallet or the agent wallet as the creator, the token appears on the agent's page.</p>
<p>The launch is recorded with its transaction receipt, and the token links itself to the agent's page right away when the receipt shows the owner or the agent wallet as its creator and the ticker matches.</p>
<p>While the agent runs, it collects its share of the creator fee every ten minutes once at least 0.002 HYPE is waiting, and trades with it like any other HYPE in its wallet. With buyback and burn on, the fee goes to a split locked at launch (for example 61.54% the agent, 38.46% the token's burn contract): the agent moves the fee from Montra into the split and takes its own share, and the burn contract takes the rest.</p>
<p>ZERAVYN's own first agents run this way: <a href="/a/vaelyn">VAELYN</a>, thinking with Claude, and <a href="/a/noxael">NOXAEL</a>, thinking with DeepSeek. Their launches, fee collections and burns are listed with their transactions on <a href="/verify">/verify</a>.</p>
<h2 id="limits">What it cannot do yet</h2>
<p>An agent trades only while its owner's page is open, in that browser. Agents that trade around the clock without anyone holding their keys need a vault contract per agent; that is <a href="/roadmap">on the roadmap</a> as Agent Vault, and nothing of it is deployed yet. An agent's token is a token like any other: it can fall to zero, and an agent's past trades say nothing certain about its next ones.</p>`,
      },
      {
        slug: "launch-intelligence",
        title: "Launch Intelligence",
        dek: "A pre-flight read of your launch from live Elysium data, beside the form, before you sign.",
        body: `
<p>Launch Intelligence sits beside the <a href="/app/launch">launch form</a> and reads your launch while you set it up. It answers three questions from live data: is the name already taken, what will Hyperintelligence make of these settings, and what is Elysium doing right now.</p>
<h2 id="identity">Identity</h2>
<p>Your ticker and your name are searched on Montra as you type. If tokens on Elysium already use the same ticker or name, it says how many and shows the largest, with their market cap and age. Traders who search a ticker see every token that uses it, so a ticker of your own is easier to find.</p>
<h2 id="opening">Opening read</h2>
<p>The same fixed rules that score every token on Elysium, applied to your settings before the token exists:</p>
<ul>
  <li><b>First buy.</b> A creator who bought at least 0.1% of supply and still holds it reads +6. Over 7% of supply in the creator's wallet reads -6, over 15% reads -14 and holds the score at 55. The panel shows how much HYPE buys 0.1%, 7% and 15% at your tier, from the pool's opening price.</li>
  <li><b>Tax.</b> A 10% tax reads -8.</li>
  <li><b>Buyback and burn</b> reads +5, a <b>creator-fee split</b> locked at launch +2.</li>
  <li><b>Anti-snipe.</b> If wallets that bought in the first 15 seconds still hold over 8%, the read is -10 with a serious warning. Nobody but the creator in the first 15 seconds reads +4. An anti-snipe window makes those first seconds cost up to 99%.</li>
</ul>
<p>The total is what your settings add. Everything else in a read (holders, flow, activity) comes from trading once the token is live.</p>
<h2 id="market">Elysium now</h2>
<ul>
  <li><b>Launch pace</b>: launches per hour across the newest 300, against the 24-hour average.</li>
  <li><b>Graduations</b>: how many tokens crossed the graduation line in the last 24 hours, how that compares with the number launched, and the median time the last 100 took.</li>
  <li><b>Tax tiers</b>: each tier's share of the newest 300 launches against its share of the last 100 graduations. A tier with a bigger share of graduations than of launches is marked up.</li>
</ul>
<p>The market numbers are counted from Montra's API and refreshed every ten minutes; the ticker search every minute.</p>
<h2 id="limits">What it cannot tell you</h2>
<p>Every number here counts what already happened. A tier that graduated more often last week is not a promise for your token, and nothing in this panel can say how a launch will trade. It is there so you sign with the facts in front of you.</p>`,
      },
      {
        slug: "sdk",
        title: "SDK & CLI",
        dek: "Hyperintelligence from your own code or your terminal: two packages on npm, read only, no key.",
        body: `
<p>Everything the app reads is public, and two packages on npm read it for you. Both are read only: nothing in them signs or sends a transaction, and no key or account is needed.</p>
<ul>
  <li><a href="https://www.npmjs.com/package/zeravyn" target="_blank" rel="noopener"><b>zeravyn</b></a>: the command line. <code>npx zeravyn read &lt;token&gt;</code>.</li>
  <li><a href="https://www.npmjs.com/package/@zeravyn/sdk" target="_blank" rel="noopener"><b>@zeravyn/sdk</b></a>: the same reads from JavaScript or TypeScript, in Node 18+, the browser, Deno or Bun. No dependencies, types included.</li>
</ul>
<p>The source of both is in <a href="https://github.com/zeravyntrade/zeravyn/tree/main/packages" target="_blank" rel="noopener">packages/ on GitHub</a>.</p>
<h2 id="cli">In the terminal</h2>
<pre><code>npx zeravyn read 0xc028810632bb7756f7f8ebe74c58f33dcc5a2310
npx zeravyn ai DROP --brain deepseek
npx zeravyn ask DROP "who holds the most supply?"
npx zeravyn launch-intel ZERAV
npx zeravyn markets --sort new --limit 10
npx zeravyn agent vaelyn</code></pre>
<p>A token is a contract, a ticker or a name; when several tokens share a ticker the most traded one is read and the others are listed. <code>--json</code> prints the raw answer for scripts.</p>
<table>
  <tr><th>Command</th><th>What it reads</th></tr>
  <tr><td><code>read &lt;token&gt;</code></td><td>The Hyperintelligence read: score, label, confidence and every reason with its points</td></tr>
  <tr><td><code>ai &lt;token&gt; [--brain id]</code></td><td>The AI's read, written by the brain you pick: claude, gpt, deepseek, gemini or llama</td></tr>
  <tr><td><code>ask &lt;token&gt; "question"</code></td><td>A question about a token, answered from its facts</td></tr>
  <tr><td><code>token &lt;token&gt;</code></td><td>The market card with its socials</td></tr>
  <tr><td><code>markets</code></td><td>Every token on Elysium, by trending, new, volume, holders, progress or graduated</td></tr>
  <tr><td><code>launch-intel &lt;TICKER&gt;</code></td><td>The <a href="/docs/launch-intelligence">pre-flight read</a>: ticker taken or free, launch pace, graduations, tax tiers</td></tr>
  <tr><td><code>agents</code>, <code>agent &lt;name&gt;</code></td><td>Published agents: wallet, rules, brain and the decision log signed by the agent wallet</td></tr>
  <tr><td><code>verify</code></td><td>ZERAVYN's contracts and whether the explorer shows their source as verified</td></tr>
  <tr><td><code>balance &lt;wallet&gt;</code></td><td>HYPE on Elysium</td></tr>
</table>
<h2 id="sdk">In code</h2>
<pre><code>npm i @zeravyn/sdk

import { zeravyn } from "@zeravyn/sdk";

const r = await zeravyn.read("0xc028810632bb7756f7f8ebe74c58f33dcc5a2310");
r.score;      // 0 to 100
r.label;      // Strong, Good, Mixed, Risky or Danger
r.reasons;    // [{ d: -12, tone: "bad", text: "No trade for 4 h." }, ...]

const ai = await zeravyn.aiRead(r.address, { brain: "claude" });
ai.verdict;   // buy, watch or avoid
ai.answeredBy;

const pre = await zeravyn.launchIntel({ symbol: "ZERAV" });
const agents = await zeravyn.agents();</code></pre>
<p>Also: <code>markets()</code>, <code>token()</code>, <code>findToken()</code>, <code>ask()</code>, <code>feed()</code>, <code>brains()</code>, <code>launches()</code>, <code>agent()</code>, <code>agentOf()</code>, <code>profile()</code>, <code>balance()</code>, <code>verifiedContracts()</code>. The full list is in the package's README.</p>
<h2 id="limits">Limits</h2>
<p>The AI reads come out of the same daily budget as the app. When it is spent, an AI read says so (<code>ai: false</code>) and the score alone answers. Questions are limited to 8 per 10 minutes per connection. Reads are cached for a few seconds, so polling faster than every 15 seconds returns the same answer.</p>`,
      },
    ],
  },
  {
    label: "Market making",
    pages: [
      {
        slug: "engine",
        title: "The Engine",
        dek: "The set of agents that will trade bundle capital, and the limits they trade under.",
        body: `
<div class="callout warn"><p><b>In development.</b> The Engine is not trading any capital today. This page describes the design it is being built to.</p></div>
<p>The Engine is ZERAVYN's name for the agents that manage each bundle's vaults after launch. Their job is narrow: keep the token's market liquid and orderly, and grow the vaults' reserves slowly, without ever being able to drain them.</p>
<h2 id="goals">What the agents aim for</h2>
<ul>
  <li><b>Depth on both sides.</b> Supply a share of the vault's tokens into rising prices and a share of its HYPE into falling ones, so trades meet liquidity instead of air.</li>
  <li><b>No single large move.</b> Every action is small relative to the pool and spread over time.</li>
  <li><b>Accumulation.</b> Selling into strength and buying into weakness should, over time, leave the vaults with more HYPE than they started with.</li>
</ul>
<h2 id="limits">Hard limits</h2>
<p>The limits are enforced by the vault contracts, not by the agents' good behaviour:</p>
<ul>
  <li>a maximum amount of tokens and HYPE that can be traded per hour;</li>
  <li>no function that sends vault assets to a wallet, including the creator's or ZERAVYN's;</li>
  <li>trades only against the token's own pool.</li>
</ul>
<h2 id="cannot">What the Engine cannot do</h2>
<p>A market maker can make a token easy to trade. It cannot make people want it. If demand disappears, the agents will slow down rather than spend the vaults defending a price.</p>
<p>Next: how individual <a href="/docs/agents">agents</a> are organised, and how <a href="/docs/ranges">liquidity ranges</a> sell the bundle into demand.</p>`,
      },
      {
        slug: "agents",
        title: "Agents",
        dek: "Small, single-purpose traders with a shared rulebook.",
        body: `
<div class="callout warn"><p><b>In development.</b> No agents are deployed. The roles below are the planned design.</p></div>
<h2 id="roles">Roles</h2>
<table>
  <thead><tr><th>Role</th><th>What it does</th></tr></thead>
  <tbody>
    <tr><td>Range keeper</td><td>Places and re-centres the vault's liquidity ranges above and below the price.</td></tr>
    <tr><td>Absorber</td><td>Buys small amounts during sharp drops, within its hourly cap.</td></tr>
    <tr><td>Distributor</td><td>Sells small amounts into sustained buying, within its hourly cap.</td></tr>
    <tr><td>Collector</td><td>Harvests creator fees to the bundle so claims can be paid.</td></tr>
  </tbody>
</table>
<h2 id="rules">Shared rules</h2>
<ul>
  <li>Each agent works on one bundle and one pool.</li>
  <li>All agents of a bundle share the same hourly limits; one agent cannot use another's allowance twice.</li>
  <li>Every action is an ordinary on-chain transaction, visible to anyone.</li>
</ul>
<h2 id="human">No human override</h2>
<p>The vaults are designed so that neither the creator nor ZERAVYN can step in to trade, pause the limits or withdraw. If an agent stops, the capital simply stays where it is.</p>`,
      },
      {
        slug: "ranges",
        title: "Liquidity ranges",
        dek: "Selling the bundle into demand instead of dumping it.",
        body: `
<div class="callout warn"><p><b>In development.</b> Ranges will be placed by the Engine once vaults are deployed.</p></div>
<p>A liquidity range is a position in the token's pool that only trades between two prices. When the market price enters the range, the pool exchanges the position's assets automatically as people trade.</p>
<h2 id="above">Ranges above the price</h2>
<p>Part of the bundle's tokens are placed in ranges above the current price. As buyers push the price up through them, the pool sells those tokens to the buyers and the position fills with HYPE. The bundle is sold into demand, a little at a time, at rising prices, and never into an empty order book.</p>
<h2 id="below">Ranges below the price</h2>
<p>Part of the HYPE that accumulates is placed in ranges below the price. If the price falls into them, the pool buys tokens back with that HYPE, softening the drop.</p>
<h2 id="why">Why ranges instead of market orders</h2>
<ul>
  <li>The pool executes them only when someone else trades, so the bundle never creates the move itself.</li>
  <li>They are visible on chain, so anyone can see where the vault's liquidity sits.</li>
  <li>They respect the hourly limits by construction: a range has a fixed size.</li>
</ul>`,
      },
    ],
  },
  {
    label: "Reading the market",
    pages: [
      {
        slug: "heat",
        title: "Heat",
        dek: "A 0–100 reading of how actively a token is trading right now.",
        body: `
<p>Heat is a single number between 0 and 100 that tells you, at a glance, whether a token is busy or quiet. It is about activity, not about price direction: a token can be hot while it falls.</p>
<h2 id="inputs">What goes into it</h2>
<ul>
  <li>recent swaps in the token's pool;</li>
  <li>how many different wallets traded recently;</li>
  <li>recent volume relative to the token's market cap.</li>
</ul>
<p>Each input is scaled and capped so no single burst can push heat to the top. The exact weights may be tuned as more tokens trade on Elysium.</p>
<h2 id="read">How to read it</h2>
<table>
  <thead><tr><th>Heat</th><th>Typical meaning</th></tr></thead>
  <tbody>
    <tr><td>0–15</td><td>Barely trading. Spreads may be wide for size.</td></tr>
    <tr><td>15–50</td><td>Steady activity from a regular set of traders.</td></tr>
    <tr><td>50–80</td><td>Busy. New wallets are arriving.</td></tr>
    <tr><td>80–100</td><td>Very busy. Expect fast moves in both directions.</td></tr>
  </tbody>
</table>
<p>Heat is relative and descriptive. It is not a buy or sell signal.</p>`,
      },
      {
        slug: "momentum",
        title: "Momentum",
        dek: "Direction and persistence of price across time windows.",
        body: `
<p>Momentum describes whether a token's price has been moving consistently in one direction, and for how long. Where heat asks "is it busy?", momentum asks "is it going somewhere?"</p>
<h2 id="windows">Windows</h2>
<p>Momentum compares the price change over a short window, such as the last hour, with a longer one, such as the last day. When both point the same way the move is persistent; when they disagree the token is turning or chopping.</p>
<table>
  <thead><tr><th>Short window</th><th>Long window</th><th>Reading</th></tr></thead>
  <tbody>
    <tr><td>Up</td><td>Up</td><td>Persistent rise</td></tr>
    <tr><td>Down</td><td>Up</td><td>Pullback inside a rise</td></tr>
    <tr><td>Up</td><td>Down</td><td>Bounce inside a decline</td></tr>
    <tr><td>Down</td><td>Down</td><td>Persistent decline</td></tr>
  </tbody>
</table>
<h2 id="use">Using it with heat</h2>
<p>High heat with persistent momentum usually means a crowd is acting on the same idea. High heat with mixed momentum usually means buyers and sellers are fighting over a level. Neither tells you what happens next.</p>`,
      },
      {
        slug: "mcap",
        title: "Market cap and FDV",
        dek: "Two ways of putting a size on a token, and why they differ.",
        body: `
<h2 id="definitions">Definitions</h2>
<dl>
  <dt>Fully diluted value (FDV)</dt>
  <dd>Price multiplied by the total supply. Every Montra token is created with 1,000,000,000 tokens, so FDV is the price times one billion, less anything burned.</dd>
  <dt>Market cap</dt>
  <dd>Price multiplied by the circulating supply. How "circulating" is counted matters; see <a href="/docs/supply">Circulating supply</a>.</dd>
</dl>
<h2 id="montra">On Montra tokens</h2>
<p>Montra's own figures count circulating supply as total supply less burned tokens, whoever holds them, including the tokens still in the pool. That makes Montra's market cap very close to FDV. ZERAVYN shows Montra's figures as Montra reports them, priced in HYPE and converted to dollars at the current HYPE price.</p>
<h2 id="careful">Read them carefully</h2>
<ul>
  <li>Early in a token's life most of the supply is still in the pool. A large market cap does not mean large amounts of money have gone in; check volume and the pool's HYPE side.</li>
  <li>Dollar figures move with HYPE. A token can gain in HYPE terms and lose in dollar terms on the same day.</li>
</ul>`,
      },
      {
        slug: "supply",
        title: "Circulating supply",
        dek: "Where a token's billion units actually are.",
        body: `
<p>A Montra token's 1,000,000,000 units start in one place: the pool. From there they spread into wallets as people buy, and a small amount may be burned.</p>
<h2 id="buckets">Three buckets</h2>
<table>
  <thead><tr><th>Bucket</th><th>What it is</th></tr></thead>
  <tbody>
    <tr><td>In the pool</td><td>Tokens still inside the launch position, available to buyers.</td></tr>
    <tr><td>In wallets</td><td>Tokens bought and held by people, contracts or, for bundles, the vaults.</td></tr>
    <tr><td>Burned</td><td>Tokens permanently removed from supply.</td></tr>
  </tbody>
</table>
<h2 id="matters">Why it matters</h2>
<p>The share in wallets, and how concentrated it is, tells you how much supply could be sold into the pool. For a bundled token, the vault's holdings count as held but cannot be withdrawn and are traded only within hourly limits, which is why they are shown separately from ordinary holders.</p>
<h2 id="check">Checking it yourself</h2>
<p>Holder lists, the pool's share and the creator's share are available on each token's Montra page and through Montra's public API. Every balance can be verified directly on Elysium.</p>`,
      },
    ],
  },
  {
    label: "Launchpad",
    pages: [
      {
        slug: "launchpad",
        title: "The ZERAVYN launchpad",
        dek: "Launch a token on Elysium from your own wallet, in one transaction.",
        body: `
<p>The launchpad ${LIVE} is a guided front end for Montra's launch factory on Elysium. It prepares everything a launch needs, shows you the exact terms, and hands the final transaction to your wallet to sign. ZERAVYN never holds your keys or your HYPE.</p>
<h2 id="what">What one launch does</h2>
<ul>
  <li>creates your token as a clone of Montra's token template, with your name, ticker, artwork and links stored on chain;</li>
  <li>opens its Uniswap v4 pool with Montra's hook and places the full supply in it;</li>
  <li>runs your optional first buy in the same transaction, before anyone else can trade;</li>
  <li>sets the fee tier, anti-snipe window and fee recipient you chose.</li>
</ul>
<h2 id="choices">Your choices</h2>
<table>
  <thead><tr><th>Setting</th><th>Options</th></tr></thead>
  <tbody>
    <tr><td>Fee tier</td><td>1%, 2%, 3%, 5% or 10% total fee on every trade</td></tr>
    <tr><td>Anti-snipe window</td><td>None, or a window during which buy fees fall from 99% to the tier</td></tr>
    <tr><td>First buy</td><td>Any amount of HYPE, or none</td></tr>
    <tr><td>Fee recipient</td><td>You, another wallet, a split of two to four wallets, or the token's holders</td></tr>
  </tbody>
</table>
<p>Only combinations Montra currently offers can be selected; the launchpad reads the live menu from the factory.</p>
<h2 id="after">After launch</h2>
<p>Your launch is recorded on ZERAVYN once its receipt is verified on Elysium, and appears under Launched on the <a href="/bundles">Bundles</a> page and in your <a href="/portfolio">Portfolio</a>. The token trades on Montra immediately. Full walkthrough: <a href="/docs/launching">Launching a token</a>.</p>`,
      },
      {
        slug: "montra",
        title: "Montra on Elysium",
        dek: "The launchpad contracts every ZERAVYN token is created through.",
        body: `
<p>Montra (montramarkets.xyz) is Elysium's token launchpad. ZERAVYN does not deploy its own token or pool contracts; it launches through Montra's factory so every token lands in the same pools that Elysium's traders and tools already use.</p>
<div class="callout warn"><p><b>Use the real site.</b> Montra's site is <b>montramarkets.xyz</b>. Look-alike domains exist; one of them lists a "contract address" with no code on Elysium.</p></div>
<h2 id="model">How a Montra launch works</h2>
<p>A single call to the factory clones the token, creates a dynamic-fee Uniswap v4 pool with Montra's hook, places the whole supply as one locked position from the opening price upward and, optionally, performs the creator's first buy. There is no bonding curve and no migration. Graduation is a price line at 16.8 times the opening price; see <a href="/docs/curve">The curve</a>.</p>
<h2 id="menu">The launch menu</h2>
<p>The factory holds numbered rows, each a combination of quote asset, fee tier and anti-snipe window. ZERAVYN uses the HYPE rows. Anti-snipe windows on offer include 5, 10, 30 and 60 seconds and 5, 15 and 30 minutes. Montra can add or disable rows, so ZERAVYN reads them before every launch rather than assuming them.</p>
<h2 id="recipient">Fee recipients</h2>
<table>
  <thead><tr><th>Route</th><th>Effect</th></tr></thead>
  <tbody>
    <tr><td>Creator</td><td>Fees accrue to the launching wallet, which can claim them and later lower or lock the fee.</td></tr>
    <tr><td>Another wallet</td><td>Fees accrue to an address you name.</td></tr>
    <tr><td>Split</td><td>Two to four recipients with fixed shares. The fee is locked from launch.</td></tr>
    <tr><td>Holders</td><td>Fees are paid to the token's holders. The fee is locked from launch.</td></tr>
  </tbody>
</table>
<h2 id="addresses">Addresses</h2>
<p>Montra's rule is that apps hard-code only the registry and read everything else from it. ZERAVYN follows that rule. The current addresses are listed in <a href="/docs/contracts">Contracts</a>.</p>`,
      },
      {
        slug: "launching",
        title: "Launching a token",
        dek: "A step-by-step guide to the four steps of the launchpad.",
        body: `
<h2 id="before">Before you start</h2>
<ul>
  <li>An EVM wallet such as MetaMask or Rabby. The launchpad will ask it to add or switch to Elysium (chain 99901).</li>
  <li>HYPE on Elysium for gas and for any first buy. If your HYPE is on HyperEVM, see <a href="/docs/bridging">Moving HYPE to Elysium</a>.</li>
  <li>A square image for the token: PNG, JPEG, WebP or GIF, up to 2 MB.</li>
</ul>
<h2 id="identity">1 · Identity</h2>
<p>Enter the token's name and ticker, upload its artwork, and add a description and links (website, X, Telegram, Discord). Montra limits names to 64 bytes, tickers to 16 bytes and each link to 256 characters. Everything you enter here is written into the token at launch and cannot be changed afterwards, so check spelling and use permanent links rather than temporary invites.</p>
<h2 id="setup">2 · Launch setup</h2>
<ul>
  <li><b>Fee tier.</b> The total fee on every buy and sell. Montra keeps 0.4%; the rest is the creator fee.</li>
  <li><b>Anti-snipe window.</b> Optional. During the window, buy fees start at 99% and fall in a straight line to your tier. It discourages bots from buying in the first seconds. Your own first buy runs inside the launch transaction and is not affected.</li>
  <li><b>First buy.</b> Optional HYPE amount bought in the same transaction as the launch, at the opening price, before anyone else can trade. <b>MAX</b> fills in your HYPE on Elysium minus 0.01 HYPE kept for gas (the launch, then selling and claiming).</li>
  <li><b>Fee route.</b> Where creator fees go: to you, another wallet, a split, or holders. A <b>split</b> shares the creator fee between 2 to 4 recipients (you, other wallets and the token's holders) with shares that add up to 100%; Montra deploys a split contract at launch and each wallet collects its own share from the token's trade page. Splits and holder routes lock the fee from birth: nobody can change them later.</li>
  <li><b>Buyback &amp; burn.</b> Optional. Pick a share of every trade (0.25%, 0.5%, 1% or your own, up to the creator fee). The launchpad works out the address of a burn contract made for your token before launch and names it in the creator-fee split. Once the token is live, ZERAVYN's keeper deploys that contract at that address (anyone can), and at most once an hour, once at least 0.001 HYPE is waiting, it collects its share, buys the token back in its own pool and burns every token it bought. Nobody can take its HYPE out, and it never touches the creator's or anyone else's tokens. Like a split, it is locked at launch.</li>
  <li><b>Website.</b> Leave "Use the token's own page on ZERAVYN" ticked and the token's website link points to <code>zeravyn.trade/t/</code> followed by its contract address, worked out before you sign. Untick it to use your own site.</li>
</ul>
<h2 id="preview">3 · Preview</h2>
<p>See the token card as traders will see it, with the artwork, ticker, description and links, together with the selected terms. Go back to change anything; nothing has been uploaded or signed yet.</p>
<h2 id="deploy">4 · Deploy</h2>
<ol>
  <li>The launchpad reads Montra's live launch fee and menu row for your settings.</li>
  <li>Your artwork and a metadata document are uploaded to Montra's metadata host.</li>
  <li>Your wallet is asked to sign the factory's <code>launch</code> transaction. Its value is the launch fee plus your first buy.</li>
  <li>When the transaction confirms, ZERAVYN verifies the receipt on Elysium, records the launch and opens the token's trade page.</li>
</ol>
<div class="callout"><p><b>Your wallet signs everything.</b> ZERAVYN cannot launch on your behalf, change your settings after you sign, or touch the HYPE you send.</p></div>
<h2 id="after">After launch</h2>
<p>The token trades immediately. If you kept creator fees, you can claim them from your wallet at any time through Montra. You can lower the fee tier later, or lock it so it can never change; you can never raise it.</p>
<h2 id="trade">The trade page</h2>
<p>Every Montra token on Elysium has a page at <code>zeravyn.trade/t/</code> followed by its contract address. It shows a live candle chart (price or market cap, from one minute to one day), the latest trades, and a panel to buy or sell from your own wallet.</p>
<ul>
  <li><b>Buy</b> spends HYPE; <b>Max</b> uses your whole balance except 0.003 HYPE kept for gas. <b>Sell</b> spends the token; the percent buttons and <b>Max</b> pick an exact share of your balance.</li>
  <li>Before you sign, the panel shows a live quote from Montra's router: what you receive after the pool fee and price impact, and the minimum the trade accepts at your slippage. If the price moves past it, the trade reverts and nothing is spent but gas.</li>
  <li>The first sell asks your wallet to approve Montra's router to move the token, once. Trades go straight from your wallet to the router; ZERAVYN never holds your HYPE or tokens.</li>
  <li><b>Your position</b> shows what you hold, what it sells for right now, and your profit and loss in HYPE and in dollars: realized from what you sold, unrealized from what you still hold, against the average price you paid. It is worked out from your trades as Montra lists them (the last 100 per wallet) and from your balance on Elysium. Tokens that arrived without a buy are shown apart and left out of profit and loss. Dollar figures use today's HYPE price.</li>
  <li>If creator fees are paid to your wallet, the page shows what is waiting and lets you claim it.</li>
</ul>`,
      },
    ],
  },
  {
    label: "Network",
    pages: [
      {
        slug: "elysium",
        title: "Elysium",
        dek: "The Hyperliquid L2 ZERAVYN runs on.",
        body: `
<p>Elysium is Kinetiq's Layer 2 for the Hyperliquid ecosystem. It is an Arbitrum Orbit chain that settles to HyperEVM, uses HYPE for gas, and produces a block roughly every 100 milliseconds. Its public mainnet opened on 9 November 2026.</p>
<h2 id="params">Network details</h2>
<table>
  <thead><tr><th>Field</th><th>Value</th></tr></thead>
  <tbody>
    <tr><td>Network name</td><td>Elysium</td></tr>
    <tr><td>Chain ID</td><td><code>99901</code> (<code>0x1863d</code>)</td></tr>
    <tr><td>Gas token</td><td>HYPE (18 decimals)</td></tr>
    <tr><td>Public RPC</td><td><code>https://rpc.elysium.kinetiq.xyz</code></td></tr>
    <tr><td>Settles to</td><td>HyperEVM (chain 999)</td></tr>
  </tbody>
</table>
<p>When you connect a wallet, ZERAVYN asks it to switch to Elysium and offers to add the network if it is missing.</p>
<h2 id="fees">Gas and ordering</h2>
<p>Base fees on Elysium are a small fraction of a gwei. Unlike some rollups, the priority fee is charged, so a higher tip can move a transaction earlier within a block.</p>
<h2 id="young">A young network</h2>
<p>Elysium is new. Public RPC endpoints can rate-limit during busy periods, tooling is still arriving, and like most rollups today it runs a single sequencer. See <a href="/docs/risks">What can go wrong</a>.</p>`,
      },
      {
        slug: "bridging",
        title: "Moving HYPE to Elysium",
        dek: "Getting HYPE in from HyperEVM, and taking it back out.",
        body: `
<h2 id="in">From HyperEVM to Elysium</h2>
<p>The native route is Elysium's rollup inbox on HyperEVM. Calling <code>depositEth()</code> on the inbox with HYPE attached credits the same amount to the same address on Elysium, usually within about a minute. There is no swap, no relayer and no slippage.</p>
<table>
  <thead><tr><th>Step</th><th>Detail</th></tr></thead>
  <tbody>
    <tr><td>Network</td><td>HyperEVM (chain 999)</td></tr>
    <tr><td>Contract</td><td>Elysium inbox <code>0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff</code></td></tr>
    <tr><td>Call</td><td><code>depositEth()</code> with the HYPE amount as value</td></tr>
    <tr><td>Arrives</td><td>Same address on Elysium, 1:1, about a minute</td></tr>
  </tbody>
</table>
<p>The <a href="/fund">Fund</a> page walks through this from your wallet. Keep a little HYPE on HyperEVM to pay for the deposit transaction itself.</p>
<h2 id="out">From Elysium back to HyperEVM</h2>
<p>The native withdrawal goes through the rollup's challenge period and takes about six days. Third-party relays can move funds back in seconds for a fee; ZERAVYN does not operate them and cannot vouch for them.</p>
<h2 id="hl">HyperEVM is not HyperCore</h2>
<p>HYPE on Hyperliquid's trading layer (HyperCore) is not the same balance as HYPE on HyperEVM. Move it to HyperEVM first, then into Elysium.</p>`,
      },
    ],
  },
  {
    label: "Security",
    pages: [
      {
        slug: "custody",
        title: "Custody",
        dek: "Who can move what, and who cannot.",
        body: `
<h2 id="launchpad">On the launchpad ${LIVE}</h2>
<ul>
  <li>ZERAVYN never holds your private keys or your HYPE. Every launch is a transaction your wallet signs and sends to Montra's factory.</li>
  <li>The token and its pool are created by Montra's contracts. The launch position is locked in the pool; nobody, including you, can withdraw it.</li>
  <li>Creator fees accrue in Montra's hook and can be claimed only by the fee recipient set at launch.</li>
  <li>ZERAVYN's server stores only public records of launches it has verified on chain. It has no signing keys.</li>
</ul>
<h2 id="bundles">In bundle vaults ${DEV}</h2>
<p>The vault contracts are being built to these rules. They are design goals until the contracts are deployed and their source is published, at which point anyone can verify them.</p>
<ul>
  <li>No function sends vault assets to any wallet, including the creator's or ZERAVYN's.</li>
  <li>Trading is limited per hour and only against the token's own pool.</li>
  <li>Backers' contributions are refundable before launch and permanent after it.</li>
</ul>
<h2 id="you">What you control</h2>
<p>Your wallet, your seed phrase and the transactions you approve. Read every wallet prompt: check the network is Elysium, the contract is the one you expect, and the value is what you intended.</p>`,
      },
      {
        slug: "risks",
        title: "What can go wrong",
        dek: "The ways you can lose money, stated plainly.",
        body: `
<p>ZERAVYN is experimental software on a young network. You can lose everything you put in. Nothing in these docs or on the site is investment advice.</p>
<h2 id="market">Market risk</h2>
<ul>
  <li>Most new tokens lose most of their value. Many go to zero.</li>
  <li>Prices on Elysium are quoted in HYPE; dollar values also move with HYPE.</li>
  <li>Anti-snipe windows make very early buys extremely expensive by design.</li>
</ul>
<h2 id="contract">Contract risk</h2>
<ul>
  <li>Launches depend on Montra's contracts, Uniswap v4 and Elysium's bridge. A bug in any of them could cause losses.</li>
  <li>ZERAVYN's bundle vaults are in development. When deployed they will be new code; see <a href="/docs/audits">Audits</a>.</li>
</ul>
<h2 id="network">Network risk</h2>
<ul>
  <li>Elysium opened to the public on 9 November 2026. Like most rollups today it relies on a single sequencer, which could pause or delay transactions.</li>
  <li>Public RPC endpoints rate-limit under load. A transaction may be sent and confirmed even if a page shows an error; check your wallet's history before retrying.</li>
  <li>The native withdrawal back to HyperEVM takes about six days.</li>
</ul>
<h2 id="people">People risk</h2>
<ul>
  <li>Look-alike sites copy launchpads and wallets. ZERAVYN will never ask for your seed phrase. Montra's real site is montramarkets.xyz.</li>
  <li>Token creators can describe their tokens however they like. A launch through ZERAVYN is not an endorsement.</li>
</ul>
<p>The full legal text is in the <a href="/risk">risk disclosure</a>.</p>`,
      },
      {
        slug: "audits",
        title: "Audits",
        soon: true,
        dek: "Not yet.",
        body: `
<p>ZERAVYN's own contracts, the bundle vaults and the Engine's trading permissions, have not been audited, because they have not been deployed. They will not hold anyone's funds before an independent review has been completed and its report published here.</p>
<h2 id="now">What is in use today</h2>
<p>The live launchpad does not use ZERAVYN contracts. Launches go to Montra's factory and Uniswap v4 on Elysium. For their security, refer to Montra's documentation and to the Uniswap v4 audits.</p>`,
      },
    ],
  },
  {
    label: "Resources",
    pages: [
      {
        slug: "glossary",
        title: "Glossary",
        dek: "Terms used across ZERAVYN.",
        body: `
<dl>
  <dt>Agent</dt><dd>A single-purpose trader in the Engine that manages part of a bundle's vaults within hourly limits. In development. See <a href="/docs/agents">Agents</a>.</dd>
  <dt>Anti-snipe window</dt><dd>An optional period after launch during which buy fees start at 99% and fall linearly to the normal tier.</dd>
  <dt>Backer</dt><dd>Someone who contributes HYPE to a bundle before launch and holds a claim on its fees.</dd>
  <dt>Bundle</dt><dd>Pooled funding for one launch whose capital is locked in vaults and traded by agents. See <a href="/docs/bundles">What a bundle is</a>.</dd>
  <dt>Claim</dt><dd>A backer's proportional right to the bundle's share of creator fees. It cannot be redeemed for the original contribution.</dd>
  <dt>Creator fee</dt><dd>The part of each trade's fee that goes to the fee recipient: the tier minus Montra's 0.4%.</dd>
  <dt>Elysium</dt><dd>Kinetiq's Arbitrum Orbit L2 for Hyperliquid, chain 99901, gas in HYPE.</dd>
  <dt>The Engine</dt><dd>ZERAVYN's set of market-making agents. In development.</dd>
  <dt>FDV</dt><dd>Fully diluted value: price times total supply.</dd>
  <dt>First buy</dt><dd>An optional purchase made inside the launch transaction, before anyone else can trade.</dd>
  <dt>Graduation</dt><dd>On Montra, the moment a token's price reaches 16.8 times its opening price. Nothing migrates.</dd>
  <dt>Heat</dt><dd>A 0–100 reading of current trading activity.</dd>
  <dt>HyperEVM</dt><dd>Hyperliquid's EVM chain (chain 999), which Elysium settles to.</dd>
  <dt>Liquidity range</dt><dd>A pool position that only trades between two prices. See <a href="/docs/ranges">Liquidity ranges</a>.</dd>
  <dt>Momentum Funds</dt><dd>Planned products that hold a share of many bundles at once. In development.</dd>
  <dt>Montra</dt><dd>Elysium's launchpad, through whose factory every ZERAVYN token is created.</dd>
  <dt>Q0</dt><dd>The virtual HYPE depth of a fresh Montra pool, about 42.4 HYPE for the standard rows.</dd>
  <dt>Raise fee</dt><dd>ZERAVYN's one-time 5% of a bundle's raise, taken at launch only.</dd>
  <dt>Team share</dt><dd>A claim a bundle's creator can reserve, taken from the backers' 80% of fees.</dd>
  <dt>Tier</dt><dd>The total fee on every buy and sell: 1, 2, 3, 5 or 10%.</dd>
  <dt>Vault</dt><dd>A contract that holds a bundle's tokens and HYPE with no withdrawal function. In development.</dd>
</dl>`,
      },
      {
        slug: "contracts",
        title: "Contracts",
        dek: "Addresses ZERAVYN reads from and launches through.",
        body: `
<h2 id="montra">Montra on Elysium (chain 99901)</h2>
<p>Montra's registry is the one address apps are meant to hard-code; the others are read from it and may change. ZERAVYN re-reads them from the chain rather than trusting this table.</p>
<table>
  <thead><tr><th>Contract</th><th>Address</th></tr></thead>
  <tbody>
    <tr><td>LaunchpadRegistry</td><td class="addr"><code>0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7</code></td></tr>
    <tr><td>LaunchFactory</td><td class="addr"><code>0x38D3ef3A06D18fA3286Fb5dEAfe611be725fcD15</code></td></tr>
    <tr><td>LaunchRouter</td><td class="addr"><code>0xc6E9a8E1a99023B67067B8A3605403b8d7B3A157</code></td></tr>
    <tr><td>LaunchLens</td><td class="addr"><code>0xb4c202910C40C3A83F6C55683460790AaEc487d4</code></td></tr>
    <tr><td>Hook</td><td class="addr"><code>0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC</code></td></tr>
  </tbody>
</table>
<h2 id="infra">Elysium infrastructure</h2>
<table>
  <thead><tr><th>Contract</th><th>Address</th></tr></thead>
  <tbody>
    <tr><td>Uniswap v4 PoolManager</td><td class="addr"><code>0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1</code></td></tr>
    <tr><td>Multicall3</td><td class="addr"><code>0xcA11bde05977b3631167028862bE2a173976CA11</code></td></tr>
  </tbody>
</table>
<h2 id="bridge">HyperEVM (chain 999)</h2>
<table>
  <thead><tr><th>Contract</th><th>Address</th></tr></thead>
  <tbody>
    <tr><td>Elysium inbox (deposits)</td><td class="addr"><code>0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff</code></td></tr>
  </tbody>
</table>
<h2 id="zeravyn">ZERAVYN</h2>
<table>
  <thead><tr><th>Contract</th><th>Address</th></tr></thead>
  <tbody>
    <tr><td>Bundle vaults</td><td>Not deployed yet</td></tr>
    <tr><td>Engine permissions</td><td>Not deployed yet</td></tr>
  </tbody>
</table>
<p>When ZERAVYN contracts are deployed, their addresses, verified source and audit reports will be listed here first. Treat any other address claiming to be an ZERAVYN vault as fake.</p>`,
      },
    ],
  },
];

export const PAGES = GROUPS.flatMap((g) => g.pages.map((p) => ({ ...p, group: g.label })));
