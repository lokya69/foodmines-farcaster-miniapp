// console.log('mines.js loaded:', new Date()); // Removed for production

// DOM Elements
const grid = document.querySelector('#grid');
const balanceDisplay = document.querySelector('#balance');
const gameStatus = document.querySelector('#game-status');
const betInput = document.querySelector('#bet-amount');
const minesInput = document.querySelector('#mines-count');
const startButton = document.querySelector('#start-game');
const cashOutButton = document.querySelector('#cash-out');
const dailySpinButton = document.querySelector('#daily-spin');
const spinTimerDisplay = document.querySelector('#spin-timer');
const multiplierDisplay = document.querySelector('#multiplier');
const winningsDisplay = document.querySelector('#potential-winnings');
const infoButton = document.querySelector('#info-button');
const leaderboardButton = document.querySelector('#leaderboard-button');
const historyButton = document.querySelector('#history-button');
const infoModal = document.querySelector('#info-modal');
const leaderboardModal = document.querySelector('#leaderboard-modal');
const spinModal = document.querySelector('#spin-modal');
const historyModal = document.querySelector('#history-modal');
const closeInfo = document.querySelector('#close-info');
const closeLeaderboard = document.querySelector('#close-leaderboard');
const closeSpin = document.querySelector('#close-spin');
const closeHistory = document.querySelector('#close-history');
const spinButton = document.querySelector('#spin-button');
const spinResult = document.querySelector('#spin-result');

// Initialize Game State - will be loaded from server after Farcaster context is ready
let balance = 0; // Start at 0, will load from database
let lastSpin = 0; // Will load from database
let totalWinnings = 0; // Will load from database
let mines = [];
let revealedTiles = 0;
let gameActive = false;
let multiplier = 1;
let betAmount = 0;
// Removed: let userFid = 'undefined'; // Now using window.userFid from index.html

