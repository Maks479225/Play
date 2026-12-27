const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// Готовая правильная колода n=7 (43 карты по 7 символов, ровно 1 совпадение)
const FULL_DECK = [
  [0,1,2,3,4,5,6],
  [0,7,8,9,10,11,12],
  [0,13,14,15,16,17,18],
  [0,19,20,21,22,23,24],
  [0,25,26,27,28,29,30],
  [0,31,32,33,34,35,36],
  [0,37,38,39,40,41,42],
  [1,7,13,19,25,31,37],
  [1,8,14,20,26,32,38],
  [1,9,15,21,27,33,39],
  [1,10,16,22,28,34,40],
  [1,11,17,23,29,35,41],
  [1,12,18,24,30,36,42],
  [2,7,14,21,28,35,36],
  [2,8,13,20,27,34,41],
  [2,9,14,21,28,35,42],
  [2,10,15,20,27,34,40],
  [2,11,16,23,26,33,39],
  [2,12,17,24,29,32,38],
  [3,7,15,23,31,39,38],
  [3,8,16,24,32,40,41],
  [3,9,17,25,33,41,42],
  [3,10,18,26,34,42,36],
  [3,11,13,21,29,37,40],
  [3,12,14,22,30,38,39],
  [4,7,16,25,34,36,39],
  [4,8,17,26,35,37,40],
  [4,9,18,19,36,38,41],
  [4,10,14,23,32,41,42],
  [4,11,15,24,33,37,39],
  [4,12,13,22,31,39,40],
  [5,7,17,27,30,39,40],
  [5,8,18,28,31,40,41],
  [5,9,13,23,33,36,42],
  [5,10,14,24,34,37,38],
  [5,11,19,25,35,38,41],
  [5,12,15,26,36,38,42],
  [6,7,18,23,34,38,41],
  [6,8,19,24,35,39,42],
  [6,9,20,25,30,37,40],
  [6,10,21,26,31,38,41],
  [6,11,22,27,32,39,42],
  [6,12,13,28,33,40,36]
];
const rooms = new Map();
const players = new Map();
let nextId = 1;

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms.has(code));
  return code;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function commonSymbol(cardA, cardB) {
  for (const s of cardA) if (cardB.includes(s)) return s;
  return null;
}

function createRoom(isPublic) {
  const code = makeCode();
  const room = {
    code,
    isPublic,
    players: [],
    deck: [],
    centerCard: null,
    state: 'lobby',
    solvedBy: null,
    roundTimer: null,
    roundStartAt: 0
  };
  rooms.set(code, room);
  return room;
}

function startGame(room) {
  if (room.players.length < 2) return;
  room.deck = shuffle(FULL_DECK);
  room.state = 'playing';
  room.players.forEach(p => p.score = 0);
  nextRound(room);
}

function nextRound(room) {
  room.solvedBy = null;
  const winner = room.players.find(p => p.score >= 10);
  if (winner) { finishGame(room); return; }
  if (room.deck.length < room.players.length + 1) { finishGame(room); return; }

  room.centerCard = room.deck.pop();
  room.players.forEach(p => { p.currentCard = room.deck.pop(); });

  // Задержка 5 секунд перед началом раунда
  room.roundStartAt = Date.now() + 5000;
  broadcastState(room);
  broadcast(room, { type: 'countdown', seconds: 5 });

  clearTimeout(room.roundTimer);
  room.roundTimer = setTimeout(() => {
    if (room.state === 'playing') {
      room.roundStartAt = 0;
      broadcastState(room);
    }
  }, 5000);
}

function finishGame(room) {
  room.state = 'finished';
  const scores = room.players.map(p => ({ id: p.id, name: p.name, score: p.score }));
  broadcast(room, { type: 'game_over', scores });
  broadcastState(room);
}
function broadcast(room, msg) {
  const data = JSON.stringify(msg);
  for (const p of room.players) {
    if (p.ws && p.ws.readyState === 1) p.ws.send(data);
  }
}

function broadcastState(room) {
  const base = {
    type: 'state',
    code: room.code,
    state: room.state,
    center: room.centerCard,
    scores: room.players.map(p => ({ id: p.id, name: p.name, score: p.score })),
    deckLeft: room.deck.length,
    roundStartAt: room.roundStartAt
  };
  for (const p of room.players) {
    if (!p.ws || p.ws.readyState !== 1) continue;
    p.ws.send(JSON.stringify({
      ...base,
      you: { id: p.id, card: p.currentCard, score: p.score }
    }));
  }
}

