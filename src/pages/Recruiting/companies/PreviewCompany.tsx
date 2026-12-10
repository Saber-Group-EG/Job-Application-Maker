import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { useState, useEffect, useMemo } from "react";
import Swal from '../../../utils/swal';
import { companyPassMark } from './components/CompanyDefaultsCard';
import { companyCurrency } from '../../../utils/money';
import { paths } from '../../../router/Paths';
import { Link, useParams } from "react-router";
import PageMeta from "../../../components/common/PageMeta";
import LoadingSpinner from "../../../components/common/LoadingSpinner";
import { Modal } from "../../../components/ui/modal";
import {
  ArrowLeft,
  Building,
  Building2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  SlidersHorizontal,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import { useLocale } from "../../../context/LocaleContext";
import {
  useCompany,
  useDepartments,
  useUpdateCompany,
  useCreateDepartment,
  useUpdateDepartment,
  useDeleteDepartment,
} from "../../../hooks/queries";
import { uploadToCloudinary } from "../../../services/cloudinaryService";
import { useFormDraft } from "../../../hooks/useFormDraft";
import { useUndo } from "../../../context/UndoContext";
import DraftBanner from "../../../components/common/DraftBanner";
import { toPlainString } from "../../../utils/strings";
import type { Company } from "../../../types/companies";
import type { Department } from "../../../types/departments";
import DepartmentModalForm, { type DepartmentForm } from "./DepartmentModalForm";
import {
  Badge,
  Button,
  Card,
  CardToolbar,
  EmptyState,
  Field,
  IconButton,
  PageShell,
  SectionTitle,
  Table,
  Td,
  Th,
  focusRing,
  inputClass,
  rowClass,
  ErrorState,
} from "../../../components/ui/kit";

const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/i;

type CompanyForm = {
  name: { en: string; ar: string; };
  description: { en: string; ar: string; };
  address: Array<{ en: string; ar: string; location: string; }>;
  contactEmail?: string;
  phone?: string;
  website?: string;
  logoPath?: string;
  isActive?: boolean;
};

export default function PreviewCompany() {
  const { companyId } = useParams<{ companyId: string }>();
  const { hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const canEdit = hasPermission("Company Management", "write");

  // The route is `company/:companyId`, so anything can arrive here. Only ask
  // the API for a real ObjectId; a stray segment (e.g. `/company/add`) must
  // never become a 500 from the backend's Mongo casts.
  const hasValidCompanyId = !!companyId && OBJECT_ID_PATTERN.test(companyId);

  const { data: companyData, isLoading: loading, error: companyError, refetch: refetchCompany } = useCompany(companyId || "", { enabled: hasValidCompanyId });
  const { data: departments = [] } = useDepartments(companyId, { enabled: hasValidCompanyId });

  const updateCompanyMutation = useUpdateCompany();
  const createDepartmentMutation = useCreateDepartment();
  const updateDepartmentMutation = useUpdateDepartment();
  const deleteDepartmentMutation = useDeleteDepartment();

  const [companyForm, setCompanyForm] = useState<CompanyForm>({
    name: { en: "", ar: "" },
    description: { en: "", ar: "" },
    address: [{ en: "", ar: "", location: "" }],
    contactEmail: "",
    phone: "",
    website: "",
    logoPath: "",
    isActive: true,
  });

  const [isEditingCompany, setIsEditingCompany] = useState(false);
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [departmentForm, setDepartmentForm] = useState<DepartmentForm>({
    companyId: companyId || "",
    name: { en: "", ar: "" },
    description: { en: "", ar: "" },
  });

  // The company as saved on the server, in form shape.
  const loadedCompany = useMemo<CompanyForm | null>(() => {
    if (!companyData) return null;
    // Some endpoints wrap the company in { company } or { data }.
    const wrapped = companyData as Company & { company?: Company; data?: Company };
    const c: Company = wrapped.company ?? wrapped.data ?? wrapped;
    return {
      name: {
        en: typeof c.name === 'object' ? c.name.en || '' : toPlainString(c.name) || '',
        ar: typeof c.name === 'object' ? c.name.ar || '' : '',
      },
      description: {
        en: typeof c.description === 'object' ? c.description.en || '' : toPlainString(c.description) || '',
        ar: typeof c.description === 'object' ? c.description.ar || '' : '',
      },
      address: Array.isArray(c.address) && c.address.length > 0 ? c.address.map((a) => ({
        en: a.en || '',
        ar: a.ar || '',
        location: a.location || ''
      })) : [{ en: "", ar: "", location: "" }],
      contactEmail: c.contactEmail || "",
      phone: c.phone || "",
      website: c.website || "",
      logoPath: c.logoPath || "",
      isActive: c.isActive ?? true,
    };
  }, [companyData]);

  const loadCompanyForm = () => {
    if (loadedCompany) setCompanyForm(loadedCompany);
  };

  useEffect(loadCompanyForm, [loadedCompany]);

  const { offerUndo } = useUndo();

  // Unsaved profile edits survive a refresh (and reopen edit mode).
  const companyDraft = useFormDraft({
    key: `company:edit:${companyId}`,
    value: companyForm,
    baseline: loadedCompany ?? undefined,
    ready: !!loadedCompany,
    enabled: hasValidCompanyId && canEdit,
    onRestore: (saved) => {
      setCompanyForm(saved);
      setIsEditingCompany(true);
    },
  });

  // Cancel throws away unsaved edits.
  const cancelEditing = () => {
    companyDraft.discard();
    loadCompanyForm();
    setIsEditingCompany(false);
  };

  const removeAddress = (idx: number) => {
    let before: CompanyForm['address'] | null = null;
    setCompanyForm((p) => {
      before = p.address;
      return { ...p, address: p.address.filter((_, i) => i !== idx) };
    });
    offerUndo(t('undoEntryRemoved', 'common'), () => {
      const snapshot = before;
      if (snapshot) setCompanyForm((p) => ({ ...p, address: snapshot }));
    });
  };

  const handleLogoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSaving(true);
    try {
      const logoPath = await uploadToCloudinary(file);
      setCompanyForm(prev => ({ ...prev, logoPath }));
    } catch (err) {
      Swal.fire(t('uploadFailed', 'companies'), (err as Error)?.message || t('uploadFailedText', 'companies'), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveCompany = async () => {
    setIsSaving(true);
    try {
      await updateCompanyMutation.mutateAsync({ id: companyId!, data: companyForm });
      // discard (not clear) so later edits on this page are kept as drafts too.
      companyDraft.discard();
      setIsEditingCompany(false);
      Swal.fire({ title: t('profileUpdated', 'companies'), icon: "success", timer: 1500, showConfirmButton: false });
    } catch (err) {
      Swal.fire(t('updateFailedTitle', 'companies'), (err as Error)?.message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddAddress = () => {
    setCompanyForm(prev => ({
      ...prev,
      address: [...prev.address, { en: "", ar: "", location: "" }]
    }));
  };

  const handleDeleteDepartment = async (deptId: string) => {
    const result = await Swal.fire({
      title: t('eliminateDept', 'companies'),
      text: t('eliminateDeptDesc', 'companies'),
      icon: "warning",
      showCancelButton: true,
      cancelButtonText: t('cancel', 'common'),
      confirmButtonColor: "#ef4444",
      confirmButtonText: t('dissolveConfirm', 'companies')
    });
    if (result.isConfirmed) {
      try {
        await deleteDepartmentMutation.mutateAsync(deptId);
        Swal.fire({ title: t('dissolved', 'companies'), icon: "success", timer: 1500, showConfirmButton: false });
      } catch (err) {
        Swal.fire(t('error', 'companies'), (err as Error)?.message, "error");
      }
    }
  };

  const handleDeptSubmit = async (e: FormEvent): Promise<boolean> => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (editingDeptId) {
        await updateDepartmentMutation.mutateAsync({ id: editingDeptId, data: departmentForm });
      } else {
        await createDepartmentMutation.mutateAsync(departmentForm);
      }
      setShowDeptModal(false);
      setEditingDeptId(null);
      setDepartmentForm({ companyId: companyId!, name: { en: "", ar: "" }, description: { en: "", ar: "" } });
      Swal.fire({ title: editingDeptId ? t('updatedTitle', 'companies') : t('createdTitle', 'companies'), icon: "success", timer: 1500, showConfirmButton: false });
      return true;
    } catch (err) {
      Swal.fire(t('error', 'companies'), (err as Error)?.message, "error");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) return <LoadingSpinner fullPage />;

  const pick = (en?: string, ar?: string) =>
    locale === 'ar' ? (toPlainString(ar) || toPlainString(en) || '') : (toPlainString(en) || toPlainString(ar) || '');
  const companyName = pick(companyForm.name?.en, companyForm.name?.ar);

  const openDeptModal = (dept?: Department) => {
    setEditingDeptId(dept?._id ?? null);
    setDepartmentForm({
      companyId: companyId!,
      name: { en: dept?.name?.en || "", ar: dept?.name?.ar || "" },
      description: { en: dept?.description?.en || "", ar: dept?.description?.ar || "" },
    });
    setShowDeptModal(true);
  };

  const updateAddress = (idx: number, key: "en" | "ar" | "location", value: string) => {
    setCompanyForm(p => ({
      ...p,
      address: p.address.map((a, i) => (i === idx ? { ...a, [key]: value } : a)),
    }));
  };

  const back = (
    <Link
      to="/companies"
      className={`inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white ${focusRing}`}
    >
      <ArrowLeft className="size-4 rtl:rotate-180" />
      {t('backToCompanies', 'companies')}
    </Link>
  );

  const logo = (
    <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      {companyForm.logoPath ? (
        <img src={companyForm.logoPath} alt="" className="size-full object-cover" />
      ) : (
        companyName.charAt(0).toUpperCase() || <Building2 className="size-5" />
      )}
    </span>
  );

  if (!hasValidCompanyId) {
    return (
      <PageShell back={back} title={t('companyNotFound', 'companies')}>
        <Card>
          <EmptyState
            icon={<Building2 className="size-6" />}
            title={t('companyNotFound', 'companies')}
            text={t('companyNotFoundDesc', 'companies')}
          />
        </Card>
      </PageShell>
    );
  }

  if (!companyData && companyError) {
    return (
      <PageShell back={back} title={t('loadFailedTitle', 'common')}>
        <Card>
          <ErrorState error={companyError} onRetry={() => refetchCompany()} />
        </Card>
      </PageShell>
    );
  }

  return (
    <>
      <PageMeta title={t('previewPageTitle', 'companies', { name: companyName })} description={t('previewPageDesc', 'companies')} />
      <PageShell
        back={back}
        title={
          <span className="flex items-center gap-3">
            {logo}
            <span className="min-w-0 truncate">{companyName}</span>
          </span>
        }
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={companyForm.isActive ? "green" : "slate"}>
              {companyForm.isActive ? t('active', 'companies') : t('disabled', 'companies')}
            </Badge>
            <span>{t('activeDepartments', 'companies', { count: departments.length })}</span>
          </span>
        }
        actions={
          canEdit &&
          (isEditingCompany ? (
            <>
              <Button onClick={cancelEditing} disabled={isSaving}>{t('cancel', 'companies')}</Button>
              <Button variant="primary" onClick={handleSaveCompany} loading={isSaving}>
                {t('saveChanges', 'companies')}
              </Button>
            </>
          ) : (
            <Button icon={<Pencil className="size-4" />} onClick={() => setIsEditingCompany(true)}>
              {t('edit', 'companies')}
            </Button>
          ))
        }
      >
        <DraftBanner draft={companyDraft} onDiscard={loadCompanyForm} className="mb-6" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardToolbar>
                <SectionTitle icon={<Building2 className="size-4" />}>{t('companyInformationTitle', 'companies')}</SectionTitle>
              </CardToolbar>
              {isEditingCompany ? (
                <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
                  <Field label={t('legalNameEn', 'companies')} htmlFor="pc-name-en">
                    <input
                      id="pc-name-en"
                      dir="ltr"
                      value={companyForm.name.en}
                      onChange={(e) => setCompanyForm(p => ({ ...p, name: { ...p.name, en: e.target.value } }))}
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t('legalNameAr', 'companies')} htmlFor="pc-name-ar">
                    <input
                      id="pc-name-ar"
                      dir="rtl"
                      value={companyForm.name.ar}
                      onChange={(e) => setCompanyForm(p => ({ ...p, name: { ...p.name, ar: e.target.value } }))}
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t('companyDescEnTitle', 'companies')} htmlFor="pc-desc-en">
                    <textarea
                      id="pc-desc-en"
                      dir="ltr"
                      rows={4}
                      value={companyForm.description.en}
                      onChange={(e) => setCompanyForm(p => ({ ...p, description: { ...p.description, en: e.target.value } }))}
                      className={`${inputClass} resize-y`}
                    />
                  </Field>
                  <Field label={t('companyDescArTitle', 'companies')} htmlFor="pc-desc-ar">
                    <textarea
                      id="pc-desc-ar"
                      dir="rtl"
                      rows={4}
                      value={companyForm.description.ar}
                      onChange={(e) => setCompanyForm(p => ({ ...p, description: { ...p.description, ar: e.target.value } }))}
                      className={`${inputClass} resize-y`}
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label={t('corporateBrandAsset', 'companies')} hint={t('logoHint', 'companies')}>
                      <div className="flex items-center gap-4">
                        {logo}
                        <label
                          className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-within:ring-2 focus-within:ring-brand-500/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${isSaving ? "pointer-events-none opacity-50" : ""}`}
                        >
                          <Upload className="size-4" />
                          {t('uploadCompanyMark', 'companies')}
                          <input type="file" accept="image/*" className="sr-only" onChange={handleLogoChange} disabled={isSaving} />
                        </label>
                      </div>
                    </Field>
                  </div>
                </div>
              ) : (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 sm:grid-cols-2">
                  <Detail label={t('legalNameEn', 'companies')} dir="ltr">{companyForm.name.en}</Detail>
                  <Detail label={t('legalNameAr', 'companies')} dir="rtl">{companyForm.name.ar}</Detail>
                  <Detail label={t('companyDescEnTitle', 'companies')} dir="ltr">{companyForm.description.en}</Detail>
                  <Detail label={t('companyDescArTitle', 'companies')} dir="rtl">{companyForm.description.ar}</Detail>
                </dl>
              )}
            </Card>

            <Card>
              <CardToolbar>
                <SectionTitle icon={<Building className="size-4" />}>{t('departmentSection', 'companies')}</SectionTitle>
                {canEdit && (
                  <Button onClick={() => openDeptModal()} icon={<Plus className="size-4" />}>
                    {t('createDepartment', 'companies')}
                  </Button>
                )}
              </CardToolbar>
              {departments.length === 0 ? (
                <EmptyState
                  icon={<Building className="size-6" />}
                  title={t('noDepartmentsTitle', 'companies')}
                  text={t('noDepartmentsText', 'companies')}
                />
              ) : (
                <Table minWidth={520}>
                  <thead>
                    <tr>
                      <Th>{t('colDepartment', 'companies')}</Th>
                      <Th>{t('colDescription', 'companies')}</Th>
                      <Th align="end"><span className="sr-only">{t('colActions', 'companies')}</span></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {departments.map((dept) => {
                      const deptName = pick(dept.name?.en, dept.name?.ar) || toPlainString(dept.name);
                      const deptDesc = pick(dept.description?.en, dept.description?.ar);
                      return (
                        <tr key={dept._id} className={rowClass}>
                          <Td>
                            <p className="font-medium text-slate-900 dark:text-white">{deptName}</p>
                            {locale !== 'ar' && dept.name?.ar && (
                              <p className="text-xs text-slate-500 dark:text-slate-400"><bdi>{toPlainString(dept.name.ar)}</bdi></p>
                            )}
                          </Td>
                          <Td className="max-w-md">
                            <p className="line-clamp-2 text-slate-500 dark:text-slate-400">{deptDesc || t('noOverview', 'companies')}</p>
                          </Td>
                          <Td align="end">
                            <div className="flex justify-end gap-1">
                              <IconButton label={t('editDepartmentLabel', 'companies', { name: deptName })} onClick={() => openDeptModal(dept)}>
                                <Pencil className="size-4" />
                              </IconButton>
                              <IconButton tone="danger" label={t('deleteDepartmentLabel', 'companies', { name: deptName })} onClick={() => handleDeleteDepartment(dept._id)}>
                                <Trash2 className="size-4" />
                              </IconButton>
                            </div>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardToolbar>
                <SectionTitle icon={<Mail className="size-4" />}>{t('contact', 'companies')}</SectionTitle>
              </CardToolbar>
              {isEditingCompany ? (
                <div className="space-y-4 p-4">
                  <Field label={t('mailAddress', 'companies')} htmlFor="pc-email">
                    <input
                      id="pc-email"
                      type="email"
                      dir="ltr"
                      value={companyForm.contactEmail}
                      onChange={(e) => setCompanyForm(p => ({ ...p, contactEmail: e.target.value }))}
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t('phone', 'companies')} htmlFor="pc-phone">
                    <input
                      id="pc-phone"
                      type="tel"
                      dir="ltr"
                      value={companyForm.phone}
                      onChange={(e) => setCompanyForm(p => ({ ...p, phone: e.target.value }))}
                      className={inputClass}
                    />
                  </Field>
                  <Field label={t('website', 'companies')} htmlFor="pc-website">
                    <input
                      id="pc-website"
                      type="url"
                      dir="ltr"
                      value={companyForm.website}
                      onChange={(e) => setCompanyForm(p => ({ ...p, website: e.target.value }))}
                      className={inputClass}
                    />
                  </Field>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  <ContactRow icon={<Mail className="size-4" />} label={t('mailAddress', 'companies')} value={companyForm.contactEmail} href={companyForm.contactEmail ? `mailto:${companyForm.contactEmail}` : undefined} />
                  <ContactRow icon={<Phone className="size-4" />} label={t('phone', 'companies')} value={companyForm.phone} href={companyForm.phone ? `tel:${companyForm.phone}` : undefined} />
                  <ContactRow icon={<Globe className="size-4" />} label={t('website', 'companies')} value={companyForm.website} href={companyForm.website ? (/^https?:\/\//i.test(companyForm.website) ? companyForm.website : `https://${companyForm.website}`) : undefined} external />
                </ul>
              )}
            </Card>

            {/* What new jobs start with lives in Company settings. */}
            {companyId && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <SlidersHorizontal className="size-4 shrink-0 text-slate-400" />
                    {t('defaultsSummary', 'companies', {
                      currency: companyCurrency(companyData),
                      passMark: companyPassMark(companyData) ?? '—',
                    })}
                  </span>
                  <Link
                    to={`${paths.companySettings.tab('general')}?company=${companyId}`}
                    className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"
                  >
                    {t('defaultsChange', 'companies')}
                  </Link>
                </div>
              </Card>
            )}

            <Card>
              <CardToolbar>
                <SectionTitle icon={<MapPin className="size-4" />}>{t('location', 'companies')}</SectionTitle>
              </CardToolbar>
              {isEditingCompany ? (
                <div className="space-y-4 p-4">
                  {companyForm.address.map((addr, idx) => (
                    <div key={idx} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {t('locationNumber', 'companies', { n: idx + 1 })}
                        </p>
                        {companyForm.address.length > 1 && (
                          <IconButton
                            tone="danger"
                            label={t('dissolveLocation', 'companies')}
                            onClick={() => removeAddress(idx)}
                          >
                            <Trash2 className="size-4" />
                          </IconButton>
                        )}
                      </div>
                      <input
                        dir="ltr"
                        aria-label={t('companyAddressEn', 'companies')}
                        placeholder={t('companyAddressEn', 'companies')}
                        value={addr.en}
                        onChange={(e) => updateAddress(idx, "en", e.target.value)}
                        className={inputClass}
                      />
                      <input
                        dir="rtl"
                        aria-label={t('companyAddressAr', 'companies')}
                        placeholder={t('companyAddressAr', 'companies')}
                        value={addr.ar}
                        onChange={(e) => updateAddress(idx, "ar", e.target.value)}
                        className={inputClass}
                      />
                      <input
                        dir="ltr"
                        aria-label={t('googleMapsUrl', 'companies')}
                        placeholder={t('googleMapsUrl', 'companies')}
                        value={addr.location}
                        onChange={(e) => updateAddress(idx, "location", e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  ))}
                  <Button onClick={handleAddAddress} icon={<Plus className="size-4" />} className="w-full">
                    {t('addLocationBtn', 'companies')}
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {companyForm.address.map((addr, idx) => {
                    const text = pick(addr.en, addr.ar);
                    return (
                      <li key={idx} className="space-y-1 p-4">
                        <p className={`text-sm ${text ? "text-slate-900 dark:text-white" : "text-slate-400"}`}>{text || "—"}</p>
                        {locale !== 'ar' && addr.ar && (
                          <p className="text-xs text-slate-500 dark:text-slate-400"><bdi>{toPlainString(addr.ar)}</bdi></p>
                        )}
                        {/^https?:\/\//i.test(addr.location) ? (
                          <a
                            href={addr.location}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 rounded text-xs font-medium text-brand-600 hover:underline dark:text-brand-400 ${focusRing}`}
                          >
                            <MapPin className="size-3.5" />
                            {t('openInMaps', 'companies')}
                          </a>
                        ) : addr.location ? (
                          // Landmark notes rather than a link.
                          <p className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                            <MapPin className="size-3.5 shrink-0" />
                            {addr.location}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </PageShell>

      <Modal
        isOpen={showDeptModal}
        onClose={() => setShowDeptModal(false)}
        className="mx-4 max-w-xl overflow-hidden !rounded-2xl !bg-white dark:!bg-slate-900"
      >
        <DepartmentModalForm
          isEdit={Boolean(editingDeptId)}
          form={departmentForm}
          setForm={setDepartmentForm}
          onSubmit={handleDeptSubmit}
          onCancel={() => setShowDeptModal(false)}
          saving={isSaving}
          draftKey={editingDeptId ? `department:edit:${editingDeptId}` : `department:new:${companyId}`}
        />
      </Modal>
    </>
  );
}

function Detail({ label, dir, children }: { label: ReactNode; dir?: "ltr" | "rtl"; children?: string }) {
  const value = toPlainString(children);
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`whitespace-pre-line text-sm ${value ? "text-slate-900 dark:text-white" : "text-slate-400"}`}>
        {value ? <bdi dir={dir}>{value}</bdi> : "—"}
      </dd>
    </div>
  );
}

function ContactRow({
  icon,
  label,
  value,
  href,
  external,
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  href?: string;
  external?: boolean;
}) {
  return (
    <li className="flex items-start gap-3 p-4">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
        {value && href ? (
          <a
            href={href}
            dir="ltr"
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className={`inline-flex max-w-full items-center gap-1 break-all rounded text-sm font-medium text-slate-900 hover:text-brand-600 hover:underline dark:text-white dark:hover:text-brand-400 ${focusRing}`}
          >
            {value}
            {external && <ExternalLink className="size-3.5 shrink-0" />}
          </a>
        ) : (
          <p className="text-sm text-slate-400">—</p>
        )}
      </div>
    </li>
  );
}
