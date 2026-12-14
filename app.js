'use strict';
(function () {
  const L = window.SubLogic;
  const KEY = 'subscription-tracker-cn:v1';
  const $ = (id) => document.getElementById(id);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  const money = (n) => '¥' + n.toFixed(2).replace(/\.00$/, '');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function sampleData() {
    const inDays = (n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      const p = (x) => String(x).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    };
    return [
      { id: uid(), name: '视频会员示例', price: 15, cycle: 'monthly', customDays: null, nextRenewal: inDays(3), category: '视频', autoRenew: true, note: '示例数据，可删除' },
      { id: uid(), name: '音乐会员示例', price: 88, cycle: 'yearly', customDays: null, nextRenewal: inDays(45), category: '音乐', autoRenew: true, note: '示例数据，可删除' },
      { id: uid(), name: '云盘示例', price: 30, cycle: 'custom', customDays: 90, nextRenewal: inDays(12), category: '云盘', autoRenew: false, note: '示例数据，可删除' },
    ];
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw === null) return sampleData();
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  let subs = load();
  let editingId = null;

  function save() { localStorage.setItem(KEY, JSON.stringify(subs)); }

  function cycleLabel(s) {
    if (s.cycle === 'monthly') return '每月';
    if (s.cycle === 'yearly') return '每年';
    return '每 ' + s.customDays + ' 天';
  }

  function daysLabel(days) {
    if (days === null) return '日期无效';
    if (days < 0) return '已过期 ' + (-days) + ' 天';
    if (days === 0) return '今天到期';
    if (days === 1) return '明天到期';
    return '还剩 ' + days + ' 天';
  }

  function visible() {
    const q = $('search').value.trim().toLowerCase();
    const f = $('filter').value;
    return L.sortByDaysLeft(subs).filter((s) => {
      if (q && !(s.name + ' ' + s.category + ' ' + s.note).toLowerCase().includes(q)) return false;
      const days = L.daysLeft(s.nextRenewal);
      if (f === 'due7' && !(days !== null && days >= 0 && days <= 7)) return false;
      if (f === 'auto' && !s.autoRenew) return false;
      if (f === 'manual' && s.autoRenew) return false;
      return true;
    });
  }

  function render() {
    const sum = L.summarize(subs);
    $('cards').innerHTML = [
      ['本月支出（折算）', money(sum.monthlyTotal), ''],
      ['年支出（折算）', money(sum.yearlyTotal), ''],
      ['订阅数量', String(sum.count), ''],
      ['7 天内到期', String(sum.dueIn7), sum.dueIn7 ? 'warn' : ''],
    ].map(([label, value, cls]) =>
      '<div class="stat ' + cls + '"><b>' + esc(value) + '</b><span>' + esc(label) + '</span></div>'
    ).join('');

    const list = visible();
    $('empty').hidden = list.length > 0;
    $('list').innerHTML = list.map((s) => {
      const days = L.daysLeft(s.nextRenewal);
      const urg = L.urgency(days);
      return '<article class="sub-item ' + urg + '">' +
        '<div class="grow"><span class="name">' + esc(s.name) + '</span>' +
        '<span class="badge' + (s.autoRenew ? '' : ' manual') + '">' + (s.autoRenew ? '自动续费' : '手动续费') + '</span>' +
        '<div class="meta">' + esc(s.category || '其他') + ' · ' + money(Number(s.price) || 0) + ' / ' + esc(cycleLabel(s)) +
        ' · 折合每月 ' + money(L.monthlyCost(s)) + ' · 下次续费 ' + esc(s.nextRenewal) +
        (s.note ? ' · ' + esc(s.note) : '') + '</div></div>' +
        '<div class="days ' + urg + '">' + esc(daysLabel(days)) + '</div>' +
        '<div class="actions">' +
        '<button type="button" data-act="renew" data-id="' + esc(s.id) + '">已续费</button>' +
        '<button type="button" data-act="edit" data-id="' + esc(s.id) + '">编辑</button>' +
        '<button type="button" data-act="del" data-id="' + esc(s.id) + '">删除</button>' +
        '</div></article>';
    }).join('');

    const cats = Object.entries(sum.byCategory).sort((a, b) => b[1] - a[1]);
    const max = cats.length ? cats[0][1] : 0;
    $('chart').innerHTML = cats.length ? cats.map(([cat, val]) =>
      '<div class="bar-row"><span>' + esc(cat) + '</span>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + (max ? Math.max(3, val / max * 100) : 0) + '%"></div></div>' +
      '<span>' + money(val) + ' / 月</span></div>'
    ).join('') : '<p class="hint">暂无数据。</p>';
  }

  function openDialog(sub) {
    editingId = sub ? sub.id : null;
    $('dialogTitle').textContent = sub ? '编辑订阅' : '添加订阅';
    $('fName').value = sub ? sub.name : '';
    $('fPrice').value = sub ? sub.price : '';
    $('fCycle').value = sub ? sub.cycle : 'monthly';
    $('fCustomDays').value = sub && sub.customDays ? sub.customDays : '';
    $('fDate').value = sub ? sub.nextRenewal : '';
    $('fCategory').value = sub ? sub.category : '';
    $('fAuto').checked = sub ? !!sub.autoRenew : true;
    $('fNote').value = sub ? sub.note : '';
    $('formError').textContent = '';
    syncCustomDays();
    $('editDialog').showModal();
  }

  function syncCustomDays() {
    $('customDaysWrap').hidden = $('fCycle').value !== 'custom';
  }

  $('addBtn').addEventListener('click', () => openDialog(null));
  $('cancelBtn').addEventListener('click', () => $('editDialog').close());
  $('fCycle').addEventListener('change', syncCustomDays);
  $('search').addEventListener('input', render);
  $('filter').addEventListener('change', render);

  $('editForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const sub = {
      id: editingId || uid(),
      name: $('fName').value.trim(),
      price: Number($('fPrice').value),
      cycle: $('fCycle').value,
      customDays: $('fCycle').value === 'custom' ? Number($('fCustomDays').value) : null,
      nextRenewal: $('fDate').value,
      category: $('fCategory').value.trim() || '其他',
      autoRenew: $('fAuto').checked,
      note: $('fNote').value.trim(),
    };
    const errors = L.validate(sub);
    if (errors.length) { $('formError').textContent = errors.join('；'); return; }
    if (editingId) subs = subs.map((s) => (s.id === editingId ? sub : s));
    else subs.push(sub);
    save(); render();
    $('editDialog').close();
  });

  $('list').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const sub = subs.find((s) => s.id === btn.dataset.id);
    if (!sub) return;
    if (btn.dataset.act === 'edit') openDialog(sub);
    else if (btn.dataset.act === 'del') {
      if (confirm('删除「' + sub.name + '」？')) {
        subs = subs.filter((s) => s.id !== sub.id);
        save(); render();
      }
    } else if (btn.dataset.act === 'renew') {
      const next = L.advanceRenewal(sub);
      if (next) { sub.nextRenewal = next; save(); render(); }
    }
  });

  $('exportBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(subs, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'subscriptions.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const arr = JSON.parse(await file.text());
      if (!Array.isArray(arr)) throw new Error('bad');
      const clean = arr.filter((s) => s && L.validate(s).length === 0)
        .map((s) => ({ ...s, id: String(s.id || uid()) }));
      if (!clean.length) { alert('导入文件里没有有效订阅。'); return; }
      if (!confirm('导入 ' + clean.length + ' 条订阅并替换现有数据？')) return;
      subs = clean; save(); render();
    } catch { alert('导入失败：文件不是有效的 JSON。'); }
  });

  $('sampleBtn').addEventListener('click', () => {
    if (!confirm('载入示例数据并替换现有数据？')) return;
    subs = sampleData(); save(); render();
  });

  $('clearBtn').addEventListener('click', () => {
    if (!confirm('清空全部订阅？此操作不可恢复，建议先导出备份。')) return;
    subs = []; save(); render();
  });

  save();
  render();
})();
