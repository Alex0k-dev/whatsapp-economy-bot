import economyEngine from '../economy/economyEngine.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';
import eventEngine from '../events/eventEngine.js';

class DueloSystem {
  constructor() {
    this.activeDuels = new Map(); // userId -> duel data
  }

  async challenge(challengerId, opponentId, bet) {
    const challenger = await economyEngine.getUser(challengerId);
    const opponent = await economyEngine.getUser(opponentId);

    // Validaciones
    const selfCheck = validators.preventSelfAction(challengerId, opponentId, 'desafiar');
    if (!selfCheck.valid) {
      return { success: false, message: selfCheck.error };
    }

    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const challengerBalanceCheck = validators.hasSufficientBalance(challenger, betValidation.value);
    if (!challengerBalanceCheck.valid) {
      return { success: false, message: challengerBalanceCheck.error };
    }

    const opponentBalanceCheck = validators.hasSufficientBalance(opponent, betValidation.value);
    if (!opponentBalanceCheck.valid) {
      return {
        success: false,
        message: `❌ El oponente no tiene suficiente dinero ($${betValidation.value.toLocaleString()} necesarios)`
      };
    }

    const banCheckChallenger = validators.isNotBanned(challenger);
    if (!banCheckChallenger.valid) {
      return { success: false, message: banCheckChallenger.error };
    }

    const banCheckOpponent = validators.isNotBanned(opponent);
    if (!banCheckOpponent.valid) {
      return { success: false, message: '❌ El oponente está baneado' };
    }

    // Verificar que el oponente no tenga un duelo activo
    if (this.activeDuels.has(opponentId)) {
      return {
        success: false,
        message: '❌ El oponente ya tiene un duelo activo'
      };
    }

    // Crear duelo
    const duelId = `${challengerId}_${Date.now()}`;
    const duel = {
      id: duelId,
      challengerId,
      opponentId,
      bet: betValidation.value,
      status: 'pending',
      createdAt: new Date()
    };

    this.activeDuels.set(duelId, duel);

    // Auto-aceptar y ejecutar (simplificado)
    // En una versión completa, esperarías confirmación del oponente
    return await this.executeDuel(duelId);
  }

  async executeDuel(duelId) {
    const duel = this.activeDuels.get(duelId);
    if (!duel) {
      return { success: false, message: '❌ Duelo no encontrado' };
    }

    const challenger = await economyEngine.getUser(duel.challengerId);
    const opponent = await economyEngine.getUser(duel.opponentId);

    // Simulación de combate (50/50 con bonos VIP)
    let challengerChance = 0.5;
    let opponentChance = 0.5;

    if (challenger.vipStatus === 'vip') challengerChance += 0.05;
    if (challenger.vipStatus === 'supervip') challengerChance += 0.1;
    
    if (opponent.vipStatus === 'vip') opponentChance += 0.05;
    if (opponent.vipStatus === 'supervip') opponentChance += 0.1;

    // Normalizar probabilidades
    const total = challengerChance + opponentChance;
    challengerChance = challengerChance / total;

    const random = Math.random();
    const challengerWins = random < challengerChance;

    let winner, loser;
    if (challengerWins) {
      winner = challenger;
      loser = opponent;
    } else {
      winner = opponent;
      loser = challenger;
    }

    // Transferir dinero
    loser.balance -= duel.bet;
    winner.balance += duel.bet;

    // Actualizar estadísticas
    winner.experience += 50;
    loser.experience += 10;

    // Verificar level up
    economyEngine.checkLevelUp(winner);
    economyEngine.checkLevelUp(loser);

    await winner.save();
    await loser.save();

    // Actualizar evento si participa
    if (winner.events.participating && winner.events.currentEvent === 'guerra') {
      await eventEngine.addEventScore(winner.whatsappId, 10);
    }

    logger.info('DUEL', 'Duelo completado', {
      winner: winner.whatsappId,
      loser: loser.whatsappId,
      bet: duel.bet
    });

    // Eliminar duelo
    this.activeDuels.delete(duelId);

    const winnerName = winner.whatsappId.split('@')[0];
    const loserName = loser.whatsappId.split('@')[0];

    let message = `⚔️ *RESULTADO DEL DUELO*\n\n`;
    message += `🏆 Ganador: ${winnerName}\n`;
    message += `💔 Perdedor: ${loserName}\n\n`;
    message += `💰 Premio: $${duel.bet.toLocaleString()}\n`;
    message += `⭐ Experiencia ganada:\n`;
    message += `  • ${winnerName}: +50 XP\n`;
    message += `  • ${loserName}: +10 XP\n\n`;
    message += `💵 Balance:\n`;
    message += `  • ${winnerName}: $${winner.balance.toLocaleString()}\n`;
    message += `  • ${loserName}: $${loser.balance.toLocaleString()}`;

    return {
      success: true,
      message,
      winner,
      loser,
      challengerWins
    };
  }

  // Limpiar duelos antiguos (más de 5 minutos)
  cleanOldDuels() {
    const now = Date.now();
    for (const [duelId, duel] of this.activeDuels) {
      if (now - duel.createdAt.getTime() > 5 * 60 * 1000) {
        this.activeDuels.delete(duelId);
      }
    }
  }
}

export default new DueloSystem();
