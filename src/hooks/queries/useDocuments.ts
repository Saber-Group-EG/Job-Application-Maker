import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import { keepPreviousData } from '@tanstack/react-query';
import type { DocumentType, DocumentTypeDef, EmployeeDoc } from '../../types/hr';

export const docKeys = { list: (c: string | null, e: string) => ['hr', 'documents', c, e] as const };

export const useEmployeeDocuments = (c: string | null, e: string) => useQuery({ queryKey: docKeys.list(c, e), queryFn: () => hrService.documents(c!, e), enabled: !!c && !!e });

const useM = <V, R>(c: string | null, e: string, fn: (v: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: docKeys.list(c, e) }) });
};

export const useUploadDocument = (c: string | null, e: string) =>
  useM(c, e, ({ file, meta }: { file: File; meta: { type: DocumentType; title?: string; issueDate?: string | null; expiryDate?: string | null; visibility?: 'employee' | 'hr' } }) =>
    hrService.uploadDocument(c!, e, file, meta));
export const useUpdateDocument = (c: string | null, e: string) =>
  useM(c, e, ({ id, body }: { id: string; body: Partial<Pick<EmployeeDoc, 'type' | 'title' | 'visibility' | 'issueDate' | 'expiryDate'>> }) => hrService.updateDocument(c!, id, body));
export const useDeleteDocument = (c: string | null, e: string) => useM(c, e, (id: string) => hrService.deleteDocument(c!, id));

// The company's document types, and a label for a key in the current language.
export const useDocumentTypes = (c: string | null) => useQuery({ queryKey: ['hr', 'documentTypes', c], queryFn: () => hrService.documentTypes(c!), enabled: !!c, staleTime: 5 * 60 * 1000 });
export const useSaveDocumentTypes = (c: string | null) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (types: DocumentTypeDef[]) => hrService.saveDocumentTypes(c!, types), onSuccess: (data) => qc.setQueryData(['hr', 'documentTypes', c], data) });
};
export const docTypeLabel = (types: DocumentTypeDef[] | undefined, key: string, locale: string, t: (k: string, ns?: string) => string) => {
  const d = types?.find((x) => x.key === key);
  if (d) return (locale === 'ar' ? d.label.ar || d.label.en : d.label.en || d.label.ar) || key;
  const v = t(`doc_${key}`, 'hr');
  return v === `doc_${key}` ? key.replace(/_/g, ' ') : v;
};
export const useAllDocuments = (c: string | null, params: Record<string, string>) =>
  useQuery({ queryKey: ['hr', 'documents', c, 'all', params], queryFn: () => hrService.allDocuments(c!, params), enabled: !!c, placeholderData: keepPreviousData });
