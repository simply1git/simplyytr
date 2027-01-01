/**
 * Centralized High-Performance LLM Client (SIMPLYYTR SOTA 2026)
 * Features Model Routing, Exponential Backoff Retries, JSON Parsing, and Strict Failure Handling.
 *
 * Provider selection is explicit per configured key:
 *   - GROQ_API_KEY   -> Groq OpenAI-compatible chat completions
 *   - GEMINI_API_KEY -> Google Gemini generateContent REST API (used only when GROQ_API_KEY is absent)
 * A Gemini key is never sent to the Groq endpoint.
 */

export type ModelTier = 'FAST_EXTRACTION' | 'REASONING_AND_CRITIQUE';

const GROQ_MODEL_ROUTING: Record<ModelTier, string> = {
  FAST_EXTRACTION: 'llama-3.1-8b-instant',
  REASONING_AND_CRITIQUE: 'llama-3.3-70b-versatile'
};

const GEMINI_MODEL_ROUTING: Record<ModelTier, string> = {
  FAST_EXTRACTION: 'gemini-2.0-flash-lite',
  REASONING_AND_CRITIQUE: 'gemini-2.0-flash'
};

export interface LLMRequestOptions {
  tier?: ModelTier;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  systemPrompt?: string;
  maxRetries?: number;
  timeoutMs?: number;
}

type LLMProvider = 'groq' | 'gemini';

function resolveProvider(): { provider: LLMProvider; apiKey: string } | null {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) return { provider: 'groq', apiKey: groqKey };
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) return { provider: 'gemini', apiKey: geminiKey };
  return null;
}

function extractResponseContent(provider: LLMProvider, data: any): string {
  if (provider === 'groq') {
    return data?.choices?.[0]?.message?.content || '';
  }
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('');
}

/**
 * Unified LLM execution with exponential backoff and typed error boundaries.
 */
export async function executeLLM<T = any>(
  prompt: string,
  options: LLMRequestOptions = {}
): Promise<T> {
  const resolved = resolveProvider();
  if (!resolved) {
    throw new Error('LLM Execution Aborted: Missing GROQ_API_KEY / GEMINI_API_KEY in environment.');
  }
  const { provider, apiKey } = resolved;
  const providerLabel = provider === 'groq' ? 'Groq' : 'Gemini';

  const tier = options.tier || 'REASONING_AND_CRITIQUE';
  const model = provider === 'groq' ? GROQ_MODEL_ROUTING[tier] : GEMINI_MODEL_ROUTING[tier];
  const maxRetries = options.maxRetries ?? 2;
  const timeoutMs = options.timeoutMs ?? 18000;
  const jsonMode = options.jsonMode ?? true;
  const temperature = options.temperature ?? 0.7;
  const maxTokens = options.maxTokens ?? 2048;
  const systemPrompt = options.systemPrompt || 'You are the Top 1% YouTube Growth Scientist and Copywriting Critic. Output strict valid JSON.';

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), timeoutMs);

      let res: Response;
      if (provider === 'groq') {
        res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: prompt }
            ],
            temperature,
            max_tokens: maxTokens,
            response_format: jsonMode ? { type: 'json_object' } : undefined
          }),
          signal: controller.signal
        });
      } else {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: {
            'x-goog-api-key': apiKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              maxOutputTokens: maxTokens,
              responseMimeType: jsonMode ? 'application/json' : 'text/plain'
            }
          }),
          signal: controller.signal
        });
      }

      if (!res.ok) {
        const errText = await res.text();
        const isRateLimit = res.status === 429;
        const isTransient = res.status >= 500;

        if ((isRateLimit || isTransient) && attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000 + Math.random() * 500;
          console.warn(`[LLMClient] ${providerLabel} attempt ${attempt + 1} failed (${res.status}). Retrying in ${Math.round(delay)}ms...`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }

        throw new Error(`${providerLabel} API Error (${res.status}): ${errText}`);
      }

      const data = await res.json();
      const rawContent = extractResponseContent(provider, data).trim();

      if (!rawContent) {
        throw new Error(`${providerLabel} returned an empty response.`);
      }

      if (jsonMode) {
        const cleaned = rawContent
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/, '')
          .replace(/\s*```$/, '')
          .trim();
        return JSON.parse(cleaned) as T;
      }

      return rawContent as unknown as T;

    } catch (err: any) {
      lastError = err;
      if (attempt < maxRetries && err.name === 'AbortError') {
        console.warn(`[LLMClient] ${providerLabel} attempt ${attempt + 1} timed out after ${timeoutMs}ms. Retrying...`);
        await new Promise(r => setTimeout(r, 1000));
        continue;
      }
      if (attempt === maxRetries) {
        break;
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw lastError || new Error('LLM execution failed after retries.');
}
