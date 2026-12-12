import type { InputFile } from '@tampak/core';

export function toFile(data: Uint8Array | string, name = 'file', size?: number): InputFile {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return {
    name,
    size: size ?? bytes.byteLength,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  };
}

export const TIME_ZONES = ['Asia/Jakarta', 'UTC', 'America/Los_Angeles'] as const;
