'use strict';
// Tests d'une partie complète du village (rôles, détournement, témoins, registre, palabre, vote, résultat).
const { spawn } = require('child_process');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

const PORT = 3113;
const URL = 'ws://127.0.0.1:' + PORT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
function ok(c, msg) { if (!c) { failures++; console.log('  ÉCHEC : ' + msg); } else console.log('  ok : ' + msg); }
async function until(fn, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = fn(); if (v) return v; await sleep(25); }
  throw new Error('Timeout : ' + label);
}

function client(name, code, sid, cloth) {
  const c = { name, sid: sid || crypto.randomBytes(12).toString('hex'), world: null, pos: {}, msgs: [], evs: [], stat: null, reg: null, players: {}, closed: false, role: undefined, me: null, phase: null, result: null, voted: undefined, pubs: {} };
  c.ws = new WebSocket(URL);
  c.send = o => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
  c.ws.on('open', () => c.send({ t: 'hello', mode: 'village', sid: c.sid, name, av: { skin: 1, style: 2, cloth: cloth == null ? 3 : cloth, wrap: 4, eye: 1, acc: 2 }, lvl: 2 }));
  c.ws.on('close', () => { c.closed = true; });
  c.ws.on('message', raw => {
    const m = JSON.parse(raw.toString());
    if (m.t === 'welcome') { c.pub = m.pub; c.send({ t: 'vjoin', code }); }
    else if (m.t === 'vworld') { c.world = m; c.stat = m.stat; m.players.forEach(p => { c.players[p.pub] = p; c.pubs[p.name] = p.pub; }); }
    else if (m.t === 'vs') m.p.forEach(a => { c.pos[a[0]] = { x: a[1], y: a[2], dir: a[3], anim: a[4], inside: a[5], carry: a[6], gone: a[7] }; });
    else if (m.t === 'vj') { if (m.join) { c.players[m.join.pub] = m.join; c.pubs[m.join.name] = m.join.pub; } if (m.leave) delete c.players[m.leave]; }
    else if (m.t === 'vmsg') c.msgs.push(m.text);
    else if (m.t === 've') c.evs.push(m);
    else if (m.t === 'vstat') { if (m.stat) c.stat = m.stat; else c.stat = Object.assign({}, c.stat, { caisse: m.caisse, deposits: m.deposits, repairs: m.repairs }); }
    else if (m.t === 'vregistre') c.reg = m;
    else if (m.t === 'vphase') c.phase = m;
    else if (m.t === 'vrole') c.role = m.role;
    else if (m.t === 'vme') c.me = m;
    else if (m.t === 'vresult') c.result = m;
    else if (m.t === 'vvoted') c.voted = m.target;
  });
  return c;
}
const me = c => c.pos[c.pub];
async function goTo(c, x, y) {
  c.send({ t: 'vmove', x, y });
  await until(() => { const p = me(c); return p && Math.hypot(p.x - x, p.y - y) < 0.3 && p.anim === 0; }, 9000, c.name + ' arrive en ' + x + ',' + y);
}
const zone = (c, id) => c.world.zones.find(z => z.id === id);

