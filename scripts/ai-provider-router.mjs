// Zero-dependency free-tier AI provider fallback router for DharmaVerse / Uranium.
// Order: Gemini -> Groq -> OpenRouter (:free only) -> Hugging Face Router.
// Never logs API keys or Authorization headers.

export function getConfiguredProviders(env = process.env) {
  const providers = [];
  if (String(env.GEMINI_API_KEY || "").trim()) providers.push("gemini");
  if (String(env.GROQ_API_KEY || "").trim()) providers.push("groq");
  if (String(env.OPENROUTER_API_KEY || "").trim()) providers.push("openrouter");
  if (String(env.HF_TOKEN || "").trim()) providers.push("huggingface");
  return providers;
}

function stripJsonFences(raw) {
  return String(raw || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

function parseJsonLoose(raw) {
  const cleaned = stripJsonFences(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Model response did not contain valid JSON");
  }
}

async function fetchWithTimeout(url, options, timeoutMs = 45000, fetchFn = fetch) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { ...options, signal: ctrl.signal });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status}: ${body.slice(0, 180)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini({ prompt, system, schema, temperature, maxTokens, env, fetchFn, jsonMode }) {
  const apiKey = String(env.GEMINI_API_KEY || "").trim();
  const model = String(env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const generationConfig = { temperature, maxOutputTokens: maxTokens };
  if (jsonMode) {
    generationConfig.responseMimeType = "application/json";
    if (schema) generationConfig.responseSchema = schema;
  }
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig
  };
  if (system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }
  const data = await fetchWithTimeout(
    url,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    45000,
    fetchFn
  );
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  if (!text) throw new Error("Empty response text");
  return { text, provider: "gemini", model };
}

async function callOpenAiCompat({
  provider,
  url,
  apiKey,
  model,
  extraHeaders,
  prompt,
  system,
  temperature,
  maxTokens,
  jsonMode,
  fetchFn
}) {
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });
  const body = { model, messages, temperature, max_tokens: maxTokens };
  if (jsonMode && provider !== "openrouter") body.response_format = { type: "json_object" };
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    ...(extraHeaders || {})
  };
  const data = await fetchWithTimeout(
    url,
    { method: "POST", headers, body: JSON.stringify(body) },
    45000,
    fetchFn
  );
  const msg = data?.choices?.[0]?.message || {};
  const text = (
    typeof msg.content === "string"
      ? msg.content
      : Array.isArray(msg.content)
        ? msg.content.map((c) => (typeof c === "string" ? c : c?.text || "")).join(String.fromCharCode(10))
        : ""
  ).trim() || String(msg.reasoning || msg.reasoning_content || "").trim();
  if (!text) throw new Error("Empty response text");
  return { text, provider, model };
}


let cachedGroqModel = null;
async function resolveGroqModel(apiKey, env, fetchFn) {
  const explicit = String(env.GROQ_MODEL || "").trim();
  if (explicit) return explicit;
  if (cachedGroqModel) return cachedGroqModel;
  const data = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/models",
    { method: "GET", headers: { Authorization: `Bearer ${apiKey}` } },
    20000,
    fetchFn
  );
  const skip = /whisper|tts|orpheus|guard|embed|playai|distil|compound|safeguard/i;
  const ids = (Array.isArray(data?.data) ? data.data : [])
    .filter((m) => m && m.id && !skip.test(m.id))
    .map((m) => String(m.id));
  const prefs = [
    /llama-4.*70b|llama-4-maverick|llama-4-scout/i,
    /qwen.*32b|qwen/i,
    /gpt-oss-120b|gpt-oss-20b/i,
    /llama-3.3|llama-3.1-70b|llama-3.1-8b/i,
    /gemma/i
  ];
  let picked = null;
  for (const re of prefs) {
    picked = ids.find((id) => re.test(id));
    if (picked) break;
  }
  picked = picked || ids[0];
  if (!picked) throw new Error("No active chat models returned by Groq /models");
  cachedGroqModel = picked;
  return picked;
}

async function callProvider(provider, opts) {
  const env = opts.env || process.env;
  if (provider === "gemini") return callGemini(opts);
  if (provider === "groq") {
    const apiKey = String(env.GROQ_API_KEY || "").trim();
    const model = await resolveGroqModel(apiKey, env, opts.fetchFn || fetch);
    return callOpenAiCompat({
      ...opts,
      provider: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      apiKey,
      model
    });
  }
  if (provider === "openrouter") {
    const requestedModel = String(env.OPENROUTER_MODEL || "openrouter/free").trim();
    const safeFreeModel = requestedModel.endsWith(":free") || requestedModel === "openrouter/free"
      ? requestedModel
      : "openrouter/free";
    const orOpts = {
      ...opts,
      provider: "openrouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: String(env.OPENROUTER_API_KEY || "").trim(),
      model: safeFreeModel,
      maxTokens: Math.max(opts.maxTokens || 2560, 3500),
      extraHeaders: {
        "HTTP-Referer": "https://github.com/chandan22-cell/dharmaverse",
        "X-Title": "Uranium Sovereign Core"
      }
    };
    try {
      return await callOpenAiCompat(orOpts);
    } catch (firstErr) {
      if (String(firstErr?.message || "").includes("Empty response text")) {
        return await callOpenAiCompat(orOpts);
      }
      throw firstErr;
    }
  }
  if (provider === "huggingface") {
    return callOpenAiCompat({
      ...opts,
      provider: "huggingface",
      url: "https://router.huggingface.co/v1/chat/completions",
      apiKey: String(env.HF_TOKEN || "").trim(),
      model: String(env.HF_MODEL || "Qwen/Qwen2.5-72B-Instruct").trim()
    });
  }
  throw new Error(`Unknown provider: ${provider}`);
}

export async function generateTextWithFallback({
  prompt,
  system = "",
  temperature = 0.55,
  maxTokens = 2560,
  jsonMode = false,
  schema = null,
  env = process.env,
  preferProviders = null,
  fetchFn = fetch
} = {}) {
  const configured = getConfiguredProviders(env);
  const order = Array.isArray(preferProviders) && preferProviders.length > 0
    ? preferProviders.filter((p) => configured.includes(p))
    : configured;
  if (order.length === 0) {
    throw new Error("No AI provider API keys configured (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, HF_TOKEN).");
  }
  const attempts = [];
  for (const provider of order) {
    try {
      const result = await callProvider(provider, {
        prompt,
        system,
        schema,
        temperature,
        maxTokens,
        jsonMode,
        env,
        fetchFn
      });
      attempts.push({ provider, ok: true });
      return { ...result, attempts };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      attempts.push({ provider, ok: false, error: message });
      console.log(`[ai-router] ${provider} failed, trying next: ${message}`);
    }
  }
  throw new Error(`All configured AI providers failed: ${attempts.map((a) => `${a.provider}=${a.error}`).join(" | ")}`);
}

export async function generateJsonWithFallback(options = {}) {
  const res = await generateTextWithFallback({ ...options, jsonMode: true });
  return { ...res, data: parseJsonLoose(res.text) };
}
