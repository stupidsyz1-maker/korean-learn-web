/* 韩语学习 · 免费网页版 · Supabase 共享空间（无服务端） */
(function () {
  'use strict';

  var DEFAULTS = {
    url: 'https://exxoohktwkxqhzaesjjf.supabase.co',
    key: 'sb_publishable_g5TuYYY_LAdJb2cmVzKT2w_BhQWdeeW'
  };
  var CFG_KEY = 'kl:share:config';
  var SPACE_KEY = 'kl:share:space';
  var PROFILE_KEY = 'kl:share:profile';
  var MEMBER_KEY = 'kl:share:member';

  function read(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  }
  function del(k) {
    try { localStorage.removeItem(k); } catch (e) {}
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    if (window.KL && KL.toast) return KL.toast(msg);
    if (window.KLApp && KLApp.toast) return KLApp.toast(msg);
    try { alert(msg); } catch (e) {}
  }
  function state() {
    return (window.KLApp && KLApp.getState) ? KLApp.getState() : null;
  }
  function blank(v, d) { return String(v == null ? '' : v).trim() || d || ''; }

  var cfg = read(CFG_KEY, null) || { url: DEFAULTS.url, key: DEFAULTS.key };
  var space = read(SPACE_KEY, null);
  var profile = read(PROFILE_KEY, { name: '' });
  var memberId = '';
  try {
    memberId = localStorage.getItem(MEMBER_KEY) || '';
    if (!memberId) {
      memberId = 'kl_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
      localStorage.setItem(MEMBER_KEY, memberId);
    }
  } catch (e) {
    memberId = 'kl_' + Math.random().toString(36).slice(2, 8);
  }

  var pollTimer = null;
  var syncTimer = null;
  var panelMask = null;
  var lastMembers = [];
  var lastPosts = [];
  var lastError = '';
  var busy = false;
  var connected = false;

  function configReady() {
    return !!(cfg && /^https:\/\/.+/i.test(cfg.url || '') && (cfg.key || '').length > 20);
  }
  function baseUrl() { return String(cfg.url || '').replace(/\/+$/, ''); }

  function api(path, opt) {
    opt = opt || {};
    if (!configReady()) return Promise.reject(new Error('还没有配置 Supabase 地址和 key'));
    var headers = {
      apikey: cfg.key,
      Authorization: 'Bearer ' + cfg.key
    };
    if (opt.prefer) headers.Prefer = opt.prefer;
    if (opt.body) headers['Content-Type'] = 'application/json';
    return fetch(baseUrl() + '/rest/v1/' + path, {
      method: opt.method || 'GET',
      headers: headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) {
          var msg = (data && (data.message || data.details || data.hint)) || ('请求失败 HTTP ' + res.status);
          var err = new Error(msg);
          err.status = res.status;
          err.code = data && data.code;
          throw err;
        }
        connected = true;
        return data;
      });
    });
  }

  function testConnection() {
    return api('kl_spaces?select=id&limit=1').then(function () {
      return true;
    }).catch(function (err) {
      if (err.code === 'PGRST205' || /could not find the table|schema cache/i.test(err.message || '')) {
        throw new Error('连接成功，但共享表还没建。请先在 Supabase 的 SQL Editor 运行建表 SQL。');
      }
      throw err;
    });
  }

  function saveConfig(url, key) {
    cfg = { url: String(url || '').trim().replace(/\/+$/, ''), key: String(key || '').trim() };
    connected = false;
    write(CFG_KEY, cfg);
  }

  function myName() {
    var u = state() && state().user;
    return blank(profile.name, blank(u && u.name, '韩语学习者'));
  }
  function setProfileName(name) {
    profile.name = blank(name, myName());
    write(PROFILE_KEY, profile);
  }

  function makeCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var s = '';
    for (var i = 0; i < 6; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }

  function setSpace(s) {
    space = s;
    if (s) write(SPACE_KEY, s); else del(SPACE_KEY);
  }

  function todayCount(p) {
    if (!p) return 0;
    var d = new Date(); d.setHours(0, 0, 0, 0);
    var t0 = d.getTime();
    return (p.history || []).filter(function (h) { return h && (h.t || 0) >= t0; }).length;
  }

  function memberPayload() {
    var p = (state() && state().progress) || {};
    return {
      space_id: space.id,
      member_id: memberId,
      name: myName(),
      cards: Object.keys(p.cards || {}).length,
      streak: (p.streak && p.streak.count) || 0,
      reviews: (p.history || []).length,
      today: todayCount(p),
      progress: p,
      updated_at: new Date().toISOString()
    };
  }

  function upsertMember() {
    if (!space || !space.id) return Promise.resolve();
    return api('kl_members?on_conflict=space_id,member_id', {
      method: 'POST',
      body: memberPayload(),
      prefer: 'resolution=merge-duplicates,return=minimal'
    });
  }

  function syncNow() {
    if (!configReady() || !space || !space.id) return Promise.resolve();
    if (busy) return Promise.resolve();
    busy = true;
    return upsertMember().then(function () {
      lastError = '';
      renderCard();
      return loadMembers();
    }).then(function (rows) {
      lastMembers = rows || [];
      renderCard();
      if (panelMask) renderPanel();
    }).catch(function (err) {
      lastError = err.message || '同步失败';
      renderCard();
    }).then(function () { busy = false; });
  }

  function queueSync() {
    if (!space || !space.id || !configReady()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 1600);
  }

  function loadMembers() {
    if (!space || !space.id) return Promise.resolve([]);
    return api('kl_members?space_id=eq.' + encodeURIComponent(space.id) +
      '&select=member_id,name,cards,streak,reviews,today,updated_at&order=updated_at.desc');
  }

  function loadPosts() {
    if (!space || !space.id) return Promise.resolve([]);
    return api('kl_posts?space_id=eq.' + encodeURIComponent(space.id) +
      '&select=id,member_id,name,body,created_at&order=created_at.desc&limit=30');
  }

  function loadMemberDetail(id) {
    if (!space || !space.id) return Promise.resolve(null);
    return api('kl_members?space_id=eq.' + encodeURIComponent(space.id) +
      '&member_id=eq.' + encodeURIComponent(id) +
      '&select=member_id,name,cards,streak,reviews,today,progress,updated_at&limit=1').then(function (rows) {
      return rows && rows[0] ? rows[0] : null;
    });
  }

  function postMessage(text) {
    if (!space || !space.id) return Promise.reject(new Error('还没有加入共享空间'));
    return api('kl_posts', {
      method: 'POST',
      body: {
        space_id: space.id,
        member_id: memberId,
        name: myName(),
        body: String(text || '').slice(0, 300)
      },
      prefer: 'return=minimal'
    });
  }

  function memberSummary(m) {
    return (m.cards || 0) + ' 词 · 连续 ' + (m.streak || 0) + ' 天 · 今日 ' + (m.today || 0) + ' 次';
  }
  function timeText(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var same = d.toDateString() === now.toDateString();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return same ? p(d.getHours()) + ':' + p(d.getMinutes()) : p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function renderCard() {
    var el = document.getElementById('sync-card');
    if (!el) return;
    var status, hint, btn;
    if (!configReady()) {
      status = '未配置';
      hint = '填入 Supabase 的 Project URL 和 Publishable key 后，就能和朋友共享完整学习记录。';
      btn = '设置连接';
    } else if (!space) {
      status = (connected ? '已连接' : '已配置') + ' · 未加入';
      hint = '创建一个共享空间，把 6 位共享码发给朋友；对方输入后就能看到彼此的完整学习记录。';
      btn = '创建 / 加入';
    } else {
      status = '已加入 · ' + space.code;
      hint = '共享空间「' + esc(space.name || '韩语学习') + '」' +
        (lastMembers.length ? ' · ' + lastMembers.length + ' 人' : '') +
        (lastError ? ' · ' + esc(lastError) : ' · 完整记录已同步');
      btn = '打开共享空间';
    }
    el.innerHTML =
      '<div class="me-row"><span>共享空间</span><span class="v">' + status + '</span></div>' +
      '<div class="grid2" style="margin-top:10px">' +
        '<button class="btn btn-line btn-sm" id="sync-open">' + btn + '</button>' +
        '<button class="btn btn-line btn-sm" id="sync-now"' + (!space ? ' disabled style="opacity:.45"' : '') + '>同步进度</button>' +
      '</div>' +
      '<p class="hint" style="margin-top:8px">' + hint + '</p>';
    var open = document.getElementById('sync-open');
    if (open) open.onclick = openPanel;
    var now = document.getElementById('sync-now');
    if (now) now.onclick = function () {
      if (!space) return openPanel();
      toast('正在同步…');
      syncNow().then(function () { toast('已同步'); });
    };
  }

  function openMask(html) {
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = html;
    document.body.appendChild(mask);
    mask.onclick = function (e) {
      if (e.target === mask || e.target.hasAttribute('data-close')) closePanel();
    };
    return mask;
  }
  function closePanel() {
    if (panelMask && panelMask.parentNode) panelMask.parentNode.removeChild(panelMask);
    panelMask = null;
  }

  function openPanel() {
    if (!configReady()) return showConfig();
    if (!space) return showJoinCreate();
    showSpace();
  }

  function showConfig() {
    closePanel();
    panelMask = openMask(
      '<div class="sheet" style="max-height:88vh;overflow:auto">' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">共享空间连接</b><button class="icon-btn" data-close="1">✕</button></div>' +
        '<p class="hint" style="margin-top:8px">在 Supabase 项目 <b>Project Settings → API</b> 里复制 <b>Project URL</b> 和 <b>Publishable key</b>。不要填 secret key。</p>' +
        '<div class="field" style="margin-top:12px"><label>Project URL</label><input id="s-url" placeholder="https://xxxx.supabase.co" value="' + esc(cfg.url || '') + '" /></div>' +
        '<div class="field"><label>Publishable key</label><input id="s-key" placeholder="sb_publishable_..." value="' + esc(cfg.key || '') + '" /></div>' +
        '<div class="grid2"><button class="btn btn-line btn-sm" id="s-test">测试连接</button><button class="btn btn-primary btn-sm" id="s-save">保存</button></div>' +
        '<div id="s-out" class="hint" style="margin-top:10px"></div>' +
      '</div>'
    );
    document.getElementById('s-save').onclick = function () {
      saveConfig(document.getElementById('s-url').value, document.getElementById('s-key').value);
      testConnection().then(function () {
        toast('连接成功');
        renderCard();
        openPanel();
      }).catch(function (err) {
        document.getElementById('s-out').textContent = '连接失败：' + (err.message || '未知错误');
      });
    };
    document.getElementById('s-test').onclick = function () {
      saveConfig(document.getElementById('s-url').value, document.getElementById('s-key').value);
      var out = document.getElementById('s-out');
      out.textContent = '正在测试…';
      testConnection().then(function () { out.textContent = '连接成功，共享表已就绪。'; })
        .catch(function (err) { out.textContent = '连接失败：' + (err.message || '未知错误'); });
    };
  }

  function showJoinCreate() {
    closePanel();
    var name = myName();
    panelMask = openMask(
      '<div class="sheet" style="max-height:88vh;overflow:auto">' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">创建 / 加入共享空间</b><button class="icon-btn" data-close="1">✕</button></div>' +
        '<p class="hint" style="margin-top:8px">共享码就是一个 6 位房间号。你创建一个，或输入朋友发给你的码；加入后能看到彼此的完整学习记录和留言。</p>' +
        '<div class="field" style="margin-top:12px"><label>你的昵称（对方会看到）</label><input id="s-name" value="' + esc(name) + '" maxlength="20" /></div>' +
        '<div class="field"><label>创建新空间</label><div class="row"><input id="s-space-name" value="韩语学习小组" maxlength="30" /><button class="btn btn-primary btn-sm" id="s-create" style="flex:0 0 76px">创建</button></div></div>' +
        '<div class="field"><label>输入朋友的 6 位共享码</label><div class="row"><input id="s-code" placeholder="例如 A1B2C3" maxlength="6" autocomplete="off" /><button class="btn btn-line btn-sm" id="s-join" style="flex:0 0 76px">加入</button></div></div>' +
        '<div id="s-out" class="hint" style="margin-top:10px"></div>' +
        '<button class="btn btn-ghost btn-sm btn-block" id="s-config" style="margin-top:14px">修改 Supabase 连接</button>' +
      '</div>'
    );
    document.getElementById('s-config').onclick = showConfig;
    document.getElementById('s-create').onclick = function () {
      var nm = blank(document.getElementById('s-name').value, '韩语学习者');
      var sn = blank(document.getElementById('s-space-name').value, '韩语学习小组');
      setProfileName(nm);
      var out = document.getElementById('s-out');
      out.textContent = '正在创建…';
      createSpace(sn).then(function (s) {
        toast('共享空间已创建：' + s.code);
        showSpace();
      }).catch(function (err) {
        out.textContent = '创建失败：' + (err.message || '未知错误') +
          (/could not find the table|PGRST205/i.test(err.message || '') ? '（先运行建表 SQL）' : '');
      });
    };
    document.getElementById('s-join').onclick = function () {
      var nm = blank(document.getElementById('s-name').value, '韩语学习者');
      var code = String(document.getElementById('s-code').value || '').trim().toUpperCase();
      if (code.length !== 6) return toast('共享码是 6 位');
      setProfileName(nm);
      var out = document.getElementById('s-out');
      out.textContent = '正在查找…';
      joinSpace(code).then(function () {
        toast('已加入共享空间');
        showSpace();
      }).catch(function (err) {
        out.textContent = '加入失败：' + (err.message || '未知错误');
      });
    };
  }

  function createSpace(name) {
    var attempts = 0;
    function attempt() {
      attempts++;
      var code = makeCode();
      return api('kl_spaces', {
        method: 'POST',
        body: { code: code, name: name },
        prefer: 'return=representation'
      }).then(function (rows) {
        if (!rows || !rows[0]) throw new Error('创建失败，没有返回空间信息');
        setSpace({ id: rows[0].id, code: rows[0].code, name: rows[0].name });
        return upsertMember().then(function () { return space; });
      }).catch(function (err) {
        if (attempts < 4 && (err.status === 409 || /duplicate|unique/i.test(err.message || ''))) return attempt();
        throw err;
      });
    }
    return attempt();
  }

  function joinSpace(code) {
    return api('kl_spaces?code=eq.' + encodeURIComponent(code) + '&select=id,code,name').then(function (rows) {
      if (!rows || !rows.length) throw new Error('共享码不存在，让对方确认一下');
      setSpace({ id: rows[0].id, code: rows[0].code, name: rows[0].name });
      return upsertMember();
    }).then(function () {
      startPoll();
      return syncNow();
    });
  }

  function showSpace() {
    closePanel();
    panelMask = openMask(
      '<div class="sheet" style="max-height:90vh;overflow:auto">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<b style="font-size:17px">' + esc((space && space.name) || '共享空间') + '</b>' +
          '<button class="icon-btn" data-close="1">✕</button>' +
        '</div>' +
        '<div id="s-body" style="margin-top:10px"><p class="hint">加载中…</p></div>' +
      '</div>'
    );
    refreshPanel();
  }

  function refreshPanel() {
    if (!panelMask) return;
    Promise.all([loadMembers(), loadPosts()]).then(function (arr) {
      lastMembers = arr[0] || [];
      lastPosts = arr[1] || [];
      renderPanel();
    }).catch(function (err) {
      var body = document.getElementById('s-body');
      if (body) body.innerHTML = '<p class="hint">加载失败：' + esc(err.message || '未知错误') + '</p>';
    });
  }

  function renderPanel() {
    if (!panelMask) return;
    var body = document.getElementById('s-body');
    if (!body || !space) return;
    var me = memberId;
    var members = lastMembers || [];
    var rows = members.map(function (m) {
      var isMe = m.member_id === me;
      return '<div class="me-row" data-name="' + esc((m.name || '').toLowerCase()) + '">' +
        '<span>' + (isMe ? '我' : esc(m.name || '学习者')) + (isMe ? '（' + esc(m.name || '本机') + '）' : '') +
        ' <span class="hint">' + timeText(m.updated_at) + '</span></span>' +
        '<span class="v">' + memberSummary(m) +
          '<br><button class="btn btn-sm btn-line" data-record="' + esc(m.member_id) + '">完整记录</button>' +
        '</span></div>';
    }).join('') || '<p class="hint">还没有成员，刷新一下试试。</p>';

    var posts = (lastPosts || []).slice().reverse().map(function (p) {
      var isMe = p.member_id === me;
      return '<div class="kv" style="border-bottom:1px solid var(--line);padding:8px 0">' +
        '<b>' + (isMe ? '我' : esc(p.name || '学习者')) + '</b> ' +
        '<span class="hint">' + timeText(p.created_at) + '</span><br>' + esc(p.body) + '</div>';
    }).join('') || '<p class="hint">还没有留言，发一条打卡吧。</p>';

    body.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<span class="tag">' + esc(space.code) + '</span>' +
        '<button class="btn btn-sm btn-line" id="s-copy">复制共享码</button>' +
        '<button class="btn btn-sm btn-line" id="s-refresh">刷新</button>' +
      '</div>' +
      '<p class="hint" style="margin-top:6px">把 <b>' + esc(space.code) + '</b> 发给朋友，让 TA 在「我的 → 共享空间」输入即可加入。不同 Wi-Fi、手机电脑都能用。</p>' +
      '<div class="section-title" style="margin-top:14px"><h2>查找成员</h2></div>' +
      '<div class="row"><input id="s-search" placeholder="输入昵称筛选，例如 小明" /><button class="btn btn-line btn-sm" id="s-search-btn" style="flex:0 0 64px">查找</button></div>' +
      '<div id="s-members" style="margin-top:8px">' + rows + '</div>' +
      '<div class="section-title" style="margin-top:14px"><h2>成员进度</h2></div>' +
      '<p class="hint">完整学习记录通过 HTTPS 同步到你的 Supabase 免费库：卡片、复习历史、生词本、阅读/TOPIK 记录都在。点成员后面的「完整记录」可以查看或导出。</p>' +
      '<div class="section-title" style="margin-top:14px"><h2>打卡留言</h2></div>' +
      '<div id="s-posts">' + posts + '</div>' +
      '<div class="row" style="margin-top:8px"><input id="s-text" placeholder="今天背了多少？说一句" maxlength="300" /><button class="btn btn-primary btn-sm" id="s-send" style="flex:0 0 64px">发送</button></div>' +
      '<div class="grid2" style="margin-top:14px">' +
        '<button class="btn btn-line btn-sm" id="s-sync">同步我的进度</button>' +
        '<button class="btn btn-ghost btn-sm" id="s-leave">退出空间</button>' +
      '</div>' +
      '<p class="hint" style="text-align:center;margin:12px 0 0">共享码只在你们两个人之间使用，不要把空间码公开到群里。</p>';

    document.getElementById('s-copy').onclick = function () {
      var code = space.code;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(function () { toast('已复制：' + code); }, function () { prompt('手动复制', code); });
      } else {
        prompt('手动复制', code);
      }
    };
    document.getElementById('s-refresh').onclick = refreshPanel;
    document.getElementById('s-search-btn').onclick = function () {
      var q = String(document.getElementById('s-search').value || '').trim().toLowerCase();
      var nodes = document.querySelectorAll('#s-members .me-row');
      var shown = 0;
      Array.prototype.forEach.call(nodes, function (n) {
        var hit = !q || (n.getAttribute('data-name') || '').indexOf(q) >= 0;
        n.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      if (!shown) toast('没找到，确认对方已经加入这个共享空间');
    };
    Array.prototype.forEach.call(document.querySelectorAll('#s-members [data-record]'), function (b) {
      b.onclick = function () { showMemberRecord(b.getAttribute('data-record')); };
    });
    document.getElementById('s-sync').onclick = function () {
      toast('正在同步…');
      syncNow().then(function () { toast('已同步'); refreshPanel(); });
    };
    document.getElementById('s-leave').onclick = function () {
      if (!confirm('退出后本机进度还在，只是不再共享。确定？')) return;
      setSpace(null);
      clearInterval(pollTimer); pollTimer = null;
      closePanel();
      renderCard();
      toast('已退出共享空间');
    };
    document.getElementById('s-send').onclick = function () {
      var t = String(document.getElementById('s-text').value || '').trim();
      if (!t) return toast('写点什么再发');
      postMessage(t).then(function () {
        document.getElementById('s-text').value = '';
        refreshPanel();
      }).catch(function (err) { toast('发送失败：' + (err.message || '未知错误')); });
    };
  }

  function gradeText(g) {
    return { forgot: '忘了', fuzzy: '有点模糊', good: '记住了' }[g] || '复习';
  }

  function showMemberRecord(id) {
    if (!panelMask) return;
    var body = document.getElementById('s-body');
    if (!body) return;
    body.innerHTML = '<p class="hint">正在加载完整记录…</p>';
    loadMemberDetail(id).then(function (m) {
      if (!m) { body.innerHTML = '<p class="hint">没有找到这条记录。</p>'; return; }
      renderRecordView(m);
    }).catch(function (err) {
      body.innerHTML = '<p class="hint">加载失败：' + esc(err.message || '未知错误') + '</p>';
    });
  }

  function renderRecordView(m) {
    var body = document.getElementById('s-body');
    if (!body) return;
    var p = m.progress || {};
    var cards = p.cards || {};
    var custom = p.custom || [];
    var history = (p.history || []).slice().sort(function (a, b) { return (b.t || 0) - (a.t || 0); });
    var isMe = m.member_id === memberId;
    var customRows = custom.slice(0, 100).map(function (w) {
      return '<div class="kv" style="border-bottom:1px solid var(--line);padding:7px 0">' +
        '<b>' + esc(w.ko || '') + '</b>' + esc(w.zh || '') +
        (w.pos ? ' <span class="hint">' + esc(w.pos) + '</span>' : '') + '</div>';
    }).join('') || '<p class="hint">生词本还是空的。</p>';
    var historyRows = history.slice(0, 30).map(function (h) {
      var info = (window.KLApp && KLApp.describeItem) ? KLApp.describeItem(h.id) : { ko: h.id, type: '记录' };
      return '<div class="kv" style="border-bottom:1px solid var(--line);padding:7px 0">' +
        '<b>' + esc(info.ko || '') + '</b>' + esc(info.type || '') +
        ' · ' + esc(gradeText(h.g)) +
        ' <span class="hint">' + timeText(new Date(h.t || 0).toISOString()) + '</span></div>';
    }).join('') || '<p class="hint">还没有复习历史。</p>';

    body.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px">' +
        '<button class="btn btn-sm btn-line" id="s-rec-back">← 返回</button>' +
        '<b style="font-size:16px;flex:1">' + (isMe ? '我的完整记录' : esc(m.name || '对方') + ' 的完整记录') + '</b>' +
        '<span class="hint">' + timeText(m.updated_at) + '</span>' +
      '</div>' +
      '<div class="grid3" style="margin-top:12px">' +
        '<div class="stat"><b>' + Object.keys(cards).length + '</b><span>在学</span></div>' +
        '<div class="stat"><b>' + (m.reviews || history.length) + '</b><span>累计复习</span></div>' +
        '<div class="stat"><b>' + (m.streak || 0) + '</b><span>连续天数</span></div>' +
      '</div>' +
      '<div class="section-title" style="margin-top:14px"><h2>生词本（' + custom.length + ' 条）</h2></div>' +
      customRows +
      (custom.length > 100 ? '<p class="hint">只显示前 100 条，导出 JSON 可查看全部。</p>' : '') +
      '<div class="section-title" style="margin-top:14px"><h2>最近复习</h2></div>' +
      historyRows +
      (history.length > 30 ? '<p class="hint">只显示最近 30 条，导出 JSON 可查看全部历史。</p>' : '') +
      '<div class="grid2" style="margin-top:16px">' +
        '<button class="btn btn-line btn-sm" id="s-rec-export">导出完整 JSON</button>' +
        (isMe ? '<button class="btn btn-line btn-sm" id="s-rec-restore">从云端恢复</button>' :
          '<button class="btn btn-line btn-sm" id="s-rec-words">导入 TA 的生词本</button>') +
      '</div>' +
      '<p class="hint" style="margin-top:8px">' + (isMe ? '恢复会用云端记录合并本机记录，不会删除本机多出来的卡片。' : '导入只把对方的生词本加入你的复习，不会覆盖你的学习记录。') + '</p>';

    document.getElementById('s-rec-back').onclick = renderPanel;
    document.getElementById('s-rec-export').onclick = function () { exportRecord(m); };
    if (isMe) {
      document.getElementById('s-rec-restore').onclick = function () {
        if (!confirm('用云端记录合并本机记录？本机已有的卡片会保留。')) return;
        var local = state() && state().progress;
        var merged = (window.KLApp && KLApp.mergeProgress) ? KLApp.mergeProgress(local, p) : p;
        if (window.KLApp && KLApp.getState) {
          KLApp.getState().progress = merged;
          KLApp.saveProgress();
          KLApp.renderAll();
        }
        toast('已从云端恢复完整记录');
        renderRecordView(Object.assign({}, m, { progress: merged }));
      };
    } else {
      document.getElementById('s-rec-words').onclick = function () {
        if (!window.KLApp || !KLApp.importCustomWords) return toast('网页主体还没加载好');
        var n = KLApp.importCustomWords(custom);
        toast(n ? '已把 ' + n + ' 个生词加入你的复习' : '这些词已经在你的生词本里了');
      };
    }
  }

  function exportRecord(m) {
    var payload = {
      app: 'korean-learn',
      version: 2,
      exportedAt: new Date().toISOString(),
      space: space ? { code: space.code, name: space.name } : null,
      member: { id: m.member_id, name: m.name || '' },
      progress: m.progress || {}
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'korean-learn-' + (m.name || 'record') + '-' + todayStamp() + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function todayStamp() {
    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function startPoll() {
    clearInterval(pollTimer);
    if (!space || !configReady()) return;
    pollTimer = setInterval(function () {
      if (document.hidden) return;
      loadMembers().then(function (rows) {
        lastMembers = rows || [];
        renderCard();
        if (panelMask) {
          loadPosts().then(function (posts) {
            lastPosts = posts || [];
            renderPanel();
          }).catch(function () {});
        }
      }).catch(function (err) {
        lastError = err.message || '';
        renderCard();
      });
    }, 20000);
  }

  function appReady() {
    renderCard();
    if (!space || !configReady()) return;
    syncNow();
    startPoll();
  }

  window.KLSync = {
    renderCard: renderCard,
    openPanel: openPanel,
    appReady: appReady,
    queueSync: queueSync,
    syncNow: syncNow,
    config: function () { return { url: cfg.url, key: cfg.key }; },
    status: function () { return { space: space, memberId: memberId, members: lastMembers.length, error: lastError }; }
  };
})();
