const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const XLSX = require('xlsx');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'orders.json');
const SWEETS_FILE = path.join(__dirname, 'sweets.json');

async function readOrders() {
  try {
    const content = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(content || '[]');
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function writeOrders(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

app.get('/api/orders', async (req, res) => {
  try {
    const orders = await readOrders();
    res.json(orders);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to read orders' });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload.customerName || !payload.mobile || !Array.isArray(payload.items)) {
      return res.status(400).json({ error: 'Invalid order. customerName, mobile and items[] required.' });
    }
    const orders = await readOrders();
    const newOrder = {
      id: uuidv4(),
      customerName: payload.customerName,
      mobile: payload.mobile,
      notes: payload.notes || '',
      orderDate: payload.orderDate || new Date().toISOString(),
      items: payload.items.map(i => ({
        sweetName: i.sweetName || '',
        price: Number(i.price) || 0,
        weight: i.weight || '',
        quantity: Number(i.quantity) || 0,
        lineTotal: (Number(i.price) || 0) * (Number(i.quantity) || 0)
      }))
    };
    orders.push(newOrder);
    await writeOrders(orders);
    res.status(201).json(newOrder);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to save order' });
  }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    const id = req.params.id;
    let orders = await readOrders();
    const before = orders.length;
    orders = orders.filter(o => o.id !== id);
    if (orders.length === before) return res.status(404).json({ error: 'Order not found' });
    await writeOrders(orders);
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

app.get('/api/orders/export', async (req, res) => {
  try {
    const orders = await readOrders();
    const rows = [];
    orders.forEach(o => {
      if (o.items && o.items.length) {
        o.items.forEach(i => {
          rows.push({
            'Customer Name': o.customerName || '',
            Mobile: o.mobile,
            Notes: o.notes || '',
            'Order Date': o.orderDate || '',
            Sweet: i.sweetName || '',
            Weight: i.weight || '',
            Quantity: i.quantity || 0,
            'Unit Price': i.price || 0,
            'Line Total': i.lineTotal || 0
          });
        });
      } else {
        rows.push({
          'Customer Name': o.customerName || '',
          Mobile: o.mobile,
          Notes: o.notes || '',
          'Order Date': o.orderDate || '',
          Sweet: '',
          Weight: '',
          Quantity: '',
          'Unit Price': '',
          'Line Total': ''
        });
      }
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Orders');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="orders.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to export' });
  }
});

// --- Sweets CRUD ---
async function readSweets() {
  try {
    const content = await fs.readFile(SWEETS_FILE, 'utf8');
    return JSON.parse(content || '[]');
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}
async function writeSweets(data) {
  await fs.writeFile(SWEETS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

app.get('/api/sweets', async (req, res) => {
  try { res.json(await readSweets()); }
  catch (e) { console.error(e); res.status(500).json({ error: 'Failed to read sweets' }); }
});

app.post('/api/sweets', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload.name || !payload.price250 || !payload.price500) {
      return res.status(400).json({ error: 'name, price250, price500 required' });
    }
    const sweets = await readSweets();
    sweets.push({ name: payload.name, price250: Number(payload.price250), price500: Number(payload.price500) });
    await writeSweets(sweets);
    res.status(201).json(sweets[sweets.length - 1]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Failed to add sweet' }); }
});

app.put('/api/sweets/:index', async (req, res) => {
  try {
    const idx = Number(req.params.index);
    const payload = req.body;
    const sweets = await readSweets();
    if (idx < 0 || idx >= sweets.length) return res.status(404).json({ error: 'Sweet not found' });
    sweets[idx] = { name: payload.name, price250: Number(payload.price250), price500: Number(payload.price500) };
    await writeSweets(sweets);
    res.json(sweets[idx]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Failed to update sweet' }); }
});

app.delete('/api/sweets/:index', async (req, res) => {
  try {
    const idx = Number(req.params.index);
    const sweets = await readSweets();
    if (idx < 0 || idx >= sweets.length) return res.status(404).json({ error: 'Sweet not found' });
    sweets.splice(idx, 1);
    await writeSweets(sweets);
    res.json({ success: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Failed to delete sweet' }); }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'order.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