// Initialize User
async function initializeUser() {
  // Wait for Farcaster SDK to be ready
  let attempts = 0;
  while (!window.userFid && attempts < 30) {
    await new Promise(resolve => setTimeout(resolve, 100));
    attempts++;
  }
  
  let fid = 'default_user';
  try {
    if (window.userFid && typeof window.userFid === 'number') {
      fid = window.userFid.toString();
    } else if (window.userFid && typeof window.userFid === 'string' && window.userFid !== 'null') {
      fid = window.userFid;
    }
  } catch (e) {
    console.warn('Error getting userFid:', e);
  }
  
  console.log('Initializing user with FID:', fid);
  
  try {
    // First, try to get existing user data
    const checkResponse = await fetch(`/api/user/${fid}`);
    
    if (checkResponse.ok) {
      // User exists - load their data
      const existingData = await checkResponse.json();
      balance = Number(existingData.balance) || 0;
      lastSpin = Number(existingData.last_spin) || 0;
      totalWinnings = Number(existingData.total_winnings) || 0;
      updateBalance();
      console.log(`Loaded existing user data: ${balance} FC balance`);
    } else if (checkResponse.status === 404) {
      // New user - give initial 50 FC
      const response = await fetch(`/api/user/${fid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          balance: 50, // Initial balance for new users only
          last_spin: 0,
          total_winnings: 0
        })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      balance = Number(data.balance) || 50;
      lastSpin = Number(data.last_spin) || 0;
      totalWinnings = Number(data.total_winnings) || 0;
      updateBalance();
      console.log(`Created new user with initial 50 FC balance`);
    } else {
      // Server error or database unavailable - use offline mode with 0 balance
      throw new Error(`Server error: ${checkResponse.status}`);
    }
    
    // Display user-specific welcome message
    if (window.userInfo && window.userInfo.fid) {
      console.log(`Loaded data for ${window.userInfo.displayName} (FID: ${window.userInfo.fid})`);
    }
  } catch (e) {
    console.error('Error initializing user:', e);
    // Use offline defaults - no balance for offline mode (prevents fake FC)
    balance = 0;
    lastSpin = 0;
    totalWinnings = 0;
    updateBalance();
    console.log('Running in offline mode - no balance available');
  }
  // console.log('Grid element:', !!grid); // Removed for production
  // console.log('Game status element:', !!gameStatus); // Removed for production
}

document.addEventListener('DOMContentLoaded', () => {
  // console.log('DOMContentLoaded, initializing user:', new Date()); // Removed for production
  initializeUser();
  // TEST: Send Farcaster notification only once per user, after SDK is ready
  async function sendTestNotificationOnce() {
    if (!localStorage.getItem('testNotificationSent')) {
      try {
        if (window.farcasterSdk && window.farcasterSdk.actions && typeof window.farcasterSdk.actions.ready === 'function') {
          await window.farcasterSdk.actions.ready();
        }
        if (window.farcasterSdk && window.farcasterSdk.actions && typeof window.farcasterSdk.actions.notify === 'function') {
          console.log('Sending Farcaster test notification...');
          await window.farcasterSdk.actions.notify({
            title: 'Test Notification',
            body: 'This is a test notification from Food Mines Mini App.'
          });
          localStorage.setItem('testNotificationSent', 'true');
          console.log('Farcaster test notification sent.');
        } else {
          console.log('Farcaster SDK notify not available.');
        }
      } catch (err) {
        console.error('Error sending Farcaster test notification:', err);
      }
    }
  }
  sendTestNotificationOnce();
});

// Spin Wheel Config
const SPIN_REWARDS = [
  { label: 'Better Luck', value: 0 },
  { label: '5 FC', value: 5 },
  { label: '10 FC', value: 10 },
  { label: '15 FC', value: 15 },
  { label: '50 FC', value: 50 }
];
const REWARD_WEIGHTS = [20, 40, 25, 12, 3]; // Better Luck: 20%, 5 FC: 40%, 10 FC: 25%, 15 FC: 12%, 50 FC: 3%
const rotationValues = [
  { minDegree: 289, maxDegree: 360, value: 'Better Luck' },
  { minDegree: 0, maxDegree: 72, value: '50 FC' },
  { minDegree: 73, maxDegree: 144, value: '15 FC' },
  { minDegree: 145, maxDegree: 216, value: '10 FC' },
  { minDegree: 217, maxDegree: 288, value: '5 FC' }
];
const pieColors = ['#ff6b6b', '#ffa500', '#96ce82', '#45b7d1', '#4ecdc4'];

// Initialize Chart
let myChart;
try {
  if (typeof Chart !== 'undefined' && typeof ChartDataLabels !== 'undefined') {
    myChart = new Chart(document.getElementById('wheel'), {
      plugins: [ChartDataLabels],
      type: 'pie',
      data: {
        labels: SPIN_REWARDS.map(r => r.label),
        datasets: [{ backgroundColor: pieColors, data: [1, 1, 1, 1, 1] }]
      },
      options: {
        responsive: true,
        animation: { duration: 0 },
        plugins: {
          tooltip: { enabled: false },
          legend: { display: false },
          datalabels: {
            color: '#ffffff',
            formatter: (_, context) => context.chart.data.labels[context.dataIndex],
            font: { size: 12, weight: 'bold' },
            rotation: (context) => (context.dataIndex * 72 + 36 - 90) % 360
          }
        }
      }
    });
  }
} catch (error) {
  console.error('Chart initialization failed:', error);
}

function formatFC(amount) {
  return (Number(amount) || 0).toFixed(2);
}

async function updateBalance() {
  try {
    // Ensure balance is a valid number
    balance = Number(balance) || 0;
    balanceDisplay.textContent = `Balance: ${formatFC(balance)} FC`;
    
    // Save to server if possible
    saveBalanceToServer();
  } catch (error) {
    console.error('Error updating balance display:', error);
    balanceDisplay.textContent = `Balance: 0.0000 FC`;
  }
}

async function saveBalanceToServer() {
  try {
    // Ensure we have valid user FID
    let fid = 'default_user';
    if (window.userFid && typeof window.userFid === 'number') {
      fid = window.userFid.toString();
    } else if (window.userFid && typeof window.userFid === 'string' && window.userFid !== 'null') {
      fid = window.userFid;
    }
    
    const response = await fetch(`/api/user/${fid}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        balance: Number(balance) || 0,
        last_spin: Number(lastSpin) || 0,
        total_winnings: Number(totalWinnings) || 0
      })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    console.error('Error saving balance to server:', error);
  }
}

