// Simple in-memory username cache for the current session
let usernameCache = new Map();

export default async function handler(req, res) {
  if (req.method === 'POST') {
    // Store username mapping
    try {
      const { fid, username, displayName } = req.body;
      
      if (!fid) {
        return res.status(400).json({ error: 'FID required' });
      }
      
      // Store in memory cache
      usernameCache.set(fid.toString(), {
        username: username || 'Anonymous',
        displayName: displayName || username || 'User',
        timestamp: Date.now()
      });
      
      res.status(200).json({ success: true });
    } catch (error) {
      console.error('Error storing username:', error);
      res.status(500).json({ error: 'Failed to store username' });
    }
  } else if (req.method === 'GET') {
    // Get all stored usernames
    try {
      const usernames = Object.fromEntries(usernameCache);
      res.status(200).json({ usernames });
    } catch (error) {
      console.error('Error getting usernames:', error);
      res.status(500).json({ error: 'Failed to get usernames' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
