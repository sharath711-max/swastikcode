// server/index.js
const express = require('express');
const cors = require('cors');
const path = require('path');
const { db } = require('./db');

const os = require('os');

// Logic to find the local IPv4 address
const networkInterfaces = os.networkInterfaces();
let lanIp = 'localhost';

for (const interfaceName in networkInterfaces) {
  for (const iface of networkInterfaces[interfaceName]) {
    // Skip internal (loopback) and non-IPv4 addresses
    if (iface.family === 'IPv4' && !iface.internal) {
      lanIp = iface.address;
      break;
    }
  }
} 
const app = express();

// --- 1. Middleware ---
app.use(cors());
app.use(express.json());

// Rule 8: Serve uploaded jewelry photos as static assets
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// --- 2. Import Modular Resource Routes ---
const customerRoutes = require('./routes/resources/customer');
const goldTestRoutes = require('./routes/resources/gold_test');
const silverTestRoutes = require('./routes/resources/silver_test');
const goldCertRoutes = require('./routes/resources/gold_certificate');
const silverCertRoutes = require('./routes/resources/silver_certificate');
const photoCertRoutes = require('./routes/resources/photo_certificate');
const ledgerRoutes = require('./routes/resources/credit_history');
const weightLossRoutes = require('./routes/resources/weight_loss');
const authRoutes = require('./routes/auth');

// --- 3. Route Attachment ---
app.use('/api/auth', authRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/gold_test', goldTestRoutes);
app.use('/api/silver_test', silverTestRoutes);
app.use('/api/gold_certificate', goldCertRoutes);
app.use('/api/silver_certificate', silverCertRoutes);
app.use('/api/photo_certificate', photoCertRoutes);
app.use('/api/ledger', ledgerRoutes);
app.use('/api/weight_loss', weightLossRoutes);


// --- 5. Global Health Check ---
app.get('/status', (req, res) => res.json({ 
  status: 'Online', 
  rule7: 'Active (Global IDs)', 
  rule10: 'Strict (Ledger-based Balance)' 
}));

const PORT = 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
  --------------------------------------------------
  🚀 SWASTIK LAB SERVER IS LIVE ON LAN
  --------------------------------------------------
  Local:   http://localhost:${PORT}
  Network: http://${lanIp}:${PORT}  <-- USE THIS ON OTHER DEVICES
  --------------------------------------------------
  `);
});