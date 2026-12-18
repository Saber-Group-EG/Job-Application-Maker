// HR item 2: the org chart (reporting lines, collapsible, RTL-safe), the same
// people grouped by department and position with vacancy markers, and the
// positions list (title, department, grade, headcount budget).
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Briefcase, Building2, FileStack, ChevronDown, ChevronRight, ChevronLeft, FileText, Network, Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import JobDescriptionDialog from '../../components/jobDescriptions/JobDescriptionDialog';
import PositionsFromJobsDialog from '../../components/hr/PositionsFromJobsDialog';
import JdTemplatesTab from '../../components/jobDescriptions/JdTemplatesTab';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { CompanyPickerState, useCompanyFromUrl } from '../../components/common/CompanyPicker';
import { useDeletePosition, useOrgChart, useSavePosition } from '../../hooks/queries/useOrgStructure';
import { departmentLabel, positionLabel } from '../../utils/hrFormat';
import {
  Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, PageShell, SearchInput, Segmented, SkeletonRows,
  TabBar, Table, Td, Th, inputClass, rowClass, selectClass,
} from '../promos/components/PromoUI';
import type { OrgChart, OrgNode, Position } from '../../types/hr';

type Tab = 'chart' | 'positions' | 'templates';
type View = 'lines' | 'departments';

export default function OrgChartPage() {
  const { t } = useLocale();
  const companyId = useCompanyFromUrl();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'positions' ? 'positions' : params.get('tab') === 'templates' ? 'templates' : 'chart');
  const { data, isLoading, isError, error, refetch } = useOrgChart(companyId);

  if (!companyId) {
    return (
      <PageShell title={t('orgChart', 'hr')} subtitle={t('orgChartSubtitle', 'hr')}>
        <CompanyPickerState icon={<Network className="size-6" />} />
      </PageShell>
    );
  }

  return (
    <PageShell title={t('orgChart', 'hr')} subtitle={t('orgChartSubtitle', 'hr')}>
      <TabBar<Tab>
        ariaLabel={t('orgChart', 'hr')}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'chart', label: t('tabChart', 'hr'), icon: <Network className="size-4" /> },
          { value: 'positions', label: t('tabPositions', 'hr'), icon: <Building2 className="size-4" /> },
          { value: 'templates', label: t('tabJdTemplates', 'jd'), icon: <FileStack className="size-4" /> },
        ]}
      />
      {isError ? (
        <Card><ErrorState error={error} onRetry={() => refetch()} /></Card>
      ) : isLoading || !data ? (
        <Card><table className="w-full"><tbody><SkeletonRows rows={6} cols={3} /></tbody></table></Card>
      ) : tab === 'chart' ? (
        <ChartTab companyId={companyId} data={data} />
      ) : tab === 'templates' ? (
        <JdTemplatesTab companyId={companyId} />
      ) : (
        <PositionsTab companyId={companyId} data={data} />
      )}
    </PageShell>
  );
}

// ─── Chart ───────────────────────────────────────────────────────────────────

