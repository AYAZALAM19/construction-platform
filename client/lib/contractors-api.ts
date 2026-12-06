import { api } from './api';
import { cleanParams, type Page } from './paging';

export interface Contractor {
  id: string;
  orgId: string;
  name: string;
  trade: string;
  contactName?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  userId: string | null; // the CONTRACTOR user linked to this company, if any
  projectIds: string[];
  createdAt: string;
}

export interface ContractorInput {
  name: string;
  trade: string;
  contactName?: string;
  phone?: string;
  email?: string;
  isActive?: boolean;
  userId?: string | null; // null unlinks the user
}

export async function fetchContractors() {
  const { data } = await api.get<{ items: Contractor[] }>('/contractors');
  return data.items;
}

export async function fetchContractor(id: string) {
  const { data } = await api.get<{ contractor: Contractor }>(`/contractors/${id}`);
  return data.contractor;
}

export async function createContractor(input: ContractorInput) {
  const { data } = await api.post<{ contractor: Contractor }>('/contractors', input);
  return data.contractor;
}

export async function updateContractor(id: string, input: Partial<ContractorInput>) {
  const { data } = await api.patch<{ contractor: Contractor }>(`/contractors/${id}`, input);
  return data.contractor;
}

export async function assignProject(id: string, projectId: string) {
  const { data } = await api.post<{ contractor: Contractor }>(`/contractors/${id}/projects`, { projectId });
  return data.contractor;
}

export async function unassignProject(id: string, projectId: string) {
  const { data } = await api.delete<{ contractor: Contractor }>(`/contractors/${id}/projects/${projectId}`);
  return data.contractor;
}

export interface ContractorListOptions {
  search?: string;
  trade?: string;
  active?: boolean;
  sort?: 'name' | 'trade' | 'createdAt';
  order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

export async function fetchContractorsPage(options: ContractorListOptions) {
  const { data } = await api.get<Page<Contractor>>('/contractors', { params: cleanParams({ ...options }) });
  return data;
}
