import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { verifyToken } from '../lib/jwt';
import { User } from '../modules/user/user.model';
import { orgRoom, userRoom } from './emit';

// Every socket must prove who it is with the same JWT the REST API uses, and is then put
// into the room of ITS OWN organization only. The server decides the room; a client can
// never ask to join another one (there is no "join" handler on purpose).
export function createSocketServer(httpServer: HttpServer, clientOrigin: string) {
  const io = new Server(httpServer, { cors: { origin: clientOrigin } });

  // Runs once per connection, before the socket is allowed in. Mirrors the REST authenticate middleware.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) throw new Error('missing token');

      const payload = verifyToken(token);
      const user = await User.findById(payload.sub).select('isActive');
      if (!user || !user.isActive) throw new Error('inactive user');

      socket.data.orgId = payload.orgId; // from the JWT, like everywhere else
      socket.data.userId = payload.sub;
      next();
    } catch {
      // One generic message: do not tell the client whether the token, the user or the status was wrong.
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    // SUPER_ADMIN has no organization (orgId is null), so joins no org room.
    const orgId = socket.data.orgId as string | null;
    if (orgId) socket.join(orgRoom(orgId));
    socket.join(userRoom(socket.data.userId as string)); // own notifications only
  });

  return io;
}
