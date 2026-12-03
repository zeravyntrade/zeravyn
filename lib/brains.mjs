/* The AI brains an agent can think with. ZERAVYN pays for them through OpenRouter, inside the same daily cap as every
   other AI read on the site; each is a fast, low-cost model (well under a cent a decision). The brain only writes the AI
   read: the score, the reasons and the guard (no buy below 65, at low confidence or with a serious warning) are the same
   for every brain. */
export const BRAINS = [
  { id: "claude", label: "Claude Haiku 5.5", maker: "Anthropic", model: "anthropic/claude-haiku-5.5" },
  { id: "gpt", label: "GPT-6 Luna", maker: "OpenAI", model: "openai/gpt-6-luna" },
  { id: "deepseek", label: "DeepSeek V4.1 Flash", maker: "DeepSeek", model: "deepseek/deepseek-v4.1-flash" },
  { id: "gemini", label: "Gemini 3.8 Flash", maker: "Google", model: "google/gemini-3.8-flash" },
  { id: "llama", label: "Llama 4 Maverick", maker: "Meta", model: "meta-llama/llama-4-maverick" },
];
export const DEFAULT_BRAIN = "claude";
export const brainOf = (id) => BRAINS.find((b) => b.id === id) || BRAINS.find((b) => b.id === DEFAULT_BRAIN);
/** the brain a model id answered with (OpenRouter returns the model that actually ran) */
export const brainByModel = (model) => BRAINS.find((b) => String(model || "").startsWith(b.model)) || null;
