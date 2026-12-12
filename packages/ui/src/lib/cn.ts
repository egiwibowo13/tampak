import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Font size tokens (`text-label`, `text-small`) must be recognized as sizes, not colors,
// so that `cn('text-small', 'text-ink')` does not remove one another.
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
