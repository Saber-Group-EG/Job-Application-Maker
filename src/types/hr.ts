// HR core types (backend /api/v1/hr). Money is in major units (e.g. 12500.5).
export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'intern', 'temporary'] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type EmployeeStatus = 'active' | 'on_leave' | 'terminated';

export interface HistoryRow {
  _id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  jobTitle: string;
  positionId: string | null;
  departmentId: string | null;
  managerId: string | null;
  salary: number | null;
  salaryHidden: boolean;
  currency: string;
  employmentType: EmploymentType | null;
  workLocation: string;
  reason: string;
  createdAt?: string;
}

export interface Employee {
  _id: string;
  companyId: string;
  employeeNo: number | null;
  applicantId: string | null;
  contractId: string | null;
  offerId: string | null;
  userId: string | null;
  /** The self-service login still waits for its password (detail only). */
  invitePending?: boolean;
  inviteSentAt?: string | null;
  fullName: string;
  fullNameAr: string;
  email: string;
  phone: string;
  gender: 'male' | 'female' | null;
  birthDate: string | null;
  nationality: string;
  address: string;
  photo: string | null;
  status: EmployeeStatus;
  hireDate: string;
  terminatedAt: string | null;
  probation?: EmployeeProbation;
  emergencyContact: { name: string; relation: string; phone: string };
  nationalId: string | null;
  nationalIdMasked: boolean;
  bank: { bankName: string; accountName: string; account: string | null };
  current: HistoryRow | null;
  history?: HistoryRow[];
}

export interface EmployeeProbation { endDate: string | null; status: 'none' | 'pending' | 'confirmed'; decidedAt: string | null; note: string }

export interface JobInput {
  jobTitle?: string;
  positionId?: string | null;
  departmentId?: string | null;
  managerId?: string | null;
  salary?: number | null;
  currency?: string;
  employmentType?: EmploymentType | null;
  workLocation?: string;
}

export interface EmployeeInput {
  fullName?: string;
  fullNameAr?: string;
  email?: string;
  phone?: string;
  gender?: 'male' | 'female' | null;
  birthDate?: string | null;
  nationality?: string;
  address?: string;
  nationalId?: string | null;
  emergencyContact?: { name: string; relation: string; phone: string };
  bank?: { bankName?: string; accountName?: string; account?: string | null };
  status?: 'active' | 'on_leave';
  hireDate?: string;
  probationEndDate?: string | null;
  job?: JobInput;
}

export interface ConversionPrefill {
  applicantId: string;
  contractId: string | null;
  offerId: string | null;
  fullName: string;
  email: string;
  phone: string;
  gender: 'male' | 'female' | null;
  birthDate: string | null;
  address: string;
  hireDate: string;
  probationEndDate?: string | null;
  hired: boolean;
  existingEmployeeId: string | null;
  job: JobInput & { salaryHidden?: boolean };
}

