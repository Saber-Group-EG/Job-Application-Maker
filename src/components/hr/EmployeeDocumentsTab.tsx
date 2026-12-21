// Employee profile > Documents: private files by type (national ID, passport,
// certificates...) with expiry dates, and the signed contracts, listed
// automatically. Files open through 60-second links from the API.
import { useMemo, useState } from 'react';
import { ExternalLink, FileSignature, FileText, Image as ImageIcon, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { docTypeLabel, useDeleteDocument, useDocumentTypes, useEmployeeDocuments, useUpdateDocument, useUploadDocument } from '../../hooks/queries/useDocuments';
import { hrService } from '../../services/hrService';
import { formatDay } from '../../utils/hrFormat';
import { downloadSignedContract } from '../../utils/signedContractPdf';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, inputClass, selectClass } from '../../pages/promos/components/PromoUI';
import type { DocumentType, EmployeeDoc } from '../../types/hr';

const MAX = 10 * 1024 * 1024;
const ACCEPT = 'application/pdf,image/jpeg,image/png';
const todayKey = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

export default function EmployeeDocumentsTab({ companyId, employeeId, self = false }: { companyId: string; employeeId: string; self?: boolean }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const q = useEmployeeDocuments(companyId, employeeId);
  const types = useDocumentTypes(companyId);
  const del = useDeleteDocument(companyId, employeeId);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<EmployeeDoc | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canWrite = !self && hasPermission('Employee Management', 'write');
  // An employee may add their own documents (always visible to them and HR).
  const canAdd = canWrite || self;

  const groups = useMemo(() => {
    const m = new Map<DocumentType, EmployeeDoc[]>();
    for (const d of q.data || []) m.set(d.type, [...(m.get(d.type) || []), d]);
    // The company's order first, then any type no longer on its list.
    const order = (types.data || []).map((x) => x.key);
    return [...m.keys()].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)).map((ty) => [ty, m.get(ty)!] as const);
  }, [q.data, types.data]);

  const open = async (d: EmployeeDoc) => {
    setOpening(d._id);
    setErr(null);
    try {
      if (d.kind === 'contract') {
        const url = await hrService.contractFileUrl(companyId, employeeId, d.contractId!);
        if (url) window.open(url, '_blank', 'noopener');
        else await downloadSignedContract(d.contractId!, locale === 'ar' ? 'ar' : 'en');
      } else {
        window.open(await hrService.documentUrl(companyId, d._id), '_blank', 'noopener');
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setOpening(null);
    }
  };

  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t('documentsHelp', 'hr')}</p>
        {canAdd && <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{t('addDocument', 'hr')}</Button>}
      </div>
      {(err || del.error) && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{err || del.error?.message}</p>}
      {q.isLoading ? (
        <table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table>
      ) : !groups.length ? (
        <EmptyState icon={<FileText className="size-6" />} title={t('noDocuments', 'hr')} text={t('noDocumentsText', 'hr')} />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {groups.map(([type, docs]) => (
            <section key={type} className="p-4">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{docTypeLabel(types.data, type, locale, t)}</h4>
              <ul className="space-y-2">
                {docs.map((d) => {
                  const expiry = d.expiryDate?.slice(0, 10);
                  const expired = expiry && expiry < todayKey();
                  const soon = expiry && !expired && expiry <= inDays(30);
                  const Icon = d.kind === 'contract' ? FileSignature : d.mimeType.startsWith('image/') ? ImageIcon : FileText;
                  return (
                    <li key={d._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700">
                      <button type="button" onClick={() => void open(d)} disabled={opening === d._id} className="flex min-w-0 items-center gap-3 text-start hover:text-brand-600">
                        <Icon className="size-5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{d.title || d.fileName || docTypeLabel(types.data, d.type, locale, t)}</span>
                          <span className="block text-xs text-slate-500">
                            {d.kind === 'contract'
                              ? t('signedOn', 'hr', { date: formatDay(d.signedAt, locale) })
                              : [d.fileName, d.issueDate ? t('issuedOn', 'hr', { date: formatDay(d.issueDate, locale) }) : null].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <ExternalLink className="size-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                      <div className="flex items-center gap-2">
                        {d.visibility === 'hr' && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><Lock className="size-3" />{t('hrOnly', 'hr')}</span>}
                        {expired && <Badge tone="red">{t('expired', 'hr')}</Badge>}
                        {soon && <Badge tone="amber">{t('expiresOn', 'hr', { date: formatDay(d.expiryDate, locale) })}</Badge>}
                        {!expired && !soon && expiry && <span className="text-xs text-slate-500">{t('expiresOn', 'hr', { date: formatDay(d.expiryDate, locale) })}</span>}
                        {canWrite && d.kind === 'file' && (
                          <>
                            <IconButton label={t('edit', 'hr')} onClick={() => setEditing(d)}><Pencil className="size-4" /></IconButton>
                            <IconButton label={t('delete', 'hr')} tone="danger" onClick={() => del.mutate(d._id)}><Trash2 className="size-4" /></IconButton>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      {adding && <DocumentDialog companyId={companyId} employeeId={employeeId} self={self} onClose={() => setAdding(false)} />}
      {editing && <DocumentDialog companyId={companyId} employeeId={employeeId} doc={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function DocumentDialog({ companyId, employeeId, doc, onClose, self = false }: { companyId: string; employeeId: string; doc?: EmployeeDoc; onClose: () => void; self?: boolean }) {
  const { t, locale } = useLocale();
  const types = useDocumentTypes(companyId);
  const upload = useUploadDocument(companyId, employeeId);
  const update = useUpdateDocument(companyId, employeeId);
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [f, setF] = useState({
    type: (doc?.type || 'national_id') as DocumentType,
    title: doc?.title || '',
    issueDate: doc?.issueDate?.slice(0, 10) || '',
    expiryDate: doc?.expiryDate?.slice(0, 10) || '',
    visibility: doc?.visibility || ('hr' as 'employee' | 'hr'),
  });
  const pick = (fl?: File) => {
    setFileErr(null);
    if (!fl) return;
    if (!ACCEPT.split(',').includes(fl.type)) return setFileErr(t('onlyPdfImages', 'hr'));
    if (fl.size > MAX) return setFileErr(t('tooLarge10', 'hr'));
    setFile(fl);
  };
  const meta = { type: f.type, title: f.title.trim(), issueDate: f.issueDate || null, expiryDate: f.expiryDate || null, visibility: f.visibility };
  const busy = upload.isPending || update.isPending;
  const error = fileErr || upload.error?.message || update.error?.message;
  return (
    <Dialog open onClose={onClose} title={doc ? t('editDocument', 'hr') : t('addDocument', 'hr')} description={doc ? undefined : t('uploadHint', 'hr')}
      footer={<><Button onClick={onClose}>{t('cancel', 'hr')}</Button><Button variant="primary" loading={busy} disabled={!doc && !file} onClick={() => (doc ? update.mutate({ id: doc._id, body: meta }, { onSuccess: onClose }) : file && upload.mutate({ file, meta }, { onSuccess: onClose }))}>{t('save', 'hr')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
        {!doc && (
          <div className="sm:col-span-2">
            <Field label={t('file', 'hr')} htmlFor="doc-file" hint={t('fileHint', 'hr')}>
              <input id="doc-file" type="file" accept={ACCEPT} className="block w-full text-sm" onChange={(e) => pick(e.target.files?.[0])} />
            </Field>
          </div>
        )}
        <Field label={t('documentType', 'hr')} htmlFor="doc-type">
          <select id="doc-type" className={selectClass} value={f.type} onChange={(e) => setF((s) => ({ ...s, type: e.target.value as DocumentType }))}>
            {(types.data || []).filter((x) => (x.key !== 'contract' && x.active !== false) || x.key === doc?.type).map((x) => <option key={x.key} value={x.key}>{docTypeLabel(types.data, x.key, locale, t)}</option>)}
          </select>
        </Field>
        <Field label={t('documentTitle', 'hr')} htmlFor="doc-title" optional><input id="doc-title" className={inputClass} value={f.title} onChange={(e) => setF((s) => ({ ...s, title: e.target.value }))} /></Field>
        <Field label={t('issueDate', 'hr')} htmlFor="doc-issue" optional><input id="doc-issue" type="date" className={inputClass} value={f.issueDate} onChange={(e) => setF((s) => ({ ...s, issueDate: e.target.value }))} /></Field>
        <Field label={t('expiryDate', 'hr')} htmlFor="doc-exp" optional hint={t('expiryHint', 'hr')}><input id="doc-exp" type="date" className={inputClass} value={f.expiryDate} onChange={(e) => setF((s) => ({ ...s, expiryDate: e.target.value }))} /></Field>
        {!self && <div className="sm:col-span-2">
          <Field label={t('whoCanSee', 'hr')} htmlFor="doc-vis">
            <select id="doc-vis" className={selectClass} value={f.visibility} onChange={(e) => setF((s) => ({ ...s, visibility: e.target.value as 'employee' | 'hr' }))}>
              <option value="hr">{t('visibility_hr', 'hr')}</option>
              <option value="employee">{t('visibility_employee', 'hr')}</option>
            </select>
          </Field>
        </div>}
      </div>
    </Dialog>
  );
}
