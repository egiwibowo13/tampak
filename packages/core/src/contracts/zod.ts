import { z } from 'zod';

// Zod mencoba `new Function()` saat skema objek pertama dibuat. CSP memblokirnya dan mencatat
// pelanggaran di setiap halaman, jadi dimatikan sebelum ada skema. Impor `z` selalu dari file ini.
z.config({ jitless: true });

export { z };
