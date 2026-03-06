const API = '/api';
const WA = '527226859774';
const tokenKey = 'xpress_token';
const userKey = 'xpress_user';

const state = {
  token: localStorage.getItem(tokenKey),
  user: JSON.parse(localStorage.getItem(userKey) || 'null'),
  stores: [],
  promotions: [],
  banners: [],
  cart: [],
  category: 'Todas',
  search: '',
  locationLink: 'Sin ubicación'
};

const authView = document.getElementById('auth-view');
const customerView = document.getElementById('customer-view');
const cartFab = document.getElementById('cart-fab');
const cartCount = document.getElementById('cart-count');
const modal = document.getElementById('modal');
const modalContent = document.getElementById('modal-content');

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Error en API');
  return data;
}

function setSession(payload) {
  state.token = payload.token;
  state.user = payload.user;
  localStorage.setItem(tokenKey, payload.token);
  localStorage.setItem(userKey, JSON.stringify(payload.user));
}

function clearSession() {
  state.token = null;
  state.user = null;
  localStorage.removeItem(tokenKey);
  localStorage.removeItem(userKey);
  state.cart = [];
}

function money(v) { return `$${Number(v).toFixed(2)}`; }

function showAuth() {
  authView.classList.remove('hidden');
  customerView.classList.add('hidden');
  cartFab.classList.add('hidden');
  authView.innerHTML = `
  <div class="auth-wrap">
    <div class="auth-card">
      <h1>XPRESS DELIVERY</h1>
      <p>Tu delivery de confianza</p>
      <div class="tabs">
        <button class="tab active" data-auth-tab="login">Login</button>
        <button class="tab" data-auth-tab="register">Registro</button>
      </div>
      <form id="login-form" class="form-grid" style="margin-top:.8rem">
        <input type="email" name="email" placeholder="Correo" required>
        <input type="password" name="password" placeholder="Contraseña" required>
        <button class="btn btn-red" type="submit">Entrar</button>
        <small class="small">Admin por defecto: admin@xpress.com / xpressadmin</small>
      </form>
      <form id="register-form" class="form-grid hidden" style="margin-top:.8rem">
        <input name="name" placeholder="Nombre" required>
        <input type="email" name="email" placeholder="Correo" required>
        <input type="password" name="password" placeholder="Contraseña" required>
        <button class="btn btn-black" type="submit">Crear cuenta</button>
      </form>
    </div>
  </div>`;

  authView.onclick = (e) => {
    const tab = e.target.dataset.authTab;
    if (!tab) return;
    authView.querySelectorAll('[data-auth-tab]').forEach((x) => x.classList.toggle('active', x.dataset.authTab === tab));
    document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
    document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
  };

  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const payload = await api('/auth/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      setSession(payload);
      if (payload.user.role === 'admin') window.location.href = '/admin/dashboard.html';
      else initCustomer();
    } catch (err) { alert(err.message); }
  };

  document.getElementById('register-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const payload = await api('/auth/register', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
      setSession(payload);
      initCustomer();
    } catch (err) { alert(err.message); }
  };
}

