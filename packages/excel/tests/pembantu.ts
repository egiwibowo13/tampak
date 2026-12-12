import type { BerkasMasuk } from '@tampak/core';

export function berkas(data: Uint8Array | string, nama = 'berkas', ukuran?: number): BerkasMasuk {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return {
    name: nama,
    size: ukuran ?? bytes.byteLength,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  };
}

export const ZONA_WAKTU = ['Asia/Jakarta', 'UTC', 'America/Los_Angeles'] as const;
