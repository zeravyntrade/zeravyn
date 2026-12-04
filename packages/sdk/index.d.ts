export declare const DEFAULT_BASE: string;
export declare const LABELS: Array<[number, Label]>;
export declare function labelOf(score: number): Label;

export type Label = "Strong" | "Good" | "Mixed" | "Risky" | "Danger";
export type Confidence = "high" | "medium" | "low";
export type BrainId = "claude" | "gpt" | "deepseek" | "gemini" | "llama";

export declare class ZeravynError extends Error {
  status: number;
  path: string;
}

export interface Reason {
  k: string;
  tone: "good" | "warn" | "bad";
  /** what this reason added to or took from the score */
  d: number;
  text: string;
}

export interface Read {
  address: string;
  name: string;
  symbol: string;
  imageUrl?: string | null;
  at: number;
  launchedAt: number;
  ageMin: number;
  priceUsd: number | null;
  mcapUsd: number | null;
  volume1hUsd: number | null;
  volume24hUsd: number | null;
  traders1h: number | null;
  swaps: number | null;
  lastTradeMin: number | null;
  holders: unknown;
  creator: unknown;
  tax: unknown;
  stage: string;
  progressPct: number | null;
  zeravyn: unknown;
  score: number;
  label: Label;
  confidence: Confidence;
  flags: string[];
  reasons: Reason[];
  [key: string]: unknown;
}

export interface AiRead {
  address: string;
  score: number;
  label: Label;
  confidence: Confidence;
  flags: string[];
  at: number;
  /** false when the daily AI budget is spent and the score alone answered */
  ai: boolean;
  model?: string;
  brain?: BrainId;
  brainLabel?: string;
  answeredBy?: string;
  fallback?: boolean;
  verdict: "buy" | "watch" | "avoid";
  read?: string;
  why?: string;
  [key: string]: unknown;
}

export interface Token {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  creator: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  holders: number | null;
  swaps: number | null;
  launchedAt: number;
  lastTradeAt: number | null;
  totalFeePips: number;
  graduation: { stage: "new" | "graduating" | "graduated"; progressBps: number; graduatedAt: number | null };
  /** only on markets({ socials: true }) */
  socials?: { twitter?: string; telegram?: string; website?: string; discord?: string } | null;
  /** only on token(): the metadata document */
  metadata?: Record<string, string>;
  description?: string;
  [key: string]: unknown;
}

export interface MarketList {
  tokens: Token[];
  total: number;
  page: number;
  pages: number;
}

export interface Brain {
  id: BrainId;
  label: string;
  maker: string;
}

export interface LaunchIntel {
  market: {
    sample: { launches: number; graduations: number };
    pace: { perHourNow: number; perHourAvg: number; vsAvgPct: number };
    graduations: { last24h: number; oneIn: number | null; medianMinutes: number | null };
    tiers: Array<{ tier: number; pct: number; launchesPct: number; graduationsPct: number; lift: number | null }>;
  } | null;
  ticker: { query: string; exact: number; capped: boolean; top: Array<Pick<Token, "address" | "symbol" | "name" | "marketCapUsd" | "launchedAt"> & { stage: string }> } | null;
  name: LaunchIntel["ticker"];
  at: number;
}

export interface AgentLogEntry {
  t: number;
  kind: string;
  text: string;
  [key: string]: unknown;
}

export interface Agent {
  slug: string;
  name: string;
  ticker: string;
  persona: string;
  owner: string;
  /** the agent's own wallet */
  agent: string;
  rules: Record<string, number | boolean | string>;
  /** the AI brain it thinks with */
  brain: string;
  avatar: string | null;
  token: { ca: string; symbol?: string } | null;
  official: boolean;
  createdAt: number;
  updatedAt: number;
  heartbeatAt: number;
  running: boolean;
  lastLog?: AgentLogEntry | null;
  log?: AgentLogEntry[];
}

export interface VerifiedContract {
  key: string;
  label: string;
  role: string;
  file: string;
  address: string;
  explorer: string;
  verified: boolean;
  name?: string;
  compiler?: string;
}

export interface ClientOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

export interface Client {
  baseUrl: string;
  read(ca: string): Promise<Read>;
  aiRead(ca: string, opts?: { brain?: BrainId }): Promise<AiRead>;
  ask(ca: string, question: string): Promise<{ answer: string; score: number; at: number }>;
  feed(opts?: { view?: string }): Promise<{ at: number; count: number; entries: unknown[] }>;
  brains(): Promise<Brain[]>;
  markets(opts?: { sort?: "trending" | "new" | "old" | "mcap" | "volume" | "holders" | "progress" | "graduated"; stage?: "new" | "graduating" | "graduated"; search?: string; limit?: number; page?: number; socials?: boolean }): Promise<MarketList>;
  token(ca: string): Promise<Token>;
  findToken(query: string): Promise<Token[]>;
  launchIntel(opts: { symbol?: string; name?: string }): Promise<LaunchIntel>;
  launches(): Promise<unknown[]>;
  launchTerms(): Promise<Record<string, unknown>>;
  agents(): Promise<Agent[]>;
  agent(name: string): Promise<Agent>;
  agentOf(owner: string): Promise<Agent | null>;
  profile(wallet: string): Promise<{ address: string; name: string | null; bio: string; x: string; avatar: string | null; official: boolean; updatedAt: number }>;
  balance(wallet: string): Promise<{ hype: number; wei: string }>;
  hypePrice(): Promise<number>;
  stats(): Promise<Record<string, unknown>>;
  config(): Promise<Record<string, unknown>>;
  verifiedContracts(): Promise<VerifiedContract[]>;
}

export declare function createClient(opts?: ClientOptions): Client;
export declare const zeravyn: Client;
export default createClient;
