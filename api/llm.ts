const EVREN_BASE_URL = 'https://evren-llmapi.ssyz.org.tr/v1';

interface ModelSpec {
  id: string;
  reasoningOff: boolean;
  supportsJson: boolean;
  minMaxTokens?: number;
}

const EVREN_MODELS: readonly ModelSpec[] = [
  { id: 'qwen3-vl-30b', reasoningOff: false, supportsJson: true },
  { id: 'qwen3.8-flash-next', reasoningOff: true, supportsJson: true },
  { id: 'deepseek-v4.1-flash', reasoningOff: true, supportsJson: true },
  { id: 'gemma-4-26b-moe', reasoningOff: false, supportsJson: true, minMaxTokens: 2500 },
];

interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface LlmRequestBody {
  messages?: ChatMessageInput[];
  jsonMode?: boolean;
  stream?: boolean;
  temperature?: number;
  maxTokens?: number;
}

function stripThinkTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function buildPayload(spec: ModelSpec, body: LlmRequestBody, temperature: number, maxTokens: number, stream: boolean) {
  const effectiveMaxTokens = spec.minMaxTokens ? Math.max(maxTokens, spec.minMaxTokens) : maxTokens;
  const payload: Record<string, unknown> = {
    model: spec.id,
    messages: body.messages,
    temperature,
    max_tokens: effectiveMaxTokens,
    stream,
  };
  if (spec.reasoningOff) {
    payload.reasoning_effort = 'none';
  }
  if (body.jsonMode && spec.supportsJson && !stream) {
    payload.response_format = { type: 'json_object' };
  }
  return payload;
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
  const maxTokens = typeof body.maxTokens === 'number' ? body.maxTokens : 2400;
  const wantsStream = Boolean(body.stream) && !body.jsonMode;

  let lastStatus = 502;
  let lastError = 'EVREN LLM servisine ulaşılamadı.';

  for (const spec of EVREN_MODELS) {
    const controller = new AbortController();
    const timeoutMs = wantsStream ? 8_000 : maxTokens > 2500 ? 40_000 : 25_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const payload = buildPayload(spec, body, temperature, maxTokens, wantsStream);

      const upstream = await fetch(`${EVREN_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        clearTimeout(timer);
        const errData = (await upstream.json().catch(() => null)) as {
          error?: { message?: string; code?: string };
        } | null;
        lastStatus = upstream.status;
        lastError = errData?.error?.message || `EVREN API hatası (${upstream.status})`;
        if (upstream.status === 401 || upstream.status === 402 || upstream.status === 403) {
          return Response.json({ error: lastError, code: errData?.error?.code }, { status: upstream.status });
        }
        continue;
      }

      if (wantsStream && upstream.body) {
        clearTimeout(timer);
        const streamTimer = setTimeout(() => controller.abort(), 60_000);
        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        const encoder = new TextEncoder();

        const stream = new ReadableStream<Uint8Array>({
          async start(ctrl) {
            let buffer = '';
            try {
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const rawLine of lines) {
                  const line = rawLine.trim();
                  if (!line.startsWith('data:')) continue;
                  const dataStr = line.slice(5).trim();
                  if (!dataStr || dataStr === '[DONE]') continue;
                  try {
                    const parsed = JSON.parse(dataStr) as {
                      choices?: Array<{ delta?: { content?: string | null } }>;
                    };
                    const delta = parsed?.choices?.[0]?.delta?.content;
                    if (delta) {
                      ctrl.enqueue(encoder.encode(delta));
                    }
                  } catch {
                    /* kısmi/bozuk SSE satırını atla */
                  }
                }
              }
            } catch (err) {
              ctrl.error(err);
            } finally {
              clearTimeout(streamTimer);
              ctrl.close();
            }
          },
          cancel() {
            clearTimeout(streamTimer);
            controller.abort();
            void reader.cancel();
          },
        });

        return new Response(stream, {
          status: 200,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'X-Accel-Buffering': 'no',
            'X-Evren-Model': spec.id,
          },
        });
      }

      const data = (await upstream.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      } | null;
      clearTimeout(timer);

      const rawContent = data?.choices?.[0]?.message?.content;
      const text = rawContent ? stripThinkTags(rawContent) : '';
      if (text) {
        return Response.json({ text, model: spec.id }, { status: 200 });
      }
      lastError = 'Model boş yanıt döndürdü.';
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        lastStatus = 504;
        lastError = 'Sunucu yanıt süresi aşıldı.';
      } else {
        lastError = err instanceof Error ? err.message : 'Ağ hatası';
      }
    }
  }

  return Response.json({ error: lastError }, { status: lastStatus });
}
