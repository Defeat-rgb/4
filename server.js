'use strict';
// Palabre v2 : Carrefour (hub), salons publics/privés, parties, réactions, événements, distinctions.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const village = require('./village');

const PORT = Number(process.env.PORT || 3000);
const SPEED = Number(process.env.SPEED || 1);
const MIN_PLAYERS = Math.max(2, Number(process.env.MIN_PLAYERS || 5));
const MAX_PLAYERS = 8;
const START_CAISSE = 30000;
const THEFT = 6000;
const D = {
  cotis: 6000 / SPEED,
  night: 15000 / SPEED,
  day: 90000 / SPEED,
  vote: 30000 / SPEED,
  result: 9000 / SPEED,
  countdown: 15000 / SPEED,
  botFillAfter: 20000 / SPEED,
  roomTtlEnd: 900000 / SPEED
};

const BOT_NAMES = ['Mama Rose', 'Pa Joseph', 'Aïcha', 'Brice', 'Tantine Léa', 'Ngono', 'Samuel', 'Fatou', 'Kevin', 'Mireille'];
const ACC = ['{t}, tu étais où cette nuit ?', 'Moi je dis que c\'est {t}. Il parle trop peu.', '{t} change de sujet à chaque fois, ça me gêne.', 'Regardez {t} : il évite nos regards.', 'Je ne fais pas confiance à {t}.'];
const DEF = ['Je suis innocent, je le jure sur ma mère !', 'Pourquoi moi ? Regardez plutôt les autres.', 'Je n\'ai jamais touché à la caisse !'];
const NEU = ['Restons calmes, on ne va pas se tromper.', 'Quelqu\'un a vu quelque chose cette nuit ?', 'La caisse fond vite, il faut décider.', 'Je n\'accuse personne sans preuve.'];
const GESTES = ['salue', 'applaudit', 'rit', 'mefiance', 'pointe', 'cache', 'pleure', 'celebre', 'etonne'];
const N_EMOJI = 14;            // indices 0..13 (liste affichée côté client)
const SUPPORT_EMOJI = [6, 7, 8]; // 🤝 👏 ❤️
const EVENT_PROB = process.env.EVENT_PROB != null ? Number(process.env.EVENT_PROB) : 0.5;
const EVENT_TYPES = ['registre', 'rumeur', 'temoin', 'soupcon'];

const rooms = new Map();   // id -> room
const byCode = new Map();  // code -> room
const tokens = new Map();  // token -> { room, id }
const users = new Map();   // pub -> ws
const hubChat = [];
let hubSeq = 0;
const hubReports = new Map(); // pub -> Set(reporter pub)
const hubMuted = new Map();   // pub -> until
let hubDirty = true;

const rnd = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const fmt = n => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' F';
const rid = n => crypto.randomBytes(n).toString('hex');
const clampInt = (v, lo, hi, d) => { v = Math.floor(Number(v)); return Number.isFinite(v) && v >= lo && v <= hi ? v : d; };
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

function sanitizeName(s) {
  const clean = String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  return clean || 'Joueur' + Math.floor(Math.random() * 900 + 100);
}
function sanitizeAv(a) {
  a = a && typeof a === 'object' ? a : {};
  return { skin: clampInt(a.skin, 0, 4, 2), style: clampInt(a.style, 0, 2, 0), cloth: clampInt(a.cloth, 0, 7, 0), wrap: clampInt(a.wrap, 0, 7, 0), eye: clampInt(a.eye, 0, 1, 0), acc: clampInt(a.acc, 0, 5, 0) };
}
const pubOf = sid => crypto.createHash('sha256').update('palabre:' + sid).digest('hex').slice(0, 12);

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let k = 0; k < 50; k++) {
    let c = '';
    for (let i = 0; i < 5; i++) c += A[crypto.randomInt(A.length)];
    if (!byCode.has(c)) return c;
  }
  return rid(3).toUpperCase();
}

function newRoom(opts) {
  const code = newCode();
  const r = {
    id: rid(3), code, label: opts.label, priv: !!opts.priv, min: opts.min || MIN_PLAYERS, host: opts.host || null,
    players: [], phase: 'lobby', round: 0, caisse: START_CAISSE,
    chat: [], timer: null, botTimers: [], deadline: 0, countdownEnd: 0, created: Date.now(),
    thief: null, night: {}, votes: {}, ready: new Set(), lready: new Set(), used: {}, heat: {}, last: null, over: null,
    seq: 0, ttl: null, stats: {}, elims: [], events: [], event: null, rematch: new Set(), reports: {}
  };
  rooms.set(r.id, r);
  byCode.set(code, r);
  hubDirty = true;
  return r;
}
function dropRoom(room) {
  clearTimers(room);
  clearTimeout(room.ttl);
  clearTimeout(room.disc);
  rooms.delete(room.id);
  byCode.delete(room.code);
  for (const p of room.players) if (p.token) tokens.delete(p.token);
  hubDirty = true;
}

function uniqueName(room, base) {
  let name = base;
  let k = 2;
  const taken = n => room.players.some(p => p.name.toLowerCase() === n.toLowerCase());
  while (taken(name)) name = base.slice(0, 13) + ' ' + k++;
  return name;
}

function humans(room) { return room.players.filter(p => !p.bot); }
function auto(p) { return p.bot || !p.connected; }
function alive(room) { return room.players.filter(p => p.alive); }
function byId(room, id) { return room.players.find(p => p.id === id); }
function st(room, p) { return room.stats[p.id] || (room.stats[p.id] = { msgs: 0, points: 0, support: 0, emotes: 0, votesCast: 0, votesOnThief: 0, votesReceived: 0 }); }

