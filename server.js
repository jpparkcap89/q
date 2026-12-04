// 편나누기 프로토타입 서버 (외부 패키지 없음)
// 실행: node server.js  → 같은 Wi-Fi의 휴대폰에서 표시된 주소로 접속
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 30;
const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6시간 지나면 방 삭제

/** rooms: code -> { code, hostKey, players:[{id,name}], result, round, createdAt, updatedAt } */
const rooms = new Map();

function lanAddress() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  const all = Object.values(os.networkInterfaces()).flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
  // 사설망(공유기) 주소 우선: 192.168.x → 10.x → 172.16~31.x
  const rank = (ip) => ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  all.sort((a, b) => rank(a.address) - rank(b.address));
  return all[0] ? all[0].address : 'localhost';
}

function newCode() {
  for (let i = 0; i < 1000; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  throw new Error('방 번호를 만들 수 없습니다');
}

const id = () => crypto.randomBytes(8).toString('hex');

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function split(players) {
  const s = shuffle(players);
  const referee = s.length % 2 === 1 ? s.shift() : null;
  const half = s.length / 2;
  return { teamA: s.slice(0, half), teamB: s.slice(half), referee };
}

function publicRoom(room) {
  return {
    code: room.code,
    players: room.players,
    result: room.result,
    round: room.round,
    startedAt: room.startedAt || 0, // 모든 기기가 같은 시각에 셔플 연출을 시작하도록
    serverNow: Date.now(),
    updatedAt: room.updatedAt,
  };
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e4) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}

function cleanName(n) {
  return String(n || '').trim().replace(/\s+/g, ' ').slice(0, 12);
}

function touch(room) { room.updatedAt = Date.now(); }

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]

  if (req.method === 'GET' && parts[1] === 'info') {
    return send(res, 200, { baseUrl: `http://${lanAddress()}:${PORT}` });
  }

  // POST /api/rooms  → 방 만들기
  if (req.method === 'POST' && parts.length === 2 && parts[1] === 'rooms') {
    const code = newCode();
    const room = { code, hostKey: id(), players: [], result: null, round: 0, createdAt: Date.now() };
    touch(room);
    rooms.set(code, room);
    return send(res, 201, { code, hostKey: room.hostKey });
  }

  if (parts[1] !== 'rooms' || !parts[2]) return send(res, 404, { error: '없는 주소입니다' });
  const room = rooms.get(parts[2]);
  if (!room) return send(res, 404, { error: '방을 찾을 수 없어요. 방 번호를 확인해 주세요.' });
  const action = parts[3];

  if (req.method === 'GET' && !action) return send(res, 200, publicRoom(room));

  const body = await readBody(req);
  const isHost = body.hostKey && body.hostKey === room.hostKey;

  if (req.method === 'POST' && action === 'join') {
    const name = cleanName(body.name);
    if (!name) return send(res, 400, { error: '이름을 입력해 주세요.' });
    // 같은 기기 재입장 → 이름만 갱신
    const existing = body.playerId && room.players.find((p) => p.id === body.playerId);
    if (existing) { existing.name = name; touch(room); return send(res, 200, { playerId: existing.id }); }
    if (room.players.some((p) => p.name === name)) return send(res, 409, { error: '같은 이름이 이미 있어요. 다른 이름을 써 주세요.' });
    if (room.players.length >= MAX_PLAYERS) return send(res, 409, { error: '방이 가득 찼어요.' });
    const player = { id: id(), name };
    room.players.push(player);
    touch(room);
    return send(res, 201, { playerId: player.id });
  }

  if (req.method === 'POST' && action === 'leave') {
    // 본인 퇴장(playerId는 본인만 앎) 또는 방장이 내보내기
    const before = room.players.length;
    room.players = room.players.filter((p) => p.id !== body.playerId);
    if (room.players.length !== before) { room.result = null; touch(room); }
    return send(res, 200, publicRoom(room));
  }

  if (req.method === 'POST' && action === 'split') {
    if (!isHost) return send(res, 403, { error: '방장만 편을 나눌 수 있어요.' });
    if (room.players.length < 2) return send(res, 400, { error: '2명 이상 모여야 나눌 수 있어요.' });
    room.result = split(room.players);
    room.round += 1;
    room.startedAt = Date.now() + 1200; // 폴링(1초) 지연을 감안해 1.2초 뒤 모든 기기가 동시에 시작
    touch(room);
    return send(res, 200, publicRoom(room));
  }

  if (req.method === 'POST' && action === 'reset') {
    if (!isHost) return send(res, 403, { error: '방장만 할 수 있어요.' });
    room.result = null;
    // all: true → 참가자까지 모두 내보내고 처음 상태로 (방 번호·QR은 그대로)
    if (body.all) { room.players = []; room.round = 0; }
    touch(room);
    return send(res, 200, publicRoom(room));
  }

  return send(res, 404, { error: '없는 주소입니다' });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const file = path.join(__dirname, 'public', url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
    if (!file.startsWith(path.join(__dirname, 'public'))) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) if (now - room.updatedAt > ROOM_TTL_MS) rooms.delete(code);
}, 10 * 60 * 1000).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`편나누기 서버 실행 중`);
  console.log(`  이 PC:        http://localhost:${PORT}`);
  console.log(`  같은 Wi-Fi:   http://${lanAddress()}:${PORT}`);
});
