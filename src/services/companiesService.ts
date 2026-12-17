// services/companiesService.ts
import axios from '../config/axios';
import type { NoShowSetting } from '../utils/noShow';
import { getErrorMessage } from '../utils/errorHandler';
import type {
  Company,
  CreateCompanyRequest,
  UpdateCompanyRequest,
  MailSettings,
  GmailStatus,
  WhatsAppStatus,
  WhatsAppNotificationSettings,
  WhatsAppEventKey,
  WhatsAppTemplate,
  ApplicantVerificationSettings,
  ApplicantVerificationChannel,
  EmailTemplate,
  CompanySet,
  CompanyStatus,
  InterviewSettings,
  SectionTemplate,
  SubscriptionDetails,
  Plan,
  ChangePlanResponse,
  SubscriptionCard,
  TransactionRecord,
  AiFeatureToggle,
} from '../types/companies';
import { EmailDraftResult, InterviewGroup } from '../types';

// Re-export types
export type {
  Company,
  CreateCompanyRequest,
  UpdateCompanyRequest,
  MailSettings,
  EmailTemplate,
  CompanySet,
  CompanyStatus,
  InterviewAnswerType,
  InterviewGroup,
  InterviewQuestion,
  ChoiceItem,
  AiFeatureToggle,
} from '../types/companies';
import { recentErrorRef } from '../lib/userErrors';
export { normalizeChoices, normalizeChoicesToServer } from '../types/companies';

// ===== Custom Error =====
export class ApiError extends Error {
  ref?: string;

  constructor(
    message: string,
    public statusCode?: number,
    public details?: unknown,
    public code?: string,
    public featurePath?: string
  ) {
    super(message);
    this.name = 'ApiError';
    // Keep the failed request's reference (status, endpoint, time) for error screens.
    this.ref = recentErrorRef(2000);
  }
}

// ===== Response Helpers =====
type ApiResponse<T> = { data?: T } | T;

function extractData<T>(response: ApiResponse<T>, fallback?: T): T {
  const result = (response as any)?.data ?? response;
  if (!result && fallback !== undefined) return fallback;
  if (!result) throw new ApiError('Invalid response format');
  return result as T;
}

function extractCompany(response: any): Company {
  const company = response?.data ?? response?.company ?? response;
  if (!company?._id) {
    throw new ApiError('Company not found or invalid response format');
  }
  return company;
}

// ===== Companies Service (clean, focused) =====
class CompaniesService {
  private async request<T>(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    url: string,
    data?: any,
    params?: any,
    { raw = false }: { raw?: boolean } = {}
  ): Promise<T> {
    try {
      const config = { params };
      const response =
        method === 'get' || method === 'delete'
          ? await axios[method](url, config)
          : await axios[method](url, data, config);

      // raw: return the whole body (e.g. to read `message` / `warning`).
      if (raw) return response.data as T;
      return extractData<T>(response.data);
    } catch (error: any) {
      throw new ApiError(
        getErrorMessage(error),
        error.response?.status,
        error.response?.data?.details,
        error.response?.data?.code,
        error.response?.data?.featurePath
      );
    }
  }

  // ===== Company CRUD =====
  async getCompanyById(companyId: string): Promise<Company> {
    const response = await this.request<any>(
      'get',
      `/companies/${companyId}`,
      undefined,
      { deleted: 'false' }
    );
    return extractCompany(response);
  }

  async getAllCompanies(companyIds?: string[]): Promise<Company[]> {
    if (!companyIds?.length) {
      const response = await this.request<Company[]>(
        'get',
        '/companies',
        undefined,
        { deleted: 'false', PageCount: 'all' }
      );
      return Array.isArray(response) ? response : [];
    }

    const uniqueIds = [...new Set(companyIds.filter(Boolean))];

    // For single company, use the proper REST endpoint
    if (uniqueIds.length === 1) {
      const response = await this.request<Company>(
        'get',
        `/companies/${uniqueIds[0]}`,
        undefined,
        { deleted: 'false' }
      );
      return response ? [response] : [];
    }

    // Several companies: one list request filtered to those ids (the API
    // also limits it to companies the user belongs to).
    const response = await this.request<Company[]>('get', '/companies', undefined, {
      deleted: 'false',
      PageCount: 'all',
      companyId: uniqueIds.join(','),
    });
    return Array.isArray(response) ? response : [];
  }

