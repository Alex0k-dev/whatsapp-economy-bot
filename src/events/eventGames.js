// ============================================
// 🎮 JUEGOS ESPECIALES DE EVENTOS
// Con el Fondo Nacional en juego
// ============================================

import economyEngine from '../economy/economyEngine.js';
import logger from '../utils/logger.js';
import User from '../models/userModel.js';

// Partidas activas en memoria
const activeGames = new Map();

class EventGames {

  // ============================================
  // 🎰 RULETA DEL FONDO - Solo en eventos casino
  // El jugador apuesta contra el Fondo Nacional
  // ============================================
  async ruletaFondo(whatsappId, bet, choice) {
    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive || economy.activeEvent.type !== 'casino') {
      return { success: false, message: '❌ Este juego solo está disponible durante eventos de *Casino*\n\nEspera que un admin inicie uno con !crearevento casino [minutos]' };
    }
    if (!user.events?.participating) {
      return { success: false, message: '❌ Debes participar primero con *!participar*' };
    }
    if (!bet || isNaN(bet) || bet <= 0) {
      return { success: false, message: '❌ Uso: !ruletafondo [apuesta] [rojo/negro/par/impar/0-36]' };
    }
    if (user.balance < bet) {
      return { success: false, message: `❌ Saldo insuficiente. Tienes: $${user.balance.toLocaleString()}` };
    }

    const maxBet = Math.floor(economy.nationalFund * 0.05); // Max 5% del fondo
    if (bet > maxBet) {
      return { success: false, message: `❌ Apuesta máxima: $${maxBet.toLocaleString()} (5% del fondo nacional)` };
    }

