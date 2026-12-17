import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';
import { recentErrorRef } from '../lib/userErrors';

// ===== Types =====
export type ContractType =
  | 'permanent'
  | 'fixed-term'
  | 'freelance'
  | 'probation';
export interface JobContractStatusCounts {
  counts: Record<ContractStatus, number>;
  total: number;
}

export type ContractStatus =
  | 'draft'
  | 'sent'
  | 'signed'
  | 'rejected'
  | 'expired';

export interface BilingualField {
  en: string | null;
  ar: string | null;
}

export type DraftContractResult = {
  contractType: ContractType;
  position: { en: string; ar: string };
  department?: { en: string; ar: string };
  reportingTo?: { en: string; ar: string };
  labels?: Partial<Record<string, { en?: string; ar?: string }>>;
  intro?: { en: string; ar: string };
  agreement?: { en: string; ar: string };
  compensationOrder?: number;
  salary: { basic: number | null; currency: string }; // always null — never applied to form
  benefits: {
    label: { en: string; ar: string };
    value: { en: string; ar: string };
  }[];
  sections: {
    title: { en: string; ar: string };
    items: { en: string; ar: string }[];
    displayOrder: number;
  }[];
  notes: { en: string; ar: string };
};

export interface Benefit {
  _id?: string;
  label: BilingualField;
  value: BilingualField | null;
}

export interface ContractSectionItem {
  _id?: string;
  en: string;
  ar: string;
}

export interface ContractSection {
  _id?: string;
  title: BilingualField;
  items: ContractSectionItem[];
  displayOrder: number;
}

