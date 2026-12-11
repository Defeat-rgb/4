'use strict';
// Tests automatiques du serveur Palabre v2 (clients simulés). Lancer : npm test
const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

const PORT = 3111;
const URL = 'ws://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
function ok(cond, msg) { if (!cond) { failures++; console.log('  ÉCHEC : ' + msg); } else console.log('  ok : ' + msg); }

async function until(fn, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(25); }
  throw new Error('Timeout : ' + label);
}

function client(name, opts) {
  opts = opts || {};
  const c = { name, sid: opts.sid || crypto.randomBytes(12).toString('hex'), state: null, hub: null, fxs: [], notices: [], reqs: [], invites: [], welcome: null, auto: opts.auto !== false, passive: !!opts.passive, friends: opts.friends || [], log: [], token: null, closed: false };
  c.ws = new WebSocket(URL);
  c.send = o => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
  c.ws.on('open', () => c.send({ t: 'hello', sid: c.sid, name, av: { skin: 1, style: 2, cloth: 3, wrap: 4, eye: 1, acc: 2 }, lvl: 3, friends: c.friends, token: opts.token }));
  c.ws.on('close', () => { c.closed = true; });
  c.ws.on('message', raw => {
    const m = JSON.parse(raw.toString());
    if (m.t === 'welcome') { c.welcome = m; if (m.token) c.token = m.token; }
    else if (m.t === 'hub') c.hub = m;
    else if (m.t === 'fx') c.fxs.push(m);
    else if (m.t === 'notice') c.notices.push(m.text);
    else if (m.t === 'friendreq') c.reqs.push(m);
    else if (m.t === 'invite') c.invites.push(m);
    else if (m.t === 'nosession') c.nosession = true;
    else if (m.t === 'left') c.state = null;
    else if (m.t === 'state') { c.state = m; c.log.push(m.phase); if (c.auto) act(c, m); }
  });
  return c;
}
const lastActed = new WeakMap();
function act(c, s) {
  const key = s.phase + ':' + s.round + ':' + (s.me.sageChecked ? 1 : 0) + ':' + (s.me.vote || '') + ':' + s.me.ready;
  if (lastActed.get(c) === key) return;
  lastActed.set(c, key);
  const others = s.players.filter(p => p.alive && p.id !== s.me.id);
  if (s.phase === 'night' && s.me.alive && s.me.role === 'Sage' && !s.me.sageChecked && others.length) c.send({ t: 'sage_check', target: others[0].id });
  else if (s.phase === 'day' && s.me.alive && !c.passive) { c.send({ t: 'chat', text: 'Bonjour de ' + c.name }); setTimeout(() => c.send({ t: 'gesture', g: 'pointe', target: others[0] && others[0].id }), 60); setTimeout(() => c.send({ t: 'react', e: 6 }), 120); setTimeout(() => c.send({ t: 'react', e: 8 }), 600); setTimeout(() => c.send({ t: 'ready' }), 800); }
  else if (s.phase === 'vote' && s.me.alive && !c.passive && others.length) c.send({ t: 'vote', target: others[Math.floor(Math.random() * others.length)].id });
}