function sys(room, text) { room.chat.push({ k: 'sys', text, ts: Date.now(), n: ++room.seq }); trim(room); }
function trim(room) { if (room.chat.length > 200) room.chat.splice(0, room.chat.length - 200); }
function say(room, p, kind, text) {
  room.chat.push({ k: kind, from: p ? p.id : null, pub: p ? p.pub : null, name: p ? p.name : null, text, ts: Date.now(), n: ++room.seq });
  trim(room);
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(obj)); } catch (e) { /* ignore */ } }
}

function viewFor(room, p) {
  const ended = room.phase === 'end';
  const now = Date.now();
  const players = room.players.map(q => ({
    id: q.id,
    pub: q.pub || null,
    name: q.name + (q.bot ? ' (bot)' : ''),
    bot: !!q.bot,
    av: q.av,
    lvl: q.lvl || 1,
    alive: q.alive,
    online: q.bot || q.connected,
    role: (ended || !q.alive || q.id === p.id) ? q.role : null,
    ready: room.phase === 'lobby' ? (q.bot || room.lready.has(q.id)) : room.ready.has(q.id),
    voted: room.phase === 'vote' && Object.prototype.hasOwnProperty.call(room.votes, q.id),
    spot: room.event && room.event.k === 'soupcon' && room.event.target === q.id && room.phase === 'day'
  }));
  const chat = room.chat.filter(m => m.k !== 'ghost' || !p.alive || ended).slice(-80);
  const hide = room.event && room.event.k === 'registre' && room.phase === 'day';
  return {
    t: 'state',
    now,
    room: room.id,
    code: room.code,
    label: room.label,
    priv: room.priv,
    host: room.host,
    phase: room.phase,
    round: room.round,
    caisse: hide ? null : room.caisse,
    contrib: room.phase === 'cotisation' ? Math.round(START_CAISSE / room.players.length) : 0,
    event: room.phase === 'day' && room.event ? { k: room.event.k, text: room.event.text, target: room.event.target || null } : null,
    deadline: room.deadline,
    countdownEnd: room.countdownEnd,
    canBots: room.phase === 'lobby' && now - room.created >= D.botFillAfter && room.players.length < room.min,
    min: room.min,
    max: MAX_PLAYERS,
    players,
    me: {
      id: p.id,
      pub: p.pub || null,
      name: p.name,
      alive: p.alive,
      role: p.role,
      muted: !!p.muted,
      sageResult: p.secret.sageResult || null,
      clue: p.secret.clue || null,
      rumor: p.secret.rumor || null,
      used: room.used[p.id] || {},
      vote: room.votes[p.id] || null,
      ready: room.phase === 'lobby' ? room.lready.has(p.id) : room.ready.has(p.id),
      rematch: room.rematch.has(p.id),
      sageChecked: room.night.sageDone === p.id
    },
    last: room.last,
    over: room.over,
    chat
  };
}

function push(room) {
  for (const p of room.players) {
    if (p.bot || !p.ws || p.ws.readyState !== 1) continue;
    send(p.ws, viewFor(room, p));
  }
}
function fx(room, obj) {
  obj.t = 'fx';
  for (const p of room.players) if (!p.bot && p.ws) send(p.ws, obj);
}

function clearTimers(room) {
  clearTimeout(room.timer);
  room.timer = null;
  room.botTimers.forEach(clearTimeout);
  room.botTimers = [];
}
function later(room, ms, fn) {
  const t = setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, Math.max(0, ms));
  room.botTimers.push(t);
}

function addPlayer(room, name, ws, bot) {
  const p = {
    id: 'p' + (room.players.length + 1) + rid(2), token: bot ? null : rid(16), name: uniqueName(room, name), ws: ws || null,
    pub: ws ? ws.pub : null, av: ws ? ws.av : sanitizeAv({ skin: Math.floor(Math.random() * 5), style: Math.floor(Math.random() * 3), cloth: Math.floor(Math.random() * 8), wrap: Math.floor(Math.random() * 8), eye: Math.floor(Math.random() * 2) }),
    lvl: ws ? ws.lvl : 1,
    bot: !!bot, connected: !bot, alive: true, role: null, secret: {}, lastChat: 0, lastFx: 0, muted: false
  };
  room.players.push(p);
  if (p.token) tokens.set(p.token, { room, id: p.id });
  hubDirty = true;
  return p;
}

function removePlayer(room, p) {
  room.players = room.players.filter(q => q !== p);
  room.lready.delete(p.id);
  if (p.token) tokens.delete(p.token);
  if (room.host && p.pub === room.host) {
    const nh = humans(room)[0];
    room.host = nh ? nh.pub : null;
  }
  hubDirty = true;
}

function maybeDestroy(room) {
  if (humans(room).length === 0) dropRoom(room);
}

function updateLobby(room) {
  if (room.phase !== 'lobby') return;
  const n = room.players.length;
  if (n >= MAX_PLAYERS) { startGame(room); return; }
  if (n >= room.min && !room.countdownEnd) {
    room.countdownEnd = Date.now() + D.countdown;
    clearTimeout(room.timer);
    room.timer = setTimeout(() => startGame(room), D.countdown);
    sys(room, 'Le village est au complet : la partie commence dans quelques secondes.');
  } else if (n < room.min && room.countdownEnd) {
    room.countdownEnd = 0;
    clearTimeout(room.timer);
    room.timer = null;
    sys(room, 'Un joueur est parti : on attend de nouveau des joueurs.');
  }
  hubDirty = true;
}

function enterRoom(ws, room) {
  if (ws.room) leave(ws);
  if (room.phase !== 'lobby') { send(ws, { t: 'notice', text: 'Cette partie a déjà commencé.' }); return; }
  if (room.players.length >= MAX_PLAYERS) { send(ws, { t: 'notice', text: 'Ce salon est complet.' }); return; }
  const p = addPlayer(room, ws.uname, ws, false);
  ws.player = p;
  ws.room = room;
  if (!room.host && !room.priv) room.host = null;
  sys(room, p.name + ' rejoint le village.');
  send(ws, { t: 'welcome', pub: ws.pub, token: p.token, id: p.id, code: room.code });
  updateLobby(room);
  push(room);
}

