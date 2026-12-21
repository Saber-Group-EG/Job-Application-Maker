import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applicantsService } from '../../services/applicantsService';

export interface BlacklistBadge { entryId: string; reason: string; at: string }
export interface BlacklistEntry {
  _id: string;
  fullName: string;
  email: string;
  phone: string;
  reason: string;
  applicantId: string | null;
  createdAt: string;
  createdByName: string;
}

const keys = {
  all: ['blacklist'] as const,
  applicant: (id: string) => ['blacklist', 'applicant', id] as const,
  list: (companyId: string) => ['blacklist', 'list', companyId] as const,
};

// Everything that shows the flag: the list, the applicant page and the table rows.
function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.all });
    qc.invalidateQueries({ queryKey: ['applicants'] });
  };
}

export function useApplicantBlacklist(applicantId?: string) {
  return useQuery({
    queryKey: keys.applicant(applicantId ?? ''),
    queryFn: () => applicantsService.request<{ blacklisted: BlacklistBadge | null }>('get', `/applicants/${applicantId}/blacklist`),
    enabled: Boolean(applicantId),
    staleTime: 30_000,
  });
}

export function useSetApplicantBlacklist(applicantId: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (v: { on: true; reason: string } | { on: false }) =>
      v.on
        ? applicantsService.request('post', `/applicants/${applicantId}/blacklist`, { reason: v.reason })
        : applicantsService.request('delete', `/applicants/${applicantId}/blacklist`),
    onSuccess: invalidate,
  });
}

export function useBlacklist(companyId?: string) {
  return useQuery({
    queryKey: keys.list(companyId ?? ''),
    queryFn: () => applicantsService.request<BlacklistEntry[]>('get', '/applicants/blacklist', undefined, { companyId }),
    enabled: Boolean(companyId),
  });
}

export function useAddBlacklistEntry() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (body: { companyId: string; fullName: string; email: string; phone: string; reason: string }) =>
      applicantsService.request('post', '/applicants/blacklist', body),
    onSuccess: invalidate,
  });
}

export function useDeleteBlacklistEntry() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (entryId: string) => applicantsService.request('delete', `/applicants/blacklist/${entryId}`),
    onSuccess: invalidate,
  });
}
