import { io, type Socket } from 'socket.io-client';
import { getSocketUrl } from './realtime';

// One connection for the whole browser tab, shared by every component.
let socket: Socket | null = null;
let connectedWith: string | null = null;

export function getSocket() {
  return socket;
}

// The token goes in "auth" (not in the URL), and the server checks it the same way as the REST API.
export function connectSocket(token: string): Socket {
  if (socket && connectedWith === token) return socket;
  disconnectSocket(); // a different user logged in: drop the old connection first

  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
  socket = io(getSocketUrl(apiUrl), { auth: { token } });
  connectedWith = token;
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  connectedWith = null;
}
