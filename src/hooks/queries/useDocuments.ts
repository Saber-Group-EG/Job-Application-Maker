import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { DocumentType, EmployeeDoc } from '../../types/hr';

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
