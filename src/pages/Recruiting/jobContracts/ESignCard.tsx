// Contract e-signature, HR side: send a signing link, follow it, cancel it,
// and once signed see the record, check it and download the signed copy.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { CheckCircle2, Download, FileUp, Link2Off, PenLine, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { jobContractsService as contractsService, type JobContract } from '../../../services/contractsService';
import { useLocale } from '../../../context/LocaleContext';
import { Badge, Button } from '../../../components/ui/kit';
import { DocCard } from '../../../components/documents/DocumentUi';
import { downloadContractAsPdf } from '../../../utils/contractPdfGenerator';
import { jobContractsKeys } from '../../../hooks/queries/useContracts';
import Swal from '../../../utils/swal';
import { getErrorMessage } from '../../../utils/errorHandler';
import { useCompanies } from '../../../hooks/queries';
import { getConnectedGmail } from '../../../hooks/useConnectedGmailSender';

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function ESignCard({ contract, canWrite }: { contract: JobContract; canWrite: boolean }) {
  const { t, locale } = useLocale();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const key = [...jobContractsKeys.all, 'esign', contract._id];
  const { data: sig, isLoading } = useQuery({ queryKey: key, queryFn: () => contractsService.getSignature(contract._id) });

  const fmt = (d?: string | null) =>
    d ? new Date(d).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: jobContractsKeys.all })]);

  // Senders, like interview emails: the connected Gmail (always used when
  // there is one), else the company's domain senders, default first.
  const { data: companies = [] } = useCompanies();
  const companyId = typeof contract.companyId === 'object' && contract.companyId ? contract.companyId._id : String(contract.companyId || '');
  const ms = (companies.find((c) => c._id === companyId)?.settings?.mailSettings ?? null) as
    | { provider?: 'resend' | 'gmail'; gmail?: { email?: string | null }; defaultMail?: string; availableMails?: string[] }
    | null;
  const gmail = getConnectedGmail(ms);
  const senders = gmail
    ? [gmail]
    : [...new Set([ms?.defaultMail, ...(ms?.availableMails ?? [])].filter((m): m is string => !!m?.trim()).map((m) => m.trim()))];

  const applicantEmail =
    typeof contract.applicantId === 'object' && contract.applicantId ? contract.applicantId.email || '' : '';

  const send = async () => {
    const res = await Swal.fire({
      title: t('esignSendTitle', 'jobContracts'),
      html: `<p style="margin-bottom:12px">${escapeHtml(t('esignSendText', 'jobContracts'))}</p>
        ${
          senders.length === 0
            ? `<p style="margin-bottom:12px;color:#b91c1c">${escapeHtml(t('esignNoSender', 'jobContracts'))}</p>`
            : `<label style="display:block;text-align:start;font-size:13px;color:#64748b;margin-bottom:4px">${escapeHtml(t('esignFrom', 'jobContracts'))}${gmail ? ` · ${escapeHtml(t('esignGmailFixed', 'jobContracts'))}` : ''}</label>
               <select id="esign-from" class="swal2-select" dir="ltr" style="width:100%;margin:0 0 10px"${gmail ? ' disabled' : ''}>${senders
                 .map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`)
                 .join('')}</select>
               <label style="display:block;text-align:start;font-size:13px;color:#64748b;margin-bottom:4px">${escapeHtml(t('esignTo', 'jobContracts'))}</label>`
        }
        <input id="esign-email" type="email" dir="ltr" class="swal2-input" style="width:100%;margin:0 0 10px" placeholder="name@example.com" value="${escapeHtml(sig?.sentTo?.email || applicantEmail)}" />
        <select id="esign-lang" class="swal2-select" style="width:100%;margin:0">
          <option value="ar"${locale === 'ar' ? ' selected' : ''}>${escapeHtml(t('arabic', 'jobContracts'))}</option>
          <option value="en"${locale !== 'ar' ? ' selected' : ''}>${escapeHtml(t('english', 'jobContracts'))}</option>
        </select>`,
      showCancelButton: true,
      confirmButtonText: t('esignSend', 'jobContracts'),
      cancelButtonText: t('cancel', 'common'),
      showConfirmButton: senders.length > 0,
      preConfirm: () => {
        const email = (document.getElementById('esign-email') as HTMLInputElement).value.trim();
        const from = (document.getElementById('esign-from') as HTMLSelectElement | null)?.value || undefined;
        const lang = (document.getElementById('esign-lang') as HTMLSelectElement).value as 'en' | 'ar';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          Swal.showValidationMessage(t('esignEmailInvalid', 'jobContracts'));
          return false;
        }
        return { email, lang, from };
      },
    });
    if (!res.isConfirmed || !res.value) return;
    setBusy(true);
    try {
      const out = await contractsService.sendForSignature(contract._id, res.value);
      await refresh();
      Swal.fire({
        icon: out?.emailed === false ? 'warning' : 'success',
        title: out?.emailed === false ? t('esignNotEmailed', 'jobContracts') : t('esignSentTitle', 'jobContracts'),
        text: out?.emailed === false ? '' : t('esignSentText', 'jobContracts', { email: res.value.email }),
      });
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('error', 'common'), text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    const ok = await Swal.fire({
      icon: 'warning',
      title: t('esignRevokeTitle', 'jobContracts'),
      text: t('esignRevokeText', 'jobContracts'),
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: t('esignRevoke', 'jobContracts'),
      cancelButtonText: t('cancel', 'common'),
    });
    if (!ok.isConfirmed) return;
    setBusy(true);
    try {
      await contractsService.revokeSignature(contract._id);
      await refresh();
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('error', 'common'), text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  // Hand-signed: HR uploads a scan or photo of the paper copy.
  const fileInput = useRef<HTMLInputElement>(null);
  const onFilePicked = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) {
      Swal.fire({ icon: 'error', title: t('esignUploadType', 'jobContracts') });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      Swal.fire({ icon: 'error', title: t('esignUploadSize', 'jobContracts') });
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const res = await Swal.fire({
      title: t('esignUploadTitle', 'jobContracts'),
      html: `<p style="margin-bottom:12px">${escapeHtml(t('esignUploadText', 'jobContracts', { file: file.name }))}</p>
        <label style="display:block;text-align:start;font-size:13px;color:#64748b;margin-bottom:4px">${escapeHtml(t('esignSignedOn', 'jobContracts'))}</label>
        <input id="esign-signed-on" type="date" class="swal2-input" style="width:100%;margin:0" max="${today}" value="${today}" />`,
      showCancelButton: true,
      confirmButtonText: t('esignUploadConfirm', 'jobContracts'),
      cancelButtonText: t('cancel', 'common'),
      preConfirm: () => (document.getElementById('esign-signed-on') as HTMLInputElement).value || today,
    });
    if (!res.isConfirmed) return;
    setBusy(true);
    try {
      await contractsService.uploadSignedCopy(contract._id, file, res.value as string);
      await refresh();
      Swal.fire({ icon: 'success', title: t('esignUploaded', 'jobContracts'), timer: 1800, showConfirmButton: false });
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('error', 'common'), text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  const downloadUploaded = async () => {
    try {
      const blob = await contractsService.downloadSignedCopy(contract._id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sig?.upload?.fileName || 'signed-contract';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('error', 'common'), text: getErrorMessage(err) });
    }
  };
  const uploadButton = (label: string) =>
    canWrite && !contract.isTemplate ? (
      <>
        <input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => onFilePicked(e.target.files?.[0])} />
        <Button size="sm" icon={<FileUp className="size-4" />} disabled={busy} onClick={() => fileInput.current?.click()}>
          {label}
        </Button>
      </>
    ) : null;

  const downloadSigned = async (lang: 'en' | 'ar') => {
    if (!sig?.snapshot || !sig.signedAt) return;
    try {
      await downloadContractAsPdf(sig.snapshot, lang, undefined, {
        signerName: sig.signerName,
        signedAt: sig.signedAt,
        signatureType: sig.signatureType,
        signatureImage: sig.signatureImage,
        email: sig.sentTo?.email,
        ip: sig.ip,
        userAgent: sig.userAgent,
        fingerprint: sig.snapshotHash,
        seal: sig.sealHash,
      });
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('error', 'common'), text: getErrorMessage(err) });
    }
  };

  const state = sig?.state ?? 'none';
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="min-w-0 truncate text-end text-slate-900 dark:text-white">{value}</span>
    </div>
  );

  return (
    <DocCard icon={<PenLine className="size-4" />} title={t('esignTitle', 'jobContracts')}>
      {isLoading ? (
        <p className="text-sm text-slate-500">…</p>
      ) : state === 'signed' && sig?.method === 'upload' ? (
        <div className="space-y-3">
          <Badge tone="green">
            <CheckCircle2 className="me-1 inline size-3.5" />
            {t('esignSignedPaper', 'jobContracts')}
          </Badge>
          <div>
            {row(t('esignSignedBy', 'jobContracts'), <span dir="auto">{sig.signerName || '—'}</span>)}
            {row(t('esignSignedOn', 'jobContracts'), sig.signedAt ? new Date(sig.signedAt).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' }) : '—')}
            {row(t('esignFile', 'jobContracts'), <span dir="auto">{sig.upload?.fileName}</span>)}
            {row(t('esignUploadedAt', 'jobContracts'), fmt(sig.upload?.uploadedAt))}
          </div>
          {sig.integrity?.contractIntact && sig.integrity.signatureIntact ? (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="size-4 shrink-0" />
              {t('esignUploadIntact', 'jobContracts')}
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-red-700 dark:text-red-400">
              <ShieldAlert className="size-4 shrink-0" />
              {t('esignTampered', 'jobContracts')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Download className="size-4" />} onClick={downloadUploaded}>
              {t('esignDownloadCopy', 'jobContracts')}
            </Button>
            {uploadButton(t('esignReplaceCopy', 'jobContracts'))}
          </div>
        </div>
      ) : state === 'signed' ? (
        <div className="space-y-3">
          <Badge tone="green">
            <CheckCircle2 className="me-1 inline size-3.5" />
            {t('esignSigned', 'jobContracts')}
          </Badge>
          <div>
            {row(t('esignSignedBy', 'jobContracts'), <span dir="auto">{sig?.signerName}</span>)}
            {row(t('esignSignedAt', 'jobContracts'), fmt(sig?.signedAt))}
            {row(t('esignMethod', 'jobContracts'), sig?.signatureType === 'drawn' ? t('esignDrawn', 'jobContracts') : t('esignTyped', 'jobContracts'))}
            {sig?.sentTo?.email && row(t('email', 'jobContracts'), <span dir="ltr">{sig.sentTo.email}</span>)}
            {sig?.ip && row('IP', <span dir="ltr">{sig.ip}</span>)}
          </div>
          {sig?.signatureType === 'drawn' && sig.signatureImage && (
            <img src={sig.signatureImage} alt={t('esignSignature', 'jobContracts')} className="h-16 w-full rounded-lg border border-slate-200 bg-white object-contain p-1" />
          )}
          {sig?.integrity?.contractIntact && sig.integrity.signatureIntact ? (
            <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="size-4 shrink-0" />
              {t('esignIntact', 'jobContracts')}
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-red-700 dark:text-red-400">
              <ShieldAlert className="size-4 shrink-0" />
              {t('esignTampered', 'jobContracts')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Download className="size-4" />} onClick={() => downloadSigned('ar')}>
              {t('esignDownloadAr', 'jobContracts')}
            </Button>
            <Button size="sm" icon={<Download className="size-4" />} onClick={() => downloadSigned('en')}>
              {t('esignDownloadEn', 'jobContracts')}
            </Button>
          </div>
        </div>
      ) : state === 'sent' ? (
        <div className="space-y-3">
          <Badge tone="blue">{t('esignWaiting', 'jobContracts')}</Badge>
          <div>
            {row(t('esignSentTo', 'jobContracts'), <span dir="ltr">{sig?.sentTo?.email}</span>)}
            {sig?.from && row(t('esignFrom', 'jobContracts'), <span dir="ltr">{sig.from}</span>)}
            {row(t('esignSentAt', 'jobContracts'), fmt(sig?.sentAt))}
            {row(t('esignOpened', 'jobContracts'), sig?.viewedAt ? fmt(sig.viewedAt) : t('esignNotYet', 'jobContracts'))}
            {row(t('esignExpires', 'jobContracts'), fmt(sig?.expiresAt))}
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" icon={<Send className="size-4" />} loading={busy} onClick={send}>
                {t('esignResend', 'jobContracts')}
              </Button>
              <Button size="sm" icon={<Link2Off className="size-4" />} disabled={busy} onClick={revoke}>
                {t('esignRevoke', 'jobContracts')}
              </Button>
              {uploadButton(t('esignUploadCopy', 'jobContracts'))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {state === 'expired' && <Badge tone="amber">{t('esignExpired', 'jobContracts')}</Badge>}
          {state === 'revoked' && <Badge tone="slate">{t('esignRevoked', 'jobContracts')}</Badge>}
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('esignIntro', 'jobContracts')}</p>
          {canWrite && !contract.isTemplate && (
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" icon={<Send className="size-4" />} loading={busy} onClick={send}>
                {t('esignSend', 'jobContracts')}
              </Button>
              {uploadButton(t('esignUploadCopy', 'jobContracts'))}
            </div>
          )}
        </div>
      )}
    </DocCard>
  );
}