const SPIN_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

function canSpin() {
  const now = Date.now();
  if (!lastSpin || lastSpin === 0 || isNaN(lastSpin)) {
    return true; // First time spinning
  }
  return (now - lastSpin) >= SPIN_INTERVAL;
}

function updateSpinTimer() {
  if (!spinTimerDisplay || !dailySpinButton) return;
  
  if (canSpin()) {
    dailySpinButton.disabled = false;
    dailySpinButton.classList.remove('opacity-50');
    spinTimerDisplay.textContent = 'Daily spin available now!';
    // Send Farcaster native notification if available
    if (window.farcasterSdk && window.farcasterSdk.actions && typeof window.farcasterSdk.actions.notify === 'function') {
      window.farcasterSdk.actions.notify({
        title: '🎰 Daily Spin Available!',
        body: 'Your daily spin is ready! Come back to Food Mines and claim your rewards.'
      });
    }
  } else {
    dailySpinButton.disabled = true;
    dailySpinButton.classList.add('opacity-50');
    const timeLeft = SPIN_INTERVAL - (Date.now() - lastSpin);
    const hours = Math.floor(timeLeft / (1000 * 60 * 60));
    const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);
    spinTimerDisplay.textContent = `Next spin in ${hours}h ${minutes}m ${seconds}s`;
  }
}
if (dailySpinButton) {
  dailySpinButton.addEventListener('click', () => {
    if (canSpin() && spinModal) {
      spinModal.style.display = 'flex';
      if (spinResult) spinResult.textContent = 'Click Spin to Start!';
      if (spinButton) spinButton.disabled = false;
    }
  });
}
if (spinButton && myChart) {
  spinButton.addEventListener('click', async () => {
    if (!canSpin()) return;
    
    spinButton.disabled = true;
    if (spinResult) spinResult.textContent = 'Good Luck!';
    
    // Select reward based on weights
    const totalWeight = REWARD_WEIGHTS.reduce((sum, w) => sum + w, 0);
    let random = Math.random() * totalWeight;
    let rewardIndex = 0;
    for (let i = 0; i < REWARD_WEIGHTS.length; i++) {
      random -= REWARD_WEIGHTS[i];
      if (random <= 0) {
        rewardIndex = i;
        break;
      }
    }
    const reward = SPIN_REWARDS[rewardIndex];
    
    // Calculate wheel rotation
    const segmentAngle = 360 / SPIN_REWARDS.length;
    const baseAngle = (rewardIndex * segmentAngle) + (Math.random() * segmentAngle);
    const finalAngle = (baseAngle + 270) % 360;
    const spins = 5;
    const finalRotation = 360 * spins + finalAngle;

    if (gsap) {
      gsap.to(myChart.options, {
        rotation: finalRotation,
        duration: 4,
        ease: "power4.out",
        onUpdate: () => myChart.update(),
        onComplete: async () => {
          // Find matching result
          for (let i of rotationValues) {
            if ((finalAngle >= i.minDegree && finalAngle <= i.maxDegree) ||
                (i.minDegree > i.maxDegree && (finalAngle >= i.minDegree || finalAngle <= i.maxDegree))) {
              
              const rewardValue = SPIN_REWARDS.find(r => r.label === i.value).value;
              
              // Update balance and last spin time
              balance += rewardValue;
              lastSpin = Date.now();
              
              // Save to database immediately
              await saveBalanceToServer();
              await updateBalance();
              
              // Schedule next daily spin notification (24 hours from now)
              scheduleNextSpinNotification();
              
              if (spinResult) {
                spinResult.textContent = reward.label === 'Better Luck' ? 
                  'Better Luck Next Time!' : 
                  `You won ${rewardValue} FC!`;
              }
              
              updateSpinTimer();
              
              setTimeout(() => {
                if (spinModal) spinModal.style.display = 'none';
                myChart.options.rotation = 0;
                myChart.update();
              }, 2000);
              break;
            }
          }
          spinButton.disabled = false;
        }
      });
    }
  });
}
setInterval(updateSpinTimer, 1000);
updateSpinTimer();