function renderCustomer() {
  authView.classList.add('hidden');
  customerView.classList.remove('hidden');
  cartFab.classList.remove('hidden');
  const categories = ['Todas', 'Restaurantes', 'Supermercados', 'Farmacias', 'Mandados'];
  const stores = state.stores.filter((s) => (state.category === 'Todas' || s.category === state.category) &&
    (!state.search || s.name.toLowerCase().includes(state.search) || s.products.some((p) => p.name.toLowerCase().includes(state.search))));
  customerView.innerHTML = `
  <header class="hero">
    <div><h1>XPRESS DELIVERY</h1><p>Tu delivery de confianza</p></div>
    <button class="btn btn-red" id="logout-btn">Salir</button>
  </header>

  <section class="section">
    <div class="topbar"><h3>Hola, ${state.user.name}</h3><button class="btn" id="custom-order-btn">Pedir lo que sea</button></div>
    <div class="banner-grid">${state.banners.map((b) => `<article class="banner" style="background-image:linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,.45)),url('${b.image}')"><strong>${b.title}</strong></article>`).join('')}</div>
  </section>

  <section class="section filters">
    <input id="search" placeholder="Buscar tiendas o productos" value="${state.search}">
    <div class="tabs">${categories.map((c) => `<button class="tab ${state.category === c ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
  </section>

  <section class="section">
    <h2>Tiendas destacadas</h2>
    <div class="store-grid">${stores.map((s) => `<article class="card">
      <img loading="lazy" src="${s.image}" alt="${s.name}">
      <div class="card-body"><h3>${s.name}</h3><p class="rating">⭐ ${s.avgRating || 0} (${s.reviewsCount})</p><span class="tag">${s.deliveryTag}</span><p>${s.description}</p><button class="btn btn-red" data-store="${s.id}">Ver tienda</button></div>
    </article>`).join('')}</div>
  </section>

  <section class="section">
    <h2>Promociones</h2>
    <div class="promo-grid">${state.promotions.map((p) => `<article class="card"><div class="card-body"><h4>${p.title}</h4><p>${p.description}</p></div></article>`).join('')}</div>
  </section>

  <section class="section">
    <h2>Historial de pedidos</h2>
    <div id="orders-history" class="order-grid"></div>
  </section>
  `;

  document.getElementById('logout-btn').onclick = () => { clearSession(); showAuth(); };
  document.getElementById('search').oninput = (e) => { state.search = e.target.value.toLowerCase(); renderCustomer(); };
  customerView.querySelectorAll('[data-cat]').forEach((btn) => btn.onclick = () => { state.category = btn.dataset.cat; renderCustomer(); });
  customerView.querySelectorAll('[data-store]').forEach((btn) => btn.onclick = () => openStore(btn.dataset.store));
  document.getElementById('custom-order-btn').onclick = openCustomOrder;
  loadOrderHistory();
  updateCartCounter();
}

async function openStore(storeId) {
  const store = await api(`/stores/${storeId}`);
  modal.classList.remove('hidden');
  modalContent.innerHTML = `<div class="topbar"><h2>${store.name}</h2><button class="btn" id="close-modal">Cerrar</button></div>
    <p class="rating">⭐ ${store.avgRating} / 5</p><p>${store.description}</p>
    <div class="product-grid">${store.products.map((p) => `<article class="card"><img loading="lazy" src="${p.image}" alt="${p.name}"><div class="card-body"><h4>${p.name}</h4><p>${money(p.price)}</p><button class="btn btn-red" data-add="${p.id}">Agregar</button></div></article>`).join('')}</div>
  `;
  document.getElementById('close-modal').onclick = closeModal;
  modalContent.querySelectorAll('[data-add]').forEach((btn) => {
    btn.onclick = () => {
      const product = store.products.find((p) => p.id === btn.dataset.add);
      const found = state.cart.find((i) => i.productId === product.id);
      if (found) found.qty += 1;
      else state.cart.push({ productId: product.id, storeId: store.id, storeName: store.name, name: product.name, price: Number(product.price), qty: 1 });
      updateCartCounter();
    };
  });
}

function closeModal() { modal.classList.add('hidden'); }
modal.onclick = (e) => { if (e.target === modal) closeModal(); };

function updateCartCounter() {
  cartCount.textContent = state.cart.reduce((a, b) => a + b.qty, 0);
}

cartFab.onclick = () => {
  if (!state.cart.length) return alert('Tu carrito está vacío');
  const groups = {};
  for (const item of state.cart) {
    groups[item.storeId] ||= { storeName: item.storeName, items: [] };
    groups[item.storeId].items.push(item);
  }
  const firstGroup = Object.entries(groups)[0];
  if (!firstGroup) return;
  const [storeId, group] = firstGroup;
  const total = group.items.reduce((a, b) => a + b.price * b.qty, 0);
  modal.classList.remove('hidden');
  modalContent.innerHTML = `
    <div class="topbar"><h2>Carrito</h2><button class="btn" id="close-modal">Cerrar</button></div>
    <div class="list">${group.items.map((i) => `<div class="list-item"><div><strong>${i.name}</strong><div class="small">${money(i.price)}</div></div><div><button data-q="-1" data-id="${i.productId}">-</button> ${i.qty} <button data-q="1" data-id="${i.productId}">+</button></div></div>`).join('')}</div>
    <p><strong>Total: ${money(total)}</strong></p>
    <form id="checkout-form" class="form-grid">
      <input name="name" required placeholder="Nombre">
      <input name="phone" required placeholder="Teléfono">
      <textarea name="notes" placeholder="Notas de entrega"></textarea>
      <button type="button" class="btn" id="loc-btn">Usar mi ubicación</button>
      <small class="small" id="loc-status">${state.locationLink}</small>
      <button class="btn btn-red" type="submit">Enviar pedido</button>
    </form>
  `;
  document.getElementById('close-modal').onclick = closeModal;

  modalContent.querySelectorAll('[data-q]').forEach((btn) => {
    btn.onclick = () => {
      const item = state.cart.find((x) => x.productId === btn.dataset.id);
      item.qty += Number(btn.dataset.q);
      if (item.qty <= 0) state.cart = state.cart.filter((x) => x.productId !== btn.dataset.id);
      updateCartCounter();
      cartFab.onclick();
    };
  });

  document.getElementById('loc-btn').onclick = () => {
    if (!navigator.geolocation) return;
    const status = document.getElementById('loc-status');
    status.textContent = 'Obteniendo ubicación...';
    navigator.geolocation.getCurrentPosition((pos) => {
      state.locationLink = `https://maps.google.com/?q=${pos.coords.latitude},${pos.coords.longitude}`;
      status.textContent = state.locationLink;
    }, () => { status.textContent = 'No disponible'; });
  };

  document.getElementById('checkout-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const order = await api('/orders', {
      method: 'POST',
      body: JSON.stringify({ storeId, items: group.items, ...fd, locationLink: state.locationLink })
    });

    const lines = order.items.map((i) => `• ${i.name} x ${i.qty}`).join('\n');
    const message = `Pedido Xpress 🚀\n\nCliente: ${order.name}\nTeléfono: ${order.phone}\n\nComercio:\n${group.storeName}\n\nPedido:\n${lines}\n\nNotas de entrega:\n${order.notes || 'Sin notas'}\n\nUbicación:\n${order.locationLink}`;
    window.open(`https://wa.me/${WA}?text=${encodeURIComponent(message)}`, '_blank');
    state.cart = [];
    updateCartCounter();
    closeModal();
    loadOrderHistory();
  };
};

