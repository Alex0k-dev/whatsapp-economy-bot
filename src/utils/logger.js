// Sistema de logs simple y funcional
export default {
  info: (cat, msg, data = {}) => console.log(`[INFO] ${cat}:`, msg, JSON.stringify(data)),
  
  warn: (cat, msg, data = {}) => console.warn(`[WARN] ${cat}:`, msg, JSON.stringify(data)),
  
  error: (cat, msg, data = {}) => console.error(`[ERROR] ${cat}:`, msg, JSON.stringify(data)),
  
  economyLog: (action, user, amount, details = {}) => {
    console.log(`[ECONOMY] ${action} | User: ${user} | Amount: $${amount}`);
  },
  
  security: (action, user, details = {}) => {
    console.warn(`[SECURITY] ${action} | User: ${user}`);
  },
  
  adminAction: (admin, action, details = {}) => {
    console.log(`[ADMIN] ${admin} | Action: ${action}`);
  },
  
  casino: (user, game, bet, result, win) => {
    console.log(`[CASINO] ${game} | User: ${user} | Bet: $${bet} | Win: $${win}`);
  },
  
  collapse: (rate, supply) => {
    console.error(`[COLLAPSE] Rate: ${rate}% | Supply: $${supply}`);
  },
  
  election: (action, details = {}) => {
    console.log(`[ELECTION] ${action}`);
  },
  
  event: (action, details = {}) => {
    console.log(`[EVENT] ${action}`);
  },
  
  robbery: (robber, victim, amount, success) => {
    console.log(`[ROBBERY] ${robber} -> ${victim} | Amount: $${amount} | Success: ${success}`);
  },
  
  chest: (user, type, rewards) => {
    console.log(`[CHEST] User: ${user} | Type: ${type}`);
  },
  
  transaction: (from, to, amount, type) => {
    console.log(`[TRANSACTION] ${from} -> ${to} | Amount: $${amount} | Type: ${type}`);
  },
  
  illegalAttempt: (user, action, reason) => {
    console.warn(`[ILLEGAL] User: ${user} | Action: ${action} | Reason: ${reason}`);
  }
};