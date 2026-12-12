import { type Remote, wrap } from 'comlink';
import type { Harness } from './worker';

declare global {
  interface Window {
    harness: Remote<Harness>;
    violations: string[];
  }
}

window.violations = [];
document.addEventListener('securitypolicyviolation', (e) => {
  window.violations.push(`${e.effectiveDirective} ${e.blockedURI}`);
});
window.harness = wrap<Harness>(
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
);
