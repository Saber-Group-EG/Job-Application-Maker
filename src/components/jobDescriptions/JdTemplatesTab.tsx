// Org structure → JD templates: the company's own reusable Job Description
// templates. A position's JD can start from one (it is copied into the
// draft), so editing a template later never changes JDs already made.
import { useState } from 'react';
import { FileStack, Pencil, Plus, Trash2 } from 'lucide-react';
import Swal from '../../utils/swal';
import { useAuth } from '../../context/AuthContext';
import { useLocale } from '../../context/LocaleContext';
import { formatDay } from '../../utils/hrFormat';
import { useDeleteJdTemplate, useJdTemplates, useSaveJdTemplate } from '../../hooks/queries/useJobDescriptions';
import {
  Button, Card, Dialog, EmptyState, ErrorState, Field, IconButton, SkeletonRows, Table, Td, Th, inputClass, rowClass,
} from '../../pages/promos/components/PromoUI';
import type { JdContent, JdTemplate } from '../../types/hr';
import { JdContentFields } from './JobDescriptionDialog';
import JdAiPanel from './JdAiPanel';

const emptyContent = (): JdContent => ({
  summary: { en: '', ar: '' },
  duties: [],
  qualifications: { education: [], experience: [], skills: [], certifications: [] },
  competencies: [],
  supervisory: { en: '', ar: '' },
  workingConditions: { en: '', ar: '' },
  kpis: [],
});

export default function JdTemplatesTab({ companyId }: { companyId: string }) {
  const { t, locale } = useLocale();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('Employee Management', 'write');
  const { data = [], isLoading, isError, error, refetch } = useJdTemplates(companyId);
  const del = useDeleteJdTemplate(companyId);
  const [editing, setEditing] = useState<JdTemplate | 'new' | null>(null);
  const name = (tpl: JdTemplate) => (locale === 'ar' && tpl.name.ar) || tpl.name.en || tpl.name.ar;

  const remove = async (tpl: JdTemplate) => {
    const answer = await Swal.fire({
      text: t('tplDeleteConfirm', 'jd', { name: name(tpl) }),
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: t('tplDelete', 'jd'),
      cancelButtonText: t('cancel', 'jd'),
      confirmButtonColor: '#ef4444',
    });
    if (answer.isConfirmed) del.mutate(tpl._id);
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
        <p className="text-sm text-slate-500">{t('tplHelp', 'jd')}</p>
        {canWrite && <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>{t('tplNew', 'jd')}</Button>}
      </div>
      {del.error && <p role="alert" className="px-4 pt-3 text-sm text-rose-600">{del.error.message}</p>}
      {isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <table className="w-full"><tbody><SkeletonRows rows={4} cols={3} /></tbody></table>
      ) : data.length === 0 ? (
        <EmptyState icon={<FileStack className="size-6" />} title={t('tplNone', 'jd')} text={t('tplNoneText', 'jd')} />
      ) : (
        <Table minWidth={600}>
          <thead>
            <tr>
              <Th>{t('tplName', 'jd')}</Th>
              <Th>{t('tplCategory', 'jd')}</Th>
              <Th>{t('duties', 'jd')}</Th>
              <Th>{t('tplUpdated', 'jd')}</Th>
              <Th align="end"><span className="sr-only">{t('tplActions', 'jd')}</span></Th>
            </tr>
          </thead>
          <tbody>
            {data.map((tpl) => (
              <tr key={tpl._id} className={rowClass}>
                <Td><span className="font-medium">{name(tpl)}</span></Td>
                <Td>{tpl.category || '—'}</Td>
                <Td>{tpl.content.duties.length}</Td>
                <Td>{formatDay(tpl.updatedAt, locale)}</Td>
                <Td align="end">
                  <div className="flex justify-end gap-1">
                    <IconButton label={canWrite ? t('tplEdit', 'jd') : t('previewJd', 'jd')} onClick={() => setEditing(tpl)}><Pencil className="size-4" /></IconButton>
                    {canWrite && <IconButton label={t('tplDelete', 'jd')} tone="danger" onClick={() => remove(tpl)}><Trash2 className="size-4" /></IconButton>}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {editing && (
        <JdTemplateDialog companyId={companyId} template={editing === 'new' ? null : editing} canWrite={canWrite} onClose={() => setEditing(null)} />
      )}
    </Card>
  );
}

function JdTemplateDialog({ companyId, template, canWrite, onClose }: {
  companyId: string; template: JdTemplate | null; canWrite: boolean; onClose: () => void;
}) {
  const { t } = useLocale();
  const save = useSaveJdTemplate(companyId);
  const [en, setEn] = useState(template?.name.en || '');
  const [ar, setAr] = useState(template?.name.ar || '');
  const [category, setCategory] = useState(template?.category || '');
  const [c, setC] = useState<JdContent>(() => template?.content ?? emptyContent());
  const [touched, setTouched] = useState(false);
  const missingName = !en.trim() && !ar.trim();

  const submit = () => {
    setTouched(true);
    if (missingName) return;
    save.mutate(
      { id: template?._id, body: { name: { en: en.trim(), ar: ar.trim() }, category: category.trim(), content: c } },
      { onSuccess: onClose }
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      title={template ? t('tplEditTitle', 'jd') : t('tplNew', 'jd')}
      description={t('tplEditorHint', 'jd')}
      footer={canWrite ? (
        <>
          <Button onClick={onClose}>{t('cancel', 'jd')}</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>{t('save', 'jd')}</Button>
        </>
      ) : <Button onClick={onClose}>{t('close', 'jd')}</Button>}
    >
      <fieldset disabled={!canWrite} className="space-y-5">
        {save.error && <p role="alert" className="text-sm text-rose-600">{save.error.message}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={`${t('tplName', 'jd')} (${t('english', 'jd')})`} htmlFor="tpl-en">
            <input id="tpl-en" dir="ltr" className={inputClass} value={en} onChange={(e) => setEn(e.target.value)} />
          </Field>
          <Field label={`${t('tplName', 'jd')} (${t('arabic', 'jd')})`} htmlFor="tpl-ar">
            <input id="tpl-ar" dir="rtl" className={inputClass} value={ar} onChange={(e) => setAr(e.target.value)} />
          </Field>
          <Field label={t('tplCategory', 'jd')} htmlFor="tpl-cat" optional>
            <input id="tpl-cat" className={inputClass} value={category} placeholder={t('tplCategoryPlaceholder', 'jd')} onChange={(e) => setCategory(e.target.value)} />
          </Field>
        </div>
        {touched && missingName && <p className="text-xs text-rose-600">{t('tplNameRequired', 'jd')}</p>}
        {canWrite && (
          <JdAiPanel companyId={companyId} template={{ title: { en: en.trim(), ar: ar.trim() }, department: category.trim() }} current={c}
            hasContent={Boolean(c.summary.en.trim() || c.summary.ar.trim() || c.duties.length)}
            onFill={(content) => setC((p) => ({ ...content, layout: p.layout, customSections: p.customSections }))} />
        )}
        <JdContentFields c={c} patch={(fn) => setC(fn)} />
      </fieldset>
    </Dialog>
  );
}
