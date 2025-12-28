// server/routes/resources/gold_certificate.js
const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

/**
 * 🔍 SEARCH & GET ALL
 * Fetches all issued certificates. Often used for the "Certificate Ledger" view.
 */
router.get('/', (req, res) => {
  const { q } = req.query;
  try {
    const sql = q 
      ? `SELECT gc.*, c.name as customer_name 
         FROM gold_certificate gc 
         JOIN customer c ON gc.customer_id = c.id 
         WHERE (gc.id LIKE ? OR c.name LIKE ?) AND gc.deletedon IS NULL`
      : `SELECT gc.*, c.name as customer_name 
         FROM gold_certificate gc 
         JOIN customer c ON gc.customer_id = c.id 
         WHERE gc.deletedon IS NULL ORDER BY gc.created DESC`;
    
    const data = q ? db.prepare(sql).all(`%${q}%`, `%${q}%`) : db.prepare(sql).all();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 📄 GET ONE
 * Retrieve a specific certificate by its 18-char GCR ID.
 */
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM gold_certificate WHERE id = ?').get(req.params.id);
  res.json(row || { error: 'Certificate not found' });
});

/**
 * 🔒 POST ONE (Issue Certificate)
 * Rule 11: Creates an immutable snapshot from a Gold Test Job.
 */
router.post('/', (req, res) => {
  const { test_id, customer_id, data, mode_of_payment, total } = req.body;
  const certId = genId('gold_certificate'); // GCR...
  const ts = now();

  const issueTx = db.transaction(() => {
    // 1. Insert into Immutable Table
    db.prepare(`
      INSERT INTO gold_certificate (id, customer_id, mode_of_payment, total, status, data, created, lastmodified)
      VALUES (?, ?, ?, ?, 'DONE', ?, ?, ?)
    `).run(certId, customer_id, mode_of_payment, total, JSON.stringify(data), ts, ts);

    // 2. Mark the original Test Job as DONE/CERTIFIED (if applicable)
    if (test_id) {
      db.prepare(`UPDATE gold_test SET status = 'DONE', lastmodified = ? WHERE id = ?`)
        .run(ts, test_id);
    }
  });

  try {
    issueTx();
    res.status(201).json({ id: certId, success: true });
  } catch (err) {
    res.status(500).json({ error: "Certificate issuance failed: " + err.message });
  }
});

/**
 * ➕ POST LIST (Batch Issue)
 * Used when finalizing multiple items from a single batch melt.
 */
router.post('/batch', (req, res) => {
  const certs = req.body;
  const insert = db.prepare(`
    INSERT INTO gold_certificate (id, customer_id, mode_of_payment, total, status, data, created, lastmodified)
    VALUES (?, ?, ?, ?, 'DONE', ?, ?, ?)
  `);

  const batchTx = db.transaction((list) => {
    for (const cert of list) {
      insert.run(genId('gold_certificate'), cert.customer_id, cert.mode, cert.total, JSON.stringify(cert.data), now(), now());
    }
  });

  try {
    batchTx(certs);
    res.json({ success: true, count: certs.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 🔄 PUT (Warning: Limited Updates)
 * Per Rule 11, certificates should be immutable. 
 * This route only allows updating metadata like status or internal notes, NOT purity data.
 */
router.put('/:id', (req, res) => {
  const { status } = req.body;
  try {
    db.prepare('UPDATE gold_certificate SET status = ?, lastmodified = ? WHERE id = ?')
      .run(status, now(), req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Update denied. Certificates are locked records." });
  }
});

/**
 * 🗑️ DELETE ONE / LIST (Soft Delete)
 */
router.delete('/:id', (req, res) => {
  db.prepare('UPDATE gold_certificate SET deletedon = ? WHERE id = ?').run(now(), req.params.id);
  res.json({ success: true });
});

router.delete('/batch', (req, res) => {
  const softDel = db.prepare('UPDATE gold_certificate SET deletedon = ? WHERE id = ?');
  const batchTx = db.transaction((ids) => {
    for (const id of ids) softDel.run(now(), id);
  });
  batchTx(req.body.ids);
  res.json({ success: true });
});

module.exports = router;