function quickPlay(ws) {
  let best = null;
  for (const r of rooms.values()) {
    if (r.priv || r.phase !== 'lobby' || r.players.length >= MAX_PLAYERS) continue;
    if (!best || r.players.length > best.players.length) best = r;
  }
  if (!best) best = newRoom({ label: 'Salon de ' + ws.uname, priv: false });
  enterRoom(ws, best);
}

function startGame(room) {
  if (room.phase !== 'lobby') return;
  clearTimers(room);
  room.countdownEnd = 0;
  const n = room.players.length;
  let roles = ['Voleur', 'Sage', 'Commère'];
  if (n >= 6) roles.push('Griot');
  while (roles.length < n) roles.push('Villageois');
  shuffle(roles);
  room.players.forEach((p, i) => { p.role = roles[i]; p.alive = true; p.secret = {}; room.heat[p.id] = 0; });
  room.thief = room.players.find(p => p.role === 'Voleur').id;
  room.caisse = START_CAISSE;
  room.round = 0;
  room.stats = {}; room.elims = []; room.events = []; room.event = null; room.over = null; room.last = null; room.rematch = new Set();
  room.phase = 'cotisation';
  room.deadline = Date.now() + D.cotis;
  sys(room, 'La partie commence. Chacun cotise ' + fmt(Math.round(START_CAISSE / n)) + ' : la caisse contient ' + fmt(START_CAISSE) + '. Un voleur se cache parmi vous.');
  room.timer = setTimeout(() => startNight(room), D.cotis);
  hubDirty = true;
  push(room);
}

function startNight(room) {
  clearTimers(room);
  room.round++;
  room.phase = 'night';
  room.night = {};
  room.event = null;
  room.ready = new Set();
  room.used = {};
  room.votes = {};
  const al = alive(room);
  for (const p of room.players) { p.secret.sageResult = null; p.secret.clue = null; p.secret.rumor = null; }
  for (const p of al) {
    if (p.role === 'Griot') {
      p.secret.clue = shuffle(al.filter(q => q.id !== p.id && q.id !== room.thief)).slice(0, 2).map(q => q.name);
    }
    if (p.role === 'Commère') {
      const non = al.filter(q => q.id !== p.id && q.id !== room.thief);
      const t = (Math.random() < 0.5 || non.length === 0) ? byId(room, room.thief) : rnd(non);
      p.secret.rumor = { id: t.id, name: t.name };
    }
  }
  room.deadline = Date.now() + D.night;
  sys(room, 'Nuit ' + room.round + ' : le village dort...');
  for (const p of al) {
    if (p.role === 'Sage' && auto(p)) later(room, D.night * 0.3, () => sageCheck(room, p, rnd(alive(room).filter(q => q.id !== p.id)).id));
  }
  room.timer = setTimeout(() => endNight(room), D.night);
  hubDirty = true;
  push(room);
}

function sageCheck(room, p, targetId) {
  if (room.phase !== 'night' || !p.alive || p.role !== 'Sage' || room.night.sageDone) return;
  const t = byId(room, targetId);
  if (!t || !t.alive || t.id === p.id) return;
  room.night.sageDone = p.id;
  p.secret.sageResult = { id: t.id, name: t.name, thief: t.id === room.thief };
  push(room);
}

function endNight(room) {
  if (room.phase !== 'night') return;
  room.caisse -= THEFT;
  if (room.caisse <= 0) {
    room.caisse = 0;
    sys(room, 'La caisse est vide. Le voleur a tout pris.');
    endGame(room, 'voleur');
    return;
  }
  startDay(room);
}

// Événement aléatoire : au plus 2 par partie, jamais le même deux fois, jamais au jour 1.
function rollEvent(room) {
  room.event = null;
  if (room.round < 2 || room.events.length >= 2 || Math.random() > EVENT_PROB) return;
  const free = EVENT_TYPES.filter(k => !room.events.includes(k));
  const k = rnd(free);
  const al = alive(room);
  const thief = byId(room, room.thief);
  const inn = al.filter(q => q.id !== room.thief);
  let ev = null;
  if (k === 'registre') {
    ev = { k, text: 'Le registre a disparu : personne ne sait combien il reste dans la caisse aujourd\'hui.' };
  } else if (k === 'rumeur' && inn.length) {
    const t = Math.random() < 0.5 ? thief : rnd(inn);
    ev = { k, target: t.id, text: 'Rumeur du marché (vraie ou fausse) : on a vu ' + t.name + ' compter une grosse liasse de billets.' };
    room.heat[t.id] = (room.heat[t.id] || 0) + 2;
  } else if (k === 'temoin' && inn.length > 1) {
    const t = rnd(inn);
    ev = { k, target: t.id, text: 'Un témoin surprise l\'affirme : ' + t.name + ' n\'est pas le voleur.' };
    room.heat[t.id] = (room.heat[t.id] || 0) - 3;
  } else if (k === 'soupcon' && al.length) {
    const t = rnd(al);
    ev = { k, target: t.id, text: 'Soupçon collectif : tous les regards se tournent vers ' + t.name + ' aujourd\'hui.' };
    room.heat[t.id] = (room.heat[t.id] || 0) + 1;
  }
  if (!ev) return;
  room.events.push(k);
  room.event = ev;
  sys(room, ev.text);
}

function startDay(room) {
  clearTimers(room);
  room.phase = 'day';
  room.ready = new Set();
  room.deadline = Date.now() + D.day;
  sys(room, 'Jour ' + room.round + ' : la caisse a perdu ' + fmt(THEFT) + '. Il reste ' + fmt(room.caisse) + '. Place à la palabre.');
  rollEvent(room);
  scheduleBots(room);
  room.timer = setTimeout(() => startVote(room), D.day);
  hubDirty = true;
  push(room);
}