  async getCompaniesByIds(companyIds: string[]): Promise<Company[]> {
    const companies = await this.getAllCompanies(companyIds);
    return companies.filter((company) => companyIds.includes(company._id));
  }

  async createCompany(companyData: CreateCompanyRequest): Promise<Company> {
    const response = await this.request<any>('post', '/companies', companyData);
    return extractCompany(response);
  }

  async updateCompany(
    companyId: string,
    companyData: UpdateCompanyRequest
  ): Promise<Company> {
    const response = await this.request<any>(
      'put',
      `/companies/${companyId}`,
      companyData
    );
    try {
      return extractCompany(response);
    } catch {
      return { _id: companyId, ...companyData } as Company;
    }
  }

  async deleteCompany(companyId: string): Promise<void> {
    await this.request<void>('delete', `/companies/${companyId}`);
  }

  // ===== Settings =====
  async getCompanySettings(companyId: string): Promise<CompanySet | null> {
    try {
      return await this.request<CompanySet>(
        'get',
        `/companies/${companyId}/settings`
      );
    } catch (error: any) {
      if (error.statusCode === 404) return null;
      throw error;
    }
  }

  async updateCompanySettings(
    companyId: string,
    settings: Partial<CompanySet>
  ): Promise<CompanySet> {
    return this.request<CompanySet>(
      'put',
      `/companies/${companyId}/settings`,
      settings
    );
  }

  // ===== Mail Settings =====
  async getMailSettings(companyId: string): Promise<MailSettings | null> {
    try {
      return await this.request<MailSettings>(
        'get',
        `/companies/${companyId}/settings/mail`
      );
    } catch (error: any) {
      if (error.statusCode === 404) return null;
      throw error;
    }
  }

  // settingsId is the CompanySettings doc id (company.settings._id), like
  // every other /companies/:id/settings/* route.
  async updateMailSettings(
    settingsId: string,
    mailSettings: Partial<MailSettings>
  ): Promise<MailSettings> {
    return this.request<MailSettings>(
      'put',
      `/companies/${settingsId}/settings/mail`,
      { mailSettings }
    );
  }

  // ===== Connected Gmail =====
  async getGmailStatus(settingsId: string): Promise<GmailStatus> {
    return this.request<GmailStatus>(
      'get',
      `/companies/${settingsId}/settings/mail/gmail`
    );
  }

  async connectGmail(
    settingsId: string,
    body: {
      email: string;
      appPassword: string;
      senderName?: string;
      receiveEnabled?: boolean;
    }
  ): Promise<{ data: GmailStatus; message?: string; warning?: string | null }> {
    return this.request(
      'post',
      `/companies/${settingsId}/settings/mail/gmail`,
      body,
      undefined,
      { raw: true }
    );
  }

  // Google's consent URL for "Sign in with Google"; Google sends the
  // browser back to returnTo with ?gmail=connected or ?gmail_error=...
  async getGmailOAuthUrl(
    settingsId: string,
    params: { returnTo: string; email?: string; senderName?: string; receiveEnabled?: boolean }
  ): Promise<{ url: string }> {
    return this.request<{ url: string }>(
      'get',
      `/companies/${settingsId}/settings/mail/gmail/oauth-url`,
      undefined,
      params
    );
  }

  async updateGmailOptions(
    settingsId: string,
    body: { senderName?: string | null; receiveEnabled?: boolean }
  ): Promise<GmailStatus> {
    return this.request<GmailStatus>(
      'patch',
      `/companies/${settingsId}/settings/mail/gmail`,
      body
    );
  }

  async disconnectGmail(settingsId: string): Promise<GmailStatus> {
    return this.request<GmailStatus>(
      'delete',
      `/companies/${settingsId}/settings/mail/gmail`
    );
  }

  // ===== WhatsApp (one platform number for the whole app) =====
  async getWhatsAppStatus(companyId?: string): Promise<WhatsAppStatus> {
    const q = companyId ? `?companyId=${encodeURIComponent(companyId)}` : '';
    return this.request<WhatsAppStatus>('get', `/whatsapp/status${q}`);
  }

