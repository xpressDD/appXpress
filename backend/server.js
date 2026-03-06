const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(__dirname, 'data.json');
const sessions = new Map();

function readData() {
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function json(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
  });
  res.end(JSON.stringify(payload));
}

function sendFile(res, filePath) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml'
  };
  res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
  });
}

function authUser(req, data) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  const userId = token ? sessions.get(token) : null;
  if (!userId) return null;
  return data.users.find((u) => u.id === userId) || null;
}

function requireRole(req, res, data, role) {
  const user = authUser(req, data);
  if (!user) {
    json(res, 401, { error: 'No autenticado' });
    return null;
  }
  if (role && user.role !== role) {
    json(res, 403, { error: 'No autorizado' });
    return null;
  }
  return user;
}

function storeWithComputed(data, store) {
  const products = data.products.filter((p) => p.storeId === store.id);
  const reviews = data.reviews.filter((r) => r.storeId === store.id);
  const avgRating = reviews.length ? Number((reviews.reduce((a, b) => a + Number(b.rating), 0) / reviews.length).toFixed(1)) : 0;
  return { ...store, products, reviewsCount: reviews.length, avgRating };
}

async function handleApi(req, res, url) {
  const data = readData();
  const { pathname, searchParams } = url;

  if (req.method === 'OPTIONS') return json(res, 200, {});

  if (pathname === '/api/health') return json(res, 200, { ok: true });

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await parseBody(req);
    const user = data.users.find((u) => u.email.toLowerCase() === String(body.email || '').toLowerCase() && u.password === body.password);
    if (!user) return json(res, 401, { error: 'Credenciales inválidas' });
    const token = crypto.randomUUID();
    sessions.set(token, user.id);
    return json(res, 200, { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  }

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const body = await parseBody(req);
    if (!body.name || !body.email || !body.password) return json(res, 400, { error: 'Campos requeridos' });
    const exists = data.users.some((u) => u.email.toLowerCase() === body.email.toLowerCase());
    if (exists) return json(res, 409, { error: 'El correo ya existe' });
    const user = { id: crypto.randomUUID(), name: body.name, email: body.email, password: body.password, role: 'customer' };
    data.users.push(user);
    writeData(data);
    const token = crypto.randomUUID();
    sessions.set(token, user.id);
    return json(res, 201, { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  }

  if (pathname === '/api/session' && req.method === 'GET') {
    const user = authUser(req, data);
    if (!user) return json(res, 401, { error: 'No autenticado' });
    return json(res, 200, { user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  }

  if (pathname === '/api/banners' && req.method === 'GET') return json(res, 200, data.banners);
  if (pathname === '/api/promotions' && req.method === 'GET') return json(res, 200, data.promotions.filter((p) => p.enabled));

  if (pathname === '/api/stores' && req.method === 'GET') {
    const q = String(searchParams.get('q') || '').toLowerCase();
    const category = searchParams.get('category');
    const stores = data.stores
      .filter((s) => !category || category === 'Todas' || s.category === category)
      .map((s) => storeWithComputed(data, s))
      .filter((s) => {
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || s.products.some((p) => p.name.toLowerCase().includes(q));
      });
    return json(res, 200, stores);
  }

  if (pathname.startsWith('/api/stores/') && req.method === 'GET') {
    const storeId = pathname.split('/').pop();
    const store = data.stores.find((s) => s.id === storeId);
    if (!store) return json(res, 404, { error: 'Tienda no encontrada' });
    const full = storeWithComputed(data, store);
    full.reviews = data.reviews.filter((r) => r.storeId === store.id);
    return json(res, 200, full);
  }

  if (pathname === '/api/orders' && req.method === 'POST') {
    const user = requireRole(req, res, data, 'customer');
    if (!user) return;
    const body = await parseBody(req);
    if (!body.storeId || !Array.isArray(body.items) || !body.items.length) return json(res, 400, { error: 'Pedido inválido' });
    const store = data.stores.find((s) => s.id === body.storeId);
    if (!store) return json(res, 404, { error: 'Tienda no encontrada' });

    const orderItems = body.items.map((item) => {
      const product = data.products.find((p) => p.id === item.productId && p.storeId === body.storeId);
      if (!product) return null;
      const qty = Math.max(1, Number(item.qty || 1));
      return { productId: product.id, name: product.name, qty, price: Number(product.price) };
    }).filter(Boolean);

    if (!orderItems.length) return json(res, 400, { error: 'Items inválidos' });

    const total = orderItems.reduce((acc, i) => acc + i.price * i.qty, 0);
    const order = {
      id: crypto.randomUUID(),
      userId: user.id,
      storeId: body.storeId,
      items: orderItems,
      total,
      name: body.name || user.name,
      phone: body.phone || '',
      notes: body.notes || '',
      locationLink: body.locationLink || 'Sin ubicación',
      status: 'Pendiente',
      createdAt: new Date().toISOString()
    };
    data.orders.push(order);
    writeData(data);
    return json(res, 201, order);
  }

  if (pathname === '/api/orders' && req.method === 'GET') {
    const user = requireRole(req, res, data);
    if (!user) return;
    const orders = (user.role === 'admin' ? data.orders : data.orders.filter((o) => o.userId === user.id)).map((o) => ({
      ...o,
      storeName: data.stores.find((s) => s.id === o.storeId)?.name || 'Tienda'
    }));
    return json(res, 200, orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  }

  if (pathname.startsWith('/api/orders/') && req.method === 'PUT') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    const body = await parseBody(req);
    const order = data.orders.find((o) => o.id === id);
    if (!order) return json(res, 404, { error: 'Pedido no encontrado' });
    order.status = body.status || order.status;
    writeData(data);
    return json(res, 200, order);
  }

  if (pathname === '/api/reviews' && req.method === 'GET') {
    const reviews = data.reviews.map((r) => ({
      ...r,
      storeName: data.stores.find((s) => s.id === r.storeId)?.name || 'Tienda',
      userName: data.users.find((u) => u.id === r.userId)?.name || 'Cliente'
    }));
    return json(res, 200, reviews.sort((a, b) => new Date(b.date) - new Date(a.date)));
  }

  if (pathname === '/api/reviews' && req.method === 'POST') {
    const user = requireRole(req, res, data, 'customer');
    if (!user) return;
    const body = await parseBody(req);
    const rating = Number(body.rating);
    if (!body.storeId || rating < 1 || rating > 5 || !body.comment) return json(res, 400, { error: 'Review inválida' });

    const review = {
      id: crypto.randomUUID(),
      storeId: body.storeId,
      orderId: body.orderId || null,
      userId: user.id,
      rating,
      comment: body.comment,
      date: new Date().toISOString().slice(0, 10)
    };
    data.reviews.push(review);
    writeData(data);
    return json(res, 201, review);
  }

  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    return json(res, 200, data.users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })));
  }


  if (pathname === '/api/admin/promotions' && req.method === 'GET') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    return json(res, 200, data.promotions);
  }

  if (pathname === '/api/admin/banners' && req.method === 'GET') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    return json(res, 200, data.banners);
  }

  if (pathname === '/api/admin/stores' && req.method === 'POST') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const body = await parseBody(req);
    const store = { id: crypto.randomUUID(), ...body };
    data.stores.push(store);
    writeData(data);
    return json(res, 201, store);
  }

  if (pathname.startsWith('/api/admin/stores/') && req.method === 'PUT') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    const body = await parseBody(req);
    const store = data.stores.find((s) => s.id === id);
    if (!store) return json(res, 404, { error: 'No encontrada' });
    Object.assign(store, body);
    writeData(data);
    return json(res, 200, store);
  }

  if (pathname.startsWith('/api/admin/stores/') && req.method === 'DELETE') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    data.stores = data.stores.filter((s) => s.id !== id);
    data.products = data.products.filter((p) => p.storeId !== id);
    writeData(data);
    return json(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/products' && req.method === 'POST') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const body = await parseBody(req);
    const product = { id: crypto.randomUUID(), ...body, price: Number(body.price) };
    data.products.push(product);
    writeData(data);
    return json(res, 201, product);
  }

  if (pathname.startsWith('/api/admin/products/') && req.method === 'PUT') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    const body = await parseBody(req);
    const product = data.products.find((p) => p.id === id);
    if (!product) return json(res, 404, { error: 'No encontrado' });
    Object.assign(product, body, { price: Number(body.price ?? product.price) });
    writeData(data);
    return json(res, 200, product);
  }

  if (pathname.startsWith('/api/admin/products/') && req.method === 'DELETE') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    data.products = data.products.filter((p) => p.id !== id);
    writeData(data);
    return json(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/promotions' && req.method === 'POST') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const body = await parseBody(req);
    const promo = { id: crypto.randomUUID(), ...body, enabled: Boolean(body.enabled) };
    data.promotions.push(promo);
    writeData(data);
    return json(res, 201, promo);
  }

  if (pathname.startsWith('/api/admin/promotions/') && req.method === 'PUT') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    const body = await parseBody(req);
    const promo = data.promotions.find((p) => p.id === id);
    if (!promo) return json(res, 404, { error: 'No encontrada' });
    Object.assign(promo, body, body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {});
    writeData(data);
    return json(res, 200, promo);
  }

  if (pathname.startsWith('/api/admin/promotions/') && req.method === 'DELETE') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    data.promotions = data.promotions.filter((p) => p.id !== id);
    writeData(data);
    return json(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/banners' && req.method === 'POST') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const body = await parseBody(req);
    const banner = { id: crypto.randomUUID(), ...body };
    data.banners.push(banner);
    writeData(data);
    return json(res, 201, banner);
  }

  if (pathname.startsWith('/api/admin/banners/') && req.method === 'PUT') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    const body = await parseBody(req);
    const banner = data.banners.find((b) => b.id === id);
    if (!banner) return json(res, 404, { error: 'No encontrado' });
    Object.assign(banner, body);
    writeData(data);
    return json(res, 200, banner);
  }

  if (pathname.startsWith('/api/admin/banners/') && req.method === 'DELETE') {
    const user = requireRole(req, res, data, 'admin');
    if (!user) return;
    const id = pathname.split('/').pop();
    data.banners = data.banners.filter((b) => b.id !== id);
    writeData(data);
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'Ruta no encontrada' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      return sendFile(res, path.join(ROOT, 'frontend', 'index.html'));
    }

    if (url.pathname === '/admin' || url.pathname === '/admin/' || url.pathname === '/admin/dashboard.html') {
      return sendFile(res, path.join(ROOT, 'admin', 'dashboard.html'));
    }

    const safePath = path.normalize(url.pathname).replace(/^\/+/, '');
    const tryPaths = [
      path.join(ROOT, safePath),
      path.join(ROOT, 'frontend', safePath),
      path.join(ROOT, 'admin', safePath)
    ];

    const found = tryPaths.find((p) => p.startsWith(ROOT) && fs.existsSync(p) && fs.statSync(p).isFile());
    if (found) return sendFile(res, found);

    res.writeHead(404);
    res.end('Not found');
  } catch (error) {
    json(res, 500, { error: 'Error interno', detail: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`XPRESS DELIVERY running on http://localhost:${PORT}`);
});