async function main() {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), SPEED: '40', EVENT_PROB: '1' }), stdio: 'inherit' });
  await sleep(700);
  try {
    console.log('T1 Carrefour : connexion, salons, partie complète à 5 humains');
    const cs = ['Awa', 'Bako', 'Chantal', 'Dieudonné', 'Estelle'].map(n => client(n));
    await until(() => cs.every(c => c.hub), 3000, 'hub reçu');
    await until(() => cs[0].hub.online >= 5, 4000, 'compteur en ligne');
    ok(true, 'le Carrefour compte les joueurs connectés (' + cs[0].hub.online + ')');
    ok(cs[0].welcome.pub && /^[0-9a-f]{12}$/.test(cs[0].welcome.pub), 'identifiant public dérivé (pas le secret)');
    cs[0].send({ t: 'create', priv: false });
    await until(() => cs[0].state && cs[0].state.phase === 'lobby', 2000, 'salon créé');
    const code = cs[0].state.code;
    await until(() => cs[1].hub && cs[1].hub.rooms.some(r => r.code === code), 4000, 'salon public listé');
    ok(true, 'le salon public apparaît dans la liste des autres joueurs');
    for (let i = 1; i < 5; i++) cs[i].send({ t: 'join', code });
    await until(() => cs[0].state.players.length === 5, 3000, '5 joueurs');
    ok(cs[0].state.players.every(p => p.av && p.lvl === 3), 'avatars et niveaux visibles dans le salon');
    cs[0].send({ t: 'react', e: 3 });
    await until(() => cs[3].fxs.some(f => f.k === 'emoji' && f.e === 3), 2000, 'réaction synchronisée');
    ok(true, 'les réactions du salon sont reçues par les autres joueurs');
    await until(() => cs.every(c => c.state && c.state.phase === 'cotisation'), 6000, 'cotisation (lancement automatique)');
    ok(cs[0].state.contrib === 6000, 'phase de cotisation : ' + cs[0].state.contrib + ' F par joueur');
    await until(() => cs.every(c => c.state && c.state.phase === 'end'), 60000, 'fin de partie');
    const s = cs[0].state;
    ok(s.over && (s.over.winner === 'village' || s.over.winner === 'voleur'), 'vainqueur : ' + s.over.winner);
    ok(s.over.roles.length === 5, 'rôles révélés en fin de partie');
    ok(Array.isArray(s.over.awards), 'distinctions calculées : ' + s.over.awards.map(a => a.title + ' (' + a.name + ')').join(', '));
    ok(s.over.table.every(r => typeof r.msgs === 'number'), 'statistiques de la partie présentes');
    const hist = cs.map(c => c.log.join(','));
    ok(hist.every(h => h.indexOf('night') >= 0 && h.indexOf('vote') >= 0), 'toutes les phases traversées par chaque client');
    // rejouer avec le même groupe
    cs.forEach(c => c.send({ t: 'rematch' }));
    await until(() => cs.every(c => c.state && c.state.phase === 'lobby'), 3000, 'rematch');
    ok(cs[0].state.players.length === 5, 'rejouer avec le même groupe : retour au salon à 5');
    await until(() => cs.every(c => c.state && c.state.phase === 'cotisation'), 6000, 'nouvelle partie');
    ok(true, 'la deuxième partie démarre automatiquement');
    cs.forEach(c => c.ws.close());
    await sleep(100);

    console.log('T2 Salon privé : code, prêt, signalement, secrets');
    const a = client('Ada', { auto: false }), b = client('Bem', { auto: false }), c3 = client('Cyr', { auto: false }), d = client('Dan', { auto: false }), e = client('Eli', { auto: false });
    const five = [a, b, c3, d, e];
    await until(() => five.every(x => x.hub), 3000, 'hub');
    a.send({ t: 'create', priv: true });
    const pc = await until(() => a.state && a.state.code, 2000, 'code privé');
    await sleep(1200);
    ok(!b.hub.rooms.some(r => r.code === pc), 'le salon privé n\'apparaît pas dans la liste publique');
    b.send({ t: 'join', code: 'ZZZZZ' });
    await until(() => b.notices.length, 1500, 'notice');
    ok(/code/i.test(b.notices[0]), 'code inconnu refusé avec un message');
    [b, c3, d, e].forEach(x => x.send({ t: 'join', code: pc.toLowerCase() }));
    await until(() => a.state.players.length === 5, 3000, '5 dans le privé');
    // signalement : 3 joueurs signalent Eli
    const eliPub = e.welcome.pub;
    [a, b, c3].forEach(x => x.send({ t: 'report', pub: eliPub }));
    await until(() => a.state.players.length === 5 && a.state.chat.some(m => /réduit au silence/.test(m.text || '')), 2000, 'mute');
    const before = a.state.chat.length;
    e.send({ t: 'chat', text: 'spam' });
    await sleep(300);
    ok(!a.state.chat.some(m => m.text === 'spam'), 'un joueur signalé par plusieurs est réduit au silence');
    ok(e.notices.some(t => /silence/.test(t)), 'le joueur muet est prévenu');
    void before;
    five.forEach(x => x.send({ t: 'ready' }));
    await until(() => a.state.phase === 'cotisation', 4000, 'lancement par "prêt"');
    ok(true, 'tous prêts : la partie se lance sans attendre le compte à rebours');
    await until(() => a.state.phase === 'night', 4000, 'nuit');
    // secrets : un seul voleur visible pour lui-même, pas pour les autres
    const roles = five.map(x => x.state.me.role);
    ok(roles.filter(r => r === 'Voleur').length === 1 && roles.includes('Sage') && roles.includes('Commère'), 'rôles distribués : ' + roles.join(','));
    ok(five.every(x => x.state.players.filter(p => p.role).length === 1), 'chaque joueur ne voit que son propre rôle');
    ok(five.every(x => !JSON.stringify(x.state).includes('"thief":"p')) , 'le voleur n\'est pas désigné dans les données envoyées');
    five.forEach(x => x.ws.close());
    await sleep(100);

    console.log('T3 Bots, reconnexion, après déconnexion');
    const solo = client('Solo', { passive: true });
    await until(() => solo.hub, 2000, 'hub');
    solo.send({ t: 'quick' });
    await until(() => solo.state && solo.state.phase === 'lobby', 2000, 'quick');
    await until(() => solo.state.canBots, 4000, 'bots possibles');
    solo.send({ t: 'bots' });
    await until(() => solo.state.players.length === 5, 2000, 'bots');
    ok(solo.state.players.filter(p => p.bot).every(p => /\(bot\)$/.test(p.name)), 'les bots sont clairement identifiés');
    await until(() => solo.state.phase === 'day', 20000, 'jour');
    const tok = solo.token, sid = solo.sid;
    solo.ws.close();
    await sleep(150);
    const back = client('Solo', { sid, token: tok, passive: true });
    await until(() => back.state && back.welcome && back.welcome.resumed, 2000, 'reprise');
    ok(back.state.me.role && back.state.phase !== 'lobby', 'reconnexion : reprise de la partie en cours en tant que ' + back.state.me.role);
    const thief = client('Intrus', { token: tok });
    await until(() => thief.nosession || thief.hub, 2000, 'faux jeton');
    ok(thief.state === null, 'un jeton volé avec un autre identifiant ne reprend pas la place');
    back.ws.close(); thief.ws.close();

    console.log('T4 Amis : demande, mutualité, invitation, Maquis');
    const f1 = client('Fa', { auto: false }), f2 = client('Fb', { auto: false });
    await until(() => f1.welcome && f2.welcome, 2000, 'welcome');
    f1.send({ t: 'friendreq', pub: f2.welcome.pub });
    await until(() => f2.reqs.length, 2000, 'demande reçue');
    ok(f2.reqs[0].name === 'Fa', 'la demande d\'ami arrive au destinataire');
    f1.send({ t: 'friends', list: [f2.welcome.pub] });
    await sleep(1200);
    ok(f1.hub.friends[0] && !f1.hub.friends[0].online, 'ami non mutuel : présence cachée');
    f2.send({ t: 'friends', list: [f1.welcome.pub] });
    await until(() => f1.hub.friends[0] && f1.hub.friends[0].online, 4000, 'présence mutuelle');
    ok(true, 'ami mutuel : présence visible');
    f1.send({ t: 'create', priv: true });
    await until(() => f1.state && f1.state.code, 2000, 'salon ami');
    f1.send({ t: 'invite', pub: f2.welcome.pub });
    await until(() => f2.invites.length, 2000, 'invitation');
    f2.send({ t: 'join', code: f2.invites[0].code });
    await until(() => f2.state && f2.state.players.length === 2, 2000, 'rejoint');
    ok(true, 'invitation reçue et acceptée : les deux amis sont dans le même salon');
    f1.send({ t: 'leave' }); f2.send({ t: 'leave' });
    await until(() => f1.hub && !f1.state, 2000, 'retour carrefour');
    f1.send({ t: 'hubchat', text: 'Salut le Maquis <b>x</b>' });
    await until(() => f2.hub && f2.hub.chat.some(m => m.name === 'Fa'), 4000, 'maquis');
    ok(true, 'le chat du Maquis est partagé entre les joueurs du Carrefour');
    f1.ws.close(); f2.ws.close();

    console.log('T5 Événements aléatoires (probabilité forcée à 1 pour le test)');
    let seen = null;
    for (let g = 0; g < 6 && !seen; g++) {
      const sc = client('Ev' + g, { passive: true });
      await until(() => sc.hub, 2000, 'hub');
      sc.send({ t: 'create', priv: true });
      await until(() => sc.state && sc.state.canBots, 4000, 'bots possibles');
      sc.send({ t: 'bots' });
      try {
        await until(() => (sc.state.phase === 'day' && sc.state.event) || sc.state.phase === 'end', 20000, 'événement');
        if (sc.state.event) seen = sc.state.event;
      } catch (e) { /* partie suivante */ }
      sc.ws.close();
      await sleep(80);
    }
    ok(seen && ['registre', 'rumeur', 'temoin', 'soupcon'].includes(seen.k), 'un événement aléatoire est annoncé au jour 2 ou plus : ' + (seen ? seen.k : 'aucun'));

    console.log('T6 Robustesse');
    const w = new WebSocket(URL);
    await new Promise(r => w.on('open', r));
    for (let i = 0; i < 80; i++) w.send(JSON.stringify({ t: 'hubchat', text: 'x' }));
    w.send('pas du json'); w.send(JSON.stringify({ t: 'hello', sid: 'a' }));
    w.send(Buffer.alloc(9000, 65));
    await sleep(300);
    const res = await new Promise(r => require('http').get('http://127.0.0.1:' + PORT + '/health', x => { let s = ''; x.on('data', d => s += d); x.on('end', () => r(s)); }));
    ok(res === 'ok', 'le serveur reste en vie après des messages invalides');
    w.close();
  } catch (err) {
    failures++;
    console.log('ERREUR : ' + err.message);
  } finally {
    srv.kill();
  }
  console.log(failures ? '\n' + failures + ' échec(s)' : '\nTous les tests passent');
  process.exit(failures ? 1 : 0);
}
main();