// Notification functions for daily spin reminders
function scheduleNextSpinNotification() {
  // Clear any existing notification timeout
  if (window.spinNotificationTimeout) {
    clearTimeout(window.spinNotificationTimeout);
  }
  
  // Schedule notification for when next spin becomes available (24 hours from now)
  const notificationDelay = 24 * 60 * 60 * 1000; // 24 hours
  
  window.spinNotificationTimeout = setTimeout(async () => {
    await sendSpinNotification();
  }, notificationDelay);
  
  console.log('Next spin notification scheduled for 24 hours from now');
}

async function sendSpinNotification() {
  try {
    // Only send if user has notification token
    const notificationToken = localStorage.getItem('notificationToken');
    if (!notificationToken) {
      console.log('No notification token available for daily spin reminder');
      return;
    }
    
    let fid = 'default_user';
    if (window.userFid && typeof window.userFid === 'number') {
      fid = window.userFid.toString();
    } else if (window.userFid && typeof window.userFid === 'string' && window.userFid !== 'null') {
      fid = window.userFid;
    }
    
    // Send notification via our API
    await fetch('/api/send-notification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fid: fid,
        title: '🎰 Daily Spin Available!',
        message: 'Your daily spin is ready! Come back to Food Mines and claim your rewards.'
      })
    });
    
    console.log('Daily spin notification sent successfully');
  } catch (error) {
    console.error('Failed to send daily spin notification:', error);
  }
}

// Check if user should be notified when they visit the app
function checkForAvailableSpin() {
  if (canSpin() && localStorage.getItem('notificationToken')) {
    // User has available spin and notifications enabled
    // Show a subtle in-app reminder
    const spinButton = document.getElementById('daily-spin');
    if (spinButton) {
      spinButton.style.backgroundColor = '#10b981'; // Green color
      spinButton.style.animation = 'pulse 2s infinite';
    }
    
    console.log('Daily spin is available - highlighting spin button');
  }
}

// Call on page load
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(checkForAvailableSpin, 2000); // Wait for initialization
});

function createGrid() {
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 0; i < 25; i++) {
    const tile = document.createElement('div');
    tile.classList.add('tile');
    tile.dataset.index = i;
    tile.textContent = '🍽️';
    tile.addEventListener('click', () => revealTile(i));
    grid.appendChild(tile);
  }
}
createGrid();

if (startButton) {
  startButton.addEventListener('click', () => {
    if (gameActive) return;
    betAmount = parseFloat(betInput?.value || 0);
    const numMines = parseInt(minesInput?.value || 5);
    if (isNaN(betAmount) || betAmount < 1 || betAmount > balance) {
      if (gameStatus) gameStatus.textContent = 'Bet must be at least 1 FC and not exceed balance!';
      return;
    }
    if (isNaN(numMines) || numMines < 1 || numMines > 24) {
      if (gameStatus) gameStatus.textContent = 'Please select 1–24 spoiled food!';
      return;
    }
    balance -= betAmount;
    updateBalance();
    gameActive = true;
    revealedTiles = 0;
    multiplier = 1;
    mines = generateMines(numMines);
    if (gameStatus) gameStatus.textContent = 'Select a tile!';
    startButton.classList.add('hidden');
    if (cashOutButton) cashOutButton.classList.remove('hidden');
    updateMultiplier();
    updatePotentialWinnings();
    grid.querySelectorAll('.tile').forEach(tile => {
      tile.classList.remove('revealed-safe', 'revealed-mine');
      tile.textContent = '🍽️';
      if (gsap) gsap.to(tile, { rotationY: 0, duration: 0.3 });
    });
    const existingShareButton = document.getElementById('share-result');
    if (existingShareButton) existingShareButton.remove();
  });
}

function generateMines(numMines) {
  const mines = [];
  const availableIndices = Array.from({ length: 25 }, (_, i) => i);
  for (let i = 0; i < numMines; i++) {
    const randomIndex = Math.floor(Math.random() * availableIndices.length);
    mines.push(availableIndices[randomIndex]);
    availableIndices.splice(randomIndex, 1);
  }
  return mines.sort((a, b) => a - b);
}

