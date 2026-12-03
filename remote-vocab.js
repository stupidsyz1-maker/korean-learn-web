/* 远程官方词库：每次打开从 GitHub 拉最新 JSON，更新词库不用改 HTML/JS */
(function () {
  var D = window.KOREAN_DATA;
  if (!D || location.protocol === 'file:') return;

  var RAW = 'https://raw.githubusercontent.com/stupidsyz1-maker/korean-learn-web/main/vocabulary-official.json';

  function apply(raw) {
    if (!Array.isArray(raw) || !raw.length) return false;
    var OUT = raw.map(function (v, i) {
      var o = Object.assign({}, v);
      o.id = o.id || ('ot' + String(i + 1).padStart(4, '0'));
      o.kind = 'official';
      o.needsZh = !o.zh || o.status !== '可用';
      return o;
    });
    D.vocabulary = (D.vocabulary || []).filter(function (v) { return v.kind !== 'official'; }).concat(OUT);
    D.officialTopik = OUT;
    D.meta.counts.vocabulary = D.vocabulary.length;
    D.meta.lessons = ['TOPIK 官方·초급', 'TOPIK 官方·중급'].concat((D.meta.lessons || []).filter(function (l) { return l.indexOf('TOPIK 官方') !== 0; }));
    D.meta.officialCounts = {
      '초급': OUT.filter(function (x) { return x.lesson === 'TOPIK 官方·초급'; }).length,
      '중급': OUT.filter(function (x) { return x.lesson === 'TOPIK 官方·중급'; }).length,
      studyable: OUT.filter(function (x) { return !x.needsZh; }).length
    };
    D.meta.vocabRemote = { at: Date.now(), count: OUT.length, source: 'GitHub' };
    try {
      window.dispatchEvent(new CustomEvent('kl-vocab-updated', { detail: { count: OUT.length } }));
    } catch (e) {}
    return true;
  }

  fetch(RAW + '?t=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (raw) { if (raw) apply(raw); })
    .catch(function () { /* 离线或网络失败时用内置词库 */ });
})();
