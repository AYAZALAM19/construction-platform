// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { createApproval, decideApproval, fetchApprovals } from '@/lib/approvals-api';

function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const approval = { id: 'a1', title: 'Cement', status: 'PENDING', history: [] };

describe('approvals api', () => {
  it('fetchApprovals returns the items array', async () => {
    const sent = fakeNetwork({ items: [approval] });
    expect(await fetchApprovals()).toEqual([approval]);
    expect(sent[0].method).toBe('get');
    expect(sent[0].url).toBe('/approvals');
  });

  it('createApproval posts the form and returns the new approval', async () => {
    const sent = fakeNetwork({ approval });
    const input = { projectId: 'p1', type: 'MATERIAL' as const, title: 'Cement', amount: 25000 };
    expect(await createApproval(input)).toEqual(approval);
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/approvals');
    expect(JSON.parse(sent[0].data)).toEqual(input);
  });

  it('decideApproval posts decision and comment to the decision route', async () => {
    const sent = fakeNetwork({ approval: { ...approval, status: 'APPROVED' } });
    const result = await decideApproval('a1', 'APPROVED', 'Within budget');
    expect(result.status).toBe('APPROVED');
    expect(sent[0].method).toBe('post');
    expect(sent[0].url).toBe('/approvals/a1/decision');
    expect(JSON.parse(sent[0].data)).toEqual({ decision: 'APPROVED', comment: 'Within budget' });
  });
});
