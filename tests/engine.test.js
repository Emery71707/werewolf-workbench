/* 运行：node tests/engine.test.js */
'use strict';
var assert = require('assert');
var E = require('../js/engine.js');
var D = require('../js/data.js');

var passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok - ' + name); }
  catch (e) { console.error('FAIL - ' + name + '\n  ' + e.stack); process.exitCode = 1; }
}

// 固定座位身份：1狼 2狼 3狼 4狼 5预 6女 7猎 8白痴 9-12民
var STD = ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'idiot', 'villager', 'villager', 'villager', 'villager'];
function std(extra) {
  var b = D.BOARDS.filter(function (x) { return x.id === 'n12a'; })[0];
  return E.createGame(Object.assign({ roles: b.roles, assigned: STD.slice(), boardName: b.name }, extra || {}));
}

test('所有预设板子合法且人数正确', function () {
  D.BOARDS.forEach(function (b) {
    var v = E.validateBoard(b.roles);
    assert.ok(v.ok, b.name + ': ' + v.errors.join(','));
    assert.strictEqual(v.total, b.players, b.name);
  });
});

test('非法板子被拒绝', function () {
  assert.ok(!E.validateBoard({ wolf: 3, villager: 2 }).ok);
  assert.ok(!E.validateBoard({ villager: 6 }).ok);
  assert.ok(!E.validateBoard({ wolf: 2, seer: 2, villager: 4 }).ok);
});

test('随机发牌保持身份数量', function () {
  var g = E.createGame({ roles: { wolf: 4, villager: 4, seer: 1, witch: 1, hunter: 1, idiot: 1 } });
  var c = {};
  g.players.forEach(function (p) { c[p.role] = (c[p.role] || 0) + 1; });
  assert.deepStrictEqual(c, { wolf: 4, villager: 4, seer: 1, witch: 1, hunter: 1, idiot: 1 });
});

test('普通刀人死亡、女巫救人平安夜', function () {
  var r = E.resolveNight(std(), { kill: 9 });
  assert.deepStrictEqual(r.deaths, [{ seat: 9, cause: 'kill' }]);
  r = E.resolveNight(std(), { kill: 9, save: true });
  assert.strictEqual(r.deaths.length, 0);
  assert.strictEqual(r.game.witch.antidote, false);
  assert.ok(/平安夜/.test(r.announce));
});

test('女巫首夜可自救，次夜不可（默认房规）', function () {
  var r = E.resolveNight(std(), { kill: 6, save: true });
  assert.strictEqual(r.deaths.length, 0);
  var g = E.toNight(E.exile(E.resolveNight(std(), { kill: 10 }).game, 11).game);
  assert.throws(function () { E.resolveNight(g, { kill: 6, save: true }); }, /不能自救/);
  assert.throws(function () { E.resolveNight(std({ witchSelfSave: 'never' }), { kill: 6, save: true }); }, /不能自救/);
});

test('女巫同晚不能双药，毒死猎人不能开枪', function () {
  assert.throws(function () { E.resolveNight(std(), { kill: 9, save: true, poison: 1 }); }, /一瓶/);
  var r = E.resolveNight(std(), { kill: 9, poison: 7 });
  assert.strictEqual(r.game.players[6].canShoot, false);
  assert.deepStrictEqual(r.game.pendingShots, []);
});

test('猎人被刀可以开枪', function () {
  var r = E.resolveNight(std(), { kill: 7 });
  assert.deepStrictEqual(r.game.pendingShots, [7]);
  var s = E.shoot(r.game, 7, 1);
  assert.strictEqual(s.game.players[0].alive, false);
  assert.throws(function () { E.shoot(s.game, 7, 2); });
});

test('守卫：同守同救死亡、不能连守', function () {
  var b = { wolf: 4, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];
  var g = E.createGame({ roles: b, assigned: a });
  assert.strictEqual(E.resolveNight(g, { guard: 5, kill: 5 }).deaths.length, 0);
  var r = E.resolveNight(g, { guard: 5, kill: 5, save: true });
  assert.ok(/同守同救/.test(r.notes[0]));
  assert.strictEqual(r.deaths.length, 1);
  var g2 = E.toNight(E.exile(E.resolveNight(g, { guard: 5, kill: 9 }).game, 10).game);
  assert.throws(function () { E.resolveNight(g2, { guard: 5, kill: 11 }); }, /连续/);
});

