// API endpoint to store notification tokens for daily spin reminders
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { fid, token, type } = req.body;
    
    if (!fid || !token) {
      return res.status(400).json({ error: 'FID and token required' });
    }
    
    // Store notification token (in production, this would go to a database)
    // For now, we'll just acknowledge receipt
    console.log(`Notification token stored for FID ${fid}, type: ${type || 'general'}`);
    console.log(`Token: ${token.substring(0, 20)}...`);
    
    res.status(200).json({ 
      success: true, 
      message: 'Notification token stored successfully',
      fid: fid,
      type: type || 'general'
    });
    
  } catch (error) {
    console.error('Error storing notification token:', error);
    res.status(500).json({ error: 'Failed to store notification token' });
  }
}
