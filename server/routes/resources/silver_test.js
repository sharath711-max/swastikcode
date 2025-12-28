// server/routes/resources/silver_test.js
const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

// --- 1. SEARCH & GET ALL ---
router.get('/', (req, res) => {
  const { q } = req.query;
  try {
    const sql = q 
      ? `SELECT s.*, c.name as customer_name 
         FROM silver_test s 
         JOIN customer c ON s.customer_id = c.id 
         WHERE (s.id LIKE ? OR c.name LIKE ?) AND s.deletedon IS NULL`
      : `SELECT s.*, c.name as customer_name 
         FROM silver_test s 
         JOIN customer c ON s.customer_id = c.id 
         WHERE s.deletedon IS NULL ORDER BY s.created DESC`;
    
    const data = q ? db.prepare(sql).all(`%${q}%`, `%${q}%`) : db.prepare(sql).all();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 2. GET ONE ---
router.get('/:id', (req, res) => {
  const row = db.prepare(`SELECT * FROM silver_test WHERE id = ?`).get(req.params.id);
  res.json(row || { error: 'Silver test record not found' });
});

// --- 3. POST ONE (Rule 7 & Rule 10 Enforcement) ---
router.post('/', (req, res) => {
  const { customer_id, total, mode_of_payment, items } = req.body;
  const jobId = genId('silver_test'); // Generates STS... prefix (18 chars)
  const ts = now();

  const transaction = db.transaction(() => {
    // Insert Silver Job
    db.prepare(`
      INSERT INTO silver_test (id, customer_id, mode_of_payment, total, status, data, created, lastmodified) 
      VALUES (?, ?, ?, ?, 'TODO', ?, ?, ?)
    `).run(jobId, customer_id, mode_of_payment, total, JSON.stringify(items), ts, ts);

    // Rule 10: Automatic Ledger Entry for Balance payments
    if (mode_of_payment === 'Balance') {
      const ledgerId = genId('credit_history'); // CRD...
      db.prepare(`
        INSERT INTO credit_history (id, customer_id, amount, created, lastmodified) 
        VALUES (?, ?, ?, ?, ?)
      `).run(ledgerId, customer_id, -total, ts, ts);
    }
  });

  try {
    transaction();
    res.status(201).json({ id: jobId, success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to create silver test: " + err.message });
  }
});

// --- 4. POST LIST (Batch Import) ---
router.post('/batch', (req, res) => {
  const insert = db.prepare(`
    INSERT INTO silver_test (id, customer_id, mode_of_payment, total, status, data, created, lastmodified) 
    VALUES (?, ?, ?, ?, 'TODO', ?, ?, ?)
  `);
  
  const batch = db.transaction((list) => {
    for (const j of list) {
      insert.run(genId('silver_test'), j.customer_id, j.mode_of_payment, j.total, JSON.stringify(j.items), now(), now());
    }
  });

  try {
    batch(req.body);
    res.json({ success: true, count: req.body.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 5. PUT ONE (Update Status/Data) ---
router.put('/:id', (req, res) => {
  const { status, total, data } = req.body;
  try {
    db.prepare(`
      UPDATE silver_test 
      SET status = COALESCE(?, status), 
          total = COALESCE(?, total), 
          data = COALESCE(?, data),
          lastmodified = ? 
      WHERE id = ?
    `).run(status, total, data ? JSON.stringify(data) : null, now(), req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 6. PUT LIST (Batch Status Update for Kanban) ---
router.put('/batch', (req, res) => {
  const { ids, status } = req.body;
  const update = db.prepare(`UPDATE silver_test SET status = ?, lastmodified = ? WHERE id = ?`);
  
  const batch = db.transaction((list) => {
    for (const id of list) update.run(status, now(), id);
  });

  try {
    batch(ids);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 7. DELETE ONE (Soft) ---
router.delete('/:id', (req, res) => {
  db.prepare(`UPDATE silver_test SET deletedon = ? WHERE id = ?`).run(now(), req.params.id);
  res.json({ success: true });
});

// --- 8. DELETE LIST (Batch Soft) ---
router.delete('/batch', (req, res) => {
  const softDel = db.prepare(`UPDATE silver_test SET deletedon = ? WHERE id = ?`);
  
  const batch = db.transaction((ids) => {
    for (const id of ids) softDel.run(now(), id);
  });

  try {
    batch(req.body.ids);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;