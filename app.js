'use strict';

/* نموذج تجريبي لنظام إدارة مخزن تأجير المعدات — بيانات وهمية بالكامل */

const LS_KEY = 'rental-wh-demo-v1';
const DEMO_PASSWORD = 'demo1234';
const DAY = 86400000;
const ROLE_NAME = { manager: 'مدير المخزن', accountant: 'محاسب' };

let db = null;

/* ---------- helpers ---------- */
function isoDate(d) { return d.toISOString().slice(0, 10); }
function today(offset) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + (offset || 0)); return isoDate(d); }
function dmy(s) { if (!s) return '—'; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; }
function money(n) { return Number(n).toLocaleString('en-US') + ' ج.م'; }
function num(n) { return Number(n).toLocaleString('en-US'); }
function pad(n, l) { return String(n).padStart(l, '0'); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function daysBetween(a, b) { return Math.max(1, Math.round((new Date(b) - new Date(a)) / DAY)); }

/* ---------- seed (بيانات وهمية) ---------- */
function seedData() {
  const items = [
    { id: 1, code: 'ITM-001', name: 'سقالة معدنية (قطعة)', cat: 'سقالات', price: 25, total: 120, available: 85, rented: 30, damaged: 3, missing: 2 },
    { id: 2, code: 'ITM-002', name: 'خلاطة خرسانة 0.5 م³', cat: 'معدات خرسانة', price: 350, total: 12, available: 11, rented: 0, damaged: 1, missing: 0 },
    { id: 3, code: 'ITM-003', name: 'هزاز خرسانة', cat: 'معدات خرسانة', price: 120, total: 20, available: 15, rented: 4, damaged: 1, missing: 0 },
    { id: 4, code: 'ITM-004', name: 'منشار قطع حديد', cat: 'عدد كهربائية', price: 200, total: 8, available: 6, rented: 1, damaged: 0, missing: 1 },
    { id: 5, code: 'ITM-005', name: 'مولد كهرباء 5 كيلو', cat: 'معدات كهربائية', price: 400, total: 10, available: 7, rented: 2, damaged: 1, missing: 0 },
    { id: 6, code: 'ITM-006', name: 'دكاك اهتزازي', cat: 'معدات دك', price: 300, total: 6, available: 6, rented: 0, damaged: 0, missing: 0 },
    { id: 7, code: 'ITM-007', name: 'رافعة سلكية 1 طن', cat: 'روافع', price: 250, total: 5, available: 4, rented: 0, damaged: 1, missing: 0 },
    { id: 8, code: 'ITM-008', name: 'سقالة واجهات متحركة', cat: 'سقالات', price: 600, total: 4, available: 4, rented: 0, damaged: 0, missing: 0 }
  ];
  const customers = [
    { id: 1, name: 'شركة تجريبية للمقاولات', phone: '0100 000 0001' },
    { id: 2, name: 'مؤسسة تجريبية للإنشاءات', phone: '0100 000 0002' },
    { id: 3, name: 'مقاول تجريبي (بيانات وهمية)', phone: '0100 000 0003' }
  ];
  const contracts = [
    { id: 1, number: 'CN-2026-001', customerId: 1, start: today(-5), end: today(9), status: 'active',
      items: [{ itemId: 1, name: 'سقالة معدنية (قطعة)', qty: 30, price: 25 }, { itemId: 3, name: 'هزاز خرسانة', qty: 4, price: 120 }] },
    { id: 2, number: 'CN-2026-002', customerId: 2, start: today(-20), end: today(-6), status: 'closed',
      items: [{ itemId: 2, name: 'خلاطة خرسانة 0.5 م³', qty: 2, price: 350 }, { itemId: 6, name: 'دكاك اهتزازي', qty: 1, price: 300 }] },
    { id: 3, number: 'CN-2026-003', customerId: 3, start: today(-2), end: today(5), status: 'active',
      items: [{ itemId: 5, name: 'مولد كهرباء 5 كيلو', qty: 2, price: 400 }, { itemId: 4, name: 'منشار قطع حديد', qty: 1, price: 200 }] },
    { id: 4, number: 'CN-2026-004', customerId: 1, start: today(-30), end: today(-16), status: 'closed',
      items: [{ itemId: 7, name: 'رافعة سلكية 1 طن', qty: 1, price: 250 }] }
  ];
  const invoices = contracts.map((c, i) => ({
    id: i + 1, number: 'INV-2026-' + pad(i + 1, 3), contractId: c.id, issue: c.start, due: c.end
  }));
  const t = id => contractTotal(contracts.find(c => c.id === id));
  const payments = [
    { id: 1, number: 'RCPT-0001', invoiceId: 1, amount: 2000, date: today(-4), method: 'نقدي' },
    { id: 2, number: 'RCPT-0002', invoiceId: 2, amount: t(2), date: today(-18), method: 'تحويل بنكي' },
    { id: 3, number: 'RCPT-0003', invoiceId: 4, amount: t(4), date: today(-15), method: 'نقدي' }
  ];
  return { version: 1, items, customers, contracts, invoices, payments, session: null };
}

/* ---------- derived ---------- */
function contractDays(c) { return daysBetween(c.start, c.end); }
function contractSubtotal(c) { return c.items.reduce((s, l) => s + l.qty * l.price, 0); }
function contractTotal(c) { return contractSubtotal(c) * contractDays(c); }
function invoiceOf(contractId) { return db.invoices.find(i => i.contractId === contractId); }
function invoiceTotal(inv) { const c = db.contracts.find(x => x.id === inv.contractId); return c ? contractTotal(c) : 0; }
function invoicePaid(invId) { return db.payments.filter(p => p.invoiceId === invId).reduce((s, p) => s + p.amount, 0); }
function invoiceRemaining(inv) { return Math.max(0, invoiceTotal(inv) - invoicePaid(inv.id)); }
function customer(id) { return db.customers.find(c => c.id === id) || { name: '—', phone: '—' }; }
function item(id) { return db.items.find(i => i.id === id); }
function nextNumber(list, prefix, digits) {
  const max = list.reduce((m, x) => { const n = parseInt(String(x.number).split('-').pop(), 10); return isNaN(n) ? m : Math.max(m, n); }, 0);
  return prefix + pad(max + 1, digits);
}

/* ---------- storage ---------- */
function save() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch (e) { /* التخزين غير متاح */ }
}
function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { const d = JSON.parse(raw); if (d && d.version === 1) return d; }
  } catch (e) { /* التخزين غير متاح */ }
  return seedData();
}
function resetDemo() {
  if (!confirm('سيتم استرجاع البيانات التجريبية الأصلية ومسح أي تعديلات. هل تريد المتابعة؟')) return;
  db = seedData();
  db.session = { role: 'manager' };
  save(); render();
}