function ChartTab({ companyId, data }: { companyId: string; data: OrgChart }) {
  const { t, locale } = useLocale();
  const [view, setView] = useState<View>('lines');
  const [search, setSearch] = useState('');
  const totalVacancies = data.positions.reduce((n, p) => n + p.vacancies, 0);

  return (
    <Card>
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
        <Segmented<View>
          ariaLabel={t('chartView', 'hr')}
          value={view}
          onChange={setView}
          options={[
            { value: 'lines', label: t('viewLines', 'hr') },
            { value: 'departments', label: t('viewDepartments', 'hr') },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <span>{t('peopleCount', 'hr', { count: data.total })}</span>
          {totalVacancies > 0 && <Badge tone="amber">{t('vacanciesCount', 'hr', { count: totalVacancies })}</Badge>}
          {view === 'lines' && <SearchInput value={search} onChange={setSearch} placeholder={t('searchEmployees', 'hr')} className="w-64" />}
        </div>
      </div>
      {data.total === 0 ? (
        <EmptyState icon={<Network className="size-6" />} title={t('noEmployees', 'hr')} text={t('noEmployeesText', 'hr')} />
      ) : view === 'lines' ? (
        <ul className="p-4" role="tree" aria-label={t('orgChart', 'hr')}>
          {data.tree.map((n) => (
            <TreeNode key={n._id} node={n} companyId={companyId} search={search.trim().toLowerCase()} depth={0} data={data} />
          ))}
        </ul>
      ) : (
        <DepartmentsView data={data} companyId={companyId} locale={locale} />
      )}
    </Card>
  );
}

const matches = (n: OrgNode, s: string): boolean =>
  !s || `${n.fullName} ${n.fullNameAr} ${n.jobTitle}`.toLowerCase().includes(s) || n.children.some((c) => matches(c, s));

function countAll(n: OrgNode): number {
  return n.children.reduce((sum, c) => sum + 1 + countAll(c), 0);
}

function TreeNode({ node, companyId, search, depth, data }: { node: OrgNode; companyId: string; search: string; depth: number; data: OrgChart }) {
  const { t, locale, dir } = useLocale();
  const navigate = useNavigate();
  const [open, setOpen] = useState(depth < 2);
  if (!matches(node, search)) return null;
  const expanded = open || (!!search && node.children.some((c) => matches(c, search)));
  const Closed = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const dep = data.departments.find((d) => d._id === node.departmentId);
  const name = locale === 'ar' ? node.fullNameAr || node.fullName : node.fullName;
  return (
    <li role="treeitem" aria-expanded={node.children.length ? expanded : undefined} className="relative">
      <div className="flex items-center gap-2 py-1.5">
        {node.children.length ? (
          <IconButton label={expanded ? t('collapse', 'hr') : t('expand', 'hr')} onClick={() => setOpen(!expanded)} className="size-7">
            {expanded ? <ChevronDown className="size-4" /> : <Closed className="size-4" />}
          </IconButton>
        ) : (
          <span className="size-7 shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => navigate(`/employees/${node._id}?company=${companyId}`)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-start shadow-sm transition hover:border-brand-300 hover:shadow dark:border-slate-700 dark:bg-slate-900 sm:max-w-md"
        >
          {node.photo ? (
            <img src={node.photo} alt="" className="size-9 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-500/10"><UserRound className="size-4" /></span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{name}</span>
            <span className="block truncate text-xs text-slate-500">
              {[node.jobTitle, dep ? departmentLabel(dep, locale) : null].filter(Boolean).join(' · ') || '—'}
            </span>
          </span>
          {node.children.length > 0 && <span className="ms-auto shrink-0 text-xs text-slate-400">{countAll(node)}</span>}
          {node.status === 'on_leave' && <Badge tone="amber">{t('status_on_leave', 'hr')}</Badge>}
        </button>
      </div>
      {expanded && node.children.length > 0 && (
        <ul role="group" className="ms-3.5 border-s border-slate-200 ps-4 dark:border-slate-700">
          {node.children.map((c) => (
            <TreeNode key={c._id} node={c} companyId={companyId} search={search} depth={depth + 1} data={data} />
          ))}
        </ul>
      )}
    </li>
  );
}

function DepartmentsView({ data, companyId, locale }: { data: OrgChart; companyId: string; locale: string }) {
  const { t } = useLocale();
  const navigate = useNavigate();
  const flat = useMemo(() => {
    const out: OrgNode[] = [];
    const walk = (l: OrgNode[]) => l.forEach((n) => { out.push(n); walk(n.children); });
    walk(data.tree);
    return out;
  }, [data.tree]);
  const groups = [...data.departments.map((d) => ({ id: d._id as string | null, label: departmentLabel(d, locale) })), { id: null, label: t('noDepartment', 'hr') }];

  return (
    <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map((g) => {
        const people = flat.filter((p) => (p.departmentId ?? null) === g.id);
        const positions = data.positions.filter((p) => (p.departmentId ?? null) === g.id);
        if (!people.length && !positions.length) return null;
        const vacant = positions.reduce((n, p) => n + p.vacancies, 0);
        const unplaced = people.filter((p) => !p.positionId || !positions.some((pos) => pos._id === p.positionId));
        return (
          <section key={g.id ?? 'none'} className="rounded-xl border border-slate-200 dark:border-slate-700">
            <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{g.label}</h3>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                {t('peopleCount', 'hr', { count: people.length })}
                {vacant > 0 && <Badge tone="amber">{t('vacanciesCount', 'hr', { count: vacant })}</Badge>}
              </span>
            </header>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {positions.map((pos) => {
                const holders = people.filter((p) => p.positionId === pos._id);
                return (
                  <li key={pos._id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {positionLabel(pos, locale)}
                        {pos.grade && <span className="ms-2 text-xs text-slate-400">{pos.grade}</span>}
                      </span>
                      <span className="text-xs text-slate-500" dir="ltr">{pos.filled}/{pos.headcountBudget}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {holders.map((h) => (
                        <button key={h._id} type="button" onClick={() => navigate(`/employees/${h._id}?company=${companyId}`)} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-800 dark:text-slate-200">
                          {locale === 'ar' ? h.fullNameAr || h.fullName : h.fullName}
                        </button>
                      ))}
                      {Array.from({ length: Math.min(pos.vacancies, 12) }).map((_, i) => (
                        <span key={i} className="rounded-full border border-dashed border-amber-400 px-2.5 py-1 text-xs text-amber-700 dark:text-amber-400">{t('vacant', 'hr')}</span>
                      ))}
                      {pos.vacancies > 12 && <span className="text-xs text-amber-700">+{pos.vacancies - 12}</span>}
                      {pos.overBudget > 0 && <Badge tone="red">{t('overBudget', 'hr', { count: pos.overBudget })}</Badge>}
                    </div>
                  </li>
                );
              })}
              {unplaced.length > 0 && (
                <li className="px-4 py-3">
                  <div className="text-xs text-slate-500">{t('noPosition', 'hr')}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {unplaced.map((h) => (
                      <button key={h._id} type="button" onClick={() => navigate(`/employees/${h._id}?company=${companyId}`)} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-brand-50 dark:bg-slate-800 dark:text-slate-200">
                        {locale === 'ar' ? h.fullNameAr || h.fullName : h.fullName}
                      </button>
                    ))}
                  </div>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// ─── Positions ───────────────────────────────────────────────────────────────

function PositionsTab({ companyId, data }: { companyId: string; data: OrgChart }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const [editing, setEditing] = useState<Position | 'new' | null>(null);
  const [jdFor, setJdFor] = useState<Position | null>(null);
  const [fromJobs, setFromJobs] = useState(false);
  const canCreate = hasPermission('Employee Management', 'create');
  const del = useDeletePosition(companyId);
  const depName = (id: string | null) => (id ? departmentLabel(data.departments.find((d) => d._id === id), locale) : '—');

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t('positionsHelp', 'hr')}</p>
        <div className="flex shrink-0 gap-2">
          {canCreate && <Button size="sm" icon={<Briefcase className="size-4" />} onClick={() => setFromJobs(true)}>{t('fromJobsButton', 'hr')}</Button>}
          {canWrite && <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('addPosition', 'hr')}</Button>}
        </div>
      </div>
      {del.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{del.error.message}</p>}
      {data.positions.length === 0 ? (
        <EmptyState icon={<Building2 className="size-6" />} title={t('noPositions', 'hr')} text={t('noPositionsText', 'hr')} />
      ) : (
        <Table minWidth={760}>
          <thead>
            <tr>
              <Th>{t('positionTitle', 'hr')}</Th>
              <Th>{t('department', 'hr')}</Th>
              <Th>{t('grade', 'hr')}</Th>
              <Th>{t('headcount', 'hr')}</Th>
              <Th>{t('vacancies', 'hr')}</Th>
              <Th align="end"><span className="sr-only">{t('actions', 'hr')}</span></Th>
            </tr>
          </thead>
          <tbody>
            {data.positions.map((p) => (
              <tr key={p._id} className={rowClass}>
                <Td><span className="font-medium">{positionLabel(p, locale)}</span></Td>
                <Td>{depName(p.departmentId)}</Td>
                <Td>{p.grade || '—'}</Td>
                <Td><span dir="ltr">{p.filled} / {p.headcountMin ? `${p.headcountMin}–${p.headcountBudget}` : p.headcountBudget}</span></Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {p.vacancies > 0 ? <Badge tone="amber">{p.vacancies}</Badge> : p.overBudget > 0 ? <Badge tone="red">{t('overBudget', 'hr', { count: p.overBudget })}</Badge> : <Badge tone="green">{t('full', 'hr')}</Badge>}
                    {p.understaffed > 0 && <Badge tone="red">{t('understaffed', 'hr', { count: p.understaffed })}</Badge>}
                  </div>
                </Td>
                <Td align="end">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" icon={<FileText className="size-4" />} onClick={() => setJdFor(p)}>{t('jobDescription', 'jd')}</Button>
                    {canWrite && (
                      <>
                        <IconButton label={t('edit', 'hr')} onClick={() => setEditing(p)}><Pencil className="size-4" /></IconButton>
                        <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => del.mutate(p._id)}><Trash2 className="size-4" /></IconButton>
                      </>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {jdFor && (
        <JobDescriptionDialog
          companyId={companyId}
          positionId={jdFor._id}
          positionTitle={positionLabel(jdFor, locale)}
          canWrite={canWrite}
          onClose={() => setJdFor(null)}
        />
      )}
      {fromJobs && <PositionsFromJobsDialog companyId={companyId} data={data} onClose={() => setFromJobs(false)} />}
      {editing && <PositionDialog companyId={companyId} data={data} position={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

// Overtime rates: the form speaks percent (135), the API basis points (13500).
const bpToPct = (bp?: number | null) => (bp == null ? '' : String(bp / 100));
const pctToBp = (pct: string) => (pct.trim() === '' || !Number.isFinite(Number(pct)) ? null : Math.round(Number(pct) * 100));

function PositionDialog({ companyId, data, position, onClose }: { companyId: string; data: OrgChart; position: Position | null; onClose: () => void }) {
  const { t, locale } = useLocale();
  const save = useSavePosition(companyId);
  const [f, setF] = useState({
    en: position?.title.en || '',
    ar: position?.title.ar || '',
    departmentId: position?.departmentId || '',
    grade: position?.grade || '',
    headcountMin: String(position?.headcountMin ?? 0),
    headcountBudget: String(position?.headcountBudget ?? 1),
    reportsToPositionId: position?.reportsToPositionId || '',
    payMin: position?.payRange?.min == null ? '' : String(position.payRange.min),
    payMax: position?.payRange?.max == null ? '' : String(position.payRange.max),
    payCurrency: position?.payRange?.currency || 'EGP',
    otWeekday: bpToPct(position?.overtime?.weekdayBp),
    otRestDay: bpToPct(position?.overtime?.restDayBp),
    otHoliday: bpToPct(position?.overtime?.holidayBp),
  });
  const { hasPermission } = useAuth();
  // Pay ranges are salary data: shown and edited only with that permission.
  const canPay = hasPermission('Employee Sensitive Data', 'write') && (!position || position.payRange !== null);
  const [touched, setTouched] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const missingTitle = touched && !f.en.trim() && !f.ar.trim();
  const min = Math.max(0, parseInt(f.headcountMin, 10) || 0);
  const max = Math.max(0, parseInt(f.headcountBudget, 10) || 0);
  const badHeadcount = min > max;
  const payMin = f.payMin === '' ? null : Number(f.payMin);
  const payMax = f.payMax === '' ? null : Number(f.payMax);
  const badPay = payMin != null && payMax != null && payMin > payMax;

  const submit = () => {
    setTouched(true);
    if (!f.en.trim() && !f.ar.trim()) return;
    if (badHeadcount || badPay) return;
    save.mutate(
      {
        id: position?._id,
        body: {
          title: { en: f.en.trim(), ar: f.ar.trim() },
          departmentId: f.departmentId || null,
          grade: f.grade.trim(),
          headcountMin: min,
          headcountBudget: max,
          reportsToPositionId: f.reportsToPositionId || null,
          overtime: { weekdayBp: pctToBp(f.otWeekday), restDayBp: pctToBp(f.otRestDay), holidayBp: pctToBp(f.otHoliday) },
          ...(canPay ? { payRange: { min: payMin, max: payMax, currency: f.payCurrency.trim().toUpperCase() || 'EGP' } } : {}),
        },
      },
      { onSuccess: onClose }
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={position ? t('editPosition', 'hr') : t('addPosition', 'hr')}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'hr')}</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>{t('save', 'hr')}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {save.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{save.error.message}</p>}
        <Field label={t('titleAr', 'hr')} htmlFor="pos-ar">
          <input id="pos-ar" dir="rtl" className={inputClass} value={f.ar} onChange={set('ar')} />
        </Field>
        <Field label={t('titleEn', 'hr')} htmlFor="pos-en">
          <input id="pos-en" dir="ltr" className={inputClass} value={f.en} onChange={set('en')} />
        </Field>
        {missingTitle && <p className="text-xs text-rose-600 sm:col-span-2">{t('titleRequired', 'hr')}</p>}
        <Field label={t('department', 'hr')} htmlFor="pos-dep">
          <select id="pos-dep" className={selectClass} value={f.departmentId} onChange={set('departmentId')}>
            <option value="">—</option>
            {data.departments.map((d) => <option key={d._id} value={d._id}>{departmentLabel(d, locale)}</option>)}
          </select>
        </Field>
        <Field label={t('reportsTo', 'hr')} htmlFor="pos-parent" optional>
          <select id="pos-parent" className={selectClass} value={f.reportsToPositionId} onChange={set('reportsToPositionId')}>
            <option value="">—</option>
            {data.positions.filter((p) => p._id !== position?._id).map((p) => <option key={p._id} value={p._id}>{positionLabel(p, locale)}</option>)}
          </select>
        </Field>
        <Field label={t('grade', 'hr')} htmlFor="pos-grade" optional>
          <input id="pos-grade" className={inputClass} value={f.grade} onChange={set('grade')} />
        </Field>
        <div className="hidden sm:block" />
        <Field label={t('headcountMin', 'hr')} htmlFor="pos-min" hint={t('headcountMinHint', 'hr')}>
          <input id="pos-min" type="number" min={0} dir="ltr" className={inputClass} value={f.headcountMin} onChange={set('headcountMin')} />
        </Field>
        <Field label={t('headcountBudget', 'hr')} htmlFor="pos-budget" hint={t('headcountBudgetHint', 'hr')}>
          <input id="pos-budget" type="number" min={0} dir="ltr" className={inputClass} value={f.headcountBudget} onChange={set('headcountBudget')} />
        </Field>
        {badHeadcount && <p role="alert" className="text-xs text-rose-600 sm:col-span-2">{t('headcountMinAboveMax', 'hr')}</p>}

        {canPay && (
          <fieldset className="grid gap-4 border-t border-slate-200 pt-4 sm:col-span-2 sm:grid-cols-3 dark:border-slate-700">
            <legend className="sr-only">{t('payRange', 'hr')}</legend>
            <p className="text-sm font-medium text-slate-800 sm:col-span-3 dark:text-slate-100">{t('payRange', 'hr')}</p>
            <p className="-mt-3 text-xs text-slate-500 sm:col-span-3">{t('payRangeHint', 'hr')}</p>
            <Field label={t('payMin', 'hr')} htmlFor="pos-pay-min" optional>
              <input id="pos-pay-min" type="number" min={0} dir="ltr" className={inputClass} value={f.payMin} onChange={set('payMin')} />
            </Field>
            <Field label={t('payMax', 'hr')} htmlFor="pos-pay-max" optional>
              <input id="pos-pay-max" type="number" min={0} dir="ltr" className={inputClass} value={f.payMax} onChange={set('payMax')} />
            </Field>
            <Field label={t('currency', 'hr')} htmlFor="pos-pay-cur">
              <input id="pos-pay-cur" dir="ltr" maxLength={3} className={inputClass} value={f.payCurrency} onChange={set('payCurrency')} />
            </Field>
            {badPay && <p role="alert" className="text-xs text-rose-600 sm:col-span-3">{t('payMinAboveMax', 'hr')}</p>}
          </fieldset>
        )}

        <fieldset className="grid gap-4 border-t border-slate-200 pt-4 sm:col-span-2 sm:grid-cols-3 dark:border-slate-700">
          <legend className="sr-only">{t('overtimeRates', 'hr')}</legend>
          <p className="text-sm font-medium text-slate-800 sm:col-span-3 dark:text-slate-100">{t('overtimeRates', 'hr')}</p>
          <p className="-mt-3 text-xs text-slate-500 sm:col-span-3">{t('overtimeRatesHint', 'hr')}</p>
          <Field label={t('otWeekday', 'hr')} htmlFor="pos-ot-wd" optional>
            <input id="pos-ot-wd" type="number" min={0} step="any" dir="ltr" placeholder="135" className={inputClass} value={f.otWeekday} onChange={set('otWeekday')} />
          </Field>
          <Field label={t('otRestDay', 'hr')} htmlFor="pos-ot-rd" optional>
            <input id="pos-ot-rd" type="number" min={0} step="any" dir="ltr" placeholder="200" className={inputClass} value={f.otRestDay} onChange={set('otRestDay')} />
          </Field>
          <Field label={t('otHoliday', 'hr')} htmlFor="pos-ot-hd" optional>
            <input id="pos-ot-hd" type="number" min={0} step="any" dir="ltr" placeholder="300" className={inputClass} value={f.otHoliday} onChange={set('otHoliday')} />
          </Field>
        </fieldset>
      </div>
    </Dialog>
  );
}
