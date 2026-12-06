import { api } from './api';

export interface TaskComment {
  id: string;
  text: string;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export async function fetchComments(taskId: string) {
  const { data } = await api.get<{ items: TaskComment[] }>(`/tasks/${taskId}/comments`);
  return data.items;
}

export async function addComment(taskId: string, text: string) {
  const { data } = await api.post<{ comment: TaskComment }>(`/tasks/${taskId}/comments`, { text });
  return data.comment;
}
