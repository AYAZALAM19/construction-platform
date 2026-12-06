import { api } from './api';
import { cleanParams, type Page } from './paging';
import type { ProjectStatus } from './projects';
import type { Role } from '@/stores/auth.store';

export interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
}

interface ProjectBase {
  id: string;
  name: string;
  description?: string;
  location?: string;
  status: ProjectStatus;
  startDate?: string;
  endDate?: string;
  budget?: number;
  milestones?: Milestone[];
}

export interface Milestone {
  id: string;
  title: string;
  phase?: string;
  dueDate: string;
  status: 'PENDING' | 'COMPLETED';
  completedAt?: string;
}

// The list returns member ids only; the detail returns member objects.
export interface ProjectSummary extends ProjectBase {
  members: string[];
}
export interface ProjectDetail extends ProjectBase {
  members: Member[];
}

export interface ProjectInput {
  name: string;
  description?: string;
  location?: string;
  status?: ProjectStatus;
  startDate?: string;
  endDate?: string;
  budget?: number;
}

export interface ProjectListOptions {
  search?: string;
  status?: ProjectStatus;
  sort?: 'name' | 'createdAt' | 'startDate' | 'endDate' | 'budget';
  order?: 'asc' | 'desc';
  page: number;
  limit: number;
}

// One page of projects with search, filter and sort done by the server.
export async function fetchProjectsPage(options: ProjectListOptions) {
  const { data } = await api.get<Page<ProjectSummary>>('/projects', { params: cleanParams({ ...options }) });
  return data;
}

export async function fetchProjects(status?: ProjectStatus) {
  const { data } = await api.get<{ items: ProjectSummary[] }>('/projects', status ? { params: { status } } : undefined);
  return data.items;
}

export async function fetchProject(id: string) {
  const { data } = await api.get<{ project: ProjectDetail }>(`/projects/${id}`);
  return data.project;
}

export async function createProject(input: ProjectInput) {
  const { data } = await api.post<{ project: ProjectSummary }>('/projects', input);
  return data.project;
}

export async function updateProject(id: string, input: Partial<ProjectInput>) {
  const { data } = await api.patch<{ project: ProjectDetail }>(`/projects/${id}`, input);
  return data.project;
}

export async function addMember(projectId: string, userId: string) {
  const { data } = await api.post<{ project: ProjectDetail }>(`/projects/${projectId}/members`, { userId });
  return data.project;
}

export async function removeMember(projectId: string, userId: string) {
  const { data } = await api.delete<{ project: ProjectDetail }>(`/projects/${projectId}/members/${userId}`);
  return data.project;
}
