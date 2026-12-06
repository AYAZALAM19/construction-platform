import { describe, expect, it } from 'vitest';
import { getSocketUrl, queryKeysForEvent } from '@/lib/realtime';

describe('queryKeysForEvent', () => {
  it.each([
    // Everything that changes a dashboard number also refreshes the dashboard.
    ['task:created', [['tasks'], ['dashboard']]],
    ['task:updated', [['tasks'], ['dashboard']]],
    ['project:updated', [['projects'], ['project'], ['dashboard'], ['budget'], ['expenses']]],
    ['project:created', [['projects'], ['project'], ['dashboard'], ['budget'], ['expenses']]],
    ['inventory:updated', [['inventory'], ['dashboard']]],
    ['approval:created', [['approvals'], ['dashboard']]],
    ['contractor:updated', [['contractors'], ['dashboard']]],
    ['document:created', [['documents']]],
    ['user:updated', [['users']]],
    ['comment:created', [['comments']]],
    ['notification:created', [['notifications']]],
  ])('%s refreshes %j', (event, keys) => {
    expect(queryKeysForEvent(event)).toEqual(keys);
  });

  it('returns nothing for an unknown event, so a surprise event cannot break the app', () => {
    expect(queryKeysForEvent('hacker:event')).toEqual([]);
    expect(queryKeysForEvent('nonsense')).toEqual([]);
    expect(queryKeysForEvent('')).toEqual([]);
  });
});

describe('getSocketUrl', () => {
  it('removes the /api suffix', () => {
    expect(getSocketUrl('http://localhost:4000/api')).toBe('http://localhost:4000');
  });

  it('ignores a trailing slash', () => {
    expect(getSocketUrl('https://api.example.com/api/')).toBe('https://api.example.com');
  });

  it('leaves a url without /api alone', () => {
    expect(getSocketUrl('http://localhost:4000')).toBe('http://localhost:4000');
  });
});