/* ---------- login / shell ---------- */
function loginView() {
  return `
  <div class="login-wrap">
    <div class="login-card">
      <div class="login-mark">🏗️</div>
      <h1>نظام إدارة مخزن تأجير المعدات</h1>
      <p class="login-sub">نسخة تجريبية للعرض — كل البيانات وهمية</p>
      <div class="field">
        <label for="login-role">الدور</label>
        <select id="login-role">
          <option value="manager">مدير المخزن</option>
          <option value="accountant">محاسب</option>
        </select>
      </div>
      <div class="field">
        <label for="login-pass">كلمة المرور</label>
        <input id="login-pass" type="password" placeholder="أدخل كلمة المرور" onkeydown="if(event.key==='Enter')doLogin()">
      </div>
      <div class="hint">كلمة المرور التجريبية: <b>demo1234</b></div>
      <div class="form-error" id="login-err"></div>
      <button class="btn btn-block" onclick="doLogin()">دخول</button>
      <div class="login-roles">
        <b>مدير المخزن:</b> إدارة المخزون والأصناف وحالات القطع، العقود، الفواتير، التحصيل.<br>
        <b>محاسب:</b> العقود والفواتير والإيصالات والتحصيل، ومشاهدة المخزون بدون تعديل.
      </div>
    </div>
  </div>`;
}

function doLogin() {
  const role = document.getElementById('login-role').value;
  const pass = document.getElementById('login-pass').value;
  if (pass !== DEMO_PASSWORD) {
    document.getElementById('login-err').textContent = 'كلمة المرور غير صحيحة. استخدم كلمة المرور التجريبية: demo1234';
    return;
  }
  db.session = { role };
  save();
  location.hash = '#/dashboard';
  render();
}

function doLogout() {
  db.session = null; save();
  location.hash = '#/login';
  render();
}

function shell(content, route) {
  const role = db.session.role;
  const nav = [
    { key: 'dashboard', label: 'لوحة التحكم', ico: '📊' },
    { key: 'inventory', label: 'المخزون', ico: '📦' },
    { key: 'contracts', label: 'عقود الإيجار', ico: '📄' },
    { key: 'collections', label: 'التحصيل والمديونيات', ico: '💰' }
  ];
  const navHtml = nav.map(n => `<a class="navlink ${route === n.key ? 'active' : ''}" href="#/${n.key}"><span class="ico">${n.ico}</span>${n.label}</a>`).join('');
  return `
  <div class="ribbon">نسخة تجريبية — بيانات وهمية للعرض فقط، وليست بيانات عميل حقيقي</div>
  <header class="topbar">
    <div class="brand">
      <span class="mark">🏗️</span>
      <div>مخزن المعدات<small>نظام إدارة تأجير المعدات — عرض تجريبي</small></div>
    </div>
    <div class="userbox">
      <div class="who"><b>مستخدم تجريبي</b><span>${ROLE_NAME[role]}</span></div>
      <div class="avatar">${role === 'manager' ? 'م' : 'ح'}</div>
      <button class="logout" onclick="doLogout()">خروج</button>
    </div>
  </header>
  <div class="layout">
    <aside class="sidebar">
      ${navHtml}
      <div class="side-foot">
        نموذج تجريبي للعرض<br>البيانات محفوظة داخل المتصفح فقط
        <div style="margin-top:10px"><a href="#" onclick="resetDemo();return false;" style="color:#8fb0c7">إعادة تعيين البيانات</a></div>
      </div>
    </aside>
    <main class="main">${content}</main>
  </div>`;
}