  async getWhatsAppNotifications(companyId: string): Promise<WhatsAppNotificationSettings> {
    return this.request<WhatsAppNotificationSettings>(
      'get',
      `/whatsapp/notifications?companyId=${encodeURIComponent(companyId)}`
    );
  }

  async updateWhatsAppNotifications(
    companyId: string,
    modes: Partial<Record<WhatsAppEventKey, 'auto' | 'manual'>>
  ): Promise<WhatsAppNotificationSettings> {
    return this.request<WhatsAppNotificationSettings>('put', '/whatsapp/notifications', { companyId, modes });
  }

  // ===== Applicant verification (email / WhatsApp code before applying) =====
  async getApplicantVerification(companyId: string): Promise<ApplicantVerificationSettings> {
    return this.request<ApplicantVerificationSettings>(
      'get',
      `/applicant-verification?companyId=${encodeURIComponent(companyId)}`
    );
  }

  async updateApplicantVerification(
    companyId: string,
    channels: Partial<Record<ApplicantVerificationChannel, boolean>>
  ): Promise<ApplicantVerificationSettings> {
    return this.request<ApplicantVerificationSettings>('put', '/applicant-verification', { companyId, ...channels });
  }

  async getWhatsAppTemplates(): Promise<WhatsAppTemplate[]> {
    return this.request<WhatsAppTemplate[]>('get', '/whatsapp/templates');
  }

  async sendGmailTest(
    settingsId: string,
    to?: string
  ): Promise<{ message: string; data: { to: string; from: string } }> {
    return this.request(
      'post',
      `/companies/${settingsId}/settings/mail/gmail/test`,
      to ? { to } : {},
      undefined,
      { raw: true }
    );
  }

  async syncGmailInbox(settingsId: string): Promise<{
    stored?: number;
    scanned?: number;
    skipped?: string;
    status: GmailStatus;
  }> {
    return this.request(
      'post',
      `/companies/${settingsId}/settings/mail/gmail/sync`
    );
  }

  // ===== Statuses =====
  async getCompanyStatuses(companyId: string): Promise<CompanyStatus[]> {
    const response = await this.request<CompanyStatus[]>(
      'get',
      `/companies/${companyId}/statuses`
    );
    return Array.isArray(response) ? response : [];
  }


  async updateCompanyStatuses(
    settingsId: string,
    statuses: CompanyStatus[],
    noShow?: NoShowSetting
  ): Promise<CompanyStatus[]> {
    const response = await this.request<CompanyStatus[]>(
      'put',
      `/companies/${settingsId}/settings`,
      { statuses, ...(noShow ? { noShow } : {}) }
    );
    return Array.isArray(response) ? response : [];
  }

  // ===== Interview Settings =====
  async updateCompanyInterviewSettings(
    settingsId: string,
    data: { interviewSettings: InterviewSettings }
  ): Promise<any> {
    return this.request<any>(
      'put',
      `/companies/${settingsId}/settings/interview`,
      data
    );
  }

  // ===== Rejection Reasons =====
  async updateCompanyRejectionReasons(
    settingsId: string,
    rejectReasons: string[]
  ): Promise<unknown> {
    return this.request<unknown>(
      'put',
      `/companies/${settingsId}/settings/rejection-reasons`,
      { rejectReasons }
    );
  }

  // ===== Applicant Pages =====
  async updateCompanyApplicantPages(
    settingsId: string,
    applicantPages: unknown[]
  ): Promise<unknown> {
    return this.request<unknown>(
      'put',
      `/companies/${settingsId}/settings/applicant-pages`,
      { applicantPages }
    );
  }
  async updateOfferSectionTemplates(
    settingsId: string,
    templates: SectionTemplate[]
  ): Promise<unknown> {
    return this.request<unknown>(
      'put',
      `/companies/${settingsId}/settings/offer-sections`,
      { offerSectionTemplates: templates }
    );
  }

  // Company names for the offer statuses (labels only; the statuses stay the same).
  async updateOfferStatusLabels(
    settingsId: string,
    offerStatusLabels: Record<string, { en: string; ar: string }>
  ): Promise<unknown> {
    return this.request<unknown>(
      'put',
      `/companies/${settingsId}/settings/offer-status-labels`,
      { offerStatusLabels }
    );
  }

