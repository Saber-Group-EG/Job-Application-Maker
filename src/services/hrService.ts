// HR core API (/api/v1/hr). Every call names its company in X-Company-Id;
// the backend checks it against the signed-in user's memberships.
import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';
import { ApiError } from './companiesService';
import type { CompanyDocRow, DocumentTypeDef, Bilingual, ChecklistTemplateItem, AnalyticsFilters, DrillQuery, DrillRow, Asset, AssetAssignment, Assignment, AttendanceAnalytics, AttendanceDay, BoardRow, CompensationRow, Correction, CycleStats, DocumentType, EmployeeDoc, Goal, Holiday, JdTemplate, JdTemplateInput, LeaveBalance, LeaveRequest, LeaveRequestInput, LeaveSetup, LeaveType, LedgerRow, LiabilityAnalytics, MyToday, OffboardingCase, OnbBoardRow, OnbTask, OnbTemplate, PayrollAdjustment, PayrollAnalytics, PayrollRun, PayrollSettingsRow, Payslip, PayslipRow, Punch, Review, ReviewAnswer, PeerRequest, ReviewCycle, ReviewTemplate, SalaryComponent, SelfLeave, SelfRequest, Shift, ShiftRotation, CheckinException, ScheduleDay, TeamCalendar, WorkLocation, WorkforceAnalytics } from '../types/hr';
import type { Bi as JdBi, JdContent, JdDraftSource, JdStarter, JdVersionList, JobDescription } from '../types/hr';
import type { AuditEntry, ConversionPrefill, Employee, EmployeeProbation, EmployeeInput, HistoryRow, JobInput, OrgChart, Position, PositionFromJobs, PositionInput } from '../types/hr';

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

export type AssignBody = { employeeId: string; shiftId?: string; rotationId?: string; rotationStart?: string; workLocationId?: string | null; effectiveFrom: string };

