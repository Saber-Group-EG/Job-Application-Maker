// types/companies.ts

import type { Applicant } from './applicants';

export type CompanyStatus = {
  _id?: string;
  id?: string;
  name: string;
  // The name shown everywhere, as the company wrote it (only interview,
  // rejected and trashed, whose name can't change). Empty = show name.
  label?: string;
  color: string;
  textColor?: string;
  description?: string;
  isDefault?: boolean;
  statusKey?: string;
  // How the hiring reports count this status (unset = default rule).
  reportRole?: 'step' | 'exit' | 'ignore';
  // Reasons to pick when moving an applicant to this status (optional).
  reasons?: string[];
};

export type SectionTemplateItem = {
  _id?: string;
  en: string;
  ar: string;
};

export type SectionTemplate = {
  _id?: string;
  category: string;
  title: { en: string; ar: string };
  items: SectionTemplateItem[];
  displayOrder?: number;
};

export type AiFeature =
  | 'jobFieldGenerator'
  | 'matchScore'
  | 'candidateSummary'
  | 'emailDrafting'
  | 'nlFilters'
  | 'interviewQuestionGen'
  | 'interviewScoring'
  | 'interviewReview'
  | 'reportBuilder'
  | 'jobPostWriter'
  | 'jdWriter'
  | 'cvParse';

export interface AiFeatureToggle {
  feature: AiFeature;
  enabled: boolean;
}

export interface AiSettings {
  featureToggles?: Partial<Record<AiFeature, boolean>>;
  model?: string;
  enabled?: boolean;
  monthlyCreditLimit?: number;
}

export type CompanySet = {
  leadModal: {
    visibleFields: { field: Applicant; defaultValue: any }[];
    requiredFields: Applicant[];
  };
  leadTable?: {
    visibleColumns: string[];
  };
  statuses?: CompanyStatus[];
  _id?: string;
  company: string;
  mailSettings?: MailSettings;
  aiSettings?: AiSettings;
  /** ISO code for new jobs, offers and contracts (default EGP). */
  defaultCurrency?: string;
  /** Interview pass mark (%) new jobs start with; null = none. */
  defaultInterviewPassMark?: number | null;
};

export interface Company {
  _id: string;
  name: string | { en: string; ar: string };
  address?: string | Array<{ en: string; ar: string; location: string }>;
  industry?: string;
  contactEmail?: string;
  phone?: string;
  website?: string;
  logoPath?: string;
  isActive?: boolean;
  description?: string | { en: string; ar: string };
  createdAt?: string;
  __v?: number;
  settings?: CompanySet;
}

export interface CreateCompanyRequest {
  name: { en: string; ar: string };
  description?: { en: string; ar: string };
  contactEmail: string;
  phone?: string;
  address?: Array<{ en: string; ar: string; location: string }>;
  website?: string;
  logoPath?: string;
}

export interface UpdateCompanyRequest {
  name?: { en: string; ar: string };
  description?: { en: string; ar: string };
  contactEmail?: string;
  phone?: string;
  address?: Array<{ en: string; ar: string; location: string }>;
  website?: string;
  logoPath?: string;
  isActive?: boolean;
}

export interface MailSettings {
  availableMails?: string[];
  defaultMail?: string | null;
  companyDomain?: string | null;
  // The Resend API key and webhook secret are never sent to the browser;
  // GmailStatus.hasResendKey says whether a key is configured.
  sendApplicantDataMail?: boolean;
  applicantEmailTemplate?: {
    subject?: string;
    html?: string;
  };
  emailTemplates?: EmailTemplate[];
  provider?: 'resend' | 'gmail';
  // Custom-domain receiving subdomain (MX -> Resend Inbound), e.g. reply.company.com
  receivingDomain?: string | null;
}

// Status of a company's connected Gmail account
// (GET /companies/:settingsId/settings/mail/gmail). Never includes the
// App Password.
export interface GmailStatus {
  provider: 'resend' | 'gmail';
  hasResendKey: boolean;
  connected: boolean;
  email: string | null;
  senderName: string | null;
  authType: 'appPassword' | 'oauth';
  connectedAt: string | null;
  receiveEnabled: boolean;
  receiveAllowedByPlan: boolean;
  // Whether the server offers "Sign in with Google".
  oauthAvailable?: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
}

export interface WhatsAppSender {
  phoneNumberId: string;
  displayPhone: string;
  verifiedName?: string;
  qualityRating?: string | null;
}

// Applicant updates sent from the platform WhatsApp number.
export type WhatsAppEventKey = 'applicationReceived' | 'interviewScheduled' | 'offerSent' | 'interviewMissed';

