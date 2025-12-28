// server/routes/resources/gold_test.js
const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

// 1. Search & GetAll
router.get('/', (req, res) => {
  const { q } = req.query;
  const sql = q 
    ? `SELECT * FROM gold_test WHERE (id LIKE ? OR customer_id LIKE ?) AND deletedon IS NULL`
    : `SELECT * FROM gold_test WHERE deletedon IS NULL ORDER BY created DESC`;
  const data = q ? db.prepare(sql).all(`%${q}%`, `%${q}%`) : db.prepare(sql).all();
  res.json(data);
});

// 2. GetOne
router.get('/:id', (req, res) => {
  const row = db.prepare(`SELECT * FROM gold_test WHERE id = ?`).get(req.params.id);
  res.json(row || { error: 'Not found' });
});

// 3. PostOne (with Rule 10 Ledger Sync)
router.post('/', (req, res) => {
  const { customer_id, total, mode_of_payment, items } = req.body;
  const jobId = genId('gold_test');
  const ts = now();

  const transaction = db.transaction(() => {
    db.prepare(`INSERT INTO gold_test (id, customer_id, mode_of_payment, total, status, data, created, lastmodified) VALUES (?, ?, ?, ?, 'TODO', ?, ?, ?)`)
      .run(jobId, customer_id, mode_of_payment, total, JSON.stringify(items), ts, ts);

    if (mode_of_payment === 'Balance') {
      db.prepare(`INSERT INTO credit_history (id, customer_id, amount, created, lastmodified) VALUES (?, ?, ?, ?, ?)`).run(genId('credit_history'), customer_id, -total, ts, ts);
    }
  });
  transaction();
  res.status(201).json({ id: jobId });
});

// 4. PostList (Batch Import)
router.post('/batch', (req, res) => {
  const insert = db.prepare(`INSERT INTO gold_test (id, customer_id, mode_of_payment, total, status, data, created, lastmodified) VALUES (?, ?, ?, ?, 'TODO', ?, ?, ?)`);
  const batch = db.transaction((list) => {
    for (const j of list) insert.run(genId('gold_test'), j.customer_id, j.mode, j.total, JSON.stringify(j.items), now(), now());
  });
  batch(req.body);
  res.json({ success: true, count: req.body.length });
});

// 5. PutOne
router.put('/:id', (req, res) => {
  const { status, total } = req.body;
  db.prepare(`UPDATE gold_test SET status = ?, total = ?, lastmodified = ? WHERE id = ?`)
    .run(status, total, now(), req.params.id);
  res.json({ success: true });
});

// 6. PutList (Batch Status Update)
router.put('/batch', (req, res) => {
  const { ids, status } = req.body;
  const update = db.prepare(`UPDATE gold_test SET status = ?, lastmodified = ? WHERE id = ?`);
  const batch = db.transaction((list) => {
    for (const id of list) update.run(status, now(), id);
  });
  batch(ids);
  res.json({ success: true });
});

// 7. DeleteOne (Soft)
router.delete('/:id', (req, res) => {
  db.prepare(`UPDATE gold_test SET deletedon = ? WHERE id = ?`).run(now(), req.params.id);
  res.json({ success: true });
});

// 8. DeleteList (Batch Soft)
router.delete('/batch', (req, res) => {
  const softDel = db.prepare(`UPDATE gold_test SET deletedon = ? WHERE id = ?`);
  const batch = db.transaction((ids) => {
    for (const id of ids) softDel.run(now(), id);
  });
  batch(req.body.ids);
  res.json({ success: true });
});

module.exports = router;