import { generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output } from 'ai';
import type { z } from 'zod';
import { GalatAi, keGalatAi } from './galat-ai.ts';
import type { ModelSiap } from './providers.ts';

/** Durasi fungsi dibatasi 150 detik di paket gratis, sudah termasuk satu pengulangan. */
const BATAS_WAKTU_MS = 100_000;
const BATAS_TOKEN = 16_000;

export type PermintaanTerstruktur<T> = {
  siap: ModelSiap;
  /** Opsional di skema ditolak mode ketat OpenAI. Pakai `nullable`. */
  skema: z.ZodType<T>;
  instruksi: string;
  /** Isi dari pengguna. Dikirim terpisah dari instruksi karena sel Excel bisa berisi perintah. */
  data: string;
  batasWaktuMs?: number;
};

export type HasilTerstruktur<T> = { hasil: T; token: { masuk: number; keluar: number } };

/** Tidak memanggil ulang jika jawabannya terpotong atau disaring, karena hasilnya akan sama. */
function bolehDiulang(e: unknown): boolean {
  if (NoOutputGeneratedError.isInstance(e)) return true;
  return (
    NoObjectGeneratedError.isInstance(e) &&
    e.finishReason !== 'length' &&
    e.finishReason !== 'content-filter'
  );
}

/** Memanggil penyedia dan memvalidasi jawabannya. Semua kegagalan menjadi `GalatAi`. */
export async function mintaTerstruktur<T>(
  permintaan: PermintaanTerstruktur<T>,
): Promise<HasilTerstruktur<T>> {
  const { siap, skema, data, batasWaktuMs = BATAS_WAKTU_MS } = permintaan;
  const output = Output.object({ schema: skema });
  let instruksi = permintaan.instruksi;
  if (siap.skemaDiInstruksi) {
    const bentuk = await output.responseFormat;
    const skemaJson = bentuk?.type === 'json' ? bentuk.schema : undefined;
    instruksi += `\n\nBalas hanya dengan satu objek JSON yang sesuai JSON Schema ini:\n${JSON.stringify(skemaJson)}`;
  }

  const token = { masuk: 0, keluar: 0 };
  const sinyal = AbortSignal.timeout(batasWaktuMs);
  for (let percobaan = 1; ; percobaan++) {
    try {
      const jawaban = await generateText({
        model: siap.model,
        instructions: instruksi,
        prompt: data,
        output,
        maxOutputTokens: BATAS_TOKEN,
        maxRetries: 0,
        abortSignal: sinyal,
        providerOptions: siap.opsiPenyedia,
        telemetry: { isEnabled: false },
        // Bawaannya mencetak peringatan SDK ke log.
        onWarning: () => {},
      });
      token.masuk += jawaban.usage.inputTokens ?? 0;
      token.keluar += jawaban.usage.outputTokens ?? 0;
      return { hasil: jawaban.output, token };
    } catch (e) {
      if (sinyal.aborted) {
        throw new GalatAi({ penyedia: siap.penyedia, sebab: 'waktu_habis', status: null });
      }
      if (percobaan === 2 || !bolehDiulang(e)) throw keGalatAi(e, siap.penyedia);
      if (NoObjectGeneratedError.isInstance(e)) {
        token.masuk += e.usage?.inputTokens ?? 0;
        token.keluar += e.usage?.outputTokens ?? 0;
      }
    }
  }
}