function openCustomOrder() {
  modal.classList.remove('hidden');
  modalContent.innerHTML = `
    <div class="topbar"><h2>Pedir lo que sea</h2><button class="btn" id="close-modal">Cerrar</button></div>
    <form id="custom-form" class="form-grid">
      <textarea name="request" required placeholder="Ej. Comprar pastel en Costco"></textarea>
      <input name="name" required placeholder="Nombre">
      <input name="phone" required placeholder="Teléfono">
      <button class="btn btn-red" type="submit">Enviar por WhatsApp</button>
    </form>
  `;
  document.getElementById('close-modal').onclick = closeModal;
  document.getElementById('custom-form').onsubmit = (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    const message = `Pedido personalizado XPRESS 🚀\n\nCliente: ${payload.name}\nTeléfono: ${payload.phone}\n\nSolicitud:\n${payload.request}`;
    window.open(`https://wa.me/${WA}?text=${encodeURIComponent(message)}`, '_blank');
  };
}

async function loadOrderHistory() {
  const orders = await api('/orders');
  const container = document.getElementById('orders-history');
  container.innerHTML = orders.map((o) => `<article class="card"><div class="card-body"><h4>${o.storeName}</h4><p>${new Date(o.createdAt).toLocaleString()}</p><p>Estado: <strong>${o.status}</strong></p><p>Total: ${money(o.total)}</p><button class="btn" data-review="${o.id}:${o.storeId}">Dejar reseña</button></div></article>`).join('');
  container.querySelectorAll('[data-review]').forEach((btn) => btn.onclick = () => openReview(btn.dataset.review));
}

function openReview(pair) {
  const [orderId, storeId] = pair.split(':');
  modal.classList.remove('hidden');
  modalContent.innerHTML = `
    <div class="topbar"><h2>Calificar tienda</h2><button class="btn" id="close-modal">Cerrar</button></div>
    <form id="review-form" class="form-grid">
      <select name="rating" required><option value="5">5 ⭐</option><option value="4">4 ⭐</option><option value="3">3 ⭐</option><option value="2">2 ⭐</option><option value="1">1 ⭐</option></select>
      <textarea name="comment" required placeholder="Escribe tu comentario"></textarea>
      <button class="btn btn-red" type="submit">Guardar reseña</button>
    </form>
  `;
  document.getElementById('close-modal').onclick = closeModal;
  document.getElementById('review-form').onsubmit = async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    await api('/reviews', { method: 'POST', body: JSON.stringify({ orderId, storeId, ...payload }) });
    closeModal();
    await loadBaseData();
    renderCustomer();
  };
}

async function loadBaseData() {
  const [stores, promotions, banners] = await Promise.all([api('/stores'), api('/promotions'), api('/banners')]);
  state.stores = stores;
  state.promotions = promotions;
  state.banners = banners;
}

async function initCustomer() {
  await loadBaseData();
  renderCustomer();
}

(async function init() {
  if (!state.token || !state.user) return showAuth();
  try {
    const session = await api('/session');
    state.user = session.user;
    localStorage.setItem(userKey, JSON.stringify(session.user));
    if (session.user.role === 'admin') window.location.href = '/admin/dashboard.html';
    else initCustomer();
  } catch {
    clearSession();
    showAuth();
  }
})();
