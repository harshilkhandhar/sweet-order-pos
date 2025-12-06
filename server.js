const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'orders.json');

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

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'order.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
