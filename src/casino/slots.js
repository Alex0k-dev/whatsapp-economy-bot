import economyEngine from '../economy/economyEngine.js';
import taxSystem from '../economy/taxSystem.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';

const SYMBOLS = ['🍒', '🍋', '🍊', '🍇', '💎', '7️⃣'];

const PAYOUTS = {
  '🍒🍒🍒': 5,
  '🍋🍋🍋': 8,
  '🍊🍊🍊': 10,
  '🍇🍇🍇': 15,
  '💎💎💎': 25,
  '7️⃣7️⃣7️⃣': 50
};

class SlotsGame {
  async play(whatsappId, bet) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    // Girar slots
    const slot1 = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
    const slot2 = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
    const slot3 = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];

    const result = `${slot1}${slot2}${slot3}`;
    const multiplier = PAYOUTS[result] || 0;
    
    let winnings = 0;
    let netResult = 0;
    
    if (multiplier > 0) {
      // Ganó
      winnings = Math.floor(betValidation.value * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_slots');
      netResult = taxResult.netAmount - betValidation.value;
      
      user.balance += netResult;
      user.stats.casinoWins += 1;
      
      const economy = await economyEngine.getEconomy();
      economy.moneySupply = Math.max(0, economy.moneySupply + netResult);
      await economy.save();
      economyEngine.invalidateCache();
    } else {
      // Perdió
      user.balance -= betValidation.value;
      netResult = -betValidation.value;
      user.stats.casinoLosses += 1;
      
      const economy = await economyEngine.getEconomy();
      economy.moneySupply = Math.max(0, economy.moneySupply - betValidation.value);
      economy.nationalFund += betValidation.value * 0.5; // 50% al fondo
      await economy.save();
      economyEngine.invalidateCache();
    }

    await user.save();

    logger.casino(whatsappId, 'slots', betValidation.value, result, netResult);

    let message = `🎰 *SLOTS*\n\n`;
    message += `[ ${slot1} | ${slot2} | ${slot3} ]\n\n`;
    
    if (multiplier > 0) {
      message += `🎉 ¡GANASTE!\n`;
      message += `💰 Multiplicador: x${multiplier}\n`;
      message += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else {
      message += `❌ Perdiste\n`;
      message += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    message += `💰 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message, won: multiplier > 0, netResult };
  }
}

export default new SlotsGame();
