// HR core API (/api/v1/hr). Every call names its company in X-Company-Id;
// the backend checks it against the signed-in user's memberships.
import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';
import { ApiError } from './companiesService';
import type {
  LeaveSetup, LeaveType, Shift, WorkLocation, BoardRow, AttendanceDay, Punch, Correction, Assignment, LeaveRequest, LeaveRequestInput, LeaveBalance, LedgerRow, TeamCalendar, Holiday,
} from '../types/hr';
import type { AuditEntry, ConversionPrefill, Employee, EmployeeInput, HistoryRow, JobInput, OrgChart, Position, PositionInput } from '../types/hr';

const BASE = '/v1/hr';

async function call<T>(companyId: string, method: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string, data?: unknown, params?: Record<string, unknown>): Promise<T> {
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

  leaveSetup: (companyId: string) => call<{ data: LeaveSetup }>(companyId, 'get', '/leave/setup').then((r) => r.data),
  saveLeaveType: (companyId: string, id: string | undefined, body: Partial<LeaveType>) =>
    call<{ data: LeaveType }>(companyId, id ? 'patch' : 'post', id ? `/leave/types/${id}` : '/leave/types', body).then((r) => r.data),
  deleteLeaveType: (companyId: string, id: string) => call<{ deactivated: boolean }>(companyId, 'delete', `/leave/types/${id}`),
  saveCalendar: (companyId: string, body: { weekendDays?: number[]; holidays?: Holiday[]; policyStart?: string | null }) =>
    call<{ data: unknown }>(companyId, 'put', '/leave/calendar', body),
  leaveRequests: (companyId: string, params: { status?: string; employeeId?: string; inbox?: '1'; page?: number; limit?: number }) =>
    call<{ data: LeaveRequest[]; total: number }>(companyId, 'get', '/leave/requests', undefined, params),
  createLeaveRequest: (companyId: string, body: LeaveRequestInput) => call<{ data: LeaveRequest }>(companyId, 'post', '/leave/requests', body).then((r) => r.data),
  decideLeave: (companyId: string, id: string, action: 'approve' | 'reject' | 'cancel', note?: string) =>
    call<{ data: LeaveRequest }>(companyId, 'post', `/leave/requests/${id}/${action}`, { note: note || '' }).then((r) => r.data),
  leaveBalances: (companyId: string, employeeId: string) =>
    call<{ data: { balances: LeaveBalance[]; ledger: LedgerRow[] } }>(companyId, 'get', `/leave/balances/${employeeId}`).then((r) => r.data),
  adjustLeave: (companyId: string, employeeId: string, body: { leaveTypeId: string; delta: number; note: string; effectiveDate?: string }) =>
    call<{ data: { _id: string } }>(companyId, 'post', `/leave/balances/${employeeId}/adjust`, body),
  teamCalendar: (companyId: string, from: string, to: string) =>
    call<{ data: TeamCalendar }>(companyId, 'get', '/leave/calendar', undefined, { from, to }).then((r) => r.data),

  shifts: (c: string) => call<{ data: Shift[] }>(c, 'get', '/attendance/shifts').then((r) => r.data),
  saveShift: (c: string, id: string | undefined, body: Partial<Shift>) =>
    call<{ data: Shift }>(c, id ? 'patch' : 'post', id ? `/attendance/shifts/${id}` : '/attendance/shifts', body).then((r) => r.data),
  deleteShift: (c: string, id: string) => call(c, 'delete', `/attendance/shifts/${id}`),
  locations: (c: string) => call<{ data: WorkLocation[] }>(c, 'get', '/attendance/locations').then((r) => r.data),
  saveLocation: (c: string, id: string | undefined, body: Partial<WorkLocation>) =>
    call<{ data: WorkLocation }>(c, id ? 'patch' : 'post', id ? `/attendance/locations/${id}` : '/attendance/locations', body).then((r) => r.data),
  deleteLocation: (c: string, id: string) => call(c, 'delete', `/attendance/locations/${id}`),
  assignments: (c: string, employeeId: string) => call<{ data: Assignment[] }>(c, 'get', `/attendance/assignments/${employeeId}`).then((r) => r.data),
  assignShift: (c: string, body: { employeeId: string; shiftId: string; workLocationId?: string | null; effectiveFrom: string }) =>
    call(c, 'post', '/attendance/assignments', body),
  board: (c: string, date: string) =>
    call<{ data: { date: string; rows: BoardRow[]; totals: Record<string, number> } }>(c, 'get', '/attendance/board', undefined, { date }).then((r) => r.data),
  attendanceDays: (c: string, employeeId: string, from: string, to: string) =>
    call<{ data: { days: AttendanceDay[]; punches: Punch[] } }>(c, 'get', `/attendance/days/${employeeId}`, undefined, { from, to }).then((r) => r.data),
  punchFor: (c: string, body: { employeeId: string; type: 'in' | 'out'; timestamp?: string }) => call(c, 'post', '/attendance/punch', { ...body, source: 'web' }),
  corrections: (c: string, status?: string) => call<{ data: Correction[] }>(c, 'get', '/attendance/corrections', undefined, status ? { status } : undefined).then((r) => r.data),
  createCorrection: (c: string, body: { employeeId: string; kind: 'add' | 'void'; type?: 'in' | 'out'; timestamp?: string; punchId?: string; reason: string }) =>
    call(c, 'post', '/attendance/corrections', body),
  decideCorrection: (c: string, id: string, action: 'approve' | 'reject') => call(c, 'post', `/attendance/corrections/${id}/${action}`, {}),
  importPunches: (c: string, csv: string) =>
    call<{ data: { read: number; added: number; duplicates: number; errors: Array<{ row: number; message: string }> } }>(c, 'post', '/attendance/import', { csv }).then((r) => r.data),
  recompute: (c: string, from: string, to: string) => call<{ data: { days: number } }>(c, 'post', '/attendance/recompute', { from, to }).then((r) => r.data),
};
