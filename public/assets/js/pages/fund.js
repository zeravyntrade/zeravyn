import { mountShell, api, $, esc, fmtNum, wallet, openWalletModal, toast } from "/assets/js/core.js";

mountShell();

const HYPEREVM = { chainId: 999, hex: "0x3e7", rpc: "https://rpc.hyperliquid.xyz/evm", explorer: "https://hyperevmscan.io" };
const INBOX = "0xce59f8B65ad41C9DAE4c07A0571a39824bD92cff";
const DEPOSIT_ETH = "0x439370b1"; // depositEth()
const GAS_RESERVE = 0.005;
const { ethers } = window;

let fromBal = null, toBal = null, busy = false;
const log = $("#log");
function say(line, cls = "") {
  log.hidden = false;
  log.insertAdjacentHTML("beforeend", `<div class="${cls}">${line}</div>`);
  log.scrollTop = log.scrollHeight;
}

async function hyperEvmBalance(addr) {
  const r = await fetch(HYPEREVM.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getBalance", params: [addr, "latest"] }) });
  const j = await r.json();
  if (!j.result) throw new Error(j.error?.message || "HyperEVM did not answer");
  return Number(ethers.formatEther(BigInt(j.result)));
}
async function elysiumBalance(addr) {
  const r = await api(`/api/balance/${addr}`);
  return r.hype;
}

async function refresh() {
  const a = wallet.address;
  paintButton();
  if (!a) { $("#balFrom").textContent = "—"; $("#balTo").textContent = "—"; $("#amtHint").textContent = "Connect a wallet to read your balances."; return; }
  $("#amtHint").textContent = "Reading balances…";
  const [f, t] = await Promise.allSettled([hyperEvmBalance(a), elysiumBalance(a)]);
  fromBal = f.status === "fulfilled" ? f.value : null;
  toBal = t.status === "fulfilled" ? t.value : null;
  $("#balFrom").textContent = fromBal == null ? "—" : fmtNum(fromBal, 4) + " HYPE";
  $("#balTo").textContent = toBal == null ? "—" : fmtNum(toBal, 4) + " HYPE";
  const max = fromBal == null ? null : Math.max(0, fromBal - GAS_RESERVE);
  $("#amtHint").textContent = fromBal == null
    ? "Could not read your HyperEVM balance."
    : max > 0 ? `Up to ${fmtNum(max, 4)} HYPE can be moved.` : "No HYPE on HyperEVM above the gas reserve.";
}

function paintButton() {
  const b = $("#goBtn");
  if (!wallet.address) b.textContent = "Connect wallet";
  else if (wallet.chainId !== HYPEREVM.chainId) b.textContent = "Switch to HyperEVM";
  else b.textContent = "Deposit to Elysium";
  b.disabled = busy;
  $("#backBtn").hidden = !(wallet.address && wallet.chainId === HYPEREVM.chainId);
}

async function switchToHyperEvm() {
  const p = wallet.provider || window.ethereum;
  try {
    await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: HYPEREVM.hex }] });
  } catch (e) {
    if (e?.code === 4902 || /Unrecognized chain|not been added/i.test(e?.message || "")) {
      await p.request({ method: "wallet_addEthereumChain", params: [{ chainId: HYPEREVM.hex, chainName: "HyperEVM", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: [HYPEREVM.rpc], blockExplorerUrls: [HYPEREVM.explorer] }] });
    } else throw e;
  }
  wallet.chainId = parseInt(await p.request({ method: "eth_chainId" }), 16);
  wallet.emit();
}

function parseAmount() {
  const raw = $("#amt").value.trim().replace(",", ".");
  if (!/^\d*\.?\d+$/.test(raw)) throw new Error("Enter an amount in HYPE.");
  const n = Number(raw);
  if (!(n > 0)) throw new Error("Enter an amount above zero.");
  if (fromBal != null && n > fromBal - GAS_RESERVE + 1e-12) throw new Error(`That leaves less than ${GAS_RESERVE} HYPE for gas on HyperEVM.`);
  return raw;
}