export interface WhatsAppEventSetting {
  key: WhatsAppEventKey;
  label: string;
  // The company's plan includes this update.
  allowedByPlan: boolean;
  // The plan lets it go out automatically (otherwise only by hand).
  autoAllowedByPlan?: boolean;
  // 'auto' sends when the event happens; 'manual' only when someone presses send.
  mode: 'auto' | 'manual';
}

// The platform's single WhatsApp number ("SG Hiring"), configured on the server.
export interface WhatsAppStatus {
  // False until the server has its WhatsApp credentials.
  configured: boolean;
  // True when the platform number can send.
  connected: boolean;
  sender: WhatsAppSender | null;
  // True once the app secret and verify token are set, so replies/status can arrive.
  webhookReady: boolean;
  // Per-company plan availability of the applicant updates (when asked for a company).
  events: WhatsAppEventSetting[];
  error: string | null;
}

export interface WhatsAppNotificationSettings {
  configured: boolean;
  events: WhatsAppEventSetting[];
}

export type ApplicantVerificationChannel = 'email' | 'whatsapp';

export interface ApplicantVerificationSettings {
  email: { enabled: boolean; planAllowed: boolean };
  whatsapp: { enabled: boolean; planAllowed: boolean };
  // False until the server has its WhatsApp credentials.
  whatsappAvailable: boolean;
}

export interface WhatsAppTemplate {
  name: string;
  language: string;
  category?: string;
  body: string;
  paramCount: number;
}

export type MailTemplateCategory =
  | 'general'
  | 'applicants'
  | 'interviews'
  | 'support';

export interface EmailTemplate {
  _id?: string;
  name: string;
  subject: string;
  html: string;
  category?: MailTemplateCategory;
  createdAt?: string;
  updatedAt?: string;
}

// Interview Settings Types
export type InterviewAnswerType =
  | 'text'
  | 'number'
  | 'radio'
  | 'checkbox'
  | 'dropdown'
  | 'tags';

export interface ChoiceItem {
  label: string;
  score: number;
}

export function normalizeChoices(choices: unknown): ChoiceItem[] {
  if (!Array.isArray(choices)) return [];
  return choices
    .map((c: unknown) => {
      if (typeof c === 'string') return { label: c, score: 0 } as ChoiceItem;
      if (c && typeof c === 'object') {
        const obj = c as Record<string, unknown>;
        return {
          label: String(obj.label ?? obj.text ?? obj.en ?? obj.ar ?? ''),
          score: Number(obj.score) || 0,
        } as ChoiceItem;
      }
      return { label: String(c ?? ''), score: 0 } as ChoiceItem;
    })
    .filter((c) => c.label !== '');
}

export function normalizeChoicesToServer(choices: unknown): { text: string; score: number }[] {
  if (!Array.isArray(choices)) return [];
  return choices
    .map((c: unknown) => {
      if (typeof c === 'string') return { text: c, score: 0 };
      if (c && typeof c === 'object') {
        const obj = c as Record<string, unknown>;
        return {
          text: String(obj.label ?? obj.text ?? obj.en ?? obj.ar ?? ''),
          score: Number(obj.score) || 0,
        };
      }
      return { text: String(c ?? ''), score: 0 };
    })
    .filter((c) => c.text !== '');
}

export interface InterviewQuestion {
  question: string;
  score: number;
  answerType: InterviewAnswerType;
  choices?: ChoiceItem[];
  tags?: string[];
}

export interface InterviewGroup {
  name: string;
  questions: InterviewQuestion[];
}

export interface InterviewSettings {
  groups: InterviewGroup[];
}

// Company Settings Types
export interface UpdateCompanySettingsRequest {
  mailSettings?: Partial<MailSettings>;
  interviewSettings?: InterviewSettings;
  defaultColorGradient?: string[];
  rejectReasons?: string[];
  applicantStatus?: any[];
  statuses?: any[];
  applicantPages?: any[];
}

export type UpdateInterviewSettingsRequest = {
  interviewSettings: {
    groups: InterviewGroup[];
  };
};

export interface UpdateRejectionReasonsRequest {
  rejectReasons: string[];
}

export interface UpdateApplicantPagesRequest {
  applicantPages: any[];
}

// Company Response Types
export interface CompanyResponse {
  success?: boolean;
  data?: Company;
  company?: Company;
}

export interface CompaniesResponse {
  success: boolean;
  data: Company[];
}

export interface PlanBooleanFeature {
  allowed: boolean;
}

export interface PlanLimitFeature {
  allowed: boolean;
  limit: number | null; // null = unlimited
}

