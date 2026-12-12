/** AES 256 GCM for user API keys. The user id is bound as additional data (RI 11.5). */

export type EncryptedSecret = { ciphertext: string; iv: string; key_version: number };

export type Keyring = { current: number; keys: ReadonlyMap<number, CryptoKey> };

const encodeBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decodeBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * Reads every `TAMPAK_KEK_V{n}`. The highest version encrypts. Throws at start on a missing or
 * malformed key, without repeating the value.
 */
export async function readKeyring(env: Record<string, string>): Promise<Keyring> {
  const keys = new Map<number, CryptoKey>();
  for (const [name, value] of Object.entries(env)) {
    const match = /^TAMPAK_KEK_V([1-9]\d{0,3})$/.exec(name);
    if (!match) continue;
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = decodeBase64(value);
    } catch {
      throw new Error(`${name} is not valid base64`);
    }
    if (bytes.length !== 32) throw new Error(`${name} must be 32 bytes in base64`);
    keys.set(
      Number(match[1]),
      await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']),
    );
  }
  if (keys.size === 0) throw new Error('TAMPAK_KEK_V1 is not set');
  return { current: Math.max(...keys.keys()), keys };
}

export async function encryptSecret(
  ring: Keyring,
  secret: string,
  userId: string,
): Promise<EncryptedSecret> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(userId) },
    ring.keys.get(ring.current) as CryptoKey,
    new TextEncoder().encode(secret),
  );
  return {
    ciphertext: encodeBase64(new Uint8Array(sealed)),
    iv: encodeBase64(iv),
    key_version: ring.current,
  };
}

export async function decryptSecret(
  ring: Keyring,
  { ciphertext, iv, key_version }: EncryptedSecret,
  userId: string,
): Promise<string> {
  const key = ring.keys.get(key_version);
  if (!key) throw new Error(`TAMPAK_KEK_V${key_version} is not set`);
  const opened = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeBase64(iv), additionalData: new TextEncoder().encode(userId) },
    key,
    decodeBase64(ciphertext),
  );
  return new TextDecoder().decode(opened);
}
