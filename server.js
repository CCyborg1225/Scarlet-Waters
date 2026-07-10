// Scarlet Waters — multiplayer server
// Serves index.html AND runs a WebSocket server on the same port.
// Works on Render as a single Web Service. Binds to process.env.PORT.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = process.env.PORT || 3000;
const INDEX = path.join(__dirname, 'index.html');

// --- HTTP: serve the game (any path returns the game file) ---
const server = http.createServer((req, res) => {
  fs.readFile(INDEX, (err, data) => {
    if (err) { res.writeHead(500); res.end('Server error: index.html not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
});

// --- WebSocket: sync player states ---
const wss = new WebSocketServer({ server });
let nextId = 1;
const players = {};   // id -> { x, y, z, ry, onBoat }

function broadcast(obj, except) {
  const data = JSON.stringify(obj);
  wss.clients.forEach((c) => {
    if (c.readyState === WebSocket.OPEN && c !== except) c.send(data);
  });
}

wss.on('connection', (socket) => {
  const id = nextId++;
  socket.playerId = id;
  players[id] = { x: 0, y: 0, z: 0, ry: 0, onBoat: false };

  // tell the newcomer their id + everyone already here
  socket.send(JSON.stringify({ type: 'welcome', id, players }));
  console.log(`Captain ${id} joined. Total: ${wss.clients.size}`);

  socket.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'update' && msg.state) {
      players[id] = msg.state;
      broadcast({ type: 'update', id, state: msg.state }, socket);
    }
  });

  socket.on('close', () => {
    delete players[id];
    broadcast({ type: 'leave', id }, null);
    console.log(`Captain ${id} left. Total: ${wss.clients.size}`);
  });
});

// simple keepalive so idle connections don't drop
setInterval(() => {
  wss.clients.forEach((c) => { if (c.readyState === WebSocket.OPEN) c.ping(); });
}, 30000);

server.listen(PORT, () => console.log('Scarlet Waters multiplayer server listening on port ' + PORT));
