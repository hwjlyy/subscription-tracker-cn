// Pure date / cost logic for Subscription Tracker CN.
// Works in the browser (window.SubLogic) and in Node (module.exports).
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SubLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 86400000;

  function parseDate(str) {
    if (typeof str !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
    if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }

  function formatDate(d) {
    const p = (n) => String(n).padStart(2, '0');
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }

  function todayUTC(now) {
    const n = now ? new Date(now) : new Date();
    return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
  }

  function daysLeft(dateStr, now) {
    const d = parseDate(dateStr);
    if (!d) return null;
    return Math.round((d - todayUTC(now)) / DAY);
  }

  // Cycle length in days. monthly/yearly use average lengths for cost
  // normalisation; custom uses the user supplied day count.
  function cycleDays(sub) {
    if (sub.cycle === 'monthly') return 365.25 / 12;
    if (sub.cycle === 'yearly') return 365.25;
    const n = Number(sub.customDays);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function monthlyCost(sub) {
    const days = cycleDays(sub);
    const price = Number(sub.price);
    if (!days || !Number.isFinite(price) || price < 0) return 0;
    return (price / days) * (365.25 / 12);
  }

  function yearlyCost(sub) {
    return monthlyCost(sub) * 12;
  }

  function addMonthsClamped(d, months) {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + months;
    const targetY = y + Math.floor(m / 12);
    const targetM = ((m % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
    return new Date(Date.UTC(targetY, targetM, Math.min(d.getUTCDate(), lastDay)));
  }

  // Next renewal date after pressing "已续费": advance by one cycle,
  // and keep advancing until the date is in the future.
  function advanceRenewal(sub, now) {
    let d = parseDate(sub.nextRenewal);
    if (!d) return null;
    const today = todayUTC(now);
    let guard = 0;
    do {
      if (sub.cycle === 'monthly') d = addMonthsClamped(d, 1);
      else if (sub.cycle === 'yearly') d = addMonthsClamped(d, 12);
      else {
        const n = Number(sub.customDays);
        if (!Number.isFinite(n) || n <= 0) return null;
        d = new Date(d.getTime() + n * DAY);
      }
      guard += 1;
    } while (d <= today && guard < 1000);
    return formatDate(d);
  }

  function urgency(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days < 0) return 'overdue';
    if (days <= 3) return 'urgent';
    if (days <= 7) return 'soon';
    if (days <= 30) return 'near';
    return 'ok';
  }

  function summarize(subs, now) {
    let monthly = 0;
    let dueIn7 = 0;
    const byCategory = {};
    for (const sub of subs) {
      const mc = monthlyCost(sub);
      monthly += mc;
      const cat = (sub.category || '其他').trim() || '其他';
      byCategory[cat] = (byCategory[cat] || 0) + mc;
      const left = daysLeft(sub.nextRenewal, now);
      if (left !== null && left >= 0 && left <= 7) dueIn7 += 1;
    }
    return {
      count: subs.length,
      monthlyTotal: monthly,
      yearlyTotal: monthly * 12,
      dueIn7,
      byCategory,
    };
  }

  function sortByDaysLeft(subs, now) {
    return subs.slice().sort((a, b) => {
      const da = daysLeft(a.nextRenewal, now);
      const db = daysLeft(b.nextRenewal, now);
      if (da === null && db === null) return 0;
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    });
  }

  function validate(sub) {
    const errors = [];
    if (!sub || typeof sub !== 'object') return ['数据格式不正确'];
    if (!String(sub.name || '').trim()) errors.push('名称不能为空');
    const price = Number(sub.price);
    if (!Number.isFinite(price) || price < 0) errors.push('价格必须是非负数字');
    if (!['monthly', 'yearly', 'custom'].includes(sub.cycle)) errors.push('周期不正确');
    if (sub.cycle === 'custom' && !(Number(sub.customDays) > 0)) errors.push('自定义周期天数必须大于 0');
    if (!parseDate(sub.nextRenewal)) errors.push('下次续费日期不正确');
    return errors;
  }

  return {
    parseDate, formatDate, daysLeft, cycleDays, monthlyCost, yearlyCost,
    advanceRenewal, urgency, summarize, sortByDaysLeft, validate,
  };
});