/* ---------- dashboard ---------- */
function dashboardView() {
  const items = db.items;
  const units = items.reduce((s, i) => s + i.total, 0);
  const avail = items.reduce((s, i) => s + i.available, 0);
  const rented = items.reduce((s, i) => s + i.rented, 0);
  const damaged = items.reduce((s, i) => s + i.damaged, 0);
  const missing = items.reduce((s, i) => s + i.missing, 0);
  const active = db.contracts.filter(c => c.status === 'active');
  const totalInvoiced = db.invoices.reduce((s, i) => s + invoiceTotal(i), 0);
  const collected = db.payments.reduce((s, p) => s + p.amount, 0);
  const outstanding = db.invoices.reduce((s, i) => s + invoiceRemaining(i), 0);
  const pct = n => units ? (n / units * 100).toFixed(1) : '0';

  const soon = active.slice().sort((a, b) => a.end.localeCompare(b.end)).slice(0, 4);
  const soonRows = soon.length ? soon.map(c => `
      <tr>
        <td><a href="#/contract/${c.id}">${c.number}</a></td>
        <td>${esc(customer(c.customerId).name)}</td>
        <td class="mono">${dmy(c.end)}</td>
        <td class="mono">${contractDays(c) > 0 ? Math.max(0, Math.round((new Date(c.end) - new Date(today())) / DAY)) + ' يوم' : '—'}</td>
        <td class="mono">${money(contractTotal(c))}</td>
      </tr>`).join('') : `<tr><td colspan="5" class="empty">لا توجد عقود نشطة</td></tr>`;

  const recent = db.invoices.slice().sort((a, b) => b.id - a.id).slice(0, 4);
  const recentRows = recent.map(inv => {
    const rem = invoiceRemaining(inv);
    return `<tr>
      <td><a href="#/invoice/${inv.id}">${inv.number}</a></td>
      <td>${esc(customer(db.contracts.find(c => c.id === inv.contractId).customerId).name)}</td>
      <td class="mono">${money(invoiceTotal(inv))}</td>
      <td>${rem === 0 ? '<span class="badge b-green">مسددة</span>' : (invoicePaid(inv.id) > 0 ? '<span class="badge b-orange">سداد جزئي</span>' : '<span class="badge b-red">غير مسددة</span>')}</td>
    </tr>`;
  }).join('');

  return `
  <div class="page-head">
    <div><h2>لوحة التحكم</h2><p>ملخص المخزون والعقود والتحصيل — بيانات تجريبية</p></div>
    <div class="head-actions">
      <a class="btn btn-accent" href="#/contracts/new">عقد إيجار جديد</a>
    </div>
  </div>

  <div class="cards">
    <div class="kpi"><div class="k-label">الأصناف المسجلة</div><div class="k-value num">${num(items.length)}</div><div class="k-sub">إجمالي القطع ${num(units)}</div></div>
    <div class="kpi green"><div class="k-label">قطع متاحة</div><div class="k-value num">${num(avail)}</div><div class="k-sub">${pct(avail)}% من المخزون</div></div>
    <div class="kpi blue"><div class="k-label">قطع مؤجرة</div><div class="k-value num">${num(rented)}</div><div class="k-sub">${active.length} عقد نشط</div></div>
    <div class="kpi red"><div class="k-label">تالفة / مفقودة</div><div class="k-value num">${num(damaged + missing)}</div><div class="k-sub">تالف ${num(damaged)} · مفقود ${num(missing)}</div></div>
  </div>

  <div class="cards">
    <div class="kpi"><div class="k-label">إجمالي قيمة العقود</div><div class="k-value num">${money(totalInvoiced)}</div><div class="k-sub">${db.contracts.length} عقد</div></div>
    <div class="kpi green"><div class="k-label">المحصّل</div><div class="k-value num">${money(collected)}</div><div class="k-sub">${db.payments.length} إيصال</div></div>
    <div class="kpi red"><div class="k-label">متبقي للتحصيل</div><div class="k-value num">${money(outstanding)}</div><div class="k-sub">على ${db.invoices.filter(i => invoiceRemaining(i) > 0).length} فاتورة</div></div>
  </div>

  <div class="panel">
    <div class="panel-head"><h3>حالة المخزون</h3><span class="muted">إجمالي ${num(units)} قطعة</span></div>
    <div class="panel-body">
      <div class="stackbar">
        <span style="width:${pct(avail)}%;background:#2f9e6e"></span>
        <span style="width:${pct(rented)}%;background:#3b7fa6"></span>
        <span style="width:${pct(damaged)}%;background:#c2622f"></span>
        <span style="width:${pct(missing)}%;background:#a8392c"></span>
      </div>
      <div class="legend">
        <span><i style="background:#2f9e6e"></i>متاح ${num(avail)}</span>
        <span><i style="background:#3b7fa6"></i>مؤجر ${num(rented)}</span>
        <span><i style="background:#c2622f"></i>تالف ${num(damaged)}</span>
        <span><i style="background:#a8392c"></i>مفقود ${num(missing)}</span>
      </div>
    </div>
  </div>

  <div class="grid-2">
    <div class="panel">
      <div class="panel-head"><h3>عقود نشطة</h3><a href="#/contracts" class="muted">كل العقود</a></div>
      <table class="tbl"><thead><tr><th>العقد</th><th>العميل</th><th>ينتهي</th><th>أيام متبقية</th><th>القيمة</th></tr></thead><tbody>${soonRows}</tbody></table>
    </div>
    <div class="panel">
      <div class="panel-head"><h3>أحدث الفواتير</h3><a href="#/collections" class="muted">التحصيل</a></div>
      <table class="tbl"><thead><tr><th>الفاتورة</th><th>العميل</th><th>القيمة</th><th>الحالة</th></tr></thead><tbody>${recentRows}</tbody></table>
    </div>
  </div>`;
}

/* ---------- modal ---------- */
function showModal(html) {
  document.getElementById('modal-root').innerHTML =
    `<div class="modal-back" onclick="if(event.target===this)closeModal()"><div class="modal">${html}</div></div>`;
}
function closeModal() { document.getElementById('modal-root').innerHTML = ''; }

/* ---------- inventory ---------- */
function inventoryView() {
  const isManager = db.session.role === 'manager';
  const rows = db.items.map(it => `
    <tr data-search="${esc((it.code + ' ' + it.name + ' ' + it.cat).toLowerCase())}">
      <td class="mono">${it.code}</td>
      <td><b>${esc(it.name)}</b><div style="font-size:12px;color:var(--muted)">${esc(it.cat)}</div></td>
      <td class="mono">${num(it.total)}</td>
      <td class="mono" style="color:var(--green);font-weight:600">${num(it.available)}</td>
      <td class="mono" style="color:var(--blue);font-weight:600">${num(it.rented)}</td>
      <td class="mono" style="color:var(--orange)">${num(it.damaged)}</td>
      <td class="mono" style="color:var(--red)">${num(it.missing)}</td>
      <td class="mono">${money(it.price)}</td>
      <td class="no-print">${isManager
        ? `<button class="btn btn-ghost btn-sm" onclick="openStatesModal(${it.id})">تعديل الحالات</button>`
        : '<span class="badge b-grey">عرض فقط</span>'}</td>
    </tr>`).join('');

  return `
  <div class="page-head">
    <div><h2>المخزون</h2><p>مخزن واحد — كتالوج الأصناف وحالات كل صنف</p></div>
    <div class="head-actions">
      ${isManager ? '<button class="btn" onclick="openItemModal()">+ صنف جديد</button>' : ''}
    </div>
  </div>
  ${isManager ? '' : '<div class="note">دور المحاسب يطّلع على المخزون بدون تعديل الكميات أو الحالات.</div>'}
  <div class="panel">
    <div class="toolbar no-print">
      <input type="search" id="inv-search" placeholder="بحث بالكود أو اسم الصنف" oninput="filterInventory(this.value)">
      <span class="spacer"></span>
      <span class="muted" style="font-size:12.5px;color:var(--muted)">${db.items.length} صنف</span>
    </div>
    <table class="tbl">
      <thead><tr>
        <th>الكود</th><th>الصنف</th><th>الإجمالي</th><th>متاح</th><th>مؤجر</th><th>تالف</th><th>مفقود</th><th>سعر اليوم</th><th class="no-print">إجراء</th>
      </tr></thead>
      <tbody id="inv-body">${rows}</tbody>
    </table>
  </div>`;
}

