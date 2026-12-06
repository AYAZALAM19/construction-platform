import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';

// Events, authentication and per-organization rooms are added in a later step.
// Do not emit any tenant data from here until sockets are authenticated.
export function createSocketServer(httpServer: HttpServer, clientOrigin: string) {
  return new Server(httpServer, { cors: { origin: clientOrigin } });
}
