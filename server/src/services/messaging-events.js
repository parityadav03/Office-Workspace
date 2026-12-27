import { randomBytes } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';

const tickets = new Map();
const connections = new Map();
const TICKET_LIFETIME = 30_000;

export function createMessagingTicket(memberId) {
  const ticket = randomBytes(32).toString('base64url');
  tickets.set(ticket, { memberId, expiresAt: Date.now() + TICKET_LIFETIME });
  return ticket;
}

export function publishMessagingEvent(memberIds, event) {
  const senderPayload = JSON.stringify(event);
  const recipientPayload = event.message
    ? JSON.stringify({ ...event, message: { ...event.message, mine: false } })
    : senderPayload;
  for (const memberId of memberIds) {
    const sockets = connections.get(memberId);
    if (!sockets) continue;
    const payload = event.message?.sender_id === memberId ? senderPayload : recipientPayload;
    for (const socket of sockets) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (socket.bufferedAmount > 256 * 1024) socket.terminate();
      else socket.send(payload, (error) => { if (error) socket.terminate(); });
    }
  }
}

export function attachMessagingEvents(server) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const allowedOrigins = new Set(
    (process.env.MESSAGING_WS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
      .split(',').map((origin) => origin.trim())
  );

  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/ws/messaging' || !allowedOrigins.has(request.headers.origin)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(request, socket, head, (connection) => sockets.emit('connection', connection));
  });

  sockets.on('connection', (socket) => {
    let memberId;
    let alive = true;
    const deadline = setTimeout(() => socket.close(1008, 'Authentication required'), 5000);
    socket.on('error', () => socket.terminate());
    socket.on('pong', () => { alive = true; });
    socket.checkHeartbeat = () => {
      if (!alive) return socket.terminate();
      alive = false;
      socket.ping();
      if (memberId) socket.send('{"type":"heartbeat"}');
    };

    socket.on('message', (data, binary) => {
      if (binary || memberId) return socket.close(1008, 'Unexpected message');
      const token = data.toString('utf8');
      const ticket = tickets.get(token);
      tickets.delete(token);
      if (!ticket || ticket.expiresAt <= Date.now()) return socket.close(1008, 'Invalid ticket');

      clearTimeout(deadline);
      memberId = ticket.memberId;
      const connectionsForMember = connections.get(memberId) ?? new Set();
      connectionsForMember.add(socket);
      connections.set(memberId, connectionsForMember);
      socket.send('{"type":"ready"}');
    });

    socket.on('close', () => {
      clearTimeout(deadline);
      const connectionsForMember = connections.get(memberId);
      connectionsForMember?.delete(socket);
      if (connectionsForMember?.size === 0) connections.delete(memberId);
    });
  });

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const [token, ticket] of tickets) {
      if (ticket.expiresAt <= now) tickets.delete(token);
    }
    for (const socket of sockets.clients) {
      if (socket.readyState === WebSocket.OPEN) socket.checkHeartbeat();
    }
  }, 20_000);
  heartbeat.unref();
  server.on('close', () => clearInterval(heartbeat));
}
