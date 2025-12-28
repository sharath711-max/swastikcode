const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { db, genId, now } = require('../../db');

// --- 1. Multer Storage Configuration ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../../uploads'));
  },
  filename: (req, file, cb) => {
    // Generate Rule 7 compliant ID: PCR + 15 alphanumeric
    const recordId = genId('photo_certificate'); 
    const ext = path.extname(file.originalname);
    const finalFilename = `${recordId}${ext}`;
    
    // Pass to request object for database insertion
    req.generatedId = recordId;
    req.finalFilename = finalFilename; 
    
    cb(null, finalFilename);
  }
});

const upload = multer({ storage });

// --- 2. API Events ---

/**
 * 🔍 SEARCH & GET ALL
 */
router.get('/', (req, res) => {
  const { q } = req.query;
  try {
    const sql = q 
      ? `SELECT p.*, c.name as customer_name FROM photo_certificate p 
         JOIN customer c ON p.customer_id = c.id 
         WHERE (p.id LIKE ? OR c.name LIKE ?) AND p.deletedon IS NULL`
      : `SELECT p.*, c.name as customer_name FROM photo_certificate p 
         JOIN customer c ON p.customer_id = c.id 
         WHERE p.deletedon IS NULL ORDER BY p.created DESC`;
    
    res.json(db.prepare(sql).all(q ? [`%${q}%`, `%${q}%`] : []));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 📄 GET ONE
 */
router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT p.*, c.name as customer_name, c.phone as customer_phone
    FROM photo_certificate p
    JOIN customer c ON p.customer_id = c.id
    WHERE p.id = ?
  `).get(req.params.id);
  res.json(row || { error: 'Photo record not found' });
});

/**
 * ➕ POST ONE (Upload & Record)
 * Field name: "image"
 */
router.post('/', upload.single('image'), (req, res) => {
  const { customer_id, mode_of_payment, total, data } = req.body;
  const ts = now();
  const recordId = req.generatedId;
  const filename = req.finalFilename;

  if (!req.file) return res.status(400).json({ error: "No image file uploaded." });

  try {
    const transaction = db.transaction(() => {
      // Create Certificate Record
      db.prepare(`
        INSERT INTO photo_certificate (id, customer_id, media, mode_of_payment, total, status, data, created, lastmodified)
        VALUES (?, ?, ?, ?, ?, 'DONE', ?, ?, ?)
      `).run(recordId, customer_id, filename, mode_of_payment, total, JSON.stringify(data), ts, ts);

      // Rule 10: Ledger Entry
      if (mode_of_payment === 'Balance') {
        db.prepare(`
          INSERT INTO credit_history (id, customer_id, amount, created, lastmodified)
          VALUES (?, ?, ?, ?, ?)
        `).run(genId('credit_history'), customer_id, -total, ts, ts);
      }
    });
    transaction();
    res.status(201).json({ id: recordId, media: filename });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * 🔄 PUT ONE (Metadata only)
 */
router.put('/:id', (req, res) => {
  const { status, notes } = req.body;
  db.prepare(`UPDATE photo_certificate SET status = ?, lastmodified = ? WHERE id = ?`)
    .run(status || 'DONE', now(), req.params.id);
  res.json({ success: true });
});

/**
 * 🔄 PUT LIST (Batch Status Update)
 */
router.put('/batch', (req, res) => {
  const { ids, status } = req.body;
  const stmt = db.prepare(`UPDATE photo_certificate SET status = ?, lastmodified = ? WHERE id = ?`);
  const batch = db.transaction((list) => {
    for (const id of list) stmt.run(status, now(), id);
  });
  batch(ids);
  res.json({ success: true });
});

/**
 * 🗑️ DELETE ONE (Soft Delete)
 */
router.delete('/:id', (req, res) => {
  db.prepare(`UPDATE photo_certificate SET deletedon = ? WHERE id = ?`).run(now(), req.params.id);
  res.json({ success: true });
});

/**
 * 🗑️ DELETE LIST (Batch Soft Delete)
 */
router.delete('/batch', (req, res) => {
  const stmt = db.prepare(`UPDATE photo_certificate SET deletedon = ? WHERE id = ?`);
  const batch = db.transaction((ids) => {
    for (const id of ids) stmt.run(now(), id);
  });
  batch(req.body.ids);
  res.json({ success: true });
});

module.exports = router;