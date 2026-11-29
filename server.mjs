import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const rooms = new Map();
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml',
  '.webmanifest':'application/manifest+json',
};

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  let target = path.join(root, pathname === '/' ? 'index.html' : pathname);
  if (!target.startsWith(root)) return res.writeHead(403).end();
  fs.readFile(target, (error, data) => {
    if (error) return res.writeHead(404).end('Not found');
    res.writeHead(200, {
      'Content-Type': types[path.extname(target)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname !== '/ws' || !req.headers['sec-websocket-key']) return socket.destroy();
  const accept = crypto.createHash('sha1')
    .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);

  const room = (url.searchParams.get('room') || '').slice(0, 12);
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(socket);
  let buffer = Buffer.alloc(0);

  socket.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const parsed = readFrame(buffer);
      if (!parsed) break;
      buffer = buffer.subarray(parsed.length);
      if (parsed.opcode === 8) return socket.end();
      if (parsed.opcode !== 1) continue;
      for (const peer of rooms.get(room) || []) {
        if (peer !== socket && !peer.destroyed) peer.write(writeFrame(parsed.payload));
      }
    }
  });
  const leave = () => {
    rooms.get(room)?.delete(socket);
    if (!rooms.get(room)?.size) rooms.delete(room);
  };
  socket.on('close', leave);
  socket.on('error', leave);
});

function readFrame(data) {
  const opcode = data[0] & 15;
  const masked = !!(data[1] & 128);
  let size = data[1] & 127, offset = 2;
  if (size === 126) { if (data.length < 4) return null; size = data.readUInt16BE(2); offset = 4; }
  if (size === 127) { if (data.length < 10) return null; size = Number(data.readBigUInt64BE(2)); offset = 10; }
  const maskSize = masked ? 4 : 0;
  if (data.length < offset + maskSize + size) return null;
  const mask = masked ? data.subarray(offset, offset + 4) : null;
  offset += maskSize;
  const payload = Buffer.from(data.subarray(offset, offset + size));
  if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
  return { opcode, payload: payload.toString(), length: offset + size };
}

function writeFrame(text) {
  const payload = Buffer.from(text);
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length < 65536) {
    const header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126; header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}

server.listen(port, () => console.log(`Pawn Arena → http://localhost:${port}`));
