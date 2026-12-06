import http from 'http';
import { createApp, type AppOptions } from './app';
import { createSocketServer } from './socket';

// Express and Socket.IO share one HTTP server, so they share one port.
export function createServer(options: AppOptions) {
  const httpServer = http.createServer(createApp(options));
  const io = createSocketServer(httpServer, options.clientOrigin);
  return { httpServer, io };
}
