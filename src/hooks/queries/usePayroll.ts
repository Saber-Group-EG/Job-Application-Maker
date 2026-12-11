import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { SalaryComponent } from '../../types/hr';

export const payKeys = {
  all: ['hr', 'payroll'] as const,
  setup: (c: string | null) => [...payKeys.all, 'setup', c] as const,
  runs: (c: string | null) => [...payKeys.all, 'runs', c] as const,
  run: (c: string | null, id: string) => [...payKeys.all, 'run', c, id] as const,
  payslip: (c: string | null, id: string) => [...payKeys.all, 'payslip', c, id] as const,
  adjustments: (c: string | null, m?: string) => [...payKeys.all, 'adjustments', c, m ?? null] as const,
  compensation: (c: string | null, e: string) => [...payKeys.all, 'compensation', c, e] as const,
};

export const usePayrollSetup = (c: string | null, enabled = true) => useQuery({ queryKey: payKeys.setup(c), queryFn: () => hrService.payrollSetup(c!), enabled: enabled && !!c });
export const useRuns = (c: string | null) => useQuery({ queryKey: payKeys.runs(c), queryFn: () => hrService.runs(c!), enabled: !!c });
export const useRun = (c: string | null, id: string) => useQuery({ queryKey: payKeys.run(c, id), queryFn: () => hrService.run(c!, id), enabled: !!c && !!id });
export const usePayslip = (c: string | null, id: string | null) => useQuery({ queryKey: payKeys.payslip(c, id || ''), queryFn: () => hrService.payslip(c!, id!), enabled: !!c && !!id });
export const useAdjustments = (c: string | null, m?: string) => useQuery({ queryKey: payKeys.adjustments(c, m), queryFn: () => hrService.adjustments(c!, m), enabled: !!c });
export const useCompensation = (c: string | null, e: string, enabled = true) =>
  useQuery({ queryKey: payKeys.compensation(c, e), queryFn: () => hrService.compensation(c!, e), enabled: enabled && !!c && !!e });

// Payroll changes also reload the other open tabs (settings are edited in
// Payroll and in Company settings).
const useM = <V, R>(fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: payKeys.all }), meta: { syncTabs: [payKeys.all] } });
};

export const useCreateRun = (c: string | null) => useM((month: string) => hrService.createRun(c!, month));
export const useRecomputeRun = (c: string | null) => useM((id: string) => hrService.recomputeRun(c!, id));
export const useSetRunStatus = (c: string | null) => useM(({ id, status }: { id: string; status: string }) => hrService.setRunStatus(c!, id, status));
export const useDeleteRun = (c: string | null) => useM((id: string) => hrService.deleteRun(c!, id));
export const useSavePayrollSettings = (c: string | null) => useM((body: unknown) => hrService.savePayrollSettings(c!, body));
export const useSaveComponent = (c: string | null) => useM(({ id, body }: { id?: string; body: Partial<SalaryComponent> }) => hrService.saveComponent(c!, id, body));
export const useCreateAdjustment = (c: string | null) => useM((body: unknown) => hrService.createAdjustment(c!, body));
export const useDeleteAdjustment = (c: string | null) => useM((id: string) => hrService.deleteAdjustment(c!, id));
export const useSetCompensation = (c: string | null) =>
  useM((body: { employeeId: string; effectiveFrom: string; lines: Array<{ componentId: string; amount: number }>; note?: string }) => hrService.setCompensation(c!, body));