export interface JobContract {
  _id: string;
  companyId: { _id: string; name: string; logoPath?: string } | string;
  applicantId?: {
    _id: string;
    fullName: string;
    email: string;
    phone?: string;
    applicantNo?: string;
  } | null;
  /** Name typed on the contract when it is not for an applicant. */
  employeeName?: string;
  jobPositionId?: {
    _id: string;
    title: string;
    jobCode?: string;
  } | null;
  offerId?: {
    _id: string;
    position: string;
    status: string;
    sentAt: string | null;
  } | null;
  isTemplate: boolean;
  contractType: ContractType;
  position: BilingualField;
  department?: { en: string; ar: string };
  reportingTo?: { en: string; ar: string };
  labels?: Partial<Record<string, { en?: string; ar?: string }>>;
  intro?: { en: string; ar: string };
  agreement?: { en: string; ar: string };
  compensationOrder?: number;
  startDate: string;
  endDate: string | null;
  probationPeriod: number | null;
  salary: { basic: number | null; currency: string };
  benefits: Benefit[];
  sections: ContractSection[];
  status: ContractStatus;
  sentAt: string | null;
  signedAt: string | null;
  /** Summary of the e-signature (full record: getSignature). */
  esign?: { state?: SignatureState; sentTo?: { email?: string; name?: string }; expiresAt?: string | null; signedAt?: string | null };
  expiresAt: string | null;
  notes: BilingualField | null;
  createdBy: { _id: string; fullName: string; email: string };
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SignatureState = 'none' | 'sent' | 'signed' | 'revoked' | 'expired';

/** The e-signature record of a contract (GET /job-contracts/:id/esign). */
export interface ContractSignature {
  state: SignatureState;
  expiresAt: string | null;
  lang: 'en' | 'ar';
  sentAt: string | null;
  from?: string;
  sentTo: { email: string; name: string } | null;
  viewedAt: string | null;
  signedAt: string | null;
  signerName: string;
  signatureType: 'drawn' | 'typed' | null;
  signatureImage: string | null;
  ip: string;
  userAgent: string;
  snapshotHash: string | null;
  sealHash: string | null;
  /** 'esign' (signing link) or 'upload' (hand-signed copy uploaded by HR). */
  method: 'esign' | 'upload' | null;
  upload: { fileName: string; mime: string; size: number; sha256: string; uploadedAt: string } | null;
  snapshot: JobContract | null;
  integrity: { contractIntact: boolean | null; signatureIntact: boolean | null };
  history: { at: string; event: string }[];
}

export interface PaginatedJobContracts {
  data: JobContract[];
  page: number;
  totalPages: number;
  pageCount: number;
  totalCount: number;
}

export type CreateJobContractPayload = {
  companyId: string;
  applicantId?: string | null;
  employeeName?: string;
  jobPositionId?: string | null;
  offerId?: string | null;
  isTemplate?: boolean;
  contractType: ContractType;
  position: BilingualField;
  department?: { en: string; ar: string };
  reportingTo?: { en: string; ar: string };
  labels?: Partial<Record<string, { en?: string; ar?: string }>>;
  intro?: { en: string; ar: string };
  agreement?: { en: string; ar: string };
  compensationOrder?: number;
  startDate: string;
  endDate?: string | null;
  probationPeriod?: number | null;
  salary?: { basic?: number | null; currency?: string };
  benefits?: Omit<Benefit, '_id'>[];
  sections?: Omit<ContractSection, '_id'>[];
  notes?: BilingualField | null;
  expiresAt?: string | null;
};

export type UpdateJobContractPayload = Partial<CreateJobContractPayload> & {
  status?: ContractStatus;
};

export type BulkCreateJobContractPayload = Omit<
  CreateJobContractPayload,
  'applicantId' | 'companyId'
> & {
  applicantIds: {
    applicantId: string;
    companyId: string;
  }[];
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
class JobContractsService {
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

  async getStatusCounts(params?: {
    companyId?: string[];
    search?: string;
  } & Record<string, unknown>): Promise<JobContractStatusCounts> {
    try {
      const response = await axios.get('/job-contracts/status-counts', {
        params: { isTemplate: false, ...params },
      });
      const { counts, total } = response.data;
      return { counts, total };
    } catch (error: any) {
      throw new ApiError(getErrorMessage(error), error.response?.status);
    }
  }

  async listContracts(params?: {
    companyId?: string[] | string;
    isTemplate?: boolean;
    status?: ContractStatus;
    deleted?: boolean;
    PageCount?: 'all' | number;
    page?: number;
  } & Record<string, unknown>): Promise<PaginatedJobContracts> {
    try {
      const response = await axios.get('/job-contracts', {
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

  async draftContract(payload: {
    companyId: string;
    offerId?: string;
    jobPositionId?: string;
    jobTitle?: string;
    jobDescription?: string;
    prompt?: string;
  }): Promise<DraftContractResult> {
    return this.request<DraftContractResult>(
      'post',
      '/job-contracts/draft',
      payload
    );
  }

  async getContract(id: string): Promise<JobContract> {
    return this.request<JobContract>('get', `/job-contracts/${id}`);
  }

  async bulkCreateContracts(
    payload: BulkCreateJobContractPayload
  ): Promise<JobContract[]> {
    return this.request<JobContract[]>('post', '/job-contracts/bulk', payload);
  }

  async createContract(
    payload: CreateJobContractPayload
  ): Promise<JobContract> {
    return this.request<JobContract>('post', '/job-contracts', payload);
  }

  async updateContract(
    id: string,
    payload: UpdateJobContractPayload
  ): Promise<JobContract> {
    return this.request<JobContract>('put', `/job-contracts/${id}`, payload);
  }

  async updateContractStatus(
    id: string,
    status: ContractStatus
  ): Promise<JobContract> {
    return this.request<JobContract>('put', `/job-contracts/${id}/status`, {
      status,
    });
  }

  // ─── E-signature ───────────────────────────────────────────────────────────
  async getSignature(id: string): Promise<ContractSignature> {
    return this.request<ContractSignature>('get', `/job-contracts/${id}/esign`);
  }

  async sendForSignature(id: string, payload: { email?: string; lang: 'en' | 'ar'; from?: string }): Promise<{ emailed: boolean; from?: string }> {
    return this.request<{ emailed: boolean }>('post', `/job-contracts/${id}/esign/send`, payload);
  }

  /** A scan or photo of the contract signed by hand; it becomes signed. */
  async uploadSignedCopy(id: string, file: File, signedOn?: string): Promise<void> {
    try {
      await axios.post(`/job-contracts/${id}/esign/upload`, file, {
        params: signedOn ? { signedOn } : undefined,
        headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
        timeout: 120000,
      });
    } catch (error: any) {
      throw new ApiError(getErrorMessage(error), error.response?.status);
    }
  }

  async downloadSignedCopy(id: string): Promise<Blob> {
    const res = await axios.get(`/job-contracts/${id}/esign/file`, { responseType: 'blob' });
    return res.data as Blob;
  }

  async revokeSignature(id: string): Promise<void> {
    await this.request<void>('post', `/job-contracts/${id}/esign/revoke`);
  }

  async cloneContract(id: string): Promise<JobContract> {
    return this.request<JobContract>('post', `/job-contracts/${id}/clone`);
  }

  async deleteContract(id: string): Promise<void> {
    await this.request<void>('delete', `/job-contracts/${id}`);
  }
}

export const jobContractsService = new JobContractsService();
