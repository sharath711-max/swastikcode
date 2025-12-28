const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

// --- 1. SEARCH & GET ALL ---
router.get('/', (req, res) => {
  const data = db.prepare(`
    SELECT w.*, c.name as customer_name 
    FROM weight_loss_history w 
    JOIN customer c ON w.customer_id = c.id 
    WHERE w.deletedon IS NULL ORDER BY w.created DESC
  `).all();
  res.json(data);
});

// --- 2. POST ONE (Record Loss) ---
router.post('/', (req, res) => {
  const { customer_id, amount, reason } = req.body;
  const id = genId('weight_loss_history'); // WLH...
  const ts = now();

  try {
    db.prepare(`
      INSERT INTO weight_loss_history (id, customer_id, amount, reason, created, lastmodified) 
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, customer_id, amount, reason, ts, ts);
    res.status(201).json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 3. DELETE LIST (Batch Archival) ---
router.delete('/batch', (req, res) => {
  const softDel = db.prepare(`UPDATE weight_loss_history SET deletedon = ? WHERE id = ?`);
  const batchTx = db.transaction((ids) => {
    for (const id of ids) softDel.run(now(), id);
  });
  batchTx(req.body.ids);
  res.json({ success: true });
});

module.exports = router;