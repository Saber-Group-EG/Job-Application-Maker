// hooks/queries/useDepartments.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { departmentsService } from "../../services/departmentsService";
import { useAuth } from "../../context/AuthContext";
import type {
  CreateDepartmentRequest,
  UpdateDepartmentRequest,
  Department,
} from "../../types/departments";
import { ApiError } from "../../services/companiesService";
import Swal from "../../utils/swal";
import { useLocale } from "../../context/LocaleContext";

// Query keys
export const departmentsKeys = {
  all: ["departments"] as const,
  lists: () => [...departmentsKeys.all, "list"] as const,
  list: (companyId?: string | string[]) =>
    [...departmentsKeys.lists(), { companyId }] as const,
  detail: (id: string) => [...departmentsKeys.all, "detail", id] as const,
};

// Helper to get user's company IDs from AuthContext
function getUserCompanyIds(user: any): string[] | undefined {
  const roleName = user?.roleId?.name?.toLowerCase?.();
  if (roleName === "admin" || roleName === "super admin") return undefined;

  const fromCompanies = user?.companies?.map((c: any) =>
    typeof c?.companyId === "string" ? c.companyId : c?.companyId?._id
  ).filter(Boolean) ?? [];

  const fromAssigned = user?.assignedcompanyId?.filter(Boolean) ?? [];
  const merged = [...new Set([...fromCompanies, ...fromAssigned])];
  return merged.length > 0 ? merged : undefined;
}

// Get all departments
export function useDepartments(companyId?: string | string[], options?: { enabled?: boolean }) {
  const { user } = useAuth();
  const userCompanyIds = getUserCompanyIds(user);
  const effectiveCompanyId = companyId ?? userCompanyIds;

  return useQuery({
    queryKey: departmentsKeys.list(effectiveCompanyId),
    queryFn: () => departmentsService.getAllDepartments(effectiveCompanyId as any),
    enabled: options?.enabled ?? true,
    staleTime: 5 * 60 * 1000,
  });
}

// Get department by ID
export function useDepartment(id: string, options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: departmentsKeys.detail(id),
    queryFn: () => departmentsService.getDepartmentById(id),
    enabled: options?.enabled ?? !!id,
    staleTime: 5 * 60 * 1000,
    initialData: () => {
      // Try to find from cached list
      const cached = queryClient.getQueryData<Department[]>(departmentsKeys.list());
      return cached?.find(d => d._id === id);
    },
  });
}

// Create department
export function useCreateDepartment() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: (data: CreateDepartmentRequest) =>
      departmentsService.createDepartment(data),
    onSuccess: (newDepartment) => {
      // Update the list cache
      queryClient.setQueryData<Department[]>(departmentsKeys.list(), (old) => {
        if (!old) return [newDepartment];
        return [...old.filter(d => !d._id?.startsWith('temp-')), newDepartment];
      });
      
      // Invalidate lists to ensure consistency
      queryClient.invalidateQueries({ queryKey: departmentsKeys.lists() });
      
      showSuccessToast(t('departmentCreated', 'common'), t);
    },
    onError: (error: ApiError) => {
      showErrorToast(error.message, t('departmentCreateFailed', 'common'), t);
    },
  });
}

// Update department
export function useUpdateDepartment() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateDepartmentRequest }) =>
      departmentsService.updateDepartment(id, data),
    onSuccess: (updatedDepartment, { id }) => {
      // Update the detail cache
      queryClient.setQueryData(departmentsKeys.detail(id), updatedDepartment);
      
      // Patch every cached list (they are keyed by company filter, so a
      // single list() key misses most of them), keeping populated fields the
      // update response may leave as bare ids, then refetch to be sure.
      queryClient.setQueriesData<Department[]>({ queryKey: departmentsKeys.lists() }, (old) =>
        old?.map(d => d._id === id ? { ...d, ...updatedDepartment, companyId: d.companyId } : d)
      );
      queryClient.invalidateQueries({ queryKey: departmentsKeys.all });

      showSuccessToast(t('departmentUpdated', 'common'), t);
    },
    onError: (error: ApiError) => {
      showErrorToast(error.message, t('departmentUpdateFailed', 'common'), t);
    },
  });
}

// Delete department
export function useDeleteDepartment() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: (id: string) => departmentsService.deleteDepartment(id),
    onSuccess: (_, id) => {
      // Remove from every cached list, then refetch them
      queryClient.setQueriesData<Department[]>({ queryKey: departmentsKeys.lists() }, (old) =>
        old?.filter(d => d._id !== id)
      );
      queryClient.invalidateQueries({ queryKey: departmentsKeys.lists() });

      // Remove detail cache
      queryClient.removeQueries({ queryKey: departmentsKeys.detail(id) });
      
      showSuccessToast(t('departmentDeleted', 'common'), t);
    },
    onError: (error: ApiError) => {
      showErrorToast(error.message, t('departmentDeleteFailed', 'common'), t);
    },
  });
}

// ===== Toast Helpers =====
function showSuccessToast(message: string, t: (key: string, ns?: string) => string) {
  Swal.fire({
    title: t('success', 'common'),
    text: message,
    icon: "success",
    timer: 1500,
    showConfirmButton: false,
  });
}

function showErrorToast(message: string, fallback: string, t: (key: string, ns?: string) => string) {
  Swal.fire({
    title: t('error', 'common'),
    text: message || fallback,
    icon: "error",
  });
}