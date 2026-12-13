import { useEffect, type RefObject } from 'react';

const IDEAS = [
  'stand-up comedy',
  'a cricket match',
  'live music',
  'a pottery workshop',
  'the latest movies',
];
const START = 'Search for ';

/**
 * Types suggestions into an empty box's placeholder, one after another. Written straight to the
 * box, so the search does not render again for every letter.
 */
export function useTypedPlaceholder(box: RefObject<HTMLInputElement | null>, active: boolean) {
  useEffect(() => {
    const input = box.current;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!input || !active || still) return;
    const usual = input.placeholder;
    let idea = 0;
    let length = 0;
    let adding = true;
    let timer: ReturnType<typeof setTimeout>;

    const step = () => {
      const words = IDEAS[idea]!;
      length += adding ? 1 : -1;
      input.placeholder = START + words.slice(0, length);
      let pause = adding ? 70 : 30;
      if (length === words.length) {
        adding = false;
        pause = 1800;
      } else if (length === 0) {
        adding = true;
        idea = (idea + 1) % IDEAS.length;
        pause = 350;
      }
      timer = setTimeout(step, pause);
    };
    timer = setTimeout(step, 600);

    return () => {
      clearTimeout(timer);
      input.placeholder = usual;
    };
  }, [box, active]);
}