function revealTile(index) {
  if (!gameActive || !grid.children[index] || grid.children[index].classList.contains('revealed-safe') || grid.children[index].classList.contains('revealed-mine')) return;

  if (mines.includes(index)) {
    grid.children[index].classList.add('revealed-mine');
    grid.children[index].textContent = '🤢';
    if (gsap) gsap.to(grid.children[index], { rotationY: 360, duration: 0.5 });
    if (gameStatus) gameStatus.textContent = 'Oh no! You hit spoiled food!';
    gameActive = false;
    startButton.classList.remove('hidden');
    if (cashOutButton) cashOutButton.classList.add('hidden');
    revealAllMines();
    logGameResult(false);
    createShareButton(false);
  } else {
    grid.children[index].classList.add('revealed-safe');
    grid.children[index].textContent = '🍕';
    if (gsap) gsap.to(grid.children[index], { rotationY: 360, duration: 0.5 });
    revealedTiles++;
    multiplier = calculateMultiplier(revealedTiles, parseInt(minesInput?.value || 5));
    updateMultiplier();
    if (revealedTiles === 25 - parseInt(minesInput?.value || 5)) {
      winGame();
    }
  }
}

function revealAllMines() {
  grid.querySelectorAll('.tile').forEach((tile, index) => {
    if (mines.includes(index) && !tile.classList.contains('revealed-mine')) {
      tile.classList.add('revealed-mine');
      tile.textContent = '🤢';
      if (gsap) gsap.to(tile, { rotationY: 360, duration: 0.5, delay: 0.2 });
    }
  });
}

function calculateMultiplier(revealed, numMines) {
  // Balanced combinatorial multiplier with square root dampening and 25x cap
  const totalTiles = 25;
  let multiplier = 1;
  let minesLeft = numMines;
  let tilesLeft = totalTiles;
  for (let i = 0; i < revealed; i++) {
    multiplier *= (tilesLeft - minesLeft) / tilesLeft;
    tilesLeft--;
  }
  let finalMultiplier = Math.sqrt(1 / multiplier);
  return Math.min(finalMultiplier, 25);
}

function updateMultiplier() {
  const formatted = Number(multiplier).toFixed(2);
  if (multiplierDisplay) {
    multiplierDisplay.textContent = `Multiplier: ${formatted}x`;
  }
  updatePotentialWinnings();
}

if (cashOutButton) {
  cashOutButton.addEventListener('click', () => {
    if (!gameActive) return;
    winGame();
  });
}

function updatePotentialWinnings() {
  if (winningsDisplay && gameActive) {
    const potential = Number(betAmount) * Number(multiplier);
    winningsDisplay.textContent = `Potential Winnings: ${formatFC(potential)} FC`;
  } else if (winningsDisplay) {
    winningsDisplay.textContent = `Potential Winnings: 0.00 FC`;
  }
}

async function winGame() {
  const winnings = Number(betAmount * multiplier);
  balance = Number(balance) + winnings;
  totalWinnings = Number(totalWinnings) + winnings;
  await logGameResult(true);
  await updateBalance();
  if (gameStatus) gameStatus.textContent = `Congratulations! You won ${formatFC(winnings)} FC!`;
  gameActive = false;
  startButton.classList.remove('hidden');
  if (cashOutButton) cashOutButton.classList.add('hidden');
  triggerConfetti();
  createShareButton(true, winnings);
  updatePotentialWinnings();
}

