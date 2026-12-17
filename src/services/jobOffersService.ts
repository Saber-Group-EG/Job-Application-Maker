import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';
import { recentErrorRef } from '../lib/userErrors';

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
  salary: { basic: number | null; currency: string };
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
  salary?: { basic?: number | null; currency?: string };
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
  }): Promise<DraftOfferResult> {
    return this.request<DraftOfferResult>('post', '/job-offers/draft', payload);
  }
}

export const jobOffersService = new JobOffersService();
