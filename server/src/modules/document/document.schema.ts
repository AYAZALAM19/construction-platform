import { z } from 'zod';
import { objectId } from '../project/project.schema';
import { DOCUMENT_CATEGORIES } from './document.model';

// Only http and https links. This blocks "javascript:" links, which would run code when clicked.
function isHttpUrl(value: string) {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

// Unknown keys (orgId, uploadedBy ...) are dropped by Zod.
export const createDocumentBody = z.object({
  projectId: objectId,
  name: z.string().trim().min(1).max(200),
  category: z.enum(DOCUMENT_CATEGORIES),
  url: z.string().trim().max(2000).refine(isHttpUrl, 'url must start with http:// or https://'),
  description: z.string().trim().max(2000).optional(),
});

export const listDocumentsQuery = z.object({ projectId: objectId.optional() });

export type CreateDocumentInput = z.infer<typeof createDocumentBody>;
