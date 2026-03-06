const API = '/api';
const token = localStorage.getItem('xpress_token');
const user = JSON.parse(localStorage.getItem('xpress_user') || 'null');

const views = ['overview', 'stores', 'products', 'promotions', 'banners', 'orders', 'reviews'];
let data = { stores: [], promotions: [], banners: [], orders: [], reviews: [], users: [] };

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(payload.error || 'Error');
  return payload;
}

function switchView(view) {
  views.forEach((v) => document.getElementById(v).classList.toggle('hidden', v !== view));
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
}

function byId(id) { return document.getElementById(id); }

function renderOverview() {
  byId('overview').innerHTML = `
  <h1>Dashboard</h1>
  <div class="grid" style="grid-template-columns: repeat(auto-fit, minmax(180px,1fr));">
    <article class="card"><h3>${data.stores.length}</h3><p>Tiendas</p></article>
    <article class="card"><h3>${data.stores.reduce((a,s)=>a+s.products.length,0)}</h3><p>Productos</p></article>
    <article class="card"><h3>${data.promotions.length}</h3><p>Promociones</p></article>
    <article class="card"><h3>${data.orders.length}</h3><p>Pedidos</p></article>
    <article class="card"><h3>${data.reviews.length}</h3><p>Reseñas</p></article>
    <article class="card"><h3>${data.users.length}</h3><p>Usuarios</p></article>
  </div>`;
}

function renderStores() {
  byId('stores').innerHTML = `
  <h2>Gestor de tiendas</h2>
  <form id="store-form" class="card grid">
    <input name="name" required placeholder="Nombre tienda">
    <select name="category"><option>Restaurantes</option><option>Supermercados</option><option>Farmacias</option><option>Mandados</option></select>
    <input name="description" required placeholder="Descripción">
    <input name="deliveryTag" required placeholder="Etiqueta entrega">
    <input name="image" required placeholder="URL imagen">
    <button class="btn btn-accent" type="submit">Guardar</button>
  </form>
  <div class="grid">${data.stores.map((s) => `<div class="list-item"><div><strong>${s.name}</strong><p>${s.category} · ${s.deliveryTag}</p></div><div class="actions"><button class="btn btn-dark" data-edit-store="${s.id}">Editar</button><button class="btn" data-delete-store="${s.id}">Eliminar</button></div></div>`).join('')}</div>`;

  byId('store-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    const editing = e.target.dataset.editing;
    if (editing) await api(`/admin/stores/${editing}`, { method: 'PUT', body: JSON.stringify(fd) });
    else await api('/admin/stores', { method: 'POST', body: JSON.stringify(fd) });
    await loadAll();
    render();
  };
}

function renderProducts() {
  const options = data.stores.map((s) => `<option value="${s.id}">${s.name}</option>`).join('');
  const products = data.stores.flatMap((s) => s.products.map((p) => ({ ...p, storeName: s.name })));
  byId('products').innerHTML = `
  <h2>Gestor de productos</h2>
  <form id="product-form" class="card grid">
    <select name="storeId" required>${options}</select>
    <input name="name" required placeholder="Nombre producto">
    <input name="price" type="number" required placeholder="Precio">
    <input name="image" required placeholder="URL imagen">
    <button class="btn btn-accent" type="submit">Guardar</button>
  </form>
  <div class="grid">${products.map((p) => `<div class="list-item"><div><strong>${p.name}</strong><p>${p.storeName} · $${Number(p.price).toFixed(2)}</p></div><div class="actions"><button class="btn" data-delete-product="${p.id}">Eliminar</button></div></div>`).join('')}</div>`;

  byId('product-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    await api('/admin/products', { method: 'POST', body: JSON.stringify(fd) });
    await loadAll();
    render();
  };
}

function renderPromotions() {
  byId('promotions').innerHTML = `
  <h2>Promociones</h2>
  <form id="promo-form" class="card grid">
    <input name="title" required placeholder="Título">
    <textarea name="description" required placeholder="Descripción"></textarea>
    <label><input type="checkbox" name="enabled" checked> Habilitada</label>
    <button class="btn btn-accent" type="submit">Guardar</button>
  </form>
  <div class="grid">${data.promotions.map((p) => `<div class="list-item"><div><strong>${p.title}</strong><p>${p.description}</p><small>${p.enabled ? 'Habilitada' : 'Deshabilitada'}</small></div><div class="actions"><button class="btn btn-dark" data-toggle-promo="${p.id}">${p.enabled ? 'Deshabilitar' : 'Habilitar'}</button><button class="btn" data-delete-promo="${p.id}">Eliminar</button></div></div>`).join('')}</div>`;
  byId('promo-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    fd.enabled = Boolean(fd.enabled);
    await api('/admin/promotions', { method: 'POST', body: JSON.stringify(fd) });
    await loadAll();
    render();
  };
}

