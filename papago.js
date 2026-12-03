/* 发音 + Papago 词典校验客户端
 * Papago 官方接口：POST https://openapi.naver.com/v1/papago/n2mt
 * 头：X-Naver-Client-Id / X-Naver-Client-Secret
 * 参数：source=ko, target=zh-CN, text=...
 * 浏览器直接调用会被 CORS 拦截，所以统一走本项目 server 的 /api/papago/translate 代理。
 */
window.KL = window.KL || {};

KL.config = (function () {
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem('kl:config') || '{}'); } catch (e) {}
  var sameOrigin = location.protocol === 'http:' || location.protocol === 'https:';
  return {
    apiBase: saved.apiBase || (sameOrigin ? '' : 'http://localhost:8787'),
    serverOnline: false,
    papagoOnline: false,
    dict: { stdict: false, krdict: false, opendict: false }
  };
})();

KL.saveConfig = function (patch) {
  var cur = JSON.parse(localStorage.getItem('kl:config') || '{}');
  Object.keys(patch).forEach(function (k) { cur[k] = patch[k]; });
  localStorage.setItem('kl:config', JSON.stringify(cur));
  if (patch.apiBase !== undefined) KL.config.apiBase = patch.apiBase;
};

/* ---------------- 朗读（浏览器自带 TTS，离线可用） ---------------- */
var _voice = null;
function pickVoice() {
  if (!window.speechSynthesis) return null;
  var vs = window.speechSynthesis.getVoices() || [];
  var ko = vs.filter(function (v) { return /ko(-|_)KR|Korean/i.test(v.lang + ' ' + v.name); });
  return ko[0] || null;
}
if (window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = function () { _voice = pickVoice(); };
}

KL.speak = function (text) {
  if (!window.speechSynthesis) { KL.toast && KL.toast('当前浏览器不支持发音'); return; }
  try {
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    u.rate = 0.92;
    var v = _voice || pickVoice();
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) {
    KL.toast && KL.toast('发音失败：' + e.message);
  }
};

/* ---------------- 服务端探测 ---------------- */
KL.checkServer = async function () {
  try {
    var r = await fetch(KL.config.apiBase + '/api/health', { cache: 'no-store' });
    var j = await r.json();
    KL.config.serverOnline = !!j.ok;
    KL.config.papagoOnline = !!j.papago;
    if (j.dict) KL.config.dict = j.dict;
    return j;
  } catch (e) {
    KL.config.serverOnline = false;
    KL.config.papagoOnline = false;
    return { ok: false };
  }
};

/* ---------------- 国立国语院词典（표준국어대사전 / 한국어기초사전 / 우리말샘） ---------------- */
KL.dictStatus = async function () {
  try {
    var r = await fetch(KL.config.apiBase + '/api/dict/status', { cache: 'no-store' });
    return await r.json();
  } catch (e) {
    return { ok: false, stdict: false, krdict: false, opendict: false };
  }
};

KL.dictLookup = async function (word) {
  if (!KL.config.serverOnline) await KL.checkServer();
  if (!KL.config.serverOnline) {
    var err = new Error('服务端未启动，无法查询国立国语院词典');
    err.code = 'NO_SERVER';
    throw err;
  }
  var res = await fetch(KL.config.apiBase + '/api/dict/lookup?q=' + encodeURIComponent(word), { cache: 'no-store' });
  var json = await res.json();
  if (!res.ok) {
    var e2 = new Error(json.message || '词典查询失败');
    e2.code = json.code || 'DICT_FAIL';
    throw e2;
  }
  return json;
};

KL.saveDictKeys = async function (keys) {
  var res = await fetch(KL.config.apiBase + '/api/dict/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(keys || {})
  });
  var json = await res.json();
  if (json.ok) {
    KL.config.dict = { stdict: !!json.stdict, krdict: !!json.krdict, opendict: !!json.opendict };
    if (json.papago !== undefined) KL.config.papagoOnline = !!json.papago;
  }
  return json;
};

KL.testDict = async function (word) {
  var res = await fetch(KL.config.apiBase + '/api/dict/test?q=' + encodeURIComponent(word || '나무'), { cache: 'no-store' });
  return await res.json();
};

KL.testPapago = async function () {
  var res = await fetch(KL.config.apiBase + '/api/papago/test', { cache: 'no-store' });
  return await res.json();
};

/* ---------------- 流行语动态更新 ---------------- */
KL.slangList = async function () {
  var res = await fetch(KL.config.apiBase + '/api/slang/list', { cache: 'no-store' });
  return await res.json();
};

KL.slangImport = async function (items, source) {
  var res = await fetch(KL.config.apiBase + '/api/slang/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items, source: source || '页面导入' })
  });
  return await res.json();
};