function claimSage(room, p, target, thief) {
  say(room, p, 'claim', 'se déclare Sage : ' + target.name + (thief ? ' est le voleur !' : ' est innocent.'));
  room.heat[target.id] = (room.heat[target.id] || 0) + (thief ? 4 : -3) * (p.role === 'Sage' ? 1 : 0.5);
}

function doReveal(room, p) {
  const r = p.secret.sageResult;
  if (room.phase !== 'day' || !p.alive || p.role !== 'Sage' || !r) return;
  const u = room.used[p.id] = room.used[p.id] || {};
  if (u.reveal) return;
  const t = byId(room, r.id);
  if (!t) return;
  u.reveal = true;
  claimSage(room, p, t, r.thief);
  push(room);
}

function doClue(room, p) {
  if (room.phase !== 'day' || !p.alive || p.role !== 'Griot' || !p.secret.clue) return;
  const u = room.used[p.id] = room.used[p.id] || {};
  if (u.clue) return;
  u.clue = true;
  say(room, p, 'claim', 'prend la parole en Griot : le voleur n\'est ni ' + p.secret.clue[0] + ' ni ' + p.secret.clue[1] + '.');
  p.secret.clue.forEach(nm => { const q = room.players.find(x => x.name === nm); if (q) room.heat[q.id] = (room.heat[q.id] || 0) - 2; });
  push(room);
}

function doRumor(room, p) {
  if (room.phase !== 'day' || !p.alive || p.role !== 'Commère' || !p.secret.rumor) return;
  const u = room.used[p.id] = room.used[p.id] || {};
  if (u.rumor) return;
  u.rumor = true;
  say(room, null, 'rumor', 'On raconte qu\'on a vu ' + p.secret.rumor.name + ' rôder près de la caisse cette nuit.');
  room.heat[p.secret.rumor.id] = (room.heat[p.secret.rumor.id] || 0) + 2;
  push(room);
}

function doFake(room, p, targetId) {
  if (room.phase !== 'day' || !p.alive || p.role !== 'Voleur') return;
  const u = room.used[p.id] = room.used[p.id] || {};
  if (u.fake) return;
  const t = byId(room, targetId);
  if (!t || !t.alive || t.id === p.id) return;
  u.fake = true;
  claimSage(room, p, t, true);
  push(room);
}

function doPoint(room, p, targetId) {
  if ((room.phase !== 'day' && room.phase !== 'vote') || !p.alive) return false;
  const t = byId(room, targetId);
  if (!t || !t.alive || t.id === p.id) return false;
  st(room, p).points++;
  room.heat[t.id] = (room.heat[t.id] || 0) + 0.5;
  say(room, p, 'claim', 'pointe du doigt ' + t.name + '.');
  fx(room, { k: 'gesture', g: 'pointe', from: p.id, target: t.id });
  return true;
}

function botTalk(room, p) {
  if (room.phase !== 'day' || !p.alive) return;
  const others = alive(room).filter(q => q.id !== p.id);
  if (!others.length) return;
  const roll = Math.random();
  const top = others.slice().sort((a, b) => (room.heat[b.id] || 0) - (room.heat[a.id] || 0))[0];
  if ((room.heat[p.id] || 0) >= 2.5 && roll < 0.5) { say(room, p, 'chat', rnd(DEF)); room.heat[p.id] -= 0.7; }
  else if (p.role === 'Voleur') { const t = rnd(others); say(room, p, 'chat', rnd(ACC).replace('{t}', t.name)); room.heat[t.id] = (room.heat[t.id] || 0) + 0.8; }
  else if (roll < 0.65) { say(room, p, 'chat', rnd(ACC).replace('{t}', top.name)); room.heat[top.id] = (room.heat[top.id] || 0) + 0.8; }
  else { say(room, p, 'chat', rnd(NEU)); }
  if (Math.random() < 0.5) fx(room, { k: 'emoji', from: p.id, e: Math.floor(Math.random() * N_EMOJI) });
  push(room);
}

function scheduleBots(room) {
  const dd = D.day;
  for (const p of alive(room)) {
    if (!auto(p)) continue;
    if (p.role === 'Sage' && p.secret.sageResult) {
      const r = p.secret.sageResult;
      if (Math.random() < (r.thief ? 0.7 : 0.3)) later(room, dd * (0.1 + Math.random() * 0.3), () => doReveal(room, p));
    }
    if (p.role === 'Griot' && Math.random() < 0.5) later(room, dd * (0.1 + Math.random() * 0.4), () => doClue(room, p));
    if (p.role === 'Commère' && Math.random() < 0.5) later(room, dd * (0.1 + Math.random() * 0.4), () => doRumor(room, p));
    if (p.role === 'Voleur' && Math.random() < 0.3) later(room, dd * (0.2 + Math.random() * 0.4), () => {
      const t = rnd(alive(room).filter(q => q.id !== p.id));
      if (t) doFake(room, p, t.id);
    });
    const lines = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < lines; i++) later(room, dd * (0.08 + Math.random() * 0.7), () => botTalk(room, p));
  }
}

function startVote(room) {
  if (room.phase !== 'day') return;
  clearTimers(room);
  room.phase = 'vote';
  room.votes = {};
  room.ready = new Set();
  room.event = null;
  room.deadline = Date.now() + D.vote;
  sys(room, 'Le tambour s\'arrête. Place au vote.');
  for (const p of alive(room)) {
    if (!auto(p)) continue;
    later(room, D.vote * (0.1 + Math.random() * 0.5), () => botVote(room, p));
  }
  room.timer = setTimeout(() => resolveVote(room), D.vote);
  hubDirty = true;
  push(room);
}

