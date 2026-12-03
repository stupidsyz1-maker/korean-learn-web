/* 韩语学习 · Web 端主逻辑 */
(function () {
  'use strict';

  var D = window.KOREAN_DATA;
  var SRS = window.SRS;
  var DAY = 86400000;
  var MIN = 60000;

  /* ================= 基础工具 ================= */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { localStorage.setItem(k, JSON.stringify(v)); },
    del: function (k) { localStorage.removeItem(k); }
  };
  var SS = {
    get: function (k, d) { try { var v = sessionStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { sessionStorage.setItem(k, JSON.stringify(v)); },
    del: function (k) { sessionStorage.removeItem(k); }
  };
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function toast(msg, ms) {
    var box = $('#toast');
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () { el.remove(); }, ms || 2400);
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return ymd(Date.now()); }
  function hhmm(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  /* ================= 词条索引 ================= */
  if (!D) { document.body.innerHTML = '<p style="padding:40px;text-align:center">词库未加载，请先运行 node build.mjs</p>'; return; }
  var INDEX = {};
  D.vocabulary.forEach(function (v) { INDEX[v.id] = { type: 'vocab', d: v }; });
  D.grammar.forEach(function (g) { INDEX[g.id] = { type: 'gram', d: g }; });
  D.ecommerce.forEach(function (v) { INDEX[v.id] = { type: 'ecom', d: v }; });

  var TYPES = { vocab: '单词', gram: '语法', ecom: '电商', slang: '流行语', custom: '生词本' };

  /* ---------- 服务端动态补充：流行语 / 导入的 TOPIK 题 ---------- */
  var slangExtraItems = [];
  var importedTopik = [];
  var importedCatti = [];
  var SLANG_EXTRA_TOPIC = { code: 'S7', name: '新词补充' };
  function allSlang() { return (D.slang || []).concat(slangExtraItems); }
  function allTopik() { return (D.topik || []).concat(importedTopik); }
  function allCattiQ() { return ((D.catti && D.catti.questions) || []).concat(importedCatti); }
  function slangTopicsAll() {
    var t = (D.meta.slangTopics || []).slice();
    if (slangExtraItems.length) t.push({ code: 'S7', name: SLANG_EXTRA_TOPIC.name, count: slangExtraItems.length });
    return t;
  }
  function attachSlang(items) {
    if (!Array.isArray(items)) return 0;
    var seen = {};
    allSlang().forEach(function (s) { seen[s.ko.replace(/\s/g, '') + '|' + (s.type || '')] = 1; });
    var added = 0;
    items.forEach(function (s) {
      if (!s || !s.ko || !s.zh) return;
      var k = String(s.ko).replace(/\s/g, '') + '|' + (s.type || '');
      if (seen[k] || !/^sx|^s\d{2}$/.test(String(s.id || ''))) return;
      seen[k] = 1;
      slangExtraItems.push(s);
      added++;
    });
    if (added) D.meta.counts.slang = allSlang().length;
    return added;
  }
  function attachTopik(items) {    if (!Array.isArray(items)) return 0;
    var ids = {};
    allTopik().forEach(function (t) { ids[t.id] = 1; });
    var added = 0;
    items.forEach(function (t) {
      if (!t || !t.id || ids[t.id] || !t.stem) return;
      ids[t.id] = 1;
      importedTopik.push(t);
      added++;
    });
    if (added) {
      D.meta.counts.topik = allTopik().length;
      D.meta.topikSections = ['全部'].concat(allTopik().map(function (t) { return t.section; }).filter(function (v, i, a) { return a.indexOf(v) === i; }));
    }
    return added;
  }
  function attachCatti(items) {
    if (!Array.isArray(items)) return 0;
    var ids = {};
    allCattiQ().forEach(function (q) { ids[q.id] = 1; });
    var added = 0;
    items.forEach(function (q) {
      if (!q || !q.id || ids[q.id] || !q.prompt || !q.ref) return;
      ids[q.id] = 1;
      importedCatti.push(q);
      added++;
    });
    if (added) D.meta.counts.cattiQuestions = allCattiQ().length;
    return added;
  }

  function loadServerExtras() {
    if (!KL.config.serverOnline) return;
    KL.slangList().then(function (j) {
      if (!j || !j.ok || !j.items) return;
      attachSlang(j.items.filter(function (s) { return String(s.id).indexOf('sx') === 0; }));
      if (state.view === 'slang') renderSlang();
      if (state.view === 'home') renderHome();
    }).catch(function () {});
    KL.topikImported().then(function (j) {
      if (!j || !j.ok || !j.items) return;
      attachTopik(j.items);
      if (state.view === 'reading') renderReading();
    }).catch(function () {});
    KL.cattiImported().then(function (j) {
      if (!j || !j.ok || !j.items) return;
      attachCatti(j.items);
      if (state.view === 'reading' && readingMode === 'catti') renderCatti();
    }).catch(function () {});
  }

  var LEVELS = ['全部', '초급', '중급', '고급', '외래어', '비격식'];
  var LEVEL_NOTE = { '초급': 'TOPIK 1–2급', '중급': 'TOPIK 3–4급', '고급': 'TOPIK 5–6급', '외래어': '外来词', '비격식': '网络流行语（口语，勿用于正式场合）' };

  // 依据 TOPIK 等级把词条归入 초급/중급/고급；外来词、流行语单独成组
  function levelGroup(item) {
    if (!item) return '기타';
    if (item.kind === 'slang') return '비격식';
    if (item.kind === 'loanword') return '외래어';
    var n = parseInt(String(item.level || '').replace(/[^0-9]/g, ''), 10);
    if (!n) return '기타';
    if (n <= 2) return '초급';
    if (n <= 4) return '중급';
    return '고급';
  }

  function customWords() { return (state.progress && state.progress.custom) || []; }

  function registerCustom(w) {
    if (!state.progress) return null;
    state.progress.custom = state.progress.custom || [];
    var id = 'c' + uid();
    var item = {
      id: id, ko: w.ko, zh: w.zh, pos: w.pos || '单词', level: w.level || 'TOPIK 3급',
      exKo: w.exKo || '', exZh: w.exZh || '', note: w.note || ('来自：' + (w.src || '阅读/查词')),
      kind: 'custom', custom: true, lesson: '我的生词本', addedAt: Date.now()
    };
    state.progress.custom.unshift(item);
    INDEX[id] = { type: 'custom', d: item };
    return item;
  }

  function importCustomWords(words) {
    if (!Array.isArray(words) || !state.progress) return 0;
    state.progress.custom = state.progress.custom || [];
    var seen = {};
    state.progress.custom.forEach(function (w) { seen[(w.ko || '') + '|' + (w.zh || '')] = 1; });
    var added = 0;
    words.forEach(function (w) {
      if (!w || !w.ko) return;
      var k = (w.ko || '') + '|' + (w.zh || '');
      if (seen[k]) return;
      seen[k] = 1;
      var item = registerCustom({ ko: w.ko, zh: w.zh, pos: w.pos, exKo: w.exKo, exZh: w.exZh, src: '共享完整记录' });
      if (item) {
        state.progress.cards[item.id] = SRS.newCard();
        added++;
      }
    });
    if (added) { saveProgress(); renderAll(); }
    return added;
  }

  function describeItem(id) {
    var x = INDEX[id];
    if (!x) return { ko: id, zh: '', type: '记录' };
    var d = x.d || {};
    return {
      ko: d.ko || d.word || d.pattern || d.title || id,
      zh: d.zh || d.meaning || d.note || '',
      type: TYPES[x.type] || '记录'
    };
  }

  function allItems() {
    var out = [];
    D.vocabulary.forEach(function (v) { out.push({ type: 'vocab', id: v.id, d: v, lesson: v.lesson }); });
    D.ecommerce.forEach(function (v) { out.push({ type: 'ecom', id: v.id, d: v, lesson: '电商 · ' + v.cat }); });
    D.grammar.forEach(function (g) { out.push({ type: 'gram', id: g.id, d: g, lesson: '语法 · ' + (g.group || '句型') }); });
    customWords().forEach(function (v) { out.push({ type: 'custom', id: v.id, d: v, lesson: '我的生词本' }); });
    return out;
  }

  /* ================= 账号与登录 ================= */
  var USERS_KEY = 'kl:users';
  var SESSION_KEY = 'kl:session';

  function loadUsers() { return LS.get(USERS_KEY, []); }
  function saveUsers(list) { LS.set(USERS_KEY, list); }

  // 本地模式的口令派生：加盐多轮散列（仅本机校验用；接后端后由服务端 PBKDF2 存储）
  function hashPwd(pw, salt) {
    var s = salt + '|' + pw + '|kl';
    var h = 2166136261;
    for (var round = 0; round < 200; round++) {
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = (h * 16777619) >>> 0;
      }
      s = h.toString(36) + s;
    }
    return 'v1$' + h.toString(36);
  }

  function findUser(kind, val) {
    var users = loadUsers();
    for (var i = 0; i < users.length; i++) {
      if (kind === 'account' && users[i].account && users[i].account.toLowerCase() === String(val).toLowerCase()) return users[i];
      if (kind === 'phone' && users[i].phone === String(val)) return users[i];
      if (kind === 'id' && users[i].id === val) return users[i];
    }
    return null;
  }

  function createUser(data) {
    var users = loadUsers();
    var u = {
      id: uid(),
      name: data.name || (data.account ? data.account : '学习者'),
      account: data.account || '',
      phone: data.phone || '',
      loginType: data.loginType || 'account',
      salt: uid(),
      createdAt: Date.now()
    };
    if (data.password) u.pwd = hashPwd(data.password, u.salt);
    users.push(u);
    saveUsers(users);
    return u;
  }

  function makeSession(user, remember) {
    var sess = {
      uid: user.id, token: user.token || uid(), remember: !!remember,
      remote: !!user.remote, exp: Date.now() + (remember ? 180 * DAY : 12 * 60 * MIN)
    };
    if (remember) { LS.set(SESSION_KEY, sess); SS.del(SESSION_KEY); } else { SS.set(SESSION_KEY, sess); LS.del(SESSION_KEY); }
    return sess;
  }
  function readSession() {
    var s = LS.get(SESSION_KEY, null) || SS.get(SESSION_KEY, null);
    if (!s || !s.uid) return null;
    if (s.exp && s.exp < Date.now()) { LS.del(SESSION_KEY); SS.del(SESSION_KEY); return null; }
    return s;
  }
  function clearSession() { LS.del(SESSION_KEY); SS.del(SESSION_KEY); }

  /* ================= 学习进度 ================= */
  var state = { user: null, progress: null, view: 'home' };

  function blankProgress() {
    return {
      cards: {},
      history: [],
      custom: [],
      reading: {},
      topik: {},
      verified: {},
      settings: { newPerDay: 12, reviewLimit: 120, sound: true, reverse: false, reminder: { enabled: false, time: '21:00', last: '' } },
      streak: { count: 0, last: '' },
      createdAt: Date.now()
    };
  }
  function progressKey(id) { return 'kl:progress:' + id; }
  function loadProgress(uidv) {
    var p = LS.get(progressKey(uidv), null);
    if (!p) return blankProgress();
    var base = blankProgress();
    p.cards = p.cards || {};
    p.history = p.history || [];
    p.custom = p.custom || [];
    p.reading = p.reading || {};
    p.topik = p.topik || {};
    p.settings = Object.assign({}, base.settings, p.settings || {});
    p.settings.reminder = Object.assign({}, base.settings.reminder, (p.settings || {}).reminder || {});
    p.streak = Object.assign({}, base.streak, p.streak || {});
    return p;
  }
  function saveProgress() {
    if (!state.user) return;
    LS.set(progressKey(state.user.id), state.progress);
    if (window.KLSync && KLSync.queueSync) KLSync.queueSync();
    syncRemote();
  }

  /* 与后端同步：整份进度（卡片/历史/生词本/阅读/TOPIK/设置/连续天数） */
  function syncRemote() {
    if (!KL.config.serverOnline || !state.user || !state.user.remote || !state.user.token) return;
    fetch(KL.config.apiBase + '/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.user.token },
      body: JSON.stringify(state.progress)
    }).then(function (res) {
      if (res.status === 401) state.user.remote = false;
    }).catch(function () {});
  }

  function pickCard(a, b) {
    if (!a) return b;
    if (!b) return a;
    if ((a.last || 0) > (b.last || 0)) return a;
    if ((a.last || 0) < (b.last || 0)) return b;
    return (a.reps || 0) >= (b.reps || 0) ? a : b;
  }

  function mergeProgress(local, remote) {
    var base = blankProgress();
    local = local || base;
    remote = remote || {};
    var cards = Object.assign({}, remote.cards || {});
    Object.keys(local.cards || {}).forEach(function (id) {
      cards[id] = pickCard(local.cards[id], cards[id]);
    });

    var seen = {};
    var custom = [];
    (local.custom || []).concat(remote.custom || []).forEach(function (w) {
      if (!w || !w.ko) return;
      var k = w.ko + '|' + (w.zh || '');
      if (seen[k]) return; seen[k] = 1; custom.push(w);
    });

    var hseen = {};
    var history = [];
    (local.history || []).concat(remote.history || []).forEach(function (h) {
      if (!h) return;
      var k = (h.id || '') + '|' + (h.t || '') + '|' + (h.type || '') + '|' + (h.g || h.grade || '');
      if (hseen[k]) return; hseen[k] = 1; history.push(h);
    });
    history.sort(function (a, b) { return (b.t || 0) - (a.t || 0); });

    return {
      cards: cards,
      history: history.slice(0, 2000),
      custom: custom,
      reading: Object.assign({}, remote.reading || {}, local.reading || {}),
      topik: Object.assign({}, remote.topik || {}, local.topik || {}),
      verified: Object.assign({}, remote.verified || {}, local.verified || {}),
      settings: Object.assign({}, base.settings, remote.settings || {}, local.settings || {}, {
        reminder: Object.assign({}, base.settings.reminder, (remote.settings || {}).reminder || {}, (local.settings || {}).reminder || {})
      }),
      streak: {
        count: Math.max((local.streak || {}).count || 0, (remote.streak || {}).count || 0),
        last: ((local.streak || {}).last || '') > ((remote.streak || {}).last || '') ? local.streak.last : (remote.streak || {}).last || ''
      },
      createdAt: Math.min(local.createdAt || Date.now(), remote.createdAt || Date.now())
    };
  }

  var lastPull = 0;
  function pullRemote() {
    if (!KL.config.serverOnline || !state.user || !state.user.remote || !state.user.token) return;
    if (Date.now() - lastPull < 15000) return;
    lastPull = Date.now();    fetch(KL.config.apiBase + '/api/progress', { headers: { Authorization: 'Bearer ' + state.user.token } })
      .then(function (res) {
        if (res.status === 401) { state.user.remote = false; return null; }
        return res.json();
      })
      .then(function (j) {
        if (!j || !j.ok || !j.progress) return;
        state.progress = mergeProgress(state.progress, j.progress);
        LS.set(progressKey(state.user.id), state.progress);
        (state.progress.custom || []).forEach(function (w) { INDEX[w.id] = { type: 'custom', d: w }; });
        syncRemote();
        renderAll();
        renderMe();
      }).catch(function () {});
  }

  /* ================= 登录界面交互 ================= */
  var authMode = 'login'; // login | register
  var pendingCode = null;

  function switchAuthTab(tab) {
    $$('#auth-tabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    $('#panel-pwd').classList.toggle('hidden', tab !== 'pwd');
    $('#panel-phone').classList.toggle('hidden', tab !== 'phone');
    $('#panel-wechat').classList.toggle('hidden', tab !== 'wechat');
  }

  function setAuthMode(mode) {
    authMode = mode;
    $('#pwd-name-field').classList.toggle('hidden', mode !== 'register');
    $('#pwd-submit').textContent = mode === 'register' ? '注册并登录' : '登录';
    $('#pwd-switch').textContent = mode === 'register' ? '已有账号？去登录' : '还没有账号？注册一个';
  }

  function enterApp(user) {
    state.user = user;
    state.progress = loadProgress(user.id);
    (state.progress.custom || []).forEach(function (w) { INDEX[w.id] = { type: 'custom', d: w }; });
    $('#view-auth').classList.add('hidden');
    $('#app').classList.remove('hidden');
    renderAll();
    startReminderLoop();
    KL.checkServer().then(function () { loadServerExtras(); renderMe(); });
    if (window.KLSync && KLSync.appReady) KLSync.appReady();
    if (user.remote) pullRemote();
    toast('欢迎回来，' + user.name);
  }

  function postJson(path, body) {
    return fetch(KL.config.apiBase + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) { return { status: res.status, data: j }; });
    });
  }

  function cacheServerUser(user) {
    var users = loadUsers();
    var u = users.filter(function (x) { return x.id === user.id; })[0];
    var clean = { id: user.id, name: user.name, account: user.account || '', phone: user.phone || '', loginType: user.loginType || 'account', createdAt: Date.now() };
    if (u && u.avatar) clean.avatar = u.avatar;
    if (user.avatar) clean.avatar = user.avatar;
    if (!u) users.push(clean);
    else Object.assign(u, clean);
    saveUsers(users);
    return clean;
  }

  function serverRegister(account, password, name, remember, silent) {
    return postJson('/api/register', { account: account, password: password, name: name || account, remember: !!remember })
      .then(function (r) {
        if (!r.data || !r.data.ok) {
          if (!silent) toast(r.data.message || '注册失败');
          return false;
        }
        var u = Object.assign({}, r.data.user, { token: r.data.token, remote: true });
        cacheServerUser(u);
        makeSession(u, remember);
        enterApp(u);
        return true;
      });
  }

  // 服务端在线时，账号是服务端账号；旧的本机账号首次登录会自动在服务端建同账号并保留本机进度
  function serverLogin(account, password, remember) {
    return postJson('/api/login', { account: account, password: password, remember: !!remember })
      .then(function (r) {
        if (r.data && r.data.ok) {
          var u = Object.assign({}, r.data.user, { token: r.data.token, remote: true });
          cacheServerUser(u);
          makeSession(u, remember);
          enterApp(u);
          return true;
        }
        if (r.status === 404) {
          var lu = findUser('account', account);
          if (lu && lu.pwd && hashPwd(password, lu.salt) === lu.pwd) {
            return serverRegister(account, password, lu.name, remember);
          }
          toast('账号不存在，请先注册');
          return false;
        }
        toast(r.data.message || '登录失败');
        return false;
      });
  }

  function doLogin(account, password, remember, retried) {
    if (!KL.config.serverOnline && !retried) {
      return KL.checkServer().then(function () { return doLogin(account, password, remember, true); });
    }
    if (KL.config.serverOnline) return serverLogin(account, password, remember);
    var u = findUser('account', account);
    if (!u) { toast('账号不存在，请先注册'); return false; }
    if (!u.pwd) { toast('该账号是微信/手机号注册，请用对应方式登录'); return false; }
    if (hashPwd(password, u.salt) !== u.pwd) { toast('密码不正确'); return false; }
    var sess = makeSession(u, remember);
    enterApp(Object.assign({}, u, { token: sess.token }));
    return true;
  }

  function doRegister(account, password, name, remember, retried) {
    account = String(account || '').trim();
    if (account.length < 3) { toast('账号至少 3 个字符'); return false; }
    if (String(password).length < 6) { toast('密码至少 6 位'); return false; }
    if (!KL.config.serverOnline && !retried) {
      return KL.checkServer().then(function () { return doRegister(account, password, name, remember, true); });
    }
    if (KL.config.serverOnline) return serverRegister(account, password, name, remember);
    if (/^\d{11}$/.test(account) && findUser('phone', account)) { toast('该手机号已用验证码注册，请用手机号登录'); return false; }
    if (findUser('account', account)) { toast('该账号已被注册'); return false; }
    var u = createUser({ account: account, password: password, name: name || account, loginType: 'account' });
    var sess = makeSession(u, remember);
    enterApp(Object.assign({}, u, { token: sess.token }));
    return true;
  }

  function guestLogin() {
    var u = findUser('id', 'local-guest');
    if (!u) {
      u = { id: 'local-guest', name: '本机访客', account: '', phone: '', loginType: 'guest', salt: uid(), createdAt: Date.now() };
      var users = loadUsers(); users.push(u); saveUsers(users);
    }
    var sess = makeSession(u, true);
    enterApp(Object.assign({}, u, { token: sess.token }));
  }

  /* ================= 导航 ================= */
  function go(view) {
    state.view = view;
    ['home', 'learn', 'reading', 'grammar', 'slang', 'ecom', 'me'].forEach(function (v) {
      $('#view-' + v).classList.toggle('hidden', v !== view);
    });
    $$('#tabs button').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    if (view === 'home') renderHome();
    if (view === 'learn') renderLearn();
    if (view === 'reading') renderReading();
    if (view === 'grammar') renderGrammar();
    if (view === 'slang') renderSlang();
    if (view === 'ecom') renderEcom();
    if (view === 'me') renderMe();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderAll() {
    renderHome(); renderLearn(); renderReading(); renderGrammar(); renderSlang(); renderEcom(); renderMe();
    updateBadges();
  }

  function updateBadges() {
    var due = SRS.dueList(state.progress.cards).length;
    ['#top-due-dot', '#reminder-dot'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.textContent = due > 99 ? '99+' : String(due);
      el.classList.toggle('hidden', due === 0);
    });
    var streak = state.progress.streak.count || 0;
    $('#top-sub').textContent = '连续 ' + streak + ' 天 · 已学 ' + Object.keys(state.progress.cards).length + ' 条';
  }

  /* ================= 首页 ================= */
  function renderHome() {
    var p = state.progress;
    var cards = p.cards;
    var st = SRS.stats(cards);
    var due = st.due;
    var total = D.meta.counts.vocabulary + D.meta.counts.grammar + D.meta.counts.ecommerce;
    var learned = Object.keys(cards).length;
    var newLeft = Math.max(0, p.settings.newPerDay - todayNewCount());
    var forecast = SRS.forecast(cards, 7);
    var max = Math.max.apply(null, forecast.concat([1]));
    var todayDone = p.history.filter(function (h) { return ymd(h.t) === today(); }).length;

    var bars = forecast.map(function (n, i) {
      var h = Math.max(4, Math.round((n / max) * 78));
      var label = i === 0 ? '今天' : '+' + i + '天';
      return '<div class="bar"><b>' + (n || '') + '</b><i style="height:' + h + 'px"></i><em>' + label + '</em></div>';
    }).join('');

    var hour = new Date().getHours();
    var greet = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 19 ? '下午好' : '晚上好';

    $('#view-home').innerHTML =
      '<div class="hero">' +
        '<h2>' + greet + '，' + esc(state.user.name) + '</h2>' +
        '<p>' + (due > 0 ? '有 ' + due + ' 条已经到期，趁记忆还没彻底忘掉，先过一遍。' : '今天没有到期卡片，可以学几条新的。') + '</p>' +
        '<div class="hero-stats">' +
          '<div><b>' + due + '</b><span>待复习</span></div>' +
          '<div><b>' + st.mastered + '</b><span>已掌握</span></div>' +
          '<div><b>' + (p.streak.count || 0) + '</b><span>连续天数</span></div>' +
        '</div>' +
        '<div class="hero-actions">' +
          '<button class="btn solid" data-act="review">开始复习</button>' +
          '<button class="btn" data-act="new">学新词</button>' +
        '</div>' +
      '</div>' +

      '<div class="card" style="margin-top:14px">' +
        '<div class="grid3">' +
          '<div class="stat"><b>' + learned + '</b><span>已学条目</span></div>' +
          '<div class="stat"><b>' + todayDone + '</b><span>今日复习</span></div>' +
          '<div class="stat"><b>' + Math.round((learned / total) * 100) + '%</b><span>总进度</span></div>' +
        '</div>' +
        '<div class="progress" style="margin-top:6px"><i style="width:' + Math.round((learned / total) * 100) + '%"></i></div>' +
      '</div>' +

      '<div class="section-title"><h2>未来 7 天复习量</h2><span>共 ' + forecast.reduce(function (a, b) { return a + b; }, 0) + ' 次</span></div>' +
      '<div class="card"><div class="bars">' + bars + '</div>' +
        '<p class="hint" style="margin:12px 0 0">按艾宾浩斯遗忘曲线排期：新学 → 1 天后 → 3 天后 → 7 天后 → 按难度系数递增；答错会回到 1 天后重学。</p></div>' +

      '<div class="section-title"><h2>今日计划</h2><span>可调整</span></div>' +
      '<div class="card">' +
        '<div class="plan"><span class="t">新词</span><span class="d">今日还可学 ' + newLeft + ' 条（上限 ' + p.settings.newPerDay + '）</span><span class="p">' + (newLeft > 0 ? '可开始' : '已完成') + '</span></div>' +
        '<div class="plan"><span class="t">复习</span><span class="d">到期 ' + due + ' 条，单次上限 ' + p.settings.reviewLimit + ' 条</span><span class="p">' + (due > 0 ? '待处理' : '已清空') + '</span></div>' +
        '<div class="plan"><span class="t">提醒</span><span class="d">' + (p.settings.reminder.enabled ? '每天 ' + p.settings.reminder.time + ' 提醒' : '未开启') + '</span><span class="p">右下角设置</span></div>' +
      '</div>' +

      '<div class="section-title"><h2>词库概况</h2><span>' + D.meta.source + '</span></div>' +
      '<div class="card" style="color:#3a3f55;font-size:13.5px;line-height:1.9">' +
        '单词 <b>' + D.meta.counts.vocabulary + '</b> 条（含外来词 <b>' + D.meta.counts.loanwords + '</b>） · 语法 <b>' + D.meta.counts.grammar + '</b> 条 · 电商 <b>' + D.meta.counts.ecommerce + '</b> 条<br>' +
        '阅读 <b>' + D.meta.counts.reading + '</b> 篇（' + D.meta.counts.readingQuestions + ' 道理解题） · TOPIK 题库 <b>' + D.meta.counts.topik + '</b> 题 · CATTI <b>' + D.meta.counts.cattiVocab + '</b> 词 / <b>' + D.meta.counts.cattiQuestions + '</b> 模拟题 · 我的生词本 <b>' + customWords().length + '</b> 条<br>' +
        '<span class="hint">词条覆盖 TOPIK 1–6급 高频核心，逐条人工校对；例句统一用해요体/自然书面体。点词条里的「Papago 查词」可实时比对释义。</span>' +
      '</div>';

    $$('#view-home [data-act]').forEach(function (b) {
      b.onclick = function () { startSession(b.dataset.act); };
    });
  }

  function todayNewCount() {
    var p = state.progress;
    return p.history.filter(function (h) {
      return ymd(h.t) === today() && h.isNew;
    }).length;
  }

  /* ================= 词汇页（分级 + 生词本） ================= */
  var learnLevel = '全部';
  var learnQuery = '';
  var learnMode = 'lessons'; // lessons | wordbook

  function matchQuery(v, q) {
    if (!q) return true;
    return (v.ko + ' ' + v.zh + ' ' + (v.pos || '') + ' ' + (v.note || '') + ' ' + (v.origin || '') + ' ' + (v.exKo || ''))
      .toLowerCase().indexOf(q) >= 0;
  }

  function bindSearch(id, setQuery, render) {
    var input = $(id);
    if (!input) return;
    var composing = false, last = null;
    function commit(value) {
      value = String(value == null ? '' : value);
      if (value === last) return;
      last = value;
      setQuery(value);
      render();
      var s = $(id);
      if (s) {
        try { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } catch (e) {}
      }
    }
    input.addEventListener('compositionstart', function () { composing = true; });
    input.addEventListener('compositionend', function (e) {
      composing = false;
      setTimeout(function () { commit(e.target.value); }, 0);
    });
    input.addEventListener('input', function (e) {
      if (composing || e.isComposing) return;
      commit(e.target.value);
    });
  }

  function renderLearn(keepHeader) {
    var cards = state.progress.cards;
    var q = learnQuery.trim().toLowerCase();
    var wb = customWords();

    var header = '<div class="section-title"><h2>词汇总库</h2><span>' + D.meta.counts.vocabulary + ' 条 · ' + D.meta.lessons.length + ' 个主题</span></div>' +
      '<div class="card" style="padding:12px;margin-bottom:10px">' +
        '<input id="learn-search" placeholder="搜韩文 / 中文，例：회의 / 会议" value="' + esc(learnQuery) + '" style="width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#fbfbfe;outline:none" />' +
      '</div>' +
      '<div class="chips" id="learn-levels">' + LEVELS.filter(function (lv) { return lv !== '비격식'; }).map(function (lv) {
        return '<button class="chip' + (lv === learnLevel ? ' active' : '') + '" data-lv="' + lv + '">' + lv + '</button>';
      }).join('') + '</div>' +
      '<div class="grid2" style="margin:10px 0 14px">' +
        '<button class="btn ' + (learnMode === 'lessons' ? 'btn-primary' : 'btn-line') + '" data-mode="lessons">按主题学</button>' +
        '<button class="btn ' + (learnMode === 'wordbook' ? 'btn-primary' : 'btn-line') + '" data-mode="wordbook">生词本 (' + wb.length + ')</button>' +
      '</div>';

    var body = '';
    if (q) {
      var hits = D.vocabulary.filter(function (v) { return matchQuery(v, q); }).slice(0, 100);
      hits = hits.concat(D.ecommerce.filter(function (v) { return matchQuery(v, q); }).slice(0, 30));
      if (!hits.length) body += '<p class="hint" style="text-align:center;padding:24px">没有匹配的词条，可点词条页的「국립국어원 辞书核对」按官方词典查</p>';
      else body += '<p class="hint" style="margin:0 2px 10px">找到 ' + hits.length + ' 条（最多显示 130 条）</p>';
      hits.forEach(function (v) {
        body += '<div class="item-card"><div class="item-head"><span class="pat">' + esc(v.ko) + '</span>' +
          '<span class="zh">' + esc(v.zh) + '</span><span class="tag">' + esc(levelGroup(v)) + '</span></div>' +
          '<div class="item-body open">' +
            '<div class="kv"><b>中文</b>' + esc(v.zh) + '</div>' +
            (v.origin ? '<div class="kv"><b>词源</b>' + esc(v.origin) + '</div>' : '') +
            (v.exKo ? '<div class="ex"><div class="ko">' + esc(v.exKo) + ' <button class="btn btn-sm btn-line" data-speak="' + esc(v.exKo) + '">▶</button></div><div class="zh">' + esc(v.exZh) + '</div></div>' : '') +
            (v.note ? '<div class="note">' + esc(v.note) + '</div>' : '') +
            '<div class="grid2" style="margin-top:10px">' +
              '<button class="btn btn-line btn-sm" data-verify="' + v.id + '">辞书核对</button>' +
              '<button class="btn btn-primary btn-sm" data-add="' + v.id + '">' + (cards[v.id] ? '已在队列' : '加入复习') + '</button>' +
            '</div>' +
          '</div></div>';
      });
    } else if (learnMode === 'wordbook') {
      if (!wb.length) {
        body += '<div class="card" style="text-align:center;color:var(--muted);padding:26px">' +
          '生词本还是空的。<br>在「阅读」里点任意不认识的词，或在词条页搜到新词，都能一键存进来。</div>';
      } else {
        body += '<div class="section-title"><h2>我的生词本</h2><span>' + wb.length + ' 条</span></div>';
        wb.forEach(function (w) {
          body += '<div class="item-card"><div class="item-head"><span class="pat" style="color:#0b7a5b">' + esc(w.ko) + '</span>' +
            '<span class="zh">' + esc(w.zh) + '</span><span class="tag">' + esc(w.level || '') + '</span></div>' +
            '<div class="item-body open">' +
              '<div class="kv"><b>中文</b>' + esc(w.zh) + '</div>' +
              (w.exKo ? '<div class="ex"><div class="ko">' + esc(w.exKo) + '</div><div class="zh">' + esc(w.exZh) + '</div></div>' : '') +
              (w.note ? '<div class="note">' + esc(w.note) + '</div>' : '') +
              '<div class="grid3" style="margin-top:10px">' +
                '<button class="btn btn-line btn-sm" data-del="' + w.id + '">删除</button>' +
                '<button class="btn btn-line btn-sm" data-verify="' + w.id + '">辞书核对</button>' +
                '<button class="btn btn-primary btn-sm" data-add="' + w.id + '">' + (cards[w.id] ? '已在队列' : '加深记忆') + '</button>' +
              '</div>' +
            '</div></div>';
        });
        body += '<div class="grid2" style="margin-top:6px">' +
          '<button class="btn btn-ghost" data-act="review">复习到期（' + SRS.dueList(cards).length + '）</button>' +
          '<button class="btn btn-ghost" data-act="wb-all">整本复习</button></div>';
      }
    } else {
      var lessons = D.meta.lessons.filter(function (ls) {
        return D.vocabulary.some(function (v) {
          return v.lesson === ls && (learnLevel === '全部' ? true : levelGroup(v) === learnLevel) && matchQuery(v, q);
        });
      });
      if (!lessons.length) body += '<p class="hint" style="text-align:center;padding:24px">该分级下暂无主题</p>';
      lessons.forEach(function (ls, i) {
        var items = D.vocabulary.filter(function (v) {
          return v.lesson === ls && (learnLevel === '全部' ? true : levelGroup(v) === learnLevel) && !v.needsZh;
        });
        var done = items.filter(function (v) { return cards[v.id]; }).length;
        var pct = items.length ? Math.round((done / items.length) * 100) : 0;
        body += '<div class="lesson" data-lesson="' + esc(ls) + '">' +
          '<div class="ic">' + (i + 1) + '</div>' +
          '<div class="meta"><b>' + esc(ls.replace(/^[LMWA]\d+\s*/, '')) + '</b>' +
            '<span>' + esc(ls.split(' ')[0]) + ' · ' + done + ' / ' + items.length + ' 已学</span>' +
            '<div class="progress"><i style="width:' + pct + '%"></i></div></div>' +
          '<div class="go">›</div></div>';
      });
    }

    var host = $('#view-learn');
    if (keepHeader && $('#learn-search') && $('#learn-results')) {
      $('#learn-results').innerHTML = body;
      bindItemActions(host);
      return;
    }
    host.innerHTML = header + '<div id="learn-results">' + body + '</div>';
    bindItemActions(host);

    bindSearch('#learn-search', function (v) { learnQuery = v; }, function () { renderLearn(true); });
    $$('#learn-levels .chip').forEach(function (c) {
      c.onclick = function () { learnLevel = c.dataset.lv; learnQuery = ''; renderLearn(); };
    });
    $$('#view-learn [data-mode]').forEach(function (b) {
      b.onclick = function () { learnMode = b.dataset.mode; renderLearn(); };
    });
    $$('#view-learn [data-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.del;
        state.progress.custom = customWords().filter(function (w) { return w.id !== id; });
        delete INDEX[id];
        delete state.progress.cards[id];
        saveProgress(); renderLearn(); toast('已从生词本移除');
      };
    });
    $$('#view-learn [data-act]').forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.act === 'wb-all') {
          var ids = customWords().map(function (w) { return w.id; });
          if (!ids.length) return toast('生词本是空的');
          return startSession('ids', { ids: ids });
        }
        startSession(b.dataset.act);
      };
    });
    $$('#view-learn [data-lesson]').forEach(function (el) {
      el.onclick = function () { startSession('lesson', { lesson: el.dataset.lesson, level: learnLevel }); };
    });
  }

  /* ================= 语法页 ================= */
  var gramLevel = '全部';

  function renderGrammar() {
    var cards = state.progress.cards;
    var list = D.grammar.filter(function (g) { return gramLevel === '全部' || levelGroup(g) === gramLevel; });

    var html = '<div class="section-title"><h2>语法点</h2><span>共 ' + D.grammar.length + ' 条 · 点开看例句</span></div>' +
      '<div class="chips" id="gram-levels">' + LEVELS.filter(function (l) { return l !== '외래어'; }).map(function (lv) {
        return '<button class="chip' + (lv === gramLevel ? ' active' : '') + '" data-lv="' + lv + '">' + lv + '</button>';
      }).join('') + '</div>';

    list.forEach(function (g) {
      var learned = !!cards[g.id];
      html += '<div class="item-card" data-id="' + g.id + '">' +
        '<div class="item-head" data-toggle="' + g.id + '">' +
          '<span class="pat">' + esc(g.pattern) + '</span>' +
          '<span class="zh">' + esc(g.zh) + '</span>' +
          '<span class="tag">' + esc(g.level || '') + '</span>' +
          (learned ? '<span class="tag" style="background:#e6f7f1;color:#086b4d">已学</span>' : '') +
        '</div>' +
        '<div class="item-body" id="body-' + g.id + '">' +
          '<div class="kv"><b>意思</b>' + esc(g.zh) + '</div>' +
          '<div class="kv"><b>构成</b>' + esc(g.form) + '</div>' +
          (g.tip ? '<div class="note">' + esc(g.tip) + '</div>' : '') +
          (g.examples || []).map(function (e) {
            return '<div class="ex"><div class="ko">' + esc(e.ko) + ' <button class="btn btn-sm btn-line" data-speak="' + esc(e.ko) + '">▶</button></div><div class="zh">' + esc(e.zh) + '</div></div>';
          }).join('') +
          '<div class="grid2" style="margin-top:10px">' +
            '<button class="btn btn-line btn-sm" data-toggle="' + g.id + '">收起</button>' +
            '<button class="btn btn-primary btn-sm" data-add="' + g.id + '">' + (learned ? '已在复习队列' : '加入复习') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    });

    $('#view-grammar').innerHTML = html;
    bindItemActions($('#view-grammar'));
    $$('#gram-levels .chip').forEach(function (c) {
      c.onclick = function () { gramLevel = c.dataset.lv; renderGrammar(); };
    });
  }

  /* ================= 阅读板块 + TOPIK 题库 ================= */
  var readingMode = 'article'; // article | topik
  var passageId = null;
  var readLevel = '全部';
  var topikSection = '全部';

  // 常见助词/词尾：点了「사람이」也能查到「사람」
  var JOSA = ['에서는', '에서도', '에게서', '으로서', '이라고', '라고', '에서', '에게', '한테', '으로', '로는',
    '에는', '에도', '까지', '부터', '보다', '처럼', '마다', '밖에', '조차', '커녕', '이나', '이랑',
    '으로는', '은', '는', '이', '가', '을', '를', '의', '에', '도', '와', '과', '로', '만', '랑', '나', '께', '야', '아'];
  var WCHAR = /[0-9A-Za-z가-힣]/;

  function splitToken(t) {
    var s = 0, e = t.length;
    while (s < e && !WCHAR.test(t[s])) s++;
    while (e > s && !WCHAR.test(t[e - 1])) e--;
    return { pre: t.slice(0, s), word: t.slice(s, e), post: t.slice(e) };
  }

  function lookupGloss(word, passage) {
    var g = passage.gloss || {};
    if (g[word]) return { zh: g[word], base: word, josa: '' };
    for (var i = 0; i < JOSA.length; i++) {
      var j = JOSA[i];
      if (word.length > j.length + 1 && word.slice(-j.length) === j) {
        var stem = word.slice(0, -j.length);
        if (g[stem]) return { zh: g[stem], base: stem, josa: j };
      }
    }
    return null;
  }

  function tokenize(body) {
    return body.split(/(\s+)/).map(function (seg) {
      if (!seg.trim()) return seg;
      var p = splitToken(seg);
      if (!p.word) return esc(seg);
      return esc(p.pre) + '<span class="w" data-w="' + esc(p.word) + '">' + esc(p.word) + '</span>' + esc(p.post);
    }).join('');
  }

  function renderReading() {
    if (passageId) return renderPassage();
    if (readingMode === 'topik') return renderTopik();
    if (readingMode === 'catti') return renderCatti();

    var pr = state.progress.reading || {};
    var list = D.reading.filter(function (r) { return readLevel === '全部' || r.level === readLevel; });

    var html = '<div class="section-title"><h2>阅读</h2><span>' + D.reading.length + ' 篇 · ' + D.meta.counts.readingQuestions + ' 道理解题</span></div>' +
      '<div class="chips" id="read-modes">' +
        '<button class="chip active" data-rm="article">分級阅读</button>' +
        '<button class="chip" data-rm="topik">TOPIK 题库（' + allTopik().length + '）</button>' +
        '<button class="chip" data-rm="catti">CATTI 题库</button>' +
      '</div>' +
      '<div class="chips" id="read-levels" style="margin-top:6px">' + ['全部', '초급', '중급', '고급'].map(function (lv) {
        return '<button class="chip' + (lv === readLevel ? ' active' : '') + '" data-lv="' + lv + '">' + lv + '</button>';
      }).join('') + '</div>' +
      '<p class="hint" style="margin:8px 2px 14px">正文里每个词都能点开：看中文释义 → 一键存进「我的生词本」，并按记忆曲线安排复习。</p>';

    list.forEach(function (r) {
      var ans = pr[r.id] || {};
      var done = Object.keys(ans).length;
      html += '<div class="item-card"><div class="item-head" data-read="' + r.id + '">' +
        '<span class="pat" style="color:#0b7a5b">' + esc(r.title) + '</span>' +
        '<span class="zh">' + esc(r.genre) + ' · ' + r.questions.length + ' 题</span>' +
        '<span class="tag">' + esc(r.level) + '</span>' +
        (done ? '<span class="tag" style="background:#e6f7f1;color:#086b4d">' + done + '/' + r.questions.length + '</span>' : '') +
      '</div></div>';
    });

    $('#view-reading').innerHTML = html;
    $$('#view-reading [data-read]').forEach(function (el) {
      el.onclick = function () { passageId = el.dataset.read; renderReading(); window.scrollTo({ top: 0 }); };
    });
    $$('#read-modes .chip').forEach(function (c) {
      c.onclick = function () { readingMode = c.dataset.rm; renderReading(); };
    });
    $$('#read-levels .chip').forEach(function (c) {
      c.onclick = function () { readLevel = c.dataset.lv; renderReading(); };
    });
  }

  function renderPassage() {
    var r = D.reading.filter(function (x) { return x.id === passageId; })[0];
    if (!r) { passageId = null; return renderReading(); }
    state.progress.reading = state.progress.reading || {};
    var pr = (state.progress.reading[r.id] = state.progress.reading[r.id] || {});

    var qHtml = r.questions.map(function (q, qi) {
      var chosen = pr[qi];
      var shown = chosen !== undefined && chosen !== null;
      var opts = q.options.map(function (o, oi) {
        var cls = 'opt';
        if (shown) {
          if (oi === q.answer) cls += ' right';
          else if (oi === chosen) cls += ' wrong';
        }
        return '<button class="' + cls + '" data-q="' + qi + '" data-opt="' + oi + '">' + esc(o) + '</button>';
      }).join('');
      return '<div class="q-block"><div class="q-title">' + (qi + 1) + '. ' + esc(q.q) + '</div>' +
        '<div class="opts">' + opts + '</div>' +
        (shown ? '<div class="note">' + (chosen === q.answer ? '✅ 正确。' : '❌ 正确答案是「' + esc(q.options[q.answer]) + '」。') + esc(q.explain) + '</div>' : '') +
      '</div>';
    }).join('');

    var html = '<button class="btn btn-line btn-sm" id="read-back">‹ 返回列表</button>' +
      '<div class="section-title"><h2>' + esc(r.title) + '</h2><span>' + esc(r.level) + ' · ' + esc(r.genre) + '</span></div>' +
      '<div class="card">' +
        '<p class="passage">' + tokenize(r.body) + '</p>' +
        '<p class="hint" style="margin:12px 0 0">带下划线的词都可以点。未收录的词可弹窗里用 Papago 查。</p>' +
      '</div>' +
      '<div class="section-title"><h2>理解题</h2><span>' + Object.keys(pr).length + ' / ' + r.questions.length + ' 已答</span></div>' +
      qHtml;

    $('#view-reading').innerHTML = html;

    $('#read-back').onclick = function () { passageId = null; renderReading(); };
    $$('#view-reading .w').forEach(function (el) {
      el.onclick = function () { openWordPop(el.dataset.w, r); };
    });
    $$('#view-reading .opt').forEach(function (el) {
      el.onclick = function () {
        var y = window.scrollY;
        pr[el.dataset.q] = parseInt(el.dataset.opt, 10);
        saveProgress();
        renderPassage();
        window.scrollTo({ top: y });
      };
    });
  }

  function openWordPop(word, passage) {
    var g = lookupGloss(word, passage);
    var glossText = g ? g.zh + (g.josa ? '（' + g.josa + '）' : '') : '';
    var baseWord = g ? g.base : word;
    var sentence = passage.body.split(/(?<=[.!?])\s+/).filter(function (s) { return s.indexOf(word) >= 0; })[0] || '';

    var old = $('#word-pop');
    if (old) old.remove();

    var el = document.createElement('div');
    el.id = 'word-pop';
    el.className = 'word-pop';
    el.innerHTML = '<div class="wp-head"><b>' + esc(baseWord) + '</b><button class="icon-btn" id="wp-x">✕</button></div>' +
      '<div class="wp-zh">' + (glossText ? esc(glossText) : '<span class="hint">词库未收录，可用 Papago 查词核对</span>') + '</div>' +
      (sentence ? '<div class="ex"><div class="ko">' + esc(sentence) + '</div><div class="zh">摘自《' + esc(passage.title) + '》</div>' +
        ' <button class="btn btn-sm btn-line" data-speak="' + esc(sentence) + '">▶</button></div>' : '') +
      '<div class="grid3" style="margin-top:10px">' +
        '<button class="btn btn-line btn-sm" id="wp-papago">Papago 翻译</button>' +
        '<button class="btn btn-line btn-sm" id="wp-dict">국립국어원</button>' +
        '<button class="btn btn-primary btn-sm" id="wp-add">加入生词本</button>' +
      '</div>' +
      '<a class="hint" style="display:block;margin-top:8px" href="https://papago.naver.com/?sk=ko&tk=zh-CN&st=' + encodeURIComponent(baseWord) + '" target="_blank" rel="noopener">没有 API key？用网页版 Papago 查这个词 ›</a>';

    document.body.appendChild(el);

    $('#wp-x').onclick = function () { el.remove(); };
    var sp = $('[data-speak]', el);
    if (sp) sp.onclick = function () { KL.speak(sentence); };

    $('#wp-add').onclick = function () {
      var dup = customWords().filter(function (w) { return w.ko === baseWord; })[0];
      if (dup) { toast('「' + baseWord + '」已在生词本里'); el.remove(); return; }
      var item = registerCustom({
        ko: baseWord, zh: glossText || '（待补充释义）', exKo: sentence,
        exZh: '', src: '阅读《' + passage.title + '》'
      });
      state.progress.cards[item.id] = SRS.newCard();
      saveProgress();
      updateBadges();
      toast('已加入生词本，并进入复习队列');
      el.remove();
    };

    $('#wp-papago').onclick = function () {
      var btn = this;
      btn.textContent = '查询中…';
      KL.papagoTranslate(baseWord, { source: 'ko', target: 'zh-CN' }).then(function (res) {
        $('.wp-zh', el).textContent = 'Papago：' + res.translatedText;
        btn.textContent = 'Papago 翻译';
      }).catch(function (e) {
        btn.textContent = 'Papago 翻译';
        toast(e.code === 'NO_SERVER' ? '未连接本地服务，无法调用 Papago' : e.message);
      });
    };

    $('#wp-dict').onclick = function () {
      var btn = this;
      btn.textContent = '查询中…';
      KL.dictLookup(baseWord).then(function (dict) {
        btn.textContent = '국립국어원';
        if (!dict.ok || !dict.results.length) {
          var noKey = (dict.errors || []).some(function (e) { return e.code === 'DICT_NO_KEY'; });
          toast(noKey ? '词典 key 未配置：去「我的 → 词典与翻译 API」填写' : '官方词典没有精确命中，可能是变形词或新造词');
          return;
        }
        var r = dict.results[0];
        var def = (r.senses[0] || {}).def || '';
        var zh = (r.senses[0] || {}).translation || '';
        $('.wp-zh', el).innerHTML = esc(zh || def) +
          '<div class="hint" style="margin-top:4px">' + esc(r.source) + (r.pos ? ' · ' + esc(r.pos) : '') + '｜原形核对</div>';
      }).catch(function (e) { btn.textContent = '국립국어원'; toast(e.message || '词典查询失败'); });
    };
  }

  function renderTopik() {
    var p = state.progress.topik || (state.progress.topik = {});
    var allT = allTopik();
    var list = allT.filter(function (t) { return topikSection === '全部' || t.section === topikSection; });
    var answered = Object.keys(p).length;
    var right = Object.keys(p).filter(function (k) {
      var t = allT.filter(function (x) { return x.id === k; })[0];
      return t && p[k] === t.answer;
    }).length;

    var html = '<div class="section-title"><h2>TOPIK 题库</h2><span>已做 ' + answered + ' / ' + allT.length + ' · 正确 ' + right + '</span></div>' +
      '<div class="chips" id="read-modes">' +
        '<button class="chip" data-rm="article">分級阅读</button>' +
        '<button class="chip active" data-rm="topik">TOPIK 题库（' + allT.length + '）</button>' +
        '<button class="chip" data-rm="catti">CATTI 题库</button>' +
      '</div>' +
      '<div class="chips" id="topik-sections" style="margin-top:6px">' + ['全部'].concat(D.meta.topikSections || []).map(function (s) {
        return '<button class="chip' + (s === topikSection ? ' active' : '') + '" data-sec="' + esc(s) + '">' + esc(s) + '</button>';
      }).join('') + '</div>' +
      '<div class="note" style="margin:10px 0 14px">' +
        '<b>关于「真题」与实时更新</b><br>' +
        '题库内现有 ' + allT.length + ' 道题，其中 ' + (D.meta.official102Count ? D.meta.official102Count + ' 道是第102回 TOPIK I 官方阅读真题（31–70，附中文译文与生词注释），' : '') + (importedTopik.length ? importedTopik.length + ' 道是你导入的真题/资料，' : '') + '其余按 TOPIK 题型自编并标注「自编仿真题」。' +
        'TOPIK 官方没有实时题库接口，原题版权属国立国际教育院；' +
        '你可以在「我的 → 导入 TOPIK 真题」把官网 topik.go.kr 下载的题目导入，导入后立即可做、可看解析。' +
      '</div>' +

      (importedTopik.length ? '<div class="hint" style="margin-bottom:10px">已导入 ' + importedTopik.length + ' 题（来自本地服务，组内共用）</div>' : '');

    if (!list.length) html += '<p class="hint" style="text-align:center;padding:24px">该版块暂无题目</p>';

    list.forEach(function (t) {
      var chosen = p[t.id];
      var shown = chosen !== undefined && chosen !== null;
      var stem = esc(t.stem).replace(/\n/g, '<br>');
      var opts = t.options.map(function (o, oi) {
        var cls = 'opt';
        if (shown) {
          if (oi === t.answer) cls += ' right';
          else if (oi === chosen) cls += ' wrong';
        }
        return '<button class="' + cls + '" data-t="' + t.id + '" data-opt="' + oi + '">' + esc(o) + '</button>';
      }).join('');
      html += '<div class="item-card"><div class="item-head">' +
          '<span class="tag">' + esc(t.level) + '</span>' +
          '<span class="zh" style="flex:1">' + esc(t.section) + ' · ' + esc(t.type) + '</span>' +
          '<span class="tag">' + esc(t.id) + '</span>' +
        '</div>' +
        '<div class="item-body open">' +
          '<div class="q-title">' + stem + '</div>' +
          '<div class="opts">' + opts + '</div>' +
          (shown ? '<div class="note">' + (chosen === t.answer ? '✅ 正确。' : '❌ 正确答案是「' + esc(t.options[t.answer]) + '」。') + esc(t.explain) + '</div>' : '') +
          '<p class="hint" style="margin:8px 0 0">' + esc(t.note || '') + '</p>' +
        '</div></div>';
    });

    $('#view-reading').innerHTML = html;

    $$('#read-modes .chip').forEach(function (c) {
      c.onclick = function () { readingMode = c.dataset.rm; renderReading(); };
    });
    $$('#topik-sections .chip').forEach(function (c) {
      c.onclick = function () { topikSection = c.dataset.sec; renderTopik(); };
    });
    $$('#view-reading .opt').forEach(function (el) {
      el.onclick = function () {
        var y = window.scrollY;
        p[el.dataset.t] = parseInt(el.dataset.opt, 10);
        saveProgress();
        renderTopik();
        window.scrollTo({ top: y });
      };
    });
  }

  /* ================= CATTI（韩国语二/三级）================= */
  var cattiCat = '全部';
  var cattiOpen = {};

  function renderCatti() {
    var C = D.catti || { vocab: [], points: [], questions: [] };
    var qs = allCattiQ();
    var cats = ['全部'].concat(D.meta.cattiCats || []);
    var vlist = C.vocab.filter(function (v) { return cattiCat === '全部' || v.cat === cattiCat; });

    var vocabHtml = vlist.map(function (v) {
      return '<div class="item-card"><div class="item-head">' +
        '<span class="pat" style="flex:1;color:#0b7a5b">' + esc(v.ko) + '</span>' +
        '<span class="zh">' + esc(v.zh) + '</span>' +
        '<button class="btn btn-line btn-sm" data-cv="' + v.id + '" style="flex:0 0 68px">加生词</button>' +
      '</div><div class="item-body open"><p class="hint" style="margin:0">' + esc(v.note || '') + ' · ' + esc(v.cat) + '</p></div></div>';
    }).join('');

    var pointHtml = C.points.map(function (p) {
      return '<div class="item-card"><div class="item-head"><span class="tag">' + esc(p.cat) + '</span>' +
        '<span style="flex:1;font-weight:600">' + esc(p.title) + '</span><span class="tag">' + esc(p.id) + '</span></div>' +
        '<div class="item-body open">' +
          (p.bad ? '<p class="hint" style="margin:0 0 4px">✗ 直译/病句：' + esc(p.bad) + '</p>' : '') +
          '<p style="margin:0 0 6px">✓ ' + esc(p.good) + '</p>' +
          '<p class="hint" style="margin:0">' + esc(p.tip) + '</p>' +
        '</div></div>';
    }).join('');

    var qHtml = qs.map(function (q) {
      var open = !!cattiOpen[q.id];
      return '<div class="item-card"><div class="item-head"><span class="tag">' + esc(q.type) + '</span>' +
        '<span style="flex:1;font-weight:600">' + esc(q.id).toUpperCase() + '</span>' +
        '<button class="btn btn-line btn-sm" data-cq="' + q.id + '" style="flex:0 0 92px">' + (open ? '收起译文' : '看参考译文') + '</button></div>' +
        '<div class="item-body open"><div class="q-title" style="font-size:14px">' + esc(q.prompt) + '</div>' +
        (open ? '<div class="note">参考译文：' + esc(q.ref) + (q.note ? '<br><span class="hint">' + esc(q.note) + '</span>' : '') + '</div>' : '') +
        '</div></div>';
    }).join('');

    $('#view-reading').innerHTML =
      '<div class="section-title"><h2>CATTI 韩国语</h2><span>词汇 ' + C.vocab.length + ' · 要点 ' + C.points.length + ' · 模拟题 ' + qs.length + '</span></div>' +
      '<div class="chips" id="read-modes">' +
        '<button class="chip" data-rm="article">分級阅读</button>' +
        '<button class="chip" data-rm="topik">TOPIK 题库（' + allTopik().length + '）</button>' +
        '<button class="chip active" data-rm="catti">CATTI 题库</button>' +
      '</div>' +
      '<div class="note" style="margin:10px 0 12px"><b>关于「真题」</b>：CATTI 官方不公布完整历年真题，也没有题库 API；内置 16 道为自编仿真题，<b>不是官方真题</b>。你可以在「我的 → 导入 CATTI 真题」把教材/回忆版/自己整理的题目导进来，导入后立刻出现在下方，和小组共用。</div>' +
      (importedCatti.length ? '<div class="hint" style="margin-bottom:10px">已导入 ' + importedCatti.length + ' 条（服务端保存）</div>' : '') +
      '<div class="section-title"><h2>CATTI 高频词汇</h2><span>' + vlist.length + ' 条</span></div>' +
      '<div class="chips" id="catti-cats">' + cats.map(function (c) {
        return '<button class="chip' + (c === cattiCat ? ' active' : '') + '" data-cc="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('') + '</div>' + vocabHtml +
      '<div class="section-title"><h2>韩中互译要点</h2><span>语法 + 翻译处理</span></div>' + pointHtml +
      '<div class="section-title"><h2>翻译模拟题 / 导入题</h2><span>中译韩 / 韩译中</span></div>' + qHtml;

    $$('#read-modes .chip').forEach(function (c) {
      c.onclick = function () { readingMode = c.dataset.rm; renderReading(); };
    });
    $$('#catti-cats .chip').forEach(function (c) {
      c.onclick = function () { cattiCat = c.dataset.cc; renderCatti(); };
    });
    $$('[data-cq]').forEach(function (b) {
      b.onclick = function () {
        var y = window.scrollY;
        cattiOpen[b.dataset.cq] = !cattiOpen[b.dataset.cq];
        renderCatti();
        window.scrollTo({ top: y });
      };
    });
    $$('[data-cv]').forEach(function (b) {
      b.onclick = function () {
        var v = C.vocab.filter(function (x) { return x.id === b.dataset.cv; })[0];
        if (!v) return;
        var item = registerCustom({ ko: v.ko, zh: v.zh, pos: 'CATTI', exKo: '', exZh: '', src: 'CATTI 词汇' });
        if (item && !state.progress.cards[item.id]) addToQueue(item.id);
        saveProgress();
        toast('已加入生词本：' + v.ko);
      };
    });
  }

  /* ================= 流行语页（신조어 / 줄임말 / 초성체） ================= */
  var slangTopic = '全部';
  var slangType = '全部';
  var slangQuery = '';

  function slangTypeMatch(s) {
    if (slangType === '全部') return true;
    if (slangType === '외래어') return (s.type || '').indexOf('외래어') >= 0;
    return (s.type || '') === slangType;
  }

  function renderSlang() {
    var cards = state.progress.cards;
    var topics = slangTopicsAll();
    var types = ['全部', '신조어', '줄임말', '초성체', '밈', '외래어'];
    var q = slangQuery.trim().toLowerCase();
    var all = allSlang();
    var list = all.filter(function (s) {
      return (slangTopic === '全部' || s.topic === slangTopic) && slangTypeMatch(s) &&
        (!q || (s.ko + ' ' + s.zh + ' ' + (s.literal || '') + ' ' + (s.exKo || '')).toLowerCase().indexOf(q) >= 0);
    });

    var html = '<div class="section-title"><h2>韩国网络流行语</h2><span>' + all.length + ' 条 · 신조어 / 줄임말 / 초성체</span></div>' +
      '<div class="card" style="padding:12px;margin-bottom:10px">' +
        '<div class="grid3">' +
          '<button class="btn btn-line btn-sm" id="slang-sync">同步新词</button>' +
          '<button class="btn btn-line btn-sm" id="slang-import">粘贴导入</button>' +
          '<button class="btn btn-line btn-sm" id="slang-source">更新源</button>' +
        '</div>' +
        '<p class="hint" style="margin-top:8px" id="slang-updated">' + (slangExtraItems.length ? '已补充 ' + slangExtraItems.length + ' 条（来自本地服务）' : '同步：从本地服务拉取你导入的新词；更新源：填一个返回 JSON 的地址，一键抓取') + '</p>' +
      '</div>' +
      '<div class="card" style="padding:12px;margin-bottom:10px;font-size:12.5px;line-height:1.7;color:var(--muted)">' +
        '这些是韩国人 SNS、聊天、综艺里真在用的说法，<b>口语专用</b>。写邮件、报告、客服回复、面试时必须换成标准语；' +
        '标了「慎用」的（粗俗加强、贬义、对长辈失礼）只在平辈私下玩笑时用。' +
      '</div>' +
      '<div class="card" style="padding:12px;margin-bottom:10px">' +
        '<input id="slang-search" placeholder="搜流行语 / 中文，例：갓생 / 小确幸" value="' + esc(slangQuery) + '" style="width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#fbfbfe;outline:none" />' +
      '</div>' +
      '<div class="chips" id="slang-topics">' + topics.map(function (t) {
        return '<button class="chip' + (slangTopic === t.code ? ' active' : '') + '" data-st="' + t.code + '">' + esc(t.name) + ' ' + t.count + '</button>';
      }).join('') + '<button class="chip' + (slangTopic === '全部' ? ' active' : '') + '" data-st="全部">全部 ' + all.length + '</button></div>' +
      '<div class="chips" id="slang-types" style="margin-top:6px">' + types.map(function (t) {
        return '<button class="chip' + (slangType === t ? ' active' : '') + '" data-ty="' + t + '">' + t + '</button>';
      }).join('') + '</div>' +
      '<p class="hint" style="margin:8px 2px 10px">共 ' + list.length + ' 条</p>';

    if (!list.length) html += '<p class="hint" style="text-align:center;padding:24px">没有符合条件的流行语</p>';

    list.forEach(function (s) {
      html += '<div class="item-card">' +
        '<div class="item-head"><span class="pat">' + esc(s.ko) + '</span>' +
          '<span class="zh">' + esc(s.zh.length > 34 ? s.zh.slice(0, 34) + '…' : s.zh) + '</span>' +
          '<span class="tag">' + esc(s.type) + '</span></div>' +
        '<div class="item-body open">' +
          '<div class="kv"><b>中文</b>' + esc(s.zh) + '</div>' +
          (s.literal ? '<div class="kv"><b>构成</b>' + esc(s.literal) + '</div>' : '') +
          (s.pos ? '<div class="kv"><b>词性</b>' + esc(s.pos) + '</div>' : '') +
          (s.usage ? '<div class="kv"><b>怎么用</b>' + esc(s.usage) + '</div>' : '') +
          '<div class="ex"><div class="ko">' + esc(s.exKo) + ' <button class="btn btn-sm btn-line" data-speak="' + esc(s.exKo) + '">▶</button></div><div class="zh">' + esc(s.exZh) + '</div></div>' +
          (s.caution ? '<div class="note" style="color:#b42318">⚠ ' + esc(s.caution) + '</div>' : '') +
          '<div class="grid3" style="margin-top:10px">' +
            '<button class="btn btn-line btn-sm" data-speak="' + esc(s.ko) + '">读一下</button>' +
            '<button class="btn btn-line btn-sm" data-verify="' + s.id + '">辞书核对</button>' +
            '<button class="btn btn-primary btn-sm" data-add="' + s.id + '">' + (cards[s.id] ? '已在队列' : '加入复习') + '</button>' +
          '</div>' +
        '</div></div>';
    });

    $('#view-slang').innerHTML = html;
    bindItemActions($('#view-slang'));

    bindSearch('#slang-search', function (v) { slangQuery = v; }, renderSlang);
    $$('#slang-topics .chip').forEach(function (c) {
      c.onclick = function () { slangTopic = c.dataset.st; renderSlang(); };
    });
    $$('#slang-types .chip').forEach(function (c) {
      c.onclick = function () { slangType = c.dataset.ty; renderSlang(); };
    });

    var syncBtn = $('#slang-sync');
    if (syncBtn) syncBtn.onclick = function () {
      if (!KL.config.serverOnline) return toast('先启动本地服务（node server/server.mjs）');
      KL.slangList().then(function (j) {
        if (!j.ok) return toast(j.message || '拉取失败');
        var added = attachSlang((j.items || []).filter(function (s) { return String(s.id).indexOf('sx') === 0; }));
        renderSlang();
        toast(added ? '新增 ' + added + ' 条新词' : '没有新词，已是最新（共 ' + allSlang().length + ' 条）');
      }).catch(function () { toast('拉取失败，检查服务是否启动'); });
    };
    var impBtn = $('#slang-import');
    if (impBtn) impBtn.onclick = openSlangImport;
    var srcBtn = $('#slang-source');
    if (srcBtn) srcBtn.onclick = function () {
      var feed = prompt('更新源地址（返回 JSON 数组，例：https://raw.githubusercontent.com/you/slang/main/slang.json）', '');
      if (!feed) return;
      if (!/^https?:\/\//.test(feed)) return toast('需要 http(s) 地址');
      KL.slangRefresh(feed.trim()).then(function (j) {
        if (!j.ok) return toast(j.message || '抓取失败');
        renderSlang();
        toast('已抓取并保存为默认更新源，新增 ' + (j.added || 0) + ' 条');
      }).catch(function () { toast('抓取失败：检查地址/代理'); });
    };
  }

  function openSlangImport() {
    if (!KL.config.serverOnline) return toast('先启动本地服务再导入');
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = '<div class="sheet" style="max-height:82vh;overflow:auto">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">导入流行语</b><button class="icon-btn" data-close="1">✕</button></div>' +
      '<p class="hint" style="margin-top:8px">粘贴 JSON 数组，字段：ko / zh 必填，exKo / exZh / usage / literal / type / caution 可选。导入后全组共用，随服务保存。</p>' +
      '<textarea id="slang-json" style="width:100%;height:180px;margin-top:10px;padding:10px;border:1px solid var(--line);border-radius:10px;font-size:13px" placeholder=\'[{"ko":"갓생","zh":"自律人生","exKo":"요즘 갓생 살아요.","exZh":"最近过得很自律。","type":"신조어"}]\'></textarea>' +
      '<div class="grid2" style="margin-top:12px">' +
        '<button class="btn btn-line btn-sm" id="slang-tpl">填入示例</button>' +
        '<button class="btn btn-primary btn-sm" id="slang-do-import">导入并保存</button>' +
      '</div></div>';
    document.body.appendChild(mask);
    mask.onclick = function (e) { if (e.target === mask || e.target.hasAttribute('data-close')) mask.remove(); };
    $('#slang-tpl', mask).onclick = function () {
      $('#slang-json', mask).value = JSON.stringify([{ ko: '갓생', zh: '极度自律、过得充实的生活', exKo: '요즘 갓생 살아요.', exZh: '最近过得很自律。', type: '신조어', usage: '夸人自律、努力生活' }], null, 2);
    };
    $('#slang-do-import', mask).onclick = function () {
      var text = $('#slang-json', mask).value.trim();
      var arr;
      try { arr = JSON.parse(text); } catch (e) { return toast('JSON 格式不对：' + e.message); }
      if (!Array.isArray(arr)) arr = arr.items || [];
      if (!arr.length) return toast('没有可导入的条目');
      KL.slangImport(arr, '页面粘贴').then(function (j) {
        if (!j.ok) return toast(j.message || '导入失败');
        mask.remove();
        KL.slangList().then(function (l) {
          attachSlang((l.items || []).filter(function (s) { return String(s.id).indexOf('sx') === 0; }));
          renderSlang();
          toast('新增 ' + j.added + ' 条，跳过重复 ' + (j.skipped || 0) + ' 条');
        });
      }).catch(function () { toast('导入失败，检查服务'); });
    };
  }

  /* ================= 国立国语院辞书核对 ================= */
  function dictResultHtml(word, dict, papago) {
    var h = '';
    if (dict === 'loading') {
      h += '<p class="hint">正在向国立国语院词典查询「' + esc(word) + '」…</p>';
    } else if (dict && dict.ok && dict.results && dict.results.length) {
      h += '<div class="kv"><b>官方词典命中</b>' + dict.results.length + ' 条' + (dict.cached ? '（缓存）' : '') + '</div>';
      dict.results.forEach(function (r) {
        h += '<div style="border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px">' +
          '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><b style="font-size:15px">' + esc(r.word) + '</b>' +
            (r.pos ? '<span class="tag">' + esc(r.pos) + '</span>' : '') +
            '<span class="tag">' + esc(r.source) + '</span></div>';
        (r.senses || []).slice(0, 3).forEach(function (s, i) {
          h += '<div style="margin-top:6px;font-size:13px"><b>' + (i + 1) + '.</b> ' + esc(s.def) +
            (s.translation ? '<div style="color:#0b7a5b;margin-top:2px">中：' + esc(s.translation) + '</div>' : '') + '</div>';
        });
        if (r.examples && r.examples.length) {
          h += '<div class="hint" style="margin-top:6px">例：' + esc(r.examples[0]) + '</div>';
        }
        if (r.link) h += '<div style="margin-top:6px"><a href="' + esc(r.link) + '" target="_blank" rel="noopener" style="font-size:12.5px;color:var(--brand)">在官网查看 →</a></div>';
        h += '</div>';
      });
    } else if (dict && dict.ok === false) {
      h += '<div class="note">' + esc(dict.note || '没有查到结果') + '</div>';
      if (dict.errors && dict.errors.length) {
        h += '<div style="margin-top:8px">' + dict.errors.map(function (e) {
          return '<div class="kv" style="font-size:12.5px">' + esc(e.message) + '</div>';
        }).join('') + '</div>';
      }
      if (dict.errors && dict.errors.some(function (e) { return e.code === 'DICT_NO_KEY'; })) {
        h += '<div class="note" style="margin-top:8px">去「我的 → 国立国语院词典」填 key 即可启用：표준국어대사전 / 한국어기초사전 / 우리말샘 都是免费申请。</div>';
      }
    } else {
      h += '<p class="hint">' + esc(word) + ' 在官方词典没有精确命中（可能是新造词、缩略语，或拼写需要调整）。</p>';
    }

    h += '<div class="section-title" style="margin-top:14px"><h2>Papago 对照</h2></div>';
    if (papago === 'loading') h += '<p class="hint">翻译中…</p>';
    else if (papago && papago.ok) h += '<div class="kv"><b>译文</b>' + esc(papago.translatedText) + '</div>';
    else h += '<div class="note">' + esc((papago && (papago.message || papago.code)) || '未取到 Papago 结果') + '</div>';
    return h;
  }

  function openDictVerify(d) {
    if (!d) return;
    var p = state.progress;
    var verified = (p.verified || {})[d.id];
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = '<div class="sheet" style="max-height:82vh;overflow:auto">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
        '<div><b style="font-size:18px">' + esc(d.ko) + '</b> ' +
          (verified ? '<span class="tag" style="background:#e6f7f1;color:#086b4d">已核对</span>' : '') +
          '<div class="hint" style="margin-top:2px">' + esc(d.zh) + (d.pos ? ' · ' + esc(d.pos) : '') + '</div></div>' +
        '<button class="icon-btn" data-close="1">✕</button>' +
      '</div>' +
      '<div style="margin-top:12px" id="dict-body">' + dictResultHtml(d.ko, 'loading', 'loading') + '</div>' +
      '<div class="grid2" style="margin-top:14px">' +
        '<button class="btn btn-line btn-sm" id="dict-mark">标记为已核对</button>' +
        '<button class="btn btn-primary btn-sm" id="dict-add">' + (state.progress.cards[d.id] ? '已在复习队列' : '加入复习') + '</button>' +
      '</div>' +
      '<p class="hint" style="margin-top:10px">核对来源：国立国语院 표준국어대사전（规范）· 한국어기초사전（学习者，含中文）· 우리말샘（新词）；Papago 只做翻译对照，不作词条依据。</p>' +
    '</div>';
    document.body.appendChild(mask);
    mask.onclick = function (e) { if (e.target === mask || e.target.hasAttribute('data-close')) mask.remove(); };

    var body = $('#dict-body', mask);
    KL.dictLookup(d.ko).then(function (dict) {
      body.innerHTML = dictResultHtml(d.ko, dict, 'loading');
      return KL.papagoTranslate(d.ko, { source: 'ko', target: 'zh-CN' }).then(function (tr) {
        body.innerHTML = dictResultHtml(d.ko, dict, tr);
      }).catch(function (e) {
        body.innerHTML = dictResultHtml(d.ko, dict, { ok: false, message: e.message });
      });
    });

    $('#dict-mark', mask).onclick = function () {
      state.progress.verified = state.progress.verified || {};
      state.progress.verified[d.id] = Date.now();
      saveProgress();
      toast('已标记为已核对');
      mask.remove();
      if (state.view === 'learn') renderLearn();
      if (state.view === 'slang') renderSlang();
    };
    $('#dict-add', mask).onclick = function () {
      addToQueue(d.id);
      this.textContent = '已在复习队列';
    };
  }

  /* ================= 电商页 ================= */
  var ecomCat = '全部';
  var ecomQuery = '';

  function renderEcom() {
    var cards = state.progress.cards;
    var cats = ['全部'].concat(D.meta.cats);
    var list = D.ecommerce.filter(function (v) {
      var okCat = ecomCat === '全部' || v.cat === ecomCat;
      var q = ecomQuery.trim().toLowerCase();
      var okQ = !q || (v.ko + v.zh + (v.note || '')).toLowerCase().indexOf(q) >= 0;
      return okCat && okQ;
    });

    var html = '<div class="section-title"><h2>电商韩语</h2><span>' + D.meta.counts.ecommerce + ' 条 · 按 Coupang 实务场景分类</span></div>' +
      '<div class="card" style="padding:12px;margin-bottom:12px">' +
        '<input id="ecom-search" placeholder="搜韩文或中文，例：재고 / 库存" value="' + esc(ecomQuery) + '" style="width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#fbfbfe;outline:none" />' +
      '</div>' +
      '<div class="chips" id="ecom-chips">' + cats.map(function (c) {
        return '<button class="chip' + (c === ecomCat ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('') + '</div>';

    if (!list.length) html += '<p class="hint" style="text-align:center;padding:28px">没有匹配的词条</p>';

    list.forEach(function (v) {
      var learned = !!cards[v.id];
      html += '<div class="item-card">' +
        '<div class="item-head" data-toggle="' + v.id + '">' +
          '<span class="pat" style="color:#0b7a5b">' + esc(v.ko) + '</span>' +
          '<span class="zh">' + esc(v.zh) + '</span>' +
          '<span class="tag">' + esc(v.cat) + '</span>' +
        '</div>' +
        '<div class="item-body" id="body-' + v.id + '">' +
          '<div class="kv"><b>中文</b>' + esc(v.zh) + '</div>' +
          '<div class="ex"><div class="ko">' + esc(v.exKo) + ' <button class="btn btn-sm btn-line" data-speak="' + esc(v.exKo) + '">▶</button></div><div class="zh">' + esc(v.exZh) + '</div></div>' +
          (v.note ? '<div class="note">' + esc(v.note) + '</div>' : '') +
          '<div class="grid3" style="margin-top:10px">' +
            '<button class="btn btn-line btn-sm" data-toggle="' + v.id + '">收起</button>' +
            '<button class="btn btn-line btn-sm" data-verify="' + v.id + '">辞书核对</button>' +
            '<button class="btn btn-primary btn-sm" data-add="' + v.id + '">' + (learned ? '已在队列' : '加入复习') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    });

    $('#view-ecom').innerHTML = html;
    bindItemActions($('#view-ecom'));

    bindSearch('#ecom-search', function (v) { ecomQuery = v; }, renderEcom);
    $$('#view-ecom .chip').forEach(function (c) {
      c.onclick = function () { ecomCat = c.dataset.cat; renderEcom(); };
    });
  }

  function bindItemActions(root) {
    $$('[data-toggle]', root).forEach(function (el) {
      el.onclick = function (e) {
        if (e.target.closest('[data-add]')) return;
        var body = $('#body-' + el.dataset.toggle);
        if (body) body.classList.toggle('open');
      };
    });
    $$('[data-speak]', root).forEach(function (el) {
      el.onclick = function (e) { e.stopPropagation(); KL.speak(el.dataset.speak); };
    });
    $$('[data-add]', root).forEach(function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        addToQueue(el.dataset.add);
        el.textContent = '已在队列';
        el.classList.remove('btn-primary'); el.classList.add('btn-ghost');
      };
    });
    $$('[data-verify]', root).forEach(function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var item = INDEX[el.dataset.verify] && INDEX[el.dataset.verify].d;
        if (item) openDictVerify(item);
      };
    });
  }

  function addToQueue(id) {
    if (!state.progress.cards[id]) {
      state.progress.cards[id] = SRS.newCard();
      saveProgress();
      updateBadges();
      toast('已加入复习队列，随时可以开始复习');
    } else {
      toast('这条已经在队列里了');
    }
  }

  /* ================= 复习 / 学习 session ================= */
  var S = { queue: [], idx: 0, mode: 'review', revealed: false, done: 0 };

  function startSession(mode, opts) {
    opts = opts || {};
    var cards = state.progress.cards;
    var queue = [];

    if (mode === 'review') {
      queue = SRS.dueList(cards).map(function (x) { return x.id; }).filter(function (id) { return !!INDEX[id]; });
      queue = queue.slice(0, state.progress.settings.reviewLimit);
      if (!queue.length) { toast('今天没有到期卡片，去学点新内容吧'); return; }
    } else if (mode === 'new') {
      var pool = allItems().filter(function (i) { return !cards[i.id] && !(i.d && i.d.needsZh); });
      queue = pool.slice(0, state.progress.settings.newPerDay).map(function (i) { return i.id; });
      if (!queue.length) { toast('新内容都学过了，去复习吧'); return; }
    } else if (mode === 'lesson') {
      queue = D.vocabulary.filter(function (v) {
        return v.lesson === opts.lesson && (!opts.level || opts.level === '全部' || levelGroup(v) === opts.level) && !v.needsZh;
      }).map(function (v) { return v.id; });
    } else if (mode === 'ids') {
      queue = (opts.ids || []).slice();
    }

    if (!queue.length) { toast('这一组没有内容'); return; }

    S = { queue: queue, idx: 0, mode: mode, revealed: false, done: 0, isNewMap: {} };
    queue.forEach(function (id) { if (!cards[id]) S.isNewMap[id] = true; });
    $('#view-session').classList.remove('hidden');
    renderCard();
  }

  function closeSession() {
    $('#view-session').classList.add('hidden');
    if (state.progress) {
      renderHome(); renderLearn(); updateBadges();
      if (state.view === 'grammar') renderGrammar();
      if (state.view === 'ecom') renderEcom();
      if (state.view === 'reading') renderReading();
    }
  }

  function currentItem() {
    if (S.idx >= S.queue.length) return null;
    var id = S.queue[S.idx];
    var rec = INDEX[id];
    return rec ? { id: id, type: rec.type, d: rec.d } : null;
  }

  function renderCard() {
    var body = $('#session-body');
    var pct = S.queue.length ? Math.round((S.idx / S.queue.length) * 100) : 0;
    $('#session-progress').style.width = pct + '%';
    $('#session-count').textContent = S.idx + ' / ' + S.queue.length;

    var it = currentItem();
    if (!it) return renderDone();

    var d = it.d;
    var front = it.type === 'gram' ? d.pattern : d.ko;
    var subLine = it.type === 'gram'
      ? (d.group || '语法') + ' · ' + (d.level || '')
      : it.type === 'ecom'
        ? '电商 · ' + d.cat + (d.pos ? ' · ' + d.pos : '')
        : (d.pos || '') + ' · ' + (d.level || '');

    var card = state.progress.cards[it.id];
    var statusText = card ? SRS.intervalText(card) : '新条目';

    var html =
      '<div class="flash">' +
        '<div class="label">' + TYPES[it.type] + ' · ' + statusText + '</div>' +
        '<div class="ko">' + esc(front) + '</div>' +
        '<div class="sub">' + esc(subLine) + '</div>' +
        '<button class="speak" data-speak>' + '🔊' + '</button>' +
        (S.revealed ? answerHtml(it) : '') +
      '</div>';

    var actions = S.revealed
      ? (S.mode === 'review'
        ? '<div class="session-actions">' +
            '<button class="btn g-bad" data-grade="forgot">忘了</button>' +
            '<button class="btn g-mid" data-grade="fuzzy">有点模糊</button>' +
            '<button class="btn g-ok" data-grade="good">记住了</button>' +
          '</div>'
        : '<div class="session-actions two">' +
            '<button class="btn g-bad" data-grade="forgot">还不会</button>' +
            '<button class="btn g-ok" data-grade="good">记住了</button>' +
          '</div>')
      : '<div class="session-actions two">' +
          '<button class="btn btn-ghost" data-skip>跳过</button>' +
          '<button class="btn btn-primary" data-reveal>显示释义</button>' +
        '</div>';

    body.innerHTML = html + actions;

    $('[data-speak]').onclick = function () {
      if (!state.progress.settings.sound) return toast('已在设置里关闭发音');
      KL.speak(it.type === 'gram' ? (d.examples && d.examples[0] ? d.examples[0].ko : d.pattern) : d.ko);
    };
    var rev = $('[data-reveal]');
    if (rev) rev.onclick = function () { S.revealed = true; renderCard(); };
    var sk = $('[data-skip]');
    if (sk) sk.onclick = function () { S.idx++; S.revealed = false; renderCard(); };
    $$('[data-grade]').forEach(function (b) {
      b.onclick = function () { grade(it.id, b.dataset.grade); };
    });
  }

  function answerHtml(it) {
    var d = it.d;
    var lines = '';
    var examples = [];
    var note = '';

    if (it.type === 'gram') {
      lines = '<div class="kv"><b>构成</b>' + esc(d.form) + '</div>';
      examples = d.examples || [];
      note = d.tip || '';
    } else {
      lines = '<div class="kv"><b>' + (it.type === 'ecom' ? '分类' : '级别') + '</b>' +
        esc(it.type === 'ecom' ? d.cat : (d.level || '') + ' / ' + (d.pos || '')) + '</div>';
      examples = [{ ko: d.exKo, zh: d.exZh }];
      note = d.note || '';
    }

    return '<div class="answer">' +
      '<div class="zh">' + esc(d.zh) + '</div>' +
      '<div class="pos">' + esc(it.type === 'gram' ? (d.group || '') + ' · ' + (d.level || '') : (d.pos || '') + ' · ' + (d.level || '')) + '</div>' +
      lines +
      examples.map(function (e) {
        return '<div class="ex"><div class="ko">' + esc(e.ko) + '</div><div class="zh">' + esc(e.zh) + '</div></div>';
      }).join('') +
      (note ? '<div class="tip">💡 ' + esc(note) + '</div>' : '') +
    '</div>';
  }

  function grade(id, g) {
    var p = state.progress;
    var isNew = !p.cards[id];
    var next = SRS.review(p.cards[id] || SRS.newCard(), g);
    p.cards[id] = next;
    p.history.push({ id: id, g: g, t: Date.now(), isNew: isNew });
    if (p.history.length > 3000) p.history = p.history.slice(-2000);

    // 连续天数
    var t = today();
    var last = p.streak.last;
    if (last !== t) {
      var y = ymd(Date.now() - DAY);
      p.streak.count = last === y ? (p.streak.count || 0) + 1 : 1;
      p.streak.last = t;
    }

    saveProgress();
    S.idx += 1;
    S.revealed = false;
    updateBadges();
    renderCard();
  }

  function renderDone() {
    var total = S.queue.length;
    var html =
      '<div class="session-empty">' +
        '<div style="font-size:44px;margin-bottom:10px">🎉</div>' +
        '<h2 style="margin:0 0 8px;font-size:19px">本组完成</h2>' +
        '<p style="margin:0 0 4px">共 ' + total + ' 条，已按记忆曲线安排好下次复习时间。</p>' +
        '<p class="hint" style="margin:8px 0 18px">忘记的会 1 天后回来，记住的会逐步拉长到 3 天 / 7 天 / 更长。</p>' +
        '<div class="session-actions two" style="max-width:420px;margin:0 auto">' +
          '<button class="btn btn-ghost" id="done-home">回首页</button>' +
          '<button class="btn btn-primary" id="done-more">再来一组</button>' +
        '</div>' +
      '</div>';
    $('#session-body').innerHTML = html;
    $('#done-home').onclick = closeSession;
    $('#done-more').onclick = function () { closeSession(); startSession(S.mode === 'lesson' ? 'new' : S.mode); };
  }

  /* ================= 提醒组件 ================= */
  var reminderTimer = null;

  function reminderCfg() { return state.progress.settings.reminder; }

  function renderReminder() {
    var r = reminderCfg();
    $('#toggle-remind').classList.toggle('on', !!r.enabled);
    $('#remind-time').value = r.time || '21:00';
    var due = SRS.dueList(state.progress.cards).length;
    var nextTs = null;
    Object.keys(state.progress.cards).forEach(function (id) {
      var c = state.progress.cards[id];
      if (c && c.due && (!nextTs || c.due < nextTs)) nextTs = c.due;
    });
    $('#reminder-desc').textContent = due > 0
      ? '现在有 ' + due + ' 条到期。' + (r.enabled ? '每天 ' + r.time + ' 会提醒你。' : '打开开关开启每日提醒。')
      : (nextTs && nextTs > Date.now() ? '暂无到期，下一次在 ' + hhmm(nextTs) + '（' + ymd(nextTs) + '）。' : '暂无到期卡片。');
  }

  function startReminderLoop() {
    renderReminder();
    if (reminderTimer) clearInterval(reminderTimer);
    reminderTimer = setInterval(function () {
      if (!state.progress) return;
      renderReminder();
      var r = reminderCfg();
      if (!r.enabled) return;
      var now = new Date();
      var cur = pad(now.getHours()) + ':' + pad(now.getMinutes());
      if (cur === r.time && r.last !== today()) {
        r.last = today();
        saveProgress();
        fireReminder();
      }
    }, 30000);
  }

  function fireReminder() {
    var due = SRS.dueList(state.progress.cards).length;
    var text = due > 0 ? '有 ' + due + ' 条卡片到期，花 5 分钟过一遍吧' : '今天的复习已经清空了，可以学几条新内容';
    toast(text, 5000);
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('韩语学习 · 该复习啦', { body: text, tag: 'kl-review' }); } catch (e) {}
    }
  }

  function openReminderPanel(open) {
    $('#reminder-panel').classList.toggle('open', open);
    if (open) renderReminder();
  }

  /* ================= 我的 ================= */
  function avatarHtml(u) {
    if (u && u.avatar) return '<img src="' + esc(u.avatar) + '" alt="头像">';
    return esc(((u && u.name) || 'U').slice(0, 1));
  }

  function saveProfile(name, avatar) {
    name = String(name || '').trim().slice(0, 16);
    if (!name) return false;
    state.user.name = name;
    if (avatar) state.user.avatar = avatar;
    else delete state.user.avatar;

    state.progress.settings.nickname = name;
    if (avatar) state.progress.settings.avatar = avatar;
    else delete state.progress.settings.avatar;
    saveProgress();

    var users = loadUsers();
    var u = users.filter(function (x) { return x.id === state.user.id; })[0];
    if (!u) { u = { id: state.user.id, account: state.user.account || '', phone: state.user.phone || '', loginType: state.user.loginType || 'guest', createdAt: Date.now() }; users.push(u); }
    u.name = name;
    if (avatar) u.avatar = avatar; else delete u.avatar;
    saveUsers(users);
    return true;
  }

  function openProfileEditor() {
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    var cur = state.user.avatar || '';
    var emojis = ['🙂', '🐰', '🐱', '🌸', '⭐', '🍀', '🐻', '🎧'];
    mask.innerHTML = '<div class="modal">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">编辑资料</h3><button class="icon-btn" data-close="1">✕</button></div>' +
      '<div style="display:flex;align-items:center;gap:14px;margin:16px 0">' +
        '<div class="pf-preview" id="pf-preview">' + (cur ? '<img src="' + esc(cur) + '" alt="头像">' : esc((state.user.name || 'U').slice(0, 1))) + '</div>' +
        '<div style="flex:1"><div class="hint">头像会显示在首页和共享空间，只保存在本机/共享记录里。</div></div>' +
      '</div>' +
      '<div class="field"><label>昵称</label><input id="pf-name" maxlength="16" value="' + esc(state.user.name || '') + '" placeholder="最多 16 个字" /></div>' +
      '<div class="field"><label>选一个头像</label><div style="display:flex;gap:8px;flex-wrap:wrap" id="pf-emojis">' +
        emojis.map(function (e) { return '<button type="button" class="pf-emoji' + (cur === e ? ' on' : '') + '" data-emoji="' + e + '">' + e + '</button>'; }).join('') +
      '</div></div>' +
      '<div class="field"><label>或者上传图片</label><div class="row"><input type="file" id="pf-file" accept="image/*" style="flex:1" /><button class="btn btn-sm btn-line" type="button" id="pf-clear">清除</button></div></div>' +
      '<div class="actions"><button class="btn btn-line btn-block" data-close="1">取消</button><button class="btn btn-primary btn-block" id="pf-save">保存</button></div>' +
      '</div>';
    document.body.appendChild(mask);

    var selected = cur;
    function paint() {
      var pv = $('#pf-preview', mask);
      pv.innerHTML = selected ? '<img src="' + esc(selected) + '" alt="头像">' : esc((($('#pf-name', mask).value || state.user.name || 'U')).slice(0, 1));
      $$('.pf-emoji', mask).forEach(function (b) { b.classList.toggle('on', b.dataset.emoji === selected); });
    }
    $$('.pf-emoji', mask).forEach(function (b) {
      b.onclick = function () { selected = b.dataset.emoji; paint(); };
    });
    $('#pf-name', mask).oninput = paint;
    $('#pf-clear', mask).onclick = function () { selected = ''; $('#pf-file', mask).value = ''; paint(); };
    $('#pf-file', mask).onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) return toast('请选择图片');
      if (f.size > 8 * 1024 * 1024) return toast('图片不要超过 8MB');
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var s = 160, c = document.createElement('canvas');
          c.width = s; c.height = s;
          var x = Math.min(img.width, img.height);
          c.getContext('2d').drawImage(img, (img.width - x) / 2, (img.height - x) / 2, x, x, 0, 0, s, s);
          selected = c.toDataURL('image/jpeg', 0.82);
          paint();
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(f);
    };
    $('#pf-save', mask).onclick = function () {
      var name = $('#pf-name', mask).value.trim();
      if (!name) return toast('昵称不能为空');
      if (!saveProfile(name, selected)) return;
      mask.remove();
      renderAll();
      toast('资料已更新');
    };
    $$('[data-close]', mask).forEach(function (b) { b.onclick = function () { mask.remove(); }; });
  }

  function renderMe() {
    var u = state.user, p = state.progress;
    var cards = p.cards;
    var st = SRS.stats(cards);
    var reviews = p.history.length;
    var loginTypeText = { account: '账号密码', phone: '手机号', wechat: '微信', guest: '本机访客' }[u.loginType] || '账号密码';

    $('#view-me').innerHTML =
      '<div class="card" style="display:flex;align-items:center;gap:14px">' +
        '<div class="avatar-wrap"><div class="avatar" id="btn-avatar">' + avatarHtml(u) + '</div><button class="avatar-edit" id="btn-profile-edit" aria-label="编辑资料">✎</button></div>' +
        '<div style="flex:1;min-width:0">' +
          '<b style="font-size:16px">' + esc(u.name) + '</b>' +
          '<div class="hint">' + esc(u.account || u.phone || '本机账号') + ' · ' + loginTypeText + '</div>' +
        '</div>' +
        '<button class="btn btn-sm btn-line" id="btn-profile-edit2">编辑资料</button>' +
      '</div>' +

      '<div class="card">' +
        '<div class="grid3">' +
          '<div class="stat"><b>' + Object.keys(cards).length + '</b><span>在学</span></div>' +
          '<div class="stat"><b>' + st.mastered + '</b><span>已掌握</span></div>' +
          '<div class="stat"><b>' + reviews + '</b><span>累计复习</span></div>' +
        '</div>' +
      '</div>' +

      '<div class="card free-tip">' +
        '<b>免费网页版 · 本机进度 + 可选共享</b>' +
        '<p class="hint">不用服务器。进度默认只存在当前浏览器；加入共享空间后，会把「在学词数 / 连续天数 / 今日复习次数」和完整学习记录（卡片、复习历史、生词本）同步给同一个空间的朋友。成员可以查看、导出记录，或把对方的生词本导入自己的复习。</p>' +
      '</div>' +

      '<div class="section-title"><h2>共享空间</h2></div>' +
      '<div class="card" id="sync-card"><p class="hint">正在检查共享空间…</p></div>' +

      '<div class="section-title"><h2>学习设置</h2></div>' +
      '<div class="card">' +
        '<div class="me-row"><span>每日新词上限</span><input type="number" id="set-new" min="3" max="60" value="' + p.settings.newPerDay + '" style="width:70px;text-align:right;border:1px solid var(--line);border-radius:8px;padding:4px 8px" /></div>' +
        '<div class="me-row"><span>单次复习上限</span><input type="number" id="set-review" min="10" max="300" value="' + p.settings.reviewLimit + '" style="width:70px;text-align:right;border:1px solid var(--line);border-radius:8px;padding:4px 8px" /></div>' +
        '<div class="me-row"><span>韩文发音</span><button class="btn btn-sm ' + (p.settings.sound ? 'btn-primary' : 'btn-line') + '" id="set-sound">' + (p.settings.sound ? '已开启' : '已关闭') + '</button></div>' +
        '<div class="me-row"><span>自动登录</span><span class="v" id="autologin-state">' + (LS.get(SESSION_KEY, null) ? '已记住（180 天）' : '仅本次会话') + '</span></div>' +
        '<div class="me-row"><span>我的生词本</span><button class="btn btn-sm btn-line" id="btn-wordbook">' + customWords().length + ' 条 · 管理</button></div>' +
      '</div>' +

      '<div class="section-title"><h2>数据</h2></div>' +
      '<div class="card">' +
        '<div class="me-row"><span>导出台账</span><button class="btn btn-sm btn-line" id="btn-export">导出 JSON</button></div>' +
        '<div class="me-row"><span>导入台账</span><button class="btn btn-sm btn-line" id="btn-import">选择文件</button></div>' +
        '<div class="me-row"><span>导入 TOPIK 真题</span><button class="btn btn-sm btn-line" id="btn-topik-import">JSON / CSV</button></div>' +
        '<div class="me-row"><span>TOPIK 导入模板</span><button class="btn btn-sm btn-line" id="btn-topik-tpl">下载模板</button></div>' +
        '<div class="me-row"><span>导入 CATTI 真题/资料</span><button class="btn btn-sm btn-line" id="btn-catti-import">JSON / CSV</button></div>' +
        '<div class="me-row"><span>CATTI 导入模板</span><button class="btn btn-sm btn-line" id="btn-catti-tpl">下载模板</button></div>' +
        '<div class="me-row"><span>清空学习记录</span><button class="btn btn-sm g-bad" id="btn-reset">清空</button></div>' +
      '</div>' +

      '<div class="section-title server-only"><h2>学习小组（联动）</h2></div>' +
      '<div class="card server-only">' +
        '<p class="hint">同一个服务地址下，把 6 位小组号发给朋友就能一起用：看彼此进度、共享词单、留言打卡。数据存在你自己的服务器，不上传第三方。</p>' +
        '<div class="grid2" style="margin-top:10px">' +
          '<button class="btn btn-line btn-sm" id="btn-group">创建 / 加入 / 我的小组</button>' +
          '<button class="btn btn-line btn-sm" id="btn-group-share">共享我的生词本</button>' +
        '</div>' +
      '</div>' +

      '<div class="section-title server-only"><h2>词典与翻译 API</h2></div>' +
      '<div class="card server-only">' +
        '<div class="me-row"><span>本地服务</span><span class="v">' + (KL.config.serverOnline ? '已连接' : '未连接') + '</span></div>' +
        '<div class="me-row"><span>服务地址</span><button class="btn btn-sm btn-line" id="btn-apibase">设置</button></div>' +
        '<div class="me-row"><span>Papago（翻译对照）</span><span class="v">' + (KL.config.papagoOnline ? '已配置' : '未配置') + '</span></div>' +
        '<div class="me-row"><span>표준국어대사전</span><span class="v">' + (KL.config.dict && KL.config.dict.stdict ? '已配置' : '未配置') + '</span></div>' +
        '<div class="me-row"><span>한국어기초사전</span><span class="v">' + (KL.config.dict && KL.config.dict.krdict ? '已配置' : '未配置') + '</span></div>' +
        '<div class="me-row"><span>우리말샘</span><span class="v">' + (KL.config.dict && KL.config.dict.opendict ? '已配置' : '未配置') + '</span></div>' +
        '<p class="hint" style="margin-top:10px">国立国语院词典免费申请 32 位十六进制 key：' +
          '<a href="https://stdict.korean.go.kr/openapi/openApiInfo.do" target="_blank" rel="noopener">표준국어대사전</a> · ' +
          '<a href="https://krdict.korean.go.kr/openApi/openApiInfo" target="_blank" rel="noopener">한국어기초사전</a> · ' +
          '<a href="https://opendict.korean.go.kr/openapi/openApiInfo" target="_blank" rel="noopener">우리말샘</a>。' +
          'Papago 旧 API 已停，现走 NCP Papago Translation：订阅 → 注册 Application → 拿 Client ID/Secret。</p>' +
        '<div class="grid3" style="margin-top:10px">' +
          '<button class="btn btn-line btn-sm" id="btn-dict-keys">填 Key（5 项）</button>' +
          '<button class="btn btn-line btn-sm" id="btn-dict-test">测试词典</button>' +
          '<button class="btn btn-line btn-sm" id="btn-retest">重新检测</button>' +
        '</div>' +
        '<button class="btn btn-ghost btn-sm btn-block" id="btn-verify-report" style="margin-top:10px">查看词库自检报告</button>' +
      '</div>' +

      '<div class="card server-only" style="margin-top:12px">' +
        '<button class="btn btn-ghost btn-block" id="btn-logout">退出登录</button>' +
      '</div>' +
      '<p class="hint" style="text-align:center;margin:14px 0 30px">韩语学习 v2.4.4 · 词汇 ' + D.meta.counts.vocabulary + '（含生活主题 ' + D.meta.counts.daily + '）/ 语法 ' + D.meta.counts.grammar + ' / 流行语 ' + D.meta.counts.slang + ' / 电商 ' + D.meta.counts.ecommerce + ' / 阅读 ' + D.meta.counts.reading + ' 篇 / TOPIK ' + allTopik().length + ' 题 / CATTI 词汇 ' + D.meta.counts.cattiVocab + ' · 题库 ' + allCattiQ().length + '</p>';

    $('#btn-profile-edit').onclick = openProfileEditor;
    $('#btn-profile-edit2').onclick = openProfileEditor;
    $('#btn-avatar').onclick = openProfileEditor;
    $('#btn-wordbook').onclick = function () { learnMode = 'wordbook'; go('learn'); };

    $('#set-new').onchange = function (e) { p.settings.newPerDay = Math.max(3, Math.min(60, +e.target.value || 12)); saveProgress(); renderReminder(); };
    $('#set-review').onchange = function (e) { p.settings.reviewLimit = Math.max(10, Math.min(300, +e.target.value || 120)); saveProgress(); };
    $('#set-sound').onclick = function () { p.settings.sound = !p.settings.sound; saveProgress(); renderMe(); };
    $('#btn-export').onclick = exportData;
    $('#btn-import').onclick = importData;
    $('#btn-reset').onclick = function () {
      if (!confirm('清空后所有复习排期都会丢失，确定？')) return;
      state.progress = blankProgress(); saveProgress(); renderAll(); toast('已清空');
    };
    $('#btn-retest').onclick = function () { KL.checkServer().then(function () { renderMe(); toast(KL.config.serverOnline ? '服务已连接' : '未连接本地服务'); }); };
    $('#btn-topik-import').onclick = importTopikFile;
    $('#btn-topik-tpl').onclick = downloadTopikTemplate;
    $('#btn-catti-import').onclick = importCattiFile;
    $('#btn-catti-tpl').onclick = downloadCattiTemplate;
    $('#btn-group').onclick = openGroup;
    $('#btn-group-share').onclick = shareMyWords;
    var dictKeyBtn = $('#btn-dict-keys');
    if (dictKeyBtn) dictKeyBtn.onclick = openKeySheet;
    var dictTestBtn = $('#btn-dict-test');
    if (dictTestBtn) dictTestBtn.onclick = function () {
      var w = prompt('用哪个词测试？（默认 나무）', '나무');
      if (w === null) return;
      toast('正在查「' + (w || '나무') + '」…');
      KL.testDict(w || '나무').then(function (j) {
        if (!j.ok) return showModal('词典测试失败', '<p>' + esc(j.message || '查询失败') + '</p>');
        var rows = (j.results || []).slice(0, 5).map(function (r) {
          var def = (r.senses || [])[0];
          return '<div class="kv"><b>' + esc(r.word) + '</b> · ' + esc(r.source) + (r.pos ? ' · ' + esc(r.pos) : '') + (def ? '<br>' + esc(def.def) : '') + '</div>';
        }).join('');
        var errs = (j.errors || []).map(function (e) { return '<div class="note">' + esc(e.message) + '</div>'; }).join('');
        showModal('词典测试：' + (j.hit ? '命中 ' + j.hit + ' 条' : '没有命中'),
          (rows || '<p class="hint">该词没有条目；若三个 key 都填了，可能是网络或 key 未通过审核。</p>') + errs +
          (j.note ? '<p class="hint">' + esc(j.note) + '</p>' : '') +
          '<div class="grid2" style="margin-top:10px"><button class="btn btn-line btn-sm" onclick="KL.testPapago().then(function(r){alert(r.ok?(\'Papago 正常：\'+r.translatedText):(\'Papago 失败：\'+r.message))})">测 Papago</button><button class="btn btn-line btn-sm" onclick="this.closest(\'.mask\').remove()">关闭</button></div>');
      }).catch(function () { toast('查询失败：服务是否启动？'); });
    };

    var repBtn = $('#btn-verify-report');
    if (repBtn) repBtn.onclick = function () {
      fetch(KL.config.apiBase + '/api/verify/report').then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) return toast(j.message || '还没有自检报告');
        var rep = j.report;
        var rows = (rep.items || []).slice(0, 60).map(function (it) {
          return '<div class="kv"><b>' + esc(it.ko) + '</b>' + esc(it.status) + (it.detail ? ' · ' + esc(it.detail) : '') + '</div>';
        }).join('');
        showModal('词库自检报告（' + (rep.summary ? rep.summary.checked : 0) + ' 条）',
          '<p class="hint">生成时间：' + esc(rep.builtAt || '') + '｜命中 ' + (rep.summary ? rep.summary.found : 0) +
          '｜未命中 ' + (rep.summary ? rep.summary.missing : 0) + '｜译文差异 ' + (rep.summary ? rep.summary.zhDiff : 0) + '</p>' + rows);
      }).catch(function () { toast('未连接本地服务，无法读取报告'); });
    };
    $('#btn-apibase').onclick = function () {
      var v = prompt('服务地址（留空表示同域，例：http://localhost:8787）', KL.config.apiBase || '');
      if (v === null) return;
      KL.saveConfig({ apiBase: v.trim() });
      KL.checkServer().then(function () { renderMe(); });
    };
    $('#btn-logout').onclick = function () {
      if (!confirm('退出后需要重新登录（学习记录已保留）')) return;
      clearSession(); location.reload();
    };
    if (window.KLSync && KLSync.renderCard) KLSync.renderCard();
  }

  function exportData() {
    var payload = { app: 'korean-learn', version: 1, user: { name: state.user.name, account: state.user.account }, progress: state.progress };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'korean-learn-' + today() + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function importData() {
    var input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json';
    input.onchange = function () {
      var f = input.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var j = JSON.parse(rd.result);
          var p = j.progress || j;
          if (!p.cards) throw new Error('文件里没有 cards 字段');
          state.progress = Object.assign(blankProgress(), p);
          state.progress.settings = Object.assign(blankProgress().settings, p.settings || {});
          saveProgress(); renderAll(); toast('导入成功：' + Object.keys(p.cards).length + ' 条');
        } catch (e) { toast('导入失败：' + e.message); }
      };
      rd.readAsText(f);
    };
    input.click();
  }

  /* ================= Key 向导（5 项一起填，避免弹 5 次窗） ================= */
  function openKeySheet() {
    if (!KL.config.serverOnline) return toast('先启动本地服务，Key 要写到 server/config.json');
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = '<div class="sheet" style="max-height:88vh;overflow:auto">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">填写 API Key</b><button class="icon-btn" data-close="1">✕</button></div>' +
      '<p class="hint" style="margin-top:6px">国立国语院三个词典 key 都是 32 位十六进制，免费申请，审核通过后邮件发给你。Papago 注意：Naver Developers 的旧 API 已在 2024-02-29 停止，现在只有 <b>NAVER Cloud Platform（NCP）Papago Translation</b>，要开 NCP 账号、订阅服务、注册 Application 后拿 Client ID / Secret。留空表示不修改。</p>' +
      '<div class="field"><label>표준국어대사전 key</label><input id="k-std" placeholder="32 位十六进制" autocomplete="off" /></div>' +
      '<div class="field"><label>한국어기초사전 key（含中文释义）</label><input id="k-kr" placeholder="32 位十六进制" autocomplete="off" /></div>' +
      '<div class="field"><label>우리말샘 key</label><input id="k-op" placeholder="32 位十六进制" autocomplete="off" /></div>' +
      '<div class="field"><label>Papago（NCP）Client ID</label><input id="k-pid" placeholder="NCP Application Client ID" autocomplete="off" /></div>' +
      '<div class="field"><label>Papago（NCP）Client Secret</label><input id="k-psec" placeholder="NCP Application Client Secret" autocomplete="off" /></div>' +
      '<div class="grid3" style="margin-top:12px">' +
        '<a class="btn btn-line btn-sm" href="https://kdict.korean.go.kr/standard/openapi/openApiInfo.do" target="_blank" rel="noopener">표준 申请</a>' +
        '<a class="btn btn-line btn-sm" href="https://krdict.korean.go.kr/openApi/openApiInfo" target="_blank" rel="noopener">기초 申请</a>' +
        '<a class="btn btn-line btn-sm" href="https://opendict.korean.go.kr/openapi/openApiInfo" target="_blank" rel="noopener">우리말샘 申请</a>' +
      '</div>' +
      '<a class="hint" style="display:block;margin-top:8px" href="https://guide.ncloud-docs.com/docs/en/papagotranslation-start" target="_blank" rel="noopener">Papago NCP 订阅与 Application 注册指南 ›</a>' +
      '<button class="btn btn-primary btn-block" id="k-save" style="margin-top:12px">保存并检测</button>' +
      '<p class="hint" id="k-result" style="margin-top:10px"></p>' +
      '<p class="hint">为什么不能我直接给你绑定：这些 key 都要用申请人自己的实名账号申请、审核后发到你的邮箱，任何人（包括我）都无法代生成。填进去保存即生效，不用重启。</p>' +
    '</div>';
    document.body.appendChild(mask);
    mask.onclick = function (e) { if (e.target === mask || e.target.hasAttribute('data-close')) mask.remove(); };
    $('#k-save', mask).onclick = function () {
      var body = {
        stdKey: $('#k-std', mask).value.trim(),
        krdictKey: $('#k-kr', mask).value.trim(),
        opendictKey: $('#k-op', mask).value.trim(),
        papagoClientId: $('#k-pid', mask).value.trim(),
        papagoClientSecret: $('#k-psec', mask).value.trim()
      };
      var out = $('#k-result', mask);
      out.textContent = '保存中…';
      KL.saveDictKeys(body).then(function (r) {
        if (!r.ok) { out.textContent = r.message || '保存失败'; return; }
        out.textContent = '已保存：표준 ' + (r.stdict ? '✓' : '×') + ' / 기초 ' + (r.krdict ? '✓' : '×') + ' / 우리말샘 ' + (r.opendict ? '✓' : '×') + ' / Papago ' + (r.papago ? '✓' : '×') + '，正在用「나무」试查…';
        KL.checkServer();
        KL.testDict('나무').then(function (j) {
          if (!j.ok) { out.textContent += ' 查询失败：' + (j.message || ''); return; }
          if (j.hit) out.textContent += ' 命中 ' + j.hit + ' 条，配置生效。';
          else out.textContent += ' 0 命中：' + (j.note || (j.errors || []).map(function (e) { return e.message; }).join('；') || 'key 可能未通过审核');
          renderMe();
        }).catch(function () { out.textContent += ' 试查失败（网络/代理）'; });
        if (r.papago) {
          KL.papagoTest().then(function (p) {
            out.textContent += p.ok ? ' Papago：译「' + (p.translatedText || '') + '」/ 检测 ' + (p.detect || '?') : ' Papago 失败：' + (p.message || p.code || '');
          }).catch(function () { out.textContent += ' Papago 测试失败（网络）'; });
        }
      }).catch(function () { out.textContent = '保存失败：服务是否启动？'; });
    };
  }

  /* ================= TOPIK 真题导入 ================= */
  function parseCsv(text) {
    var rows = [];
    var row = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') inQ = false;
        else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (ch === '\r') {}
      else field += ch;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return String(v).trim(); }); });
  }

  function topikFromRows(rows) {
    var head = rows[0].map(function (s) { return String(s).trim().toLowerCase(); });
    var idx = {};
    ['level', 'section', 'type', 'stem', 'options', 'answer', 'explain', 'note'].forEach(function (k) { idx[k] = head.indexOf(k); });
    if (idx.stem < 0 || idx.options < 0 || idx.answer < 0) throw new Error('表头需要包含 level,section,type,stem,options,answer,explain,note');
    return rows.slice(1).map(function (r) {
      var opts = String(r[idx.options] || '').split(/[|｜]/).map(function (s) { return s.trim(); }).filter(Boolean);
      var ans = parseInt(String(r[idx.answer] || '').trim(), 10);
      return {
        level: idx.level >= 0 ? String(r[idx.level] || '중급').trim() : '중급',
        section: idx.section >= 0 ? String(r[idx.section] || '읽기').trim() : '읽기',
        type: idx.type >= 0 ? String(r[idx.type] || '선택형').trim() : '선택형',
        stem: String(r[idx.stem] || '').trim(),
        options: opts,
        answer: (ans > 0 ? ans - 1 : ans),
        explain: idx.explain >= 0 ? String(r[idx.explain] || '').trim() : '',
        note: idx.note >= 0 ? String(r[idx.note] || '').trim() : '导入'
      };
    }).filter(function (t) { return t.stem && t.options.length >= 2 && t.answer >= 0 && t.answer < t.options.length; });
  }

  function importTopikFile() {
    if (!KL.config.serverOnline) return toast('先启动本地服务，导入的题会存到服务器并与小组共用');
    var input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,.csv,.txt';
    input.onchange = function () {
      var f = input.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var items;
        try {
          var txt = String(rd.result || '');
          if (/\.json$/i.test(f.name) || txt.trim()[0] === '[' || txt.trim()[0] === '{') {
            var j = JSON.parse(txt);
            items = Array.isArray(j) ? j : (j.items || j.topik || []);
          } else {
            items = topikFromRows(parseCsv(txt));
          }
        } catch (e) { return toast('解析失败：' + e.message); }
        if (!items || !items.length) return toast('文件里没有可导入的题目');
        KL.topikImport(items, '导入：' + f.name).then(function (r) {
          if (!r.ok) return toast(r.message || '导入失败');
          return KL.topikImported().then(function (l) {
            attachTopik(l.items || []);
            toast('导入 ' + r.added + ' 题' + (r.bad && r.bad.length ? '，' + r.bad.length + ' 题格式不合格已跳过' : ''));
            if (state.view === 'reading') renderReading();
            renderTopik();
          });
        }).catch(function () { toast('导入失败，检查服务'); });
      };
      rd.readAsText(f, 'utf-8');
    };
    input.click();
  }

  function downloadTopikTemplate() {
    var head = 'level,section,type,stem,options,answer,explain,note\n';
    var row = '중급,읽기,내용 일치,"다음 글의 내용과 같은 것을 고르십시오. (지문을 여기에)",보기1|보기2|보기3|보기4,1,解析写这里,第36届 TOPIK II 읽기\n';
    var blob = new Blob(['\ufeff' + head + row], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'topik-import-template.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('模板已下载：answer 用 1 表示第一个选项');
  }

  function cattiFromRows(rows) {
    var head = rows[0].map(function (s) { return String(s).trim().toLowerCase(); });
    var idx = {};
    ['type', 'prompt', 'ref', 'note'].forEach(function (k) { idx[k] = head.indexOf(k); });
    if (idx.type < 0 || idx.prompt < 0 || idx.ref < 0) throw new Error('表头需要包含 type,prompt,ref,note（type 写 中译韩 或 韩译中）');
    return rows.slice(1).map(function (r) {
      return {
        type: String(r[idx.type] || '中译韩').trim(),
        prompt: String(r[idx.prompt] || '').trim(),
        ref: String(r[idx.ref] || '').trim(),
        note: idx.note >= 0 ? String(r[idx.note] || '').trim() : ''
      };
    }).filter(function (q) { return q.prompt && q.ref; });
  }

  function importCattiFile() {
    if (!KL.config.serverOnline) return toast('先启动本地服务，导入的题会存到服务器');
    var input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,.csv,.txt';
    input.onchange = function () {
      var f = input.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var items;
        try {
          var txt = String(rd.result || '');
          if (/\.json$/i.test(f.name) || txt.trim()[0] === '[' || txt.trim()[0] === '{') {
            var j = JSON.parse(txt);
            items = Array.isArray(j) ? j : (j.items || j.catti || j.questions || []);
          } else {
            items = cattiFromRows(parseCsv(txt));
          }
        } catch (e) { return toast('解析失败：' + e.message); }
        if (!items || !items.length) return toast('文件里没有可导入的条目');
        KL.cattiImport(items, '导入：' + f.name).then(function (r) {
          if (!r.ok) return toast(r.message || '导入失败');
          return KL.cattiImported().then(function (l) {
            attachCatti(l.items || []);
            toast('导入 ' + r.added + ' 条' + (r.bad && r.bad.length ? '，' + r.bad.length + ' 条格式不合格已跳过' : ''));
            if (state.view === 'reading' && readingMode === 'catti') renderCatti();
          });
        }).catch(function () { toast('导入失败，检查服务'); });
      };
      rd.readAsText(f, 'utf-8');
    };
    input.click();
  }

  function downloadCattiTemplate() {
    var head = 'type,prompt,ref,note\n';
    var rows = [
      '中译韩,"中方愿同韩方一道，推动两国战略合作伙伴关系不断发展。","중국은 한국과 함께 양국 전략적 협력 동반자 관계를 지속적으로 발전시켜 나가기를 바랍니다.",政经类，注意「愿同…一道」的固定译法',
      '韩译中,"정부는 청년 일자리 확대를 위해 예산을 추가 편성하기로 했습니다。","政府决定追加编制预算，以扩大青年就业岗位。",数字与「추가 편성」处理'
    ];
    var blob = new Blob(['\ufeff' + head + rows.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'catti-import-template.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('模板已下载：type 写「中译韩」或「韩译中」');
  }

  /* ================= 学习小组 ================= */
  function groupUid() { return state.user ? state.user.id : ''; }
  function groupName() { return state.user ? (state.user.name || '学习者') : '学习者'; }

  function openGroup() {
    if (!KL.config.serverOnline) return toast('小组是服务器功能，先启动 node server/server.mjs');
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = '<div class="sheet" style="max-height:88vh;overflow:auto">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">学习小组</b><button class="icon-btn" data-close="1">✕</button></div>' +
      '<div class="field" style="margin-top:10px"><label>有小组号就加入</label><div class="row"><input id="g-code" placeholder="6 位小组号，如 A1B2C3" maxlength="6" /><button class="btn btn-line btn-sm" id="g-join" style="flex:0 0 74px">加入</button></div></div>' +
      '<div class="field"><label>或者新建一个小组</label><div class="row"><input id="g-name" placeholder="小组名，例：Coupang 运营组" /><button class="btn btn-primary btn-sm" id="g-create" style="flex:0 0 74px">创建</button></div></div>' +
      '<div id="g-panel" style="margin-top:12px"></div></div>';
    document.body.appendChild(mask);
    mask.onclick = function (e) { if (e.target === mask || e.target.hasAttribute('data-close')) mask.remove(); };
    $('#g-join', mask).onclick = function () {
      var code = $('#g-code', mask).value.trim().toUpperCase();
      if (code.length !== 6) return toast('小组号是 6 位');
      KL.groupJoin(groupUid(), groupName(), code).then(function (j) {
        if (!j.ok) return toast(j.message || '加入失败');
        loadGroupPanel(code, mask);
      });
    };
    $('#g-create', mask).onclick = function () {
      var nm = $('#g-name', mask).value.trim() || '韩语学习小组';
      KL.groupCreate(groupUid(), groupName(), nm).then(function (j) {
        if (!j.ok) return toast(j.message || '创建失败');
        toast('已创建，小组号 ' + j.code);
        loadGroupPanel(j.code, mask);
      });
    };
    var saved = state.progress.settings.groupCode;
    if (saved) loadGroupPanel(saved, mask);
  }

  function loadGroupPanel(code, mask) {
    var panel = $('#g-panel', mask);
    panel.innerHTML = '<p class="hint">加载中…</p>';
    state.progress.settings.groupCode = code;
    saveProgress();
    KL.groupStat(code, groupUid(), Object.keys(state.progress.cards).length, state.progress.streak.count || 0).catch(function () {});
    KL.groupInfo(code).then(function (j) {
      if (!j.ok) { panel.innerHTML = '<p class="hint">' + esc(j.message || '小组不存在') + '</p>'; return; }
      state.progress.settings.groupCode = code;
      saveProgress();
      renderGroupPanel(j.group, j.posts || [], panel, mask);
    }).catch(function () { panel.innerHTML = '<p class="hint">加载失败，检查服务</p>'; });
  }

  function renderGroupPanel(g, posts, panel, mask) {
    var me = groupUid();
    var members = (g.members || []).map(function (m, i) {
      return '<div class="me-row"><span>' + (i + 1) + '. ' + esc(m.name) + (m.uid === me ? '（我）' : '') +
        (m.handle ? ' <span class="hint">@' + esc(m.handle) + '</span>' : '') + '</span>' +
        '<span class="v">' + m.cards + ' 词 · ' + m.streak + ' 天</span></div>';
    }).join('');
    var myHandle = state.progress.settings.handle || '';
    var isOwner = g.owner === me;
    var accBlock =
      '<div class="kv" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:8px 0">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center">' +
          '<span>我的账号：' + (myHandle ? '<b>@' + esc(myHandle) + '</b>' : '<span class="hint">未设置，朋友搜不到你</span>') + '</span>' +
          '<button class="btn btn-line btn-sm" id="g-acc">' + (myHandle ? '修改' : '设置账号') + '</button>' +
        '</div>' +
        '<div id="g-acc-edit" style="display:none;margin-top:8px">' +
          '<div class="row"><input id="g-handle" placeholder="账号：3–20 位小写字母/数字/下划线" value="' + esc(myHandle) + '" />' +
          '<input id="g-nick" placeholder="昵称" value="' + esc(state.progress.settings.nickname || groupName()) + '" style="max-width:110px" /></div>' +
          '<button class="btn btn-primary btn-sm" id="g-acc-save" style="margin-top:6px;width:100%">保存账号</button>' +
          '<p class="hint" style="margin:6px 0 0">账号只在你的服务端生效；换设备/换网络后用同一服务地址+账号即可被搜到。</p>' +
        '</div>' +
      '</div>';
    var searchBlock = isOwner ?
      '<div class="kv" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:8px">' +
        '<b>按账号搜人 · 邀请进组</b>' +
        '<div class="row" style="margin-top:6px"><input id="g-search" placeholder="输入对方账号或昵称，至少 2 字" />' +
        '<button class="btn btn-line btn-sm" id="g-search-btn" style="flex:0 0 64px">搜索</button></div>' +
        '<div id="g-search-out" style="margin-top:6px"><p class="hint">搜到人后可一键邀请，对方无需再输小组号。</p></div>' +
      '</div>' : '';
    var decks = (g.decks || []).map(function (d) {
      return '<div class="kv" style="border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:6px">' +
        '<b>' + esc(d.name) + '</b> <span class="hint">' + esc(d.ownerName || '') + ' · ' + d.words.length + ' 词</span>' +
        '<button class="btn btn-sm btn-line" data-deck="' + d.id + '" style="float:right">加入复习</button></div>';
    }).join('');
    var postHtml = posts.slice(-8).reverse().map(function (p) {
      return '<div class="kv"><b>' + esc(p.name) + '</b> <span class="hint">' + hhmm(p.at) + '</span><br>' + esc(p.text) + '</div>';
    }).join('') || '<p class="hint">还没有留言，发一条打卡吧</p>';

    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:16px">' + esc(g.name) + '</b>' +
        '<span class="tag">' + esc(g.code) + '</span><button class="btn btn-sm btn-line" id="g-copy">复制小组号</button></div>' +
      '<p class="hint">把小组号发给朋友，让 TA 在「我的 → 学习小组」输入即可加入。共 ' + g.members.length + ' 人。不同 Wi‑Fi 也能用：把服务部署到公网（见 README「跨网络」）。</p>' +
      accBlock + searchBlock +
      '<div class="grid2" style="margin-top:8px"><button class="btn btn-line btn-sm" id="g-share">共享我的生词本</button><button class="btn btn-line btn-sm" id="g-refresh">刷新进度</button></div>' +
      '<div class="section-title" style="margin-top:14px"><h2>成员进度</h2></div>' + members +
      (decks ? '<div class="section-title" style="margin-top:14px"><h2>共享词单</h2></div>' + decks : '') +
      '<div class="section-title" style="margin-top:14px"><h2>打卡留言</h2></div>' + postHtml +
      '<div class="row" style="margin-top:8px"><input id="g-text" placeholder="今天背了多少？说一句" maxlength="200" /><button class="btn btn-primary btn-sm" id="g-send" style="flex:0 0 64px">发送</button></div>';

    $('#g-copy', panel).onclick = function () {
      try { navigator.clipboard.writeText(g.code); toast('已复制：' + g.code); } catch (e) { prompt('手动复制', g.code); }
    };
    $('#g-refresh', panel).onclick = function () { loadGroupPanel(g.code, mask); };
    $('#g-acc', panel).onclick = function () {
      var box = $('#g-acc-edit', panel);
      box.style.display = box.style.display === 'none' ? 'block' : 'none';
    };
    $('#g-acc-save', panel).onclick = function () {
      var h = $('#g-handle', panel).value.trim().toLowerCase();
      var nk = $('#g-nick', panel).value.trim();
      KL.accountSet(me, groupName(), h, nk).then(function (j) {
        if (!j.ok) return toast(j.message || '保存失败');
        state.progress.settings.handle = j.account.handle;
        state.progress.settings.nickname = j.account.nickname;
        saveProgress();
        toast('账号已保存：@' + j.account.handle);
        loadGroupPanel(g.code, mask);
      }).catch(function () { toast('保存失败，检查服务'); });
    };
    if (isOwner) {
      $('#g-search-btn', panel).onclick = function () {
        var q = $('#g-search', panel).value.trim();
        var out = $('#g-search-out', panel);
        if (q.length < 2) return toast('至少输入 2 个字符');
        out.innerHTML = '<p class="hint">搜索中…</p>';
        KL.accountSearch(q, me).then(function (j) {
          if (!j.ok) { out.innerHTML = '<p class="hint">' + esc(j.message || '搜索失败') + '</p>'; return; }
          if (!j.items.length) { out.innerHTML = '<p class="hint">没搜到。让对方先在「学习小组 → 设置账号」保存一次。</p>'; return; }
          out.innerHTML = j.items.map(function (u) {
            var inGroup = (g.members || []).some(function (m) { return m.uid === u.uid; });
            return '<div class="me-row"><span>@' + esc(u.handle) + ' · ' + esc(u.nickname) + '</span>' +
              (inGroup ? '<span class="tag">已在组内</span>' :
                '<button class="btn btn-sm btn-line" data-inv="' + esc(u.uid) + '">邀请</button>') + '</div>';
          }).join('');
          $$('[data-inv]', out).forEach(function (b) {
            b.onclick = function () {
              KL.groupInvite(g.code, me, b.dataset.inv).then(function (r) {
                if (!r.ok) return toast(r.message || '邀请失败');
                toast('已邀请加入');
                loadGroupPanel(g.code, mask);
              });
            };
          });
        }).catch(function () { out.innerHTML = '<p class="hint">搜索失败，检查服务</p>'; });
      };
    }
    $('#g-share', panel).onclick = function () { shareMyWords(g.code); };
    $('#g-send', panel).onclick = function () {
      var t = $('#g-text', panel).value.trim();
      if (!t) return toast('写点什么再发');
      KL.groupPost(g.code, me, groupName(), t).then(function (j) {
        if (!j.ok) return toast(j.message || '发送失败');
        loadGroupPanel(g.code, mask);
      });
    };
    $$('[data-deck]', panel).forEach(function (b) {
      b.onclick = function () {
        var deck = (g.decks || []).filter(function (d) { return d.id === b.dataset.deck; })[0];
        if (!deck) return;
        var n = 0;
        deck.words.forEach(function (w) {
          var hit = null;
          customWords().forEach(function (c) { if (c.ko === w.ko) hit = c; });
          var item = hit || registerCustom({ ko: w.ko, zh: w.zh, pos: w.pos, exKo: w.exKo, exZh: w.exZh, src: '小组共享词单' });
          if (item && !state.progress.cards[item.id]) { addToQueue(item.id); n++; }
        });
        saveProgress();
        toast(n ? '已把 ' + n + ' 个词加入复习' : '这些词都已经在复习队列里了');
      };
    });
  }

  function shareMyWords(code) {
    if (!KL.config.serverOnline) return toast('先启动本地服务');
    var c = code || state.progress.settings.groupCode;
    if (!c) { openGroup(); return toast('先加入一个小组'); }
    var words = customWords().slice(0, 60).map(function (w) {
      return { ko: w.ko, zh: w.zh, pos: w.pos, exKo: w.exKo, exZh: w.exZh };
    });
    if (!words.length) return toast('生词本还是空的，先查词收藏几个');
    KL.groupShareDeck(c, groupUid(), groupName(), words).then(function (j) {
      if (!j.ok) return toast(j.message || '共享失败');
      toast('已共享 ' + j.words + ' 个词到小组');
    });
  }

  function bindGlobal() {
    $$('#auth-tabs button').forEach(function (b) {
      b.onclick = function () { switchAuthTab(b.dataset.tab); };
    });
    $('#pwd-switch').onclick = function () { setAuthMode(authMode === 'login' ? 'register' : 'login'); };

    $('#panel-pwd').onsubmit = function (e) {
      e.preventDefault();
      var acc = $('#pwd-account').value.trim();
      var pw = $('#pwd-password').value;
      var rm = $('#pwd-remember').checked;
      if (authMode === 'register') doRegister(acc, pw, $('#pwd-name').value.trim(), rm);
      else doLogin(acc, pw, rm);
    };

    $('#phone-send').onclick = function () {
      var num = $('#phone-number').value.trim();
      if (!/^1\d{10}$/.test(num)) { toast('请输入 11 位手机号'); return; }
      pendingCode = { phone: num, code: String(Math.floor(100000 + Math.random() * 900000)), exp: Date.now() + 5 * MIN };
      toast('【演示】验证码 ' + pendingCode.code + '（5 分钟内有效）', 8000);
      KL.checkServer().then(function () {
        if (KL.config.serverOnline) {
          fetch(KL.config.apiBase + '/api/sms/send', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: num })
          }).catch(function () {});
        }
      });
    };

    $('#panel-phone').onsubmit = function (e) {
      e.preventDefault();
      var num = $('#phone-number').value.trim();
      var code = $('#phone-code').value.trim();
      if (!pendingCode || pendingCode.phone !== num) { toast('请先获取验证码'); return; }
      if (Date.now() > pendingCode.exp) { toast('验证码已过期，请重新获取'); return; }
      if (code !== pendingCode.code) { toast('验证码不正确'); return; }
      var u = findUser('phone', num);
      if (!u) u = createUser({ phone: num, name: '韩语学习者 ' + num.slice(-4), loginType: 'phone' });
      var sess = makeSession(u, $('#phone-remember').checked);
      enterApp(Object.assign({}, u, { token: sess.token }));
    };

    $('#wechat-login').onclick = function () {
      if (KL.config.serverOnline) {
        showModal('微信登录', '<p>服务端已连接，但网页端微信登录需要「微信开放平台」的网站应用 AppID，并在开放平台配置回调域名。把 AppID/Secret 填进 <b>server/config.json</b> 后，服务会自动生成扫码地址。</p><p>小程序端可以直接用 wx.login，无需额外配置域名。</p>');
      } else {
        showModal('微信登录需要服务端', '<p>微信登录的流程是：小程序/网页拿到 <code>code</code> → 服务端用 AppID+Secret 调 <code>code2session</code> 换 openid → 签发本站 token。</p><p>所以需要先启动本地服务并填入微信 AppID/Secret。没配置时，可以先用演示身份体验全部功能（数据仍保存在本机）。</p>');
      }
    };
    $('#wechat-demo').onclick = guestLogin;
    $('#offline-link').onclick = guestLogin;

    $('#tabs').onclick = function (e) {
      var b = e.target.closest('button[data-view]');
      if (b) go(b.dataset.view);
    };
    $('#btn-top-review').onclick = function () { startSession('review'); };
    $('#session-close').onclick = closeSession;

    $('#reminder-fab').onclick = function () { openReminderPanel(!$('#reminder-panel').classList.contains('open')); };
    $('#toggle-remind').onclick = function () {
      var r = reminderCfg(); r.enabled = !r.enabled; saveProgress(); renderReminder();
      toast(r.enabled ? '已开启每日 ' + r.time + ' 提醒' : '已关闭提醒');
      if (r.enabled && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    };
    $('#remind-time').onchange = function (e) {
      var r = reminderCfg(); r.time = e.target.value || '21:00'; r.last = ''; saveProgress(); renderReminder();
      toast('提醒时间已设为 ' + r.time);
    };
    $('#btn-notify').onclick = function () {
      if (!('Notification' in window)) return toast('当前浏览器不支持系统通知');
      Notification.requestPermission().then(function (p) {
        toast(p === 'granted' ? '已允许系统通知' : '未获得通知权限（仍会应用内提醒）');
      });
    };
    $('#btn-test-remind').onclick = fireReminder;

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#reminder')) openReminderPanel(false);
    });
  }

  function showModal(title, html) {
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.innerHTML = '<div class="modal"><h3>' + esc(title) + '</h3>' + html +
      '<div class="actions"><button class="btn btn-primary btn-block" data-close>知道了</button></div></div>';
    document.body.appendChild(mask);
    mask.onclick = function (e) { if (e.target === mask || e.target.hasAttribute('data-close')) mask.remove(); };
  }

  /* ================= 启动 ================= */
  function boot() {
    // 免费网页版：不依赖服务端，首次打开自动使用本机访客
    setAuthMode('login');
    bindGlobal();
    var sess = readSession();
    if (sess) {
      var u = findUser('id', sess.uid);
      if (u) {
        enterApp(Object.assign({}, u, { token: sess.token, remote: false }));
        return;
      }
      clearSession();
    }
    guestLogin();
  }

  KL.toast = toast;
  window.KLApp = {
    startSession: startSession,
    go: go,
    getState: function () { return state; },
    saveProgress: saveProgress,
    renderMe: renderMe,
    renderAll: renderAll,
    mergeProgress: mergeProgress,
    importCustomWords: importCustomWords,
    describeItem: describeItem,
    toast: toast
  };
  window.addEventListener('focus', function () { pullRemote(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) pullRemote();
  });

  window.addEventListener('kl-vocab-updated', function (e) {
    if (state.user) {
      renderAll();
      toast('官方词库已更新：' + (e.detail && e.detail.count ? e.detail.count + ' 条' : '已同步'));
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
