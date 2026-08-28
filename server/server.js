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

// POST /api/analyze - Trigger n8n email analysis
app.post('/api/analyze', async (req, res) => {
  try {
    const webhookUrl = process.env.N8N_WEBHOOK_URL;

    if (!webhookUrl) {
      return res.status(500).json({
        success: false,
        error: 'N8N_WEBHOOK_URL is not configured'
      });
    }

    console.log('Triggering n8n workflow...');

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action: 'analyze'
      })
    });

    const responseText = await response.text();

    console.log('n8n response:', response.status, responseText);

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        error: `n8n returned ${response.status}`,
        details: responseText
      });
    }

    res.json({
      success: true,
      message: 'Email analysis started',
      n8nResponse: responseText
    });

  } catch (error) {
    console.error('Failed to contact n8n:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to contact n8n',
      details: error.message
    });
  }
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
