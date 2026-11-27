let CATEGORIES = [];
let ITEMS = [];
let ORDERS = [];
let editingItemId = null;
let editingCatId = null;
let itemAvailable = true;
let ordersLoadedOnce = false;
let currentImageData = ''; // base64 data URL for the item being added/edited

// ---------- IMAGE UPLOAD (Cloudinary) ----------

function drawAndEncode(file, maxDim, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function compressImageFile(file, maxDim = 1200, quality = 0.82) {
  const dataUrl = await drawAndEncode(file, maxDim, quality);
  const res = await fetch(dataUrl);
  return await res.blob();
}

async function uploadToCloudinary(blob) {
  if (!CLOUDINARY_CLOUD_NAME || CLOUDINARY_CLOUD_NAME === 'YOUR_CLOUD_NAME') {
    throw new Error('Cloudinary not configured');
  }
  const formData = new FormData();
  formData.append('file', blob);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
    method: 'POST',
    body: formData
  });
  if (!res.ok) throw new Error('Cloudinary upload failed: ' + res.status);
  const data = await res.json();

  // insert an auto-optimization transform (format + quality + width cap) into the delivery URL
  return data.secure_url.replace('/upload/', '/upload/w_700,q_auto,f_auto/');
}

function showImagePreview(url) {
  const row = document.getElementById('imagePreviewRow');
  const img = document.getElementById('itImagePreview');
  const sizeLabel = document.getElementById('imagePreviewSize');
  if (!url) {
    row.style.display = 'none';
    img.src = '';
    return;
  }
  img.src = url;
  sizeLabel.textContent = 'مرفوعة على Cloudinary ✓';
  row.style.display = 'flex';
}

document.getElementById('itImageFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file) return;
  showToast('جاري رفع الصورة...');
  try {
    const blob = await compressImageFile(file);
    const url = await uploadToCloudinary(blob);
    currentImageData = url;
    showImagePreview(url);
    showToast('تم رفع الصورة بنجاح');
  } catch (err) {
    console.error(err);
    showToast('تعذر رفع الصورة — تأكد من إعدادات Cloudinary');
  }
  e.target.value = '';
});

document.getElementById('itImageRemoveBtn').addEventListener('click', () => {
  currentImageData = '';
  showImagePreview('');
});

// ---------- SOUND ALERT ----------
function playAlertSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18].forEach(delay => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.32);
    });
  } catch (e) { console.warn('sound unavailable', e); }
}

// ---------- AUTH ----------
auth.onAuthStateChanged(user => {
  document.getElementById('loginWrap').style.display = user ? 'none' : 'flex';
  document.getElementById('dashWrap').style.display = user ? 'block' : 'none';
});

document.getElementById('loginBtn').addEventListener('click', () => {
  const email = document.getElementById('loginEmail').value.trim();
  const pass = document.getElementById('loginPass').value;
  const errBox = document.getElementById('loginError');
  errBox.textContent = '';
  auth.signInWithEmailAndPassword(email, pass).catch(err => {
    errBox.textContent = 'خطأ في تسجيل الدخول — تحقق من البريد وكلمة المرور';
    console.error(err);
  });
});

document.getElementById('logoutBtn').addEventListener('click', () => auth.signOut());

// ---------- TABS ----------
document.querySelectorAll('.admin-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('panel-' + tab.dataset.tab).classList.add('active');
  });
});

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
}

// ================= CATEGORIES =================
db.collection('categories').orderBy('order', 'asc').onSnapshot(snap => {
  CATEGORIES = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderCategoriesList();
  renderCategorySelect();
  renderItemsList(); // refresh category names shown on item rows
  if (typeof renderStats === 'function') renderStats();
});

function renderCategorySelect() {
  const sel = document.getElementById('itCategory');
  sel.innerHTML = CATEGORIES.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')
    || `<option value="">أضف قسم أولاً</option>`;
}

function renderCategoriesList() {
  const box = document.getElementById('categoriesList');
  if (!CATEGORIES.length) {
    box.innerHTML = `<div class="hint">لا توجد أقسام بعد. أضف أول قسم بالأعلى.</div>`;
    return;
  }
  box.innerHTML = CATEGORIES.map(c => `
    <div class="row-item">
      <div class="row-thumb">${c.icon || '🗂️'}</div>
      <div class="row-main">
        <div class="row-title">${escapeHtml(c.name)}</div>
        <div class="row-sub">${ITEMS.filter(i => i.categoryId === c.id).length} صنف</div>
      </div>
      <div class="row-actions">
        <button class="icon-btn edit" onclick="editCategory('${c.id}')">✏️</button>
        <button class="icon-btn danger" onclick="deleteCategory('${c.id}')">🗑️</button>
      </div>
    </div>
  `).join('');
}

