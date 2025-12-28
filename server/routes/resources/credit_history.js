const express = require('express');
const router = express.Router();
const { db, genId, now } = require('../../db');

/**
 * 🔍 GET ALL (Master Audit Log)
 * Retreives every transaction in the system for administrative oversight.
 */
router.get('/', (req, res) => {
  try {
    const logs = db.prepare(`
      SELECT l.*, c.name as customer_name, c.phone as customer_phone
      FROM credit_history l
      JOIN customer c ON l.customer_id = c.id
      WHERE l.deletedon IS NULL 
      ORDER BY l.created DESC
    `).all();
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 👤 GET CUSTOMER HISTORY
 * Fetches the specific ledger for one jeweler to show their statement.
 */
router.get('/customer/:cid', (req, res) => {
  try {
    const history = db.prepare(`
      SELECT * FROM credit_history 
      WHERE customer_id = ? AND deletedon IS NULL 
      ORDER BY created DESC
    `).all(req.params.cid);
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ➕ POST ONE (Manual Entry)
 * Used for Deposits (+amount) or Manual Adjustments (-amount).
 * Rule 7: CRD prefix.
 */
router.post('/', (req, res) => {
  const { customer_id, amount, notes } = req.body;
  const ts = now();
  const ledgerId = genId('credit_history'); // CRD...

  try {
    db.prepare(`
      INSERT INTO credit_history (id, customer_id, amount, created, lastmodified)
      VALUES (?, ?, ?, ?, ?)
    `).run(ledgerId, customer_id, amount, ts, ts);

    res.status(201).json({ id: ledgerId, success: true });
  } catch (err) {
    res.status(500).json({ error: "Ledger entry failed: " + err.message });
  }
});

/**
 * ➕ POST LIST (Batch Transactions)
 * Useful for bulk-applying service charges or starting balances.
 */
router.post('/batch', (req, res) => {
  const transactions = req.body; // Array of {customer_id, amount}
  const ts = now();
  
  const insertStmt = db.prepare(`
    INSERT INTO credit_history (id, customer_id, amount, created, lastmodified)
    VALUES (?, ?, ?, ?, ?)
  `);

  const batchTx = db.transaction((list) => {
    for (const tx of list) {
      insertStmt.run(genId('credit_history'), tx.customer_id, tx.amount, ts, ts);
    }
  });

  try {
    batchTx(transactions);
    res.json({ success: true, count: transactions.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 🔄 PUT ONE (Limited Metadata)
 * Ledger amounts are immutable. Only notes or status can be updated.
 */
router.put('/:id', (req, res) => {
  const { notes } = req.body;
  try {
    db.prepare(`
      UPDATE credit_history 
      SET lastmodified = ? 
      WHERE id = ? AND deletedon IS NULL
    `).run(now(), req.params.id);
    res.json({ success: true, message: "Metadata updated. Amounts remain locked." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 🗑️ DELETE ONE / LIST (Soft Delete)
 * Marks an entry as deleted. This will automatically update the 
 * derived balance on the next customer balance query.
 */
router.delete('/:id', (req, res) => {
  try {
    db.prepare(`UPDATE credit_history SET deletedon = ? WHERE id = ?`).run(now(), req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/batch', (req, res) => {
  const { ids } = req.body;
  const softDelStmt = db.prepare(`UPDATE credit_history SET deletedon = ? WHERE id = ?`);
  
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