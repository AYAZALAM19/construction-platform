// @vitest-environment jsdom
import type { InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { createOrganization, fetchOrganizations } from '@/lib/organizations-api';

function fakeNetwork(reply: unknown, status = 200) {
  const sent: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    sent.push(config);
    return { data: reply, status, statusText: 'OK', headers: {}, config };
  };
  return sent;
}

describe('organizations api', () => {
  it('fetchOrganizations returns the items', async () => {
    const sent = fakeNetwork({ items: [{ id: 'o1', name: 'Acme' }] });
    expect(await fetchOrganizations()).toEqual([{ id: 'o1', name: 'Acme' }]);
    expect(sent[0].url).toBe('/organizations');
  });

  it('createOrganization posts the org with its first admin', async () => {
    const reply = { organization: { id: 'o1', name: 'Acme' }, admin: { id: 'u1', email: 'a@x.com' } };
    const sent = fakeNetwork(reply, 201);
    const input = { name: 'Acme', admin: { name: 'Asha', email: 'a@x.com', password: 'Password123!' } };
    expect(await createOrganization(input)).toEqual(reply);
    expect(sent[0].method).toBe('post');
    expect(JSON.parse(sent[0].data)).toEqual(input);
  });
});