test('白痴被放逐翻牌免死，失去投票权', function () {
  var r = E.exile(E.resolveNight(std(), { kill: 9 }).game, 8);
  assert.strictEqual(r.info, 'idiot');
  assert.strictEqual(r.game.players[7].alive, true);
  assert.strictEqual(r.game.players[7].canVote, false);
  var r2 = E.exile(E.resolveNight(E.toNight(r.game), { kill: 10 }).game, 8);
  assert.strictEqual(r2.game.players[7].alive, false);
});

test('预言家查验，隐狼显示为好人', function () {
  var b = { wolf: 3, hiddenwolf: 1, villager: 4, seer: 1, witch: 1, hunter: 1, idiot: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'hiddenwolf', 'seer', 'witch', 'hunter', 'idiot', 'villager', 'villager', 'villager', 'villager'];
  var g = E.createGame({ roles: b, assigned: a });
  assert.strictEqual(E.resolveNight(g, { check: 4 }).check.result, 'good');
  assert.strictEqual(E.resolveNight(g, { check: 1 }).check.result, 'wolf');
});

test('屠边：村民全部出局狼人胜', function () {
  var g = std();
  g.players.forEach(function (p) { if (p.role === 'villager' && p.seat !== 12) p.alive = false; });
  var r = E.resolveNight(g, { kill: 12 });
  assert.strictEqual(r.game.winner, 'wolf');
});

test('屠城：神全部出局但仍有村民时游戏继续', function () {
  var g = std({ rule: 'city' });
  [5, 6, 7, 8].forEach(function (s) { if (s !== 5) g.players[s - 1].alive = false; });
  var r = E.resolveNight(g, { kill: 5 });
  assert.strictEqual(r.game.winner, null);
});

test('好人放逐所有狼人获胜', function () {
  var g = std();
  [1, 2, 3].forEach(function (s) { g.players[s - 1].alive = false; });
  var r = E.exile(E.resolveNight(g, {}).game, 4);
  assert.strictEqual(r.game.winner, 'good');
});

test('骑士决斗', function () {
  var b = { wolf: 3, whitewolf: 1, villager: 4, seer: 1, witch: 1, guard: 1, knight: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'whitewolf', 'seer', 'witch', 'guard', 'knight', 'villager', 'villager', 'villager', 'villager'];
  var day = E.resolveNight(E.createGame({ roles: b, assigned: a }), {}).game;
  var r = E.duel(day, 2);
  assert.ok(r.toNight); assert.strictEqual(r.game.players[1].alive, false);
  r = E.duel(day, 9);
  assert.strictEqual(r.game.players[7].alive, false);
  assert.throws(function () { E.duel(E.duel(day, 9).game, 1); });
});

test('白狼王自爆带人、普通狼自爆', function () {
  var b = { wolf: 3, whitewolf: 1, villager: 4, seer: 1, witch: 1, guard: 1, knight: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'whitewolf', 'seer', 'witch', 'guard', 'knight', 'villager', 'villager', 'villager', 'villager'];
  var day = E.resolveNight(E.createGame({ roles: b, assigned: a }), {}).game;
  var r = E.explode(day, 4, 5);
  assert.strictEqual(r.game.players[3].alive, false);
  assert.strictEqual(r.game.players[4].alive, false);
  assert.throws(function () { E.explode(day, 5); }, /不能自爆/);
});

test('狼美人出局，被魅惑者殉情且不能开枪', function () {
  var b = { wolf: 3, wolfbeauty: 1, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'wolfbeauty', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];
  var day = E.resolveNight(E.createGame({ roles: b, assigned: a }), { charm: 7 }).game;
  var r = E.exile(day, 4);
  assert.strictEqual(r.game.players[6].alive, false);
  assert.strictEqual(r.game.players[6].cause, 'charm');
  assert.deepStrictEqual(r.game.pendingShots, []);
});

test('狼王被放逐可开枪', function () {
  var b = { wolf: 3, wolfking: 1, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'wolfking', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];
  var day = E.resolveNight(E.createGame({ roles: b, assigned: a }), {}).game;
  var r = E.exile(day, 4);
  assert.deepStrictEqual(r.game.pendingShots, [4]);
  assert.throws(function () { E.toNight(r.game); }, /开枪/);
});

test('已出局玩家不能成为目标', function () {
  var day = E.resolveNight(std(), { kill: 9 }).game;
  assert.throws(function () { E.exile(day, 9); });
});

