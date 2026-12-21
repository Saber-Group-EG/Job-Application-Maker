import { useEffect, useRef } from 'react';

// An error at the top of a form that scrolls itself into view, so it is seen
// even when the form was scrolled down to its submit button (short screens).
export function FormError({ message, className = '' }: { message?: string | null; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [message]);
  if (!message) return null;
  return (
    <p ref={ref} role="alert" className={`rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300 ${className}`}>
      {message}
    </p>
  );
}