async function deposit() {
  const amount = parseAmount();
  const before = toBal ?? (await elysiumBalance(wallet.address).catch(() => null));
  busy = true; paintButton();
  log.innerHTML = "";
  try {
    const provider = new ethers.BrowserProvider(wallet.provider);
    const signer = await provider.getSigner();
    const net = await provider.getNetwork();
    if (Number(net.chainId) !== HYPEREVM.chainId) throw new Error("Your wallet is not on HyperEVM.");
    say(`Depositing ${esc(amount)} HYPE through the Elysium inbox…`);
    const tx = await signer.sendTransaction({ to: INBOX, data: DEPOSIT_ETH, value: ethers.parseEther(amount) });
    say(`Sent: <a class="ulink" href="${HYPEREVM.explorer}/tx/${tx.hash}" target="_blank" rel="noopener">${tx.hash.slice(0, 18)}…</a>`);
    const rc = await tx.wait();
    if (rc?.status !== 1) throw new Error("The deposit reverted on HyperEVM.");
    say("Confirmed on HyperEVM. Waiting for it to land on Elysium…", "ok");
    const start = Date.now();
    let arrived = false;
    while (Date.now() - start < 180_000) {
      await new Promise((r) => setTimeout(r, 4000));
      const now = await elysiumBalance(wallet.address).catch(() => null);
      if (now != null && before != null && now >= before + Number(amount) * 0.999) {
        say(`Arrived on Elysium. Balance: ${fmtNum(now, 4)} HYPE.`, "ok");
        $("#amt").value = "";
        arrived = true; break;
      }
    }
    if (!arrived) say("Not credited yet after 3 minutes. The sequencer usually credits within a few minutes; your balance will update on its own.", "err");
    toast(arrived ? "HYPE is on Elysium" : "Deposit sent; waiting for Elysium");
    // ZERAVYN runs on Elysium: take the wallet back there (the button stays if the wallet declines)
    if (arrived) { say("Switching your wallet back to Elysium…"); await wallet.switchChain().then(() => { say("Wallet on Elysium. You can launch and trade now.", "ok"); refresh?.(); }).catch(() => say("Use “Switch back to Elysium” when you are ready.")); }
  } catch (e) {
    const msg = e?.code === 4001 || e?.code === "ACTION_REJECTED" ? "You rejected the deposit in your wallet."
      : /insufficient funds/i.test(e?.message || e?.shortMessage || "") ? "Not enough HYPE on HyperEVM for this amount plus gas."
      : e?.shortMessage || e?.reason || e?.message || "Deposit failed";
    say(esc(msg), "err");
    toast(msg, true);
  } finally {
    busy = false; refresh();
  }
}

$("#goBtn").onclick = async () => {
  try {
    if (!wallet.address) return openWalletModal();
    if (wallet.chainId !== HYPEREVM.chainId) { await switchToHyperEvm(); return refresh(); }
    await deposit();
  } catch (e) { toast(e?.shortMessage || e?.message || "Something went wrong", true); }
};
$("#backBtn").onclick = () => wallet.switchChain().then(refresh).catch((e) => toast(e.message, true));
$("#maxBtn").onclick = () => {
  if (fromBal == null) return toast("Connect a wallet first", true);
  const m = Math.max(0, fromBal - GAS_RESERVE);
  $("#amt").value = m > 0 ? String(Math.floor(m * 1e6) / 1e6) : "0";
};

wallet.on(() => refresh());
refresh();
// keep the Elysium side honest while the page is open
setInterval(() => { if (wallet.address && !busy && !document.hidden) elysiumBalance(wallet.address).then((b) => { toBal = b; $("#balTo").textContent = fmtNum(b, 4) + " HYPE"; }).catch(() => {}); }, 20000);