function botVote(room, p) {
  if (room.phase !== 'vote' || !p.alive || room.votes[p.id]) return;
  const others = alive(room).filter(q => q.id !== p.id);
  if (!others.length) return;
  let target = null;
  if (p.role === 'Sage' && p.secret.sageResult && p.secret.sageResult.thief) {
    const t = byId(room, p.secret.sageResult.id);
    if (t && t.alive) target = t;
  }
  if (!target) {
    const sc = others.map(q => ({ q, s: (room.heat[q.id] || 0) + Math.random() * 1.5 })).sort((a, b) => b.s - a.s);
    target = sc[0].q;
  }
  castVote(room, p, target.id);
}

function castVote(room, p, targetId) {
  if (room.phase !== 'vote' || !p.alive) return;
  const t = byId(room, targetId);
  if (!t || !t.alive || t.id === p.id) return;
  room.votes[p.id] = t.id;
  const everyone = alive(room).every(q => Object.prototype.hasOwnProperty.call(room.votes, q.id));
  if (everyone) { clearTimeout(room.timer); room.timer = setTimeout(() => resolveVote(room), 600 / SPEED); }
  push(room);
}

function resolveVote(room) {
  if (room.phase !== 'vote') return;
  clearTimers(room);
  const cnt = {};
  const votes = [];
  for (const [vid, tid] of Object.entries(room.votes)) {
    const v = byId(room, vid), t = byId(room, tid);
    if (!v || !t) continue;
    cnt[tid] = (cnt[tid] || 0) + 1;
    votes.push({ from: v.name, to: t.name });
    const sv = st(room, v); sv.votesCast++;
    st(room, t).votesReceived++;
    if (tid === room.thief) sv.votesOnThief++;
    sys(room, v.name + ' vote contre ' + t.name + '.');
  }
  const counts = Object.entries(cnt).map(([id, c]) => ({ id, name: byId(room, id).name, c })).sort((a, b) => b.c - a.c);
  let out = null;
  if (counts.length) {
    const max = Math.max(...counts.map(x => x.c));
    out = byId(room, rnd(counts.filter(x => x.c === max)).id);
  }
  if (!out) {
    sys(room, 'Personne n\'a voté : personne n\'est éliminé.');
    room.last = { out: null, counts, votes };
  } else {
    out.alive = false;
    room.elims.push({ id: out.id, round: room.round, role: out.role });
    room.last = { out: { id: out.id, name: out.name, role: out.role }, counts, votes };
    sys(room, out.name + ' est éliminé. C\'était : ' + out.role + '.');
    if (out.id === room.thief) { endGame(room, 'village'); return; }
    if (alive(room).length <= 3) { endGame(room, 'voleur'); return; }
  }
  room.phase = 'result';
  room.deadline = Date.now() + D.result;
  room.timer = setTimeout(() => startNight(room), D.result);
  push(room);
}

// Distinctions calculées à partir des événements réels de la partie (joueurs humains uniquement).
function computeAwards(room) {
  const hs = room.players.filter(p => !p.bot);
  const S = p => st(room, p);
  const out = [];
  const taken = {};
  const give = (key, title, cand, val, detail) => {
    if (!cand.length) return;
    const best = cand.slice().sort((a, b) => val(b) - val(a));
    const top = best.find(p => (taken[p.id] || 0) < 2);
    if (!top) return;
    taken[top.id] = (taken[top.id] || 0) + 1;
    out.push({ key, title, name: top.name, id: top.id, detail: detail(top) });
  };
  const inn = hs.filter(p => p.id !== room.thief);
  give('detective', 'Meilleur détective', inn.filter(p => S(p).votesOnThief >= 1), p => S(p).votesOnThief, p => 'a désigné le voleur ' + S(p).votesOnThief + ' fois');
  const thief = hs.find(p => p.id === room.thief);
  if (thief && room.elims.filter(e => e.id !== room.thief).length >= 2) {
    give('bluff', 'Roi du bluff', [thief], () => 1, () => 'a fait avaler ' + room.elims.filter(e => e.id !== room.thief).length + ' éliminations à tort au village');
  }
  give('accusateur', 'Plus grand accusateur', hs.filter(p => S(p).points >= 2), p => S(p).points, p => 'a pointé du doigt ' + S(p).points + ' fois');
  give('suspect', 'Le joueur le plus suspect', hs.filter(p => S(p).votesReceived >= 2), p => S(p).votesReceived, p => S(p).votesReceived + ' votes reçus');
  give('defenseur', 'Défenseur de l\'année', hs.filter(p => S(p).support >= 2), p => S(p).support, p => S(p).support + ' réactions de soutien');
  if (hs.length >= 3) {
    give('bavard', 'Le moulin à paroles', hs.filter(p => S(p).msgs >= 4), p => S(p).msgs, p => S(p).msgs + ' messages');
    const quiet = hs.slice().sort((a, b) => S(a).msgs - S(b).msgs);
    if (quiet.length && S(quiet[0]).msgs <= 1 && hs.some(p => S(p).msgs >= 4)) give('discret', 'Le plus discret', [quiet[0]], () => 1, p => S(p).msgs + ' message(s) seulement');
  }
  const firstElim = room.elims.find(e => e.id !== room.thief);
  if (firstElim) { const v = byId(room, firstElim.id); if (v && !v.bot) give('victime', 'Victime de l\'injustice', [v], () => 1, () => 'éliminé à tort, il était innocent'); }
  return out.slice(0, 5);
}

