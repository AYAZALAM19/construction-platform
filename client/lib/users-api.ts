import { api } from './api';
import type { Role } from '@/stores/auth.store';

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
}

export async function fetchUsers() {
  const { data } = await api.get<{ items: ManagedUser[] }>('/users');
  return data.items;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: Exclude<Role, 'SUPER_ADMIN'>;
}

export async function createUser(input: CreateUserInput) {
  const { data } = await api.post<{ user: ManagedUser }>('/users', input);
  return data.user;
}

export async function updateUser(id: string, input: Partial<Pick<ManagedUser, 'name' | 'role' | 'isActive'>>) {
  const { data } = await api.patch<{ user: ManagedUser }>(`/users/${id}`, input);
  return data.user;
}
