import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { Bilingual, ChecklistTemplateItem } from '../../types/hr';

const k = (...p: unknown[]) => ['hr', 'ao', ...p] as const;
export const useAssets = (c: string | null, status?: string) => useQuery({ queryKey: k('assets', c, status ?? null), queryFn: () => hrService.assets(c!, status), enabled: !!c, refetchOnWindowFocus: true, refetchOnMount: true });
export const useEmployeeAssets = (c: string | null, e: string) => useQuery({ queryKey: k('empAssets', c, e), queryFn: () => hrService.employeeAssets(c!, e), enabled: !!c && !!e, refetchOnWindowFocus: true, refetchOnMount: true });
export const useMyAssets = (c: string | null) => useQuery({ queryKey: k('myAssets', c), queryFn: () => hrService.myAssets(c!), enabled: !!c });
export const useOffboardings = (c: string | null, status?: string) => useQuery({ queryKey: k('offboardings', c, status ?? null), queryFn: () => hrService.offboardings(c!, status), enabled: !!c, refetchOnWindowFocus: true, refetchOnMount: true });
export const useEmployeeOffboarding = (c: string | null, e: string) => useQuery({ queryKey: k('empOff', c, e), queryFn: () => hrService.employeeOffboarding(c!, e), enabled: !!c && !!e, refetchOnWindowFocus: true, refetchOnMount: true });

export const useLeavingReasons = (c: string | null) => useQuery({ queryKey: k('leavingReasons', c), queryFn: () => hrService.leavingReasons(c!), enabled: !!c });

const useM = <V, R>(fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  // Assets and offboarding show in several places (the register, the
  // employee's tabs, the offboarding list): other open tabs reload too.
  return useMutation({ mutationFn: fn, meta: { syncTabs: [['hr', 'ao']] }, onSuccess: () => qc.invalidateQueries({ queryKey: ['hr'] }) });
};
export const useSaveAsset = (c: string | null) => useM(({ id, body }: { id?: string; body: Parameters<typeof hrService.saveAsset>[2] }) => hrService.saveAsset(c!, id, body));
export const useAssignAsset = (c: string | null) => useM((b: { assetId: string; employeeId: string; conditionOut?: string }) => hrService.assignAsset(c!, b));
export const useReturnAsset = (c: string | null) => useM(({ id, body }: { id: string; body: { conditionIn?: string; status?: 'available' | 'repair' } }) => hrService.returnAsset(c!, id, body));
export const useAcknowledgeAsset = (c: string | null) => useM((id: string) => hrService.acknowledgeAsset(c!, id));
export const useStartOffboarding = (c: string | null) => useM((b: Parameters<typeof hrService.startOffboarding>[1]) => hrService.startOffboarding(c!, b));
export const useUpdateOffboarding = (c: string | null) => useM(({ id, body }: { id: string; body: Record<string, unknown> }) => hrService.updateOffboarding(c!, id, body));
export const useOffboardingAction = (c: string | null) =>
  useM(({ id, action, reason }: { id: string; action: 'complete' | 'cancel' | 'reopen' | 'end-now'; reason?: string }) => hrService.offboardingAction(c!, id, action, reason));
export const useChecklistTemplate = (c: string | null) => useQuery({ queryKey: k('checklistTemplate', c), queryFn: () => hrService.checklistTemplate(c!), enabled: !!c });
export const useSaveChecklistTemplate = (c: string | null) => useM((items: ChecklistTemplateItem[]) => hrService.saveChecklistTemplate(c!, items));
export const useEditCaseChecklist = (c: string | null) =>
  useM(({ id, body }: { id: string; body: { add?: Bilingual[]; rename?: Array<{ key: string; title: Bilingual }>; remove?: string[] } }) => hrService.editCaseChecklist(c!, id, body));
export const useSaveLeavingReasons = (c: string | null) => useM((reasons: string[]) => hrService.saveLeavingReasons(c!, reasons));
