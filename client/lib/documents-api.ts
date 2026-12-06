import { api } from './api';
import type { DocumentCategory } from './documents';

export interface DocumentItem {
  id: string;
  orgId: string;
  projectId: string;
  name: string;
  category: DocumentCategory;
  url: string;
  description?: string;
  uploadedBy: { id: string; name: string };
  createdAt: string;
}

export interface DocumentInput {
  projectId: string;
  name: string;
  category: DocumentCategory;
  url: string;
  description?: string;
}

export async function fetchDocuments(projectId?: string) {
  const { data } = await api.get<{ items: DocumentItem[] }>('/documents', projectId ? { params: { projectId } } : undefined);
  return data.items;
}

export async function createDocument(input: DocumentInput) {
  const { data } = await api.post<{ document: DocumentItem }>('/documents', input);
  return data.document;
}

export async function deleteDocument(id: string) {
  const { data } = await api.delete<{ document: DocumentItem }>(`/documents/${id}`);
  return data.document;
}