KL.slangRefresh = async function (feedUrl) {
  var res = await fetch(KL.config.apiBase + '/api/slang/refresh' + (feedUrl ? '?url=' + encodeURIComponent(feedUrl) : ''), { cache: 'no-store' });
  return await res.json();
};

/* ---------------- 学习小组 ---------------- */
KL.groupCreate = async function (uid, name, groupName) {
  var res = await fetch(KL.config.apiBase + '/api/group/create', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: uid, name: name, groupName: groupName })
  });
  return await res.json();
};
KL.groupJoin = async function (uid, name, code) {
  var res = await fetch(KL.config.apiBase + '/api/group/join', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: uid, name: name, code: code })
  });
  return await res.json();
};
KL.groupInfo = async function (code) {
  var res = await fetch(KL.config.apiBase + '/api/group/info?code=' + encodeURIComponent(code), { cache: 'no-store' });
  return await res.json();
};
KL.groupStat = async function (code, uid, cards, streak) {
  var res = await fetch(KL.config.apiBase + '/api/group/stat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code, uid: uid, cards: cards, streak: streak })
  });
  return await res.json();
};
KL.groupMine = async function (uid) {
  var res = await fetch(KL.config.apiBase + '/api/group/mine?uid=' + encodeURIComponent(uid), { cache: 'no-store' });
  return await res.json();
};
KL.groupPost = async function (code, uid, name, text) {
  var res = await fetch(KL.config.apiBase + '/api/group/post', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code, uid: uid, name: name, text: text })
  });
  return await res.json();
};
KL.groupShareDeck = async function (code, uid, name, words) {
  var res = await fetch(KL.config.apiBase + '/api/group/deck', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code, uid: uid, name: name, words: words })
  });
  return await res.json();
};

KL.cattiImport = async function (items, source) {
  var res = await fetch(KL.config.apiBase + '/api/catti/import', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items, source: source })
  });
  return res.json();
};

KL.cattiImported = async function () {
  var res = await fetch(KL.config.apiBase + '/api/catti/imported', { cache: 'no-store' });
  return res.json();
};

/* ---------------- 账号搜索 / 邀请 ---------------- */
KL.accountSet = async function (uid, name, handle, nickname) {
  var res = await fetch(KL.config.apiBase + '/api/account/set', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: uid, name: name, handle: handle, nickname: nickname })
  });
  return res.json();
};

KL.accountSearch = async function (q, uid) {
  var res = await fetch(KL.config.apiBase + '/api/account/search?q=' + encodeURIComponent(q) + '&uid=' + encodeURIComponent(uid), { cache: 'no-store' });
  return res.json();
};

KL.groupInvite = async function (code, uid, targetUid) {
  var res = await fetch(KL.config.apiBase + '/api/group/invite', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code, uid: uid, targetUid: targetUid })
  });
  return res.json();
};

KL.papagoTest = async function () {
  var res = await fetch(KL.config.apiBase + '/api/papago/test', { cache: 'no-store' });
  return res.json();
};

KL.papagoDetect = async function (text) {
  var res = await fetch(KL.config.apiBase + '/api/papago/detect', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text })
  });
  return res.json();
};

/* ---------------- TOPIK 导入 ---------------- */
KL.topikImport = async function (items, source) {
  var res = await fetch(KL.config.apiBase + '/api/topik/import', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items, source: source || '页面导入' })
  });
  return await res.json();
};
KL.topikImported = async function () {
  var res = await fetch(KL.config.apiBase + '/api/topik/imported', { cache: 'no-store' });
  return await res.json();
};

/* ---------------- Papago 翻译 / 词典校验 ---------------- */
KL.papagoTranslate = async function (text, opts) {
  opts = opts || {};
  if (!KL.config.serverOnline) await KL.checkServer();
  if (!KL.config.serverOnline) {
    var err1 = new Error('服务端未启动，无法调用 Papago');
    err1.code = 'NO_SERVER';
    throw err1;
  }
  var res = await fetch(KL.config.apiBase + '/api/papago/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text, source: opts.source || 'ko', target: opts.target || 'zh-CN' })
  });
  var json = await res.json();
  if (!res.ok || !json.ok) {
    var err = new Error(json.message || '翻译失败');
    err.code = json.code || 'PAPAGO_ERROR';
    throw err;
  }
  return json;
};

/** 校验一条词条的释义：返回 Papago 译文，供人工比对 */
KL.verifyEntry = async function (entry) {
  try {
    var r = await KL.papagoTranslate(entry.ko, { source: 'ko', target: 'zh-CN' });
    var x = await KL.papagoTranslate(entry.exKo, { source: 'ko', target: 'zh-CN' });
    return { ok: true, word: r.translatedText, example: x.translatedText };
  } catch (e) {
    return { ok: false, message: e.code === 'NO_SERVER' ? '未连接本地服务，无法调用 Papago' : e.message };
  }
};
