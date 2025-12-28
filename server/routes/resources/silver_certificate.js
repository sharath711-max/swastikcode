const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

// --- 1. SEARCH & GET ALL ---
// Fetches all issued silver certificates for the audit history.
router.get('/', (req, res) => {
  const { q } = req.query;
  try {
    const sql = q 
      ? `SELECT sc.*, c.name as customer_name 
         FROM silver_certificate sc 
         JOIN customer c ON sc.customer_id = c.id 
         WHERE (sc.id LIKE ? OR c.name LIKE ?) AND sc.deletedon IS NULL`
      : `SELECT sc.*, c.name as customer_name 
         FROM silver_certificate sc 
         JOIN customer c ON sc.customer_id = c.id 
         WHERE sc.deletedon IS NULL ORDER BY sc.created DESC`;
    
    const data = q ? db.prepare(sql).all(`%${q}%`, `%${q}%`) : db.prepare(sql).all();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 2. GET ONE ---
// Used for the Certificate Preview and Printing screens.
router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT sc.*, c.name as customer_name, c.phone as customer_phone
    FROM silver_certificate sc
    JOIN customer c ON sc.customer_id = c.id
    WHERE sc.id = ?
  `).get(req.params.id);
  
  res.json(row || { error: 'Silver certificate not found' });
});

// --- 3. POST ONE (Finalize/Issue Certificate) ---
// Rule 11 Enforcement: Converts a Silver Test Job into an Immutable Snapshot.
router.post('/', (req, res) => {
  const { test_id, customer_id, mode_of_payment, total, gst, total_tax, data } = req.body;
  const certId = genId('silver_certificate'); // Generates SCR... (18 chars)
  const ts = now();

  const issueTx = db.transaction(() => {
    // 1. Create the permanent snapshot
    db.prepare(`
      INSERT INTO silver_certificate (id, customer_id, mode_of_payment, total, gst, total_tax, status, data, created, lastmodified)
      VALUES (?, ?, ?, ?, ?, ?, 'DONE', ?, ?, ?)
    `).run(certId, customer_id, mode_of_payment, total, gst || 0, total_tax || 0, JSON.stringify(data), ts, ts);

    // 2. Mark the source job as DONE to remove it from the active Kanban board
    if (test_id) {
      db.prepare(`UPDATE silver_test SET status = 'DONE', lastmodified = ? WHERE id = ?`)
        .run(ts, test_id);
    }
  });

  try {
    issueTx();
    res.status(201).json({ id: certId, success: true });
  } catch (err) {
    res.status(500).json({ error: "Issuance failed: " + err.message });
  }
});

// --- 4. POST LIST (Batch Issuance) ---
// Used when an operator finalizes multiple silver items at once.
router.post('/batch', (req, res) => {
  const certificates = req.body; // Array of cert objects
  const ts = now();
  
  const insertStmt = db.prepare(`
    INSERT INTO silver_certificate (id, customer_id, mode_of_payment, total, status, data, created, lastmodified)
    VALUES (?, ?, ?, ?, 'DONE', ?, ?, ?)
  `);

  const batchTx = db.transaction((list) => {
    for (const cert of list) {
      insertStmt.run(genId('silver_certificate'), cert.customer_id, cert.mode, cert.total, JSON.stringify(cert.data), ts, ts);
    }
  });

  try {
    batchTx(certificates);
    res.json({ success: true, count: certificates.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 5. PUT ONE (Metadata Update Only) ---
// Rule 11: Purity data inside 'data' is locked. Only status/internal notes can be updated.
router.put('/:id', (req, res) => {
  const { status } = req.body;
  try {
    db.prepare(`UPDATE silver_certificate SET status = ?, lastmodified = ? WHERE id = ?`)
      .run(status, now(), req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Denied. Certificate purity data is immutable." });
  }
});

// --- 6. PUT LIST (Batch Status Update) ---
router.put('/batch', (req, res) => {
  const { ids, status } = req.body;
  const updateStmt = db.prepare(`UPDATE silver_certificate SET status = ?, lastmodified = ? WHERE id = ?`);
  
  const batchTx = db.transaction((idList) => {
    for (const id of idList) updateStmt.run(status, now(), id);
  });

  try {
    batchTx(ids);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- 7. DELETE ONE (Soft Delete) ---
router.delete('/:id', (req, res) => {
  db.prepare(`UPDATE silver_certificate SET deletedon = ? WHERE id = ?`).run(now(), req.params.id);
  res.json({ success: true, message: "Certificate archived." });
});

// --- 8. DELETE LIST (Batch Soft Delete) ---
router.delete('/batch', (req, res) => {
  const { ids } = req.body;
  const softDelStmt = db.prepare(`UPDATE silver_certificate SET deletedon = ? WHERE id = ?`);
  
  const batchTx = db.transaction((idList) => {
    for (const id of idList) softDelStmt.run(now(), id);
  });

  try {
    batchTx(ids);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;