function filterInventory(q) {
  const term = (q || '').trim().toLowerCase();
  document.querySelectorAll('#inv-body tr').forEach(tr => {
    tr.style.display = !term || tr.dataset.search.indexOf(term) !== -1 ? '' : 'none';
  });
}

function openItemModal() {
  const nextCode = 'ITM-' + pad(db.items.reduce((m, i) => Math.max(m, parseInt(i.code.split('-')[1], 10) || 0), 0) + 1, 3);
  showModal(`
    <div class="modal-head"><h3>إضافة صنف جديد</h3><button class="modal-close" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div class="form-row">
        <div class="field"><label>الكود</label><input id="it-code" value="${nextCode}"></div>
        <div class="field"><label>القسم</label><input id="it-cat" placeholder="مثال: سقالات"></div>
      </div>
      <div class="field"><label>اسم الصنف <span class="req">*</span></label><input id="it-name" placeholder="مثال: سقالة معدنية (قطعة)"></div>
      <div class="form-row">
        <div class="field"><label>الكمية الإجمالية <span class="req">*</span></label><input id="it-total" type="number" min="1" value="1"></div>
        <div class="field"><label>سعر الإيجار لليوم (ج.م) <span class="req">*</span></label><input id="it-price" type="number" min="0" value="100"></div>
      </div>
      <div class="help">الكمية الجديدة تُسجل كـ"متاح" بالكامل عند الإضافة.</div>
      <div class="form-error" id="it-err"></div>
    </div>
    <div class="modal-foot"><button class="btn" onclick="saveItem()">حفظ الصنف</button><button class="btn btn-ghost" onclick="closeModal()">إلغاء</button></div>`);
}

function saveItem() {
  const name = document.getElementById('it-name').value.trim();
  const cat = document.getElementById('it-cat').value.trim() || 'عام';
  const code = document.getElementById('it-code').value.trim();
  const total = parseInt(document.getElementById('it-total').value, 10);
  const price = Number(document.getElementById('it-price').value);
  const err = document.getElementById('it-err');
  if (!name) { err.textContent = 'اكتب اسم الصنف.'; return; }
  if (!(total > 0)) { err.textContent = 'الكمية الإجمالية يجب أن تكون رقماً أكبر من صفر.'; return; }
  if (!(price >= 0)) { err.textContent = 'سعر الإيجار غير صحيح.'; return; }
  db.items.push({
    id: db.items.reduce((m, i) => Math.max(m, i.id), 0) + 1,
    code: code || 'ITM-???', name, cat, price, total,
    available: total, rented: 0, damaged: 0, missing: 0
  });
  save(); closeModal(); render();
}

function openStatesModal(id) {
  const it = item(id);
  showModal(`
    <div class="modal-head"><h3>تعديل حالات: ${esc(it.name)}</h3><button class="modal-close" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div class="note">مجموع الحالات الأربع يجب أن يساوي الكمية الإجمالية (${num(it.total)}).</div>
      <div class="form-row">
        <div class="field"><label>متاح</label><input id="st-available" type="number" min="0" value="${it.available}"></div>
        <div class="field"><label>مؤجر</label><input id="st-rented" type="number" min="0" value="${it.rented}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>تالف</label><input id="st-damaged" type="number" min="0" value="${it.damaged}"></div>
        <div class="field"><label>مفقود</label><input id="st-missing" type="number" min="0" value="${it.missing}"></div>
      </div>
      <div class="form-error" id="st-err"></div>
    </div>
    <div class="modal-foot"><button class="btn" onclick="saveStates(${id})">حفظ</button><button class="btn btn-ghost" onclick="closeModal()">إلغاء</button></div>`);
}

function saveStates(id) {
  const it = item(id);
  const v = k => parseInt(document.getElementById('st-' + k).value, 10) || 0;
  const s = { available: v('available'), rented: v('rented'), damaged: v('damaged'), missing: v('missing') };
  const err = document.getElementById('st-err');
  if (Object.values(s).some(n => n < 0)) { err.textContent = 'لا يمكن إدخال قيم سالبة.'; return; }
  const sum = s.available + s.rented + s.damaged + s.missing;
  if (sum !== it.total) { err.textContent = 'مجموع الحالات ' + sum + ' لا يساوي الإجمالي ' + it.total + '.'; return; }
  Object.assign(it, s);
  save(); closeModal(); render();
}

/* ---------- contracts ---------- */
function contractStatus(c) {
  if (c.status === 'closed') return '<span class="badge b-grey">مغلق — تم إرجاع المعدات</span>';
  if (c.end < today()) return '<span class="badge b-orange">منتهي — لم يُغلق</span>';
  return '<span class="badge b-blue">نشط</span>';
}

