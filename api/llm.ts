const EVREN_BASE_URL = 'https://evren-llmapi.ssyz.org.tr/v1';
const EVREN_MODELS = ['qwen3.8-flash-next', 'deepseek-v4.1-flash', 'gemma-4-26b-moe', 'auto'] as const;

interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LlmRequestBody {
  messages?: ChatMessageInput[];
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}

function stripThinkTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = (process.env.EVREN_API_KEY || '').trim();
  if (!apiKey) {
    return Response.json(
      { error: 'EVREN_API_KEY ortam değişkeni sunucuda tanımlı değil.' },
      { status: 500 },
    );
  }

  let body: LlmRequestBody;
  try {
    body = (await request.json()) as LlmRequestBody;
  } catch {
    return Response.json({ error: 'Geçersiz JSON isteği.' }, { status: 400 });
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return Response.json({ error: 'Mesaj listesi boş olamaz.' }, { status: 400 });
  }

  const temperature = typeof body.temperature === 'number' ? body.temperature : 0.8;
  const maxTokens = typeof body.maxTokens === 'number' ? body.maxTokens : 3000;

  let lastStatus = 502;
  let lastError = 'EVREN LLM servisine ulaşılamadı.';

  for (const model of EVREN_MODELS) {
    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      };
      if (body.jsonMode) {
        payload.response_format = { type: 'json_object' };
      }

      const upstream = await fetch(`${EVREN_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
      });

      const data = (await upstream.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string | null } }>;
        error?: { message?: string; code?: string };
      } | null;

      if (!upstream.ok) {
        lastStatus = upstream.status;
        lastError = data?.error?.message || `EVREN API hatası (${upstream.status})`;
        // Kimlik doğrulama / yetki / kredi hatalarında diğer modelleri denemeye gerek yok
        if (upstream.status === 401 || upstream.status === 402 || upstream.status === 403) {
          return Response.json({ error: lastError, code: data?.error?.code }, { status: upstream.status });
        }
        continue;
      }

      const rawContent = data?.choices?.[0]?.message?.content;
      const text = rawContent ? stripThinkTags(rawContent) : '';
      if (text) {
        return Response.json({ text, model }, { status: 200 });
      }
      lastError = 'Model boş yanıt döndürdü.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Ağ hatası';
    }
  }

  return Response.json({ error: lastError }, { status: lastStatus });
}
