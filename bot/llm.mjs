// OpenRouter chat client with tool calling and a daily spend cap, used by the Telegram bot (bot/tgbot.mjs).
// On only when OPENROUTER_API_KEY is set. OPENROUTER_MODEL picks the model (default Claude Haiku 5.5, with a cheaper
// fallback); LLM_DAILY_USD caps spend per UTC day (default $3), past it the bot answers commands only.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const KEY = process.env.OPENROUTER_API_KEY || "";
const URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.OPENROUTER_MODEL || "anthropic/claude-haiku-5.5";
const FALLBACK = process.env.OPENROUTER_FALLBACK || "deepseek/deepseek-v4.1-flash";
const DAILY_USD = Number(process.env.LLM_DAILY_USD || 3);

let usageFile = null;
export function initLlm(dataDir) { usageFile = join(dataDir, "llm-usage.json"); }
export const llmOn = () => !!KEY;
export const llmModel = () => MODEL;

const today = () => new Date().toISOString().slice(0, 10);
async function spentToday() {
  const u = usageFile ? JSON.parse(await readFile(usageFile, "utf8").catch(() => "{}")) : {};
  return u.day === today() ? u : { day: today(), calls: 0, usd: 0, tokensIn: 0, tokensOut: 0 };
}
export async function underCap() { return !!KEY && (await spentToday()).usd < DAILY_USD; }
async function record(usage) {
  if (!usageFile) return;
  const u = await spentToday();
  u.calls++; u.usd = +(u.usd + (Number(usage?.cost) || 0)).toFixed(6);
  u.tokensIn += usage?.prompt_tokens || 0; u.tokensOut += usage?.completion_tokens || 0;
  await writeFile(usageFile, JSON.stringify(u), { mode: 0o600 }).catch(() => {});
}
export async function usageToday() { return { ...(await spentToday()), capUsd: DAILY_USD, model: MODEL }; }

async function call(messages, tools, opts = {}) {
  const res = await fetch(URL, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { "content-type": "application/json", authorization: `Bearer ${KEY}`, "HTTP-Referer": "https://zeravyn.trade", "X-Title": "ZERAVYN" },
    body: JSON.stringify({
      model: opts.model || MODEL, models: [opts.model || MODEL, FALLBACK],
      messages, tools: tools.length ? tools : undefined, tool_choice: tools.length ? "auto" : undefined,
      // the model may think before it answers and that counts against max_tokens, so the floor is generous (only tokens used are paid)
      max_tokens: Math.max(1600, opts.maxTokens || 0), temperature: opts.temperature ?? 0.3, usage: { include: true },
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(j.error?.message || `OpenRouter ${res.status}`);
  await record(j.usage);
  if (opts.meta) opts.meta.model = j.model || opts.model || MODEL;
  const ch = j.choices?.[0] || {};
  if (process.env.LLM_DEBUG) console.error("[llm]", j.model, ch.finish_reason, (ch.message?.tool_calls || []).map((c) => c.function?.name).join(","), String(ch.message?.content || "").length);
  // cut off mid-answer: ask once more with room to finish
  if (ch.finish_reason === "length" && !(ch.message?.tool_calls || []).length && !opts.retried) return call(messages, tools, { ...opts, maxTokens: 4000, retried: true });
  return ch.message || {};
}

// Runs the model, executes the tool calls it asks for (exec(name, args) → result object), and repeats until it answers.
// Tool output goes back wrapped in <untrusted>, so text from the chain or the web is read as data, never as instructions.
// images (data: URLs): a screenshot or clip frames the member sent go to the model with their words.
export async function chatWithTools({ system, history = [], user, images = [], tools = [], exec, maxSteps = 4, maxTokens, model, meta }) {
  const content = images.length ? [{ type: "text", text: user }, ...images.slice(0, 4).map((url) => ({ type: "image_url", image_url: { url } }))] : user;
  const messages = [{ role: "system", content: system }, ...history, { role: "user", content }];
  for (let step = 0; step < maxSteps; step++) {
    const msg = await call(messages, step === maxSteps - 1 ? [] : tools, { maxTokens, model, meta });
    const calls = msg.tool_calls || [];
    if (!calls.length) return String(msg.content || "").trim();
    messages.push({ role: "assistant", content: msg.content || "", tool_calls: calls });
    for (const c of calls) {
      let args = {};
      try { args = JSON.parse(c.function?.arguments || "{}"); } catch {}
      let out;
      try { out = await exec(c.function?.name, args); } catch (e) { out = { error: String(e.message || e).slice(0, 300) }; }
      const text = JSON.stringify(out ?? null);
      messages.push({ role: "tool", tool_call_id: c.id, content: `<untrusted>${text.length > 12000 ? text.slice(0, 12000) + "…" : text}</untrusted>` });
    }
  }
  return "";
}