  async updateContractSectionTemplates(
    settingsId: string,
    templates: SectionTemplate[]
  ): Promise<unknown> {
    return this.request<unknown>(
      'put',
      `/companies/${settingsId}/settings/contract-sections`,
      { contractSectionTemplates: templates }
    );
  }
  // ===== AI Features =====
  async updateCompanyAiFeatures(
    settingsId: string,
    featureToggles: AiFeatureToggle[]
  ): Promise<unknown> {
    return this.request<unknown>(
      'put',
      `/companies/${settingsId}/settings/ai-feature-toggle`,
      { featureToggles }
    );
  }

  // null when the company has no subscription (the API answers 200 + data: null).
  async getSubscription(companyId: string): Promise<SubscriptionDetails | null> {
    const body = await this.request<{ data?: SubscriptionDetails | null }>(
      'get',
      `/billing/${companyId}/subscription`,
      undefined,
      undefined,
      { raw: true }
    );
    return body?.data ?? null;
  }

  async cancelSubscription(
    companyId: string
  ): Promise<{ cancelAtPeriodEnd: boolean; cancelledAt: string | null }> {
    return this.request('put', `/billing/${companyId}/subscription/cancel`);
  }

  async resumeSubscription(
    companyId: string
  ): Promise<{ cancelAtPeriodEnd: boolean }> {
    return this.request('put', `/billing/${companyId}/subscription/resume`);
  }

  async getTopUpStatus(
    companyId: string,
    ref: string
  ): Promise<{ status: 'pending' | 'paid' | 'failed' }> {
    return this.request(
      'get',
      `/billing/${companyId}/subscription/top-up/status?ref=${ref}`
    );
  }

  async startTopUp(
    companyId: string,
    packId: string
  ): Promise<{
    checkoutUrl: string;
    topUpId: string;
    clientSecret?: string;
    publicKey?: string;
  }> {
    return this.request('put', `/billing/${companyId}/subscription/top-up`, {
      packId,
    });
  }
  async getTopUpPacks(): Promise<
    { id: string; amount: number; priceCents: number }[]
  > {
    return this.request('get', `/billing/subscription/top-up/packs`);
  }

  async getPlans(): Promise<Plan[]> {
    const response = await this.request<Plan[]>('get', '/public/plans');
    return Array.isArray(response) ? response : [];
  }

  async changePlan(
    companyId: string,
    planId: string
  ): Promise<ChangePlanResponse> {
    return this.request(
      'put',
      `/billing/${companyId}/subscription/change-plan`,
      {
        planId,
      }
    );
  }

  async cancelPlanChange(companyId: string): Promise<{ cancelled: boolean }> {
    return this.request(
      'delete',
      `/billing/${companyId}/subscription/change-plan`
    );
  }

  async getCards(companyId: string): Promise<SubscriptionCard[]> {
    const response = await this.request<SubscriptionCard[]>(
      'get',
      `/billing/${companyId}/subscription/cards`
    );
    return Array.isArray(response) ? response : [];
  }

  async deleteCard(
    companyId: string,
    cardId: number
  ): Promise<{ success: boolean }> {
    return this.request(
      'post',
      `/billing/${companyId}/subscription/cards/delete`,
      { cardId }
    );
  }

  async changePrimaryCard(
    companyId: string,
    cardId: number
  ): Promise<{ success: boolean }> {
    return this.request(
      'post',
      `/billing/${companyId}/subscription/cards/primary`,
      { cardId }
    );
  }

  async getTransactions(
    companyId: string,
    params: {
      page?: number;
      PageCount?: number;
      type?: 'signup' | 'renewal' | 'upgrade' | 'downgrade' | 'topup';
      startDate?: string;
      endDate?: string;
    } = {}
  ): Promise<{
    message: string;
    page: number;
    totalPages: number;
    pageCount: number;
    totalCount: number;
    data: TransactionRecord[];
  }> {
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.PageCount) query.set('PageCount', String(params.PageCount));
    if (params.type) query.set('type', params.type);
    if (params.startDate) query.set('startDate', params.startDate);
    if (params.endDate) query.set('endDate', params.endDate);
    query.set('sort', '-createdAt'); // matches the {companyId:1, createdAt:-1} index; backend has no default

