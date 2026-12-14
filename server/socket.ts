import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyToken } from './auth.ts';
import { db } from './db.ts';

let ioInstance: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
    path: '/socket.io',
  });

  io.use((socket, next) => {
    const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        (socket as any).userId = payload.userId;
        (socket as any).userRole = payload.role;
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const userId = (socket as any).userId as string | undefined;
    if (userId) {
      socket.join(`user:${userId}`);
    }

    socket.on('ride:join', (rideId: unknown) => {
      if (typeof rideId === 'string' && rideId.length > 0 && rideId.length < 64) {
        socket.join(`ride:${rideId}`);
      }
    });

    socket.on('ride:leave', (rideId: unknown) => {
      if (typeof rideId === 'string' && rideId.length > 0 && rideId.length < 64) {
        socket.leave(`ride:${rideId}`);
      }
    });

    socket.on('location:update', async (payload: unknown) => {
      if (!userId || !payload || typeof payload !== 'object') return;
      const { rideId, lat, lng, role } = payload as Record<string, unknown>;
      if (
        typeof rideId !== 'string' ||
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
      ) {
        return;
      }

      const ride = await db.findById('rides', rideId);
      if (!ride) return;

      const now = new Date().toISOString();
      if (role === 'driver' && ride.driverId === userId) {
        await db.updateById('rides', rideId, {
          liveLocation: { lat, lng, sharing: true, updatedAt: now },
        });
        io.to(`ride:${rideId}`).emit('location:broadcast', {
          rideId,
          userId,
          role: 'driver',
          lat,
          lng,
          sharing: true,
          updatedAt: now,
        });
      } else {
        const booking = await db.findOne('bookings', { rideId, passengerId: userId, status: 'confirmed' });
        if (booking) {
          await db.updateById('bookings', booking._id, {
            passengerLiveLocation: { lat, lng, sharing: true, updatedAt: now },
          });
          io.to(`ride:${rideId}`).emit('location:broadcast', {
            rideId,
            userId,
            role: 'passenger',
            lat,
            lng,
            sharing: true,
            updatedAt: now,
          });
        }
      }
    });

    socket.on('location:stop', async (payload: unknown) => {
      if (!userId || !payload || typeof payload !== 'object') return;
      const { rideId, role } = payload as Record<string, unknown>;
      if (typeof rideId !== 'string') return;
      const ride = await db.findById('rides', rideId);
      if (!ride) return;

      const now = new Date().toISOString();
      if (role === 'driver' && ride.driverId === userId) {
        await db.updateById('rides', rideId, {
          liveLocation: { ...(ride.liveLocation || {}), sharing: false, updatedAt: now },
        });
        io.to(`ride:${rideId}`).emit('location:broadcast', {
          rideId,
          userId,
          role: 'driver',
          sharing: false,
          updatedAt: now,
        });
      } else {
        const booking = await db.findOne('bookings', { rideId, passengerId: userId });
        if (booking) {
          await db.updateById('bookings', booking._id, {
            passengerLiveLocation: { ...(booking.passengerLiveLocation || {}), sharing: false, updatedAt: now },
          });
          io.to(`ride:${rideId}`).emit('location:broadcast', {
            rideId,
            userId,
            role: 'passenger',
            sharing: false,
            updatedAt: now,
          });
        }
      }
    });
  });

  ioInstance = io;
  return io;
}

export async function emitUserNotification(
  userId: string,
  notif: {
    type: string;
    title: string;
    message: string;
    metadata?: Record<string, any>;
  }
): Promise<void> {
  const created = await db.create('notifications', {
    userId,
    type: notif.type,
    title: notif.title,
    message: notif.message,
    isRead: false,
    metadata: notif.metadata || {},
  });
  if (ioInstance) {
    ioInstance.to(`user:${userId}`).emit('notification:new', created);
  }
}

export function emitRideEvent(rideId: string, event: string, data: any): void {
  if (ioInstance) {
    ioInstance.to(`ride:${rideId}`).emit(event, data);
  }
}

export function emitGlobalEvent(event: string, data: any): void {
  if (ioInstance) {
    ioInstance.emit(event, data);
  }
}
