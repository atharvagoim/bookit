import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type ControlProps = { id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string };

/** Labels a single form control and ties its error message to it. */
export function Field({
  label,
  error,
  icon,
  after,
  children,
}: {
  label: string;
  error?: string;
  /** Shown inside the box, on the left; the control needs room for it (`pl-10`). */
  icon?: IconName;
  /** A button inside the box, on the right. */
  after?: ReactNode;
  children: ReactElement<ControlProps>;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        {icon && (
          <Icon
            name={icon}
            className="text-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
          />
        )}
        {cloneElement(children, {
          id,
          'aria-invalid': Boolean(error),
          'aria-describedby': error ? errorId : undefined,
        })}
        {after}
      </div>
      {error && (
        <p id={errorId} className="text-flame-dark mt-1 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