function endGame(room, winner) {
  clearTimers(room);
  room.phase = 'end';
  room.deadline = 0;
  room.event = null;
  const th = byId(room, room.thief);
  const awards = computeAwards(room);
  const table = room.players.map(p => { const s = st(room, p); return { id: p.id, name: p.name + (p.bot ? ' (bot)' : ''), role: p.role, alive: p.alive, msgs: s.msgs, points: s.points, votesCast: s.votesCast, votesReceived: s.votesReceived, emotes: s.emotes }; });
  room.over = {
    winner, at: Date.now(), thief: th.name, rounds: room.round, events: room.events.slice(),
    wrong: room.elims.filter(e => e.id !== room.thief).length,
    roles: room.players.map(p => ({ id: p.id, name: p.name + (p.bot ? ' (bot)' : ''), role: p.role, alive: p.alive })),
    awards, table
  };
  sys(room, winner === 'village'
    ? 'Le voleur est démasqué : ' + th.name + ' ! Le village gagne.'
    : 'Le voleur, ' + th.name + ', l\'emporte. Le village a perdu.');
  sys(room, 'Après-match : discutez, réagissez, ajoutez-vous en amis ou relancez une partie ensemble.');
  clearTimeout(room.ttl);
  room.ttl = setTimeout(() => {
    for (const p of humans(room)) { if (p.ws) { p.ws.player = null; p.ws.room = null; send(p.ws, { t: 'closed' }); } }
    dropRoom(room);
  }, D.roomTtlEnd);
  hubDirty = true;
  push(room);
}

function resetForRematch(room) {
  clearTimeout(room.ttl);
  clearTimers(room);
  for (const p of room.players.slice()) { if (p.bot || !p.connected) removePlayer(room, p); }
  room.phase = 'lobby';
  room.round = 0; room.over = null; room.last = null; room.event = null; room.events = []; room.elims = [];
  room.votes = {}; room.ready = new Set(); room.lready = new Set(); room.rematch = new Set(); room.stats = {};
  room.countdownEnd = 0; room.created = Date.now(); room.caisse = START_CAISSE;
  for (const p of room.players) { p.alive = true; p.role = null; p.secret = {}; }
  sys(room, 'Nouvelle partie avec le même groupe !');
  updateLobby(room);
  hubDirty = true;
  push(room);
}

function allHumansReady(room) {
  const hs = alive(room).filter(p => !auto(p));
  return hs.length > 0 && hs.every(p => room.ready.has(p.id));
}

/* ---------- Carrefour (hub) ---------- */
function mutual(ws, pub) {
  const o = users.get(pub);
  return o && o.friends && o.friends.has(ws.pub) && ws.friends.has(pub) ? o : null;
}

function hubView(ws) {
  const list = [];
  for (const o of users.values()) {
    if (list.length >= 40) break;
    if (!o.room) list.push({ pub: o.pub, name: o.uname, av: o.av, lvl: o.lvl });
  }
  const rl = [];
  for (const r of rooms.values()) {
    if (r.priv) continue;
    rl.push({ code: r.code, label: r.label, n: r.players.length, max: MAX_PLAYERS, min: r.min, phase: r.phase, countdownEnd: r.countdownEnd, round: r.round });
  }
  const order = { lobby: 0, cotisation: 1, night: 1, day: 1, vote: 1, result: 1, end: 2 };
  rl.sort((a, b) => (order[a.phase] - order[b.phase]) || (b.n - a.n));
  const fr = [];
  for (const pub of ws.friends) {
    const o = mutual(ws, pub);
    if (o) fr.push({ pub, name: o.uname, av: o.av, lvl: o.lvl, online: true, where: o.room ? { code: o.room.code, phase: o.room.phase, joinable: o.room.phase === 'lobby' && o.room.players.length < MAX_PLAYERS } : null });
    else fr.push({ pub, online: false });
  }
  return { t: 'hub', now: Date.now(), online: users.size, here: list, rooms: rl.slice(0, 30), chat: hubChat.slice(-50), friends: fr, me: { pub: ws.pub, name: ws.uname, muted: (hubMuted.get(ws.pub) || 0) > Date.now() } };
}

function pushHubs() {
  for (const ws of users.values()) if (!ws.room) send(ws, hubView(ws));
}

function handleHello(ws, m) {
  if (ws.pub) return;
  const sid = typeof m.sid === 'string' ? m.sid.replace(/[^\w-]/g, '').slice(0, 64) : '';
  if (sid.length < 12) { send(ws, { t: 'notice', text: 'Identifiant invalide.' }); return; }
  ws.pub = pubOf(sid);
  ws.uname = sanitizeName(m.name);
  ws.av = sanitizeAv(m.av);
  ws.lvl = clampInt(m.lvl, 1, 99, 1);
  if (m.mode === 'village') { ws.vmode = true; ws.friends = new Set(); send(ws, { t: 'welcome', pub: ws.pub }); return; }
  ws.friends = new Set(Array.isArray(m.friends) ? m.friends.filter(x => typeof x === 'string' && /^[0-9a-f]{12}$/.test(x)).slice(0, 100) : []);
  const old = users.get(ws.pub);
  if (old && old !== ws) { old.replaced = true; try { old.close(); } catch (e) { /* ignore */ } }
  users.set(ws.pub, ws);
  const known = typeof m.token === 'string' ? tokens.get(m.token) : null;
  if (known && rooms.has(known.room.id)) {
    const room = known.room;
    const p = byId(room, known.id);
    if (p && p.pub === ws.pub) {
      if (p.ws && p.ws !== ws) { p.ws.player = null; p.ws.room = null; }
      p.ws = ws; p.connected = true;
      ws.player = p; ws.room = room;
      send(ws, { t: 'welcome', pub: ws.pub, token: p.token, id: p.id, code: room.code, resumed: true });
      push(room);
      hubDirty = true;
      return;
    }
  }
  if (m.token) send(ws, { t: 'nosession' });
  send(ws, { t: 'welcome', pub: ws.pub });
  send(ws, hubView(ws));
  hubDirty = true;
}

