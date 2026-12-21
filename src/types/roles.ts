// types/roles.ts

export interface Permission {
  _id: string;
  name: string;
  description?: string;
  actions?: string[];
  createdAt?: string;
  __v?: number;
}

export interface Role {
  _id: string;
  name: string;
  description: string;
  // Ids, or entries whose permission is an id or (when populated) a document.
  permissions?: Array<string | { permission: string | { _id: string; name?: string }; access?: string[] }>;
  isSystemRole?: boolean;
  singleCompany?: boolean;
  // null = shared role (only a Super Admin changes it); set = a company's own role.
  companyId?: string | { _id: string; name?: string } | null;
  // Interviewer-style: only the applicants this user interviews.
  assignedApplicantsOnly?: boolean;
  permissionsCount?: number;
  usersCount?: number;
  createdAt?: string;
  __v?: number;
}

export interface CreateRoleRequest {
  name: string;
  description: string;
  permissions: {
    permission: string;
    access: string[];
  }[];
  isSystemRole?: boolean;
  singleCompany?: boolean;
  companyId?: string | null;
  assignedApplicantsOnly?: boolean;
}

export interface UpdateRoleRequest {
  name?: string;
  description?: string;
  permissions?: {
    permission: string;
    access: string[];
  }[];
  isSystemRole?: boolean;
  singleCompany?: boolean;
  assignedApplicantsOnly?: boolean;
}

export interface PermissionsResponse {
  success: boolean;
  data: Permission[];
}

export interface RolesResponse {
  success: boolean;
  data: Role[];
}

export interface CreateRoleResponse {
  success: boolean;
  message: string;
  data: Role;
}