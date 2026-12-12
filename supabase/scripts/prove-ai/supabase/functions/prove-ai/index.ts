/** For local proof only. This function accepts the fake server address, so never deploy it. */
import { z } from 'zod';
import { requestStructured } from '../../../../../functions/_shared/ai.ts';
import { AiError } from '../../../../../functions/_shared/ai-errors.ts';
import { createModel, providerSchema } from '../../../../../functions/_shared/providers.ts';
import { fetchToFake, type Scenario } from '../../../fake-server.ts';

const loadMs = performance.now();
let requestNumber = 0;

const bodySchema = z.strictObject({
  provider: providerSchema,
  apiKey: z.string(),
  tier: z.enum(['fast', 'strong']).optional(),
  timeoutMs: z.number().optional(),
  fake: z.strictObject({ origin: z.string(), scenario: z.string() }).optional(),
});

const schema = z.strictObject({
  columns: z.array(
    z.strictObject({
      name: z.string(),
      type: z.enum(['text', 'number', 'rupiah', 'percent', 'date']),
      role: z.enum(['time', 'category', 'value', 'key', 'ignore']),
      display_name: z.string().nullable(),
    }),
  ),
});

Deno.serve(async (req) => {
  requestNumber++;
  const { provider, apiKey, tier, timeoutMs, fake } = bodySchema.parse(await req.json());
  const start = performance.now();
  const measure = () => ({
    requestNumber,
    loadMs: Math.round(loadMs),
    callMs: Math.round(performance.now() - start),
  });
  try {
    const ready = createModel(
      { provider, apiKey, tier },
      fake && fetchToFake(fake.origin, fake.scenario as Scenario),
    );
    const { result, tokens } = await requestStructured({
      ready,
      schema,
      timeoutMs,
      instructions: 'Decide the type and role of every column. Fill display_name with a tidy name.',
      data: JSON.stringify({ columns: ['Tgl', 'Total'], sample: [['12/12/2026', 'Rp 50.000']] }),
    });
    return Response.json({ result, tokens, measure: measure() });
  } catch (e) {
    if (e instanceof AiError) {
      return Response.json({
        code: e.code,
        message: e.message,
        detail: e.detail,
        measure: measure(),
      });
    }
    return Response.json({ code: 'unknown', kind: (e as Error)?.name, measure: measure() });
  }
});
