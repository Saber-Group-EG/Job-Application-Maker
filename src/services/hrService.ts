// HR core API (/api/v1/hr). Every call names its company in X-Company-Id;
// the backend checks it against the signed-in user's memberships.
import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';
import { ApiError } from './companiesService';
import type { AuditEntry, ConversionPrefill, Employee, EmployeeInput, HistoryRow, JobInput, OrgChart, Position, PositionInput } from '../types/hr';

const BASE = '/v1/hr';

async function call<T>(companyId: string, method: 'get' | 'post' | 'patch' | 'delete', url: string, data?: unknown, params?: Record<string, unknown>): Promise<T> {
  try {
    const config = { params, headers: { 'X-Company-Id': companyId } };
    const res = method === 'get' || method === 'delete' ? await axios[method](BASE + url, config) : await axios[method](BASE + url, data, config);
    return res.data as T;
  } catch (error) {
    const e = error as { response?: { status?: number; data?: { details?: unknown } } };
    throw new ApiError(getErrorMessage(error), e.response?.status, e.response?.data?.details as never);
  }
}

export interface EmployeeListParams {
  search?: string;
  status?: string;
  departmentId?: string;
  page?: number;
  limit?: number;
}

export const hrService = {
  listEmployees: (companyId: string, params: EmployeeListParams) =>
    call<{ data: Employee[]; total: number; page: number; limit: number }>(companyId, 'get', '/employees', undefined, params as Record<string, unknown>),
  getEmployee: (companyId: string, id: string) => call<{ data: Employee }>(companyId, 'get', `/employees/${id}`).then((r) => r.data),
  createEmployee: (companyId: string, body: EmployeeInput) => call<{ data: Employee }>(companyId, 'post', '/employees', body).then((r) => r.data),
  updateEmployee: (companyId: string, id: string, body: EmployeeInput) => call<{ data: Employee }>(companyId, 'patch', `/employees/${id}`, body).then((r) => r.data),
  deleteEmployee: (companyId: string, id: string) => call<{ success: boolean }>(companyId, 'delete', `/employees/${id}`),
  addHistoryChange: (companyId: string, id: string, body: JobInput & { effectiveFrom: string; reason?: string }) =>
    call<{ data: HistoryRow }>(companyId, 'post', `/employees/${id}/history`, body).then((r) => r.data),
  employeeAudit: (companyId: string, id: string) => call<{ data: AuditEntry[] }>(companyId, 'get', `/employees/${id}/audit`).then((r) => r.data),
  conversionPrefill: (companyId: string, applicantId: string) =>
    call<{ data: ConversionPrefill }>(companyId, 'get', `/employees/convert/${applicantId}`).then((r) => r.data),
  convertApplicant: (companyId: string, body: EmployeeInput & { applicantId: string }) =>
    call<{ created: boolean; data: { _id: string } }>(companyId, 'post', '/employees/convert', body),
  employeeByApplicant: (companyId: string, applicantId: string) =>
    call<{ data: { _id: string; fullName: string; status: string } | null }>(companyId, 'get', `/employees/by-applicant/${applicantId}`).then((r) => r.data),

  listPositions: (companyId: string) => call<{ data: Position[] }>(companyId, 'get', '/positions').then((r) => r.data),
  createPosition: (companyId: string, body: PositionInput) => call<{ data: Position }>(companyId, 'post', '/positions', body).then((r) => r.data),
  updatePosition: (companyId: string, id: string, body: PositionInput) => call<{ data: Position }>(companyId, 'patch', `/positions/${id}`, body).then((r) => r.data),
  deletePosition: (companyId: string, id: string) => call<{ success: boolean }>(companyId, 'delete', `/positions/${id}`),
  orgChart: (companyId: string, rootId?: string) =>
    call<{ data: OrgChart }>(companyId, 'get', '/org-chart', undefined, rootId ? { rootId } : undefined).then((r) => r.data),
};
