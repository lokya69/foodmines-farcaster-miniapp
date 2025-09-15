import express from 'express';

const app = express();

export default async function handler(req, res) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    console.log('Webhook received:', JSON.stringify(req.body, null, 2));
    
    const { event, notificationDetails } = req.body;

    switch (event) {
      case 'miniapp_added':
        console.log('Mini App added by user');
        if (notificationDetails) {
          console.log('Notification token received:', notificationDetails.token);
          // Here you could save the notification token to your database
          // For now, we'll just log it
        }
        break;

      case 'notifications_enabled':
        console.log('Notifications enabled by user');
        if (notificationDetails) {
          console.log('New notification token:', notificationDetails.token);
          console.log('Notification URL:', notificationDetails.url);
          // Save or update the notification token
        }
        break;

      case 'notifications_disabled':
        console.log('Notifications disabled by user');
        // Mark notification token as invalid
        break;

      case 'miniapp_removed':
        console.log('Mini App removed by user');
        // Mark all tokens for this user as invalid
        break;

      default:
        console.log('Unknown event:', event);
    }

    // Always respond with 200 OK to acknowledge receipt
    res.status(200).json({ success: true });

  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