function contractsView() {
  const rows = db.contracts.slice().sort((a, b) => b.id - a.id).map(c => {
    const inv = invoiceOf(c.id);
    const rem = inv ? invoiceRemaining(inv) : 0;
    return `<tr>
      <td class="mono"><a href="#/contract/${c.id}">${c.number}</a></td>
      <td style="white-space:nowrap">${esc(customer(c.customerId).name)}<div style="font-size:12px;color:var(--muted)" class="mono">${esc(customer(c.customerId).phone)}</div></td>
      <td class="mono">${dmy(c.start)}</td>
      <td class="mono">${dmy(c.end)}</td>
      <td class="mono">${contractDays(c)} يوم</td>
      <td class="mono">${c.items.length} بند</td>
      <td class="mono">${money(contractTotal(c))}</td>
      <td>${contractStatus(c)}</td>
      <td>${rem === 0 ? '<span class="badge b-green">مسددة</span>' : '<span class="badge b-red">متبقي ' + money(rem) + '</span>'}</td>
      <td class="no-print"><a class="btn btn-ghost btn-sm" href="#/contract/${c.id}">عرض</a></td>
    </tr>`;
  }).join('');

  return `
  <div class="page-head">
    <div><h2>عقود الإيجار</h2><p>كل عقد يولّد فاتورة، والتحصيل يُسجل من صفحة الفاتورة</p></div>
    <div class="head-actions"><a class="btn btn-accent" href="#/contracts/new">+ عقد جديد</a></div>
  </div>
  <div class="panel">
    <table class="tbl">
      <thead><tr><th>رقم العقد</th><th>العميل</th><th>البداية</th><th>النهاية</th><th>المدة</th><th>البنود</th><th>القيمة</th><th>الحالة</th><th>الفاتورة</th><th class="no-print">إجراء</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function contractView(id) {
  const c = db.contracts.find(x => x.id === id);
  if (!c) return `<div class="panel"><div class="empty">العقد غير موجود</div></div>`;
  const inv = invoiceOf(c.id);
  const days = contractDays(c);
  const cust = customer(c.customerId);
  const isManager = db.session.role === 'manager';
  const pays = inv ? db.payments.filter(p => p.invoiceId === inv.id) : [];

  return `
  <div class="page-head">
    <div><h2>عقد ${c.number}</h2><p>${esc(cust.name)} — ${dmy(c.start)} إلى ${dmy(c.end)} (${days} يوم)</p></div>
    <div class="head-actions no-print">
      <a class="btn btn-ghost" href="#/contracts">رجوع للعقود</a>
      ${inv ? `<a class="btn" href="#/invoice/${inv.id}">الفاتورة ${inv.number}</a>` : ''}
      ${isManager && c.status === 'active' ? `<button class="btn btn-danger" onclick="closeContract(${c.id})">إغلاق العقد وإرجاع المعدات</button>` : ''}
    </div>
  </div>

  <div class="cards">
    <div class="kpi"><div class="k-label">حالة العقد</div><div class="k-value" style="font-size:17px;margin-top:8px">${contractStatus(c)}</div></div>
    <div class="kpi"><div class="k-label">قيمة العقد</div><div class="k-value num">${money(contractTotal(c))}</div><div class="k-sub">${days} يوم × ${money(contractSubtotal(c))}</div></div>
    <div class="kpi green"><div class="k-label">المدفوع</div><div class="k-value num">${money(inv ? invoicePaid(inv.id) : 0)}</div></div>
    <div class="kpi red"><div class="k-label">المتبقي</div><div class="k-value num">${money(inv ? invoiceRemaining(inv) : 0)}</div></div>
  </div>

  <div class="panel">
    <div class="panel-head"><h3>بنود العقد</h3><span class="muted">سعر الإيجار اليومي × الكمية × المدة</span></div>
    <table class="tbl">
      <thead><tr><th>الصنف</th><th>الكمية</th><th>سعر اليوم</th><th>المدة</th><th>الإجمالي</th></tr></thead>
      <tbody>${c.items.map(l => `<tr>
        <td>${esc(l.name)}</td><td class="mono">${num(l.qty)}</td><td class="mono">${money(l.price)}</td>
        <td class="mono">${days} يوم</td><td class="mono"><b>${money(l.qty * l.price * days)}</b></td></tr>`).join('')}</tbody>
    </table>
  </div>

  <div class="panel">
    <div class="panel-head"><h3>بيانات العميل</h3></div>
    <div class="panel-body" style="font-size:14px">
      <div><b>الاسم:</b> ${esc(cust.name)}</div>
      <div style="margin-top:6px"><b>الهاتف:</b> <span class="mono">${esc(cust.phone)}</span></div>
      <div style="margin-top:6px;color:var(--muted);font-size:12.5px">بيانات تجريبية وهمية لأغراض العرض فقط.</div>
    </div>
  </div>

  ${pays.length ? `<div class="panel">
    <div class="panel-head"><h3>الإيصالات</h3></div>
    <table class="tbl"><thead><tr><th>الإيصال</th><th>التاريخ</th><th>الطريقة</th><th>المبلغ</th><th class="no-print">إجراء</th></tr></thead>
    <tbody>${pays.map(p => `<tr><td class="mono">${p.number}</td><td class="mono">${dmy(p.date)}</td><td>${esc(p.method)}</td><td class="mono">${money(p.amount)}</td><td class="no-print"><a class="btn btn-ghost btn-sm" href="#/receipt/${p.id}">عرض الإيصال</a></td></tr>`).join('')}</tbody></table>
  </div>` : ''}`;
}

function closeContract(id) {
  const c = db.contracts.find(x => x.id === id);
  if (!confirm('سيتم إغلاق العقد وإرجاع كل الكميات المؤجرة إلى المتاح. هل تريد المتابعة؟')) return;
  c.items.forEach(l => {
    const it = item(l.itemId);
    if (!it) return;
    const back = Math.min(l.qty, it.rented);
    it.rented -= back; it.available += back;
  });
  c.status = 'closed';
  save(); render();
}

/* ---------- new contract ---------- */
function newContractView() {
  const opts = db.items.map(i => `<option value="${i.id}" data-price="${i.price}" data-avail="${i.available}" data-name="${esc(i.name)}" ${i.available <= 0 ? 'disabled' : ''}>${esc(i.name)} — متاح ${i.available}</option>`).join('');
  const custOpts = db.customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('') + '<option value="new">عميل جديد…</option>';
  return `
  <div class="page-head">
    <div><h2>عقد إيجار جديد</h2><p>اختر العميل والبنود وتواريخ الإيجار — تُحتسب القيمة تلقائياً</p></div>
    <div class="head-actions no-print"><a class="btn btn-ghost" href="#/contracts">إلغاء</a></div>
  </div>

  <div class="panel">
    <div class="panel-head"><h3>بيانات العقد</h3></div>
    <div class="panel-body">
      <div class="form-row-3">
        <div class="field"><label>العميل <span class="req">*</span></label><select id="c-customer" onchange="toggleNewCustomer(this.value)">${custOpts}</select></div>
        <div class="field"><label>تاريخ البداية <span class="req">*</span></label><input id="c-start" type="date" value="${today()}" onchange="recalc()"></div>
        <div class="field"><label>تاريخ النهاية <span class="req">*</span></label><input id="c-end" type="date" value="${today(7)}" onchange="recalc()"></div>
      </div>
      <div class="form-row" id="new-cust-row" style="display:none">
        <div class="field"><label>اسم العميل الجديد <span class="req">*</span></label><input id="c-new-name" placeholder="اسم العميل"></div>
        <div class="field"><label>رقم الهاتف</label><input id="c-new-phone" placeholder="01xxxxxxxxx"></div>
      </div>
    </div>
  </div>

  <div class="panel">
    <div class="panel-head"><h3>بنود العقد</h3><button class="btn btn-ghost btn-sm no-print" onclick="addLine()">+ إضافة بند</button></div>
    <div class="panel-body">
      <div class="lines" id="lines"></div>
      <div class="calc">
        <div>المدة: <b id="calc-days">—</b></div>
        <div>قيمة اليوم: <b id="calc-day">—</b></div>
        <div>إجمالي العقد: <b id="calc-total">—</b></div>
      </div>
      <div class="form-error" id="c-err"></div>
    </div>
  </div>

  <div class="head-actions no-print" style="margin-bottom:20px">
    <button class="btn btn-accent" onclick="saveContract()">حفظ العقد وإصدار الفاتورة</button>
  </div>`;
}

function toggleNewCustomer(v) {
  document.getElementById('new-cust-row').style.display = v === 'new' ? '' : 'none';
}

function addLine() {
  const box = document.getElementById('lines');
  const row = document.createElement('div');
  row.className = 'line';
  row.innerHTML = `
    <select class="l-item" onchange="fillPrice(this)">${db.items.map(i => `<option value="${i.id}" data-price="${i.price}" data-avail="${i.available}" data-name="${esc(i.name)}" ${i.available <= 0 ? 'disabled' : ''}>${esc(i.name)} — متاح ${i.available}</option>`).join('')}</select>
    <input class="l-qty" type="number" min="1" value="1" oninput="recalc()">
    <input class="l-price" type="number" min="0" value="0" oninput="recalc()">
    <span class="lt">0 ج.م</span>
    <button class="del no-print" onclick="this.parentNode.remove();recalc()">×</button>`;
  box.appendChild(row);
  fillPrice(row.querySelector('.l-item'));
}

function fillPrice(sel) {
  const row = sel.closest('.line');
  const o = sel.options[sel.selectedIndex];
  row.querySelector('.l-price').value = o.dataset.price;
  recalc();
}

function readLines() {
  return Array.from(document.querySelectorAll('#lines .line')).map(row => {
    const sel = row.querySelector('.l-item');
    const o = sel.options[sel.selectedIndex];
    return {
      itemId: parseInt(sel.value, 10), name: o.dataset.name, avail: parseInt(o.dataset.avail, 10),
      qty: parseInt(row.querySelector('.l-qty').value, 10) || 0,
      price: Number(row.querySelector('.l-price').value) || 0
    };
  });
}

function recalc() {
  const start = document.getElementById('c-start');
  const end = document.getElementById('c-end');
  if (!start || !end) return;
  const days = start.value && end.value ? daysBetween(start.value, end.value) : 0;
  const lines = readLines();
  let dayTotal = 0;
  document.querySelectorAll('#lines .line').forEach((row, i) => {
    const l = lines[i];
    const lineTotal = l.qty * l.price;
    dayTotal += lineTotal;
    row.querySelector('.lt').textContent = money(lineTotal) + '/يوم';
  });
  const daysEl = document.getElementById('calc-days');
  const dayEl = document.getElementById('calc-day');
  const totEl = document.getElementById('calc-total');
  if (daysEl) daysEl.textContent = days ? days + ' يوم' : '—';
  if (dayEl) dayEl.textContent = money(dayTotal);
  if (totEl) totEl.textContent = days ? money(dayTotal * days) : '—';
}

function saveContract() {
  const err = document.getElementById('c-err');
  err.textContent = '';
  const custSel = document.getElementById('c-customer').value;
  const start = document.getElementById('c-start').value;
  const end = document.getElementById('c-end').value;
  const lines = readLines().filter(l => l.qty > 0);
  if (!start || !end) { err.textContent = 'حدد تاريخ البداية والنهاية.'; return; }
  if (end < start) { err.textContent = 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية.'; return; }
  if (!lines.length) { err.textContent = 'أضف بنداً واحداً على الأقل للعقد.'; return; }
  for (const l of lines) {
    if (l.qty > l.avail) { err.textContent = 'الكمية المطلوبة من "' + l.name + '" أكبر من المتاح (' + l.avail + ').'; return; }
  }

  let customerId;
  if (custSel === 'new') {
    const name = document.getElementById('c-new-name').value.trim();
    const phone = document.getElementById('c-new-phone').value.trim();
    if (!name) { err.textContent = 'اكتب اسم العميل الجديد.'; return; }
    customerId = db.customers.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    db.customers.push({ id: customerId, name, phone: phone || '—' });
  } else {
    customerId = parseInt(custSel, 10);
  }

  const contract = {
    id: db.contracts.reduce((m, c) => Math.max(m, c.id), 0) + 1,
    number: nextNumber(db.contracts, 'CN-2026-', 3),
    customerId, start, end, status: 'active',
    items: lines.map(l => ({ itemId: l.itemId, name: l.name, qty: l.qty, price: l.price }))
  };
  db.contracts.push(contract);

  lines.forEach(l => {
    const it = item(l.itemId);
    it.available -= l.qty; it.rented += l.qty;
  });

  db.invoices.push({
    id: db.invoices.reduce((m, i) => Math.max(m, i.id), 0) + 1,
    number: nextNumber(db.invoices, 'INV-2026-', 3),
    contractId: contract.id, issue: start, due: end
  });

  save();
  location.hash = '#/contract/' + contract.id;
  render();
}

/* ---------- invoice ---------- */
function docHead(title, no) {
  return `<div class="doc-head">
    <div class="co">
      <b>مخزن المعدات — نظام تأجير</b>
      <span>نسخة تجريبية للعرض — بيانات وهمية</span>
      <span>مخزن واحد · القاهرة</span>
    </div>
    <div class="doc-title"><h3>${title}</h3><div class="no">${no}</div></div>
  </div>`;
}

function invoiceView(id) {
  const inv = db.invoices.find(i => i.id === id);
  if (!inv) return `<div class="panel"><div class="empty">الفاتورة غير موجودة</div></div>`;
  const c = db.contracts.find(x => x.id === inv.contractId);
  const cust = customer(c.customerId);
  const days = contractDays(c);
  const paid = invoicePaid(inv.id);
  const total = invoiceTotal(inv);
  const rem = Math.max(0, total - paid);
  const status = rem === 0 ? '<span class="stamp">مسددة</span>' : (paid > 0 ? '<span class="stamp due">سداد جزئي</span>' : '<span class="stamp due">غير مسددة</span>');
  const canPay = rem > 0;

  return `
  <div class="page-head no-print">
    <div><h2>فاتورة ${inv.number}</h2><p>صادرة من العقد ${c.number}</p></div>
    <div class="head-actions">
      <a class="btn btn-ghost" href="#/contract/${c.id}">العقد</a>
      <button class="btn btn-ghost" onclick="window.print()">طباعة</button>
      ${canPay ? `<button class="btn btn-accent" onclick="openPayment(${inv.id})">تسجيل دفعة</button>` : ''}
    </div>
  </div>

  <div class="doc">
    ${docHead('فاتورة إيجار معدات', inv.number)}
    <div class="doc-meta">
      <div><span>العميل</span><b>${esc(cust.name)}</b></div>
      <div><span>الهاتف</span><span class="mono">${esc(cust.phone)}</span></div>
      <div><span>تاريخ الإصدار</span><span class="mono">${dmy(inv.issue)}</span></div>
      <div><span>تاريخ الاستحقاق</span><span class="mono">${dmy(inv.due)}</span></div>
      <div><span>العقد</span><span class="mono">${c.number}</span></div>
      <div><span>مدة الإيجار</span><span class="mono">${dmy(c.start)} — ${dmy(c.end)} (${days} يوم)</span></div>
    </div>
    <table class="tbl">
      <thead><tr><th>الصنف</th><th>الكمية</th><th>سعر اليوم</th><th>المدة</th><th>الإجمالي</th></tr></thead>
      <tbody>${c.items.map(l => `<tr>
        <td>${esc(l.name)}</td><td class="mono">${num(l.qty)}</td><td class="mono">${money(l.price)}</td>
        <td class="mono">${days} يوم</td><td class="mono">${money(l.qty * l.price * days)}</td></tr>`).join('')}</tbody>
    </table>
    <div class="totals">
      <div><span>قيمة الإيجار اليومي</span><span class="mono">${money(contractSubtotal(c))}</span></div>
      <div><span>المدة</span><span class="mono">${days} يوم</span></div>
      <div class="total"><span>إجمالي الفاتورة</span><span class="mono">${money(total)}</span></div>
      <div><span>المدفوع</span><span class="mono">${money(paid)}</span></div>
      <div><span>المتبقي</span><span class="mono">${money(rem)}</span></div>
    </div>
    <div style="margin-top:18px">${status}</div>
    <div class="doc-foot">
      <span>نموذج تجريبي — كل الأسماء والأرقام وهمية ولا تمثل عميلاً حقيقياً.</span>
      <span>${inv.number}</span>
    </div>
  </div>`;
}

/* ---------- receipt ---------- */
function receiptView(id) {
  const p = db.payments.find(x => x.id === id);
  if (!p) return `<div class="panel"><div class="empty">الإيصال غير موجود</div></div>`;
  const inv = db.invoices.find(i => i.id === p.invoiceId);
  const c = db.contracts.find(x => x.id === inv.contractId);
  const cust = customer(c.customerId);
  const rem = invoiceRemaining(inv);

  return `
  <div class="page-head no-print">
    <div><h2>إيصال ${p.number}</h2><p>دفعة على الفاتورة ${inv.number}</p></div>
    <div class="head-actions">
      <a class="btn btn-ghost" href="#/invoice/${inv.id}">الفاتورة</a>
      <button class="btn btn-ghost" onclick="window.print()">طباعة</button>
    </div>
  </div>

  <div class="doc">
    ${docHead('إيصال استلام نقدية', p.number)}
    <div class="doc-meta">
      <div><span>استلمنا من</span><b>${esc(cust.name)}</b></div>
      <div><span>الهاتف</span><span class="mono">${esc(cust.phone)}</span></div>
      <div><span>التاريخ</span><span class="mono">${dmy(p.date)}</span></div>
      <div><span>طريقة الدفع</span><span>${esc(p.method)}</span></div>
      <div><span>على الفاتورة</span><span class="mono">${inv.number}</span></div>
      <div><span>العقد</span><span class="mono">${c.number}</span></div>
    </div>
    <div style="background:#f4f8fb;border:1px solid var(--line);border-radius:10px;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap">
      <div><div style="font-size:12.5px;color:var(--muted)">المبلغ المستلم</div><div style="font-size:26px;font-weight:700" class="mono">${money(p.amount)}</div></div>
      <div style="font-size:13px;color:var(--muted)">المتبقي على الفاتورة بعد هذه الدفعة: <b class="mono" style="color:var(--text)">${money(rem)}</b></div>
    </div>
    <div class="sign"><div>توقيع المستلم</div><div>توقيع العميل</div></div>
    <div class="doc-foot">
      <span>نموذج تجريبي — كل الأسماء والأرقام وهمية.</span>
      <span>${p.number}</span>
    </div>
  </div>`;
}

/* ---------- collections ---------- */
function collectionsView() {
  const total = db.invoices.reduce((s, i) => s + invoiceTotal(i), 0);
  const collected = db.payments.reduce((s, p) => s + p.amount, 0);
  const outstanding = db.invoices.reduce((s, i) => s + invoiceRemaining(i), 0);
  const overdue = db.invoices.filter(i => invoiceRemaining(i) > 0 && i.due < today()).reduce((s, i) => s + invoiceRemaining(i), 0);

  const rows = db.invoices.slice().sort((a, b) => (invoiceRemaining(b) > 0) - (invoiceRemaining(a) > 0) || a.id - b.id).map(inv => {
    const c = db.contracts.find(x => x.id === inv.contractId);
    const cust = customer(c.customerId);
    const paid = invoicePaid(inv.id);
    const rem = invoiceRemaining(inv);
    const badge = rem === 0 ? '<span class="badge b-green">مسددة</span>'
      : (inv.due < today() ? '<span class="badge b-red">متأخرة</span>'
        : (paid > 0 ? '<span class="badge b-orange">سداد جزئي</span>' : '<span class="badge b-blue">مستحقة</span>'));
    return `<tr>
      <td class="mono"><a href="#/invoice/${inv.id}">${inv.number}</a></td>
      <td>${esc(cust.name)}</td>
      <td class="mono">${c.number}</td>
      <td class="mono">${dmy(inv.due)}</td>
      <td class="mono">${money(invoiceTotal(inv))}</td>
      <td class="mono" style="color:var(--green)">${money(paid)}</td>
      <td class="mono" style="color:var(--red);font-weight:600">${money(rem)}</td>
      <td>${badge}</td>
      <td class="no-print">${rem > 0 ? `<button class="btn btn-ghost btn-sm" onclick="openPayment(${inv.id})">تسجيل دفعة</button>` : ''}</td>
    </tr>`;
  }).join('');

  return `
  <div class="page-head">
    <div><h2>التحصيل والمديونيات</h2><p>أرصدة الفواتير والمدفوعات المسجلة</p></div>
  </div>
  <div class="cards">
    <div class="kpi"><div class="k-label">إجمالي الفواتير</div><div class="k-value num">${money(total)}</div><div class="k-sub">${db.invoices.length} فاتورة</div></div>
    <div class="kpi green"><div class="k-label">المحصّل</div><div class="k-value num">${money(collected)}</div><div class="k-sub">${db.payments.length} إيصال</div></div>
    <div class="kpi red"><div class="k-label">المديونية المتبقية</div><div class="k-value num">${money(outstanding)}</div></div>
    <div class="kpi orange"><div class="k-label">منها متأخرة</div><div class="k-value num">${money(overdue)}</div><div class="k-sub">تجاوزت تاريخ الاستحقاق</div></div>
  </div>
  <div class="panel">
    <div class="panel-head"><h3>الفواتير</h3><span class="muted">غير المسددة أولاً</span></div>
    <table class="tbl">
      <thead><tr><th>الفاتورة</th><th>العميل</th><th>العقد</th><th>الاستحقاق</th><th>القيمة</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th class="no-print">إجراء</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

/* ---------- payment modal ---------- */
function openPayment(invoiceId) {
  const inv = db.invoices.find(i => i.id === invoiceId);
  const rem = invoiceRemaining(inv);
  showModal(`
    <div class="modal-head"><h3>تسجيل دفعة — ${inv.number}</h3><button class="modal-close" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <div class="note">المتبقي على الفاتورة: <b>${money(rem)}</b></div>
      <div class="form-row">
        <div class="field"><label>المبلغ (ج.م) <span class="req">*</span></label><input id="p-amount" type="number" min="1" step="1" value="${rem}"></div>
        <div class="field"><label>تاريخ الدفعة</label><input id="p-date" type="date" value="${today()}"></div>
      </div>
      <div class="field"><label>طريقة الدفع</label>
        <select id="p-method"><option>نقدي</option><option>تحويل بنكي</option><option>شيك</option></select>
      </div>
      <div class="form-error" id="p-err"></div>
    </div>
    <div class="modal-foot"><button class="btn" onclick="savePayment(${invoiceId})">تسجيل الدفعة</button><button class="btn btn-ghost" onclick="closeModal()">إلغاء</button></div>`);
}

function savePayment(invoiceId) {
  const inv = db.invoices.find(i => i.id === invoiceId);
  const amount = Number(document.getElementById('p-amount').value);
  const date = document.getElementById('p-date').value || today();
  const method = document.getElementById('p-method').value;
  const err = document.getElementById('p-err');
  const rem = invoiceRemaining(inv);
  if (!(amount > 0)) { err.textContent = 'اكتب مبلغاً أكبر من صفر.'; return; }
  if (amount > rem) { err.textContent = 'المبلغ أكبر من المتبقي (' + money(rem) + ').'; return; }
  const id = db.payments.reduce((m, p) => Math.max(m, p.id), 0) + 1;
  db.payments.push({
    id, number: 'RCPT-' + pad(db.payments.length + 1, 4),
    invoiceId, amount, date, method
  });
  save(); closeModal();
  location.hash = '#/receipt/' + id;
  render();
}

/* ---------- router ---------- */
function parseHash() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  return { route: parts[0] || 'dashboard', param: parts[1] };
}

