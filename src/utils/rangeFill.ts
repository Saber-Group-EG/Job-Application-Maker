// Background for a range slider that shows the filled part. In Arabic the
// slider runs right to left (0 at the right), so the fill must start on the
// right too, or it grows from the opposite end to the thumb.
export function rangeFill(pct: number, dir: 'ltr' | 'rtl' | string, fill = '#3b82f6', track = '#e5e7eb') {
  const side = dir === 'rtl' ? 'left' : 'right';
  return `linear-gradient(to ${side}, ${fill} ${pct}%, ${track} ${pct}%)`;
}
