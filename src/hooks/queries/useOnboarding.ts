import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { OnbTask, OnbTemplate } from '../../types/hr';
import { employeeKeys } from './useEmployees';

export const onbKeys = {
  all: ['hr', 'onboarding'] as const,
  templates: (c: string | null) => [...onbKeys.all, 'templates', c] as const,
  board: (c: string | null, s: string) => [...onbKeys.all, 'board', c, s] as const,
  tasks: (c: string | null, e: string) => [...onbKeys.all, 'tasks', c, e] as const,
};

export const useOnbTemplates = (c: string | null) => useQuery({ queryKey: onbKeys.templates(c), queryFn: () => hrService.onbTemplates(c!), enabled: !!c });
export const useOnbBoard = (c: string | null, s: string) => useQuery({ queryKey: onbKeys.board(c, s), queryFn: () => hrService.onbBoard(c!, s), enabled: !!c });
export const useOnbTasks = (c: string | null, e: string) => useQuery({ queryKey: onbKeys.tasks(c, e), queryFn: () => hrService.onbTasks(c!, e), enabled: !!c && !!e });

const useM = <V, R>(fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: onbKeys.all }), qc.invalidateQueries({ queryKey: employeeKeys.all })]) });
};
export const useSaveOnbTemplate = (c: string | null) => useM(({ id, body }: { id?: string; body: Omit<OnbTemplate, '_id'> }) => hrService.saveOnbTemplate(c!, id, body));
export const useDeleteOnbTemplate = (c: string | null) => useM((id: string) => hrService.deleteOnbTemplate(c!, id));
export const useStartOnboarding = (c: string | null) => useM((employeeId: string) => hrService.startOnboarding(c!, employeeId));
export const useUpdateOnbTask = (c: string | null) =>
  useM(({ id, body }: { id: string; body: Partial<Pick<OnbTask, 'status' | 'answers' | 'document' | 'note'>> }) => hrService.updateOnbTask(c!, id, body));
