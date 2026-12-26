const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

function generateDeck(n = 9) {
  const cards = [];
  for (let i = 0; i < n; i++) {
    const card = [0];
    for (let j = 0; j < n - 1; j++) card.push(i * (n - 1) + j + 1);
    cards.push(card);
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const card = [];
      for (let k = 0; k < n; k++) {
        card.push(n + k * (n - 1) + ((i * k + j) % (n - 1)));
      }
      cards.push(card);
    }
  }
  return cards;
}

function validateDeck(deck) {
  for (let i = 0; i < deck.length; i++) {
    for (let j = i + 1; j < deck.length; j++) {
      let common = 0;
      for (const s of deck[i]) if (deck[j].includes(s)) common++;
      if (common !== 1) {
        console.error(`Ошибка колоды: карты ${i} и ${j} имеют ${common} общих символов`);
        return false;
      }
    }
  }
  return true;
}

const FULL_DECK = generateDeck(9);
validateDeck(FULL_DECK);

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
    roundTimer: null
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
  if (winner) {
    finishGame(room);
    return;
  }
  if (room.deck.length < room.players.length + 1) {
    finishGame(room);
    return;
  }
  room.centerCard = room.deck.pop();
  room.players.forEach(p => { p.currentCard = room.deck.pop(); });
  broadcastState(room);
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
  if (room.players.length < 2) return send(ws, { type: 'error', message: 'Нужно хотя бы 2 игрока' });
      startGame(room);
      return;
    }

    if (msg.type === 'click_symbol') {
      const room = player.room;
      if (!room || room.state !== 'playing' || room.solvedBy) return;
      const correct = commonSymbol(player.currentCard, room.centerCard);
      if (msg.symbol !== correct) return send(ws, { type: 'wrong' });

      room.solvedBy = player.id;
      player.score += 1;
      broadcast(room, {
        type: 'round_won',
        winnerId: player.id,
        winnerName: player.name,
        symbol: correct
      });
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
  const base = {
    type: 'state',
    code: room.code,
    state: room.state,
    center: room.centerCard,
    scores: room.players.map(p => ({ id: p.id, name: p.name, score: p.score })),
    deckLeft: room.deck.length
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

const wss = new WebSocketServer({ server });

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
