import { api } from './api';
import type { ManagedUser } from './users-api';

export interface Organization {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface CreateOrganizationInput {
  name: string;
  admin: { name: string; email: string; password: string };
}

export async function fetchOrganizations() {
  const { data } = await api.get<{ items: Organization[] }>('/organizations');
  return data.items;
}

export async function createOrganization(input: CreateOrganizationInput) {
  const { data } = await api.post<{ organization: Organization; admin: ManagedUser }>('/organizations', input);
  return data;
}
