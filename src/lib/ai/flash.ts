// The public performance API receives only the model name. Do not send
// credentials, prompts or installation information to the health check.
export const FLASH = "deepseek/deepseek-v4.1-flash-1214";
export const BACKUP = "deepseek/deepseek-v4.1-flash";
const pools: Record<string, [string, number, number, number][]> = {
  [FLASH]: [["relace/fp4", .08, .1, .006], ["wafer/us", .036, .5, .01], ["morph/fp8", .1, .4, .003],
    ["cohere/fp8", .1, .5, .0025], ["particle-ai/us", .05, .9, .003]],
  [BACKUP]: [["relace/fp4", .15, .2, .02], ["wafer/mxfp4", .19, .65, .012], ["cohere/fp8", .195, .66, .003]],
};
type Endpoint = {
  tag: string; status: number; uptime_last_5m: number; uptime_last_30m: number; uptime_last_1d: number;
  pricing?: { prompt?: string; completion?: string; input_cache_read?: string; discount?: number; overrides?: unknown[] };
  supported_parameters?: string[];
  throughput_last_30m?: { p50?: number } | null;
};
const health = new Map<string, { until: number; endpoints: Endpoint[] }>();
async function endpoints(model: string): Promise<Endpoint[]> {
  const cached = health.get(model);
  if (cached && cached.until > Date.now()) return cached.endpoints;
  const response = await fetch("https://openrouter.ai/api/v1/models/" + model + "/endpoints", {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) return [];
  const { data } = await response.json();
  if (data?.id !== model || !Array.isArray(data.endpoints)) return [];
  const rows: Endpoint[] = data.endpoints;
  health.set(model, { until: Date.now() + 60_000, endpoints: rows });
  return rows;
}

export function eligible(model: string, rows: Endpoint[], required: string[]) {
  return pools[model].filter(([tag, input, output, cache]) => rows.some(e => {
    const cost = e?.pricing;
    return e?.tag === tag && e.status === 0 && e.uptime_last_5m === 100 &&
      e.uptime_last_30m === 100 && e.uptime_last_1d === 100 && cost?.discount === 0 &&
      !cost.overrides?.length && Number(cost.prompt) > 0 && Number(cost.completion) > 0 &&
      Number(cost.prompt) <= input / 1e6 && Number(cost.completion) <= output / 1e6 &&
      Number(cost.input_cache_read) >= 0 && Number(cost.input_cache_read) <= cache / 1e6 &&
      (e.throughput_last_30m?.p50 == null || e.throughput_last_30m.p50 >= 150) &&
      required.every(key => e.supported_parameters?.includes(key));
  })).map(([tag]) => tag);
}

// Retry only before a successful HTTP response. The caller owns the response
// stream and must never replay a partial response or an agent action.
export async function completion(key: string, body: Record<string, unknown>, signal: AbortSignal) {
  const managed = body.model === FLASH;
  const required = [...(body.tools ? ["tools"] : []), ...(body.response_format ? ["response_format"] : [])];
  for (const model of managed ? [FLASH, BACKUP] : [body.model]) {
    signal.throwIfAborted();
    let request = body;
    if (managed) {
      const only = eligible(String(model), await endpoints(String(model)).catch(() => []), required);
      if (!only.length) continue;
      const caps = pools[String(model)].filter(([tag]) => only.includes(tag));
      request = { ...body, model, provider: {
        only, order: only, allow_fallbacks: true, require_parameters: true,
        max_price: { prompt: Math.max(...caps.map(c => c[1])), completion: Math.max(...caps.map(c => c[2])) },
      } };
    }
    signal.throwIfAborted();
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
        body: JSON.stringify(request), signal, cache: "no-store", redirect: "error",
      });
      if (managed && model === FLASH && [408, 429, 500, 502, 503, 504, 529].includes(response.status)) {
        await response.body?.cancel().catch(() => {});
        continue;
      }
      return { response, model: String(model) };
    } catch (error) {
      if (!managed || signal.aborted || model !== FLASH || !(error instanceof TypeError)) throw error;
    }
  }
  throw new Error("No eligible provider");
}
