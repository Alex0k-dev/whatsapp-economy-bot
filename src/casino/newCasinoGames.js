import economyEngine from '../economy/economyEngine.js';
import taxSystem from '../economy/taxSystem.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';

// Almacenar juegos activos
const activeGames = new Map();
const dailyRaspaCount = new Map();

class NewCasinoGames {

  // ==========================================
  // 🎲 DADO (1 vs Bot)
  // ==========================================
  async dado(whatsappId, bet) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    if (betValidation.value < 500) {
      return {
        success: false,
        message: '❌ Apuesta mínima: $500\n💡 Este juego es de alto riesgo'
      };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    const diceEmojis = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    const playerDice = Math.floor(Math.random() * 6) + 1;
    const botDice = Math.floor(Math.random() * 6) + 1;

    let won = false;
    let multiplier = 0;
    let result = '';

    if (playerDice > botDice) {
      won = true;
      multiplier = 2;
      result = '¡Ganaste!';
    } else if (playerDice < botDice) {
      result = 'Perdiste';
    } else {
      multiplier = 1;
      result = 'Empate';
    }

    let netResult = 0;

    if (multiplier > 1) {
      const winnings = Math.floor(betValidation.value * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_dado');
      netResult = taxResult.netAmount - betValidation.value;
      
      user.balance += netResult;
      user.stats.casinoWins += 1;
      
      const economy = await economyEngine.getEconomy();
      economy.moneySupply = Math.max(0, economy.moneySupply + netResult);
      await economy.save();
      economyEngine.invalidateCache();
    } else if (multiplier === 1) {
      netResult = 0;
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

    logger.casino(whatsappId, 'dado', betValidation.value, result, netResult);

    let msg = `🎲 *DADO vs BOT*\n\n`;
    msg += `👤 Tú: ${diceEmojis[playerDice]} *${playerDice}*\n`;
    msg += `🤖 Bot: ${diceEmojis[botDice]} *${botDice}*\n\n`;
    msg += `📊 *${result}*\n\n`;
    
    if (won) {
      msg += `💰 Multiplicador: x${multiplier}\n`;
      msg += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else if (multiplier === 1) {
      msg += `🔄 Apuesta devuelta\n`;
    } else {
      msg += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    msg += `💰 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message: msg, won };
  }

  // ==========================================
  // 🪙 COINFLIP
  // ==========================================
  async coinflip(whatsappId, bet, choice) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    if (!choice || !['cara', 'cruz', 'heads', 'tails'].includes(choice.toLowerCase())) {
      return {
        success: false,
        message: '❌ Elige: cara o cruz\n💡 Ejemplo: !coinflip 1000 cara'
      };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    const normalizedChoice = choice.toLowerCase() === 'heads' ? 'cara' : 
                             choice.toLowerCase() === 'tails' ? 'cruz' : 
                             choice.toLowerCase();

    const result = Math.random() < 0.5 ? 'cara' : 'cruz';
    const won = result === normalizedChoice;

    let netResult = 0;

    if (won) {
      const winnings = betValidation.value * 2;
      const taxResult = await taxSystem.applyTax(winnings, 'casino_coinflip');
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

    logger.casino(whatsappId, 'coinflip', betValidation.value, result, netResult);

    const coinEmoji = result === 'cara' ? '🪙' : '🎯';

    let msg = `🪙 *COINFLIP*\n\n`;
    msg += `${coinEmoji} Resultado: *${result.toUpperCase()}*\n`;
    msg += `💸 Tu elección: *${normalizedChoice.toUpperCase()}*\n\n`;
    
    if (won) {
      msg += `🎉 *¡GANASTE!*\n`;
      msg += `💰 Multiplicador: x2\n`;
      msg += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else {
      msg += `❌ Perdiste\n`;
      msg += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    msg += `💰 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message: msg, won };
  }

  // ==========================================
  // 🎫 RASPA (10 intentos/día)
  // ==========================================
  async raspa(whatsappId, bet) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    // Verificar límite diario
    const today = new Date().toDateString();
    const key = `${whatsappId}_${today}`;
    const count = dailyRaspaCount.get(key) || 0;

    if (count >= 10) {
      return {
        success: false,
        message: '❌ Límite diario alcanzado\n🎫 Solo puedes raspar 10 veces al día\n⏰ Vuelve mañana'
      };
    }

    dailyRaspaCount.set(key, count + 1);

    const symbols = ['🍒', '🍋', '🍊', '💎', '⭐', '7️⃣'];
    const s1 = symbols[Math.floor(Math.random() * symbols.length)];
    const s2 = symbols[Math.floor(Math.random() * symbols.length)];
    const s3 = symbols[Math.floor(Math.random() * symbols.length)];

    let multiplier = 0;
    let result = '';

    // 3 iguales
    if (s1 === s2 && s2 === s3) {
      if (s1 === '7️⃣') {
        multiplier = 10;
        result = 'JACKPOT! 7️⃣7️⃣7️⃣';
      } else if (s1 === '💎') {
        multiplier = 5;
        result = 'Diamantes! 💎💎💎';
      } else if (s1 === '⭐') {
        multiplier = 3;
        result = 'Estrellas! ⭐⭐⭐';
      } else {
        multiplier = 2;
        result = 'Triple!';
      }
    }
    // 2 iguales
    else if (s1 === s2 || s2 === s3 || s1 === s3) {
      multiplier = 1.5;
      result = 'Doble';
    }

    let netResult = 0;

    if (multiplier > 0) {
      const winnings = Math.floor(betValidation.value * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_raspa');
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
      
      result = 'Sin suerte';
    }

    await user.save();

    logger.casino(whatsappId, 'raspa', betValidation.value, result, netResult);

    const remaining = 10 - (count + 1);

    let msg = `🎫 *RASPA-Y-GANA*\n\n`;
    msg += `[ ${s1} ${s2} ${s3} ]\n\n`;
    msg += `📊 *${result}*\n\n`;
    
    if (multiplier > 0) {
      msg += `🎉 *¡GANASTE!*\n`;
      msg += `💰 Multiplicador: x${multiplier}\n`;
      msg += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else {
      msg += `❌ Sin premio\n`;
      msg += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    msg += `💰 Balance: $${user.balance.toLocaleString()}\n`;
    msg += `🎫 Intentos restantes hoy: ${remaining}`;

    return { success: true, message: msg, won: multiplier > 0 };
  }

  // ==========================================
  // 🪜 LADDER (Escalera de Riesgo)
  // ==========================================
  async ladderStart(whatsappId, bet) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    if (activeGames.has(`ladder_${whatsappId}`)) {
      return {
        success: false,
        message: '⚠️ Ya tienes un juego activo\n💡 Usa !subir o !cobrar'
      };
    }

    user.balance -= betValidation.value;
    await user.save();

    const game = {
      bet: betValidation.value,
      level: 1,
      currentAmount: betValidation.value,
      startTime: Date.now()
    };

    activeGames.set(`ladder_${whatsappId}`, game);

    // Auto-expirar en 5 minutos
    setTimeout(() => {
      if (activeGames.has(`ladder_${whatsappId}`)) {
        activeGames.delete(`ladder_${whatsappId}`);
      }
    }, 5 * 60 * 1000);

    let msg = `🪜 *ESCALERA DEL RIESGO*\n\n`;
    msg += `📊 Nivel: 1/5\n`;
    msg += `💰 Cantidad actual: $${betValidation.value.toLocaleString()}\n`;
    msg += `📈 Próximo nivel: x1.5\n`;
    msg += `✅ Probabilidad: 80%\n\n`;
    msg += `*!subir* - Intentar subir\n`;
    msg += `*!cobrar* - Retirar ganancia`;

    return { success: true, message: msg };
  }

  async ladderClimb(whatsappId) {
    const game = activeGames.get(`ladder_${whatsappId}`);
    if (!game) {
      return {
        success: false,
        message: '❌ No tienes juego activo\n💡 Usa !ladder [apuesta] para empezar'
      };
    }

    if (game.level >= 5) {
      return {
        success: false,
        message: '🏆 ¡Ya llegaste al nivel máximo!\n💡 Usa !cobrar para retirar'
      };
    }

    const chances = [0.8, 0.7, 0.6, 0.5, 0.4];
    const success = Math.random() < chances[game.level - 1];

    if (success) {
      game.level += 1;
      game.currentAmount = Math.floor(game.currentAmount * 1.5);

      if (game.level === 5) {
        activeGames.delete(`ladder_${whatsappId}`);
        
        const user = await economyEngine.getUser(whatsappId);
        const taxResult = await taxSystem.applyTax(game.currentAmount, 'casino_ladder');
        user.balance += taxResult.netAmount;
        user.stats.casinoWins += 1;
        
        const economy = await economyEngine.getEconomy();
        economy.moneySupply = Math.max(0, economy.moneySupply + taxResult.netAmount - game.bet);
        await economy.save();
        economyEngine.invalidateCache();
        
        await user.save();

        logger.casino(whatsappId, 'ladder', game.bet, 'WIN_MAX', taxResult.netAmount - game.bet);

        let msg = `🪜 *¡NIVEL MÁXIMO!*\n\n`;
        msg += `🏆 Llegaste al nivel 5\n`;
        msg += `💰 Premio: $${taxResult.netAmount.toLocaleString()}\n`;
        msg += `💵 Balance: $${user.balance.toLocaleString()}`;

        return { success: true, message: msg, won: true };
      }

      let msg = `🪜 *ESCALERA*\n\n`;
      msg += `✅ ¡Subiste!\n`;
      msg += `📊 Nivel: ${game.level}/5\n`;
      msg += `💰 Cantidad actual: $${game.currentAmount.toLocaleString()}\n`;
      msg += `📈 Próximo nivel: x1.5\n`;
      msg += `✅ Probabilidad: ${(chances[game.level - 1] * 100).toFixed(0)}%\n\n`;
      msg += `*!subir* - Seguir subiendo\n`;
      msg += `*!cobrar* - Retirar ganancia`;

      return { success: true, message: msg };
    } else {
      activeGames.delete(`ladder_${whatsappId}`);
      
      const economy = await economyEngine.getEconomy();
      economy.moneySupply = Math.max(0, economy.moneySupply - game.bet);
      economy.nationalFund += game.bet * 0.5;
      await economy.save();
      economyEngine.invalidateCache();

      logger.casino(whatsappId, 'ladder', game.bet, 'FAIL', -game.bet);

      let msg = `🪜 *ESCALERA*\n\n`;
      msg += `💥 ¡Te caíste!\n`;
      msg += `😔 Perdiste todo\n`;
      msg += `💸 Pérdida: $${game.bet.toLocaleString()}`;

      return { success: true, message: msg, won: false };
    }
  }

  async ladderCashout(whatsappId) {
    const game = activeGames.get(`ladder_${whatsappId}`);
    if (!game) {
      return {
        success: false,
        message: '❌ No tienes juego activo'
      };
    }

    activeGames.delete(`ladder_${whatsappId}`);

    const user = await economyEngine.getUser(whatsappId);
    const taxResult = await taxSystem.applyTax(game.currentAmount, 'casino_ladder');
    user.balance += taxResult.netAmount;
    user.stats.casinoWins += 1;
    
    const economy = await economyEngine.getEconomy();
    economy.moneySupply = Math.max(0, economy.moneySupply + taxResult.netAmount - game.bet);
    await economy.save();
    economyEngine.invalidateCache();
    
    await user.save();

    logger.casino(whatsappId, 'ladder', game.bet, 'CASHOUT', taxResult.netAmount - game.bet);

    let msg = `🪜 *RETIRO EXITOSO*\n\n`;
    msg += `📊 Llegaste al nivel ${game.level}\n`;
    msg += `💰 Retiraste: $${taxResult.netAmount.toLocaleString()}\n`;
    msg += `💵 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message: msg, won: true };
  }

  // ==========================================
  // 🎲 BET (Mesa Grupal)
  // ==========================================
  async betStart(whatsappId, groupId, bet) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    if (activeGames.has(`bet_${groupId}`)) {
      return {
        success: false,
        message: '⚠️ Ya hay una mesa activa\n💡 Usa !join para unirte'
      };
    }

    user.balance -= betValidation.value;
    await user.save();

    const game = {
      creator: whatsappId,
      bet: betValidation.value,
      players: [{ id: whatsappId, rolled: false, dice: 0 }],
      pot: betValidation.value,
      startTime: Date.now()
    };

    activeGames.set(`bet_${groupId}`, game);

    // Auto-expirar en 3 minutos
    setTimeout(() => {
      if (activeGames.has(`bet_${groupId}`)) {
        activeGames.delete(`bet_${groupId}`);
      }
    }, 3 * 60 * 1000);

    let msg = `🎲 *MESA DE APUESTAS*\n\n`;
    msg += `💰 Apuesta: $${betValidation.value.toLocaleString()}\n`;
    msg += `👥 Jugadores: 1/6\n`;
    msg += `💵 Bote: $${betValidation.value.toLocaleString()}\n\n`;
    msg += `*!join* - Unirse\n`;
    msg += `*!tirar* - Lanzar dado\n`;
    msg += `⏰ 3 minutos para jugar`;

    return { success: true, message: msg };
  }

  async betJoin(whatsappId, groupId) {
    const game = activeGames.get(`bet_${groupId}`);
    if (!game) {
      return {
        success: false,
        message: '❌ No hay mesa activa\n💡 Crea una con !bet [apuesta]'
      };
    }

    if (game.players.length >= 6) {
      return {
        success: false,
        message: '❌ La mesa está llena (6/6)'
      };
    }

    if (game.players.some(p => p.id === whatsappId)) {
      return {
        success: false,
        message: '⚠️ Ya estás en la mesa'
      };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, game.bet);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    user.balance -= game.bet;
    await user.save();

    game.players.push({ id: whatsappId, rolled: false, dice: 0 });
    game.pot += game.bet;

    let msg = `🎲 *MESA DE APUESTAS*\n\n`;
    msg += `✅ Te uniste a la mesa\n`;
    msg += `👥 Jugadores: ${game.players.length}/6\n`;
    msg += `💵 Bote: $${game.pot.toLocaleString()}\n\n`;
    msg += `*!tirar* - Lanzar tu dado`;

    return { success: true, message: msg };
  }

  async betRoll(whatsappId, groupId) {
    const game = activeGames.get(`bet_${groupId}`);
    if (!game) {
      return {
        success: false,
        message: '❌ No hay mesa activa'
      };
    }

    const player = game.players.find(p => p.id === whatsappId);
    if (!player) {
      return {
        success: false,
        message: '❌ No estás en la mesa\n💡 Usa !join'
      };
    }

    if (player.rolled) {
      return {
        success: false,
        message: '⚠️ Ya lanzaste tu dado'
      };
    }

    const diceEmojis = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    player.dice = Math.floor(Math.random() * 6) + 1;
    player.rolled = true;

    const allRolled = game.players.every(p => p.rolled);

    if (allRolled) {
      activeGames.delete(`bet_${groupId}`);

      const maxDice = Math.max(...game.players.map(p => p.dice));
      const winners = game.players.filter(p => p.dice === maxDice);
      const prizePerWinner = Math.floor(game.pot / winners.length);

      for (const winner of winners) {
        const user = await economyEngine.getUser(winner.id);
        const taxResult = await taxSystem.applyTax(prizePerWinner, 'casino_bet');
        user.balance += taxResult.netAmount;
        user.stats.casinoWins += 1;
        await user.save();
      }

      const economy = await economyEngine.getEconomy();
      const totalPaid = prizePerWinner * winners.length;
      const totalBet = game.pot;
      economy.moneySupply = Math.max(0, economy.moneySupply + totalPaid - totalBet);
      await economy.save();
      economyEngine.invalidateCache();

      logger.casino(whatsappId, 'bet', game.bet, 'COMPLETE', totalPaid - totalBet);

      let msg = `🎲 *RESULTADOS*\n\n`;
      game.players.forEach(p => {
        const user = p.id.split('@')[0];
        msg += `${diceEmojis[p.dice]} ${user}: ${p.dice}\n`;
      });
      msg += `\n🏆 Ganador${winners.length > 1 ? 'es' : ''}: `;
      msg += winners.map(w => w.id.split('@')[0]).join(', ');
      msg += `\n💰 Premio: $${prizePerWinner.toLocaleString()}`;

      return { success: true, message: msg };
    } else {
      let msg = `🎲 *MESA DE APUESTAS*\n\n`;
      msg += `${diceEmojis[player.dice]} Lanzaste: *${player.dice}*\n\n`;
      msg += `👥 Esperando: ${game.players.filter(p => !p.rolled).length} jugadores\n`;
      msg += `💵 Bote: $${game.pot.toLocaleString()}`;

      return { success: true, message: msg };
    }
  }
}

export default new NewCasinoGames();