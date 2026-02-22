import economyEngine from '../economy/economyEngine.js';
import taxSystem from '../economy/taxSystem.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';

class DadosGame {
  async play(whatsappId, bet, prediction = null) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    // Lanzar dos dados
    const dice1 = Math.floor(Math.random() * 6) + 1;
    const dice2 = Math.floor(Math.random() * 6) + 1;
    const total = dice1 + dice2;

    let won = false;
    let multiplier = 0;
    let resultText = '';

    if (prediction) {
      // Apuesta específica
      const pred = prediction.toLowerCase();
      
      if (pred === 'par' && total % 2 === 0) {
        won = true;
        multiplier = 2;
        resultText = 'Par - ¡Ganaste!';
      } else if (pred === 'impar' && total % 2 !== 0) {
        won = true;
        multiplier = 2;
        resultText = 'Impar - ¡Ganaste!';
      } else if (pred === 'alto' && total >= 8) {
        won = true;
        multiplier = 2;
        resultText = 'Alto (8+) - ¡Ganaste!';
      } else if (pred === 'bajo' && total <= 6) {
        won = true;
        multiplier = 2;
        resultText = 'Bajo (6-) - ¡Ganaste!';
      } else if (pred === total.toString()) {
        won = true;
        multiplier = 10;
        resultText = `Número exacto (${total}) - ¡JACKPOT!`;
      } else if (pred === 'dobles' && dice1 === dice2) {
        won = true;
        multiplier = 5;
        resultText = 'Dobles - ¡Ganaste!';
      } else {
        resultText = 'Perdiste';
      }
    } else {
      // Modo simple - solo tirar dados
      if (total >= 7) {
        won = true;
        multiplier = 1.5;
        resultText = 'Total >= 7 - ¡Ganaste!';
      } else {
        resultText = 'Total < 7 - Perdiste';
      }
    }

    let netResult = 0;

    if (won) {
      const winnings = Math.floor(betValidation.value * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_dados');
      netResult = taxResult.netAmount - betValidation.value;
      
      user.balance += netResult;
      user.stats.casinoWins += 1;
      
      const economy = await economyEngine.getEconomy();
      economy.moneySupply = Math.max(0, economy.moneySupply + netResult);
      await economy.save();
      economyEngine.invalidateCache();
    } else {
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

    logger.casino(whatsappId, 'dados', betValidation.value, `${dice1}+${dice2}=${total}`, netResult);

    const diceEmojis = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

    let message = `🎲 *DADOS*\n\n`;
    message += `🎲 Dado 1: ${diceEmojis[dice1 - 1]} (${dice1})\n`;
    message += `🎲 Dado 2: ${diceEmojis[dice2 - 1]} (${dice2})\n`;
    message += `📊 Total: ${total}\n\n`;
    message += `📋 Resultado: ${resultText}\n\n`;
    
    if (won) {
      message += `💰 Multiplicador: x${multiplier}\n`;
      message += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else {
      message += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    message += `💰 Balance: $${user.balance.toLocaleString()}\n\n`;
    message += `💡 Opciones: par, impar, alto (8+), bajo (6-), dobles, o número exacto (2-12)`;

    return { success: true, message, won, netResult };
  }
}

export default new DadosGame();
