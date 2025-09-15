import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

async function addUsernameColumns() {
  try {
    console.log('Adding username columns to users table...');
    
    // Add username column
    const { error: usernameError } = await supabase.rpc('exec_sql', {
      sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(50) DEFAULT \'Anonymous\';'
    });
    
    if (usernameError) {
      console.log('Username column might already exist or RPC not available:', usernameError.message);
    }
    
    // Add display_name column
    const { error: displayError } = await supabase.rpc('exec_sql', {
      sql: 'ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name VARCHAR(100) DEFAULT \'User\';'
    });
    
    if (displayError) {
      console.log('Display name column might already exist or RPC not available:', displayError.message);
    }
    
    // Test insert with new columns
    const testResult = await supabase.from('users').upsert({
      fid: 'test_username_migration',
      balance: 0,
      last_spin: 0,
      total_winnings: 0,
      username: 'TestUser',
      display_name: 'Test Display Name'
    }).select();
    
    console.log('Test insert result:', testResult);
    
    if (testResult.error) {
      console.error('Migration test failed:', testResult.error);
    } else {
      console.log('✅ Username columns added successfully!');
      
      // Clean up test record
      await supabase.from('users').delete().eq('fid', 'test_username_migration');
    }
    
  } catch (error) {
    console.error('Migration error:', error);
  }
}

addUsernameColumns();
