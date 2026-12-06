// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { fetchAuditLogs } from '@/lib/audit-api';

function fakeNetwork(reply: unknown) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status: 200, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

const page = { items: [{ id: 'l1', action: 'LOGIN' }], total: 1, page: 1, limit: 20 };

describe('audit api', () => {
  it('sends page and limit and returns the whole page object', async () => {
    const sent = fakeNetwork(page);
    expect(await fetchAuditLogs({ page: 2, limit: 20 })).toEqual(page);
    expect(sent[0].url).toBe('/audit-logs');
    expect(sent[0].params).toEqual({ page: 2, limit: 20 });
  });

  it('adds the action filter only when one is chosen', async () => {
    const sent = fakeNetwork(page);
    await fetchAuditLogs({ page: 1, limit: 20, action: 'LOGIN' });
    await fetchAuditLogs({ page: 1, limit: 20 });
    expect(sent[0].params).toEqual({ page: 1, limit: 20, action: 'LOGIN' });
    expect(sent[1].params).toEqual({ page: 1, limit: 20 });
  });
});
