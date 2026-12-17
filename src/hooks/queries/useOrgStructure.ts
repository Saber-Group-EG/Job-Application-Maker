import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { PositionInput } from '../../types/hr';
import { employeeKeys } from './useEmployees';

export const orgKeys = {
  all: ['hr', 'org'] as const,
  positions: (companyId: string | null) => [...orgKeys.all, 'positions', companyId] as const,
  chart: (companyId: string | null, rootId?: string) => [...orgKeys.all, 'chart', companyId, rootId ?? null] as const,
};

export function usePositions(companyId: string | null, enabled = true) {
  // Refetched on focus: positions are often added in another tab (Org chart).
  return useQuery({ queryKey: orgKeys.positions(companyId), queryFn: () => hrService.listPositions(companyId!), enabled: enabled && !!companyId, refetchOnWindowFocus: true });
}

export function useOrgChart(companyId: string | null, rootId?: string) {
  return useQuery({ queryKey: orgKeys.chart(companyId, rootId), queryFn: () => hrService.orgChart(companyId!, rootId), enabled: !!companyId });
}

const useInvalidate = () => {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: orgKeys.all }), qc.invalidateQueries({ queryKey: employeeKeys.all })]);
};

export function useSavePosition(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: PositionInput }) =>
      id ? hrService.updatePosition(companyId!, id, body) : hrService.createPosition(companyId!, body),
    onSuccess: invalidate,
  });
}

export function useDeletePosition(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => hrService.deletePosition(companyId!, id), onSuccess: invalidate });
}

// Job ads with no HR position yet, grouped into the positions they would become.
export function usePositionsFromJobs(companyId: string | null, enabled = true) {
  return useQuery({
    queryKey: [...orgKeys.all, 'from-jobs', companyId] as const,
    queryFn: () => hrService.positionsFromJobsPreview(companyId!),
    enabled: enabled && !!companyId,
  });
}

export function useCreatePositionsFromJobs(companyId: string | null) {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (jobIds: string[]) => hrService.positionsFromJobsCreate(companyId!, jobIds),
    onSuccess: () => Promise.all([invalidate(), qc.invalidateQueries({ queryKey: ['jobPositions'] }), qc.invalidateQueries({ queryKey: ['hr', 'jd'] })]),
  });
}
