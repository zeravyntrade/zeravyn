/* ZERAVYN profiles: a name, a picture, a short bio and an X handle per wallet.
   A profile changes only with a signature from that wallet (personal_sign over the exact fields), so nobody can
   write someone else's. Stored in data/profiles.json, pictures in data/avatars/. Public by design. */
import { readFile, writeFile, unlink, rename, mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";
import { verifyMessage, getAddress, isAddress } from "ethers";

const sha = (b) => createHash("sha256").update(b).digest("hex");
// names that would pass for the team or the networks ZERAVYN runs on
const RESERVED_WORDS = /\b(mods?|team|devs?|staff|bot)\b/i;
const RESERVED_SQUASHED = /(zerav|official|admin|support|moderator|montra|elysium|kinetiq|hyperliquid|airdrop|giveaway)/;
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/[013457]/g, (d) => ({ 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" })[d]);
const reserved = (name) => RESERVED_WORDS.test(name) || RESERVED_SQUASHED.test(squash(name));
// Latin letters only: look-alike letters from other scripts would let a name pass for another
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,23}$/;
const MAX_PIC = 300 * 1024;

/** linking an X account: the wallet signs this, and the X account posts the code in it */
export function xLinkMessage({ address, handle, code, issued }) {
  return `ZERAVYN X link\nWallet: ${address}\nX: @${handle}\nCode: ${code}\nIssued: ${issued}`;
}
export function xUnlinkMessage({ address, issued }) {
  return `ZERAVYN X unlink\nWallet: ${address}\nIssued: ${issued}`;
}
export const xPostText = (code) => `Verifying my wallet on @zeravyntrade, the intelligence layer of Elysium. ${code}\nzeravyn.trade`;
const TWEET_RE = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})(?:[/?#].*)?$/;

/** the exact text the wallet signs; the browser builds the same string */
export function profileMessage({ address, name, x, bioHash, picHash, issued }) {
  return `ZERAVYN profile\nWallet: ${address}\nName: ${name}\nX: ${x || "none"}\nBio SHA-256: ${bioHash}\nPicture SHA-256: ${picHash}\nIssued: ${issued}`;
}

function sniff(buf) {
  if (buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47) return ["image/png", "png"];
  if (buf.length > 2 && buf.readUInt16BE(0) === 0xffd8) return ["image/jpeg", "jpg"];
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return ["image/webp", "webp"];
  return [null, null];
}
const fail = (msg) => Object.assign(new Error(msg), { status: 400, user: true });

export function makeProfiles(dataDir, teamFile = null) {
  const file = join(dataDir, "profiles.json"), dir = join(dataDir, "avatars");
  // the team's own wallets (config/team.json): they may use the team's name, and their profile is marked Official
  const official = (a) => {
    if (!teamFile) return false;
    try { return (JSON.parse(readFileSync(teamFile, "utf8")).official || []).some((w) => String(w).toLowerCase() === a.toLowerCase()); } catch { return false; }
  };
  let db = null, chain = Promise.resolve();
  async function load() {
    if (db) return db;
    try { db = JSON.parse(await readFile(file, "utf8")); } catch { db = {}; }
    return db;
  }
  async function persist() { const tmp = file + ".tmp"; await writeFile(tmp, JSON.stringify(db)); await rename(tmp, file); }
  const xv = (p) => (p?.xv && p.x && p.xv.handle.toLowerCase() === p.x.toLowerCase() ? { handle: p.xv.handle, at: p.xv.at, tweet: p.xv.tweet } : null);
  const pub = (a, p) => (p
    ? { address: a, name: p.name || null, bio: p.bio || "", x: p.x || "", xVerified: xv(p), avatar: p.pic ? `/api/profile/${a}/avatar?v=${p.updatedAt}` : null, picHash: p.picHash || "none", updatedAt: p.updatedAt || 0, official: official(a) }
    : { address: a, name: null, bio: "", x: "", xVerified: null, avatar: null, updatedAt: 0, official: official(a) });
  // the code a wallet posts on X: fixed per wallet (so a retry works), unguessable without the server's secret
  let secret = null;
  async function xSecret() {
    if (secret) return secret;
    const f = join(dataDir, "x-link.secret");
    try { secret = (await readFile(f, "utf8")).trim(); } catch {}
    if (!secret || secret.length < 32) { secret = randomBytes(32).toString("hex"); await mkdir(dataDir, { recursive: true }); await writeFile(f, secret, { mode: 0o600 }); }
    return secret;
  }
  async function xCode(addr) {
    if (!isAddress(addr)) throw fail("Not a wallet address.");
    const code = "ZV-" + sha(Buffer.from((await xSecret()) + ":" + addr.toLowerCase())).slice(0, 8).toUpperCase();
    return { code, text: xPostText(code) };
  }

  async function get(addr) {
    if (!isAddress(addr)) throw fail("Not a wallet address.");
    const a = getAddress(addr);
    return pub(a, (await load())[a.toLowerCase()]);
  }
  async function avatar(addr) {
    if (!isAddress(addr)) return null;
    const p = (await load())[addr.toLowerCase()];
    if (!p?.pic) return null;
    try { return { buf: await readFile(join(dir, p.pic)), type: p.picType }; } catch { return null; }
  }

  async function save(j) {
    if (!isAddress(j.address)) throw fail("Not a wallet address.");
    const address = getAddress(j.address), key = address.toLowerCase();
    const name = String(j.name ?? ""), bio = String(j.bio ?? ""), issued = String(j.issued ?? "");
    let x = String(j.x ?? "");
    // the fields as signed: checked before anything is cleaned, so the signature covers exactly what is stored
    if (name !== name.trim() || !NAME_RE.test(name) || /\s{2,}/.test(name)) throw fail("A name is 2 to 24 letters, numbers, spaces, dots, dashes or underscores.");
    if (reserved(name) && !official(address)) throw fail("That name could be mistaken for the ZERAVYN team or a network. Pick another.");
    if (bio.length > 160 || /[\u0000-\u001f\u007f]/.test(bio) || bio !== bio.trim()) throw fail("A bio is one line of up to 160 characters.");
    if (x && !/^[A-Za-z0-9_]{1,15}$/.test(x)) throw fail("An X handle is up to 15 letters, numbers or underscores, without the @.");
    const t = Date.parse(issued);
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 10 * 60_000) throw fail("The signature is too old. Save again.");

    const cur = (await load())[key];
    if (cur && t <= Date.parse(cur.issued || 0)) throw fail("A newer save is already stored. Reload and try again.");
    let picBuf = null, picHash = "none", picType = null, ext = null;
    if (j.picture === "keep") { picHash = cur?.picHash || "none"; }
    else if (j.picture) {
      const m = String(j.picture).match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) throw fail("The picture must be a PNG, JPEG or WebP.");
      picBuf = Buffer.from(m[2], "base64");
      if (picBuf.length > MAX_PIC) throw fail("The picture is over 300 KB.");
      [picType, ext] = sniff(picBuf);
      if (!picType) throw fail("The picture must be a PNG, JPEG or WebP.");
      picHash = sha(picBuf);
    }
    const msg = profileMessage({ address: key, name, x, bioHash: sha(Buffer.from(bio, "utf8")), picHash, issued });
    let signer;
    try { signer = verifyMessage(msg, String(j.signature || "")); } catch { throw fail("The signature could not be read."); }
    if (signer.toLowerCase() !== key) throw fail("The signature is not from this wallet.");

    // one write at a time
    const run = chain.then(async () => {
      const d = await load();
      const prev = d[key];
      const updatedAt = Date.now();
      const next = { name, bio, x, issued, updatedAt, pic: prev?.pic || null, picType: prev?.picType || null, picHash: prev?.picHash || null, xv: prev?.xv || null };
      if (j.picture !== "keep") {
        if (picBuf) {
          await mkdir(dir, { recursive: true });
          next.pic = `${key}-${updatedAt}.${ext}`; next.picType = picType; next.picHash = picHash;
          await writeFile(join(dir, next.pic), picBuf);
        } else { next.pic = null; next.picType = null; next.picHash = null; }
        if (prev?.pic && prev.pic !== next.pic) await unlink(join(dir, prev.pic)).catch(() => {});
      }
      d[key] = next;
      await persist();
      return pub(address, next);
    });
    chain = run.catch(() => {});
    return run;
  }
  // link an X account: the wallet signs the handle and its code, the X account posts the code, and the post is read back
  async function linkX(j, readTweet) {
    if (!isAddress(j.address)) throw fail("Not a wallet address.");
    const address = getAddress(j.address), key = address.toLowerCase();
    const handle = String(j.handle || "").replace(/^@/, ""), issued = String(j.issued || ""), url = String(j.tweet || "").trim();
    if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) throw fail("An X handle is up to 15 letters, numbers or underscores.");
    const t = Date.parse(issued);
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 10 * 60_000) throw fail("The signature is too old. Try again.");
    const { code } = await xCode(key);
    let signer;
    try { signer = verifyMessage(xLinkMessage({ address: key, handle, code, issued }), String(j.signature || "")); } catch { throw fail("The signature could not be read."); }
    if (signer.toLowerCase() !== key) throw fail("The signature is not from this wallet.");
    const m = url.match(TWEET_RE);
    if (!m) throw fail("Paste the link of your post, like https://x.com/yourname/status/1234567890.");
    if (m[1].toLowerCase() !== handle.toLowerCase()) throw fail(`That post is from @${m[1]}, not @${handle}.`);
    const tw = await readTweet(m[2]).catch(() => null);
    if (!tw) throw fail("X did not return that post yet. Check that it is public, wait a few seconds and try again.");
    if (String(tw.handle || "").toLowerCase() !== handle.toLowerCase()) throw fail(`That post belongs to @${tw.handle}, not @${handle}.`);
    if (!String(tw.text || "").toUpperCase().includes(code)) throw fail(`The post does not show your code ${code}. Post the text exactly as given.`);
    const run = chain.then(async () => {
      const d = await load();
      // one wallet per X account: a newer proof moves the verification here
      for (const [k, p] of Object.entries(d)) if (k !== key && p?.xv?.handle?.toLowerCase() === handle.toLowerCase()) p.xv = null;
      const prev = d[key] || { name: null, bio: "", issued: new Date(0).toISOString(), pic: null, picType: null, picHash: null };
      const next = { ...prev, x: tw.handle, xv: { handle: tw.handle, id: tw.id || null, tweet: `https://x.com/${tw.handle}/status/${m[2]}`, at: Date.now() }, updatedAt: Date.now() };
      d[key] = next;
      await persist();
      return pub(address, next);
    });
    chain = run.catch(() => {});
    return run;
  }
  async function unlinkX(j) {
    if (!isAddress(j.address)) throw fail("Not a wallet address.");
    const address = getAddress(j.address), key = address.toLowerCase(), issued = String(j.issued || "");
    const t = Date.parse(issued);
    if (!Number.isFinite(t) || Math.abs(Date.now() - t) > 10 * 60_000) throw fail("The signature is too old. Try again.");
    let signer;
    try { signer = verifyMessage(xUnlinkMessage({ address: key, issued }), String(j.signature || "")); } catch { throw fail("The signature could not be read."); }
    if (signer.toLowerCase() !== key) throw fail("The signature is not from this wallet.");
    const run = chain.then(async () => {
      const d = await load();
      if (d[key]) { d[key] = { ...d[key], x: "", xv: null, updatedAt: Date.now() }; await persist(); }
      return pub(address, d[key]);
    });
    chain = run.catch(() => {});
    return run;
  }
  return { get, avatar, save, xCode, linkX, unlinkX };
}
