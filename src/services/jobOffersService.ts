import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';
import { recentErrorRef } from '../lib/userErrors';
import type { JdPositionFacts, JobDescription } from '../types/hr';

// ===== Types =====
export interface JobOfferStatusCounts {
  counts: Record<OfferStatus, number>;
  total: number;
}

export type WorkType = 'full-time' | 'part-time' | 'contract' | 'internship';
export type OfferStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired';
export type CommissionType = 'percentage' | 'fixed';
export type PayPeriod = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'annual';
export const PAY_PERIODS: PayPeriod[] = ['monthly', 'annual', 'weekly', 'daily', 'hourly'];

// An HR position as the offer form sees it: live facts + current JD version.
export interface OfferPosition extends JdPositionFacts {
  _id: string;
  departmentId: string | null;
  currentJd: { _id: string; version: number; publishedAt: string | null } | null;
}
// The JD version an offer points at (populated on reads).
export type OfferJdRef = { _id: string; version: number; state: string; publishedAt: string | null; positionId: string };
// The offer exactly as it went out (offer terms + full JD version).
export interface OfferSentCopy {
  snapshot: { offer: Partial<JobOffer> & Record<string, unknown>; jobDescription: JobDescription | null };
  hash: string;
  frozenAt: string;
}
export type OfferStatusLabels = Partial<Record<OfferStatus, { en?: string; ar?: string }>>;

export type BulkCreateJobOfferPayload = Omit<
  CreateJobOfferPayload,
  'applicantId' | 'companyId'
> & {
  applicantIds: {
    applicantId: string;
    companyId: string;
  }[];
};

export interface BilingualField {
  en: string;
  ar: string;
}

export interface Commission {
  _id?: string;
  label: BilingualField;
  value: number;
  type: CommissionType;
  condition: BilingualField | null;
}

export interface OfferSectionItem {
  _id?: string;
  en: string;
  ar: string;
}

export interface OfferSection {
  _id?: string;
  title: BilingualField;
  items: OfferSectionItem[];
  displayOrder: number;
}

export type DraftOfferResult = {
  position: { en: string; ar: string };
  workType: WorkType;
  workHours: { en: string; ar: string };
  department?: { en: string; ar: string };
  reportingTo?: { en: string; ar: string };
  salary: { basic: number | null; currency: string }; // always { null, 'EGP' } from backend — never applied to form
  commissions: {
    label: { en: string; ar: string };
    value: number;
    type: CommissionType;
    condition: { en: string; ar: string };
  }[];
  sections: {
    title: { en: string; ar: string };
    items: { en: string; ar: string }[];
    displayOrder: number;
  }[];
  notes: { en: string; ar: string };
};

export interface JobOffer {
  _id: string;
  companyId: { _id: string; name: { en: string; ar: string }; logoPath?: string };
  applicantId?: {
    _id: string;
    fullName: string;
    email: string;
    phone?: string;
    applicantNo?: string;
    jobPositionId?: {
      _id: string;
      title: string;
      jobCode?: string;
      companyId: { _id: string };
    } | null;
  } | null;
  isTemplate: boolean;
  position: BilingualField;
  workType: WorkType;
  workHours: BilingualField;
  department?: BilingualField;
  reportingTo?: BilingualField;
  labels?: Partial<Record<string, { en?: string; ar?: string }>>;
  greeting?: BilingualField;
  /** Who the offer is for when they are not an applicant. */
  candidateName?: string;
  intro?: BilingualField;
  acceptance?: BilingualField;
  compensationOrder?: number;
  salary: { basic: number | null; currency: string; period?: PayPeriod };
  positionId?: string | null;
  jobDescriptionId?: OfferJdRef | string | null;
  startDate?: string | null;
  probationMonths?: number | null;
  sentSnapshotHash?: string | null;
  sentSnapshotAt?: string | null;
  commissions: Commission[];
  sections: OfferSection[];
  status: OfferStatus;
  sentAt: string | null;
  expiresAt: string | null;
  respondedAt: string | null;
  notes: BilingualField | null;
  createdBy: { _id: string; fullName: string; email: string };
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
  lastEmailSentAt: string | null;
}

export interface PaginatedJobOffers {
  data: JobOffer[];
  page: number;
  totalPages: number;
  pageCount: number;
  totalCount: number;
}

