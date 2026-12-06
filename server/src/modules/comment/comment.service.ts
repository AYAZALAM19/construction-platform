import type { AuthContext } from '../../lib/roles';
import { createScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { notifyUsers } from '../notification/notification.service';
import { findVisibleTask } from '../task/task.service';
import { Comment } from './comment.model';

const AUTHOR_FIELDS = 'name role';

// Anyone who may see the task (same org, contractors only on their own projects) may read and write.
export async function listComments(auth: AuthContext, taskId: string) {
  const { task } = await findVisibleTask(auth, taskId);
  return Comment.find(tenantFilter(auth, { taskId: task._id })).sort({ createdAt: 1, _id: 1 }).populate('author', AUTHOR_FIELDS);
}

export async function addComment(auth: AuthContext, taskId: string, text: string) {
  const { task } = await findVisibleTask(auth, taskId);
  // createScoped stamps orgId from the token; the author is always the caller.
  const comment = await createScoped(Comment, auth, { projectId: task.projectId, taskId: task._id, author: auth.userId, text });

  emitToOrg(auth.orgId, 'comment:created', { id: comment.id, taskId, projectId: String(task.projectId) });
  await notifyUsers(auth.orgId, [task.assigneeId ? String(task.assigneeId) : null], auth.userId, {
    type: 'COMMENT_ADDED',
    message: `New comment on "${task.title}"`,
    link: `/projects/${task.projectId}/board`,
  });
  return comment.populate('author', AUTHOR_FIELDS);
}
