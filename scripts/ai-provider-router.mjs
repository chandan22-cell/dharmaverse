// Zero-dependency Gemini AI helper for DharmaVerse / Uranium Sovereign Core.
// Never logs API keys.

export function getConfiguredProviders(env = process.env) {
  return String(env.GEMINI_API_KEY || "").trim() ? ["gemini"] : [];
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

export async function generateTextWithFallback({
  prompt,
  system = "",
  temperature = 0.55,
  maxTokens = 2560,
  jsonMode = false,
  schema = null,
  env = process.env,
  fetchFn = fetch
} = {}) {
  const apiKey = String(env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }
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
  return { text, provider: "gemini", model, attempts: [{ provider: "gemini", ok: true }] };
}

export async function generateJsonWithFallback(options = {}) {
  const res = await generateTextWithFallback({ ...options, jsonMode: true });
  return { ...res, data: parseJsonLoose(res.text) };
}
