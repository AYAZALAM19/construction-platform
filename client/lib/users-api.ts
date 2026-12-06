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
