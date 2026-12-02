/**
 * AI Router — Unified LLM calling with automatic provider fallback
 *
 * Routing order:
 * 1. Gemini (primary)
 * 2. Groq (backup)
 * 3. OpenRouter (backup)
 * Each provider tries several models (see GEMINI_MODELS etc. below).
 */

export interface AIResponse {
  text: string;
  provider: "gemini" | "groq" | "openrouter";
  model: string;
}

export interface AIOptions {
  temperature?: number;
  maxOutputTokens?: number;
  systemInstruction?: string;
}

// Providers retire models without notice (Groq retired llama-3.3-70b-versatile, OpenRouter retired
// claude-3-haiku in 2026). So each provider tries a list of models in order: a retired or overloaded
// model falls through to the next. The lists can be replaced in Vercel without a code change:
// GEMINI_MODELS / GROQ_MODELS / OPENROUTER_MODELS = comma-separated model ids.
const modelList = (envName: string, defaults: string[]) =>
  (process.env[envName] ?? "").split(",").map((m) => m.trim()).filter(Boolean).concat(defaults)
    .filter((m, i, all) => all.indexOf(m) === i);

const GEMINI_MODELS = () => modelList("GEMINI_MODELS", ["gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"]);
const GROQ_MODELS = () => modelList("GROQ_MODELS", ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"]);
const OPENROUTER_MODELS = () => modelList("OPENROUTER_MODELS", ["anthropic/claude-haiku-4.5"]);

const TIMEOUT_MS = 30_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const short = (s: string) => s.replace(/\s+/g, " ").slice(0, 300);

/** Try each model in turn; one short retry on "busy" (429/503) before moving on. */
async function tryModels(
  provider: string,
  models: string[],
  call: (model: string) => Promise<Response>,
  pick: (json: any) => string,
): Promise<{ text: string; model: string }> {
  const errors: string[] = [];
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let res: Response;
      try {
        res = await call(model);
      } catch (e: any) {
        errors.push(`${model}: ${e.message}`);
        break;
      }
      if (res.ok) {
        const text = pick(await res.json());
        if (text) {
          if (errors.length) console.warn(`[ai] ${provider} served by ${model} after: ${errors.join(" | ")}`);
          return { text, model };
        }
        errors.push(`${model}: empty response`);
        break;
      }
      const body = short(await res.text());
      errors.push(`${model}: HTTP ${res.status} ${body}`);
      if ((res.status === 429 || res.status === 503) && attempt === 0) {
        await sleep(1500);
        continue;
      }
      break; // retired model (404/400) or other error: next model
    }
  }
  throw new Error(`${provider}: ${errors.join(" | ")}`);
}

// ─── Gemini (Primary) ─────────────────────────────────────────────────────────

async function callGemini(prompt: string, systemInstruction: string | undefined, options: AIOptions = {}): Promise<AIResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");
  const r = await tryModels(
    "Gemini",
    GEMINI_MODELS(),
    (model) =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: options.temperature ?? 0.3, maxOutputTokens: options.maxOutputTokens ?? 2048 },
        }),
      }),
    (json) => (json?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p?.text ?? "").join(""),
  );
  return { text: r.text, provider: "gemini", model: r.model };
}

// ─── OpenAI-style chat APIs: Groq and OpenRouter (Backups) ────────────────────

function chatCall(url: string, headers: Record<string, string>, prompt: string, systemInstruction: string | undefined, options: AIOptions) {
  const messages: Array<{ role: string; content: string }> = [];
  if (systemInstruction) messages.push({ role: "system", content: systemInstruction });
  messages.push({ role: "user", content: prompt });
  return (model: string) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ model, messages, temperature: options.temperature ?? 0.3, max_tokens: options.maxOutputTokens ?? 2048 }),
    });
}
const chatText = (json: any) => String(json?.choices?.[0]?.message?.content ?? "");

async function callGroq(prompt: string, systemInstruction: string | undefined, options: AIOptions = {}): Promise<AIResponse> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY not configured");
  const r = await tryModels(
    "Groq",
    GROQ_MODELS(),
    chatCall("https://api.groq.com/openai/v1/chat/completions", { Authorization: "Bearer " + apiKey }, prompt, systemInstruction, options),
    chatText,
  );
  return { text: r.text, provider: "groq", model: r.model };
}

async function callOpenRouter(prompt: string, systemInstruction: string | undefined, options: AIOptions = {}): Promise<AIResponse> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY not configured");
  const r = await tryModels(
    "OpenRouter",
    OPENROUTER_MODELS(),
    chatCall(
      "https://openrouter.ai/api/v1/chat/completions",
      { Authorization: "Bearer " + apiKey, "HTTP-Referer": "https://ventureapply-ai.vercel.app", "X-Title": "VentureApply AI" },
      prompt,
      systemInstruction,
      options,
    ),
    chatText,
  );
  return { text: r.text, provider: "openrouter", model: r.model };
}

// ─── Router ───────────────────────────────────────────────────────────────────

export class AIError extends Error {
  constructor(message: string, public providersTried: string[] = []) {
    super(message);
    this.name = "AIError";
  }
}

export async function callAI(
  prompt: string,
  systemInstruction?: string,
  options: AIOptions = {},
): Promise<AIResponse> {
  const providers = [
    { fn: callGemini, name: "Gemini" },
    { fn: callGroq, name: "Groq" },
    { fn: callOpenRouter, name: "OpenRouter" },
  ];

  const errors: string[] = [];

  for (const provider of providers) {
    try {
      const result = await provider.fn(prompt, systemInstruction, options);
      return result;
    } catch (error: any) {
      errors.push(error.message);
    }
  }

  // Details go to the server log; users get a plain message.
  console.error("[ai] All AI providers failed:\n" + errors.join("\n"));
  throw new AIError(
    "The AI service is busy or unavailable right now. Please try again in a minute.",
    providers.map((p) => p.name),
  );
}

export async function callAIText(
  prompt: string,
  systemInstruction?: string,
  options: AIOptions = {},
): Promise<string> {
  const result = await callAI(prompt, systemInstruction, options);
  return result.text;
}
