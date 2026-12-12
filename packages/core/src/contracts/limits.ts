const MB = 1024 * 1024;

/** MVP limits (K6, K7, K9). The server enforces its own, these are for messages in the browser. */
export const LIMITS = {
  fileSize: 10 * MB,
  rowCount: 100_000,
  quotaMb: 15,
  aiCallsPerHour: 60,
  aiSampleRows: 20,
} as const;
