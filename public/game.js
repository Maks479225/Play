const EMOJIS = [
  '🦊','🍎','🚀','🌵','⚽','🎸','🐙','🍕','🌈','⭐',
  '🐝','🍩','🚲','🎈','🐧','🍄','🔥','💎','🎃','🐳',
  '🦋','🍒','🎯','⚡','🌙','🐢','🍉','🎺','🕹️','🐼',
  '🍋','🦁','🐸','🦄','🐬','🦉','🐞','🍇','🍓','🍍',
  '🥑','🍔','🍟','🍿','🎂','🍭','☕','🍺','🎁','🎉',
  '🎨','🎬','🎤','🎧','🎲','🧩','🏀','🏈','🎾','🏓',
  '🛸','🚁','🚂','🚗','⛵','🏰','🗼','🌋','🏝️','🗿',
  '🔮','🧿','🎓'
];

const $ = (id) => document.getElementById(id);

const myName = sessionStorage.getItem('dobble_name') || localStorage.getItem('dobble_name');
const roomCode = sessionStorage.getItem('dobble_room');
let myId = Number(sessionStorage.getItem('dobble_player_id')) || null;

if (!myName || !roomCode || !myId) location.href = 'index.html';

$('roomCode').textContent = roomCode;

let ws;
let myCard = [];
let centerCard = [];
let gameState = 'lobby';

function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'rejoin', playerId: myId }));
  };
  ws.onmessage = (e) => handle(JSON.parse(e.data));
  ws.onclose = () => showBanner('Соединение потеряно', 3000, true);
}

function send(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function handle(msg) {
  switch (msg.type) {
    case 'room_joined':
      myId = msg.playerId;
      sessionStorage.setItem('dobble_player_id', String(myId));
      break;

    case 'state':
      gameState = msg.state;
      centerCard = msg.center || [];
      if (msg.you) myCard = msg.you.card || [];
      renderScores(msg.scores);
      renderCenter();
      renderMine();

      const canStart = gameState === 'lobby' && msg.scores.length === 2 && msg.scores[0].id === myId;
      $('startBtn').classList.toggle('hidden', !canStart);

      if (gameState === 'lobby') {
        $('myCard').innerHTML = '';
        $('centerCard').innerHTML = '';
      }
      break;

    case 'round_won': showBanner(`✅ ${msg.winnerName} забрал карту!`, 1100); break;
    case 'wrong': showBanner('❌ Не тот символ!', 600, true); break;
    case 'opponent_left': showBanner('Соперник вышел из комнаты', 2000, true); break;

    case 'game_over': {
      gameState = 'finished';
      const win = msg.scores.reduce((a, b) => a.score >= b.score ? a : b);
      showBanner(`🏆 Победа: ${win.name} (${win.score})`, 6000);
      $('startBtn').classList.add('hidden');
      break;
    }

    case 'error':
      showBanner(msg.message, 2500, true);
      break;
  }
}

function renderScores(scores) {
  $('scores').innerHTML = scores.map(s =>
    `<div class="score ${s.id === myId ? 'me' : ''}">${escapeHtml(s.name)}: <b>${s.score}</b></div>`
  ).join('');
}

function renderCenter() {
  const el = $('centerCard');
  el.innerHTML = '';
  centerCard.forEach(sym => el.appendChild(makeSymbol(sym, false)));
}

function renderMine() {
  const el = $('myCard');
  el.innerHTML = '';
  myCard.forEach(sym => el.appendChild(makeSymbol(sym, true)));
}

function makeSymbol(idx, clickable) {
  const div = document.createElement('div');
  div.className = 'symbol';
  div.textContent = EMOJIS[idx];
  if (clickable) {
    div.onclick = () => {
      if (gameState !== 'playing') return;
      send({ type: 'click_symbol', symbol: idx });
    };
  }
  return div;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}

function showBanner(text, ms = 1200, bad = false) {
  const b = $('banner');
  b.textContent = text;
  b.style.borderColor = bad ? 'var(--bad)' : 'var(--panel-border)';
  b.classList.add('show');
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.remove('show'), ms);
}

$('startBtn').onclick = () => send({ type: 'start_game' });
$('leaveBtn').onclick = () => {
  sessionStorage.removeItem('dobble_room');
  sessionStorage.removeItem('dobble_player_id');
  location.href = 'menu.html';
};

connect();
