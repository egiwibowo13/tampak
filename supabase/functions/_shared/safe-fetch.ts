/**
 * Address guard for every call to an AI provider (SSRF, plan 2.2 item 4).
 *
 * No environment variable loosens these rules. Tests replace `baseFetch` in code, and the
 * replacement is only called after the address passed the same checks.
 */

export const DEFAULT_HOSTS = [
  'api.anthropic.com',
  'api.openai.com',
  'generativelanguage.googleapis.com',
  'api.deepseek.com',
  'api.z.ai',
  'open.bigmodel.cn',
  'openrouter.ai',
] as const;

export type BaseFetch = (url: string, init: RequestInit) => Promise<Response>;

/** The message never contains the address, because an address can carry credentials. */
export class AddressRejected extends Error {
  override readonly name = 'AddressRejected';
}

/** Plain public host name: at least two labels and an alphabetic TLD, so an IP never matches. */
const HOST_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const INTERNAL_TLD = /\.(?:local|localhost|internal|intranet|lan|home|corp|test|invalid|example)$/;

/** `AI_ALLOWED_HOSTS` is comma separated. A bad value fails at start instead of being ignored. */
export function readAllowedHosts(value: string | undefined): ReadonlySet<string> {
  if (value === undefined || value.trim() === '') return new Set(DEFAULT_HOSTS);
  const hosts = value.split(',').map((h) => h.trim().toLowerCase());
  for (const h of hosts) {
    if (!HOST_PATTERN.test(h) || INTERNAL_TLD.test(h)) {
      throw new Error('AI_ALLOWED_HOSTS may only hold public host names, separated by commas');
    }
  }
  return new Set(hosts);
}

export function checkAddress(address: string | URL, allowed: ReadonlySet<string>): URL {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (!url) throw new AddressRejected('invalid address');
  if (url.protocol !== 'https:') throw new AddressRejected('https only');
  if (url.username !== '' || url.password !== '') throw new AddressRejected('has credentials');
  if (url.port !== '') throw new AddressRejected('port not allowed');
  if (!HOST_PATTERN.test(url.hostname)) throw new AddressRejected('host is not a domain name');
  if (!allowed.has(url.hostname)) throw new AddressRejected('host not allowed');
  return url;
}

const networkFetch: BaseFetch = (url, init) => fetch(url, init);

export function createSafeFetch(
  allowed: ReadonlySet<string>,
  baseFetch: BaseFetch = networkFetch,
): typeof globalThis.fetch {
  return async (input, init) => {
    // A `Request` carries its own redirect mode and headers, and the SDK does not use one.
    if (input instanceof Request) throw new AddressRejected('request object not supported');
    const url = checkAddress(input, allowed);
    const response = await baseFetch(url.href, { ...init, redirect: 'manual' });
    if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
      await response.body?.cancel();
      throw new AddressRejected('redirect not followed');
    }
    return response;
  };
}
