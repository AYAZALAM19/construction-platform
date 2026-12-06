import type { Types } from 'mongoose';
import { AppError } from '../../lib/AppError';
import type { AuthContext } from '../../lib/roles';
import { createScoped, findByIdScoped, tenantFilter } from '../../lib/tenant';
import { emitToOrg } from '../../socket/emit';
import { recordAudit } from '../audit/audit.service';
import { Project } from '../project/project.model';
import { findVisibleProject, visibleProjectFilter } from '../project/project.service';
import type { CreateDocumentInput } from './document.schema';
import { DocumentRecord } from './document.model';

// Show only the uploader's name, never their email.
const UPLOADER_FIELDS = 'name';

// A document is visible when its project is. For a CONTRACTOR that means: member of the project.
async function findVisibleDocument(auth: AuthContext, id: string) {
  const document = await findByIdScoped(DocumentRecord, auth, id); // 404 for another org
  if (auth.role === 'CONTRACTOR') await findVisibleProject(auth, String(document.projectId)); // 404 if not a member
  return document;
}

export async function createDocument(auth: AuthContext, input: CreateDocumentInput) {
  const project = await findVisibleProject(auth, input.projectId); // 404 for another org's project
  const document = await createScoped(DocumentRecord, auth, { ...input, projectId: project._id, uploadedBy: auth.userId });
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'DOCUMENT_CREATED', resourceType: 'Document', resourceId: document._id,
  });
  emitToOrg(auth.orgId, 'document:created', { id: document.id, projectId: String(project._id) });
  return document.populate('uploadedBy', UPLOADER_FIELDS);
}

export async function listDocuments(auth: AuthContext, projectId?: string) {
  const filter: Record<string, unknown> = {};
  if (projectId) {
    await findVisibleProject(auth, projectId); // checks org and contractor membership (404)
    filter.projectId = projectId;
  } else if (auth.role === 'CONTRACTOR') {
    const ids: Types.ObjectId[] = await Project.find(visibleProjectFilter(auth)).distinct('_id');
    filter.projectId = { $in: ids };
  }
  return DocumentRecord.find(tenantFilter(auth, filter)).sort({ createdAt: -1 }).populate('uploadedBy', UPLOADER_FIELDS);
}

export async function getDocument(auth: AuthContext, id: string) {
  const document = await findVisibleDocument(auth, id);
  return document.populate('uploadedBy', UPLOADER_FIELDS);
}

// Visibility first (404), then permission (403): admins, project managers and the uploader may delete.
export async function deleteDocument(auth: AuthContext, id: string) {
  const document = await findVisibleDocument(auth, id);
  const isManager = auth.role === 'ORG_ADMIN' || auth.role === 'PROJECT_MANAGER';
  if (!isManager && String(document.uploadedBy) !== auth.userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do this');
  }
  await document.deleteOne();
  await recordAudit({
    actorId: auth.userId, orgId: auth.orgId, action: 'DOCUMENT_DELETED', resourceType: 'Document', resourceId: document._id,
  });
  emitToOrg(auth.orgId, 'document:deleted', { id: document.id, projectId: String(document.projectId) });
  return document;
}
