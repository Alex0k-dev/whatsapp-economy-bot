import economyEngine from '../economy/economyEngine.js';
import taxSystem from '../economy/taxSystem.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';

class RuletaGame {
  constructor() {
    this.numbers = Array.from({ length: 37 }, (_, i) => i); // 0-36
    this.reds = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    this.blacks = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35];
  }

  async play(whatsappId, bet, choice) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    // Validar elección
    choice = choice.toLowerCase();
    const validChoices = ['rojo', 'negro', 'par', 'impar', ...this.numbers.map(n => n.toString())];
    
    if (!validChoices.includes(choice)) {
      return {
        success: false,
        message: '❌ Apuesta inválida. Opciones: rojo, negro, par, impar, o un número (0-36)'
      };
    }

    // Girar ruleta
    const result = this.numbers[Math.floor(Math.random() * this.numbers.length)];
    const isRed = this.reds.includes(result);
    const isBlack = this.blacks.includes(result);
    const isPar = result !== 0 && result % 2 === 0;
    const isImpar = result !== 0 && result % 2 !== 0;

    let won = false;
    let multiplier = 0;

    // Determinar si ganó
    if (choice === 'rojo' && isRed) {
      won = true;
      multiplier = 2;
    } else if (choice === 'negro' && isBlack) {
      won = true;
      multiplier = 2;
    } else if (choice === 'par' && isPar) {
      won = true;
      multiplier = 2;
    } else if (choice === 'impar' && isImpar) {
      won = true;
      multiplier = 2;
    } else if (choice === result.toString()) {
      won = true;
      multiplier = 36;
    }

    let netResult = 0;

    if (won) {
      // Ganó
      const winnings = Math.floor(betValidation.value * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_ruleta');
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
      economy.nationalFund += betValidation.value * 0.5;
      await economy.save();
      economyEngine.invalidateCache();
    }

    await user.save();

    logger.casino(whatsappId, 'ruleta', betValidation.value, `${choice}:${result}`, netResult);

    // Determinar color del resultado
    let colorEmoji = '🟢'; // verde (0)
    if (isRed) colorEmoji = '🔴';
    if (isBlack) colorEmoji = '⚫';

    let message = `🎰 *RULETA*\n\n`;
    message += `🎯 Resultado: ${colorEmoji} ${result}\n`;
    message += `💸 Tu apuesta: ${choice}\n\n`;
    
    if (won) {
      message += `🎉 ¡GANASTE!\n`;
      message += `💰 Multiplicador: x${multiplier}\n`;
      message += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else {
      message += `❌ Perdiste\n`;
      message += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    message += `💰 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message, won, netResult };
  }
}

export default new RuletaGame();
