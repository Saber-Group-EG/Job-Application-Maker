// HR analytics on the Reports page (item 12): headcount over time, hires
// and leavers, turnover, tenure, absence and lateness by department, payroll
// cost by department and month, and leave liability. Each card has a CSV
// export. The numbers come from /v1/hr/analytics (cached ten minutes per
// company); Department Managers only get their departments, and amounts
// need the salary permission.
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import type { ApexOptions } from 'apexcharts';
import { Banknote, CalendarClock, Download, Hourglass, Users, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { useDepartments } from '../../hooks/queries/useDepartments';
import { useAnalyticsDrill, useAttendanceAnalytics, useLiabilityAnalytics, usePayrollAnalytics, useWorkforceAnalytics } from '../../hooks/queries/useHrAnalytics';
import { Dialog, ErrorState, SkeletonRows, inputClass } from '../../pages/promos/components/PromoUI';
import type { AnalyticsFilters, DrillQuery, DrillRow } from '../../types/hr';
import { departmentLabel, formatPiasters } from '../../utils/hrFormat';
import { useTheme } from '../../context/ThemeContext';
import { Card, Empty, Skeleton } from './parts';

const Chart = lazy(() => import('react-apexcharts'));
// Checked for colour-blind separation on light and dark surfaces.
const SERIES = ['#2563EB', '#E3302C', '#0891B2', '#D97706', '#7C3AED', '#16A34A'];
const OTHER = '#94A3B8';
const MAX_SERIES = 6;

const thisMonth = () => new Date().toISOString().slice(0, 7);
const monthsBack = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 - n, 1)).toISOString().slice(0, 7);
};

