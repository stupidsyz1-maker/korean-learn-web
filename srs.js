/* 共享 SRS 间隔重复算法（Web 与小程序共用同一份实现，保证两端复习节奏一致）
 * 算法：SM-2 变体 —— 首次 1 天、第二 3 天、第三 7 天，之后按难度系数(EF)倍增；
 * 遗忘(lapse)则回到 1 天并降低 EF，对应艾宾浩斯遗忘曲线的再学习。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SRS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DAY = 24 * 60 * 60 * 1000;
  var QUALITY = { forgot: 1, fuzzy: 3, good: 4, easy: 5 };

  function newCard(now) {
    now = now || Date.now();
    return { ef: 2.5, interval: 0, reps: 0, lapses: 0, due: now, last: 0, state: 'new' };
  }

  function review(card, grade, now) {
    now = now || Date.now();
    var c = {
      ef: card && card.ef ? card.ef : 2.5,
      interval: card && card.interval ? card.interval : 0,
      reps: card && card.reps ? card.reps : 0,
      lapses: card && card.lapses ? card.lapses : 0,
      due: card && card.due ? card.due : now,
      last: card && card.last ? card.last : 0,
      state: card && card.state ? card.state : 'new'
    };
    var q = QUALITY[grade] || 4;

    if (q < 3) {
      c.lapses += 1;
      c.reps = 0;
      c.interval = 1;
      c.state = 'relearn';
    } else {
      if (c.reps === 0) c.interval = 1;
      else if (c.reps === 1) c.interval = 3;
      else if (c.reps === 2) c.interval = 7;
      else c.interval = Math.round(c.interval * c.ef);
      if (grade === 'easy' && c.reps === 0) c.interval = 4;
      c.reps += 1;
      c.state = c.reps >= 5 ? 'mastered' : 'learning';
    }

    c.ef = c.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    if (c.ef < 1.3) c.ef = 1.3;
    if (c.ef > 3.0) c.ef = 3.0;
    c.last = now;
    c.due = now + c.interval * DAY;
    return c;
  }

  function isDue(card, now) {
    return !card || !card.due || card.due <= (now || Date.now());
  }

  function dueList(cards, now) {
    now = now || Date.now();
    var out = [];
    Object.keys(cards || {}).forEach(function (id) {
      var card = cards[id];
      if (card && card.due && card.due <= now) out.push({ id: id, card: card });
    });
    out.sort(function (a, b) { return a.card.due - b.card.due; });
    return out;
  }

  /** 未来 days 天每天到期数量（含今天 index 0） */
  function forecast(cards, days, now) {
    now = now || Date.now();
    var arr = new Array(days || 7).fill(0);
    var end = now + (days || 7) * DAY;
    Object.keys(cards || {}).forEach(function (id) {
      var d = cards[id] && cards[id].due;
      if (!d) return;
      if (d <= now) { arr[0] += 1; return; }
      var idx = Math.floor((d - now) / DAY);
      if (idx >= 0 && idx < arr.length) arr[idx] += 1;
    });
    if (arr[0] === 0) {
      // 把今天之后最近一批算进第一列，让图表不为空
    }
    return arr;
  }

  function stats(cards) {
    var s = { total: 0, new: 0, learning: 0, mastered: 0, relearn: 0, due: 0 };
    var now = Date.now();
    Object.keys(cards || {}).forEach(function (id) {
      var c = cards[id];
      if (!c) return;
      s.total += 1;
      if (c.state === 'mastered') s.mastered += 1;
      else if (c.state === 'relearn') s.relearn += 1;
      else s.learning += 1;
      if (c.due && c.due <= now) s.due += 1;
    });
    return s;
  }

  function intervalText(card) {
    if (!card || !card.interval) return '待学习';
    return card.interval + ' 天后复习';
  }

  return {
    DAY: DAY,
    newCard: newCard,
    review: review,
    isDue: isDue,
    dueList: dueList,
    forecast: forecast,
    stats: stats,
    intervalText: intervalText
  };
});