export interface AuditEntry {
  _id: string;
  entity: string;
  action: string;
  actorName: string;
  at: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface Position {
  _id: string;
  departmentId: string | null;
  title: { en: string; ar: string };
  grade: string;
  headcountMin: number;
  headcountBudget: number;
  reportsToPositionId: string | null;
  filled: number;
  vacancies: number;
  overBudget: number;
  understaffed: number;
  /** null when the user can't see salaries. Monthly, major units. */
  payRange: PayRange | null;
  /** Basis points of the hourly rate (13500 = 135%); null = not paid. */
  overtime: OvertimeRates;
}

export interface PayRange { min: number | null; max: number | null; currency: string }
export interface OvertimeRates { weekdayBp: number | null; restDayBp: number | null; holidayBp: number | null }

// A position that existing job ads would become (Org structure → Positions → From job ads).
export interface PositionFromJobs {
  key: string;
  title: { en: string; ar: string };
  departmentId: string | null;
  existingPositionId: string | null;
  headcount: number;
  jobIds: string[];
  jobs: Array<{ _id: string; jobCode: string; isActive: boolean }>;
}

export interface PositionInput {
  title?: { en: string; ar: string };
  departmentId?: string | null;
  grade?: string;
  headcountMin?: number;
  headcountBudget?: number;
  reportsToPositionId?: string | null;
  payRange?: PayRange;
  overtime?: OvertimeRates;
}

export interface OrgNode {
  _id: string;
  fullName: string;
  fullNameAr: string;
  photo: string | null;
  status: EmployeeStatus;
  employeeNo: number | null;
  jobTitle: string;
  positionId: string | null;
  departmentId: string | null;
  managerId: string | null;
  children: OrgNode[];
}

export interface OrgChart {
  tree: OrgNode[];
  positions: Position[];
  departments: Array<{ _id: string; name: { en?: string; ar?: string }; managerUserId: string | null }>;
  total: number;
}

// ---------- leave ----------
export type Bilingual = { en: string; ar: string };

export interface LeaveType {
  _id: string;
  code: 'annual' | 'sick' | 'casual' | 'unpaid' | 'maternity' | 'permission' | 'custom';
  name: Bilingual;
  paid: boolean;
  requiresAttachment: boolean;
  allowNegative: boolean;
  halfDayAllowed: boolean;
  /** 'hours': a short permission inside one working day, limited per month. */
  unit?: 'days' | 'hours';
  hoursPerMonth?: number | null;
  timesPerMonth?: number | null;
  maxHoursPerRequest?: number | null;
  accrual: { method: 'annual_grant' | 'monthly' | 'none'; daysPerYear: number };
  carryOverCap: number | null;
  confirmed: boolean;
  active: boolean;
  order: number;
}

export interface Holiday {
  _id?: string;
  date: string;
  name: Bilingual;
}

export interface LeaveSetup {
  types: LeaveType[];
  calendar: { weekendDays: number[]; holidays: Holiday[]; policyStart: string | null; holidaysConfirmed: boolean };
}

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest {
  _id: string;
  employeeId: string;
  employee?: { fullName: string; fullNameAr: string } | null;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  halfDay: 'am' | 'pm' | null;
  days: number;
  unit?: 'days' | 'hours';
  startTime?: string | null;
  endTime?: string | null;
  hours?: number;
  reason: string;
  attachment: { url: string; name: string } | null;
  status: LeaveStatus;
  step: 'manager' | 'hr' | null;
  approvals: Array<{ step: 'manager' | 'hr'; decision: 'approved' | 'rejected' | 'skipped'; byName: string; note: string; at: string }>;
  createdAt: string;
  canAct?: boolean;
  canCancel?: boolean;
}

export interface LeaveRequestInput {
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate?: string;
  halfDay?: 'am' | 'pm' | null;
  startTime?: string | null;
  endTime?: string | null;
  /** HR recording someone else's leave: approve it as it is saved. */
  approveNow?: boolean;
  reason?: string;
  attachment?: { url: string; name: string } | null;
}

export interface LeaveBalance {
  leaveTypeId: string;
  tracked: boolean;
  balance: number;
  pending: number;
  available: number;
  unit?: 'hours';
  hoursUsed?: number;
  timesUsed?: number;
  hoursPerMonth?: number | null;
  timesPerMonth?: number | null;
}

export interface LedgerRow {
  _id: string;
  leaveTypeId: string;
  delta: number;
  reason: 'accrual' | 'carry_over' | 'request' | 'cancel' | 'adjustment' | 'settlement';
  effectiveDate: string;
  refRequestId: string | null;
  note: string;
}

export interface TeamCalendar {
  from: string;
  to: string;
  weekendDays: number[];
  holidays: Holiday[];
  leave: Array<{ _id: string; employeeId: string; employee: { fullName: string; fullNameAr: string } | null; leaveTypeId: string; startDate: string; endDate: string; halfDay: 'am' | 'pm' | null; dayList: string[] }>;
}

// ---------- attendance ----------
export interface Shift {
  _id: string;
  name: Bilingual;
  start: string;
  end: string;
  graceMinutes: number;
  weeklyOffDays: number[];
}

export interface WorkLocation {
  _id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  radiusMeters: number;
  requireLocation: boolean;
  /** Phone/web check-ins only from these internet addresses (office Wi-Fi). */
  requireNetwork?: boolean;
  allowedNetworks?: string[];
}

export interface CheckinException {
  _id: string;
  employeeId: string | null;
  employee: { fullName: string; fullNameAr: string } | null;
  date: string;
  reason: string;
  createdByName: string;
}

export type DayStatus = 'present' | 'absent' | 'leave' | 'half_leave' | 'holiday' | 'off' | 'unscheduled' | 'upcoming';

export interface AttendanceDay {
  date?: string;
  status: DayStatus;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  firstIn: string | null;
  lastOut: string | null;
  missingOut: boolean;
  workedMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
}

export interface BoardRow {
  employeeId: string;
  fullName: string;
  fullNameAr: string;
  departmentId: string | null;
  jobTitle: string;
  day: AttendanceDay | null;
}

export interface Punch {
  _id: string;
  type: 'in' | 'out' | 'void';
  timestamp: string;
  source: 'mobile' | 'web' | 'import' | 'correction';
  reason?: string;
  voidsPunchId?: string | null;
}

export interface Correction {
  _id: string;
  employeeId: string;
  employee: { fullName: string; fullNameAr: string } | null;
  kind: 'add' | 'void';
  type: 'in' | 'out' | null;
  timestamp: string | null;
  punchId: string | null;
  // For a cancel request: the punch it cancels.
  voidedPunch?: { type: 'in' | 'out'; timestamp: string } | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  canDecide: boolean;
  decidedAt?: string | null;
  decidedByName?: string | null;
}

export interface ShiftRotation {
  _id: string;
  name: Bilingual;
  /** The cycle: a shift id per day, null = day off. */
  days: Array<string | null>;
}

export interface ScheduleDay {
  date: string;
  shiftId: string | null;
  off: boolean;
  holiday: boolean;
  start: string | null;
  end: string | null;
  source: 'override' | 'rotation' | 'shift' | 'none';
  overrideId: string | null;
}

export interface Assignment {
  _id: string;
  shiftId: string | null;
  rotationId?: string | null;
  rotationStart?: string | null;
  workLocationId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

// ---------- payroll (amounts in piasters) ----------
export type RunStatus = 'draft' | 'reviewed' | 'approved' | 'paid' | 'locked';

export interface PayrollSettingsRow {
  _id: string;
  effectiveFrom: string;
  insurance: { employeeRateBp: number; employerRateBp: number; minInsurable: number; maxInsurable: number };
  tax: { personalExemption: number; brackets: Array<{ upTo: number | null; rateBp: number }>; highIncomeTiers?: Array<{ above: number; startAt: number }> };
  minimumWage?: number | null;
  dailyRateDivisor: number;
  hoursPerDay?: number;
  confirmed: boolean;
  note: string;
}

export interface SalaryComponent {
  _id: string;
  code: string;
  name: Bilingual;
  kind: 'earning' | 'deduction';
  taxable: boolean;
  insurable: boolean;
  order: number;
  active: boolean;
}

export interface RunTotals { count: number; gross: number; net: number; siEmployee: number; siEmployer: number; tax: number; deductions: number }

export interface PayrollRun {
  _id: string;
  month: string;
  status: RunStatus;
  totals: RunTotals;
  settings: { confirmed: boolean; effectiveFrom: string };
  history: Array<{ status: RunStatus; byName: string; at: string }>;
  computedAt: string | null;
  skipped?: Array<{ employeeId: string; reason: string }>;
}

export interface PayslipEmployee { fullName: string; fullNameAr: string; employeeNo: number | null; jobTitle: string; departmentId: string | null; bankName: string; accountLast4: string | null }

export interface PayslipRow {
  _id: string;
  employeeId: string;
  employee: PayslipEmployee;
  days: { inMonth: number; employed: number; unpaidLeave: number; absent: number };
  gross: number;
  siEmployee: number;
  siEmployer: number;
  incomeTax: number;
  otherDeductions: number;
  net: number;
  belowMinimumWage?: boolean;
  previous: { gross: number; net: number } | null;
}

export interface PayslipLine { code: string; name: { en?: string; ar?: string }; kind: 'earning' | 'absence' | 'statutory' | 'deduction' | 'employer'; amount: number; note?: string }

export interface Payslip {
  _id: string;
  runId: string;
  month: string;
  status?: RunStatus;
  employeeId: string;
  employee: PayslipEmployee;
  days: { inMonth: number; employed: number; unpaidLeave: number; absent: number };
  lines: PayslipLine[];
  gross: number;
  insurableWage: number;
  siEmployee: number;
  siEmployer: number;
  taxableAnnual: number;
  incomeTax: number;
  otherDeductions: number;
  totalDeductions: number;
  net: number;
  currency: string;
  previous?: Payslip | null;
}

export interface PayrollAdjustment {
  _id: string;
  employeeId: string;
  employee: { fullName: string; fullNameAr: string } | null;
  month: string;
  name: Bilingual;
  kind: 'earning' | 'deduction';
  amount: number;
  taxable: boolean;
  insurable: boolean;
  reason: string;
  applied: boolean;
}

export interface CompensationRow { _id: string; effectiveFrom: string; effectiveTo: string | null; lines: Array<{ componentId: string; amount: number }>; note: string }

// ---------- onboarding ----------
export type OwnerRole = 'hr' | 'manager' | 'it' | 'employee';
export interface OnbFormField { key: string; label: Bilingual; type: 'text' | 'date' | 'number'; required: boolean }
export interface OnbTemplateTask { _id?: string; title: Bilingual; description?: Bilingual; ownerRole: OwnerRole; dueOffsetDays: number; requiresDocument: boolean; required: boolean; form: OnbFormField[] }
export interface OnbTemplate { _id: string; name: Bilingual; departmentId: string | null; positionId: string | null; active: boolean; tasks: OnbTemplateTask[] }
export interface OnbTask {
  _id: string;
  employeeId: string;
  title: Bilingual;
  description: Bilingual;
  ownerRole: OwnerRole;
  dueDate: string;
  requiresDocument: boolean;
  required: boolean;
  form: OnbFormField[];
  status: 'pending' | 'done' | 'skipped';
  completedAt: string | null;
  completedByName: string;
  document: { url?: string | null; name: string; documentId?: string | null } | null;
  answers: Record<string, string | number> | null;
  note: string;
  canComplete?: boolean;
}
export interface OnbBoardRow { employeeId: string; fullName: string; fullNameAr: string; hireDate: string; jobTitle: string; departmentId: string | null; status: string; total: number; done: number; overdue: number; completedAt?: string | null; completedByName?: string }

// ---------- employee documents ----------
// A key from the company's document types (Company settings > Documents).
export type DocumentType = string;
export const DOCUMENT_TYPES: DocumentType[] = ['national_id', 'passport', 'contract', 'certificate', 'military', 'criminal_record', 'medical', 'photo', 'other'];
export interface DocumentTypeDef { key: string; label: Bilingual; active: boolean }
export interface CompanyDocRow extends EmployeeDoc { employee: { fullName: string; fullNameAr: string; employeeNo: number | null; status: string } | null; departmentId: string | null }
export interface EmployeeDoc {
  _id: string;
  kind: 'file' | 'contract';
  contractId?: string;
  method?: 'esign' | 'upload' | null;
  signedAt?: string;
  employeeId: string;
  type: DocumentType;
  title: string;
  fileName: string;
  mimeType: string;
  size: number;
  issueDate?: string | null;
  expiryDate?: string | null;
  visibility: 'employee' | 'hr';
  source: string;
  createdAt?: string;
}

// ---------- self-service ----------
export interface SelfLeave {
  types: Array<{ _id: string; name: Bilingual; requiresAttachment: boolean; halfDayAllowed: boolean; tracked: boolean; unit?: 'days' | 'hours'; hoursPerMonth?: number | null; timesPerMonth?: number | null; maxHoursPerRequest?: number | null }>;
  balances: Array<{ leaveTypeId: string; balance: number; pending: number; available: number }>;
  requests: Array<{ _id: string; leaveTypeId: string; startDate: string; endDate: string; halfDay: 'am' | 'pm' | null; days: number; unit?: 'days' | 'hours'; startTime?: string | null; endTime?: string | null; hours?: number; reason: string; status: LeaveStatus; step: 'manager' | 'hr' | null; canCancel: boolean }>;
}
export interface SelfRequest {
  _id: string;
  employeeId: string;
  employee?: { fullName: string; fullNameAr: string } | null;
  kind: 'letter' | 'data_change';
  letterType: string | null;
  purpose: string;
  changes: Record<string, string | null>;
  status: 'pending' | 'approved' | 'rejected' | 'done';
  note: string;
  decidedByName?: string;
  createdAt: string;
}
export interface MyToday {
  employeeId: string;
  shift: { name: Bilingual; start: string; end: string } | null;
  location: { name: string; requireLocation: boolean; radiusMeters: number } | null;
  punches: Array<{ _id: string; type: 'in' | 'out'; timestamp: string; source: string }>;
  next: 'in' | 'out';
  summary: { status: string; lateMinutes: number; workedMinutes: number; overtimeMinutes: number } | null;
}

// ---------- performance ----------
export interface ReviewQuestion { _id?: string; text: Bilingual; type: 'rating' | 'text'; weight: number }
export interface ReviewSection { _id?: string; title: Bilingual; questions: ReviewQuestion[] }
export interface ReviewTemplate { _id: string; name: Bilingual; scaleMax: number; sections: ReviewSection[] }
export interface CycleStats { total: number; selfDone: number; managerDone: number; bothDone: number; noReviewer: number }
export interface ReviewCycle { _id: string; name: string; periodStart: string; periodEnd: string; templateId: string; status: 'draft' | 'active' | 'shared' | 'closed'; launchedAt: string | null; stats?: CycleStats }
export interface ReviewAnswer { questionId: string; rating: number | null; text: string }
export interface Review {
  _id: string;
  cycleId: string;
  cycleName?: string;
  cycleStatus?: ReviewCycle['status'];
  employeeId: string;
  employee: { fullName: string; fullNameAr: string } | null;
  reviewer: { fullName: string; fullNameAr: string } | null;
  reviewerMissing?: 'no_manager' | 'no_login' | null;
  template: { scaleMax: number; sections: ReviewSection[] };
  selfAnswers: ReviewAnswer[];
  managerAnswers: ReviewAnswer[];
  selfSubmittedAt: string | null;
  managerSubmittedAt: string | null;
  score: number | null;
  selfScore: number | null;
  calibratedScore: number | null;
  calibrationNote: string;
  role: 'employee' | 'manager' | 'hr';
  /** HR list only: how many peers were asked / answered. */
  peers?: { asked: number; submitted: number };
  peerFeedback?: {
    summary: PeerSummary | null;
    /** HR only: who was asked (never who said what). */
    peers?: Array<{ _id: string; peerEmployeeId: string; peer: { fullName: string; fullNameAr: string } | null; submitted: boolean; noLogin: boolean }>;
  };
}
export interface PeerSummary {
  asked: number;
  submitted: number;
  /** false below 2 answers, so nobody can tell who answered what. */
  shown: boolean;
  questions: Record<string, { average: number | null; count: number; comments: string[] }>;
  score: number | null;
}
export interface PeerRequest {
  _id: string;
  reviewId: string;
  cycleName: string;
  cycleStatus: ReviewCycle['status'];
  employee: { fullName: string; fullNameAr: string } | null;
  template: { scaleMax: number; sections: ReviewSection[] } | null;
  answers: ReviewAnswer[];
  submittedAt: string | null;
}
export interface Goal { _id: string; employeeId: string; cycleId: string | null; title: string; description: string; weight: number; progress: number; dueDate: string | null; status: 'open' | 'done' | 'dropped' }

// ---------- assets and offboarding ----------
export type AssetType = 'laptop' | 'phone' | 'sim' | 'card' | 'vehicle' | 'tool' | 'other';
export const ASSET_TYPES: AssetType[] = ['laptop', 'phone', 'sim', 'card', 'vehicle', 'tool', 'other'];
export interface Asset {
  _id: string;
  type: AssetType;
  name: string;
  serial: string;
  status: 'available' | 'assigned' | 'repair' | 'retired';
  notes: string;
  purchase: { date: string | null; cost: number | null; vendor: string };
  holder: { assignmentId: string; employeeId: string; fullName: string; fullNameAr: string; since: string } | null;
}
export interface AssetAssignment {
  _id: string;
  assetId: string;
  asset: { type: AssetType; name: string; serial: string } | null;
  assignedAt: string;
  returnedAt: string | null;
  conditionOut: string;
  conditionIn: string;
  acknowledgedAt: string | null;
}
export interface OffboardingItem { key: string; title: Bilingual; done: boolean; doneAt: string | null; doneBy: string; note: string }
export interface OffboardingCase {
  _id: string;
  employeeId: string;
  employee?: { fullName: string; fullNameAr: string } | null;
  kind: 'resignation' | 'termination';
  reason: string;
  /** One of the company's leaving reasons ('' = not picked). */
  leavingReason?: string;
  /** Would the company hire them again? null = not decided. */
  rehireEligible?: boolean | null;
  noticeDays: number;
  noticeDate: string;
  lastWorkingDay: string;
  status: 'open' | 'completed' | 'cancelled';
  executedAt: string | null;
  checklist: OffboardingItem[];
  exitInterview: { done: boolean; notes: string };
  assetOverride: { reason: string; at: string } | null;
  completedAt: string | null;
  reopenedAt: string | null;
  reopenReason: string;
  openAssets?: number;
  blockers?: Array<{ key: string; openAssets?: number }>;
  settlement?: { month?: string; inMonth?: number; worked?: number; proratedPay?: number; leaveDays: number; leaveAmount?: number; total?: number; hidden?: boolean };
  done?: number;
  total?: number;
}

// ---------- HR analytics (Reports) ----------
export interface AnalyticsFilters { from?: string; to?: string; departmentId?: string }
interface AnalyticsBase { from: string; to: string; cachedAt: string }
export interface WorkforceAnalytics extends AnalyticsBase {
  series: Array<{ month: string; headcount: number; hires: number; exits: number }>;
  turnover: { exits: number; hires: number; avgHeadcount: number; ratePercent: number };
  tenure: Array<{ band: 'lt1' | '1to2' | '2to5' | '5to10' | '10plus'; count: number }>;
  headcountNow: number;
  byDepartment: Array<{ departmentId: string | null; count: number }>;
}
export interface AttendanceAnalytics extends AnalyticsBase {
  byDepartment: Array<{ departmentId: string | null; present: number; absent: number; leave: number; lateDays: number; lateMinutes: number; absenceRate: number; lateRate: number; avgLateMinutes: number }>;
  byMonth: Array<{ month: string; present: number; absent: number; lateDays: number; absenceRate: number }>;
}
// The people behind one bar of a chart.
export interface DrillQuery { kind: 'tenure' | 'headcount' | 'hires' | 'exits' | 'absence' | 'payroll'; key?: string; dep?: string }
export interface DrillRow {
  employeeId: string; fullName: string; fullNameAr: string; employeeNo: number | null; status: string; hireDate: string | null;
  departmentId: string | null; departmentName: { en?: string; ar?: string } | null; at: string | null; value: number | null;
}
export interface PayrollAnalytics extends AnalyticsBase {
  rows: Array<{ month: string; departmentId: string | null; departmentName?: { en?: string; ar?: string } | null; employees: number; gross: number; net: number; employerInsurance: number; employerCost: number }>;
}
export interface LiabilityAnalytics extends AnalyticsBase {
  asOf: string;
  amountsHidden: boolean;
  rows: Array<{ departmentId: string | null; employees: number; days: number; amount: number | null }>;
}

// ─── Job descriptions (numbered versions of a position's JD) ─────────────────
export type Bi = { en: string; ar: string };
export type JdState = 'draft' | 'published' | 'superseded';
export interface JdDuty extends Bi {
  timeShare: number | null;
  essential: boolean;
}
export type JdBuiltInSection = 'summary' | 'duties' | 'qualifications' | 'competencies' | 'supervisory' | 'workingConditions' | 'kpis';
export const JD_BUILT_IN_SECTIONS: JdBuiltInSection[] = ['summary', 'duties', 'qualifications', 'competencies', 'supervisory', 'workingConditions', 'kpis'];
/** One shown section: a built-in key or a custom "c_..." key, with an optional heading of its own. */
export interface JdSection { key: string; title: Bi }
export interface JdCustomSection { key: string; title: Bi; kind: 'text' | 'list'; text: Bi; items: Bi[] }
export interface JdContent {
  /** Which sections show, in order. Empty = the built-in ones in their default order. */
  layout?: JdSection[];
  customSections?: JdCustomSection[];
  summary: Bi;
  duties: JdDuty[];
  qualifications: { education: Bi[]; experience: Bi[]; skills: Bi[]; certifications: Bi[] };
  competencies: Bi[];
  supervisory: Bi;
  workingConditions: Bi;
  kpis: Bi[];
}
export interface JdPositionFacts {
  title: Bi;
  department: Bi;
  reportsTo: Bi;
  grade: string;
}
export interface JobDescription extends JdContent {
  _id: string;
  companyId: string;
  positionId: string;
  version: number;
  state: JdState;
  positionSnapshot: JdPositionFacts;
  starterKey: string | null;
  basedOnVersion: number | null;
  publishedAt: string | null;
  publishedBy: string | null;
  supersededAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  usedByOffers?: number;
}
export interface JdStarter {
  key: string;
  category: string;
  title: Bi;
  summary: Bi;
}
export interface JdVersionList {
  position: JdPositionFacts & { _id: string };
  versions: JobDescription[];
}
export type JdDraftSource =
  | { from: 'blank' }
  | { from: 'starter'; starterKey: string }
  | { from: 'template'; templateId: string }
  | { from: 'version'; versionId: string };
// A company's own reusable JD template (Org structure → JD templates).
export interface JdTemplate {
  _id: string;
  name: Bi;
  category: string;
  content: JdContent;
  updatedAt: string;
}
export type JdTemplateInput = { name: Bi; category?: string; content?: JdContent; fromVersionId?: string };
// An item of the company's offboarding checklist.
export interface ChecklistTemplateItem { key: string; title: Bilingual }
