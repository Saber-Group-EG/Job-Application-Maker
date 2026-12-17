// Shared roles (no company) are kept by the platform team: only a Super
// Admin changes them. A company's own role is changed by that company's
// people with Role Management.
import type { Role } from '../../../types/roles';

type AuthUser = { roleId?: { name?: string } | null; companies?: Array<{ companyId: string | { _id: string; name?: string } }> } | null | undefined;

export const isSuperAdminUser = (user: AuthUser) => String(user?.roleId?.name || '').toLowerCase() === 'super admin';

export const roleCompanyId = (role: Pick<Role, 'companyId'>) =>
  !role.companyId ? null : typeof role.companyId === 'string' ? role.companyId : role.companyId._id;

export const roleCompanyName = (role: Pick<Role, 'companyId'>) =>
  role.companyId && typeof role.companyId === 'object' ? role.companyId.name || '' : '';

export const canChangeRole = (role: Role, user: AuthUser) =>
  isSuperAdminUser(user) || (Boolean(roleCompanyId(role)) && !role.isSystemRole);

export const userCompanies = (user: AuthUser) =>
  (user?.companies || [])
    .map((c) => (typeof c.companyId === 'string' ? { _id: c.companyId, name: '' } : { _id: c.companyId?._id, name: c.companyId?.name || '' }))
    .filter((c): c is { _id: string; name: string } => Boolean(c._id));
