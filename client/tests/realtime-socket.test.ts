import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake socket.io-client: no network, we only check how our code uses it.
const fakeSocket = { on: vi.fn(), off: vi.fn(), disconnect: vi.fn(), connected: true };
const ioMock = vi.fn(() => fakeSocket);
vi.mock('socket.io-client', () => ({ io: (...args: unknown[]) => ioMock(...(args as [])) }));

import { connectSocket, disconnectSocket, getSocket } from '@/lib/socket';

describe('socket singleton', () => {
  beforeEach(() => {
    disconnectSocket();
    ioMock.mockClear();
    fakeSocket.disconnect.mockClear();
  });

  it('connects to the API origin with the token in auth', () => {
    connectSocket('jwt-1');
    expect(ioMock).toHaveBeenCalledOnce();
    const [url, options] = ioMock.mock.calls[0] as unknown as [string, { auth: { token: string } }];
    expect(url).toBe('http://localhost:4000');
    expect(options.auth).toEqual({ token: 'jwt-1' });
  });

  it('reuses the connection for the same token', () => {
    const a = connectSocket('jwt-1');
    const b = connectSocket('jwt-1');
    expect(a).toBe(b);
    expect(ioMock).toHaveBeenCalledOnce();
  });

  it('reconnects when the token changes (another user logged in)', () => {
    connectSocket('jwt-1');
    connectSocket('jwt-2');
    expect(fakeSocket.disconnect).toHaveBeenCalledOnce();
    expect(ioMock).toHaveBeenCalledTimes(2);
  });

  it('disconnectSocket closes and forgets the socket', () => {
    connectSocket('jwt-1');
    disconnectSocket();
    expect(fakeSocket.disconnect).toHaveBeenCalledOnce();
    expect(getSocket()).toBeNull();
  });

  it('disconnectSocket without a connection does nothing', () => {
    expect(() => disconnectSocket()).not.toThrow();
  });
});
