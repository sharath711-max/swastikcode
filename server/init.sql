-- ============================================
-- Swastik Gold & Silver Lab
-- INIT DATABASE SCHEMA (FINAL - AUDIT READY)
-- ============================================

PRAGMA foreign_keys = ON;

-- 1. USERS (Staff Authentication)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL
);

-- 2. CUSTOMER (Basic Info + Derived Balance)
-- Note: 'balance' is a cached value; Rule 10 ensures the Ledger is the source of truth.
CREATE TABLE IF NOT EXISTS customer (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  balance REAL DEFAULT 0,
  notes TEXT,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL
);

-- 3. CREDIT HISTORY (LEDGER)
-- The absolute source of truth for all financial audits.
CREATE TABLE IF NOT EXISTS credit_history (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  amount REAL NOT NULL, -- +credit (deposit) / -debit (test fee)
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);

-- 4. GOLD TEST (Active Work Orders)
-- Data is stored as a JSON string to allow flexible item lists.
CREATE TABLE IF NOT EXISTS gold_test (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  mode_of_payment TEXT NOT NULL, -- Cash | UPI | Balance | Bill
  total REAL NOT NULL,
  gst REAL DEFAULT 0,
  gst_bill_number TEXT,
  total_tax REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'TODO', -- TODO | IN_PROGRESS | DONE
  data TEXT NOT NULL, 
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);

-- 5. SILVER TEST (Active Work Orders)
CREATE TABLE IF NOT EXISTS silver_test (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  mode_of_payment TEXT NOT NULL,
  total REAL NOT NULL,
  gst REAL DEFAULT 0,
  gst_bill_number TEXT,
  total_tax REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'TODO',
  data TEXT NOT NULL,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);

-- 6. GOLD CERTIFICATE (Immutable Snapshot)
-- Rule 11: Data is copied here and locked once 'Issue Cert' is clicked.
CREATE TABLE IF NOT EXISTS gold_certificate (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  mode_of_payment TEXT NOT NULL,
  total REAL NOT NULL,
  gst REAL DEFAULT 0,
  gst_bill_number TEXT,
  total_tax REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DONE',
  data TEXT NOT NULL,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);

-- 7. PHOTO CERTIFICATE (Evidence-based records)
CREATE TABLE IF NOT EXISTS photo_certificate (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  media TEXT,                    -- Local file path to jewelry photo
  mode_of_payment TEXT NOT NULL,
  total REAL NOT NULL,
  gst REAL DEFAULT 0,
  gst_bill_number TEXT,
  total_tax REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DONE',
  data TEXT NOT NULL,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);

-- 8. WEIGHT LOSS HISTORY (Material tracking)
CREATE TABLE IF NOT EXISTS weight_loss_history (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  amount REAL NOT NULL,
  reason TEXT,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);

-- 9. GLOBAL SETTINGS
CREATE TABLE IF NOT EXISTS globals (
  id TEXT PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  value TEXT NOT NULL,
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL
);
-- ============================================
-- SILVER CERTIFICATE (IMMUTABLE SNAPSHOT)
-- Rule 11: One certificate = one item
-- ============================================
CREATE TABLE IF NOT EXISTS silver_certificate (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  mode_of_payment TEXT NOT NULL,     -- Cash | UPI | Balance | Bill
  total REAL NOT NULL,               -- Final price at time of issuance
  gst REAL DEFAULT 0,
  gst_bill_number TEXT,
  total_tax REAL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DONE',
  data TEXT NOT NULL,                -- JSON snapshot of purity and results
  created DATETIME NOT NULL,
  lastmodified DATETIME NOT NULL,
  deletedon DATETIME NULL,
  FOREIGN KEY (customer_id) REFERENCES customer(id)
);