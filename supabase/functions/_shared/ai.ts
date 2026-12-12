import { generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output } from 'ai';
import type { z } from 'zod';
import { AiError, toAiError } from './ai-errors.ts';
import type { ReadyModel } from './providers.ts';

/** A function may run 150 seconds on the free plan, including one retry. */
const TIMEOUT_MS = 100_000;
const MAX_OUTPUT_TOKENS = 16_000;

export type StructuredRequest<T> = {
  ready: ReadyModel;
  /** Optional fields in the schema are rejected by OpenAI strict mode. Use `nullable`. */
  schema: z.ZodType<T>;
  instructions: string;
  /** User content. Sent apart from the instructions because Excel cells may hold commands. */
  data: string;
  timeoutMs?: number;
};

export type StructuredResult<T> = { result: T; tokens: { input: number; output: number } };

/** No second call when the answer was cut off or filtered, because the result would be the same. */
function canRetry(e: unknown): boolean {
  if (NoOutputGeneratedError.isInstance(e)) return true;
  return (
    NoObjectGeneratedError.isInstance(e) &&
    e.finishReason !== 'length' &&
    e.finishReason !== 'content-filter'
  );
}

/** Calls the provider and validates the answer. Every failure becomes an `AiError`. */
export async function requestStructured<T>(
  request: StructuredRequest<T>,
): Promise<StructuredResult<T>> {
  const { ready, schema, data, timeoutMs = TIMEOUT_MS } = request;
  const output = Output.object({ schema });
  let instructions = request.instructions;
  if (ready.schemaInInstructions) {
    const format = await output.responseFormat;
    const jsonSchema = format?.type === 'json' ? format.schema : undefined;
    instructions += `\n\nReply with a single JSON object that matches this JSON Schema:\n${JSON.stringify(jsonSchema)}`;
  }

  const tokens = { input: 0, output: 0 };
  const signal = AbortSignal.timeout(timeoutMs);
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await generateText({
        model: ready.model,
        instructions,
        prompt: data,
        output,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        maxRetries: 0,
        abortSignal: signal,
        providerOptions: ready.providerOptions,
        telemetry: { isEnabled: false },
        // By default SDK warnings are printed to the log.
        onWarning: () => {},
      });
      tokens.input += answer.usage.inputTokens ?? 0;
      tokens.output += answer.usage.outputTokens ?? 0;
      return { result: answer.output, tokens };
    } catch (e) {
      if (signal.aborted) {
        throw new AiError({ provider: ready.provider, reason: 'timeout', status: null });
      }
      if (attempt === 2 || !canRetry(e)) throw toAiError(e, ready.provider);
      if (NoObjectGeneratedError.isInstance(e)) {
        tokens.input += e.usage?.inputTokens ?? 0;
        tokens.output += e.usage?.outputTokens ?? 0;
      }
    }
  }
}
