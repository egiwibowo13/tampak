import { type Remote, wrap } from 'comlink';
import type { Uji } from './pekerja';

declare global {
  interface Window {
    uji: Remote<Uji>;
    pelanggaran: string[];
  }
}

window.pelanggaran = [];
document.addEventListener('securitypolicyviolation', (e) => {
  window.pelanggaran.push(`${e.effectiveDirective} ${e.blockedURI}`);
});
window.uji = wrap<Uji>(new Worker(new URL('./pekerja.ts', import.meta.url), { type: 'module' }));