    const number = Math.floor(Math.random() * 37); // 0-36
    const isRed = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].includes(number);
    const isEven = number !== 0 && number % 2 === 0;

    let won = false;
    let multiplier = 0;

    const c = choice?.toLowerCase();
    if (c === 'rojo' && isRed) { won = true; multiplier = 2; }
    else if (c === 'negro' && !isRed && number !== 0) { won = true; multiplier = 2; }
    else if (c === 'par' && isEven) { won = true; multiplier = 2; }
    else if (c === 'impar' && !isEven && number !== 0) { won = true; multiplier = 2; }
    else if (!isNaN(parseInt(c)) && parseInt(c) === number) { won = true; multiplier = 35; }

    let netResult = 0;
    if (won) {
      const prize = Math.floor(bet * multiplier);
      netResult = prize - bet;
      user.balance += netResult;
      economy.nationalFund -= netResult; // ¡Se toma del fondo!
      user.events.eventScore += 20;
    } else {
      user.balance -= bet;
      economy.nationalFund += bet; // Va al fondo
      netResult = -bet;
      user.events.eventScore += 5;
    }

    await user.save();
    await economy.save();
    economyEngine.invalidateCache();

    const color = number === 0 ? '🟢' : isRed ? '🔴' : '⚫';
    let msg = `🎰 *RULETA DEL FONDO NACIONAL*\n\n`;
    msg += `${color} Número: *${number}*\n`;
    msg += `Tu elección: *${choice}*\n\n`;
    msg += won
      ? `✅ *¡GANASTE!*\n💰 +$${netResult.toLocaleString()} del fondo nacional!\n`
      : `❌ *Perdiste*\n💸 -$${bet.toLocaleString()} al fondo nacional\n`;
    msg += `💵 Tu balance: $${user.balance.toLocaleString()}\n`;
    msg += `🏦 Fondo Nacional: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message: msg, won };
  }

  // ============================================
  // ⚔️ DUELO DEL COLISEO - Solo en eventos guerra
  // Los jugadores se enfrentan, el fondo paga al ganador
  // ============================================
  async dueloColiseo(challengerId, opponentId, bet) {
    const challenger = await economyEngine.getUser(challengerId);
    const opponent = await economyEngine.getUser(opponentId);
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive || economy.activeEvent.type !== 'guerra') {
      return { success: false, message: '❌ Este juego solo está disponible durante eventos de *Guerra*' };
    }
    if (!challenger.events?.participating) {
      return { success: false, message: '❌ Debes participar primero con *!participar*' };
    }
    if (activeGames.has(`coliseo_${challengerId}`)) {
      return { success: false, message: '⚠️ Ya tienes un duelo pendiente' };
    }
    if (!bet || isNaN(bet) || bet <= 0) {
      return { success: false, message: '❌ Uso: !coleiseo @usuario [apuesta]' };
    }
    if (challenger.balance < bet) {
      return { success: false, message: `❌ Saldo insuficiente` };
    }

    // Guardar desafío pendiente
    activeGames.set(`coliseo_${opponentId}`, {
      challenger: challengerId,
      bet,
      expires: Date.now() + 2 * 60 * 1000 // 2 min para aceptar
    });

    setTimeout(() => activeGames.delete(`coliseo_${opponentId}`), 2 * 60 * 1000);

    let msg = `⚔️ *DUELO DEL COLISEO*\n\n`;
    msg += `🗡️ ${challengerId.split('@')[0]} desafía a ${opponentId.split('@')[0]}\n`;
    msg += `💰 Apuesta: $${bet.toLocaleString()}\n`;
    msg += `🏦 Bono del fondo: +$${Math.floor(bet * 0.5).toLocaleString()}\n\n`;
    msg += `@${opponentId.split('@')[0]} tienes 2 minutos para responder:\n`;
    msg += `✅ *!aceptarduelo* - Aceptar\n`;
    msg += `❌ *!rechazarduelo* - Rechazar`;

    return { success: true, message: msg };
  }

  async aceptarDueloColiseo(opponentId) {
    const gameKey = `coliseo_${opponentId}`;
    const game = activeGames.get(gameKey);

    if (!game) {
      return { success: false, message: '❌ No tienes ningún duelo pendiente' };
    }

    activeGames.delete(gameKey);

    const challenger = await economyEngine.getUser(game.challenger);
    const opponent = await economyEngine.getUser(opponentId);
    const economy = await economyEngine.getEconomy();

    if (challenger.balance < game.bet || opponent.balance < game.bet) {
      return { success: false, message: '❌ Alguno de los jugadores no tiene saldo suficiente' };
    }

    // Combate con habilidades
    const challengerPower = Math.random() * 100 + (challenger.level * 5);
    const opponentPower = Math.random() * 100 + (opponent.level * 5);
    const bonus = Math.floor(game.bet * 0.5); // Bono del fondo

    let winner, loser, winnerName, loserName;
    if (challengerPower >= opponentPower) {
      winner = challenger; winnerName = game.challenger;
      loser = opponent; loserName = opponentId;
    } else {
      winner = opponent; winnerName = opponentId;
      loser = challenger; loserName = game.challenger;
    }

    winner.balance += game.bet + bonus;
    loser.balance -= game.bet;
    economy.nationalFund -= bonus;

    winner.events.eventScore += 30;
    loser.events.eventScore += 10;

    await winner.save();
    await loser.save();
    await economy.save();
    economyEngine.invalidateCache();

    let msg = `⚔️ *DUELO DEL COLISEO - RESULTADO*\n\n`;
    msg += `🗡️ ${game.challenger.split('@')[0]}: ${challengerPower.toFixed(0)} pts\n`;
    msg += `🛡️ ${opponentId.split('@')[0]}: ${opponentPower.toFixed(0)} pts\n\n`;
    msg += `🏆 *¡GANADOR: ${winnerName.split('@')[0]}!*\n`;
    msg += `💰 Premio: $${(game.bet + bonus).toLocaleString()}\n`;
    msg += `🏦 Bono del fondo: $${bonus.toLocaleString()}\n\n`;
    msg += `💸 ${loserName.split('@')[0]} perdió: $${game.bet.toLocaleString()}\n`;
    msg += `🏦 Fondo Nacional: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message: msg, won: true };
  }

  // ============================================
  // 💣 BOMBA DE DINERO - Todos los eventos
  // Un jugador activa la bomba, si la desactivan ganan del fondo
  // ============================================
  async bombaInicio(whatsappId) {
    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive) {
      return { success: false, message: '❌ Solo durante eventos activos' };
    }
    if (!user.events?.participating) {
      return { success: false, message: '❌ Usa *!participar* primero' };
    }
    if (activeGames.has('bomba_activa')) {
      const b = activeGames.get('bomba_activa');
      return { success: false, message: `💣 Ya hay una bomba activa!\nCreada por: ${b.creator.split('@')[0]}\nUsa *!desactivarbomba [codigo]* para desactivarla` };
    }

    const codigo = Math.floor(1000 + Math.random() * 9000).toString();
    const premio = Math.floor(economy.nationalFund * 0.03);

    activeGames.set('bomba_activa', {
      creator: whatsappId,
      codigo,
      premio,
      expires: Date.now() + 3 * 60 * 1000 // 3 minutos
    });

    // Auto-explotar
    setTimeout(async () => {
      const b = activeGames.get('bomba_activa');
      if (b && b.codigo === codigo) {
        activeGames.delete('bomba_activa');
      }
    }, 3 * 60 * 1000);

    let msg = `💣 *¡BOMBA ACTIVADA!*\n\n`;
    msg += `Por: ${whatsappId.split('@')[0]}\n`;
    msg += `💰 Premio: $${premio.toLocaleString()} del fondo nacional\n`;
    msg += `⏰ Explota en: *3 minutos*\n\n`;
    msg += `🔐 El código fue enviado en privado al activador\n`;
    msg += `💡 Usa *!desactivarbomba [codigo]* para ganar\n\n`;
    msg += `⚠️ Si explota, se pierden $${premio.toLocaleString()} del fondo`;

    // Devolver código solo al creador (se enviará por separado)
    return { success: true, message: msg, codigoPrivado: codigo, premio };
  }

  async desactivarBomba(whatsappId, codigoIntento) {
    const game = activeGames.get('bomba_activa');
    if (!game) {
      return { success: false, message: '✅ No hay ninguna bomba activa' };
    }

    if (game.creator === whatsappId) {
      return { success: false, message: '❌ No puedes desactivar tu propia bomba' };
    }

    if (codigoIntento !== game.codigo) {
      const user = await economyEngine.getUser(whatsappId);
      user.events.eventScore -= 5;
      await user.save();
      return { success: false, message: `💥 *¡Código incorrecto!*\n-5 puntos de evento` };
    }

    // Desactivada correctamente
    activeGames.delete('bomba_activa');

    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    user.balance += game.premio;
    user.events.eventScore += 50;
    economy.nationalFund -= game.premio;

    await user.save();
    await economy.save();
    economyEngine.invalidateCache();

    let msg = `✅ *¡BOMBA DESACTIVADA!*\n\n`;
    msg += `🦸 Héroe: ${whatsappId.split('@')[0]}\n`;
    msg += `💰 Premio: +$${game.premio.toLocaleString()}\n`;
    msg += `⭐ +50 puntos de evento\n`;
    msg += `💵 Tu balance: $${user.balance.toLocaleString()}`;

    return { success: true, message: msg, won: true };
  }

  // ============================================
  // 🃏 POKER DEL FONDO - Solo eventos economia
  // ============================================
  async pokerFondo(whatsappId, bet) {
    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive || economy.activeEvent.type !== 'economia') {
      return { success: false, message: '❌ Este juego solo está disponible durante eventos de *Economía*' };
    }
    if (!user.events?.participating) {
      return { success: false, message: '❌ Usa *!participar* primero' };
    }
    if (!bet || isNaN(bet) || bet <= 0 || user.balance < bet) {
      return { success: false, message: `❌ Uso: !pokerfondo [apuesta]\nTu balance: $${user.balance.toLocaleString()}` };
    }

    const maxBet = Math.floor(economy.nationalFund * 0.04);
    if (bet > maxBet) {
      return { success: false, message: `❌ Apuesta máxima: $${maxBet.toLocaleString()}` };
    }

    // Manos posibles
    const hands = [
      { name: 'Escalera Real', mult: 20, prob: 0.02 },
      { name: 'Póker', mult: 10, prob: 0.04 },
      { name: 'Full House', mult: 5, prob: 0.08 },
      { name: 'Color', mult: 4, prob: 0.10 },
      { name: 'Escalera', mult: 3, prob: 0.12 },
      { name: 'Trío', mult: 2.5, prob: 0.15 },
      { name: 'Dos Pares', mult: 1.5, prob: 0.20 },
      { name: 'Par', mult: 1.2, prob: 0.20 },
      { name: 'Carta Alta', mult: 0, prob: 0.09 }
    ];

    const rand = Math.random();
    let cumProb = 0;
    let hand = hands[hands.length - 1];
    for (const h of hands) {
      cumProb += h.prob;
      if (rand <= cumProb) { hand = h; break; }
    }

    let netResult = 0;
    const won = hand.mult > 0;

    if (won) {
      netResult = Math.floor(bet * hand.mult) - bet;
      user.balance += netResult;
      economy.nationalFund -= netResult;
      user.events.eventScore += 25;
    } else {
      user.balance -= bet;
      economy.nationalFund += bet;
      netResult = -bet;
      user.events.eventScore += 5;
    }

    await user.save();
    await economy.save();
    economyEngine.invalidateCache();

    const emojis = { 'Escalera Real': '👑', 'Póker': '🎴', 'Full House': '🏠', 'Color': '🎨', 'Escalera': '📈', 'Trío': '3️⃣', 'Dos Pares': '✌️', 'Par': '👥', 'Carta Alta': '📄' };

    let msg = `🃏 *POKER DEL FONDO NACIONAL*\n\n`;
    msg += `${emojis[hand.name] || '🃏'} *${hand.name}*\n\n`;
    msg += won
      ? `✅ *¡Ganaste x${hand.mult}!*\n💰 +$${netResult.toLocaleString()} del fondo\n`
      : `❌ *Sin suerte esta vez*\n💸 -$${bet.toLocaleString()} al fondo\n`;
    msg += `💵 Tu balance: $${user.balance.toLocaleString()}\n`;
    msg += `🏦 Fondo Nacional: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message: msg, won };
  }

  // ============================================
  // 🎲 DADOS DEL DESTINO - Evento supervivencia
  // ============================================
  async dadosDestino(whatsappId) {
    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive || economy.activeEvent.type !== 'supervivencia') {
      return { success: false, message: '❌ Este juego solo está disponible durante eventos de *Supervivencia*' };
    }
    if (!user.events?.participating) {
      return { success: false, message: '❌ Usa *!participar* primero' };
    }

    const dado1 = Math.floor(Math.random() * 6) + 1;
    const dado2 = Math.floor(Math.random() * 6) + 1;
    const suma = dado1 + dado2;

    const premio = Math.floor(economy.nationalFund * 0.02);

    let resultado = '';
    let netResult = 0;

    if (dado1 === dado2) {
      // Dobles - premio especial
      netResult = premio;
      user.balance += netResult;
      economy.nationalFund -= netResult;
      user.events.eventScore += 40;
      resultado = `🎉 *¡DOBLES! Premio especial del fondo*\n+$${netResult.toLocaleString()}`;
    } else if (suma >= 10) {
      // Suma alta - gana
      netResult = Math.floor(premio * 0.5);
      user.balance += netResult;
      economy.nationalFund -= netResult;
      user.events.eventScore += 20;
      resultado = `✅ *Suma alta (${suma})!*\n+$${netResult.toLocaleString()}`;
    } else if (suma <= 4) {
      // Suma baja - pierde
      const penalty = Math.floor(user.balance * 0.1);
      netResult = -penalty;
      user.balance -= penalty;
      economy.nationalFund += penalty;
      user.events.eventScore -= 10;
      resultado = `❌ *Suma baja (${suma})*\n-$${penalty.toLocaleString()} al fondo`;
    } else {
      // Normal - sin cambio
      user.events.eventScore += 5;
      resultado = `➡️ *Suma normal (${suma})*\nSin cambios`;
    }

    await user.save();
    await economy.save();
    economyEngine.invalidateCache();

    const dadoEmojis = ['', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣'];

    let msg = `🎲 *DADOS DEL DESTINO*\n\n`;
    msg += `${dadoEmojis[dado1]} ${dadoEmojis[dado2]} = *${suma}*\n\n`;
    msg += `${resultado}\n\n`;
    msg += `💵 Tu balance: $${user.balance.toLocaleString()}\n`;
    msg += `🏦 Fondo Nacional: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message: msg };
  }

  // Verificar juego activo
  hasActiveGame(key) {
    return activeGames.has(key);
  }

  getActiveGame(key) {
    return activeGames.get(key);
  }
}

export default new EventGames();
