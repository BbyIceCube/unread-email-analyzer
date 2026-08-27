const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// In-memory data store
let analyzedEmails = [];

// API Endpoints

// GET /api/health - Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// GET /api/emails - Get all analyzed emails
app.get('/api/emails', (req, res) => {
  res.status(200).json(analyzedEmails);
});

// POST /api/emails - Add or update an email
app.post('/api/emails', (req, res) => {
  const email = req.body;

  if (!email || !email.messageId) {
    return res.status(400).json({ error: 'messageId is required' });
  }

  const existingIndex = analyzedEmails.findIndex(e => e.messageId === email.messageId);

  if (existingIndex !== -1) {
    // Update existing email
    analyzedEmails[existingIndex] = { ...analyzedEmails[existingIndex], ...email };
    res.status(200).json(analyzedEmails[existingIndex]);
  } else {
    // Add new email
    analyzedEmails.push(email);
    res.status(201).json(email);
  }
});

// DELETE /api/emails - Clear all emails
app.delete('/api/emails', (req, res) => {
  analyzedEmails = [];
  res.status(200).json({ message: 'All emails cleared' });
});

// Start server listening on all interfaces for Render compatibility
app.listen(PORT, '0.0.0.0', () => {
  console.log(`MailMind API server running on port ${PORT}`);
});