function render() {
  const app = document.getElementById('app');
  try { window.scrollTo(0, 0); } catch (e) {}
  if (!db.session) { app.innerHTML = loginView(); return; }
  const { route, param } = parseHash();
  if (route === 'login') { location.hash = '#/dashboard'; return; }

  let content = '';
  switch (route) {
    case 'dashboard': content = dashboardView(); break;
    case 'inventory': content = inventoryView(); break;
    case 'contracts': content = param === 'new' ? newContractView() : contractsView(); break;
    case 'contract': content = contractView(parseInt(param, 10)); break;
    case 'invoice': content = invoiceView(parseInt(param, 10)); break;
    case 'receipt': content = receiptView(parseInt(param, 10)); break;
    case 'collections': content = collectionsView(); break;
    default: content = dashboardView();
  }
  app.innerHTML = shell(content, route === 'contracts' && param === 'new' ? 'contracts' : route);
  document.querySelectorAll('#app table.tbl').forEach(t => {
    if (t.parentElement && t.parentElement.classList.contains('tbl-scroll')) return;
    const w = document.createElement('div');
    w.className = 'tbl-scroll';
    t.parentNode.insertBefore(w, t);
    w.appendChild(t);
  });
  if (route === 'contracts' && param === 'new') { addLine(); recalc(); }
}

/* ---------- init ---------- */
db = load();
if (db.session && (!location.hash || location.hash === '#/login')) location.hash = '#/dashboard';
window.addEventListener('hashchange', render);
render();
