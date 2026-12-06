// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { getToken, removeToken, setToken } from '@/lib/cookies';

describe('token cookie', () => {
  beforeEach(() => removeToken());

  it('is null when not set', () => {
    expect(getToken()).toBeNull();
  });

  it('round-trips a token', () => {
    setToken('abc.def.ghi');
    expect(getToken()).toBe('abc.def.ghi');
  });

  it('reads the token when other cookies exist', () => {
    document.cookie = 'other=1';
    document.cookie = 'mytoken=wrong';
    setToken('right');
    expect(getToken()).toBe('right');
  });

  it('can be removed', () => {
    setToken('abc');
    removeToken();
    expect(getToken()).toBeNull();
  });
});
