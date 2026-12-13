// Header for a number column (scores, expected salary) with a range filter:
// at least, at most, or between. The filter value is { min, max }, both
// optional; the server applies it (application-maker: applicantTable).
import React, { useEffect, useRef, useState } from 'react';
import { Popover } from '@mui/material';
import { useLocale } from '../../../../../context/LocaleContext';

type Mode = 'min' | 'max' | 'between';
export type RangeValue = { min?: number | null; max?: number | null };

const hasBound = (v: unknown) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

function isRangeActive(value: unknown): value is RangeValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const r = value as RangeValue;
  return hasBound(r.min) || hasBound(r.max);
}

const modeOf = (r?: RangeValue): Mode =>
  r && hasBound(r.min) && hasBound(r.max) ? 'between' : r && hasBound(r.max) ? 'max' : 'min';

interface Props {
  header: { column: { getFilterValue: () => unknown; setFilterValue: (value: unknown) => void } };
  /** What the header shows: plain text or a node (the score header with its star). */
  label: React.ReactNode;
  /** Plain-text name for the popover title. */
  title: string;
  /** Shown after the numbers in the button summary, e.g. "%". */
  unit?: string;
  isDarkMode: boolean;
  /** The current filter, passed so the memoized header redraws when it changes. */
  filterValue?: unknown;
}

function RangeFilterHeaderCellComponent({ header, label, title, unit = '', isDarkMode }: Props) {
  const { t } = useLocale();
  const headerRef = useRef<HTMLDivElement>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const value = header.column.getFilterValue() as RangeValue | undefined;
  const active = isRangeActive(value);

  const [mode, setMode] = useState<Mode>(modeOf(value));
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');

  // Start from the current filter each time the popover opens.
  useEffect(() => {
    if (!anchorEl) return;
    setMode(modeOf(value));
    setMin(hasBound(value?.min) ? String(value?.min) : '');
    setMax(hasBound(value?.max) ? String(value?.max) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorEl]);

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  const apply = () => {
    const lo = mode !== 'max' && min.trim() !== '' && Number.isFinite(Number(min)) ? Number(min) : null;
    const hi = mode !== 'min' && max.trim() !== '' && Number.isFinite(Number(max)) ? Number(max) : null;
    // A "between" typed backwards still means the same range.
    const [a, b] = lo !== null && hi !== null && lo > hi ? [hi, lo] : [lo, hi];
    header.column.setFilterValue(a === null && b === null ? undefined : { min: a, max: b });
    setAnchorEl(null);
  };

  const clear = () => {
    header.column.setFilterValue(undefined);
    setAnchorEl(null);
  };

  const summary = !active
    ? ''
    : hasBound(value!.min) && hasBound(value!.max)
      ? `${value!.min}–${value!.max}${unit}`
      : hasBound(value!.min)
        ? `≥${value!.min}${unit}`
        : `≤${value!.max}${unit}`;

  const inputCls =
    'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';
  const modes: Array<{ id: Mode; label: string }> = [
    { id: 'min', label: t('rangeAtLeast', 'applicants') },
    { id: 'max', label: t('rangeAtMost', 'applicants') },
    { id: 'between', label: t('rangeBetween', 'applicants') },
  ];

  return (
    <div
      ref={headerRef}
      onClick={stop}
      onPointerDown={stop}
      onMouseDown={stop}
      style={{ display: 'flex', alignItems: 'center', width: '100%', minWidth: 0, paddingInlineEnd: 12 }}
    >
      <span
        style={{
          fontWeight: 600,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          minWidth: 0,
          flex: '1 1 auto',
        }}
      >
        {label}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setAnchorEl(headerRef.current);
        }}
        title={summary || t('filter', 'applicants')}
        style={{
          position: 'absolute',
          insetInlineEnd: -3,
          top: '50%',
          transform: 'translateY(-50%)',
          background: active ? 'rgba(16,185,129,0.08)' : 'none',
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          padding: 1,
          borderRadius: 1,
          outline: 'none',
          color: active ? '#10b981' : '#667085',
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
      </button>

      <Popover
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        onClick={stop}
        PaperProps={{
          sx: {
            backgroundColor: isDarkMode ? '#1f2937' : undefined,
            color: isDarkMode ? '#e5e7eb' : undefined,
          },
        }}
      >
        <form
          className="w-64 space-y-3 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <p className="text-sm font-semibold">{title}</p>
          <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                  mode === m.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {mode !== 'max' && (
              <input
                type="number"
                inputMode="decimal"
                autoFocus
                value={min}
                onChange={(e) => setMin(e.target.value)}
                placeholder={t('rangeMin', 'applicants')}
                aria-label={t('rangeMin', 'applicants')}
                className={inputCls}
              />
            )}
            {mode === 'between' && <span className="text-slate-400">–</span>}
            {mode !== 'min' && (
              <input
                type="number"
                inputMode="decimal"
                autoFocus={mode === 'max'}
                value={max}
                onChange={(e) => setMax(e.target.value)}
                placeholder={t('rangeMax', 'applicants')}
                aria-label={t('rangeMax', 'applicants')}
                className={inputCls}
              />
            )}
            {unit && <span className="text-sm text-slate-500">{unit}</span>}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={clear}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
            >
              {t('clear', 'applicants')}
            </button>
            <button
              type="submit"
              className="rounded-md bg-brand-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-600"
            >
              {t('rangeApply', 'applicants')}
            </button>
          </div>
        </form>
      </Popover>
    </div>
  );
}

export const RangeFilterHeaderCell = React.memo(RangeFilterHeaderCellComponent);
