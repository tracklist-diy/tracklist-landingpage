const express = require('express');
const path = require('path');
const { checkBotId } = require('botid/server');
require('dotenv').config();

const mailchimp = require('@mailchimp/mailchimp_marketing');

const app = express();
const PORT = process.env.PORT || 3000;

// Configure Mailchimp
mailchimp.setConfig({
  apiKey: process.env.MAILCHIMP_API_KEY,
  server: process.env.MAILCHIMP_SERVER_PREFIX, // e.g., 'us1', 'us2', etc.
});

// Middleware
app.use(express.json());

// Serve static files from public directory
app.use(express.static('public'));

// Serve the main page (only for root)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve SXSW static assets (CSS, JS, SVG)
app.use('/sxsw', express.static(path.join(__dirname, 'private', 'sxsw')));

// SXSW password verification endpoint (server-side check)
app.post('/api/sxsw/verify', (req, res) => {
  const { password } = req.body;

  if (!password) {
    return res.status(400).json({
      success: false,
      error: 'Password is required'
    });
  }

  // Check password against environment variable
  if (password === process.env.SXSW_PASSWORD) {
    return res.json({
      success: true,
      message: 'Access granted'
    });
  } else {
    return res.status(401).json({
      success: false,
      error: 'Incorrect password'
    });
  }
});

// Serve the SXSW page (must come after static middleware)
app.get('/sxsw', (req, res) => {
  res.sendFile(path.join(__dirname, 'private', 'sxsw', 'index.html'));
});

// Subscribe endpoint
app.post('/api/subscribe', async (req, res) => {
  // Refuse bots before anything reaches Mailchimp (see client/botid.js)
  try {
    const { isBot } = await checkBotId();
    if (isBot) {
      return res.status(403).json({
        success: false,
        error: "We couldn't confirm you're human. Please reload the page, turn off any ad blocker, and try again."
      });
    }
  } catch (error) {
    console.error('Bot check failed:', error.message);
    return res.status(503).json({
      success: false,
      error: 'Sign up is unavailable right now. Please try again later.'
    });
  }

  const { name, email } = req.body;

  // Basic validation
  if (!name || !email) {
    return res.status(400).json({ 
      success: false, 
      error: 'Name and email are required' 
    });
  }

  // Email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ 
      success: false, 
      error: 'Please enter a valid email address' 
    });
  }

  try {
    // Add subscriber to Mailchimp list
    const response = await mailchimp.lists.addListMember(process.env.MAILCHIMP_AUDIENCE_ID, {
      email_address: email,
      status: 'subscribed',
      merge_fields: {
        FNAME: name.split(' ')[0], // First name
        LNAME: name.split(' ').slice(1).join(' ') || '', // Last name (if provided)
      },
      tags: ['tracklist-landing-page'] // Optional: tag subscribers from this source
    });

    console.log(`Successfully subscribed ${email} to Mailchimp list`);
    
    res.json({ 
      success: true, 
      message: `Thanks ${name.split(' ')[0]}! You've been subscribed to updates.`,
      id: response.id
    });

  } catch (error) {
    console.error('Mailchimp error:', error.response?.body || error.message);
    
    // Handle specific Mailchimp errors
    if (error.status === 400 && error.response?.body?.title === 'Member Exists') {
      return res.status(400).json({ 
        success: false, 
        error: 'This email is already subscribed to updates!' 
      });
    }
    
    if (error.status === 400) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid email address or subscription data' 
      });
    }

    // Generic server error
    res.status(500).json({ 
      success: false, 
      error: 'Something went wrong. Please try again later.' 
    });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Make sure to set your Mailchimp credentials in .env file');
});