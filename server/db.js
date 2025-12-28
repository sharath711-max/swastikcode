// server/db.js
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const db = new Database(path.join(__dirname, 'database.sqlite'));
db.pragma('foreign_keys = ON');

// Initialize Schema
const schema = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');
db.exec(schema);

// Rule 7: Global ID Format Utility
const PREFIX_MAP = {
  customer: 'CUS', users: 'USR', gold_test: 'GTS', silver_test: 'STS',
  gold_certificate: 'GCR', silver_certificate: 'SCR', photo_certificate: 'PCR',
  credit_history: 'CRD', weight_loss_history: 'WLH', globals: 'GLB'
};

const genId = (entity) => {
  const prefix = PREFIX_MAP[entity];
  const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let suffix = '';
  const bytes = crypto.randomBytes(15);
  for (let i = 0; i < 15; i++) suffix += charset[bytes[i] % charset.length];
  return `${prefix}${suffix}`;
};

const now = () => new Date().toISOString();

module.exports = { db, genId, now };