// Mirrors the backend's Plan.features shape (application-maker's
// src/models/plan.model.js) key-for-key.
export interface PlanFeatures {
  applicants: {
    total: PlanLimitFeature;
    bulkInsert: PlanLimitFeature;
    interviews: PlanLimitFeature;
  };
  companySettings: {
    rejectionReasons: PlanLimitFeature;
    interviewQuestionGroups: PlanLimitFeature;
    applicantPages: PlanLimitFeature;
    customStatusManagement: PlanBooleanFeature;
    emailTemplates: PlanLimitFeature;
    offerTemplates: PlanLimitFeature;
    contractTemplates: PlanLimitFeature;
  };
  departments: PlanLimitFeature;
  emails: {
    emailType: 'personalGmail' | 'customDomain';
    sendReceive: 'sendOnly' | 'sendReceive';
    sendLimit: PlanLimitFeature;
  };
  inquiries: PlanBooleanFeature;
  contracts: PlanBooleanFeature;
  offers: PlanBooleanFeature;
  jobs: {
    postLimit: PlanLimitFeature;
    useSavedFields: PlanBooleanFeature;
    telegramPosting: PlanBooleanFeature;
    socialPosting: PlanBooleanFeature;
  };
  users: {
    total: PlanLimitFeature;
    departmentLevelAccess: PlanBooleanFeature;
  };
  whatsapp: {
    // Updates may be set to go out automatically (otherwise by hand only).
    automatic: PlanBooleanFeature;
    applicationReceived: PlanBooleanFeature;
    interviewScheduled: PlanBooleanFeature;
    offerSent: PlanBooleanFeature;
    interviewMissed: PlanBooleanFeature;
  };
  // Applicants confirm their email / WhatsApp number with a code before applying.
  applicantVerification: {
    email: PlanBooleanFeature;
    whatsapp: PlanBooleanFeature;
  };
  reports: {
    overview: PlanBooleanFeature;
    savedCharts: PlanLimitFeature;
  };
  ai: {
    jobFieldGenerator: PlanBooleanFeature;
    matchScore: PlanBooleanFeature;
    candidateSummary: PlanBooleanFeature;
    emailDrafting: PlanBooleanFeature;
    nlFilters: PlanBooleanFeature;
    interviewQuestionGen: PlanBooleanFeature;
    offerGenerator: PlanBooleanFeature;
    contractGenerator: PlanBooleanFeature;
    cvParse: PlanBooleanFeature;
    interviewReview: PlanBooleanFeature;
    reportBuilder: PlanBooleanFeature;
    jobPostWriter: PlanBooleanFeature;
    jdWriter: PlanBooleanFeature;
  };
}

export interface Plan {
  _id: string;
  name: string;
  priceCents: number;
  currency: string;
  requestQuota: number;
  frequency: number;
  isActive: boolean;
  // Present on admin-fetched plans (GET /plans); may be absent on plans
  // fetched before the backend's features field existed.
  features?: PlanFeatures;
}

export interface SubscriptionUsage {
  used: number;
  baseLimit: number;
  bonusQuota: number;
  effectiveLimit: number;
  remaining: number;
  percentUsed: number;
  nearLimit: boolean;
}

export type ActivePromo = {
  code: string | null;
  discountPercent: number | null;
  discountAmountCents: number | null;
  discountCyclesUsed: number;
  discountCyclesTotal: number;
  revertsAt: string; // ISO date
};

export interface SubscriptionDetails {
  subscription: CompanySubscriptionInfo;
  plan: Plan;
  pendingPlan: Plan | null;
  upgradeInProgressPlan: Plan | null;
  activePromo: ActivePromo | null;
  usage: SubscriptionUsage;
}

export interface CompanySubscriptionInfo {
  status: 'active' | 'past_due' | 'cancelled' | 'expired' | 'suspended';
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  startedAt: string;
  lastPaymentAt: string;
  currentCycleAmountCents: number;
}

export type ChangePlanResponse =
  | { queued: true; effectiveAt: string | null }
  | { success: true; charged: true }
  | { checkoutUrl: string; clientSecret?: string; publicKey?: string };

export interface SubscriptionCard {
  id: number; // pass this to delete/change-primary — never the `token`
  maskedPan: string;
  isPrimary: boolean;
  failedAttempts: number;
  createdAt: string;
}

export interface TransactionRecord {
  _id: string;
  companyId: string;
  subscriptionId: string;
  type: 'signup' | 'renewal' | 'upgrade' | 'downgrade' | 'topup';
  status: 'paid' | 'failed';
  amountCents: number;
  currency: string;
  metadata: Record<string, any>;
  paymobTransactionId: string | null;
  paymobOrderId: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface EmailDraftResult {
  subject: string;
  body: string;
}
