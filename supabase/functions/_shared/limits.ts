/** Hourly (K9) and monthly AI call limits, counted from `ai_usage`. */
import { AppError } from '../../../packages/core/src/contracts/errors.ts';
import type { Provider } from './providers.ts';

export const CALLS_PER_HOUR = 60;
const HOUR_MS = 60 * 60 * 1000;
/** WIB. A "month" is the calendar month the users live in. */
const ZONE_MS = 7 * HOUR_MS;

export type UsageStore = {
  countCalls(userId: string, since: Date): Promise<number>;
  monthlyLimit(userId: string): Promise<number | null>;
  /** Returns the id of the new row. */
  recordCall(userId: string, feature: string, provider: Provider): Promise<string>;
};

export function monthStart(now: Date): Date {
  const local = new Date(now.getTime() + ZONE_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - ZONE_MS);
}

async function checkLimits(store: UsageStore, userId: string, now: Date, ownCall: number) {
  const hourly = await store.countCalls(userId, new Date(now.getTime() - HOUR_MS));
  if (hourly + ownCall > CALLS_PER_HOUR)
    throw new AppError(
      'ai_limit_reached',
      `Batas ${CALLS_PER_HOUR} panggilan AI per jam sudah tercapai. Coba lagi nanti.`,
    );
  const limit = await store.monthlyLimit(userId);
  if (limit !== null && (await store.countCalls(userId, monthStart(now))) + ownCall > limit)
    throw new AppError(
      'ai_limit_reached',
      'Batas AI bulananmu sudah tercapai. Naikkan batasnya di pengaturan, atau tunggu bulan depan.',
    );
}

/**
 * Call before every request to a provider. The call is recorded first and counted again, so
 * requests sent at the same moment cannot all slip under the limit. A request that is already over
 * the limit is not recorded. Returns the id of the recorded call.
 */
export async function reserveCall(
  store: UsageStore,
  userId: string,
  feature: string,
  provider: Provider,
  now: Date,
): Promise<string> {
  await checkLimits(store, userId, now, 1);
  const id = await store.recordCall(userId, feature, provider);
  await checkLimits(store, userId, now, 0);
  return id;
}
