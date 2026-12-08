/* 狼人杀工作台：界面 */
(function () {
  'use strict';
  var D = window.WWData, E = window.WWEngine, R = D.ROLES;
  var app = document.getElementById('app');
  var STORE = 'ww.judge.v1', PROGRESS = 'ww.progress.v1';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, el) { return (el || app).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || app).querySelectorAll(sel)); }
  function load(key, def) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 隐私模式下忽略 */ } }
  var toastTimer;
  function toast(msg, err) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = 'toast'; }, 2600);
  }
  function badgeClass(r) { return r.camp === 'wolf' ? 'wolf' : r.type === 'god' ? 'god' : 'villager'; }
  function roleChip(id, n) { var r = R[id]; return '<span class="chip ' + (r.camp === 'wolf' ? 'wolf' : r.type === 'god' ? 'god' : 'good') + '">' + esc(r.name) + (n > 1 ? ' ×' + n : '') + '</span>'; }
  function boardChips(roles) {
    var order = ['wolf', 'wolfking', 'whitewolf', 'wolfbeauty', 'hiddenwolf', 'seer', 'witch', 'hunter', 'idiot', 'guard', 'knight', 'villager'];
    return '<div class="chips">' + order.filter(function (id) { return roles[id]; }).map(function (id) { return roleChip(id, roles[id]); }).join('') + '</div>';
  }
  function boardById(id) { return D.BOARDS.filter(function (b) { return b.id === id; })[0]; }
  function hostScript(roles) {
    var steps = E.nightSteps(roles);
    return '<ol class="steps"><li>天黑请闭眼。</li>' + steps.map(function (s) { return '<li><b>' + esc(R[s.role].name) + '</b>：' + esc(s.text) + '</li>'; }).join('') + '<li>天亮了，请睁眼。（第一天先进行警长竞选，再公布昨晚死讯）</li></ol>';
  }

  /* ---------------- 开局指引 ---------------- */
  function renderGuide(param) {
    var counts = [];
    D.BOARDS.forEach(function (b) { if (counts.indexOf(b.players) < 0) counts.push(b.players); });
    var sel = param ? boardById(param) : null;
    var html = '<h1>开局指引</h1><p class="sub">三步开一局：选人数和板子 → 法官按台词主持 → 每个人看自己身份的获胜思路。</p>';
    html += '<h2>第 1 步：你们有几个人？</h2><div class="row" id="countBtns">' + counts.map(function (c) { return '<button class="btn" data-count="' + c + '">' + c + ' 人</button>'; }).join('') + '<a class="btn" href="#judge">其他人数 → 自定义板子</a></div>';
    html += '<h2>第 2 步：选择板子</h2><div class="grid" id="boards">' + D.BOARDS.map(function (b) {
      var v = E.validateBoard(b.roles);
      return '<button class="card pick' + (sel && sel.id === b.id ? ' sel' : '') + '" data-board="' + b.id + '" data-players="' + b.players + '"><div class="row spread"><h3>' + esc(b.name) + '</h3><span class="chip">' + esc(b.level) + '</span></div>' + boardChips(b.roles) + '<div class="muted">' + v.wolves + ' 狼 · ' + v.gods + ' 神 · ' + v.villagers + ' 民 · 屠边</div><div>' + esc(b.desc) + '</div></button>';
    }).join('') + '</div>';
    if (sel) {
      html += '<div class="card" id="boardDetail"><div class="row spread"><h2 style="margin:0">' + esc(sel.name) + '：法官主持台词</h2><a class="btn primary" href="#judge/' + sel.id + '">用这个板子发牌开局</a></div>' +
        '<p class="muted">胜利条件：' + esc(D.WIN_RULES[0].text) + '</p><h3>夜间行动顺序</h3>' + hostScript(sel.roles) + '</div>';
    }
    html += '<h2>第 3 步：一局的完整流程</h2><div class="grid">' + D.GAME_FLOW.map(function (s) { return '<div class="card"><h3>' + esc(s.title) + '</h3><div>' + esc(s.text) + '</div></div>'; }).join('') + '</div>';
    html += '<h2>拿到身份了？看你的获胜思路</h2>' + roleGrid() + campGuide();
    app.innerHTML = html;
    $$('#countBtns [data-count]').forEach(function (b) {
      b.onclick = function () {
        var c = b.getAttribute('data-count');
        $$('#countBtns .btn').forEach(function (x) { x.classList.toggle('primary', x === b); });
        $$('#boards [data-board]').forEach(function (x) { x.classList.toggle('hide', x.getAttribute('data-players') !== c); });
      };
    });
    $$('#boards [data-board]').forEach(function (b) { b.onclick = function () { location.hash = '#guide/' + b.getAttribute('data-board'); }; });
    if (sel) { var d = $('#boardDetail'); if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  }

  function roleGrid(active) {
    return '<div class="grid small">' + Object.keys(R).map(function (id) {
      var r = R[id];
      return '<a class="card pick' + (active === id ? ' sel' : '') + '" style="text-decoration:none" href="#roles/' + id + '"><div class="row"><span class="badge ' + badgeClass(r) + '">' + esc(r.short) + '</span><div><b>' + esc(r.name) + '</b><div class="muted" style="font-size:12px">' + (r.camp === 'wolf' ? '狼人阵营' : r.type === 'god' ? '好人·神职' : '好人·平民') + '</div></div></div></a>';
    }).join('') + '</div>';
  }
  function campGuide() {
    return '<div class="grid" style="margin-top:12px">' + ['good', 'wolf'].map(function (k) {
      var c = D.CAMP_GUIDE[k];
      return '<div class="card"><h3 class="' + (k === 'good' ? 'good-t' : 'wolf-t') + '">' + esc(c.title) + '</h3><ul class="tips">' + c.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    }).join('') + '</div>';
  }

  /* ---------------- 身份攻略 ---------------- */
  function renderRoles(id) {
    var r = R[id];
    var html = '<h1>身份攻略</h1><p class="sub">选择你拿到的身份：从拿牌到残局，每个阶段该做什么、怎么说、别犯什么错。勾选可记录本局进度。</p>' + roleGrid(id);
    if (!r) { app.innerHTML = html + campGuide(); return; }
    var prog = load(PROGRESS, {})[id] || {};
    html += '<div class="card" style="margin-top:12px"><div class="row"><span class="badge ' + badgeClass(r) + '">' + esc(r.short) + '</span><div><h2 style="margin:0">' + esc(r.name) + '</h2><span class="' + (r.camp === 'wolf' ? 'wolf-t' : 'good-t') + '">' + (r.camp === 'wolf' ? '狼人阵营' : '好人阵营') + '</span></div><button class="btn" id="resetProg" style="margin-left:auto">清空勾选</button></div>' +
      '<p><b>技能：</b>' + esc(r.skill) + '</p><p><b>获胜目标：</b>' + esc(r.goal) + '</p>' + (r.night ? '<p class="muted"><b>法官台词：</b>' + esc(r.night) + '</p>' : '') + '</div>';
    html += '<h2>从拿到身份到取得胜利</h2><div class="timeline">' + r.plan.map(function (ph, i) {
      var all = ph.tips.every(function (_, j) { return prog[i + '-' + j]; });
      return '<div class="node' + (all ? ' done' : '') + '"><h3>' + esc(ph.phase) + '</h3>' + ph.tips.map(function (t, j) {
        var k = i + '-' + j;
        return '<label class="check"><input type="checkbox" data-k="' + k + '"' + (prog[k] ? ' checked' : '') + '><span>' + esc(t) + '</span></label>';
      }).join('') + '</div>';
    }).join('') + '</div>';
    html += '<div class="grid"><div class="card"><h3>发言模板</h3>' + r.speech.map(function (s) { return '<blockquote>' + esc(s) + '</blockquote>'; }).join('') + '</div><div class="card"><h3 class="wolf-t">常见翻车</h3><ul class="tips">' + r.mistakes.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div></div>';
    html += '<h2>阵营大局观</h2>' + campGuide();
    app.innerHTML = html;
    $$('input[data-k]').forEach(function (cb) {
      cb.onchange = function () {
        var all = load(PROGRESS, {}); all[id] = all[id] || {}; all[id][cb.getAttribute('data-k')] = cb.checked; save(PROGRESS, all);
        var node = cb.closest('.node'); node.classList.toggle('done', $$('input', node).every(function (x) { return x.checked; }));
      };
    });
    $('#resetProg').onclick = function () { var all = load(PROGRESS, {}); delete all[id]; save(PROGRESS, all); renderRoles(id); };
  }

  /* ---------------- 法官台 ---------------- */
  function loadJudge() {
    var j = load(STORE, null);
    if (!j || !j.setup || !Array.isArray(j.history) || (j.mode !== 'setup' && !(j.game && Array.isArray(j.game.players)))) return null;
    return j;
  }
  var J = loadJudge();
  function persist() { save(STORE, J); }
  function snapshot() { return JSON.stringify({ game: J.game, awaitNight: !!J.awaitNight, night: J.night || {} }); }
  function aliveSeats(g, filter) { return g.players.filter(function (p) { return p.alive && (!filter || filter(p)); }); }
  function seatOptions(g, cur, filter, emptyLabel) {
    return '<option value="">' + esc(emptyLabel || '—') + '</option>' + aliveSeats(g, filter).map(function (p) {
      return '<option value="' + p.seat + '"' + (String(cur) === String(p.seat) ? ' selected' : '') + '>' + p.seat + ' 号' + (p.name ? ' ' + esc(p.name) : '') + '</option>';
    }).join('');
  }
  function seatLabel(g, s) { var p = g.players[s - 1]; return s + ' 号' + (p && p.name ? '（' + esc(p.name) + '）' : ''); }

  function renderJudge(param) {
    J = loadJudge() || J;
    if (param && boardById(param) && (!J || J.mode !== 'setup' || J.setup.board !== param)) {
      if (!J || J.mode === 'setup' || confirm('开始新的一局？当前对局将被覆盖。')) J = newSetup(param);
      history.replaceState(null, '', '#judge');
    }
    if (!J) J = newSetup('n12a');
    persist();
    if (J.mode === 'setup') return renderSetup();
    if (J.mode === 'deal') return renderDeal();
    return renderPlay();
  }
  function newSetup(boardId) {
    var b = boardById(boardId) || D.BOARDS[3];
    return { mode: 'setup', setup: { board: b.id, roles: Object.assign({}, b.roles), rule: 'edge', witchSelfSave: 'first', names: [] }, game: null, history: [], deal: 0, revealed: false, showRoles: false, night: {} };
  }

  function renderSetup() {
    var s = J.setup, v = E.validateBoard(s.roles);
    var html = '<h1>法官台 · 开局设置</h1><p class="sub">选好板子和房规后随机发牌，玩家传手机看身份；之后由工作台帮法官记录夜晚行动、自动结算死亡和胜负。</p>';
    html += '<div class="card"><div class="row"><label class="field"><span>预设板子</span><select id="sBoard">' + D.BOARDS.map(function (b) { return '<option value="' + b.id + '"' + (s.board === b.id ? ' selected' : '') + '>' + esc(b.name) + '（' + b.players + '人）</option>'; }).join('') + '<option value="custom"' + (s.board === 'custom' ? ' selected' : '') + '>自定义</option></select></label>' +
      '<label class="field"><span>胜利规则</span><select id="sRule">' + D.WIN_RULES.map(function (w) { return '<option value="' + w.id + '"' + (s.rule === w.id ? ' selected' : '') + '>' + esc(w.name) + '</option>'; }).join('') + '</select></label>' +
      '<label class="field"><span>女巫自救</span><select id="sSelf"><option value="first"' + (s.witchSelfSave === 'first' ? ' selected' : '') + '>仅首夜可自救</option><option value="never"' + (s.witchSelfSave === 'never' ? ' selected' : '') + '>全程不能自救</option><option value="always"' + (s.witchSelfSave === 'always' ? ' selected' : '') + '>全程可自救</option></select></label></div>';
    html += '<h3 style="margin-top:12px">角色配置（共 ' + v.total + ' 人：' + v.wolves + ' 狼 / ' + v.gods + ' 神 / ' + v.villagers + ' 民）</h3><div class="grid small">' + Object.keys(R).map(function (id) {
      return '<label class="field"><span>' + esc(R[id].name) + '</span><input type="number" min="0" max="' + (id === 'wolf' || id === 'villager' ? 8 : 1) + '" data-role="' + id + '" value="' + (s.roles[id] || 0) + '"></label>';
    }).join('') + '</div>' + (v.ok ? '' : '<p class="wolf-t">' + esc(v.errors.join('；')) + '</p>') + '</div>';
    html += '<div class="card"><h3>玩家昵称（可选）</h3><div class="grid small">' + Array.from({ length: v.total }, function (_, i) {
      return '<label class="field"><span>' + (i + 1) + ' 号</span><input type="text" maxlength="12" data-name="' + i + '" value="' + esc(s.names[i] || '') + '" placeholder="' + (i + 1) + ' 号"></label>';
    }).join('') + '</div></div>';
    html += '<div class="row"><button class="btn primary" id="deal"' + (v.ok ? '' : ' disabled') + '>随机发牌</button><a class="btn" href="#guide/' + (s.board === 'custom' ? '' : s.board) + '">查看主持台词</a></div>';
    app.innerHTML = html;
    $('#sBoard').onchange = function (e) { if (e.target.value !== 'custom') { s.board = e.target.value; s.roles = Object.assign({}, boardById(s.board).roles); } else s.board = 'custom'; persist(); renderSetup(); };
    $('#sRule').onchange = function (e) { s.rule = e.target.value; persist(); };
    $('#sSelf').onchange = function (e) { s.witchSelfSave = e.target.value; persist(); };
    $$('[data-role]').forEach(function (inp) {
      inp.onchange = function () {
        var n = Math.max(0, Math.min(+inp.max, parseInt(inp.value, 10) || 0));
        if (n) s.roles[inp.getAttribute('data-role')] = n; else delete s.roles[inp.getAttribute('data-role')];
        s.board = 'custom'; persist(); renderSetup();
      };
    });
    $$('[data-name]').forEach(function (inp) { inp.oninput = function () { s.names[+inp.getAttribute('data-name')] = inp.value.trim(); persist(); }; });
    $('#deal').onclick = function () {
      try {
        var b = boardById(s.board);
        J.game = E.createGame({ roles: s.roles, rule: s.rule, witchSelfSave: s.witchSelfSave, names: s.names, boardName: b ? b.name : '自定义板子' });
        J.mode = 'deal'; J.deal = 0; J.revealed = false; J.history = []; J.night = {};
        persist(); renderJudge();
      } catch (e) { toast(e.message, true); }
    };
  }

  function renderDeal() {
    var g = J.game, i = J.deal, p = g.players[i];
    if (!p) { J.mode = 'play'; persist(); return renderPlay(); }
    var r = R[p.role];
    var mates = r.camp === 'wolf' ? g.players.filter(function (q) { return q !== p && R[q.role].camp === 'wolf' && (p.role === 'hiddenwolf' || q.role !== 'hiddenwolf'); }) : [];
    var html = '<h1>传手机看身份</h1><p class="sub">把手机依次交给每位玩家，只看自己的身份，看完点“隐藏并传给下一位”。法官不要偷看。</p>';
    html += '<div class="card reveal"><div class="muted">第 ' + (i + 1) + ' / ' + g.players.length + ' 位</div><div class="big">' + seatLabel(g, p.seat) + '</div>';
    if (!J.revealed) html += '<button class="btn primary" id="show">我是 ' + p.seat + ' 号，查看身份</button>';
    else {
      html += '<span class="badge ' + badgeClass(r) + '" style="width:72px;height:72px;font-size:32px">' + esc(r.short) + '</span><div class="big ' + (r.camp === 'wolf' ? 'wolf-t' : 'good-t') + '">' + esc(r.name) + '</div><div>' + esc(r.skill) + '</div>' +
        (mates.length ? '<div class="wolf-t">你的狼队友：' + mates.map(function (q) { return q.seat + ' 号（' + esc(R[q.role].name) + '）'; }).join('、') + '</div>' : '') +
        '<a href="#roles/' + p.role + '" target="_blank" rel="noopener">在新页面查看' + esc(r.name) + '攻略</a><button class="btn primary" id="next">隐藏并传给下一位</button>';
    }
    html += '</div><div class="row"><button class="btn" id="skip">跳过发牌，法官直接开始</button><button class="btn danger" id="back">返回设置</button></div>';
    app.innerHTML = html;
    if ($('#show')) $('#show').onclick = function () { J.revealed = true; persist(); renderDeal(); };
    if ($('#next')) $('#next').onclick = function () { J.revealed = false; J.deal++; persist(); renderDeal(); window.scrollTo(0, 0); };
    $('#skip').onclick = function () { if (!confirm('跳过剩余发牌并进入法官台？法官台可查看所有身份，请确认手机在法官手中。')) return; J.mode = 'play'; persist(); renderPlay(); };
    $('#back').onclick = function () { J.mode = 'setup'; J.game = null; persist(); renderSetup(); };
  }

  function apply(fn, okMsg) {
    try {
      var before = snapshot();
      var res = fn(J.game);
      J.history.push(before); if (J.history.length > 60) J.history.shift();
      J.game = res.game || res;
      persist(); renderPlay();
      if (okMsg) toast(typeof okMsg === 'function' ? okMsg(res) : okMsg);
      return res;
    } catch (e) { toast(e.message, true); return null; }
  }

  function renderPlay() {
    var g = J.game, c = E.counts(g), n = J.night || {};
    var html = '<div class="row spread"><h1>法官台 · ' + esc(g.boardName) + '</h1><div class="row"><button class="btn" id="undo"' + (J.history.length ? '' : ' disabled') + '>撤销</button><button class="btn" id="toggleRoles">' + (J.showRoles ? '隐藏身份' : '显示身份') + '</button><button class="btn danger" id="reset">新的一局</button></div></div>';
    if (g.winner) html += '<div class="banner ' + g.winner + '">' + (g.winner === 'good' ? '好人阵营获胜！' : g.winner === 'wolf' ? '狼人阵营获胜！' : '双方胜利条件同时达成，按房规判定') + '</div>';
    html += '<div class="card"><div class="row spread"><b>' + (g.winner ? '游戏结束' : '第 ' + g.day + (g.phase === 'night' ? ' 夜' : ' 天（白天）')) + ' · ' + (g.rule === 'city' ? '屠城' : '屠边') + '</b><span class="muted">解药' + (g.witch.antidote ? '可用' : '已用') + ' · 毒药' + (g.witch.poison ? '可用' : '已用') + (g.sheriff ? ' · 警长 ' + g.sheriff + ' 号' : '') + '</span></div>' +
      '<div class="status" style="margin-top:8px"><div class="stat"><b class="wolf-t">' + c.wolves + '</b>狼人</div><div class="stat"><b style="color:var(--god)">' + c.gods + '</b>神职</div><div class="stat"><b class="good-t">' + c.villagers + '</b>平民</div><div class="stat"><b>' + (c.wolves + c.good) + '</b>存活</div></div></div>';
    html += '<div class="seats">' + g.players.map(function (p) {
      var r = R[p.role];
      return '<div class="seat' + (p.alive ? '' : ' dead') + '"><span class="num">' + p.seat + ' 号</span>' + (p.name ? ' ' + esc(p.name) : '') +
        (g.sheriff === p.seat ? '<span class="tag gold-t">警长</span>' : '') + (p.revealed ? '<span class="tag">白痴已翻牌</span>' : '') +
        '<div class="' + (J.showRoles ? '' : 'hide') + ' ' + (r.camp === 'wolf' ? 'wolf-t' : 'good-t') + '">' + esc(r.name) + '</div>' +
        '<div class="muted" style="font-size:12px">' + (p.alive ? '存活' : esc(E.CAUSE[p.cause] || '出局')) + '</div></div>';
    }).join('') + '</div>';

    if (!g.winner && g.pendingShots.length) {
      var sh = g.pendingShots[0];
      html += '<div class="card" style="border-color:var(--gold)"><h3 class="gold-t">' + seatLabel(g, sh) + '（' + esc(R[g.players[sh - 1].role].name) + '）可以开枪</h3><div class="row"><select id="shotT">' + seatOptions(g, '', null, '选择目标') + '</select><button class="btn primary" id="shoot">开枪</button><button class="btn" id="noshoot">不开枪</button></div></div>';
    }

    if (!g.winner && g.phase === 'night') html += nightPanel(g, n);
    if (!g.winner && g.phase === 'day' && !g.pendingShots.length) html += dayPanel(g);
    else if (!g.winner && g.phase === 'day' && g.day === 1) html += '<div class="card"><p class="muted">第一天先竞选警长再开枪：</p>' + sheriffRow(g) + '</div>';
    html += '<div class="card"><h3>对局记录</h3><ol class="log">' + g.log.map(function (l) { return '<li><span class="muted">第' + l.day + (l.phase === 'night' ? '夜' : '天') + '</span> ' + esc(l.text) + '</li>'; }).join('') + '</ol></div>';
    app.innerHTML = html;
    bindPlay(g, n);
    var lg = $('.log'); if (lg) lg.scrollTop = lg.scrollHeight;
  }

  function nightPanel(g, n) {
    var steps = E.nightSteps(g.roles), html = '<div class="card"><h2 style="margin-top:0">第 ' + g.day + ' 夜 · 按顺序操作</h2><div class="night-step"><b>天黑请闭眼</b></div>';
    function aliveRole(id) { return g.players.filter(function (p) { return p.alive && p.role === id; })[0]; }
    steps.forEach(function (s) {
      var holder = aliveRole(s.role) || (s.role === 'wolf' ? aliveSeats(g, function (p) { return R[p.role].camp === 'wolf'; })[0] : null);
      html += '<div class="night-step"><b>' + esc(R[s.role].name) + '</b>' + (holder ? '' : '<span class="muted">（已出局，法官照常念台词以免暴露）</span>') + '<div class="script">' + esc(s.text) + '</div>';
      if (!holder) { html += '</div>'; return; }
      if (s.role === 'guard') html += '<div class="row">守护：<select data-n="guard">' + seatOptions(g, n.guard, function (p) { return p.seat !== g.guardLast; }, '空守') + '</select>' + (g.guardLast ? '<span class="muted">昨晚守了 ' + g.guardLast + ' 号</span>' : '') + '</div>';
      if (s.role === 'wolf') html += '<div class="row">刀：<select data-n="kill">' + seatOptions(g, n.kill, function (p) { return p.role !== 'wolfbeauty'; }, '空刀') + '</select></div>';
      if (s.role === 'wolfbeauty') html += '<div class="row">魅惑：<select data-n="charm">' + seatOptions(g, n.charm, function (p) { return p.role !== 'wolfbeauty' && p.seat !== g.charmLast; }, '不魅惑') + '</select></div>';
      if (s.role === 'witch') {
        html += '<div>今晚被刀：<b>' + (n.kill ? seatLabel(g, +n.kill) : '无人（空刀）') + '</b></div><div class="row">' +
          (g.witch.antidote && n.kill ? '<label><input type="checkbox" data-n="save"' + (n.save ? ' checked' : '') + '>使用解药</label>' : '<span class="muted">' + (g.witch.antidote ? '' : '解药已用') + '</span>') +
          (g.witch.poison ? ' 毒：<select data-n="poison">' + seatOptions(g, n.poison, null, '不用毒') + '</select>' : '<span class="muted">毒药已用</span>') + '</div>';
      }
      if (s.role === 'seer') {
        var res = n.check ? E.seerResult(g.players[n.check - 1].role) : null;
        html += '<div class="row">查验：<select data-n="check">' + seatOptions(g, n.check, function (p) { return p.role !== 'seer'; }, '不查验') + '</select>' + (res ? '<b class="' + (res === 'wolf' ? 'wolf-t' : 'good-t') + '">' + (res === 'wolf' ? '狼人（拇指向下）' : '好人（拇指向上）') + '</b>' : '') + '</div>';
      }
      if (s.role === 'hunter' || s.role === 'wolfking') {
        var ok = holder.canShoot && String(n.poison) !== String(holder.seat);
        html += '<div>开枪状态：<b class="' + (ok ? 'good-t' : 'wolf-t') + '">' + (ok ? '可以开枪' : '不能开枪') + '</b></div>';
      }
      html += '</div>';
    });
    html += '<div class="row"><button class="btn primary" id="dawn">天亮结算</button></div></div>';
    return html;
  }

  function sheriffRow(g) {
    return '<div class="row"><label class="field"><span>警长</span><select id="sheriff">' + seatOptions(g, g.sheriff, null, '无警长 / 撕警徽') + '</select></label></div>';
  }

  function dayPanel(g) {
    var knight = g.players.filter(function (p) { return p.alive && p.role === 'knight'; })[0];
    var expl = aliveSeats(g, J.showRoles ? function (p) { return E.EXPLODERS[p.role]; } : null);
    var html = '<div class="card"><h2 style="margin-top:0">第 ' + g.day + ' 天 · 白天</h2><p class="muted">' + (g.day === 1 ? '第一天：先竞选警长，再公布死讯（首夜死者有遗言）。' : '公布死讯 → 遗言 → 按顺序发言 → 投票放逐。') + '</p>';
    html += sheriffRow(g);
    html += '<div class="row" style="margin-top:10px"><label class="field"><span>投票放逐</span><select id="exileT">' + seatOptions(g, '', null, '选择玩家') + '</select></label><button class="btn primary" id="exile">放逐</button><button class="btn" id="noexile">平票/无人出局</button></div>';
    if (expl.length) html += '<div class="row" style="margin-top:10px"><label class="field"><span>狼人自爆（选自爆者）</span><select id="explT">' + expl.map(function (p) { return '<option value="' + p.seat + '">' + p.seat + ' 号' + (p.name ? ' ' + esc(p.name) : '') + '</option>'; }).join('') + '</select></label>' +
      (g.roles.whitewolf ? '<label class="field"><span>白狼王带走（仅白狼王）</span><select id="explTake">' + seatOptions(g, '', null, '不带人') + '</select></label>' : '') + '<button class="btn danger" id="explode">自爆</button></div>';
    if (knight && !g.knightUsed) html += '<div class="row" style="margin-top:10px"><label class="field"><span>骑士 ' + knight.seat + ' 号决斗</span><select id="duelT">' + seatOptions(g, '', function (p) { return p.seat !== knight.seat; }, '选择目标') + '</select></label><button class="btn" id="duel">决斗</button></div>';
    html += '</div>';
    return html;
  }

  function bindPlay(g, n) {
    $('#undo').onclick = function () { if (!J.history.length) return; var h = JSON.parse(J.history.pop()); if (!h.game) h = { game: h }; J.game = h.game; J.awaitNight = !!h.awaitNight; J.night = h.night || {}; persist(); renderPlay(); toast('已撤销上一步'); };
    $('#toggleRoles').onclick = function () { if (!J.showRoles && !confirm('将显示所有玩家身份，确认只有法官在看屏幕？')) return; J.showRoles = !J.showRoles; persist(); renderPlay(); };
    $('#reset').onclick = function () { if (confirm('结束当前对局并重新设置？')) { var s = J.setup; J = newSetup(s.board === 'custom' ? 'n12a' : s.board); J.setup = s; persist(); renderSetup(); } };
    $$('[data-n]').forEach(function (el) {
      el.onchange = function () {
        var k = el.getAttribute('data-n');
        J.night[k] = el.type === 'checkbox' ? el.checked : (el.value ? +el.value : null);
        if (k === 'kill' && !J.night.kill) J.night.save = false;
        persist(); renderPlay();
      };
    });
    if ($('#dawn')) $('#dawn').onclick = function () {
      var r = apply(function (game) { return E.resolveNight(game, J.night); }, function (res) { return res.announce + (res.notes.length ? '（' + res.notes.join('；') + '）' : ''); });
      if (r) { J.night = {}; persist(); }
    };
    if ($('#shoot')) $('#shoot').onclick = function () { var t = +$('#shotT').value; if (!t) return toast('请选择开枪目标', true); afterShot(apply(function (game) { return E.shoot(game, game.pendingShots[0], t); }, '已开枪带走 ' + t + ' 号')); };
    if ($('#noshoot')) $('#noshoot').onclick = function () { afterShot(apply(function (game) { return E.shoot(game, game.pendingShots[0], null); }, '选择不开枪')); };
    if ($('#sheriff')) $('#sheriff').onchange = function (e) { apply(function (game) { return E.setSheriff(game, e.target.value ? +e.target.value : null); }); };
    function thenNight(res) {
      if (!res || !res.toNight || J.game.winner) return;
      if (J.game.pendingShots.length) { J.awaitNight = true; persist(); return; }
      J.game = E.toNight(J.game); persist(); renderPlay();
    }
    function afterShot(res) {
      if (res && J.awaitNight && !J.game.winner && !J.game.pendingShots.length) { J.awaitNight = false; J.game = E.toNight(J.game); persist(); renderPlay(); }
    }
    if ($('#exile')) $('#exile').onclick = function () {
      var t = +$('#exileT').value; if (!t) return toast('请选择放逐对象', true);
      thenNight(apply(function (game) { return E.exile(game, t); }, function (res) { return res.info === 'idiot' ? t + ' 号翻牌白痴，免于出局' : t + ' 号被放逐，请留遗言'; }));
    };
    if ($('#noexile')) $('#noexile').onclick = function () { apply(function (game) { if (game.pendingShots.length) throw new Error('还有玩家未处理开枪'); return E.toNight(game); }, '无人出局，进入黑夜'); };
    if ($('#explode')) $('#explode').onclick = function () {
      var s = +$('#explT').value, take = $('#explTake') ? +$('#explTake').value || null : null;
      if (take && g.players[s - 1].role !== 'whitewolf') return toast('只有白狼王自爆可以带人', true);
      thenNight(apply(function (game) { return E.explode(game, s, take); }, s + ' 号自爆，直接进入黑夜'));
    };
    if ($('#duel')) $('#duel').onclick = function () {
      var t = +$('#duelT').value; if (!t) return toast('请选择决斗目标', true);
      thenNight(apply(function (game) { return E.duel(game, t); }, function (res) { return res.info === 'wolf' ? '决斗成功：' + t + ' 号是狼人' : '决斗失败：' + t + ' 号是好人，骑士出局'; }));
    };
  }

  /* ---------------- 残局计算 ---------------- */
  function renderEndgame() {
    var s = load('ww.endgame.v1', { gods: 2, villagers: 2, wolves: 2, phase: 'day', antidote: false, rule: 'edge' });
    if (J && J.game && !J.game.winner && !J.game.pendingShots.length) {
      var c = E.counts(J.game);
      s.fromGame = { gods: c.gods, villagers: c.villagers, wolves: c.wolves, phase: J.game.phase, antidote: J.game.witch.antidote && J.game.players.some(function (p) { return p.alive && p.role === 'witch'; }), rule: J.game.rule, board: E.validateBoard(J.game.roles) };
    }
    function num(k, label) { return '<label class="field"><span>' + label + '</span><input type="number" min="0" max="12" id="e_' + k + '" value="' + (parseInt(s[k], 10) || 0) + '"></label>'; }
    var html = '<h1>残局计算</h1><p class="sub">输入场上存活人数，算出好人还能“投错”几次。简化模型：狼人每晚选择对好人最不利的刀法，女巫解药可挡一刀，不计猎人枪、毒药、守卫等额外技能。</p>';
    html += '<div class="card"><div class="row">' + num('gods', '存活神职') + num('villagers', '存活平民') + num('wolves', '存活狼人') +
      '<label class="field"><span>当前阶段</span><select id="e_phase"><option value="day"' + (s.phase === 'day' ? ' selected' : '') + '>白天（马上投票）</option><option value="night"' + (s.phase === 'night' ? ' selected' : '') + '>夜晚（马上被刀）</option></select></label>' +
      '<label class="field"><span>胜利规则</span><select id="e_rule"><option value="edge"' + (s.rule === 'edge' ? ' selected' : '') + '>屠边</option><option value="city"' + (s.rule === 'city' ? ' selected' : '') + '>屠城</option></select></label>' +
      '<label><input type="checkbox" id="e_antidote"' + (s.antidote ? ' checked' : '') + '>女巫还有解药</label></div>' +
      (s.fromGame ? '<button class="btn" id="e_fill" style="margin-top:10px">从法官台当前对局读取</button>' : '') + '</div><div class="card" id="e_out"></div>';
    html += '<div class="card"><h3>怎么用这个结果</h3><ul class="tips"><li><b>能错 0 次</b>：今天必须投中狼，只投信息最确定的人（查杀、悍跳狼）。</li><li><b>能错 1 次以上</b>：可以“试错”投一个高嫌疑位，但不要分票。</li><li><b>已无法单靠投票获胜</b>：必须靠技能创造轮次——女巫毒、猎人枪、骑士决斗、守卫守中、白痴翻牌。</li><li>狼人视角：好人能错 0 次时，制造分票或自爆打断归票，就有机会翻盘。</li></ul></div>';
    app.innerHTML = html;
    function calc() {
      ['gods', 'villagers', 'wolves'].forEach(function (k) { s[k] = Math.max(0, Math.min(12, parseInt($('#e_' + k).value, 10) || 0)); });
      s.phase = $('#e_phase').value; s.rule = $('#e_rule').value; s.antidote = $('#e_antidote').checked;
      var store = Object.assign({}, s); delete store.fromGame; delete store.board; save('ww.endgame.v1', store);
      var r = E.endgame({ gods: s.gods, villagers: s.villagers, wolves: s.wolves, phase: s.phase, antidote: s.antidote, rule: s.rule, boardGods: s.board ? s.board.gods : null, boardVillagers: s.board ? s.board.villagers : null });
      var out;
      if (r.done === 'good') out = '<div class="banner good">狼人已全部出局，好人获胜</div>';
      else if (r.done === 'wolf') out = '<div class="banner wolf">' + (s.rule === 'city' ? '好人已全部出局' : '一边已被屠光') + '，狼人获胜</div>';
      else if (r.done === 'tie') out = '<div class="banner tie">双方条件同时达成</div>';
      else if (r.mistakes < 0) out = '<div class="banner wolf">好人单靠投票已经赢不了</div><p>即使每天都投中狼，狼人也会先刀穿一边。必须靠技能（毒、枪、决斗、守中）额外出狼。</p>';
      else out = '<div class="banner ' + (r.mistakes === 0 ? 'tie' : 'good') + '">好人最多还能投错 ' + r.mistakes + ' 次</div><p>场上还剩 ' + s.wolves + ' 狼；如果好人一直投错，再投 ' + r.votesLeft + ' 次票狼人就赢了。' + (r.mistakes === 0 ? '<b class="gold-t">今天起每一票都必须投中狼。</b>' : '') + '</p>';
      $('#e_out').innerHTML = out;
    }
    $$('input,select', app).forEach(function (el) { el.oninput = el.onchange = calc; });
    if ($('#e_fill')) $('#e_fill').onclick = function () { var f = s.fromGame; ['gods', 'villagers', 'wolves'].forEach(function (k) { $('#e_' + k).value = f[k]; }); $('#e_phase').value = f.phase; $('#e_rule').value = f.rule; $('#e_antidote').checked = f.antidote; s.board = { gods: f.board.gods, villagers: f.board.villagers }; calc(); };
    calc();
  }

  /* ---------------- 规则术语 ---------------- */
  function renderRules() {
    var html = '<h1>规则与术语</h1><h2>胜利条件</h2><div class="grid">' + D.WIN_RULES.map(function (w) { return '<div class="card"><h3>' + esc(w.name) + '</h3><div>' + esc(w.text) + '</div></div>'; }).join('') + '</div>';
    html += '<h2>常见房规（开局前统一）</h2><div class="card"><ul class="tips"><li>女巫能否自救：常见为“仅首夜可自救”。</li><li>女巫同一晚能否用两瓶药：常见为“不能”。</li><li>同守同救：常见为“仍然死亡”。</li><li>警长：1.5 票，出局时可移交或撕毁警徽；首夜/首天死者有遗言，之后夜间死亡是否有遗言按房规。</li><li>平票：常见为平票玩家 PK 发言后再投，仍平票则无人出局。</li></ul></div>';
    html += '<h2>角色一览</h2><div class="card scroll-x"><table><tr><th>角色</th><th>阵营</th><th>技能</th></tr>' + Object.keys(R).map(function (id) { var r = R[id]; return '<tr><td><a href="#roles/' + id + '">' + esc(r.name) + '</a></td><td class="' + (r.camp === 'wolf' ? 'wolf-t' : 'good-t') + '">' + (r.camp === 'wolf' ? '狼人' : r.type === 'god' ? '神职' : '平民') + '</td><td>' + esc(r.skill) + '</td></tr>'; }).join('') + '</table></div>';
    html += '<h2>术语表</h2><div class="card scroll-x"><table>' + D.GLOSSARY.map(function (g) { return '<tr><th>' + esc(g[0]) + '</th><td>' + esc(g[1]) + '</td></tr>'; }).join('') + '</table></div>';
    app.innerHTML = html;
  }

  /* ---------------- 路由 ---------------- */
  function route() {
    var h = (location.hash || '#guide').slice(1).split('/');
    var tab = h[0] || 'guide', param = '';
    try { param = h[1] ? decodeURIComponent(h[1]) : ''; } catch (e) { param = ''; }
    var views = { guide: renderGuide, roles: renderRoles, judge: renderJudge, endgame: renderEndgame, rules: renderRules };
    if (!views[tab]) tab = 'guide';
    $$('#tabs a', document).forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-tab') === tab); });
    views[tab](param);
    if (tab !== 'guide' || !param) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
