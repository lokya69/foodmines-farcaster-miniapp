import express from 'express';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';

dotenv.config();

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Initialize Supabase
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

// Rate limiting for production
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Middleware
app.use(limiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Input validation helpers
const validateFid = (fid) => {
  if (!fid || typeof fid !== 'string' || fid.length > 50) {
    throw new Error('Invalid FID');
  }
  return fid.replace(/[^a-zA-Z0-9_-]/g, ''); // Sanitize FID
};

const validateNumber = (value, min = 0, max = 1000000) => {
  const num = Number(value);
  if (isNaN(num) || num < min || num > max) {
    throw new Error(`Invalid number: ${value}`);
  }
  return num;
};

// Routes
app.post('/api/user/:fid', async (req, res) => {
  // console.log('POST /api/user/:fid:', req.params.fid, req.body); // Removed for production
  try {
    const fid = validateFid(req.params.fid);
    const { 
      balance = 50, 
      last_spin = 0, 
      total_winnings = 0, 
      username = 'Anonymous', 
      display_name = 'User' 
    } = req.body;
    
    const numericBalance = validateNumber(balance, 0, 1000000);
    const numericTotalWinnings = validateNumber(total_winnings, 0, 1000000);
    const numericLastSpin = validateNumber(last_spin, 0, Date.now() + 86400000);
    
    try {
      const { data, error } = await supabase
        .from('users')
        .upsert({
          fid,
          balance: numericBalance,
          last_spin: numericLastSpin,
          total_winnings: numericTotalWinnings
        })
        .select()
        .single();
      if (error) throw error;
      res.status(200).json(data);
    } catch (dbError) {
      console.warn('Database error, using fallback:', dbError.message);
      // Fallback response when database is unavailable
      res.status(200).json({
        fid,
        balance: numericBalance,
        last_spin: numericLastSpin,
        total_winnings: numericTotalWinnings
      });
    }
  } catch (error) {
    console.error('Error POST /api/user/:fid:', error.message);
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/user/:fid', async (req, res) => {
  // console.log('GET /api/user/:fid:', req.params.fid); // Removed for production
  try {
    const fid = validateFid(req.params.fid);
    
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('fid', fid)
        .single();
      if (error) {
        if (error.code === 'PGRST116') {
          // User not found - return 404
          return res.status(404).json({ error: 'User not found' });
        }
        throw error;
      }
      res.status(200).json(data);
    } catch (dbError) {
      console.warn('Database error, cannot determine if user exists:', dbError.message);
      // When database is unavailable, return 503 to indicate service unavailable
      res.status(503).json({ error: 'Database temporarily unavailable' });
    }
  } catch (error) {
    console.error('Error GET /api/user/:fid:', error.message);
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/leaderboard', async (req, res) => {
  // console.log('GET /api/leaderboard'); // Removed for production
  try {
    try {
      const { data, error } = await supabase
        .from('users')

        .select('fid, balance')
        .order('balance', { ascending: false });
      if (error) throw error;
      // Filter out invalid fids
      const validPlayers = (data || []).filter(player => {
        const fid = player.fid;
        return fid &&
          fid !== 'default_user' &&
          fid !== 'default_fid' &&
          fid !== 'undefined' &&
          fid !== 'null' &&
          !fid.includes('user123');
      }).slice(0, 10);
      res.status(200).json(validPlayers);
    } catch (dbError) {
      console.warn('Database error, using fallback:', dbError.message);
      // Fallback response when database is unavailable
      res.status(200).json([
        { fid: 'Player1', balance: 100 },
        { fid: 'Player2', balance: 75 },
        { fid: 'Player3', balance: 50 }
      ].filter(player => {
        const fid = player.fid;
        return fid &&
          fid !== 'default_user' &&
          fid !== 'default_fid' &&
          fid !== 'undefined' &&
          fid !== 'null' &&
          !fid.includes('user123');
      }).slice(0, 10));
    }
  } catch (error) {
    console.error('Error GET /api/leaderboard:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/game/:fid', async (req, res) => {
  // console.log('POST /api/game/:fid:', req.params.fid, req.body); // Removed for production
  const { fid } = req.params;
  const { is_win, winnings, bet_amount = 1, multiplier = 1 } = req.body;
  try {
    try {
      const { data, error } = await supabase
        .from('game_results')
        .insert({
          fid,
          is_win,
          winnings: Number(winnings),
          bet_amount: Number(bet_amount),
          multiplier: Number(multiplier)
        })
        .select()
        .single();
      if (error) throw error;
      res.status(200).json(data);
    } catch (dbError) {
      console.warn('Database error, using fallback:', dbError.message);
      // Fallback response when database is unavailable
      res.status(200).json({
        fid,
        is_win,
        winnings: Number(winnings),
        bet_amount: Number(bet_amount),
        multiplier: Number(multiplier),
        created_at: new Date().toISOString()
      });
    }
  } catch (error) {
    console.error('Error POST /api/game/:fid:', error.message);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/game/:fid', async (req, res) => {
  // console.log('GET /api/game/:fid:', req.params.fid); // Removed for production
  try {
    try {
      const { data, error } = await supabase
        .from('game_results')
        .select('*')
        .eq('fid', req.params.fid)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      res.status(200).json(data);
    } catch (dbError) {
      console.warn('Database error, using fallback:', dbError.message);
      // Fallback response when database is unavailable
      res.status(200).json([
        {
          fid: req.params.fid,
          is_win: true,
          winnings: 5,
          bet_amount: 1,
          multiplier: 5.0,
          created_at: new Date().toISOString()
        }
      ]);
    }
  } catch (error) {
    console.error('Error GET /api/game/:fid:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Start server for local development
const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`Food Mines app running on http://localhost:${PORT}`);
  });
}

// Export for Vercel
export default app;