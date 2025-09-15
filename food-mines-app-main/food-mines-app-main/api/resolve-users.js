// API endpoint to resolve FIDs to usernames using multiple methods
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { fids } = req.body;
    
    if (!Array.isArray(fids) || fids.length === 0) {
      return res.status(400).json({ error: 'Invalid FIDs array' });
    }

    const userProfiles = {};
    
    // For each FID, try to resolve username
    for (const fid of fids) {
      try {
        let username = null;
        let displayName = null;
        
        // Method 1: Try Farcaster's official API (more reliable)
        try {
          const response = await fetch(`https://api.farcaster.xyz/v2/user-by-fid?fid=${fid}`, {
            headers: {
              'accept': 'application/json'
            }
          });
          
          if (response.ok) {
            const data = await response.json();
            if (data.user) {
              username = data.user.username;
              displayName = data.user.display_name || data.user.username;
            }
          }
        } catch (e) {
          console.log(`Farcaster API v2 failed for FID ${fid}:`, e.message);
        }
        
        // Method 2: Try Warpcast API as backup
        if (!username) {
          try {
            const warpcastResponse = await fetch(`https://client.warpcast.com/v2/user-by-fid?fid=${fid}`);
            if (warpcastResponse.ok) {
              const warpcastData = await warpcastResponse.json();
              if (warpcastData.result && warpcastData.result.user) {
                username = warpcastData.result.user.username;
                displayName = warpcastData.result.user.displayName || username;
              }
            }
          } catch (e) {
            console.log(`Warpcast API failed for FID ${fid}:`, e.message);
          }
        }
        
        // Set result or fallback
        userProfiles[fid] = {
          fid: parseInt(fid),
          username: username || `user${fid}`,
          displayName: displayName || username || `Player ${fid}`
        };
        
      } catch (error) {
        console.error(`Error resolving FID ${fid}:`, error);
        userProfiles[fid] = {
          fid: parseInt(fid),
          username: `user${fid}`,
          displayName: `Player ${fid}`
        };
      }
    }
    
    res.status(200).json({ profiles: userProfiles });
    
  } catch (error) {
    console.error('Error in resolve-users API:', error);
    res.status(500).json({ error: 'Failed to resolve user profiles' });
  }
}