export type CreateJobOfferPayload = {
  companyId: string;
  applicantId?: string | null;
  jobPositionId?: string | null;
  isTemplate?: boolean;
  position: BilingualField;
  workType: WorkType;
  workHours?: BilingualField;
  department?: BilingualField;
  reportingTo?: BilingualField;
  labels?: Partial<Record<string, { en?: string; ar?: string }>>;
  greeting?: BilingualField;
  /** Who the offer is for when they are not an applicant. */
  candidateName?: string;
  intro?: BilingualField;
  acceptance?: BilingualField;
  compensationOrder?: number;
  salary?: { basic?: number | null; currency?: string; period?: PayPeriod };
  positionId?: string | null;
  jobDescriptionId?: string | null;
  startDate?: string | null;
  probationMonths?: number | null;
  commissions?: Omit<Commission, '_id'>[];
  sections?: Omit<OfferSection, '_id'>[];
  notes?: BilingualField | null;
  expiresAt?: string | null;
  // With status 'sent': true/false = the form sends (or skips) the WhatsApp
  // "offer sent" update itself; unset = the company's Automatic/Manual setting.
  notifyWhatsApp?: boolean;
};

export type UpdateJobOfferPayload = Partial<CreateJobOfferPayload> & {
  status?: OfferStatus;
};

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

// ===== Service =====
class JobOffersService {
  private async request<T>(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    url: string,
    data?: any,
    params?: any
  ): Promise<T> {
    try {
      const config = { params };
      const response =
        method === 'get' || method === 'delete'
          ? await axios[method](url, config)
          : await axios[method](url, data, config);
      return (response.data?.data ?? response.data) as T;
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

  async listOffers(params?: {
    companyId?: string | string[];
    applicantId?: string;
    isTemplate?: boolean;
    status?: OfferStatus;
    deleted?: boolean;
    PageCount?: 'all' | number;
    page?: number;
  } & Record<string, unknown>): Promise<PaginatedJobOffers> {
    try {
      const response = await axios.get('/job-offers', {
        params: { deleted: false, sort: '-createdAt', ...params },
      });
      const { data, page, totalPages, pageCount, totalCount } = response.data;
      return { data, page, totalPages, pageCount, totalCount };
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

  async getStatusCounts(params?: {
    companyId?: string[];
    search?: string;
  } & Record<string, unknown>): Promise<JobOfferStatusCounts> {
    try {
      const response = await axios.get('/job-offers/status-counts', {
        params: { isTemplate: false, ...params },
      });
      const { counts, total } = response.data;
      return { counts, total };
    } catch (error: any) {
      throw new ApiError(getErrorMessage(error), error.response?.status);
    }
  }

  async getOffer(id: string): Promise<JobOffer> {
    return this.request<JobOffer>('get', `/job-offers/${id}`);
  }

  async createOffer(payload: CreateJobOfferPayload): Promise<JobOffer> {
    return this.request<JobOffer>('post', '/job-offers', payload);
  }

  async updateOffer(
    id: string,
    payload: UpdateJobOfferPayload
  ): Promise<JobOffer> {
    return this.request<JobOffer>('put', `/job-offers/${id}`, payload);
  }

  async updateOfferStatus(id: string, status: OfferStatus): Promise<JobOffer> {
    return this.request<JobOffer>('put', `/job-offers/${id}/status`, {
      status,
    });
  }

  async cloneOffer(id: string): Promise<JobOffer> {
    return this.request<JobOffer>('post', `/job-offers/${id}/clone`);
  }

  async deleteOffer(id: string): Promise<void> {
    await this.request<void>('delete', `/job-offers/${id}`);
  }

  async bulkCreateOffers(
    payload: BulkCreateJobOfferPayload
  ): Promise<JobOffer[]> {
    return this.request<JobOffer[]>('post', '/job-offers/bulk', payload);
  }
  async draftOffer(payload: {
    companyId: string;
    jobPositionId?: string;
    jobTitle?: string;
    jobDescription?: string;
    prompt?: string;
    hasJobDescription?: boolean;
  }): Promise<DraftOfferResult> {
    return this.request<DraftOfferResult>('post', '/job-offers/draft', payload);
  }

  // HR positions of a company with their current Job Description version.
  async listOfferPositions(companyId: string): Promise<OfferPosition[]> {
    return this.request<OfferPosition[]>('get', '/job-offers/positions', undefined, { companyId });
  }

  async getOfferJobDescription(jdId: string): Promise<JobDescription> {
    return this.request<JobDescription>('get', `/job-offers/job-descriptions/${jdId}`);
  }

  async getSentCopy(offerId: string): Promise<OfferSentCopy> {
    return this.request<OfferSentCopy>('get', `/job-offers/${offerId}/sent-copy`);
  }
}

export const jobOffersService = new JobOffersService();

// The id of the JD version an offer points at, whether populated or not.
export const offerJdId = (o?: { jobDescriptionId?: OfferJdRef | string | null } | null): string | null => {
  const v = o?.jobDescriptionId;
  if (!v) return null;
  return typeof v === 'string' ? v : v._id;
};