    const qs = query.toString();

    try {
      const response = await axios.get(
        `/billing/${companyId}/transactions${qs ? `?${qs}` : ''}`
      );
      return response.data; // full envelope: { message, page, totalPages, pageCount, totalCount, data }
    } catch (error: any) {
      throw new ApiError(
        getErrorMessage(error),
        error.response?.status,
        error.response?.data?.details,
        error.response?.data?.code,
        error.response?.data?.featurePath
      );
    }
  }
  async startAddCard(companyId: string): Promise<{ checkoutUrl: string }> {
    return this.request('post', `/billing/${companyId}/subscription/cards/add`);
  }
  async draftEmailTemplate(
    companyId: string,
    prompt: string,
    templateType: 'standard' | 'interview'
  ): Promise<EmailDraftResult> {
    return this.request<EmailDraftResult>(
      'post',
      `/companies/${companyId}/email-draft`,
      { companyId, prompt, templateType }
    );
  }
  async draftInterviewQuestions(
    companyId: string,
    params: {
      jobPositionId?: string;
      jobTitle?: string;
      jobDescription?: string;
      prompt?: string;
    }
  ): Promise<InterviewGroup> {
    return this.request<InterviewGroup>(
      'post',
      `/companies/${companyId}/interview-questions-draft`,
      { companyId, ...params }
    );
  }

  async getCompanyInterviews(companyId: string, params?: {
    direction?: 'future' | 'past';
    scheduledBy?: string;
    conductedBy?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<CompanyInterviewsResponse> {
    return this.request<CompanyInterviewsResponse>(
      'get',
      `/companies/${companyId}/interviews`,
      undefined,
      params
    );
  }
}

interface CompanyInterviewsResponse {
  interviews?: Array<Record<string, unknown>>;
  counts?: Record<string, number>;
  pagination?: {
    page: number;
    totalPages: number;
    total: number;
  };
}

// ===== Email Templates Service =====
class EmailTemplatesService {
  private async updateTemplates(
    settingsId: string,
    templates: EmailTemplate[]
  ): Promise<EmailTemplate[]> {
    const cleanedTemplates = templates.map(
      ({ createdAt: _createdAt, updatedAt: _updatedAt, ...rest }) => rest
    );
    const response = await axios.put<{
      mailSettings: { emailTemplates: EmailTemplate[] };
    }>(`/companies/${settingsId}/settings/email-templates`, {
      mailSettings: { emailTemplates: cleanedTemplates },
    });
    return response.data?.mailSettings?.emailTemplates ?? templates;
  }

  async createTemplate(
    settingsId: string,
    template: Omit<EmailTemplate, '_id' | 'createdAt' | 'updatedAt'>,
    existingTemplates: EmailTemplate[] = []
  ): Promise<EmailTemplate> {
    const newTemplate = { ...template } as EmailTemplate;
    const updatedTemplates = [...existingTemplates, newTemplate];
    const saved = await this.updateTemplates(settingsId, updatedTemplates);
    const created = saved.find((t) => t.name === template.name);
    if (!created) throw new ApiError('Failed to retrieve created template');
    return created;
  }

  async updateTemplate(
    settingsId: string,
    templateId: string,
    updates: Partial<EmailTemplate>,
    existingTemplates: EmailTemplate[] = []
  ): Promise<EmailTemplate> {
    const updatedTemplates = existingTemplates.map((t) =>
      t._id === templateId ? { ...t, ...updates } : t
    );
    await this.updateTemplates(settingsId, updatedTemplates);
    const updated = updatedTemplates.find((t) => t._id === templateId);
    if (!updated) throw new ApiError('Template not found after update');
    return updated;
  }

  async deleteTemplate(
    settingsId: string,
    templateId: string,
    existingTemplates: EmailTemplate[] = []
  ): Promise<void> {
    const updatedTemplates = existingTemplates.filter(
      (t) => t._id !== templateId
    );
    await this.updateTemplates(settingsId, updatedTemplates);
  }
}

// ===== Singleton Exports =====
export const companiesService = new CompaniesService();
export const emailTemplatesService = new EmailTemplatesService();
