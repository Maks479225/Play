const $ = (id) => document.getElementById(id);

const name = sessionStorage.getItem('dobble_name') || localStorage.getItem('dobble_name');
if (!name) location.href = 'index.html';
$('menuName').textContent = name;

$('changeName').onclick = () => {
  sessionStorage.removeItem('dobble_name');
  location.href = 'index.html';
};

let ws = null;
const queue = [];

function setStatus(text) {
  $('menuMsg').textContent = text || '';
}

function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);

  ws.onopen = () => {
    setStatus('');
    while (queue.length) ws.send(JSON.stringify(queue.shift()));
  };

  ws.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    handle(msg);
  };

  ws.onerror = () => {
    setStatus('Ошибка соединения с сервером');
  };

  ws.onclose = () => {
    setStatus('Соединение потеряно, переподключаюсь…');
    setTimeout(connect, 1500);
  };
}

function send(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  } else {
    queue.push(msg);
    if (!ws || ws.readyState === WebSocket.CLOSED) connect();
    setStatus('Соединяюсь с сервером…');
  }
}

function handle(msg) {
  if (msg.type === 'room_created' || msg.type === 'room_joined') {
    sessionStorage.setItem('dobble_room', msg.code);
    sessionStorage.setItem('dobble_player_id', String(msg.playerId));
    location.href = 'game.html';
    return;
  }
  if (msg.type === 'error') {
    setStatus(msg.message);
  }
}

$('createPublic').onclick = () => {
  setStatus('');
  send({ type: 'create_room', isPublic: true, name });
};
$('createPrivate').onclick = () => {
  setStatus('');
  send({ type: 'create_room', isPublic: false, name });
};
$('joinRandom').onclick = () => {
  setStatus('');
  send({ type: 'join_random', name });
};
$('joinCode').onclick = () => {
  const code = $('codeInput').value.trim().toUpperCase();
  if (code.length !== 4) {
    setStatus('Код из 4 символов');
    return;
  }
  setStatus('');
  send({ type: 'join_code', code, name });
};
$('codeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('joinCode').click();
});

connect();
