// server.js
const express = require('express');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const fetch = require('node-fetch'); // or native fetch in newer Node

const DATA_DIR = path.join(__dirname,'data');
if(!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname))); // serve index.html

// Basic ticket store (file)
const saveTicket = (ticket) => {
  const id = 'TKT-'+Date.now();
  ticket.id = id;
  ticket.createdAt = new Date().toISOString();
  fs.writeFileSync(path.join(DATA_DIR, id + '.json'), JSON.stringify(ticket,null,2));
  return id;
};

// Email transporter (replace with SendGrid or SMTP)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.example.com',
  port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER || 'user@example.com',
    pass: process.env.SMTP_PASS || 'password'
  }
});

// Simple AI triage stub — replace with real AI call (OpenAI)
async function aiTriage(description, model) {
  // Example: call your model here and return {severity, estimateHours, likelyFaults}
  // For now, return mock decision
  return {
    severity: description.toLowerCase().includes('smoke') ? 'high' : 'medium',
    estimateHours: 8,
    likelyFaults: ['power-board', 'gps-module'],
    notes: 'This is an automated estimate. Final quote after inspection.'
  };
}

// webhook trigger (Zapier or other)
async function triggerWebhook(ticket) {
  const webhookUrl = process.env.TICKET_WEBHOOK; // set in env
  if(!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method:'POST',
      headers:{'content-type':'application/json'},
      body: JSON.stringify(ticket)
    });
  } catch(e){ console.error('Webhook failed',e.message) }
}

app.post('/api/repair', async (req, res) => {
  try {
    const { name, email, company, model, description, phone } = req.body;
    if(!name || !email || !description) return res.status(400).json({ error:'name, email and description required' });

    const triage = await aiTriage(description, model);
    const ticketPayload = { name, email, company, model, description, phone, triage };
    const ticketId = saveTicket(ticketPayload);

    // send confirmation email (simple)
    const mailOptions = {
      from: process.env.FROM_EMAIL || 'no-reply@droneamc.example',
      to: email,
      subject: `Drone AMC — Repair Request Received (${ticketId})`,
      text: `Hi ${name},\n\nThanks — we received your repair request. Ticket: ${ticketId}\nEstimated: ${triage.estimateHours} hours; Severity: ${triage.severity}\n\nWe will contact you with next steps.\n\n— Drone AMC`
    };
    transporter.sendMail(mailOptions).catch(err => console.error('Email send err:', err.message));

    // trigger webhook for automation (e.g., Zapier -> CRM / Slack)
    triggerWebhook({ ticketId, ...ticketPayload }).catch(()=>{});

    res.json({ ok:true, ticketId, triage });
  } catch(err){
    console.error(err);
    res.status(500).json({ error:'server error' });
  }
});

// run
const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=> console.log('Server running on', PORT));