function send(ws, msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function addPlayerToRoom(room, player, name) {
  player.name = name || 'Игрок';
  player.room = room;
  player.score = 0;
  player.currentCard = null;
  if (!room.players.includes(player)) room.players.push(player);
  players.set(player.id, player);
}

const server = http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url === '/') url = '/index.html';
  const filePath = path.join(__dirname, 'public', url);

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(filePath);
    const mime = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8'
    }[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
});
wss.on('connection', (ws) => {
  let player = { id: null, ws, name: null, room: null, score: 0, currentCard: null };

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'create_room') {
      const room = createRoom(!!msg.isPublic);
      player = { id: nextId++, ws, name: msg.name || 'Игрок', room, score: 0, currentCard: null };
      addPlayerToRoom(room, player, msg.name);
      send(ws, { type: 'room_created', code: room.code, playerId: player.id });
      broadcastState(room);
      return;
    }

    if (msg.type === 'join_code') {
      const room = rooms.get((msg.code || '').toUpperCase());
      if (!room) return send(ws, { type: 'error', message: 'Комната не найдена' });
      if (room.players.length >= 4) return send(ws, { type: 'error', message: 'Комната заполнена' });
      player = { id: nextId++, ws, name: msg.name || 'Игрок', room, score: 0, currentCard: null };
      addPlayerToRoom(room, player, msg.name);
      send(ws, { type: 'room_joined', code: room.code, playerId: player.id });
      broadcastState(room);
      return;
    }

    if (msg.type === 'join_random') {
      const candidates = [...rooms.values()].filter(r =>
        r.isPublic && r.players.length < 4 && r.state !== 'finished'
      );
      if (!candidates.length) return send(ws, { type: 'error', message: 'Нет свободных публичных комнат' });
      const room = candidates[Math.floor(Math.random() * candidates.length)];
      player = { id: nextId++, ws, name: msg.name || 'Игрок', room, score: 0, currentCard: null };
      addPlayerToRoom(room, player, msg.name);
      send(ws, { type: 'room_joined', code: room.code, playerId: player.id });
      broadcastState(room);
      return;
    }

    if (msg.type === 'rejoin') {
      const found = players.get(Number(msg.playerId));
      if (!found || !found.room) {
        return send(ws, { type: 'error', message: 'Сессия не найдена' });
      }
      found.ws = ws;
      player = found;
      send(ws, { type: 'room_joined', code: found.room.code, playerId: found.id });
      broadcastState(found.room);
      return;
    }

    if (msg.type === 'start_game') {
      const room = player.room;
      if (!room) return;
      if (room.players[0]?.id !== player.id) return;
      if (room.players.length < 2) return send(ws, { type: 'error', message: 'Нужно хотя бы 2 игрока' });
      startGame(room);
      return;
    }

    if (msg.type === 'click_symbol') {
      const room = player.room;
      if (!room || room.state !== 'playing' || room.solvedBy) return;
      if (Date.now() < room.roundStartAt) return; // раунд ещё не начался
      const correct = commonSymbol(player.currentCard, room.centerCard);
      if (msg.symbol !== correct) return send(ws, { type: 'wrong' });

      room.solvedBy = player.id;
      player.score += 1;
      broadcast(room, { type: 'round_won', winnerId: player.id, winnerName: player.name, symbol: correct });
      clearTimeout(room.roundTimer);
      room.roundTimer = setTimeout(() => {
        if (room.state === 'playing') nextRound(room);
      }, 1200);
      return;
    }
  });

  ws.on('close', () => {
    const room = player.room;
    if (!room) return;
    setTimeout(() => {
      if (player.ws !== ws) return;
      room.players = room.players.filter(p => p !== player);
      players.delete(player.id);
      if (room.players.length === 0) {
        clearTimeout(room.roundTimer);
        rooms.delete(room.code);
      } else {
        room.state = 'lobby';
        room.solvedBy = null;
        broadcast(room, { type: 'opponent_left' });
        broadcastState(room);
      }
    }, 1500);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Сервер запущен на порту ${PORT}`);
});

const wss = new WebSocketServer({ server });
