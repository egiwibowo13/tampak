import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Ukuran huruf dari token (`text-label`, `text-small`) harus dikenali sebagai ukuran,
// bukan warna, supaya `cn('text-small', 'text-ink')` tidak saling menghapus.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'display-xl',
            'display-lg',
            'display-md',
            'heading',
            'title',
            'body-lg',
            'body',
            'small',
            'label',
            'eyebrow',
            'mono',
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
