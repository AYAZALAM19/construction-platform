import type { Role } from '@/stores/auth.store';

export const DOCUMENT_CATEGORIES = ['DRAWING', 'PERMIT', 'CONTRACT', 'REPORT', 'OTHER'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  DRAWING: 'Drawing',
  PERMIT: 'Permit',
  CONTRACT: 'Contract',
  REPORT: 'Report',
  OTHER: 'Other',
};

// UI hints only. The API enforces the same rules.
export function canAddDocument(role: Role) {
  return role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER' || role === 'SITE_ENGINEER';
}

// Managers can delete any document; everyone else only what they uploaded. SUPER_ADMIN is read-only.
export function canDeleteDocument(role: Role, document: { uploadedBy: { id: string } }, userId: string) {
  if (role === 'ORG_ADMIN' || role === 'PROJECT_MANAGER') return true;
  if (role === 'SUPER_ADMIN') return false;
  return role === 'SITE_ENGINEER' && document.uploadedBy.id === userId;
}

// Only http(s) links are rendered as links, so a "javascript:" url can never run when clicked.
export function isSafeUrl(url: string) {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
