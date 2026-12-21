import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { hrService, type EmployeeListParams } from '../../services/hrService';
import type { EmployeeInput, JobInput } from '../../types/hr';

export const employeeKeys = {
  all: ['hr', 'employees'] as const,
  list: (companyId: string | null, params: EmployeeListParams) => [...employeeKeys.all, 'list', companyId, params] as const,
  detail: (companyId: string | null, id: string) => [...employeeKeys.all, 'detail', companyId, id] as const,
  audit: (companyId: string | null, id: string) => [...employeeKeys.all, 'audit', companyId, id] as const,
  byApplicant: (companyId: string | null, applicantId: string) => [...employeeKeys.all, 'byApplicant', companyId, applicantId] as const,
  prefill: (companyId: string | null, applicantId: string) => [...employeeKeys.all, 'prefill', companyId, applicantId] as const,
};

export function useEmployees(companyId: string | null, params: EmployeeListParams) {
  return useQuery({
    queryKey: employeeKeys.list(companyId, params),
    queryFn: () => hrService.listEmployees(companyId!, params),
    enabled: !!companyId,
    placeholderData: keepPreviousData,
  });
}

export function useEmployee(companyId: string | null, id: string) {
  return useQuery({
    queryKey: employeeKeys.detail(companyId, id),
    queryFn: () => hrService.getEmployee(companyId!, id),
    enabled: !!companyId && !!id,
  });
}

export function useEmployeeAudit(companyId: string | null, id: string, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.audit(companyId, id),
    queryFn: () => hrService.employeeAudit(companyId!, id),
    enabled: enabled && !!companyId && !!id,
  });
}

export function useEmployeeByApplicant(companyId: string | null, applicantId: string, enabled = true) {
  return useQuery({
    queryKey: employeeKeys.byApplicant(companyId, applicantId),
    queryFn: () => hrService.employeeByApplicant(companyId!, applicantId),
    enabled: enabled && !!companyId && !!applicantId,
    retry: false,
  });
}

export function useConversionPrefill(companyId: string | null, applicantId: string, enabled: boolean) {
  return useQuery({
    queryKey: employeeKeys.prefill(companyId, applicantId),
    queryFn: () => hrService.conversionPrefill(companyId!, applicantId),
    enabled: enabled && !!companyId && !!applicantId,
    retry: false,
  });
}

const useInvalidate = () => {
  const qc = useQueryClient();
  // The org chart, boards and charts show the same people (manager, title,
  // department), so they refresh too: no page reload needed after a change.
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: employeeKeys.all }),
      qc.invalidateQueries({ queryKey: ['hr', 'org'] }),
      qc.invalidateQueries({ queryKey: ['hr', 'analytics'] }),
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'board'] }),
    ]);
};

export function useCreateEmployee(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: EmployeeInput) => hrService.createEmployee(companyId!, body), onSuccess: invalidate });
}

export function useUpdateEmployee(companyId: string | null, id: string) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: EmployeeInput) => hrService.updateEmployee(companyId!, id, body), onSuccess: invalidate });
}

export function useDeleteEmployee(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => hrService.deleteEmployee(companyId!, id), onSuccess: invalidate });
}

export function useAddHistoryChange(companyId: string | null, id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: JobInput & { effectiveFrom: string; reason?: string }) => hrService.addHistoryChange(companyId!, id, body),
    onSuccess: invalidate,
  });
}

export function useDecideProbation(companyId: string | null, id: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { action: 'confirm' | 'extend' | 'clear'; endDate?: string; note?: string }) => hrService.decideProbation(companyId!, id, body),
    onSuccess: invalidate,
  });
}

export function useConvertApplicant(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: EmployeeInput & { applicantId: string }) => hrService.convertApplicant(companyId!, body),
    onSuccess: invalidate,
  });
}
