// Integrations: the outside services a company connects — WhatsApp, applicant
// verification codes, Telegram channels and Facebook & Instagram pages.
// They used to sit on the Mail Settings page, which is now only about email.
import { CompanyPickerState, useCompanyFromUrl } from '../../../components/common/CompanyPicker';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import PageMeta from '../../../components/common/PageMeta';
import { PageShell } from '../../../components/ui/kit';
import WhatsAppConnectionCard from './components/WhatsAppConnectionCard';
import ApplicantVerificationCard from './components/ApplicantVerificationCard';
import TelegramChannelsCard from './components/TelegramChannelsCard';
import FacebookPagesCard from './components/FacebookPagesCard';

export default function IntegrationsPage() {
  const selectedCompanyId = useCompanyFromUrl();
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  const companyId = selectedCompanyId ?? undefined;
  // Same rules the cards had on the Mail Settings page.
  const canEditMessaging = hasPermission('Mail Management', 'write') && hasPermission('Mail Management', 'create');
  const canEditChannels = hasPermission('Company Management', 'write');

  return (
    <PageShell title={t('integrationsTitle', 'companies')} subtitle={t('integrationsDesc', 'companies')}>
      <PageMeta title={t('integrationsTitle', 'companies')} description={t('integrationsDesc', 'companies')} />
      {!companyId ? (
        <CompanyPickerState />
      ) : (
        <>
          <WhatsAppConnectionCard companyId={companyId} canEdit={canEditMessaging} />
          <ApplicantVerificationCard companyId={companyId} canEdit={canEditMessaging} />
          <TelegramChannelsCard companyId={companyId} canEdit={canEditChannels} />
          <FacebookPagesCard companyId={companyId} canEdit={canEditChannels} />
        </>
      )}
    </PageShell>
  );
}
