import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Native modal dialog: the browser provides focus trapping and Escape. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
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
      className="bg-card text-ink m-auto outline-none max-h-[90dvh] w-[min(28rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl p-4 sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="hover:bg-ink/5 -mt-1 -mr-2 size-10 shrink-0 cursor-pointer rounded-full text-2xl"
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
