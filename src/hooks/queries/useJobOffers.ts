import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  jobOffersService,
  type CreateJobOfferPayload,
  type UpdateJobOfferPayload,
  type OfferStatus,
  ApiError,
  BulkCreateJobOfferPayload,
} from '../../services/jobOffersService';
import Swal from '../../utils/swal';
import { useLocale } from '../../context/LocaleContext';

// ===== Query Keys =====
export const jobOffersKeys = {
  all: ['jobOffers'] as const,
  lists: () => [...jobOffersKeys.all, 'list'] as const,
  list: (params?: object) => [...jobOffersKeys.lists(), params] as const,
  // Under lists() so every mutation that refreshes the lists refreshes these too.
  statusCounts: (params?: object) => [...jobOffersKeys.lists(), 'status-counts', params] as const,
  templates: (companyId?: string[] | string) =>
    [...jobOffersKeys.all, 'templates', companyId] as const,
  detail: (id: string) => [...jobOffersKeys.all, 'detail', id] as const,
};

// ===== Queries =====

export function useJobOfferTemplates(
  companyId?: string[] | string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: jobOffersKeys.templates(companyId),
    queryFn: () =>
      jobOffersService.listOffers({
        companyId,
        isTemplate: true,
        PageCount: 'all',
      }),
    enabled: (options?.enabled ?? true) && !!companyId,
    staleTime: 2 * 60 * 1000,
  });
}

// Per-status totals for the status tabs, in one request.
export function useJobOfferStatusCounts(
  params?: { companyId?: string[]; search?: string } & Record<string, unknown>,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: jobOffersKeys.statusCounts(params),
    queryFn: () => jobOffersService.getStatusCounts(params),
    enabled: options?.enabled ?? true,
    staleTime: 2 * 60 * 1000,
    placeholderData: keepPreviousData,
  });
}

export function useJobOffers(
  params?: {
    companyId?: string[];
    status?: OfferStatus;
    isTemplate?: boolean;
    PageCount?: 'all' | number;
    page?: number;
  },
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: jobOffersKeys.list(params),
    queryFn: () =>
      jobOffersService.listOffers({ ...params, isTemplate: false }),
    enabled: options?.enabled ?? true,
    staleTime: 2 * 60 * 1000,
    placeholderData: keepPreviousData,
  });
}

export function useJobOffer(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: jobOffersKeys.detail(id),
    queryFn: () => jobOffersService.getOffer(id),
    enabled: (options?.enabled ?? true) && !!id,
    staleTime: 2 * 60 * 1000,
  });
}

// ===== Mutations =====

export function useCreateJobOffer() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: (payload: CreateJobOfferPayload) =>
      jobOffersService.createOffer(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.all }); // ← covers both lists and templates
      showSuccess(t('offerCreated', 'common'), t);
    },
    onError: (err: ApiError) =>
      showError(err.message, t('offerCreateFailed', 'common'), t),
  });
}

export function useUpdateJobOffer() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateJobOfferPayload;
    }) => jobOffersService.updateOffer(id, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(jobOffersKeys.detail(updated._id), updated);
      // invalidate everything under ['jobOffers']
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.all });
      showSuccess(t('offerUpdated', 'common'), t);
    },
    onError: (err: ApiError) =>
      showError(err.message, t('offerUpdateFailed', 'common'), t),
  });
}

export function useUpdateOfferStatus() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: OfferStatus }) =>
      jobOffersService.updateOfferStatus(id, status),
    onSuccess: (updated) => {
      queryClient.setQueryData(jobOffersKeys.detail(updated._id), updated);
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.lists() });
      showSuccess(t('statusUpdated', 'common'), t);
    },
    onError: (err: ApiError) =>
      showError(err.message, t('statusUpdateFailed', 'common'), t),
  });
}

export function useCloneJobOffer() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: (id: string) => jobOffersService.cloneOffer(id),
    onSuccess: (cloned) => {
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.lists() });
      if (cloned.isTemplate) {
        queryClient.invalidateQueries({
          queryKey: jobOffersKeys.templates(
            typeof cloned.companyId === 'string'
              ? cloned.companyId
              : cloned.companyId._id
          ),
        });
      }
      showSuccess(t('offerCloned', 'common'), t);
    },
    onError: (err: ApiError) => showError(err.message, t('offerCloneFailed', 'common'), t),
  });
}

export function useDraftOfferWithAi() {
  const { t } = useLocale();

  return useMutation({
    mutationFn: (payload: {
      companyId: string;
      jobPositionId?: string;
      jobTitle?: string;
      jobDescription?: string;
      hasJobDescription?: boolean;
      prompt?: string;
    }) => jobOffersService.draftOffer(payload),
    onError: (err: ApiError) =>
      showError(err.message, t('offerDraftFailed', 'common'), t),
  });
}

export function useDeleteJobOffer() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: (id: string) => jobOffersService.deleteOffer(id),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: jobOffersKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.lists() });
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.all });
      showSuccess(t('offerDeleted', 'common'), t);
    },
    onError: (err: ApiError) =>
      showError(err.message, t('offerDeleteFailed', 'common'), t),
  });
}

export function useBulkCreateJobOffers() {
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return useMutation({
    mutationFn: (payload: BulkCreateJobOfferPayload) =>
      jobOffersService.bulkCreateOffers(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: jobOffersKeys.all });
      showSuccess(t('bulkCreated', 'common', { count: created.length, entity: t('offer', 'common') }), t);
    },
    onError: (err: ApiError) =>
      showError(err.message, t('bulkOfferCreateFailed', 'common'), t),
  });
}

// ===== Toast helpers =====
function showSuccess(message: string, t: (key: string, ns?: string) => string) {
  Swal.fire({
    title: t('success', 'common'),
    text: message,
    icon: 'success',
    timer: 1400,
    showConfirmButton: false,
  });
}

function showError(message: string, fallback: string, t: (key: string, ns?: string) => string) {
  Swal.fire({ title: t('error', 'common'), text: message || fallback, icon: 'error' });
}
