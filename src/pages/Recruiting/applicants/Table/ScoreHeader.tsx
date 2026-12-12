// Header for the two score columns: the score's name, a one-line hint on
// hover, and a star on the one this user shortlists by.
import { Star } from 'lucide-react';

export default function ScoreHeader({
  label,
  hint,
  primary,
  primaryLabel,
}: {
  label: string;
  hint: string;
  primary: boolean;
  primaryLabel: string;
}) {
  return (
    // The table's header styles override a class here (to display: inline),
    // which put the star on a line of its own: set it inline.
    <span className="items-center gap-1 whitespace-nowrap" style={{ display: 'inline-flex' }} title={primary ? `${primaryLabel}. ${hint}` : hint}>
      {primary && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" aria-label={primaryLabel} />}
      {label}
    </span>
  );
}
