// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';
import { fetchUsers } from '@/lib/users-api';

describe('users api', () => {
  it('fetchUsers returns the items array', async () => {
    let url = '';
    api.defaults.adapter = async (config) => {
      url = config.url!;
      return { data: { items: [{ id: 'u1' }] }, status: 200, statusText: 'OK', headers: {}, config };
    };
    expect(await fetchUsers()).toEqual([{ id: 'u1' }]);
    expect(url).toBe('/users');
  });
});