test('残局计算', function () {
  assert.strictEqual(E.endgame({ gods: 1, villagers: 1, wolves: 1, phase: 'day' }).mistakes, 0);
  assert.strictEqual(E.endgame({ gods: 3, villagers: 4, wolves: 4, phase: 'day', boardGods: 4, boardVillagers: 4 }).mistakes, -1);
  assert.strictEqual(E.endgame({ gods: 4, villagers: 4, wolves: 1, phase: 'day' }).mistakes, 1);
  assert.strictEqual(E.endgame({ gods: 0, villagers: 3, wolves: 1 }).done, 'wolf');
  assert.strictEqual(E.endgame({ gods: 2, villagers: 2, wolves: 0 }).done, 'good');
  assert.ok(E.endgame({ gods: 2, villagers: 2, wolves: 1, phase: 'night', antidote: true }).mistakes >= E.endgame({ gods: 2, villagers: 2, wolves: 1, phase: 'night' }).mistakes);
});

test('夜间顺序只包含板子里的角色', function () {
  var s = E.nightSteps({ wolf: 4, villager: 4, seer: 1, witch: 1, hunter: 1, idiot: 1 }).map(function (x) { return x.role; });
  assert.deepStrictEqual(s, ['wolf', 'witch', 'seer', 'hunter']);
});

test('被刀又被毒的猎人不能开枪', function () {
  var r = E.resolveNight(std(), { kill: 7, poison: 7 });
  assert.strictEqual(r.game.players[6].alive, false);
  assert.strictEqual(r.game.players[6].cause, 'poison');
  assert.deepStrictEqual(r.game.pendingShots, []);
});

test('待开枪时不能继续放逐', function () {
  var day = E.resolveNight(std(), { kill: 7 }).game;
  assert.throws(function () { E.exile(day, 1); }, /开枪/);
});

test('最后一只狼王被放逐，先开枪再判胜负', function () {
  var b = { wolf: 1, wolfking: 1, villager: 2, seer: 1, witch: 1 };
  var a = ['wolf', 'wolfking', 'seer', 'witch', 'villager', 'villager'];
  var day = E.resolveNight(E.createGame({ roles: b, assigned: a }), { kill: 5 }).game;
  var g = E.exile(day, 1).game;
  g = E.toNight(g);
  g = E.resolveNight(g, { kill: 4 }).game;
  var r = E.exile(g, 2);
  assert.strictEqual(r.game.winner, null);
  assert.deepStrictEqual(r.game.pendingShots, [2]);
  assert.strictEqual(E.shoot(r.game, 2, null).game.winner, 'good');
  assert.strictEqual(E.shoot(r.game, 2, 3).game.winner, 'tie');
});

test('狼王自爆不能开枪', function () {
  var b = { wolf: 3, wolfking: 1, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'wolfking', 'seer', 'witch', 'hunter', 'guard', 'villager', 'villager', 'villager', 'villager'];
  var day = E.resolveNight(E.createGame({ roles: b, assigned: a }), {}).game;
  assert.deepStrictEqual(E.explode(day, 4).game.pendingShots, []);
});

test('狼美人：不能自爆、不能被自刀、不能连续魅惑同一人、被决斗不带人', function () {
  var b = { wolf: 3, wolfbeauty: 1, villager: 4, seer: 1, witch: 1, guard: 1, knight: 1 };
  var a = ['wolf', 'wolf', 'wolf', 'wolfbeauty', 'seer', 'witch', 'guard', 'knight', 'villager', 'villager', 'villager', 'villager'];
  var g0 = E.createGame({ roles: b, assigned: a });
  assert.throws(function () { E.resolveNight(g0, { kill: 4 }); }, /自刀/);
  var day = E.resolveNight(g0, { charm: 5 }).game;
  assert.throws(function () { E.explode(day, 4); }, /不能自爆/);
  assert.throws(function () { E.resolveNight(E.toNight(day), { charm: 5 }); }, /连续/);
  var r = E.duel(day, 4);
  assert.strictEqual(r.game.players[3].alive, false);
  assert.strictEqual(r.game.players[4].alive, true);
});

test('残局：解药可用时一直投错的票数计入解药', function () {
  var r = E.endgame({ gods: 1, villagers: 1, wolves: 1, phase: 'night', antidote: true });
  assert.strictEqual(r.mistakes, 0);
  assert.strictEqual(r.votesLeft, 1);
});

console.log('\n' + passed + ' passed');
