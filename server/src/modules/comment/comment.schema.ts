import { z } from 'zod';

// Unknown keys (authorId, orgId ...) are dropped by Zod, so they never reach the service.
export const createCommentBody = z.object({ text: z.string().trim().min(1).max(2000) });