function handle(ws, m) {
  const t = m.t;
  if (t === 'hello') { handleHello(ws, m); return; }
  if (!ws.pub) return;
  if (ws.vmode) { if (String(t).charAt(0) === 'v') village.handle(ws, m); return; }
  const p = ws.player, room = ws.room;

  /* --- actions du Carrefour --- */
  if (!room) {
    if (t === 'profile') {
      ws.uname = sanitizeName(m.name); ws.av = sanitizeAv(m.av); ws.lvl = clampInt(m.lvl, 1, 99, ws.lvl || 1);
      hubDirty = true;
    } else if (t === 'friends') {
      ws.friends = new Set(Array.isArray(m.list) ? m.list.filter(x => typeof x === 'string' && /^[0-9a-f]{12}$/.test(x)).slice(0, 100) : []);
      hubDirty = true;
    } else if (t === 'hubchat') {
      const now = Date.now();
      if (now - (ws.lastHub || 0) < 1200) return;
      if ((hubMuted.get(ws.pub) || 0) > now) return;
      const text = cleanText(m.text, 160);
      if (!text) return;
      ws.lastHub = now;
      hubChat.push({ n: ++hubSeq, pub: ws.pub, name: ws.uname, text, ts: now });
      if (hubChat.length > 100) hubChat.splice(0, hubChat.length - 100);
      hubDirty = true;
    } else if (t === 'hubreport') {
      const target = String(m.pub || '');
      if (target === ws.pub || !users.has(target)) return;
      const set = hubReports.get(target) || new Set();
      set.add(ws.pub);
      hubReports.set(target, set);
      console.log('[signalement] hub', target, 'par', ws.pub);
      if (set.size >= 3) { hubMuted.set(target, Date.now() + 600000); hubReports.delete(target); }
      send(ws, { t: 'notice', text: 'Signalement envoyé. Merci.' });
    } else if (t === 'quick') {
      quickPlay(ws);
    } else if (t === 'create') {
      const r = newRoom({ label: (m.priv ? 'Salon privé de ' : 'Salon de ') + ws.uname, priv: !!m.priv, min: clampInt(m.min, MIN_PLAYERS, MAX_PLAYERS, MIN_PLAYERS), host: ws.pub });
      enterRoom(ws, r);
    } else if (t === 'join') {
      const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const r = byCode.get(code);
      if (!r) { send(ws, { t: 'notice', text: 'Aucun salon avec ce code.' }); return; }
      enterRoom(ws, r);
    } else if (t === 'joinfriend') {
      const o = mutual(ws, String(m.pub || ''));
      if (!o || !o.room) { send(ws, { t: 'notice', text: 'Cet ami n\'est pas dans un salon.' }); return; }
      enterRoom(ws, o.room);
    } else if (t === 'friendreq') {
      const target = String(m.pub || '');
      const o = users.get(target);
      if (!o || target === ws.pub) { send(ws, { t: 'notice', text: 'Ce joueur n\'est pas connecté : demande non envoyée.' }); return; }
      send(o, { t: 'friendreq', pub: ws.pub, name: ws.uname, av: ws.av });
      send(ws, { t: 'notice', text: 'Demande envoyée à ' + o.uname + '.' });
    }
    return;
  }

  /* --- actions dans un salon --- */
  if (!p || !rooms.has(room.id)) return;
  if (t === 'friendreq') {
    const target = String(m.pub || '');
    const q = room.players.find(x => x.pub === target && !x.bot);
    if (!q || !q.ws || q.pub === ws.pub) return;
    send(q.ws, { t: 'friendreq', pub: ws.pub, name: ws.uname, av: ws.av });
    send(ws, { t: 'notice', text: 'Demande envoyée à ' + q.name + '.' });
  } else if (t === 'invite') {
    const o = mutual(ws, String(m.pub || ''));
    if (!o || room.phase !== 'lobby') { send(ws, { t: 'notice', text: 'Invitation impossible (ami hors ligne ou pas encore ami mutuel).' }); return; }
    if (o.room) { send(ws, { t: 'notice', text: o.uname + ' est déjà dans un salon.' }); return; }
    send(o, { t: 'invite', code: room.code, from: ws.uname });
    send(ws, { t: 'notice', text: 'Invitation envoyée à ' + o.uname + '.' });
  } else if (t === 'chat') {
    const now = Date.now();
    if (now - p.lastChat < 700) return;
    const text = cleanText(m.text, 200);
    if (!text || room.phase === 'night') return;
    if (p.muted) { send(ws, { t: 'notice', text: 'Tu as été réduit au silence par les autres joueurs.' }); return; }
    p.lastChat = now;
    st(room, p).msgs++;
    say(room, p, p.alive || room.phase === 'lobby' || room.phase === 'end' || room.phase === 'cotisation' ? 'chat' : 'ghost', text);
    push(room);
  } else if (t === 'react') {
    const now = Date.now();
    if (now - p.lastFx < 350 || room.phase === 'night') return;
    const e = clampInt(m.e, 0, N_EMOJI - 1, -1);
    if (e < 0 || p.muted) return;
    p.lastFx = now;
    const s = st(room, p); s.emotes++;
    if (SUPPORT_EMOJI.includes(e)) s.support++;
    fx(room, { k: 'emoji', from: p.id, e });
  } else if (t === 'gesture') {
    const now = Date.now();
    if (now - p.lastFx < 500 || room.phase === 'night') return;
    const g = String(m.g || '');
    if (!GESTES.includes(g) || p.muted) return;
    p.lastFx = now;
    if (g === 'pointe') { doPoint(room, p, String(m.target || '')); push(room); return; }
    st(room, p).emotes++;
    fx(room, { k: 'gesture', g, from: p.id });
  } else if (t === 'report') {
    const target = String(m.pub || '');
    const q = room.players.find(x => x.pub === target && !x.bot);
    if (!q || q === p) return;
    const set = room.reports[target] = room.reports[target] || new Set();
    set.add(ws.pub);
    console.log('[signalement] salon', room.code, target, 'par', ws.pub);
    send(ws, { t: 'notice', text: 'Signalement envoyé. Merci.' });
    if (!q.muted && set.size >= Math.max(2, Math.ceil(humans(room).length / 2))) {
      q.muted = true;
      sys(room, q.name + ' a été signalé par plusieurs joueurs et est réduit au silence pour cette partie.');
      push(room);
    }
  } else if (t === 'bots') {
    if (room.phase !== 'lobby' || Date.now() - room.created < D.botFillAfter) return;
    while (room.players.length < room.min) {
      const used = new Set(room.players.map(q => q.name.replace(' (bot)', '')));
      const nm = BOT_NAMES.find(x => !used.has(x)) || 'Bot' + room.players.length;
      addPlayer(room, nm, null, true);
    }
    sys(room, 'Des joueurs simulés (bots) complètent le village.');
    updateLobby(room);
    push(room);
  } else if (t === 'start') {
    if (room.phase !== 'lobby' || room.host !== ws.pub || room.players.length < room.min) return;
    startGame(room);
  } else if (t === 'sage_check') {
    sageCheck(room, p, String(m.target || ''));
  } else if (t === 'reveal') { doReveal(room, p); }
  else if (t === 'clue') { doClue(room, p); }
  else if (t === 'rumor') { doRumor(room, p); }
  else if (t === 'fake') { doFake(room, p, String(m.target || '')); }
  else if (t === 'ready') {
    if (room.phase === 'lobby') {
      if (room.lready.has(p.id)) room.lready.delete(p.id); else room.lready.add(p.id);
      const hs = humans(room);
      if (room.players.length >= room.min && hs.every(q => room.lready.has(q.id))) {
        clearTimeout(room.timer);
        room.countdownEnd = Date.now() + 1200;
        room.timer = setTimeout(() => startGame(room), 1200);
      }
      push(room);
      return;
    }
    if (room.phase !== 'day' || !p.alive) return;
    if (room.ready.has(p.id)) room.ready.delete(p.id); else room.ready.add(p.id);
    if (allHumansReady(room)) { startVote(room); return; }
    push(room);
  } else if (t === 'vote') {
    castVote(room, p, String(m.target || ''));
  } else if (t === 'rematch') {
    if (room.phase !== 'end') return;
    if (room.rematch.has(p.id)) room.rematch.delete(p.id); else room.rematch.add(p.id);
    const con = humans(room).filter(q => q.connected);
    if (con.length && con.every(q => room.rematch.has(q.id))) { resetForRematch(room); return; }
    push(room);
  } else if (t === 'leave') {
    leave(ws);
    send(ws, { t: 'left' });
    send(ws, hubView(ws));
  }
}