function renderBanners() {
  byId('banners').innerHTML = `
  <h2>Banners</h2>
  <form id="banner-form" class="card grid">
    <input name="title" required placeholder="Título">
    <input name="image" required placeholder="URL imagen">
    <button class="btn btn-accent" type="submit">Guardar</button>
  </form>
  <div class="grid">${data.banners.map((b) => `<div class="list-item"><div><strong>${b.title}</strong><p>${b.image}</p></div><div class="actions"><button class="btn" data-delete-banner="${b.id}">Eliminar</button></div></div>`).join('')}</div>`;
  byId('banner-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    await api('/admin/banners', { method: 'POST', body: JSON.stringify(fd) });
    await loadAll();
    render();
  };
}

function renderOrders() {
  byId('orders').innerHTML = `
  <h2>Historial de pedidos</h2>
  <div class="grid">${data.orders.map((o) => `<article class="card"><h4>${o.storeName}</h4><p>${new Date(o.createdAt).toLocaleString()}</p><p>Total: $${o.total.toFixed(2)}</p><p>Estado: <strong>${o.status}</strong></p><select data-order-status="${o.id}"><option ${o.status==='Pendiente'?'selected':''}>Pendiente</option><option ${o.status==='En camino'?'selected':''}>En camino</option><option ${o.status==='Entregado'?'selected':''}>Entregado</option></select></article>`).join('')}</div>`;
}

function renderReviews() {
  byId('reviews').innerHTML = `<h2>Reseñas de clientes</h2><div class="grid">${data.reviews.map((r) => `<article class="card"><h4>${r.storeName}</h4><p>⭐ ${r.rating} · ${r.userName}</p><p>${r.comment}</p><small>${r.date}</small></article>`).join('')}</div>`;
}

function render() {
  renderOverview();
  renderStores();
  renderProducts();
  renderPromotions();
  renderBanners();
  renderOrders();
  renderReviews();
}

async function loadAll() {
  const [stores, promotionsAll, banners, orders, reviews, users] = await Promise.all([
    api('/stores'),
    api('/admin/promotions'),
    api('/admin/banners'),
    api('/orders'),
    api('/reviews'),
    api('/admin/users')
  ]);
  data = { stores, promotions: promotionsAll, banners, orders, reviews, users };
}

document.body.addEventListener('click', async (e) => {
  const view = e.target.dataset.view;
  if (view) switchView(view);

  if (e.target.dataset.deleteStore) {
    await api(`/admin/stores/${e.target.dataset.deleteStore}`, { method: 'DELETE' });
    await loadAll(); render();
  }

  if (e.target.dataset.editStore) {
    switchView('stores');
    const store = data.stores.find((s) => s.id === e.target.dataset.editStore);
    const form = byId('store-form');
    form.name.value = store.name;
    form.category.value = store.category;
    form.description.value = store.description;
    form.deliveryTag.value = store.deliveryTag;
    form.image.value = store.image;
    form.dataset.editing = store.id;
  }

  if (e.target.dataset.deleteProduct) {
    await api(`/admin/products/${e.target.dataset.deleteProduct}`, { method: 'DELETE' });
    await loadAll(); render();
  }

  if (e.target.dataset.deletePromo) {
    await api(`/admin/promotions/${e.target.dataset.deletePromo}`, { method: 'DELETE' });
    await loadAll(); render();
  }

  if (e.target.dataset.togglePromo) {
    const promo = data.promotions.find((x) => x.id === e.target.dataset.togglePromo);
    await api(`/admin/promotions/${promo.id}`, { method: 'PUT', body: JSON.stringify({ enabled: !promo.enabled }) });
    await loadAll(); render();
  }

  if (e.target.dataset.deleteBanner) {
    await api(`/admin/banners/${e.target.dataset.deleteBanner}`, { method: 'DELETE' });
    await loadAll(); render();
  }
});

document.body.addEventListener('change', async (e) => {
  if (e.target.dataset.orderStatus) {
    await api(`/orders/${e.target.dataset.orderStatus}`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) });
    await loadAll(); render();
  }
});

byId('logout').onclick = () => {
  localStorage.removeItem('xpress_token');
  localStorage.removeItem('xpress_user');
  window.location.href = '/';
};

(async function init() {
  if (!token || !user) return (window.location.href = '/');
  try {
    const me = await api('/session');
    if (me.user.role !== 'admin') return (window.location.href = '/');
    await loadAll();
    render();
  } catch {
    window.location.href = '/';
  }
})();
