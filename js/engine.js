/* 狼人杀工作台：对局引擎（纯逻辑，无 DOM，可在 Node 中测试） */
(function (root, factory) {
  var data = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.WWData;
  var api = factory(data);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WWEngine = api;
})(this, function (D) {
  'use strict';

  var SHOOTERS = { hunter: true, wolfking: true };
  var EXPLODERS = { wolf: true, wolfking: true, whitewolf: true };
  var CAUSE = { kill: '被刀', poison: '被毒', vote: '被放逐', shot: '被枪杀', explode: '自爆', duel: '决斗出局', knight: '决斗失败', charm: '殉情' };

  function role(id) { return D.ROLES[id]; }
  function camp(p) { return role(p.role).camp; }

  function expandRoles(roleCounts) {
    var list = [];
    Object.keys(roleCounts).forEach(function (id) {
      if (!D.ROLES[id]) throw new Error('未知角色: ' + id);
      for (var i = 0; i < roleCounts[id]; i++) list.push(id);
    });
    return list;
  }

  function randInt(n, rng) {
    if (rng) return Math.floor(rng() * n);
    var c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : null;
    if (c) {
      var buf = new Uint32Array(1), limit = Math.floor(0x100000000 / n) * n;
      do { c.getRandomValues(buf); } while (buf[0] >= limit);
      return buf[0] % n;
    }
    return Math.floor(Math.random() * n);
  }

  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1, rng), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function validateBoard(roleCounts) {
    var list = expandRoles(roleCounts), errors = [];
    var wolves = list.filter(function (r) { return role(r).camp === 'wolf'; }).length;
    var gods = list.filter(function (r) { return role(r).type === 'god'; }).length;
    var vill = list.filter(function (r) { return role(r).type === 'villager'; }).length;
    if (list.length < 4) errors.push('至少需要 4 名玩家');
    if (list.length > 18) errors.push('最多支持 18 名玩家');
    if (wolves < 1) errors.push('至少需要 1 名狼人阵营玩家');
    if (wolves >= list.length - wolves) errors.push('狼人数量必须少于好人数量');
    if (roleCounts.hiddenwolf && wolves - roleCounts.hiddenwolf < 1) errors.push('隐狼局至少还要有 1 名会刀人的狼');
    ['seer', 'witch', 'hunter', 'idiot', 'guard', 'knight', 'wolfking', 'whitewolf', 'wolfbeauty', 'hiddenwolf'].forEach(function (id) {
      if ((roleCounts[id] || 0) > 1) errors.push(role(id).name + ' 最多 1 张');
    });
    return { ok: errors.length === 0, errors: errors, total: list.length, wolves: wolves, gods: gods, villagers: vill };
  }

  function createGame(opts) {
    var roleCounts = opts.roles;
    var v = validateBoard(roleCounts);
    if (!v.ok) throw new Error(v.errors.join('；'));
    var roles = opts.assigned || shuffle(expandRoles(roleCounts), opts.rng);
    if (roles.length !== v.total) throw new Error('身份数量与人数不一致');
    var names = opts.names || [];
    return {
      version: 1,
      rule: opts.rule || 'edge',
      witchSelfSave: opts.witchSelfSave || 'first',
      boardName: opts.boardName || '自定义板子',
      roles: roleCounts,
      day: 1,
      phase: 'night',
      players: roles.map(function (r, i) {
        return { seat: i + 1, name: names[i] || '', role: r, alive: true, canVote: true, revealed: false, canShoot: !!SHOOTERS[r], cause: null };
      }),
      witch: { antidote: true, poison: true },
      guardLast: null,
      knightUsed: false,
      charm: null,
      sheriff: null,
      pendingShots: [],
      log: [{ day: 1, phase: 'night', text: '游戏开始：' + (opts.boardName || '自定义板子') + '，' + v.total + ' 人，' + (opts.rule === 'city' ? '屠城' : '屠边') + '。' }],
      winner: null
    };
  }

  function clone(g) { return JSON.parse(JSON.stringify(g)); }
  function P(g, seat) { var p = g.players[seat - 1]; if (!p) throw new Error('座位号不存在: ' + seat); return p; }
  function aliveOf(g, roleId) { return g.players.filter(function (p) { return p.alive && p.role === roleId; })[0] || null; }
  function hasAlive(g, roleId) { return !!aliveOf(g, roleId); }
  function log(g, text) { g.log.push({ day: g.day, phase: g.phase, text: text }); }

  function kill(g, seat, cause, deaths) {
    var p = P(g, seat);
    if (!p.alive) return;
    p.alive = false;
    p.cause = cause;
    if (cause === 'poison' || cause === 'charm' || cause === 'explode') p.canShoot = false;
    deaths.push({ seat: seat, cause: cause });
    if (p.canShoot) g.pendingShots.push(seat);
    if (g.sheriff === seat) g.sheriff = null;
    if (p.role === 'wolfbeauty' && g.charm && cause !== 'duel') {
      var c = P(g, g.charm);
      g.charm = null;
      if (c.alive) kill(g, c.seat, 'charm', deaths);
    }
  }

  function seerResult(roleId) {
    if (roleId === 'hiddenwolf') return 'good';
    return role(roleId).camp === 'wolf' ? 'wolf' : 'good';
  }

  function canWolvesKill(g) {
    return g.players.some(function (p) { return p.alive && camp(p) === 'wolf' && p.role !== 'hiddenwolf'; }) ||
      hasAlive(g, 'hiddenwolf');
  }

  /* input: { guard, kill, save(bool), poison, check, charm }，座位号或 null */
  function resolveNight(game, input) {
    if (game.winner) throw new Error('游戏已结束');
    if (game.phase !== 'night') throw new Error('当前不是夜晚');
    var g = clone(game), deaths = [], notes = [];
    input = input || {};
    var witch = aliveOf(g, 'witch'), guard = aliveOf(g, 'guard'), seer = aliveOf(g, 'seer'), beauty = aliveOf(g, 'wolfbeauty');
    function alive(seat, label) { if (seat == null) return; if (!P(g, seat).alive) throw new Error(label + '目标 ' + seat + ' 号已出局'); }

    var guardT = guard ? (input.guard || null) : null;
    if (guardT) {
      alive(guardT, '守护');
      if (guardT === g.guardLast) throw new Error('守卫不能连续两晚守护同一人');
    }
    var killT = canWolvesKill(g) ? (input.kill || null) : null;
    alive(killT, '刀人');
    var save = !!(witch && input.save && killT);
    var poisonT = witch ? (input.poison || null) : null;
    alive(poisonT, '毒药');
    if (save && !g.witch.antidote) throw new Error('解药已用完');
    if (poisonT && !g.witch.poison) throw new Error('毒药已用完');
    if (save && poisonT) throw new Error('女巫同一晚只能使用一瓶药');
    if (save && killT === witch.seat) {
      if (g.witchSelfSave === 'never' || (g.witchSelfSave === 'first' && g.day !== 1)) throw new Error('当前房规下女巫不能自救');
    }
    if (beauty && killT === beauty.seat) throw new Error('狼美人不能被狼队自刀');
    var charmT = beauty ? (input.charm || null) : null;
    if (charmT) {
      alive(charmT, '魅惑');
      if (charmT === beauty.seat) throw new Error('狼美人不能魅惑自己');
      if (charmT === g.charmLast) throw new Error('狼美人不能连续两晚魅惑同一人');
    }
    var checkT = seer ? (input.check || null) : null;
    alive(checkT, '查验');

    var check = null;
    if (checkT) {
      check = { seat: checkT, result: seerResult(P(g, checkT).role) };
      log(g, '预言家查验 ' + checkT + ' 号：' + (check.result === 'wolf' ? '狼人' : '好人'));
    }
    if (guard) { g.guardLast = guardT; if (guardT) log(g, '守卫守护 ' + guardT + ' 号'); else log(g, '守卫空守'); }
    if (save) { g.witch.antidote = false; log(g, '女巫对 ' + killT + ' 号使用解药'); }
    if (poisonT) { g.witch.poison = false; log(g, '女巫毒 ' + poisonT + ' 号'); }
    if (beauty) { g.charm = charmT; g.charmLast = charmT; if (charmT) log(g, '狼美人魅惑 ' + charmT + ' 号'); }

    if (poisonT) kill(g, poisonT, 'poison', deaths);
    if (killT) {
      var guarded = guardT === killT;
      log(g, '狼人刀 ' + killT + ' 号');
      if (guarded && save) { notes.push(killT + ' 号同守同救，仍然死亡'); kill(g, killT, 'kill', deaths); }
      else if (guarded || save) notes.push(killT + ' 号被' + (guarded ? '守护' : '解药') + '救下');
      else kill(g, killT, 'kill', deaths);
    } else {
      log(g, '狼人空刀');
    }

    g.phase = 'day';
    var text = deaths.length ? '天亮了，昨晚 ' + deaths.map(function (d) { return d.seat + ' 号'; }).join('、') + ' 出局' : '天亮了，昨晚是平安夜';
    log(g, text);
    checkWin(g);
    return { game: g, deaths: deaths, notes: notes, check: check, announce: text };
  }

  function dayAction(game, fn) {
    if (game.winner) throw new Error('游戏已结束');
    if (game.phase !== 'day') throw new Error('当前不是白天');
    if (game.pendingShots.length) throw new Error('请先处理 ' + game.pendingShots[0] + ' 号的开枪');
    var g = clone(game), deaths = [];
    var extra = fn(g, deaths) || {};
    checkWin(g);
    return { game: g, deaths: deaths, toNight: !!extra.toNight, info: extra.info || null };
  }

  function exile(game, seat) {
    return dayAction(game, function (g, deaths) {
      var p = P(g, seat);
      if (!p.alive) throw new Error(seat + ' 号已出局');
      if (p.role === 'idiot' && !p.revealed) {
        p.revealed = true; p.canVote = false;
        log(g, seat + ' 号被投票放逐，翻牌白痴，免于出局并失去投票权');
        return { info: 'idiot', toNight: true };
      }
      log(g, seat + ' 号被投票放逐');
      kill(g, seat, 'vote', deaths);
      return { toNight: true };
    });
  }

  function shoot(game, shooter, target) {
    if (game.winner) throw new Error('游戏已结束');
    var g = clone(game), deaths = [];
    var s = P(g, shooter);
    var idx = g.pendingShots.indexOf(shooter);
    if (idx < 0 || !s.canShoot) throw new Error(shooter + ' 号当前不能开枪');
    g.pendingShots.splice(idx, 1);
    s.canShoot = false;
    if (target) {
      if (!P(g, target).alive) throw new Error(target + ' 号已出局');
      log(g, shooter + ' 号（' + role(s.role).name + '）开枪带走 ' + target + ' 号');
      kill(g, target, 'shot', deaths);
    } else {
      log(g, shooter + ' 号（' + role(s.role).name + '）选择不开枪');
    }
    checkWin(g);
    return { game: g, deaths: deaths };
  }

  function explode(game, seat, target) {
    return dayAction(game, function (g, deaths) {
      var p = P(g, seat);
      if (!p.alive) throw new Error(seat + ' 号已出局');
      if (!EXPLODERS[p.role]) throw new Error(role(p.role).name + '不能自爆');
      log(g, seat + ' 号（' + role(p.role).name + '）自爆');
      kill(g, seat, 'explode', deaths);
      if (p.role === 'whitewolf' && target) {
        if (target === seat || !P(g, target).alive) throw new Error('白狼王带人目标无效');
        log(g, '白狼王带走 ' + target + ' 号');
        kill(g, target, 'shot', deaths);
      }
      return { toNight: true };
    });
  }

  function duel(game, target) {
    return dayAction(game, function (g, deaths) {
      var k = aliveOf(g, 'knight');
      if (!k) throw new Error('场上没有存活的骑士');
      if (g.knightUsed) throw new Error('骑士技能已使用');
      if (target === k.seat || !P(g, target).alive) throw new Error('决斗目标无效');
      g.knightUsed = true;
      if (camp(P(g, target)) === 'wolf') {
        log(g, '骑士 ' + k.seat + ' 号决斗 ' + target + ' 号：狼人出局，立即进入黑夜');
        kill(g, target, 'duel', deaths);
        return { toNight: true, info: 'wolf' };
      }
      log(g, '骑士 ' + k.seat + ' 号决斗 ' + target + ' 号：对方是好人，骑士以死谢罪');
      kill(g, k.seat, 'knight', deaths);
      return { info: 'good' };
    });
  }

  function setSheriff(game, seat) {
    var g = clone(game);
    if (seat && !P(g, seat).alive) throw new Error(seat + ' 号已出局');
    g.sheriff = seat || null;
    log(g, seat ? '警徽归 ' + seat + ' 号' : '警徽流失/撕毁');
    return g;
  }

  function toNight(game) {
    if (game.winner) throw new Error('游戏已结束');
    if (game.pendingShots.length) throw new Error('还有玩家未处理开枪');
    var g = clone(game);
    g.phase = 'night'; g.day += 1;
    log(g, '第 ' + g.day + ' 夜，天黑请闭眼');
    return g;
  }

  function counts(g) {
    var c = { wolves: 0, gods: 0, villagers: 0, good: 0 };
    g.players.forEach(function (p) {
      if (!p.alive) return;
      var r = role(p.role);
      if (r.camp === 'wolf') c.wolves++; else { c.good++; if (r.type === 'god') c.gods++; else c.villagers++; }
    });
    return c;
  }

  function evaluate(rule, c, board) {
    var goodWin = c.wolves === 0;
    var wolfWin = rule === 'city' ? c.good === 0 :
      ((board.gods > 0 && c.gods === 0) || (board.villagers > 0 && c.villagers === 0) || c.good === 0);
    if (goodWin && wolfWin) return 'tie';
    if (goodWin) return 'good';
    if (wolfWin) return 'wolf';
    return null;
  }

  function checkWin(g) {
    if (g.winner) return g.winner;
    if (g.pendingShots.length) return null;
    var v = validateBoard(g.roles);
    var w = evaluate(g.rule, counts(g), { gods: v.gods, villagers: v.villagers });
    if (w) {
      g.winner = w;
      log(g, w === 'good' ? '所有狼人出局，好人阵营获胜！' : w === 'wolf' ? (g.rule === 'city' ? '好人全部出局，狼人阵营获胜！' : '狼人屠边成功，狼人阵营获胜！') : '双方胜利条件同时达成，按房规判定（常见：按死亡先后/平局）');
    }
    return w;
  }

  /*
   * 残局计算：好人每天放逐一人，狼人每晚刀一人（狼人刀更薄的一边）。
   * 返回好人在最坏情况下最多还能“投错”几次仍然获胜（-1 表示即使每天都投中狼也赢不了）。
   * phase: 'day' 表示马上要放逐，'night' 表示马上入夜。antidote: 女巫解药可再挡一刀。
   */
  function endgame(opts) {
    var rule = opts.rule || 'edge';
    var board = { gods: opts.boardGods == null ? 1 : opts.boardGods, villagers: opts.boardVillagers == null ? 1 : opts.boardVillagers };
    var memo = {};
    function win(c) { return evaluate(rule, { gods: c.g, villagers: c.v, wolves: c.w, good: c.g + c.v }, board); }
    function solve(g, v, w, phase, m, a) {
      var r = win({ g: g, v: v, w: w });
      if (r === 'good' || r === 'tie') return true;
      if (r === 'wolf') return false;
      var key = [g, v, w, phase, m, a].join(',');
      if (key in memo) return memo[key];
      var res;
      if (phase === 'night') {
        // 狼人选择刀哪一边（取对好人最不利的），女巫有解药时可以选择救下
        var choices = [];
        if (g > 0) choices.push([g - 1, v]);
        if (v > 0) choices.push([g, v - 1]);
        res = choices.every(function (c) {
          return solve(c[0], c[1], w, 'day', m, a) || (a && solve(g, v, w, 'day', m, false));
        });
      } else {
        var right = solve(g, v, w - 1, 'night', m, a);
        if (m > 0) {
          var wrong = [];
          if (g > 0) wrong.push(solve(g - 1, v, w, 'night', m - 1, a));
          if (v > 0) wrong.push(solve(g, v - 1, w, 'night', m - 1, a));
          res = right && wrong.every(Boolean);
        } else res = right;
      }
      memo[key] = res;
      return res;
    }
    var g = opts.gods, v = opts.villagers, w = opts.wolves, phase = opts.phase || 'day', a = !!opts.antidote;
    var now = win({ g: g, v: v, w: w });
    if (now) return { done: now, mistakes: now === 'good' ? Infinity : -1 };
    var best = -1;
    for (var m = 0; m <= g + v + w; m++) {
      if (solve(g, v, w, phase, m, a)) best = m; else break;
    }
    // 若好人每次都投错（投薄的一边），还能投几次票狼人就赢了；解药挡掉第一刀
    var votes = 0, sg = g, sv = v, ph = phase, sa = a;
    function thin() { if (rule === 'city') { if (sv > 0) sv--; else sg--; } else if ((sg <= sv && sg > 0) || sv === 0) sg--; else sv--; }
    while (!win({ g: sg, v: sv, w: w }) && votes < 50) {
      if (ph === 'day') { votes++; ph = 'night'; thin(); } else { ph = 'day'; if (sa) sa = false; else thin(); }
    }
    return { done: null, mistakes: best, votesLeft: votes };
  }

  function nightSteps(roleCounts) {
    return D.NIGHT_ORDER.filter(function (s) {
      if (s.role === 'wolf') return true;
      return (roleCounts[s.role] || 0) > 0;
    });
  }

  return {
    CAUSE: CAUSE, expandRoles: expandRoles, shuffle: shuffle, validateBoard: validateBoard, createGame: createGame,
    resolveNight: resolveNight, exile: exile, shoot: shoot, explode: explode, duel: duel, setSheriff: setSheriff,
    toNight: toNight, counts: counts, evaluate: evaluate, checkWin: checkWin, endgame: endgame, nightSteps: nightSteps,
    seerResult: seerResult, EXPLODERS: EXPLODERS
  };
});