function leave(ws) {
  const p = ws.player, room = ws.room;
  ws.player = null; ws.room = null;
  hubDirty = true;
  if (!p || !room) return;
  if (room.phase === 'lobby') {
    removePlayer(room, p);
    sys(room, p.name + ' quitte le village.');
    updateLobby(room);
    push(room);
  } else {
    p.connected = false;
    p.ws = null;
    if (p.token) tokens.delete(p.token);
    p.token = null;
    if (room.phase === 'end') removePlayer(room, p);
    else sys(room, p.name + ' a quitté la partie : un bot prend sa place.');
    push(room);
  }
  maybeDestroy(room);
}

function onClose(ws) {
  if (ws.vmode) { village.onClose(ws); return; }
  if (ws.pub && users.get(ws.pub) === ws) users.delete(ws.pub);
  hubDirty = true;
  const p = ws.player, room = ws.room;
  if (!p || !room) return;
  if (p.ws !== ws) return;
  p.connected = false;
  p.ws = null;
  if (room.phase === 'lobby') {
    removePlayer(room, p);
    sys(room, p.name + ' quitte le village.');
    updateLobby(room);
    push(room);
    maybeDestroy(room);
    return;
  }
  if (room.phase !== 'end') {
    sys(room, p.name + ' est déconnecté : un bot joue à sa place en attendant.');
    push(room);
  }
  if (humans(room).every(q => !q.connected)) {
    clearTimeout(room.disc);
    room.disc = setTimeout(() => {
      if (rooms.has(room.id) && humans(room).every(q => !q.connected)) dropRoom(room);
    }, 60000 / SPEED);
  }
}

setInterval(() => {
  for (const room of rooms.values()) if (room.phase === 'lobby') push(room);
  hubDirty = true;
}, Math.max(500, 5000 / SPEED));
setInterval(() => { if (hubDirty) { hubDirty = false; pushHubs(); } }, 1000);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok'); return; }
  let file = url === '/' ? '/index.html' : url;
  file = path.normalize(file).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(__dirname, 'public', file);
  if (!full.startsWith(path.join(__dirname, 'public'))) { res.writeHead(403); res.end(); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end('Introuvable'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

village.init({ cleanText, clampInt, sanitizeAv, sanitizeName });
const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', ws => {
  ws.isAlive = true;
  ws.bucket = 20; ws.bucketAt = Date.now();
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    const now = Date.now();
    ws.bucket = Math.min(20, ws.bucket + (now - ws.bucketAt) / 100); ws.bucketAt = now;
    if (ws.bucket < 1) return;
    ws.bucket -= 1;
    let m;
    try { m = JSON.parse(raw.toString()); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    try { handle(ws, m); } catch (e) { console.error(e); }
  });
  ws.on('close', () => onClose(ws));
  ws.on('error', () => {});
});
setInterval(() => {
  wss.clients.forEach(ws => {
    if (!ws.isAlive) { ws.terminate(); return; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) { /* ignore */ }
  });
}, 30000);

if (require.main === module) {
  server.listen(PORT, () => console.log('Palabre en écoute sur le port ' + PORT));
}
module.exports = { server, rooms, users };
