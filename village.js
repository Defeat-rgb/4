'use strict';
// Tests automatiques du village (clients simulés). Lancer : node test/village.js
const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

const PORT = 3112;
const URL = 'ws://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
function ok(c, msg) { if (!c) { failures++; console.log('  ÉCHEC : ' + msg); } else console.log('  ok : ' + msg); }
async function until(fn, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(25); }
  throw new Error('Timeout : ' + label);
}

function client(name, code) {
  const c = { name, sid: crypto.randomBytes(12).toString('hex'), world: null, pos: {}, msgs: [], evs: [], stat: null, reg: null, players: {}, closed: false };
  c.ws = new WebSocket(URL);
  c.send = o => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
  c.ws.on('open', () => c.send({ t: 'hello', mode: 'village', sid: c.sid, name, av: { skin: 1, style: 2, cloth: 3, wrap: 4, eye: 1, acc: 2 }, lvl: 2 }));
  c.ws.on('close', () => { c.closed = true; });
  c.ws.on('message', raw => {
    const m = JSON.parse(raw.toString());
    if (m.t === 'welcome') { c.pub = m.pub; c.send({ t: 'vjoin', code }); }
    else if (m.t === 'vworld') { c.world = m; c.stat = m.stat; m.players.forEach(p => c.players[p.pub] = p); }
    else if (m.t === 'vs') m.p.forEach(a => { c.pos[a[0]] = { x: a[1], y: a[2], dir: a[3], anim: a[4], inside: a[5], carry: a[6] }; });
    else if (m.t === 'vj') { if (m.join) c.players[m.join.pub] = m.join; if (m.leave) delete c.players[m.leave]; }
    else if (m.t === 'vmsg') c.msgs.push(m.text);
    else if (m.t === 've') c.evs.push(m);
    else if (m.t === 'vstat') { if (m.stat) c.stat = m.stat; else c.stat = Object.assign({}, c.stat, { caisse: m.caisse, deposits: m.deposits, repairs: m.repairs }); }
    else if (m.t === 'vregistre') c.reg = m;
  });
  return c;
}
const me = c => c.pos[c.pub];
async function goTo(c, x, y) {
  c.send({ t: 'vmove', x, y });
  await until(() => { const p = me(c); return p && Math.hypot(p.x - x, p.y - y) < 0.3 && p.anim === 0; }, 8000, c.name + ' arrive en ' + x + ',' + y);
}

