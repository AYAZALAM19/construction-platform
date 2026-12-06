import type { Server } from 'socket.io';

// Services call emitToOrg() after a change, so every browser of that organization updates live.
// Before the socket server exists (for example in most tests) it quietly does nothing.
let io: Server | undefined;

export function setSocketServer(server: Server) {
  io = server;
}

// Each organization has its own room, so events can never reach another tenant.
export function orgRoom(orgId: string) {
  return `org:${orgId}`;
}

export function emitToOrg(orgId: string | null, event: string, payload: Record<string, unknown>) {
  if (!io || !orgId) return;
  io.to(orgRoom(orgId)).emit(event, payload);
}