async function main() {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), VSPEED: '30', VTIME: '0.15', VMIN: '3' }), stdio: 'inherit' });
  await sleep(700);
  try {
    console.log('G1 salon, lancement, rôles privés');
    const names = ['Awa', 'Bako', 'Chantal', 'Dieu'];
    const a = client('Awa', undefined, undefined, 0);
    await until(() => a.world, 3000, 'monde');
    const code = a.world.code;
    const cs = [a, client('Bako', code, undefined, 1), client('Chantal', code, undefined, 2), client('Dieu', code, undefined, 4)];
    await until(() => cs.every(c => c.world && Object.keys(c.players).length === 4), 3000, '4 joueurs');
    ok(a.phase && a.phase.phase === 'lobby' && a.phase.host === a.pub, 'Awa est l\'hôte du salon');
    cs[1].send({ t: 'vstart' }); await sleep(300);
    ok(cs[1].phase.phase === 'lobby', 'un joueur qui n\'est pas l\'hôte ne peut pas lancer la partie');
    a.send({ t: 'vstart' });
    await until(() => cs.every(c => c.phase.phase === 'play' && c.role), 2000, 'partie lancée');
    const roles = cs.map(c => c.role);
    ok(roles.filter(r => r === 'Voleur').length === 1 && roles.filter(r => r === 'Sage').length === 1 && roles.filter(r => r === 'Villageois').length === 2, 'rôles distribués : 1 Voleur, 1 Sage, 2 Villageois (' + roles.join(',') + ')');
    const thief = cs.find(c => c.role === 'Voleur'), sage = cs.find(c => c.role === 'Sage');
    const vill = cs.filter(c => c.role === 'Villageois');
    ok(cs.every(c => c.me && c.me.missions.length === 3), 'chacun reçoit 3 missions');
    ok(!JSON.stringify(vill[0].evs).includes('Voleur') && vill[0].phase.roster.every(r => !('role' in r)), 'le rôle des autres n\'est jamais transmis');
    const late = client('Retard', code);
    await until(() => late.msgs.length, 2000, 'refus en cours de partie');
    ok(/en cours/.test(late.msgs[0]), 'impossible de rejoindre une partie en cours en inconnu');
    late.ws.close();

    console.log('G2 détournement, témoins, caisse cachée, registre');
    const bz = zone(a, 'bureau'), pz = zone(a, 'place');
    const witness = vill[0], far = vill[1];
    await Promise.all([goTo(thief, bz.x, bz.y), goTo(witness, 19, 19), goTo(far, pz.x, pz.y), goTo(sage, pz.x - 1, pz.y)]);
    const shownBefore = far.stat.caisse;
    thief.send({ t: 'vact', a: 'siphon' });
    await until(() => me(far) && far.pos[thief.pub].anim === 3, 2000, 'le voleur est visible en train d\'agir');
    ok(true, 'le détournement est visible par ceux qui regardent (animation)');
    await until(() => witness.me.clues.some(c => c.kind === 'sight'), 4000, 'témoin');
    const clue = witness.me.clues.find(c => c.kind === 'sight');
    ok(/tenue/.test(clue.text), 'le témoin proche reçoit un indice partiel : ' + clue.text);
    await sleep(300);
    ok(!far.me.clues.some(c => c.kind === 'sight') && !sage.me.clues.some(c => c.kind === 'sight'), 'les joueurs éloignés (> 7 cases) ne voient rien');
    ok(far.stat.caisse === shownBefore, 'la caisse affichée au village ne change pas (le vol est caché)');
    await until(() => witness.phase.traces.some(t => t.k === 'lumiere'), 2000, 'trace');
    ok(true, 'une trace « lumière allumée » apparaît au bureau, sans nom');
    ok(thief.me.goal && thief.me.goal.stolen === 1500, 'le voleur voit sa progression (1 500 F)');
    await goTo(thief, 18, 12);

    console.log('G3 registre, anomalie, capacités');
    await goTo(far, bz.x, bz.y);
    far.send({ t: 'vact', a: 'registre' });
    await until(() => far.reg, 3000, 'registre');
    ok(far.reg.gap === 1500 && far.reg.edits.length === 1, 'le registre révèle un écart de 1 500 F et une écriture corrigée sans nom');
    ok(far.me.missions.find(m => m.id === 'compte').done, 'mission « consulter le registre » validée');
    await until(() => sage.phase.anomaly, 2000, 'anomalie publique');
    ok(true, 'l\'anomalie est annoncée à tout le village');
    ok(!far.reg.rows.some(r => r.name === thief.name && r.kind === 'siphon'), 'le registre ne nomme pas le voleur');
    sage.send({ t: 'vability', a: 'sage', target: thief.pub, zone: 'bureau' });
    await until(() => sage.me.clues.some(c => c.kind === 'sage'), 2000, 'vision');
    ok(/EST bien passé/.test(sage.me.clues.find(c => c.kind === 'sage').text), 'le Sage apprend honnêtement que le voleur est passé au bureau');
    await sleep(600);
    sage.send({ t: 'vability', a: 'sage', target: vill[1].pub, zone: 'marche' }); await sleep(400);
    ok(sage.me.clues.filter(c => c.kind === 'sage').length === 1, 'la vision du Sage n\'est utilisable qu\'une fois');
    thief.send({ t: 'vability', a: 'sage', target: sage.pub, zone: 'bureau' }); await sleep(400);
    ok(!thief.me.clues.some(c => c.kind === 'sage'), 'un autre rôle ne peut pas utiliser la capacité du Sage');
    const t2 = client('x', code); await sleep(300); t2.ws.close();

    console.log('G4 palabre, accusation, indice, vote, résultat');
    await goTo(far, pz.x, pz.y);
    far.send({ t: 'vact', a: 'convoquer' });
    await until(() => cs.every(c => c.phase.phase === 'palabre'), 2000, 'palabre');
    ok(true, 'la palabre est convoquée par un joueur après l\'anomalie');
    await until(() => cs.every(c => { const p = me(c); return p && Math.hypot(p.x - pz.x, p.y - pz.y) < 5 && p.anim === 0; }), 8000, 'rassemblement');
    ok(true, 'tous les joueurs sont rassemblés automatiquement sur la place');
    const before = { ...me(thief) };
    thief.send({ t: 'vmove', x: 3, y: 3 }); await sleep(400);
    ok(Math.hypot(me(thief).x - before.x, me(thief).y - before.y) < 0.1, 'pendant la palabre, les déplacements sont bloqués');
    witness.send({ t: 'vaccuse', target: thief.pub });
    await until(() => thief.evs.some(e => e.k === 'accuse'), 2000, 'accusation');
    ok(true, 'l\'accusation officielle est diffusée');
    witness.send({ t: 'vaccuse', target: sage.pub }); await sleep(300);
    ok(witness.evs.filter(e => e.k === 'accuse').length === 1, 'une seule accusation officielle par joueur');
    witness.send({ t: 'vpresent', id: witness.me.clues.find(c => c.kind === 'sight').id });
    await until(() => sage.evs.some(e => e.k === 'present'), 2000, 'indice présenté');
    ok(true, 'un indice du carnet peut être présenté publiquement');
    sage.send({ t: 'vpresent', id: 999 }); await sleep(300);
    ok(sage.evs.filter(e => e.k === 'present').length === 1, 'impossible de présenter un indice qu\'on ne possède pas');
    await until(() => cs.every(c => c.phase.phase === 'vote'), 20000, 'vote');
    cs.forEach(c => { if (c !== thief) c.send({ t: 'vvote', target: thief.pub }); });
    thief.send({ t: 'vvote', target: sage.pub });
    thief.send({ t: 'vvote', target: thief.pub }); await sleep(300);
    ok(thief.voted === sage.pub, 'on ne peut pas voter pour soi-même');
    await until(() => cs.every(c => c.result), 6000, 'résultat');
    const r = a.result;
    ok(r.winner === 'village' && r.ejected.pub === thief.pub, 'le village gagne en désignant le voleur');
    ok(r.roles.length === 4 && r.roles.find(x => x.pub === thief.pub).role === 'Voleur', 'les rôles sont révélés à la fin');
    ok(r.timeline.some(x => /détourné/.test(x.text)) && r.timeline.some(x => /accuse/.test(x.text)), 'le débriefing raconte les actions du voleur et les accusations');
    ok(r.awards.some(x => x.k === 'Meilleur détective') && r.awards.some(x => x.k === 'Suspect numéro un'), 'distinctions calculées : ' + r.awards.map(x => x.k).join(', '));
    ok(r.stolen === 1500, 'le débriefing indique la somme détournée');
    await until(() => cs.every(c => c.phase.phase === 'lobby' && c.role === null), 12000, 'retour salon');
    ok(true, 'retour au salon après le résultat, rôles effacés');

    console.log('G5 victoire du voleur et reconnexion');
    cs.forEach(c => { c.result = null; });
    a.send({ t: 'vstart' });
    await until(() => cs.every(c => c.phase.phase === 'play' && c.role), 3000, 'partie 2');
    const th = cs.find(c => c.role === 'Voleur'); const others = cs.filter(c => c !== th);
    const savedRole = others[0].role;
    const sid = others[0].sid; const nm = others[0].name;
    await goTo(th, bz.x, bz.y);
    await Promise.all(others.map(o => goTo(o, 10, 22)));
    th.send({ t: 'vact', a: 'siphon' });
    await until(() => th.me.goal && th.me.goal.stolen === 1500, 5000, 'vol 1');
    await sleep(400);
    th.send({ t: 'vact', a: 'siphon' });
    await until(() => th.me.goal && th.me.goal.stolen === 3000, 5000, 'vol 2');
    ok(true, 'le voleur peut enchaîner deux détournements s\'il reste seul');
    // un joueur se déconnecte puis revient avec le même lien
    others[0].ws.close();
    await until(() => th.phase.roster.find(r => r.name === nm && r.gone), 3000, 'absence vue');
    ok(true, 'le joueur absent est signalé aux autres');
    const back = client(nm, code, sid, 1);
    await until(() => back.role !== undefined && back.phase, 3000, 'retour');
    ok(back.role === savedRole, 'il retrouve son rôle après reconnexion (' + back.role + ')');
    others[0] = back;
    others[1].send({ t: 'vmove', x: pz.x, y: pz.y }); await goTo(others[1], pz.x, pz.y);
    await until(() => cs.some(c => c.phase && c.phase.phase === 'palabre') || th.phase.phase === 'palabre', 45000, 'palabre auto');
    ok(true, 'la palabre démarre automatiquement à la fin du temps');
    await until(() => th.phase.phase === 'vote', 25000, 'vote 2');
    [th, others[0], others[1], others[2]].forEach(c => c.send({ t: 'vvote', target: 'blank' }));
    const wr = await until(() => th.result, 8000, 'résultat 2');
    ok(wr.winner === 'voleur', 'sans désignation, le voleur qui a atteint son but gagne (' + wr.why + ')');
    ok(wr.awards.some(x => x.k === 'Roi du bluff'), 'le voleur reçoit « Roi du bluff »');
    cs.forEach(c => c.ws.close()); back.ws.close();

    console.log('G6 six joueurs : Griot, Commère, fausse piste, interruption');
    cs.forEach(c => { try { c.ws.close(); } catch (e) { /* ignore */ } });
    await sleep(300);
    const b0 = client('P0'); await until(() => b0.world, 3000, 'monde 2');
    const c2 = [b0]; for (let i = 1; i < 6; i++) c2.push(client('P' + i, b0.world.code));
    await until(() => c2.every(c => c.world && Object.keys(c.players).length === 6), 4000, '6 joueurs');
    b0.send({ t: 'vstart' });
    await until(() => c2.every(c => c.role), 3000, 'rôles 6');
    const rs = c2.map(c => c.role).sort().join(',');
    ok(rs === 'Commère,Griot,Sage,Villageois,Villageois,Voleur', 'à 6 joueurs : Voleur, Sage, Griot, Commère, 2 Villageois (' + rs + ')');
    const T = c2.find(c => c.role === 'Voleur'), G = c2.find(c => c.role === 'Griot'), K = c2.find(c => c.role === 'Commère');
    const V = c2.filter(c => c.role === 'Villageois');
    const mq = zone(T, 'maquis'), mc = zone(T, 'marche'), bu = zone(T, 'bureau');
    await Promise.all([goTo(T, mc.x, mc.y), goTo(K, mq.x, mq.y), goTo(G, 10, 22), goTo(V[0], 4, 21), goTo(V[1], 2, 21), c2.find(c => c.role === 'Sage') ? goTo(c2.find(c => c.role === 'Sage'), 3, 22) : null]);
    T.send({ t: 'vact', a: 'divert' });
    await until(() => T.phase.traces.some(t => t.k === 'objet' && t.z === 'marche'), 3000, 'fausse piste');
    ok(true, 'le voleur pose une fausse piste : un objet déplacé au marché (trace sans nom)');
    K.send({ t: 'vact', a: 'commere' });
    await until(() => K.me.clues.some(c => c.kind === 'rumeur'), 2000, 'rumeur');
    ok(/Rumeur/.test(K.me.clues[0].text), 'la Commère glane une rumeur : ' + K.me.clues.find(c => c.kind === 'rumeur').text);
    V[0].send({ t: 'vact', a: 'commere' }); await sleep(300);
    ok(!V[0].me.clues.some(c => c.kind === 'rumeur'), 'un villageois ne peut pas glaner de rumeurs');
    G.send({ t: 'vability', a: 'griot', zone: 'marche' });
    await until(() => G.me.clues.some(c => c.kind === 'griot'), 2000, 'griot');
    ok(/Mémoire/.test(G.me.clues[0].text) && /P\d/.test(G.me.clues[0].text), 'le Griot consulte la mémoire du marché : ' + G.me.clues.find(c => c.kind === 'griot').text);
    // interruption : le voleur est approché pendant le détournement
    await goTo(T, bu.x, bu.y);
    T.send({ t: 'vact', a: 'siphon' }); await sleep(300);
    await goTo(V[1], bu.x - 1, bu.y + 1);
    await sleep(600);
    ok(T.me.goal.stolen === 0 && T.msgs.some(m => /abandonnes/.test(m)), 'si quelqu\'un s\'approche, le détournement est interrompu (rien volé)');
    ok(V[1].me.clues.some(c => c.kind === 'sight'), 'celui qui s\'est approché a vu la scène');
    c2.forEach(c => c.ws.close());
  } catch (e) { failures++; console.log('  EXCEPTION : ' + e.message); }
  srv.kill();
  console.log(failures ? '\n' + failures + ' échec(s)' : '\nTous les tests de partie passent.');
  process.exit(failures ? 1 : 0);
}
main();
