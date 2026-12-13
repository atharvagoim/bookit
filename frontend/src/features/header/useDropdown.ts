import { useEffect, useRef, useState } from 'react';

/**
 * A menu that opens on hover, or on click for touch and keyboard. A hovered menu closes when the
 * pointer leaves; a clicked one stays until Escape, a click elsewhere or a choice.
 */
export function useDropdown() {
  const [state, setState] = useState<'no' | 'hover' | 'click'>('no');
  const box = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (state === 'no') return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setState('no');
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setState('no');
      toggle.current?.focus();
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [state]);

  return {
    open: state !== 'no',
    close: () => setState('no'),
    boxProps: {
      ref: box,
      onMouseEnter: () => setState((now) => (now === 'no' ? 'hover' : now)),
      onMouseLeave: () => setState((now) => (now === 'hover' ? 'no' : now)),
    },
    toggleProps: {
      ref: toggle,
      onClick: () => setState((now) => (now === 'click' ? 'no' : 'click')),
    },
  };
}

/** The look shared by the header menus. */
export const menuPanel = 'border-line bg-card text-ink pop-in rounded-2xl border p-2 shadow-xl';
export const menuItem =
  'hover:bg-line/60 block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-semibold';
