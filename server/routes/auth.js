// server/routes/auth.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, genId, now } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

// POST: Register a new staff user (Enforces Rule 7 USR prefix)
router.post('/register', async (req, res) => {
  const { username, password } = req.body;
  const ts = now();
  const userId = genId('users'); // Generates USR... ID

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    
    db.prepare(`
      INSERT INTO users (id, username, password, created, lastmodified)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, username, hashedPassword, ts, ts);

    res.status(201).json({ id: userId, message: "User registered successfully" });
  } catch (err) {
    res.status(500).json({ error: "Registration failed: " + err.message });
  }
});

// POST: Login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  try {
    const user = db.prepare('SELECT * FROM users WHERE username = ? AND deletedon IS NULL').get(username);
    console.log(user);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { userId: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ token, username: user.username });
  } catch (err) {
    res.status(500).json({ error: "Login error" });
  }
});

module.exports = router;