async function logGameResult(isWin) {
  try {
    // Ensure we have valid user FID
    let fid = 'default_user';
    if (window.userFid && typeof window.userFid === 'number') {
      fid = window.userFid.toString();
    } else if (window.userFid && typeof window.userFid === 'string' && window.userFid !== 'null') {
      fid = window.userFid;
    }
    
    const winnings = isWin ? Number(betAmount) * Number(multiplier) : 0;
    const response = await fetch(`/api/game/${fid}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bet_amount: Number(betAmount) || 1,
        multiplier: Number(multiplier) || 1,
        winnings: Number(winnings) || 0,
        is_win: Boolean(isWin)
      })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    console.error('Error logging game result:', error);
  }
}

function triggerConfetti() {
  const canvas = document.getElementById('confetti');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const particles = [];
  for (let i = 0; i < 100; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 10 + 5,
      speedX: Math.random() * 6 - 3,
      speedY: Math.random() * 6 - 3,
      color: `hsl(${Math.random() * 360}, 70%, 50%)`
    });
  }
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      p.x += p.speedX;
      p.y += p.speedY;
      p.size *= 0.95;
    });
    if (particles.some(p => p.size > 0.2)) requestAnimationFrame(animate);
  }
  animate();
}

function createShareButton(isWin, winnings = 0) {
  const existingShareButton = document.getElementById('share-result');
  if (existingShareButton) existingShareButton.remove();

  const shareButton = document.createElement('button');
  shareButton.id = 'share-result';
  shareButton.className = 'bg-blue-500 hover:bg-blue-600 text-white font-semibold py-1 px-3 rounded-lg mt-2 flex items-center justify-center mx-auto';
  shareButton.innerHTML = '<span class="material-icons mr-1">share</span> Share Result';
  shareButton.addEventListener('click', () => sharePost(isWin, winnings));
  if (gameStatus?.parentElement) gameStatus.parentElement.appendChild(shareButton);
}

async function sharePost(isWin, winnings = 0) {
  const gameResult = isWin ? `WON ${formatFC(winnings)} FC` : 'Hit spoiled food!';
  const multiplierText = isWin ? ` with ${multiplier.toFixed(2)}x multiplier` : '';
  
  const postText = `🍕 Food Mines Result: ${gameResult}${multiplierText}!\n\n` +
    `Play this addictive Farcaster Mini App: https://food-mines-app.vercel.app\n\n` +
    `${isWin ? '#FoodMinesWin' : '#FoodMinesLoss'} #Farcaster #MiniApp`;

  try {
    // Use Farcaster SDK to compose cast
    if (window.farcasterSdk && window.farcasterSdk.actions.composeCast) {
      try {
        await window.farcasterSdk.actions.composeCast({
          text: postText,
          embeds: ['https://food-mines-app.vercel.app']
        });
        console.log('Cast composed successfully via Farcaster SDK');
        return;
      } catch (sdkError) {
        console.log('SDK compose failed, falling back to manual share:', sdkError);
      }
    }
    
    // Fallback: Copy to clipboard
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(postText);
      alert('✅ Share text copied to clipboard!\n\nNow you can paste it in a new Farcaster cast.');
    } else {
      // Final fallback: show text for manual copy
      const textarea = document.createElement('textarea');
      textarea.value = postText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      alert('✅ Share text copied!\n\nNow you can paste it in a new Farcaster cast.');
    }
  } catch (error) {
    console.error('Sharing failed:', error);
    // Last resort: show the text
    prompt('Copy this text to share on Farcaster:', postText);
  }
}

async function updateLeaderboard() {
  if (!leaderboardModal) return;
  const table = document.getElementById('leaderboard-table');
  if (!table) return;
  
  try {
    const response = await fetch('/api/leaderboard');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const players = await response.json();
    
  table.innerHTML = '<table class="w-full text-white"><tr><th>Rank</th><th>Player</th><th>Balance (FC)</th></tr></table>';
    const tbody = table.querySelector('table');

    if (players.length === 0) {
      const row = document.createElement('tr');
      row.innerHTML = '<td colspan="3" class="text-center">No players yet!</td>';
      tbody.appendChild(row);
      return;
    }
    
    // Filter out default/invalid users and resolve FIDs to usernames
    const validPlayers = players.filter(player => {
      const fid = player.fid;
      return fid && 
             fid !== 'default_user' && 
             fid !== 'default_fid' && 
             fid !== 'undefined' && 
             fid !== 'null' &&
             !fid.includes('user123');
    });
    
    if (validPlayers.length === 0) {
      const row = document.createElement('tr');
      row.innerHTML = '<td colspan="3" class="text-center">No valid players yet!</td>';
      tbody.appendChild(row);
      return;
    }
    
    // Get all unique FIDs for username resolution
    const fids = validPlayers.map(player => player.fid).filter(fid => !isNaN(fid));
    
    let userProfiles = {};
    
    // Try to resolve FIDs to usernames using external API
    if (fids.length > 0) {
      try {
        console.log('Resolving usernames for FIDs:', fids);
        const profileResponse = await fetch('/api/resolve-users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fids })
        });
        
        if (profileResponse.ok) {
          const profileData = await profileResponse.json();
          userProfiles = profileData.profiles || {};
          console.log('Resolved usernames:', userProfiles);
        } else {
          console.error('Username resolution failed:', profileResponse.status);
        }
      } catch (error) {
        console.error('Error resolving usernames:', error);
      }
    }
    
    // Display players with resolved usernames
    validPlayers.forEach((player, index) => {
      const row = document.createElement('tr');
      
      // Use resolved username mapping, fallback to fid format
      const profile = userProfiles[player.fid];
      const displayName = profile ? 
        (profile.displayName || profile.username || `fid-${player.fid}`) : 
        `fid-${player.fid}`;
      
      row.innerHTML = `
        <td>${index + 1}</td>
        <td>${displayName}</td>
        <td>${formatFC(player.balance)} FC</td>
      `;
      tbody.appendChild(row);
    });
    
  } catch (error) {
    console.error('Error updating leaderboard:', error);
    table.innerHTML = '<table class="w-full text-white"><tr><td colspan="3" class="text-center">Failed to load leaderboard</td></tr></table>';
  }
}

