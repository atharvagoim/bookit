import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Native modal dialog: the browser provides focus trapping and Escape. */
export function Dialog({
  title,
  onClose,
  bare = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** No box or title bar: the content is the whole popup, and brings its own background. */
  bare?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Not the close button, which would open with a ring round it.
    dialog?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onClose={onClose}
      className={`m-auto max-h-[92dvh] overflow-y-auto outline-none ${
        bare
          ? 'w-[min(20rem,calc(100vw-2rem))] bg-transparent'
          : 'bg-card text-ink w-[min(28rem,calc(100vw-1rem))] rounded-2xl p-4 sm:p-6'
      }`}
    >
      <div className={bare ? 'relative h-0' : 'mb-4 flex items-start justify-between gap-4'}>
        <h2 id={titleId} className={bare ? 'sr-only' : 'text-xl font-bold'}>
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`shrink-0 cursor-pointer rounded-full text-2xl ${
            bare
              ? 'absolute top-2 right-2 z-10 size-9 text-black hover:bg-black/5'
              : 'hover:bg-ink/5 -mt-1 -mr-2 size-10'
          }`}
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
