import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { getErrorMessage } from '@/lib/errors';

function apiError(status: number, body: unknown) {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status, data: body, statusText: '', headers: {}, config: { headers: new AxiosHeaders() },
  });
}

describe('getErrorMessage', () => {
  it('reads the message from the API error format', () => {
    const err = apiError(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
    expect(getErrorMessage(err)).toBe('Invalid email or password');
  });

  it('explains a network failure', () => {
    const err = new AxiosError('Network Error', 'ERR_NETWORK');
    expect(getErrorMessage(err)).toMatch(/reach the server/i);
  });

  it('falls back for anything else', () => {
    expect(getErrorMessage(new Error('boom'))).toBe('Something went wrong');
    expect(getErrorMessage('weird')).toBe('Something went wrong');
  });
});
