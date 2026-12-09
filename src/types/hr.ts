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
  emergencyContact: { name: string; relation: string; phone: string };
  nationalId: string | null;
  nationalIdMasked: boolean;
  bank: { bankName: string; accountName: string; account: string | null };
  current: HistoryRow | null;
  history?: HistoryRow[];
}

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
  headcountBudget: number;
  reportsToPositionId: string | null;
  filled: number;
  vacancies: number;
  overBudget: number;
}

export interface PositionInput {
  title?: { en: string; ar: string };
  departmentId?: string | null;
  grade?: string;
  headcountBudget?: number;
  reportsToPositionId?: string | null;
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