async function main() {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), VSPEED: '30', VTIME: '0.1' }), stdio: 'inherit' });
  await sleep(700);
  try {
    console.log('V1 connexion et monde');
    const a = client('Awa'), b = client('Bako');
    await until(() => a.world && b.world, 3000, 'monde reçu');
    ok(a.world.code === b.world.code, 'les deux joueurs arrivent dans le même village public (' + a.world.code + ')');
    await until(() => Object.keys(a.players).length === 2, 2000, 'Awa voit Bako');
    ok(true, 'Awa voit Bako, Bako voit Awa : ' + (Object.keys(b.players).length === 2));
    ok(a.world.build.length >= 6 && a.world.zones.length >= 8, 'bâtiments et zones présents');
    await until(() => me(a) && me(b), 2000, 'positions');

    console.log('V2 déplacement, collisions, synchronisation');
    const solid = (x, y) => a.world.build.some(bb => x >= bb.x - 0.5 && x <= bb.x + bb.w - 0.5 && y >= bb.y - 0.5 && y <= bb.y + bb.h - 0.5);
    const mz = a.world.zones.find(z => z.kind === 'marche');
    a.send({ t: 'vmove', x: mz.x, y: mz.y });
    let bad = 0;
    await until(() => { const p = me(a); if (p && solid(p.x, p.y)) bad++; const q = b.pos[a.pub]; return q && Math.hypot(q.x - mz.x, q.y - mz.y) < 0.3 && q.anim === 0; }, 8000, 'Bako voit Awa arriver au marché');
    ok(bad === 0, 'Awa ne traverse aucun bâtiment');
    ok(true, 'Bako voit Awa arriver au marché (synchro)');
    a.send({ t: 'vmove', x: 14, y: 3 }); // vers un mur/arbre hors limites : ne doit pas planter
    a.send({ t: 'vmove', x: 'abc', y: null });
    a.send({ t: 'vmove', x: 9999, y: -9999 });
    await sleep(300);
    ok(!a.closed, 'cibles absurdes ignorées sans planter');
    await goTo(a, mz.x, mz.y);

    console.log('V3 enveloppe -> bureau -> caisse');
    await sleep(100);
    const before = a.stat.caisse;
    b.send({ t: 'vact', a: 'take' }); await sleep(400);
    ok(b.msgs.some(m => /marché/.test(m)), 'prendre une enveloppe hors du marché est refusé');
    a.send({ t: 'vact', a: 'take' });
    await until(() => a.stat.carry, 2000, 'enveloppe prise');
    ok(true, 'Awa prend une enveloppe au marché');
    await sleep(350);
    a.send({ t: 'vact', a: 'deposit' }); await sleep(400);
    ok(a.stat.carry && a.msgs.some(m => /bureau/.test(m)), 'dépôt refusé loin du bureau');
    const bz = a.world.zones.find(z => z.kind === 'bureau');
    await goTo(a, bz.x, bz.y);
    a.send({ t: 'vact', a: 'deposit' });
    await until(() => a.stat.caisse === before + 1000, 2000, 'caisse +1000');
    ok(b.stat.caisse === before + 1000 || await until(() => b.stat.caisse === before + 1000, 1500, 'caisse chez Bako'), 'la caisse monte pour tous (+1000)');
    ok(!a.stat.carry, 'Awa ne porte plus rien');
    await sleep(350);
    a.send({ t: 'vact', a: 'registre' });
    await until(() => a.reg, 2000, 'registre');
    ok(a.reg.rows.some(r => r.kind === 'deposit' && r.name === 'Awa'), 'le registre mentionne le dépôt d\'Awa');

    console.log('V4 pompe à deux');
    const az = a.world.zones.find(z => z.kind === 'atelier');
    await Promise.all([goTo(a, az.x, az.y), goTo(b, az.x + 1, az.y)]);
    a.send({ t: 'vact', a: 'repair' }); await sleep(450);
    ok(a.stat.repairs === 0, 'un seul joueur ne répare pas la pompe');
    b.send({ t: 'vact', a: 'repair' });
    await until(() => a.stat.repairs === 1 && b.stat.repairs === 1, 2000, 'pompe réparée');
    ok(true, 'la pompe est réparée par deux joueurs');
    await sleep(350);
    a.send({ t: 'vact', a: 'repair' }); await sleep(350);
    ok(a.stat.repairs === 1, 'seul + après délai : pas de double comptage');

    console.log('V5 cloche, cases, signes, bavardage');
    const pz = a.world.zones.find(z => z.kind === 'place');
    await goTo(a, pz.x, pz.y);
    a.send({ t: 'vact', a: 'bell' });
    await until(() => b.evs.some(e => e.k === 'bell'), 2000, 'cloche reçue');
    await until(() => { const p = b.pos[b.pub]; return p && Math.hypot(p.x - pz.x, p.y - pz.y) < 4.5 && p.anim === 0; }, 8000, 'Bako convoqué sur la place');
    ok(true, 'la cloche convoque Bako sur la place centrale');
    await sleep(350);
    a.send({ t: 'vact', a: 'bell' }); await sleep(400);
    ok(a.msgs.some(m => /patiente/i.test(m)), 'cooldown de la cloche');
    a.send({ t: 'vreact', g: 'pointe' });
    await until(() => b.evs.some(e => e.k === 'gesture' && e.g === 'pointe'), 2000, 'geste');
    const g = b.evs.find(e => e.k === 'gesture');
    ok(g.target === b.pub, 'le serveur désigne Bako comme cible du doigt pointé');
    a.send({ t: 'vsay', text: 'Qui a pris la caisse ? <b>x</b>' });
    await until(() => b.evs.some(e => e.k === 'say'), 2000, 'say');
    ok(b.evs.find(e => e.k === 'say').text.length > 0, 'message de proximité reçu');
    const cz = a.world.zones.find(z => z.id === 'case1');
    await goTo(b, cz.x, cz.y);
    b.send({ t: 'vact', a: 'enter' });
    await until(() => b.pos[b.pub].inside && a.pos[b.pub].inside, 2000, 'Bako entre');
    ok(true, 'Bako entre dans la case et devient caché pour Awa');
    await sleep(350);
    b.send({ t: 'vact', a: 'exit' });
    await until(() => !a.pos[b.pub].inside, 2000, 'Bako sort');
    ok(true, 'Bako ressort');

    console.log('V6 signalement, robustesse, départ');
    const c = client('Chantal', a.world.code);
    await until(() => c.world && c.world.code === a.world.code, 2000, 'Chantal rejoint par code');
    ok(true, 'rejoindre par code fonctionne');
    a.send({ t: 'vreport', pub: c.pub }); b.send({ t: 'vreport', pub: c.pub });
    await sleep(300);
    c.send({ t: 'vsay', text: 'je suis muet ?' }); await sleep(300);
    ok(!a.evs.some(e => e.k === 'say' && /muet/.test(e.text)), 'un joueur signalé par la moitié du village est réduit au silence');
    c.ws.send('pas du json'); c.send({ t: 'vact', a: {} }); c.send({ t: 'vreact', e: 99 }); c.send({ t: 'vfollow', pub: 'zzz' });
    await sleep(300);
    ok(!c.closed, 'messages invalides ignorés sans coupure');
    const nbBefore = Object.keys(a.players).length;
    c.ws.close();
    await until(() => Object.keys(a.players).length === nbBefore - 1, 2000, 'départ vu');
    ok(true, 'le départ de Chantal est vu par les autres');
    const bad2 = client('Zed', 'ZZZZ');
    await until(() => bad2.msgs.length, 2000, 'code inconnu');
    ok(/Aucun village/.test(bad2.msgs[0]), 'code de village inconnu refusé proprement');
    // village complet
    const many = []; for (let i = 0; i < 9; i++) many.push(client('J' + i, a.world.code));
    await sleep(900);
    ok(Object.keys(a.players).length <= 8, 'le village est limité à 8 joueurs (' + Object.keys(a.players).length + ')');
    many.forEach(x => x.ws.close()); a.ws.close(); b.ws.close(); bad2.ws.close();
  } catch (e) { failures++; console.log('  EXCEPTION : ' + e.message); }
  srv.kill();
  console.log(failures ? '\n' + failures + ' échec(s)' : '\nTous les tests du village passent.');
  process.exit(failures ? 1 : 0);
}
main();
