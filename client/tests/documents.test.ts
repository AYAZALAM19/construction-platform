// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { createDocument, deleteDocument, fetchDocuments } from '@/lib/documents-api';
import { CATEGORY_LABELS, canAddDocument, canDeleteDocument, isSafeUrl } from '@/lib/documents';

function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const doc = { id: 'd1', projectId: 'p1', name: 'Plan', category: 'DRAWING', url: 'https://x.test/a.pdf', uploadedBy: { id: 'u1', name: 'Sana' } };

describe('documents api', () => {
  it('fetchDocuments lists, with an optional project filter', async () => {
    const sent = fakeNetwork({ items: [doc] });
    expect(await fetchDocuments()).toEqual([doc]);
    await fetchDocuments('p1');
    expect(sent[0].url).toBe('/documents');
    expect(sent[0].params).toBeUndefined();
    expect(sent[1].params).toEqual({ projectId: 'p1' });
  });

  it('createDocument posts the form', async () => {
    const sent = fakeNetwork({ document: doc });
    expect(await createDocument({ projectId: 'p1', name: 'Plan', category: 'DRAWING', url: 'https://x.test/a.pdf' })).toEqual(doc);
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/documents');
  });

  it('deleteDocument deletes by id', async () => {
    const sent = fakeNetwork({ document: doc });
    await deleteDocument('d1');
    expect(sent[0].method).toBe('delete');
    expect(sent[0].url).toBe('/documents/d1');
  });
});

describe('role helpers', () => {
  it('canAddDocument: ORG_ADMIN, PROJECT_MANAGER and SITE_ENGINEER only', () => {
    expect(canAddDocument('ORG_ADMIN')).toBe(true);
    expect(canAddDocument('PROJECT_MANAGER')).toBe(true);
    expect(canAddDocument('SITE_ENGINEER')).toBe(true);
    expect(canAddDocument('CONTRACTOR')).toBe(false);
    expect(canAddDocument('SUPER_ADMIN')).toBe(false);
  });

  it('canDeleteDocument: managers always, others only their own upload', () => {
    expect(canDeleteDocument('ORG_ADMIN', doc, 'someone-else')).toBe(true);
    expect(canDeleteDocument('PROJECT_MANAGER', doc, 'someone-else')).toBe(true);
    expect(canDeleteDocument('SITE_ENGINEER', doc, 'u1')).toBe(true);
    expect(canDeleteDocument('SITE_ENGINEER', doc, 'u2')).toBe(false);
    expect(canDeleteDocument('CONTRACTOR', doc, 'u2')).toBe(false);
    expect(canDeleteDocument('SUPER_ADMIN', doc, 'u1')).toBe(false); // read-only
  });
});

describe('isSafeUrl', () => {
  it('allows http and https only, so a "javascript:" link is never rendered', () => {
    expect(isSafeUrl('https://x.test/a.pdf')).toBe(true);
    expect(isSafeUrl('http://intranet/a.pdf')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('ftp://x.test/a')).toBe(false);
    expect(isSafeUrl('not a url')).toBe(false);
  });
});

describe('CATEGORY_LABELS', () => {
  it('has a readable label for every category', () => {
    expect(CATEGORY_LABELS).toEqual({ DRAWING: 'Drawing', PERMIT: 'Permit', CONTRACT: 'Contract', REPORT: 'Report', OTHER: 'Other' });
  });
});
