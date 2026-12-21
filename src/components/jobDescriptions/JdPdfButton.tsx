// "Download PDF" for one JD version, in the language it is shown in.
import { useState } from 'react';
import { Download } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useCompanies } from '../../hooks/queries';
import type { JobDescription } from '../../types/hr';
import { downloadJdPdf } from '../../utils/jdPdf';
import { getErrorMessage } from '../../utils/errorHandler';
import Swal from '../../utils/swal';
import { Button } from '../../pages/promos/components/PromoUI';

export default function JdPdfButton({
  jd,
  lang,
  variant = 'button',
}: {
  jd: JobDescription;
  lang: 'en' | 'ar';
  /** "link" = a small text button for tight side panels. */
  variant?: 'button' | 'link';
}) {
  const { t } = useLocale();
  const { data: companies } = useCompanies();
  const [busy, setBusy] = useState(false);
  const company = (companies ?? []).find((c) => c?._id === jd.companyId) ?? null;

  const run = async () => {
    setBusy(true);
    try {
      await downloadJdPdf(jd, lang, { company });
    } catch (err) {
      Swal.fire({ icon: 'error', title: t('jdPdfFailed', 'jd'), text: getErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  if (variant === 'link') {
    return (
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline disabled:opacity-50 dark:text-brand-400"
      >
        <Download className="size-3.5" /> {busy ? t('jdPdfPreparing', 'jd') : t('downloadJdPdf', 'jd')}
      </button>
    );
  }
  return (
    <Button size="sm" variant="ghost" icon={<Download className="size-4" />} loading={busy} onClick={run}>
      {t('downloadJdPdf', 'jd')}
    </Button>
  );
}