export const hrService = {
  // HR analytics (item 12): ?from=YYYY-MM&to=YYYY-MM&departmentId=
  analyticsWorkforce: (c: string, f: AnalyticsFilters) => call<{ data: WorkforceAnalytics }>(c, 'get', '/analytics/workforce', undefined, { ...f }).then((r) => r.data),
  analyticsAttendance: (c: string, f: AnalyticsFilters) => call<{ data: AttendanceAnalytics }>(c, 'get', '/analytics/attendance', undefined, { ...f }).then((r) => r.data),
  analyticsPayroll: (c: string, f: AnalyticsFilters) => call<{ data: PayrollAnalytics }>(c, 'get', '/analytics/payroll', undefined, { ...f }).then((r) => r.data),
  analyticsDrill: (c: string, f: AnalyticsFilters, q: DrillQuery) => call<{ data: { rows: DrillRow[] } }>(c, 'get', '/analytics/drill', undefined, { ...f, ...q }).then((r) => r.data.rows),
  analyticsLiability: (c: string, f: AnalyticsFilters) => call<{ data: LiabilityAnalytics }>(c, 'get', '/analytics/leave-liability', undefined, { ...f }).then((r) => r.data),

  listEmployees: (companyId: string, params: EmployeeListParams) =>
    call<{ data: Employee[]; total: number; page: number; limit: number }>(companyId, 'get', '/employees', undefined, params as Record<string, unknown>),
  getEmployee: (companyId: string, id: string) => call<{ data: Employee }>(companyId, 'get', `/employees/${id}`).then((r) => r.data),
  createEmployee: (companyId: string, body: EmployeeInput) => call<{ data: Employee }>(companyId, 'post', '/employees', body).then((r) => r.data),
  updateEmployee: (companyId: string, id: string, body: EmployeeInput) => call<{ data: Employee }>(companyId, 'patch', `/employees/${id}`, body).then((r) => r.data),
  deleteEmployee: (companyId: string, id: string) => call<{ success: boolean }>(companyId, 'delete', `/employees/${id}`),
  addHistoryChange: (companyId: string, id: string, body: JobInput & { effectiveFrom: string; reason?: string }) =>
    call<{ data: HistoryRow }>(companyId, 'post', `/employees/${id}/history`, body).then((r) => r.data),
  decideProbation: (companyId: string, id: string, body: { action: 'confirm' | 'extend' | 'clear'; endDate?: string; note?: string }) =>
    call<{ data: EmployeeProbation }>(companyId, 'post', `/employees/${id}/probation`, body).then((r) => r.data),
  employeeAudit: (companyId: string, id: string) => call<{ data: AuditEntry[] }>(companyId, 'get', `/employees/${id}/audit`).then((r) => r.data),
  conversionPrefill: (companyId: string, applicantId: string) =>
    call<{ data: ConversionPrefill }>(companyId, 'get', `/employees/convert/${applicantId}`).then((r) => r.data),
  convertApplicant: (companyId: string, body: EmployeeInput & { applicantId: string }) =>
    call<{ created: boolean; data: { _id: string } }>(companyId, 'post', '/employees/convert', body),
  employeeByApplicant: (companyId: string, applicantId: string) =>
    call<{ data: { _id: string; fullName: string; status: string } | null }>(companyId, 'get', `/employees/by-applicant/${applicantId}`).then((r) => r.data),

  // Job descriptions: numbered versions per position (published ones never change).
  jdStarters: (companyId: string) => call<{ data: JdStarter[] }>(companyId, 'get', '/job-description-starters').then((r) => r.data),
  jdVersions: (companyId: string, positionId: string) =>
    call<{ data: JdVersionList }>(companyId, 'get', `/positions/${positionId}/job-descriptions`).then((r) => r.data),
  jdCreateDraft: (companyId: string, positionId: string, body: JdDraftSource) =>
    call<{ data: JobDescription }>(companyId, 'post', `/positions/${positionId}/job-descriptions`, body).then((r) => r.data),
  jdUpdateDraft: (companyId: string, jdId: string, body: Partial<JdContent>) =>
    call<{ data: JobDescription }>(companyId, 'patch', `/job-descriptions/${jdId}`, body).then((r) => r.data),
  jdDiscardDraft: (companyId: string, jdId: string) => call<{ success: boolean }>(companyId, 'delete', `/job-descriptions/${jdId}`),
  jdPublish: (companyId: string, jdId: string) =>
    call<{ data: JobDescription }>(companyId, 'post', `/job-descriptions/${jdId}/publish`).then((r) => r.data),

  jdTemplates: (companyId: string) => call<{ data: JdTemplate[] }>(companyId, 'get', '/job-description-templates').then((r) => r.data),
  jdCreateTemplate: (companyId: string, body: JdTemplateInput) =>
    call<{ data: JdTemplate }>(companyId, 'post', '/job-description-templates', body).then((r) => r.data),
  jdUpdateTemplate: (companyId: string, id: string, body: Partial<JdTemplateInput>) =>
    call<{ data: JdTemplate }>(companyId, 'patch', `/job-description-templates/${id}`, body).then((r) => r.data),
  jdDeleteTemplate: (companyId: string, id: string) => call<{ success: boolean }>(companyId, 'delete', `/job-description-templates/${id}`),
  // AI writes the draft's content (not saved: the editor shows it for review).
  jdAiDraft: (companyId: string, jdId: string, body: { notes?: string; current?: JdContent | null }) =>
    call<{ data: JdContent }>(companyId, 'post', `/job-descriptions/${jdId}/ai-draft`, body).then((r) => r.data),
  jdTemplateAiDraft: (companyId: string, body: { title: JdBi; department?: string; notes?: string; current?: JdContent | null }) =>
    call<{ data: JdContent }>(companyId, 'post', '/job-description-templates/ai-draft', body).then((r) => r.data),

  positionsFromJobsPreview: (companyId: string) =>
    call<{ data: PositionFromJobs[] }>(companyId, 'get', '/positions/from-jobs').then((r) => r.data),
  positionsFromJobsCreate: (companyId: string, jobIds: string[]) =>
    call<{ data: { created: number; reused: number; linked: number } }>(companyId, 'post', '/positions/from-jobs', { jobIds }).then((r) => r.data),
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
  assignShift: (c: string, body: AssignBody) => call(c, 'post', '/attendance/assignments', body),
  myNetwork: (c: string) => call<{ data: { ip: string } }>(c, 'get', '/attendance/my-network').then((r) => r.data),
  checkinExceptions: (c: string, date: string, employeeId?: string) =>
    call<{ data: CheckinException[] }>(c, 'get', '/attendance/exceptions', undefined, { date, ...(employeeId ? { employeeId } : {}) }).then((r) => r.data),
  createCheckinException: (c: string, body: { employeeId: string | null; date: string; reason: string }) => call(c, 'post', '/attendance/exceptions', body),
  deleteCheckinException: (c: string, id: string) => call(c, 'delete', `/attendance/exceptions/${id}`),
  rotations: (c: string) => call<{ data: ShiftRotation[] }>(c, 'get', '/attendance/rotations').then((r) => r.data),
  saveRotation: (c: string, id: string | undefined, body: Partial<ShiftRotation>) =>
    call<{ data: ShiftRotation }>(c, id ? 'patch' : 'post', id ? `/attendance/rotations/${id}` : '/attendance/rotations', body).then((r) => r.data),
  deleteRotation: (c: string, id: string) => call(c, 'delete', `/attendance/rotations/${id}`),
  schedule: (c: string, employeeId: string, from: string, to: string) =>
    call<{ data: ScheduleDay[] }>(c, 'get', `/attendance/schedule/${employeeId}`, undefined, { from, to }).then((r) => r.data),
  saveOverride: (c: string, body: { employeeId: string; date: string; shiftId: string | null; reason?: string }) => call(c, 'post', '/attendance/overrides', body),
  deleteOverride: (c: string, id: string) => call(c, 'delete', `/attendance/overrides/${id}`),
  board: (c: string, date: string) =>
    call<{ data: { date: string; rows: BoardRow[]; totals: Record<string, number> } }>(c, 'get', '/attendance/board', undefined, { date }).then((r) => r.data),
  attendanceDays: (c: string, employeeId: string, from: string, to: string) =>
    call<{ data: { days: AttendanceDay[]; punches: Punch[] } }>(c, 'get', `/attendance/days/${employeeId}`, undefined, { from, to }).then((r) => r.data),
  punchFor: (c: string, body: { employeeId: string; type: 'in' | 'out'; timestamp?: string }) => call(c, 'post', '/attendance/punch', { ...body, source: 'web' }),
  corrections: (c: string, status?: string, employeeId?: string) =>
    call<{ data: Correction[] }>(c, 'get', '/attendance/corrections', undefined, { ...(status ? { status } : {}), ...(employeeId ? { employeeId } : {}) }).then((r) => r.data),
  createCorrection: (c: string, body: { employeeId: string; kind: 'add' | 'void'; type?: 'in' | 'out'; timestamp?: string; punchId?: string; reason: string }) =>
    call<{ data: { _id: string } }>(c, 'post', '/attendance/corrections', body).then((r) => r.data),
  decideCorrection: (c: string, id: string, action: 'approve' | 'reject') => call(c, 'post', `/attendance/corrections/${id}/${action}`, {}),
  importPunches: (c: string, csv: string) =>
    call<{ data: { read: number; added: number; duplicates: number; errors: Array<{ row: number; message: string }> } }>(c, 'post', '/attendance/import', { csv }).then((r) => r.data),
  recompute: (c: string, from: string, to: string) => call<{ data: { days: number } }>(c, 'post', '/attendance/recompute', { from, to }).then((r) => r.data),

  payrollSetup: (c: string) => call<{ data: { settings: PayrollSettingsRow[]; components: SalaryComponent[] } }>(c, 'get', '/payroll/setup').then((r) => r.data),
  savePayrollSettings: (c: string, body: unknown) => call(c, 'post', '/payroll/settings', body),
  saveComponent: (c: string, id: string | undefined, body: Partial<SalaryComponent>) => call(c, id ? 'patch' : 'post', id ? `/payroll/components/${id}` : '/payroll/components', body),
  compensation: (c: string, employeeId: string) => call<{ data: CompensationRow[] }>(c, 'get', `/payroll/compensation/${employeeId}`).then((r) => r.data),
  setCompensation: (c: string, body: { employeeId: string; effectiveFrom: string; lines: Array<{ componentId: string; amount: number }>; note?: string }) =>
    call(c, 'post', '/payroll/compensation', body),
  adjustments: (c: string, month?: string) => call<{ data: PayrollAdjustment[] }>(c, 'get', '/payroll/adjustments', undefined, month ? { month } : undefined).then((r) => r.data),
  createAdjustment: (c: string, body: unknown) => call(c, 'post', '/payroll/adjustments', body),
  deleteAdjustment: (c: string, id: string) => call(c, 'delete', `/payroll/adjustments/${id}`),
  runs: (c: string) => call<{ data: PayrollRun[] }>(c, 'get', '/payroll/runs').then((r) => r.data),
  createRun: (c: string, month: string) => call<{ data: PayrollRun }>(c, 'post', '/payroll/runs', { month }).then((r) => r.data),
  run: (c: string, id: string) => call<{ data: PayrollRun & { payslips: PayslipRow[] } }>(c, 'get', `/payroll/runs/${id}`).then((r) => r.data),
  recomputeRun: (c: string, id: string) => call<{ data: PayrollRun }>(c, 'post', `/payroll/runs/${id}/recompute`, {}).then((r) => r.data),
  setRunStatus: (c: string, id: string, status: string) => call<{ data: PayrollRun }>(c, 'post', `/payroll/runs/${id}/status`, { status }).then((r) => r.data),
  deleteRun: (c: string, id: string) => call(c, 'delete', `/payroll/runs/${id}`),
  payslip: (c: string, id: string) => call<{ data: Payslip }>(c, 'get', `/payroll/payslips/${id}`).then((r) => r.data),
  onbTemplates: (c: string) => call<{ data: OnbTemplate[] }>(c, 'get', '/onboarding/templates').then((r) => r.data),
  saveOnbTemplate: (c: string, id: string | undefined, body: Omit<OnbTemplate, '_id'>) =>
    call<{ data: OnbTemplate }>(c, id ? 'put' : 'post', id ? `/onboarding/templates/${id}` : '/onboarding/templates', body).then((r) => r.data),
  deleteOnbTemplate: (c: string, id: string) => call(c, 'delete', `/onboarding/templates/${id}`),
  onbBoard: (c: string, status: string) => call<{ data: OnbBoardRow[] }>(c, 'get', '/onboarding/board', undefined, { status }).then((r) => r.data),
  onbTasks: (c: string, employeeId: string) =>
    call<{ data: { status: string; progress: { done: number; total: number }; tasks: OnbTask[] } }>(c, 'get', `/onboarding/employees/${employeeId}/tasks`).then((r) => r.data),
  startOnboarding: (c: string, employeeId: string) => call<{ data: { created: number } }>(c, 'post', `/onboarding/employees/${employeeId}/start`, {}),
  updateOnbTask: (c: string, id: string, body: Partial<Pick<OnbTask, 'status' | 'answers' | 'document' | 'note'>>) => call(c, 'patch', `/onboarding/tasks/${id}`, body),
  documents: (c: string, employeeId: string) => call<{ data: EmployeeDoc[] }>(c, 'get', `/employees/${employeeId}/documents`).then((r) => r.data),
  documentTypes: (c: string) => call<{ data: DocumentTypeDef[] }>(c, 'get', '/documents/types').then((r) => r.data),
  saveDocumentTypes: (c: string, types: DocumentTypeDef[]) => call<{ data: DocumentTypeDef[] }>(c, 'put', '/documents/types', { types }).then((r) => r.data),
  allDocuments: (c: string, params: Record<string, string>) => call<{ data: { total: number; page: number; pageSize: number; rows: CompanyDocRow[] } }>(c, 'get', '/documents', undefined, params).then((r) => r.data),
  documentUrl: (c: string, id: string) => call<{ data: { url: string } }>(c, 'get', `/documents/${id}/url`).then((r) => r.data.url),
  contractFileUrl: (c: string, employeeId: string, contractId: string) =>
    call<{ data: { url: string | null } }>(c, 'get', `/employees/${employeeId}/contracts/${contractId}/file`).then((r) => r.data.url),
  updateDocument: (c: string, id: string, body: Partial<Pick<EmployeeDoc, 'type' | 'title' | 'visibility' | 'issueDate' | 'expiryDate'>>) => call(c, 'patch', `/documents/${id}`, body),
  deleteDocument: (c: string, id: string) => call(c, 'delete', `/documents/${id}`),
  /** Upload to private storage: signed URL, PUT the file, then the server checks it. */
  uploadDocument: async (
    c: string,
    employeeId: string,
    file: File,
    meta: { type: DocumentType; title?: string; issueDate?: string | null; expiryDate?: string | null; visibility?: 'employee' | 'hr'; source?: 'upload' | 'onboarding' | 'leave' }
  ): Promise<EmployeeDoc> => {
    const { data } = await call<{ data: { documentId: string; uploadUrl: string; headers: Record<string, string> } }>(c, 'post', '/documents/upload-url', {
      employeeId, fileName: file.name, mimeType: file.type, size: file.size, ...(meta.source ? { source: meta.source } : {}),
    });
    const put = await fetch(data.uploadUrl, { method: 'PUT', headers: data.headers, body: file });
    if (!put.ok) throw new ApiError(`Upload failed (${put.status})`, put.status);
    const { source: _source, ...rest } = meta;
    void _source;
    return call<{ data: EmployeeDoc }>(c, 'post', `/documents/${data.documentId}/confirm`, rest).then((r) => r.data);
  },
  // ---- self-service (the employee comes from the sign-in) ----
  me: (c: string) => call<{ data: Employee | null }>(c, 'get', '/me').then((r) => r.data),
  updateMe: (c: string, body: { phone?: string; address?: string; emergencyContact?: { name: string; relation: string; phone: string } }) => call(c, 'patch', '/me', body),
  myLeave: (c: string) => call<{ data: SelfLeave }>(c, 'get', '/me/leave').then((r) => r.data),
  requestMyLeave: (c: string, body: { leaveTypeId: string; startDate: string; endDate: string; halfDay: 'am' | 'pm' | null; reason: string; attachment?: { url: string; name: string } | null; startTime?: string; endTime?: string }) =>
    call(c, 'post', '/me/leave', body),
  cancelMyLeave: (c: string, id: string) => call(c, 'post', `/me/leave/${id}/cancel`, {}),
  myRequests: (c: string) => call<{ data: SelfRequest[] }>(c, 'get', '/me/requests').then((r) => r.data),
  createMyRequest: (c: string, body: { kind: 'letter' | 'data_change'; letterType?: string; purpose?: string; changes?: Record<string, string> }) => call(c, 'post', '/me/requests', body),
  myToday: (c: string) => call<{ data: MyToday | null }>(c, 'get', '/attendance/me/today').then((r) => r.data),
  punchMe: (c: string, type: 'in' | 'out') => call(c, 'post', '/attendance/punch', { type, source: 'web' }),
  myPayslips: (c: string) => call<{ data: Array<{ _id: string; month: string; gross: number; net: number }> }>(c, 'get', '/payroll/me/payslips').then((r) => r.data),
  myPayslip: (c: string, id: string) => call<{ data: Payslip }>(c, 'get', `/payroll/me/payslips/${id}`).then((r) => r.data),
  myOnboarding: (c: string) => call<{ data: { employeeId: string; tasks: OnbTask[] } | null }>(c, 'get', '/onboarding/me').then((r) => r.data),
  // ---- HR: invitations and requests ----
  employeeInviteLink: (c: string, id: string) => call<{ data: { url: string; expiresAt: string } }>(c, 'post', `/employees/${id}/invite/link`, {}).then((r) => r.data),
  inviteEmployee: (c: string, id: string) => call<{ data: { emailed: boolean; linkedExisting?: boolean; resent?: boolean } }>(c, 'post', `/employees/${id}/invite`, {}).then((r) => r.data),
  hrRequests: (c: string, status?: string) => call<{ data: SelfRequest[] }>(c, 'get', '/requests', undefined, status ? { status } : undefined).then((r) => r.data),
  decideRequest: (c: string, id: string, action: 'approve' | 'reject' | 'done', note?: string) => call(c, 'post', `/requests/${id}/${action}`, { note: note || '' }),
  // ---- performance ----
  reviewTemplates: (c: string) => call<{ data: ReviewTemplate[] }>(c, 'get', '/performance/templates').then((r) => r.data),
  saveReviewTemplate: (c: string, id: string | undefined, body: Omit<ReviewTemplate, '_id'>) => call(c, id ? 'put' : 'post', id ? `/performance/templates/${id}` : '/performance/templates', body),
  cycles: (c: string) => call<{ data: ReviewCycle[] }>(c, 'get', '/performance/cycles').then((r) => r.data),
  createCycle: (c: string, body: { name: string; periodStart: string; periodEnd: string; templateId: string }) => call<{ data: ReviewCycle }>(c, 'post', '/performance/cycles', body).then((r) => r.data),
  launchCycle: (c: string, id: string, employeeIds: string[]) => call<{ data: { added: number; withoutReviewer: number } }>(c, 'post', `/performance/cycles/${id}/launch`, { employeeIds }).then((r) => r.data),
  setCycleStatus: (c: string, id: string, status: string) => call(c, 'post', `/performance/cycles/${id}/status`, { status }),
  reviews: (c: string, params: { cycleId?: string; employeeId?: string; mine?: 'reviewer' }) =>
    call<{ data: { reviews: Review[]; completion: CycleStats } }>(c, 'get', '/performance/reviews', undefined, params).then((r) => r.data),
  myReviews: (c: string) => call<{ data: Review[] }>(c, 'get', '/performance/my-reviews').then((r) => r.data),
  review: (c: string, id: string) => call<{ data: Review }>(c, 'get', `/performance/reviews/${id}`).then((r) => r.data),
  setPeers: (c: string, id: string, peerEmployeeIds: string[]) => call(c, 'put', `/performance/reviews/${id}/peers`, { peerEmployeeIds }),
  peerRequests: (c: string) => call<{ data: PeerRequest[] }>(c, 'get', '/performance/peer-requests').then((r) => r.data),
  savePeerFeedback: (c: string, id: string, answers: ReviewAnswer[], submit: boolean) => call(c, 'put', `/performance/peer-feedback/${id}`, { answers, submit }),
  saveAnswers: (c: string, id: string, answers: ReviewAnswer[], submit: boolean) => call(c, 'put', `/performance/reviews/${id}/answers`, { answers, submit }),
  calibrate: (c: string, id: string, score: number | null, note: string) => call(c, 'post', `/performance/reviews/${id}/calibrate`, { score, note }),
  goals: (c: string, employeeId: string) => call<{ data: Goal[] }>(c, 'get', '/performance/goals', undefined, { employeeId }).then((r) => r.data),
  createGoal: (c: string, body: Partial<Goal> & { employeeId: string }) => call(c, 'post', '/performance/goals', body),
  updateGoal: (c: string, id: string, body: Partial<Goal> & { deleted?: boolean }) => call(c, 'patch', `/performance/goals/${id}`, body),
  // ---- assets ----
  assets: (c: string, status?: string) => call<{ data: Asset[] }>(c, 'get', '/assets', undefined, status ? { status } : undefined).then((r) => r.data),
  saveAsset: (c: string, id: string | undefined, body: Partial<Omit<Asset, 'purchase'>> & { purchase?: { date?: string | null; cost?: number | null; vendor?: string } }) =>
    call(c, id ? 'patch' : 'post', id ? `/assets/${id}` : '/assets', body),
  assignAsset: (c: string, body: { assetId: string; employeeId: string; conditionOut?: string }) => call(c, 'post', '/assets/assign', body),
  returnAsset: (c: string, assignmentId: string, body: { conditionIn?: string; status?: 'available' | 'repair' }) => call(c, 'post', `/asset-assignments/${assignmentId}/return`, body),
  employeeAssets: (c: string, employeeId: string) => call<{ data: AssetAssignment[] }>(c, 'get', `/employees/${employeeId}/assets`).then((r) => r.data),
  myAssets: (c: string) => call<{ data: AssetAssignment[] }>(c, 'get', '/me/assets').then((r) => r.data),
  acknowledgeAsset: (c: string, id: string) => call(c, 'post', `/me/assets/${id}/acknowledge`, {}),
  // ---- offboarding ----
  offboardings: (c: string, status?: string) => call<{ data: OffboardingCase[] }>(c, 'get', '/offboarding', undefined, status ? { status } : undefined).then((r) => r.data),
  employeeOffboarding: (c: string, employeeId: string) => call<{ data: OffboardingCase | null }>(c, 'get', `/employees/${employeeId}/offboarding`).then((r) => r.data),
  startOffboarding: (c: string, body: { employeeId: string; kind: 'resignation' | 'termination'; reason?: string; leavingReason?: string; rehireEligible?: boolean | null; noticeDays?: number; noticeDate?: string; lastWorkingDay: string }) =>
    call(c, 'post', '/offboarding', body),
  leavingReasons: (c: string) => call<{ data: string[] }>(c, 'get', '/offboarding/reasons').then((r) => r.data),
  checklistTemplate: (c: string) => call<{ data: ChecklistTemplateItem[] }>(c, 'get', '/offboarding/checklist-template').then((r) => r.data),
  saveChecklistTemplate: (c: string, items: ChecklistTemplateItem[]) => call<{ data: ChecklistTemplateItem[] }>(c, 'put', '/offboarding/checklist-template', { items }).then((r) => r.data),
  editCaseChecklist: (c: string, id: string, body: { add?: Bilingual[]; rename?: Array<{ key: string; title: Bilingual }>; remove?: string[] }) => call(c, 'patch', `/offboarding/${id}/checklist`, body),
  saveLeavingReasons: (c: string, reasons: string[]) => call<{ data: string[] }>(c, 'put', '/offboarding/reasons', { reasons }).then((r) => r.data),
  updateOffboarding: (c: string, id: string, body: Record<string, unknown>) => call(c, 'patch', `/offboarding/${id}`, body),
  offboardingAction: (c: string, id: string, action: 'complete' | 'cancel' | 'reopen' | 'end-now', reason?: string) => call(c, 'post', `/offboarding/${id}/${action}`, reason ? { reason } : {}),
  bankFile: async (c: string, id: string): Promise<Blob> => {
    try {
      const res = await axios.get(`${BASE}/payroll/runs/${id}/bank-file`, { headers: { 'X-Company-Id': c }, responseType: 'blob' });
      return res.data as Blob;
    } catch (error) {
      throw new ApiError(getErrorMessage(error), (error as { response?: { status?: number } }).response?.status);
    }
  },
};
