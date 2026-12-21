import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import { jobOffersService } from '../../services/jobOffersService';
import type { Bi, JdContent, JdDraftSource, JdTemplateInput } from '../../types/hr';

export const jdKeys = {
  all: ['hr', 'jd'] as const,
  starters: (companyId: string | null) => [...jdKeys.all, 'starters', companyId] as const,
  versions: (companyId: string | null, positionId: string | null) => [...jdKeys.all, 'versions', companyId, positionId] as const,
  offerPositions: (companyId: string | null) => [...jdKeys.all, 'offer-positions', companyId] as const,
  templates: (companyId: string | null) => [...jdKeys.all, 'templates', companyId] as const,
  offerJd: (jdId: string | null) => [...jdKeys.all, 'offer-jd', jdId] as const,
};

export function useJdStarters(companyId: string | null) {
  return useQuery({ queryKey: jdKeys.starters(companyId), queryFn: () => hrService.jdStarters(companyId!), enabled: !!companyId, staleTime: 60 * 60 * 1000 });
}

export function useJdVersions(companyId: string | null, positionId: string | null) {
  return useQuery({
    queryKey: jdKeys.versions(companyId, positionId),
    queryFn: () => hrService.jdVersions(companyId!, positionId!),
    enabled: !!companyId && !!positionId,
  });
}

const useInvalidate = () => {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: jdKeys.all });
};

export function useJdCreateDraft(companyId: string | null, positionId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (body: JdDraftSource) => hrService.jdCreateDraft(companyId!, positionId!, body), onSuccess: invalidate });
}

export function useJdUpdateDraft(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: ({ id, body }: { id: string; body: Partial<JdContent> }) => hrService.jdUpdateDraft(companyId!, id, body), onSuccess: invalidate });
}

export function useJdDiscardDraft(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => hrService.jdDiscardDraft(companyId!, id), onSuccess: invalidate });
}

export function useJdPublish(companyId: string | null) {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => hrService.jdPublish(companyId!, id), onSuccess: invalidate });
}

// AI draft for a JD version: content only, nothing saved or invalidated.
export function useJdAiDraft(companyId: string | null) {
  return useMutation({
    mutationFn: ({ id, notes, current }: { id: string; notes?: string; current?: JdContent | null }) =>
      hrService.jdAiDraft(companyId!, id, { notes, current }),
  });
}

// AI content for a company template (no position): from its name and notes.
export function useJdTemplateAiDraft(companyId: string | null) {
  return useMutation({
    mutationFn: (body: { title: Bi; department?: string; notes?: string; current?: JdContent | null }) => hrService.jdTemplateAiDraft(companyId!, body),
  });
}

// For the offer form (Offer Management permission, no HR permission needed).
export function useOfferPositions(companyId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: jdKeys.offerPositions(companyId ?? null),
    queryFn: () => jobOffersService.listOfferPositions(companyId!),
    enabled: enabled && !!companyId,
    refetchOnWindowFocus: true,
  });
}

export function useOfferJobDescription(jdId: string | null | undefined) {
  return useQuery({
    queryKey: jdKeys.offerJd(jdId ?? null),
    queryFn: () => jobOffersService.getOfferJobDescription(jdId!),
    enabled: !!jdId,
    staleTime: 5 * 60 * 1000,
  });
}

// Company JD templates.
export function useJdTemplates(companyId: string | null) {
  return useQuery({ queryKey: jdKeys.templates(companyId), queryFn: () => hrService.jdTemplates(companyId!), enabled: !!companyId });
}

export function useSaveJdTemplate(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: JdTemplateInput }) =>
      id ? hrService.jdUpdateTemplate(companyId!, id, body) : hrService.jdCreateTemplate(companyId!, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: jdKeys.templates(companyId) }),
  });
}

export function useDeleteJdTemplate(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => hrService.jdDeleteTemplate(companyId!, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: jdKeys.templates(companyId) }),
  });
}
