// Public-safe catalog of 13 free-tier / local AI providers (zero hardcoded secrets).
// Ported from Uranium so Uranium's Brain & Body can route across free endpoints whenever env vars are set.

export const FREE_AI_PROVIDERS = [
  { id: "ollama-local", name: "Ollama Local (Offline)", envVars: ["OLLAMA_MODEL"], baseUrl: "http://127.0.0.1:11434/v1", defaultModel: "qwen2.5-coder:7b", freeQuota: "Unlimited local inference" },
  { id: "gemini-free", name: "Google Gemini Free", envVars: ["GEMINI_API_KEY"], baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", defaultModel: "gemini-3.5-flash-lite", freeQuota: "Free tier on Flash / Flash-Lite" },
  { id: "cerebras", name: "Cerebras Inference", envVars: ["CEREBRAS_API_KEY"], baseUrl: "https://api.cerebras.ai/v1", defaultModel: "gpt-oss-120b", freeQuota: "1M tokens/day free" },
  { id: "groq", name: "Groq Cloud", envVars: ["GROQ_API_KEY"], baseUrl: "https://api.groq.com/openai/v1", defaultModel: "openai/gpt-oss-120b", freeQuota: "30 RPM, 1K req/day" },
  { id: "nvidia", name: "NVIDIA NIM Catalog", envVars: ["NVIDIA_API_KEY"], baseUrl: "https://integrate.api.nvidia.com/v1", defaultModel: "nvidia/nemotron-3.5-lightning-30b-a3b", freeQuota: "Free prototyping credits" },
  { id: "openrouter", name: "OpenRouter :free", envVars: ["OPENROUTER_API_KEY"], baseUrl: "https://openrouter.ai/api/v1", defaultModel: "openrouter/free", freeQuota: "Free :free model tier" },
  { id: "sambanova", name: "SambaNova Cloud", envVars: ["SAMBANOVA_API_KEY"], baseUrl: "https://api.sambanova.ai/v1", defaultModel: "Meta-Llama-3.3-70B-Instruct", freeQuota: "20 RPM, 200K tokens/day" },
  { id: "mistral", name: "Mistral Free Mode", envVars: ["MISTRAL_API_KEY"], baseUrl: "https://api.mistral.ai/v1", defaultModel: "mistral-small-latest", freeQuota: "Free mode enabled" },
  { id: "github-models", name: "GitHub Models", envVars: ["GITHUB_MODELS_TOKEN", "GITHUB_TOKEN"], baseUrl: "https://models.github.ai/inference", defaultModel: "openai/gpt-4o-mini", freeQuota: "Free tier with GitHub account" },
  { id: "huggingface", name: "Hugging Face Router", envVars: ["HF_TOKEN"], baseUrl: "https://router.huggingface.co/v1", defaultModel: "Qwen/Qwen2.5-72B-Instruct", freeQuota: "Free monthly credits" },
  { id: "cloudflare", name: "Cloudflare Workers AI", envVars: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"], baseUrl: "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1", defaultModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", freeQuota: "10,000 neurons/day free" },
  { id: "cohere", name: "Cohere Trial", envVars: ["COHERE_API_KEY"], baseUrl: "https://api.cohere.ai/compatibility/v1", defaultModel: "command-a-03-2025", freeQuota: "1,000 calls/month" },
  { id: "pollinations", name: "Pollinations.ai (No Key)", envVars: ["POLLINATIONS_ENABLED"], baseUrl: "https://text.pollinations.ai/openai", defaultModel: "openai", freeQuota: "Zero-key public endpoint" }
];

export function isFreeProviderConfigured(provider, env = process.env) {
  if (provider.id === "ollama-local") return Boolean(env.OLLAMA_MODEL || env.OLLAMA_BASE_URL);
  if (provider.id === "github-models") return Boolean(env.GITHUB_MODELS_TOKEN || env.GITHUB_TOKEN);
  if (provider.id === "cloudflare") return Boolean(env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID);
  if (provider.id === "pollinations") return env.POLLINATIONS_ENABLED === "1" || env.POLLINATIONS_ENABLED === "true";
  return provider.envVars.some((k) => Boolean(env[k]));
}

export function getFreeAiStatus(env = process.env) {
  return FREE_AI_PROVIDERS.map((p) => ({
    id: p.id,
    name: p.name,
    defaultModel: p.defaultModel,
    freeQuota: p.freeQuota,
    configured: isFreeProviderConfigured(p, env)
  }));
}