function downloadCsv(name: string, rows: Array<Array<string | number | null>>) {
  const esc = (v: string | number | null) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM so Excel opens Arabic text correctly.
  const blob = new Blob(['﻿' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function CsvButton({ onClick }: { onClick: () => void }) {
  const { t } = useLocale();
  return (
    <button type="button" onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
      <Download className="size-3.5" />
      CSV
      <span className="sr-only">{t('an_downloadCsv', 'hr')}</span>
    </button>
  );
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

function MiniChart({ type, categories, series, colors, height = 260, stacked = false, format, onPick }: {
  type: 'bar' | 'line';
  categories: string[];
  series: Array<{ name: string; data: number[] }>;
  colors: string[];
  height?: number;
  stacked?: boolean;
  format: (v: number) => string;
  // Clicking a bar or point: which series and which category.
  onPick?: (seriesIndex: number, dataIndex: number) => void;
}) {
  const { theme } = useTheme();
  const { locale } = useLocale();
  const dark = theme === 'dark';
  const axis = { colors: dark ? '#94a3b8' : '#64748b', fontSize: '11px' };
  const options: ApexOptions = {
    chart: {
      toolbar: { show: false }, stacked, fontFamily: 'inherit', background: 'transparent', animations: { enabled: false },
      ...(onPick
        ? {
            events: {
              // Bars: the clicked bar. Lines: the nearest point (shared tooltip).
              click: (_e: unknown, _c: unknown, cfg: { seriesIndex: number; dataPointIndex: number }) => {
                if (cfg?.dataPointIndex >= 0) onPick(Math.max(0, cfg.seriesIndex), cfg.dataPointIndex);
              },
              mouseMove: (e: MouseEvent, _c: unknown, cfg: { dataPointIndex: number }) => {
                const el = e?.target as HTMLElement | null;
                if (el?.closest) (el.closest('.apexcharts-canvas') as HTMLElement | null)?.style.setProperty('cursor', cfg?.dataPointIndex >= 0 ? 'pointer' : 'default');
              },
            },
          }
        : {}),
    },
    theme: { mode: dark ? 'dark' : 'light' },
    colors,
    stroke: type === 'line' ? { width: 2, curve: 'straight' } : { width: 2, colors: [dark ? '#0f172a' : '#ffffff'] },
    markers: { size: type === 'line' ? 4 : 0, strokeWidth: 0, hover: { size: type === 'line' ? 6 : 0 } },
    plotOptions: { bar: { borderRadius: 4, borderRadiusApplication: 'end', columnWidth: series.length > 1 && !stacked ? '60%' : '45%' } },
    dataLabels: { enabled: false },
    legend: { show: series.length > 1, position: 'top', horizontalAlign: locale === 'ar' ? 'right' : 'left', labels: { colors: axis.colors } },
    grid: { borderColor: dark ? '#1e293b' : '#f1f5f9', strokeDashArray: 4 },
    xaxis: { categories, labels: { style: { colors: axis.colors, fontSize: axis.fontSize } }, axisBorder: { show: false }, axisTicks: { show: false } },
    yaxis: { opposite: locale === 'ar', labels: { style: { colors: axis.colors, fontSize: axis.fontSize }, formatter: (v: number) => format(v) } },
    tooltip: { shared: true, intersect: false, y: { formatter: (v: number) => format(v) } },
  };
  return (
    <Suspense fallback={<div style={{ height }} />}>
      <Chart type={type} height={height} options={options} series={series} />
    </Suspense>
  );
}

const forbidden = (e: unknown) => (e as { status?: number } | null)?.status === 403;

export default function HrAnalytics({ companyId }: { companyId: string | null }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const lang = locale === 'ar' ? 'ar-EG' : 'en-US';
  const num = (v: number) => (Math.round(v * 10) / 10).toLocaleString(lang);
  const shortMonth = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(lang, { month: 'short', year: '2-digit', timeZone: 'UTC' });

  const [to, setTo] = useState(thisMonth());
  const [from, setFrom] = useState(monthsBack(thisMonth(), 11));
  const [departmentId, setDepartmentId] = useState('');
  const f = { from, to, departmentId: departmentId || undefined };

  const canAttendance = hasPermission('Attendance Management', 'read');
  const canPayroll = hasPermission('Payroll Management', 'read') && hasPermission('Employee Sensitive Data', 'read');
  const canLeave = hasPermission('Leave Management', 'read');
  const wf = useWorkforceAnalytics(companyId, f);
  const att = useAttendanceAnalytics(companyId, f, canAttendance);
  const pay = usePayrollAnalytics(companyId, f, canPayroll);
  const liab = useLiabilityAnalytics(companyId, f, canLeave);
  const { data: departments = [] } = useDepartments(companyId ?? undefined, { enabled: !!companyId });

  const depName = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>) m.set(d._id, departmentLabel(d, locale));
    return (id: string | null) => (id ? m.get(id) || '—' : t('an_noDepartment', 'hr'));
  }, [departments, locale, t]);

  // Headline numbers: this calendar month, and the latest month with a payroll.
  const thisMonthRow = wf.data?.series.find((x) => x.month === thisMonth());
  const lastPayroll = useMemo(() => {
    const rows = pay.data?.rows || [];
    if (!rows.length) return null;
    const month = rows.map((r) => r.month).sort().pop()!;
    const inMonth = rows.filter((r) => r.month === month);
    const sum = (k: 'gross' | 'employerCost' | 'employees') => inMonth.reduce((n, r) => n + r[k], 0);
    return { month, gross: sum('gross'), cost: sum('employerCost'), employees: sum('employees') };
  }, [pay.data]);

  // Payroll cost: months × departments, the biggest departments first, the rest as "Other".
  const payChart = useMemo(() => {
    const rows = pay.data?.rows || [];
    const months = [...new Set(rows.map((r) => r.month))].sort();
    const totals = new Map<string, number>();
    for (const r of rows) totals.set(r.departmentId ?? '', (totals.get(r.departmentId ?? '') || 0) + r.employerCost);
    const deps = [...totals].sort((a, b) => b[1] - a[1]).map(([d]) => d);
    const shown = deps.length > MAX_SERIES ? deps.slice(0, MAX_SERIES - 1) : deps;
    const rest = deps.slice(shown.length);
    const cell = (m: string, list: string[]) => rows.filter((r) => r.month === m && list.includes(r.departmentId ?? '')).reduce((n, r) => n + r.employerCost, 0) / 100;
    // The payslip's own department name when the department is gone from the list.
    const nameFor = (d: string) => {
      const n = depName(d || null);
      if (n !== '—') return n;
      const saved = rows.find((r) => (r.departmentId ?? '') === d)?.departmentName;
      return (saved && (locale === 'ar' ? saved.ar || saved.en : saved.en || saved.ar)) || t('an_deletedDepartment', 'hr');
    };
    const series = shown.map((d) => ({ name: nameFor(d), data: months.map((m) => cell(m, [d])) }));
    if (rest.length) series.push({ name: t('an_other', 'hr'), data: months.map((m) => cell(m, rest)) });
    const colors = [...SERIES.slice(0, shown.length), ...(rest.length ? [OTHER] : [])];
    // deps[i]: the department of series i ('' = none; missing = "Other").
    return { months, series, colors, deps: shown, total: rows.reduce((n, r) => n + r.employerCost, 0) };
  }, [pay.data, depName, t, locale]);

  const [drill, setDrill] = useState<{ q: DrillQuery; title: string } | null>(null);
  const openDrill = (q: DrillQuery, title: string) => setDrill({ q, title });

  if (!companyId || !hasPermission('Employee Management', 'read')) return null;
  const turnover = wf.data?.turnover;

  const filters = (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <label className="flex items-center gap-1 text-slate-500">
        {t('an_from', 'hr')}
        <input type="month" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
      </label>
      <label className="flex items-center gap-1 text-slate-500">
        {t('an_to', 'hr')}
        <input type="month" value={to} min={from} max={thisMonth()} onChange={(e) => e.target.value && setTo(e.target.value)} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
      </label>
      <select aria-label={t('department', 'hr')} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className="h-8 max-w-[200px] rounded-lg border border-slate-200 bg-white px-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
        <option value="">{t('an_allDepartments', 'hr')}</option>
        {(departments as Array<{ _id: string; name?: { en?: string; ar?: string } }>).map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
      </select>
    </div>
  );

  return (
    <div className="space-y-6">
      <Card
        title={t('an_title', 'hr')}
        icon={<Users className="size-5" />}
        action={filters}
        info={[t('an_howHeadcount', 'hr'), t('an_howTurnover', 'hr'), t('an_howScope', 'hr')]}
      >
        {wf.isError ? (
          <Empty text={forbidden(wf.error) ? t('an_noAccess', 'hr') : t('an_loadError', 'hr')} />
        ) : wf.isLoading || !wf.data ? (
          <Skeleton rows={4} />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Stat label={t('an_headcountNow', 'hr')} value={num(wf.data.headcountNow)} />
              <Stat label={t('an_joinersThisMonth', 'hr')} value={num(thisMonthRow?.hires ?? 0)} hint={t('an_inRangeN', 'hr', { n: num(turnover!.hires) })} />
              <Stat label={t('an_leaversThisMonth', 'hr')} value={num(thisMonthRow?.exits ?? 0)} hint={t('an_inRangeN', 'hr', { n: num(turnover!.exits) })} />
              <Stat label={t('an_turnover', 'hr')} value={<span dir="ltr">{num(turnover!.ratePercent)}%</span>} hint={t('an_avgHeadcount', 'hr', { n: num(turnover!.avgHeadcount) })} />
              {canPayroll && (
                <Stat
                  label={t('an_lastPayrollCost', 'hr')}
                  value={lastPayroll ? <span dir="ltr">{formatPiasters(lastPayroll.gross, locale)}</span> : '—'}
                  hint={lastPayroll
                    ? t('an_lastPayrollHint', 'hr', { month: shortMonth(lastPayroll.month), n: num(lastPayroll.employees), cost: formatPiasters(lastPayroll.cost, locale) })
                    : t('an_noPayrollYet', 'hr')}
                />
              )}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('an_headcountOverTime', 'hr')}</h3>
                  <CsvButton onClick={() => downloadCsv(`headcount-${from}-${to}`, [[t('an_month', 'hr'), t('an_headcount', 'hr'), t('an_hires', 'hr'), t('an_leavers', 'hr')], ...wf.data!.series.map((s) => [s.month, s.headcount, s.hires, s.exits])])} />
                </div>
                <MiniChart type="line" categories={wf.data.series.map((s) => shortMonth(s.month))} series={[{ name: t('an_headcount', 'hr'), data: wf.data.series.map((s) => s.headcount) }]} colors={[SERIES[0]]} format={num}
                  onPick={(_s, i) => openDrill({ kind: 'headcount', key: wf.data!.series[i].month }, `${t('an_headcount', 'hr')} · ${shortMonth(wf.data!.series[i].month)}`)} />
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{t('an_hiresAndLeavers', 'hr')}</h3>
                <MiniChart type="bar" categories={wf.data.series.map((s) => shortMonth(s.month))} series={[{ name: t('an_hires', 'hr'), data: wf.data.series.map((s) => s.hires) }, { name: t('an_leavers', 'hr'), data: wf.data.series.map((s) => s.exits) }]} colors={[SERIES[0], SERIES[1]]} format={num}
                  onPick={(si, i) => openDrill({ kind: si === 1 ? 'exits' : 'hires', key: wf.data!.series[i].month }, `${t(si === 1 ? 'an_leavers' : 'an_hires', 'hr')} · ${shortMonth(wf.data!.series[i].month)}`)} />
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('an_tenure', 'hr')}</h3>
                <CsvButton onClick={() => downloadCsv('tenure', [[t('an_tenure', 'hr'), t('an_employees', 'hr')], ...wf.data!.tenure.map((b) => [t(`an_tenure_${b.band}`, 'hr'), b.count])])} />
              </div>
              <MiniChart type="bar" height={220} categories={wf.data.tenure.map((b) => t(`an_tenure_${b.band}`, 'hr'))} series={[{ name: t('an_employees', 'hr'), data: wf.data.tenure.map((b) => b.count) }]} colors={[SERIES[2]]} format={num}
                onPick={(_s, i) => openDrill({ kind: 'tenure', key: wf.data!.tenure[i].band }, `${t('an_tenure', 'hr')} · ${t(`an_tenure_${wf.data!.tenure[i].band}`, 'hr')}`)} />
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {canAttendance && !forbidden(att.error) && (
          <Card
            title={t('an_absence', 'hr')}
            icon={<CalendarClock className="size-5" />}
            info={[t('an_howAbsence', 'hr')]}
            action={att.data?.byDepartment.length ? <CsvButton onClick={() => downloadCsv(`absence-${from}-${to}`, [[t('department', 'hr'), t('an_absentDays', 'hr'), t('an_absenceRate', 'hr'), t('an_lateDays', 'hr'), t('an_lateRate', 'hr'), t('an_avgLate', 'hr')], ...att.data!.byDepartment.map((r) => [depName(r.departmentId), r.absent, r.absenceRate, r.lateDays, r.lateRate, r.avgLateMinutes])])} /> : undefined}
          >
            {att.isLoading ? <Skeleton /> : !att.data?.byDepartment.length ? <Empty text={t('an_noAttendance', 'hr')} /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-slate-500">
                    <th className="py-2 text-start font-medium">{t('department', 'hr')}</th>
                    <th className="py-2 text-end font-medium">{t('an_absenceRate', 'hr')}</th>
                    <th className="py-2 text-end font-medium">{t('an_lateRate', 'hr')}</th>
                    <th className="py-2 text-end font-medium">{t('an_avgLate', 'hr')}</th>
                  </tr></thead>
                  <tbody>
                    {[...att.data.byDepartment].sort((a, b) => b.absenceRate - a.absenceRate).map((r) => (
                      <tr key={r.departmentId ?? 'none'} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50" onClick={() => openDrill({ kind: 'absence', dep: r.departmentId ?? 'none' }, `${t('an_absentDays', 'hr')} · ${depName(r.departmentId)}`)}>
                        <td className="py-2 text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">{depName(r.departmentId)}</td>
                        <td className="py-2 text-end"><span dir="ltr">{num(r.absenceRate)}%</span> <span className="text-xs text-slate-500">({t('an_days', 'hr', { n: num(r.absent) })})</span></td>
                        <td className="py-2 text-end"><span dir="ltr">{num(r.lateRate)}%</span></td>
                        <td className="py-2 text-end">{t('an_minutes', 'hr', { n: num(r.avgLateMinutes) })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {canLeave && !forbidden(liab.error) && (
          <Card
            title={t('an_liability', 'hr')}
            icon={<Hourglass className="size-5" />}
            info={[t('an_howLiability', 'hr')]}
            action={liab.data?.rows.length ? <CsvButton onClick={() => downloadCsv('leave-liability', [[t('department', 'hr'), t('an_employees', 'hr'), t('an_unusedDays', 'hr'), ...(liab.data!.amountsHidden ? [] : [t('an_amountEgp', 'hr')])], ...liab.data!.rows.map((r) => [depName(r.departmentId), r.employees, r.days, ...(liab.data!.amountsHidden ? [] : [(r.amount ?? 0) / 100])])])} /> : undefined}
          >
            {liab.isLoading ? <Skeleton /> : !liab.data?.rows.length ? <Empty text={t('an_noLiability', 'hr')} /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-xs text-slate-500">
                    <th className="py-2 text-start font-medium">{t('department', 'hr')}</th>
                    <th className="py-2 text-end font-medium">{t('an_employees', 'hr')}</th>
                    <th className="py-2 text-end font-medium">{t('an_unusedDays', 'hr')}</th>
                    {!liab.data.amountsHidden && <th className="py-2 text-end font-medium">{t('an_amount', 'hr')}</th>}
                  </tr></thead>
                  <tbody>
                    {[...liab.data.rows].sort((a, b) => b.days - a.days).map((r) => (
                      <tr key={r.departmentId ?? 'none'} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="py-2">{depName(r.departmentId)}</td>
                        <td className="py-2 text-end">{num(r.employees)}</td>
                        <td className="py-2 text-end">{num(r.days)}</td>
                        {!liab.data!.amountsHidden && <td className="py-2 text-end">{formatPiasters(r.amount, locale)}</td>}
                      </tr>
                    ))}
                    <tr className="border-t border-slate-200 font-semibold dark:border-slate-700">
                      <td className="py-2">{t('total', 'hr')}</td>
                      <td className="py-2 text-end">{num(liab.data.rows.reduce((n, r) => n + r.employees, 0))}</td>
                      <td className="py-2 text-end">{num(liab.data.rows.reduce((n, r) => n + r.days, 0))}</td>
                      {!liab.data.amountsHidden && <td className="py-2 text-end">{formatPiasters(liab.data.rows.reduce((n, r) => n + (r.amount || 0), 0), locale)}</td>}
                    </tr>
                  </tbody>
                </table>
                {liab.data.amountsHidden && <p className="mt-2 text-xs text-slate-500">{t('an_amountsHidden', 'hr')}</p>}
              </div>
            )}
          </Card>
        )}
      </div>

      {canPayroll && !forbidden(pay.error) && (
        <Card
          title={t('an_payrollCost', 'hr')}
          icon={<Wallet className="size-5" />}
          info={[t('an_howPayroll', 'hr')]}
          action={pay.data?.rows.length ? <CsvButton onClick={() => downloadCsv(`payroll-cost-${from}-${to}`, [[t('an_month', 'hr'), t('department', 'hr'), t('an_employees', 'hr'), t('an_gross', 'hr'), t('an_employerInsurance', 'hr'), t('an_employerCost', 'hr'), t('an_net', 'hr')], ...pay.data!.rows.map((r) => [r.month, depName(r.departmentId) === '—' ? (r.departmentName?.en || r.departmentName?.ar || '—') : depName(r.departmentId), r.employees, r.gross / 100, r.employerInsurance / 100, r.employerCost / 100, r.net / 100])])} /> : undefined}
        >
          {pay.isLoading ? <Skeleton /> : !pay.data?.rows.length ? <Empty text={t('an_noPayroll', 'hr')} /> : (
            <>
              <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">
                <Banknote className="me-1 inline size-4 text-slate-400" />
                {t('an_payrollTotal', 'hr', { amount: formatPiasters(payChart.total, locale) })}
              </p>
              <MiniChart type="bar" stacked categories={payChart.months.map(shortMonth)} series={payChart.series} colors={payChart.colors} format={(v) => Math.round(v).toLocaleString(lang)}
                onPick={(si, i) => {
                  const dep = payChart.deps[si];
                  openDrill({ kind: 'payroll', key: payChart.months[i], ...(dep !== undefined ? { dep: dep || 'none' } : {}) }, `${payChart.series[si]?.name || ''} · ${shortMonth(payChart.months[i])}`);
                }} />
            </>
          )}
        </Card>
      )}
      {drill && <DrillDialog companyId={companyId} filters={f} query={drill.q} title={drill.title} onClose={() => setDrill(null)} />}
    </div>
  );
}

// The people behind a clicked bar, point or row, each linking to their page.
function DrillDialog({ companyId, filters, query, title, onClose }: { companyId: string; filters: AnalyticsFilters; query: DrillQuery; title: string; onClose: () => void }) {
  const { t, locale } = useLocale();
  const q = useAnalyticsDrill(companyId, filters, query);
  const [search, setSearch] = useState('');
  const day = (v: string | null) => (v ? new Date(v).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
  const extra = (r: DrillRow) => {
    if (query.kind === 'payroll') return r.value != null ? formatPiasters(r.value, locale) : '—';
    if (query.kind === 'absence') return t('an_days', 'hr', { n: r.value ?? 0 });
    if (query.kind === 'tenure') return t('an_since', 'hr', { date: day(r.hireDate) });
    if (query.kind === 'hires') return t('an_joinedOn', 'hr', { date: day(r.at) });
    if (query.kind === 'exits') return t('an_leftOn', 'hr', { date: day(r.at) });
    return day(r.hireDate);
  };
  const name = (r: DrillRow) => (locale === 'ar' ? r.fullNameAr || r.fullName : r.fullName);
  const dep = (r: DrillRow) => (r.departmentName ? (locale === 'ar' ? r.departmentName.ar || r.departmentName.en : r.departmentName.en || r.departmentName.ar) || '' : t('an_noDepartment', 'hr'));
  const rows = (q.data || []).filter((r) => !search.trim() || `${r.fullName} ${r.fullNameAr} ${r.employeeNo ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Dialog open onClose={onClose} size="lg" title={title} description={q.data ? t('an_drillCount', 'hr', { n: q.data.length }) : undefined}>
      <div className="space-y-3">
        {(q.data?.length ?? 0) > 8 && <input aria-label={t('search', 'hr')} placeholder={t('search', 'hr')} className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} />}
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.isLoading ? (
          <table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table>
        ) : !rows.length ? (
          <p className="py-6 text-center text-sm text-slate-500">{t('an_drillEmpty', 'hr')}</p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {rows.map((r) => (
              <li key={r.employeeId}>
                <a href={`/employees/${r.employeeId}?company=${companyId}`} className="flex items-center justify-between gap-3 px-1 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <span className="min-w-0">
                    <span className="font-medium text-slate-900 dark:text-white">{name(r)}</span>
                    <span className="block text-xs text-slate-500">{[r.employeeNo != null ? `#${r.employeeNo}` : null, dep(r)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-600 dark:text-slate-300">{extra(r)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