document.getElementById('catSaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('catName').value.trim();
  const icon = document.getElementById('catIcon').value.trim();
  if (!name) return showToast('اكتب اسم القسم');

  try {
    if (editingCatId) {
      await db.collection('categories').doc(editingCatId).update({ name, icon });
      showToast('تم تعديل القسم');
    } else {
      await db.collection('categories').add({ name, icon, order: Date.now() });
      showToast('تم إضافة القسم');
    }
    resetCategoryForm();
  } catch (err) {
    console.error(err);
    showToast('حدث خطأ، حاول مرة أخرى');
  }
});

document.getElementById('catCancelBtn').addEventListener('click', resetCategoryForm);

function resetCategoryForm() {
  editingCatId = null;
  document.getElementById('catName').value = '';
  document.getElementById('catIcon').value = '';
  document.getElementById('catFormTitle').textContent = 'إضافة قسم جديد';
  document.getElementById('catCancelBtn').style.display = 'none';
}

window.editCategory = function (id) {
  const c = CATEGORIES.find(x => x.id === id);
  if (!c) return;
  editingCatId = id;
  document.getElementById('catName').value = c.name || '';
  document.getElementById('catIcon').value = c.icon || '';
  document.getElementById('catFormTitle').textContent = 'تعديل القسم';
  document.getElementById('catCancelBtn').style.display = 'block';
  document.querySelector('[data-tab="categories"]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteCategory = async function (id) {
  const inUse = ITEMS.some(i => i.categoryId === id);
  if (inUse && !confirm('هذا القسم فيه أصناف مرتبطة به. حذفه لن يحذف الأصناف لكنها ستختفي من فلترة القسم. متابعة؟')) return;
  if (!inUse && !confirm('حذف هذا القسم؟')) return;
  await db.collection('categories').doc(id).delete();
  showToast('تم حذف القسم');
};

// ================= ITEMS =================
db.collection('items').orderBy('order', 'asc').onSnapshot(snap => {
  ITEMS = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderItemsList();
  renderCategoriesList();
  if (typeof renderStats === 'function') renderStats();
});

function renderItemsList() {
  const box = document.getElementById('itemsList');
  document.getElementById('itemsCount').textContent = ITEMS.length;
  if (!ITEMS.length) {
    box.innerHTML = `<div class="hint">لا توجد أصناف بعد. أضف أول صنف بالأعلى.</div>`;
    return;
  }
  box.innerHTML = ITEMS.map(it => {
    const cat = CATEGORIES.find(c => c.id === it.categoryId);
    return `
      <div class="row-item">
        ${it.image
          ? `<img class="row-thumb" src="${it.image}" onerror="this.outerHTML='<div class=\\'row-thumb\\'>🍽️</div>'">`
          : `<div class="row-thumb">🍽️</div>`
        }
        <div class="row-main">
          <div class="row-title">${escapeHtml(it.name)} — ${it.price != null ? it.price + ' ₪' : ''}</div>
          <div class="row-sub">${cat ? escapeHtml(cat.name) : 'بدون قسم'} ${it.available === false ? '· غير متوفر' : ''}</div>
        </div>
        <div class="row-actions">
          <button class="icon-btn edit" onclick="editItem('${it.id}')">✏️</button>
          <button class="icon-btn danger" onclick="deleteItem('${it.id}')">🗑️</button>
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('itAvailToggle').addEventListener('click', function () {
  itemAvailable = !itemAvailable;
  this.classList.toggle('on', itemAvailable);
});

document.getElementById('itSaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('itName').value.trim();
  const price = parseFloat(document.getElementById('itPrice').value);
  const categoryId = document.getElementById('itCategory').value;
  const image = currentImageData;
  const description = document.getElementById('itDesc').value.trim();

  if (!name) return showToast('اكتب اسم الصنف');
  if (isNaN(price)) return showToast('اكتب سعر صحيح');
  if (!categoryId) return showToast('اختر قسم للصنف');

  const data = { name, price, categoryId, image, description, available: itemAvailable };

  try {
    if (editingItemId) {
      await db.collection('items').doc(editingItemId).update(data);
      showToast('تم تعديل الصنف');
    } else {
      data.order = Date.now();
      await db.collection('items').add(data);
      showToast('تم إضافة الصنف');
    }
    resetItemForm();
  } catch (err) {
    console.error(err);
    showToast('حدث خطأ، حاول مرة أخرى');
  }
});

document.getElementById('itCancelBtn').addEventListener('click', resetItemForm);

function resetItemForm() {
  editingItemId = null;
  document.getElementById('itName').value = '';
  document.getElementById('itPrice').value = '';
  document.getElementById('itDesc').value = '';
  currentImageData = '';
  showImagePreview('');
  itemAvailable = true;
  document.getElementById('itAvailToggle').classList.add('on');
  document.getElementById('itFormTitle').textContent = 'إضافة صنف جديد';
  document.getElementById('itCancelBtn').style.display = 'none';
}

window.editItem = function (id) {
  const it = ITEMS.find(x => x.id === id);
  if (!it) return;
  editingItemId = id;
  document.getElementById('itName').value = it.name || '';
  document.getElementById('itPrice').value = it.price != null ? it.price : '';
  document.getElementById('itCategory').value = it.categoryId || '';
  document.getElementById('itDesc').value = it.description || '';
  currentImageData = it.image || '';
  showImagePreview(currentImageData);
  itemAvailable = it.available !== false;
  document.getElementById('itAvailToggle').classList.toggle('on', itemAvailable);
  document.getElementById('itFormTitle').textContent = 'تعديل الصنف';
  document.getElementById('itCancelBtn').style.display = 'block';
  document.querySelector('[data-tab="items"]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteItem = async function (id) {
  if (!confirm('حذف هذا الصنف؟')) return;
  await db.collection('items').doc(id).delete();
  showToast('تم حذف الصنف');
};

// ================= SETTINGS =================
db.collection('settings').doc('main').onSnapshot(doc => {
  if (!doc.exists) return;
  const s = doc.data();
  document.getElementById('setName').value = s.name || '';
  document.getElementById('setTagline').value = s.tagline || '';
  document.getElementById('setHours').value = s.hours || '';
  document.getElementById('setRating').value = s.rating || '';
  document.getElementById('setPhone').value = s.phone || '';
  document.getElementById('setLocation').value = s.location || '';
});

document.getElementById('setSaveBtn').addEventListener('click', async () => {
  const data = {
    name: document.getElementById('setName').value.trim(),
    tagline: document.getElementById('setTagline').value.trim(),
    hours: document.getElementById('setHours').value.trim(),
    rating: document.getElementById('setRating').value.trim(),
    phone: document.getElementById('setPhone').value.trim(),
    location: document.getElementById('setLocation').value.trim(),
  };
  try {
    await db.collection('settings').doc('main').set(data, { merge: true });
    showToast('تم حفظ الإعدادات');
  } catch (err) {
    console.error(err);
    showToast('حدث خطأ، حاول مرة أخرى');
  }
});

// ================= ORDERS =================
db.collection('orders').orderBy('createdAt', 'desc').onSnapshot(snap => {
  // play a sound only for orders that just got added AFTER the first load
  if (ordersLoadedOnce) {
    snap.docChanges().forEach(change => {
      if (change.type === 'added') playAlertSound();
    });
  }
  ORDERS = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderOrdersList();
  if (typeof renderStats === 'function') renderStats();
  ordersLoadedOnce = true;
});

function statusLabel(status) {
  if (status === 'preparing') return 'قيد التحضير';
  if (status === 'done') return 'مكتمل';
  return 'طلب جديد';
}

function renderOrdersList() {
  const box = document.getElementById('ordersList');
  document.getElementById('ordersCount').textContent = ORDERS.length;

  const newCount = ORDERS.filter(o => (o.status || 'new') === 'new').length;
  const badge = document.getElementById('newOrdersBadge');
  badge.style.display = newCount > 0 ? 'inline-flex' : 'none';
  badge.textContent = newCount;

  if (!ORDERS.length) {
    box.innerHTML = `<div class="hint">ما في طلبات لسا. أول طلب من الزبائن رح يظهر هون فوراً.</div>`;
    return;
  }

  box.innerHTML = ORDERS.map(o => {
    const status = o.status || 'new';
    const itemsLine = (o.items || []).map(i => `${escapeHtml(i.name)} ×${i.qty}`).join('، ');
    const time = o.createdAt && o.createdAt.toDate ? o.createdAt.toDate().toLocaleString('ar-EG') : '';
    return `
      <div class="order-card status-${status}">
        <div class="order-top">
          <div>
            <div class="order-name">👤 ${escapeHtml(o.customerName || '—')} — 🪑 طاولة ${escapeHtml(o.tableNumber || '—')}</div>
            <div class="order-time">${time}</div>
          </div>
          <span class="order-status-tag">${statusLabel(status)}</span>
        </div>
        <div class="order-items">${itemsLine}</div>
        <div class="order-bottom">
          <span class="order-total">${(o.total || 0).toFixed(2)} ₪</span>
          <div class="order-actions">
            ${status !== 'preparing' ? `<button class="mini-btn" onclick="setOrderStatus('${o.id}','preparing')">قيد التحضير</button>` : ''}
            ${status !== 'done' ? `<button class="mini-btn ok" onclick="setOrderStatus('${o.id}','done')">تم ✓</button>` : ''}
            <button class="icon-btn danger" onclick="deleteOrder('${o.id}')">🗑️</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.setOrderStatus = async function (id, status) {
  await db.collection('orders').doc(id).update({ status });
};

window.deleteOrder = async function (id) {
  if (!confirm('حذف هذا الطلب؟')) return;
  await db.collection('orders').doc(id).delete();
};


// ================= STATS (الإحصاءات) =================
let STATS = [];            // docs من مجموعة stats (يوم لكل مستند)
let statsRange = 7;        // 1 = اليوم، 7، 30، 0 = الكل
let statsUnsub = null;
let statsRaf = 0;

// نستمع لمجموعة الإحصاءات بعد تسجيل الدخول (لأن قواعد القراءة غالباً تتطلب مستخدم مسجّل)
auth.onAuthStateChanged(user => {
  if (!user) { if (statsUnsub) { statsUnsub(); statsUnsub = null; } return; }
  if (statsUnsub) return;
  statsUnsub = db.collection('stats').orderBy('date', 'desc').limit(400).onSnapshot(snap => {
    STATS = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const w = document.getElementById('stWarn');
    if (w) w.style.display = 'none';
    renderStats();
  }, err => {
    console.warn('stats listener', err);
    const w = document.getElementById('stWarn');
    if (w) {
      w.style.display = 'block';
      w.textContent = 'إحصاءات الزيارات والمشاهدات غير متاحة بعد — أضف قاعدة مجموعة stats في Firestore Rules (موجودة في ملف README). إحصاءات الطلبات تعمل بشكل طبيعي.';
    }
    STATS = [];
    renderStats();
  });
});

document.getElementById('stRange').addEventListener('click', e => {
  const b = e.target.closest('button[data-r]');
  if (!b) return;
  statsRange = parseInt(b.dataset.r, 10);
  document.querySelectorAll('#stRange button').forEach(x => x.classList.toggle('on', x === b));
  renderStats();
});
document.querySelector('[data-tab="stats"]').addEventListener('click', () => renderStats());

function dayKey(d) {
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function orderDate(o) {
  return o.createdAt && o.createdAt.toDate ? o.createdAt.toDate() : new Date();
}
function fmtMoney(n) {
  return (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ₪';
}
function statsBars(rows, fmt) {
  if (!rows.length) return '<div class="st-empty">لا توجد بيانات في هذه الفترة بعد.</div>';
  const max = Math.max(1, ...rows.map(r => r.value));
  return rows.map(r => `
    <div class="st-bar">
      <div class="st-bar-top"><span>${escapeHtml(r.label)}</span><b>${fmt ? fmt(r) : r.value}</b></div>
      <div class="st-track"><i style="width:${Math.max(2, r.value / max * 100).toFixed(1)}%"></i></div>
    </div>`).join('');
}

function renderStats() {
  if (statsRaf) return;
  statsRaf = requestAnimationFrame(() => { statsRaf = 0; doRenderStats(); });
}

function doRenderStats() {
  const panel = document.getElementById('panel-stats');
  if (!panel || !panel.classList.contains('active')) return;   // لا نحسب إلا والتبويب مفتوح

  // ---- نطاق التاريخ ----
  const now = new Date();
  const todayKey = dayKey(now);
  let startKey = '0000-00-00';
  if (statsRange > 0) {
    const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (statsRange - 1));
    startKey = dayKey(s);
  }
  const inRange = k => k >= startKey && k <= todayKey;

  const orders = ORDERS.filter(o => inRange(dayKey(orderDate(o))));
  const stats = STATS.filter(s => s.date && inRange(s.date));

  // ---- مؤشرات رئيسية ----
  const revenue = orders.reduce((t, o) => t + (+o.total || 0), 0);
  const visits = stats.reduce((t, s) => t + (s.visits || 0), 0);
  const cartAdds = stats.reduce((t, s) => t + (s.cartAdds || 0), 0);
  const installs = stats.reduce((t, s) => t + (s.installs || 0), 0);
  const avg = orders.length ? revenue / orders.length : 0;
  const conv = visits ? Math.min(100, orders.length / visits * 100) : 0;
  const itemsSold = orders.reduce((t, o) => t + (o.items || []).reduce((a, i) => a + (+i.qty || 0), 0), 0);
  const kpi = (k, v, s) => `<div class="st-kpi"><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  document.getElementById('stKpis').innerHTML =
    kpi('🧾 عدد الطلبات', orders.length, `${itemsSold} صنف مباع`) +
    kpi('💰 إجمالي المبيعات', fmtMoney(revenue), '') +
    kpi('📊 متوسط الطلب', fmtMoney(avg), '') +
    kpi('👀 زيارات المنيو', visits, installs ? `${installs} تثبيت للتطبيق` : '') +
    kpi('🛒 إضافات للسلة', cartAdds, '') +
    kpi('🎯 نسبة التحويل', conv.toFixed(1) + '%', 'طلبات ÷ زيارات') +
    kpi('🆕 طلبات جديدة الآن', ORDERS.filter(o => (o.status || 'new') === 'new').length, 'بانتظار التحضير') +
    kpi('⏳ قيد التحضير', ORDERS.filter(o => o.status === 'preparing').length, '');

  // ---- الطلبات حسب اليوم ----
  const days = [];
  let first = startKey;
  if (statsRange === 0) {
    const all = ORDERS.map(o => dayKey(orderDate(o))).concat(STATS.map(s => s.date).filter(Boolean)).sort();
    first = all.length ? all[0] : todayKey;
  }
  let cur = new Date(first + 'T00:00:00');
  const end = new Date(todayKey + 'T00:00:00');
  while (cur <= end && days.length < 400) { days.push(dayKey(cur)); cur.setDate(cur.getDate() + 1); }
  const shown = days.slice(-45);
  const perDay = {};
  orders.forEach(o => { const k = dayKey(orderDate(o)); (perDay[k] = perDay[k] || { n: 0, t: 0 }); perDay[k].n++; perDay[k].t += (+o.total || 0); });
  const maxN = Math.max(1, ...shown.map(k => (perDay[k] || { n: 0 }).n));
  document.getElementById('stDaily').innerHTML = orders.length ? `<div class="st-cols">${shown.map(k => {
    const v = perDay[k] || { n: 0, t: 0 };
    return `<div class="st-col" title="${k} — ${fmtMoney(v.t)}"><span class="st-v">${v.n || ''}</span><div class="st-colbar" style="height:${v.n ? Math.max(4, v.n / maxN * 100) : 1}%"></div><span class="st-d">${k.slice(5).replace('-', '/')}</span></div>`;
  }).join('')}</div>` : '<div class="st-empty">لا توجد طلبات في هذه الفترة بعد.</div>';

  // ---- الأصناف الأكثر طلباً + حسب القسم + الطاولات + الساعات ----
  const byItem = {}, byCat = {}, byTable = {}, byHour = Array(24).fill(0);
  orders.forEach(o => {
    byHour[orderDate(o).getHours()]++;
    const t = String(o.tableNumber || '').trim();
    if (t) byTable[t] = (byTable[t] || 0) + 1;
    (o.items || []).forEach(i => {
      const q = +i.qty || 0, sub = +i.subtotal || (+i.price || 0) * q;
      const it = byItem[i.name] = byItem[i.name] || { q: 0, t: 0 };
      it.q += q; it.t += sub;
      const ck = i.categoryId || '_';
      const c = byCat[ck] = byCat[ck] || { q: 0, t: 0 };
      c.q += q; c.t += sub;
    });
  });
  document.getElementById('stTop').innerHTML = statsBars(
    Object.entries(byItem).sort((a, b) => b[1].q - a[1].q).slice(0, 10).map(([n, v]) => ({ label: n, value: v.q, t: v.t })),
    r => `${r.value} قطعة · ${fmtMoney(r.t)}`);
  document.getElementById('stCats').innerHTML = statsBars(
    Object.entries(byCat).sort((a, b) => b[1].t - a[1].t).map(([id, v]) => {
      const c = CATEGORIES.find(x => x.id === id);
      return { label: (c ? (c.icon || '') + ' ' + c.name : 'بدون قسم'), value: v.t, q: v.q };
    }),
    r => `${fmtMoney(r.value)} · ${r.q} صنف`);
  document.getElementById('stTables').innerHTML = statsBars(
    Object.entries(byTable).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, n]) => ({ label: 'طاولة ' + t, value: n })),
    r => `${r.value} طلب`);

  const maxH = Math.max(1, ...byHour);
  const peak = byHour.indexOf(maxH);
  document.getElementById('stHours').innerHTML = orders.length
    ? `<div class="st-cols st-hours">${byHour.map((n, h) => `<div class="st-col" title="${h}:00 — ${n} طلب"><div class="st-colbar" style="height:${n ? Math.max(5, n / maxH * 100) : 1}%"></div><span class="st-d">${h}</span></div>`).join('')}</div>
       <div class="st-pills"><span class="st-pill">ذروة الطلبات: الساعة ${peak}:00 (${maxH} طلب)</span></div>`
    : '<div class="st-empty">لا توجد طلبات في هذه الفترة بعد.</div>';

  // ---- مشاهدات وإضافات من إحصاءات المنيو ----
  const sumMap = field => {
    const m = {};
    stats.forEach(s => { const o = s[field] || {}; Object.keys(o).forEach(id => { m[id] = (m[id] || 0) + (+o[id] || 0); }); });
    return m;
  };
  const nameOf = id => { const it = ITEMS.find(x => x.id === id); return it ? it.name : null; };
  const topOf = m => Object.entries(m).map(([id, n]) => ({ label: nameOf(id), value: n })).filter(r => r.label).sort((a, b) => b.value - a.value).slice(0, 10);
  const none = '<div class="st-empty">لسا ما في بيانات — تبدأ بالتجمع مع أول زبائن يفتحون المنيو.</div>';
  const v = topOf(sumMap('views')), a = topOf(sumMap('adds'));
  document.getElementById('stViews').innerHTML = v.length ? statsBars(v, r => r.value + ' مشاهدة') : none;
  document.getElementById('stAdds').innerHTML = a.length ? statsBars(a, r => r.value + ' مرة') : none;

  // ---- حالة المنيو ----
  const avail = ITEMS.filter(i => i.available !== false).length;
  const noImg = ITEMS.filter(i => !i.image);
  const emptyCats = CATEGORIES.filter(c => !ITEMS.some(i => i.categoryId === c.id));
  document.getElementById('stMenu').innerHTML = `
    <div class="st-menu-grid">
      <div><b>${ITEMS.length}</b>إجمالي الأصناف</div>
      <div><b>${CATEGORIES.length}</b>عدد الأقسام</div>
      <div><b>${avail}</b>متوفر للزبائن</div>
      <div><b>${ITEMS.length - avail}</b>مخفي / غير متوفر</div>
    </div>
    ${noImg.length ? `<div class="st-empty" style="margin-top:12px">📷 ${noImg.length} صنف بدون صورة:</div><div class="st-pills">${noImg.slice(0, 12).map(i => `<span class="st-pill">${escapeHtml(i.name)}</span>`).join('')}${noImg.length > 12 ? `<span class="st-pill">+${noImg.length - 12}</span>` : ''}</div>` : '<div class="st-empty" style="margin-top:12px">✅ كل الأصناف لها صور.</div>'}
    ${emptyCats.length ? `<div class="st-empty" style="margin-top:10px">🗂️ أقسام فارغة: ${emptyCats.map(c => escapeHtml(c.name)).join('، ')}</div>` : ''}`;
}