async function showGameHistory() {
  const historyTable = document.getElementById('history-table')?.querySelector('tbody');
  if (!historyTable) return;
  
  try {
    let fid = 'default_user';
    if (window.userFid && typeof window.userFid === 'number') {
      fid = window.userFid.toString();
    } else if (window.userFid && typeof window.userFid === 'string' && window.userFid !== 'null') {
      fid = window.userFid;
    }
    
    const response = await fetch(`/api/game/${fid}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const games = await response.json();
    
    historyTable.innerHTML = '';
    if (!games || games.length === 0) {
      historyTable.innerHTML = '<tr><td colspan="5" class="text-center">No games played yet!</td></tr>';
    } else {
      // Show user's own game history
      const userDisplayName = window.userInfo ? 
        (window.userInfo.displayName || window.userInfo.username || `Player ${fid}`) : 
        `Player ${fid}`;
      
      games.forEach(game => {
        const row = document.createElement('tr');
        row.innerHTML = `
          <td>${new Date(game.created_at).toLocaleString()}</td>
          <td>${formatFC(game.bet_amount)} FC</td>
          <td>${Number(game.multiplier).toFixed(2)}x</td>
          <td>${formatFC(game.winnings)} FC</td>
          <td>${game.is_win ? '🎉 Win' : '💔 Loss'}</td>
        `;
        historyTable.appendChild(row);
      });
    }
    if (historyModal) historyModal.style.display = 'flex';
  } catch (error) {
    console.error('Error fetching game history:', error);
    historyTable.innerHTML = '<tr><td colspan="5" class="text-center">Failed to load history</td></tr>';
  }
}

if (infoButton) {
  infoButton.addEventListener('click', () => {
    if (infoModal) infoModal.style.display = 'flex';
  });
}
if (closeInfo) {
  closeInfo.addEventListener('click', () => {
    if (infoModal) infoModal.style.display = 'none';
  });
}
if (leaderboardButton) {
  leaderboardButton.addEventListener('click', () => {
    updateLeaderboard();
    if (leaderboardModal) leaderboardModal.style.display = 'flex';
  });
}
if (closeLeaderboard) {
  closeLeaderboard.addEventListener('click', () => {
    if (leaderboardModal) leaderboardModal.style.display = 'none';
  });
}
if (closeSpin) {
  closeSpin.addEventListener('click', () => {
    if (spinModal) spinModal.style.display = 'none';
    if (myChart) {
      myChart.options.rotation = 0;
      myChart.update();
    }
  });
}
if (historyButton) {
  historyButton.addEventListener('click', showGameHistory);
}
if (closeHistory) {
  closeHistory.addEventListener('click', () => {
    if (historyModal) historyModal.style.display = 'none';
  });
}