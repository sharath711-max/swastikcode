// server/routes/resources/customer.js
const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

// --- READ OPERATIONS ---
router.get('/search', (req, res) => {
  const { q } = req.query;
  const data = db.prepare(`SELECT * FROM customer WHERE (name LIKE ? OR phone LIKE ?) AND deletedon IS NULL LIMIT 10`).all(`%${q}%`, `%${q}%`);
  res.json(data);
});

router.get('/', (req, res) => {
  const data = db.prepare(`SELECT * FROM customer WHERE deletedon IS NULL`).all();
  res.json(data);
});

router.get('/:id', (req, res) => {
  const data = db.prepare(`SELECT * FROM customer WHERE id = ?`).get(req.params.id);
  res.json(data);
});

// --- CREATE OPERATIONS ---
router.post('/', (req, res) => {
  const { name, phone, notes } = req.body;
  const id = genId('customer');
  db.prepare(`INSERT INTO customer (id, name, phone, notes, created, lastmodified) VALUES (?, ?, ?, ?, ?, ?)`).run(id, name, phone, notes, now(), now());
  res.status(201).json({ id });
});

router.post('/batch', (req, res) => {
  const insert = db.prepare(`INSERT INTO customer (id, name, phone, created, lastmodified) VALUES (?, ?, ?, ?, ?)`);
  const transaction = db.transaction((list) => {
    for (const c of list) insert.run(genId('customer'), c.name, c.phone, now(), now());
  });
  transaction(req.body);
  res.json({ success: true, count: req.body.length });
});

// --- UPDATE OPERATIONS ---
router.put('/:id', (req, res) => {
  const { name, phone, notes } = req.body;
  db.prepare(`UPDATE customer SET name=?, phone=?, notes=?, lastmodified=? WHERE id=?`).run(name, phone, notes, now(), req.params.id);
  res.json({ message: 'Updated' });
});

// --- DELETE OPERATIONS (SOFT DELETE ONLY) ---
router.delete('/:id', (req, res) => {
  db.prepare(`UPDATE customer SET deletedon=? WHERE id=?`).run(now(), req.params.id);
  res.json({ message: 'Soft deleted' });
});

router.delete('/batch', (req, res) => {
  const softDel = db.prepare(`UPDATE customer SET deletedon=? WHERE id=?`);
  const transaction = db.transaction((ids) => {
    for (const id of ids) softDel.run(now(), id);
  });
  transaction(req.body.ids);
  res.json({ success: true });
});

module.exports = router;