import economyEngine from '../economy/economyEngine.js';
import taxSystem from '../economy/taxSystem.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';

// Almacenar juegos activos en memoria
const activeGames = new Map();

class BlackjackGame {
  constructor() {
    this.suits = ['♠️', '♥️', '♦️', '♣️'];
    this.values = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  }

  createDeck() {
    const deck = [];
    for (const suit of this.suits) {
      for (const value of this.values) {
        deck.push({ suit, value });
      }
    }
    return this.shuffleDeck(deck);
  }

  shuffleDeck(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  getCardValue(card) {
    if (card.value === 'A') return 11;
    if (['J', 'Q', 'K'].includes(card.value)) return 10;
    return parseInt(card.value);
  }

  calculateHandValue(hand) {
    let value = 0;
    let aces = 0;

    for (const card of hand) {
      const cardValue = this.getCardValue(card);
      value += cardValue;
      if (card.value === 'A') aces++;
    }

    while (value > 21 && aces > 0) {
      value -= 10;
      aces--;
    }

    return value;
  }

  formatHand(hand, hideSecond = false) {
    if (hideSecond && hand.length > 1) {
      return `${hand[0].value}${hand[0].suit} 🎴`;
    }
    return hand.map(card => `${card.value}${card.suit}`).join(' ');
  }

  // ==========================================
  // INICIAR JUEGO
  // ==========================================
  async start(whatsappId, bet) {
    const betValidation = validators.isPositiveNumber(bet, 'apuesta');
    if (!betValidation.valid) {
      return { success: false, message: betValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const balanceCheck = validators.hasSufficientBalance(user, betValidation.value);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    if (activeGames.has(whatsappId)) {
      return { 
        success: false, 
        message: '⚠️ Ya tienes un juego activo\n\nUsa *!hit* (pedir) o *!stand* (plantarse)' 
      };
    }

    user.balance -= betValidation.value;
    await user.save();

    const deck = this.createDeck();
    const playerHand = [deck.pop(), deck.pop()];
    const dealerHand = [deck.pop(), deck.pop()];

    const playerValue = this.calculateHandValue(playerHand);
    const dealerUpCard = this.calculateHandValue([dealerHand[0]]);

    if (playerValue === 21) {
      return await this.handleBlackjack(whatsappId, user, betValidation.value, playerHand, dealerHand);
    }

    activeGames.set(whatsappId, {
      deck,
      playerHand,
      dealerHand,
      bet: betValidation.value,
      startTime: Date.now()
    });

    setTimeout(() => {
      if (activeGames.has(whatsappId)) {
        activeGames.delete(whatsappId);
      }
    }, 2 * 60 * 1000);

    let msg = `🃏 *BLACKJACK INICIADO*\n\n`;
    msg += `👤 Tu mano: ${this.formatHand(playerHand)}\n`;
    msg += `   Valor: *${playerValue}*\n\n`;
    msg += `🎩 Dealer: ${this.formatHand(dealerHand, true)}\n`;
    msg += `   Carta visible: ${dealerUpCard}\n\n`;
    msg += `💰 Apuesta: $${betValidation.value.toLocaleString()}\n\n`;
    msg += `*!hit* - Pedir carta 🎴\n`;
    msg += `*!stand* - Plantarse ✋`;

    return { success: true, message: msg };
  }

  // ==========================================
  // PEDIR CARTA (!hit)
  // ==========================================
  async hit(whatsappId) {
    const game = activeGames.get(whatsappId);
    if (!game) {
      return { 
        success: false, 
        message: '❌ No tienes juego activo\n\n💡 Usa *!bj [apuesta]* para empezar' 
      };
    }

    const newCard = game.deck.pop();
    game.playerHand.push(newCard);

    const playerValue = this.calculateHandValue(game.playerHand);
    const dealerUpCard = this.calculateHandValue([game.dealerHand[0]]);

    if (playerValue > 21) {
      activeGames.delete(whatsappId);
      const user = await economyEngine.getUser(whatsappId);
      
      const economy = await economyEngine.getEconomy();
      economy.moneySupply = Math.max(0, economy.moneySupply - game.bet);
      economy.nationalFund += game.bet * 0.5;
      await economy.save();
      economyEngine.invalidateCache();

      user.stats.casinoLosses = (user.stats.casinoLosses || 0) + 1;
      await user.save();

      logger.casino(whatsappId, 'blackjack', game.bet, 'Bust', -game.bet);

      let msg = `🃏 *BLACKJACK*\n\n`;
      msg += `👤 Tu mano: ${this.formatHand(game.playerHand)}\n`;
      msg += `   Valor: *${playerValue}*\n\n`;
      msg += `💥 *TE PASASTE DE 21*\n`;
      msg += `😔 Perdiste $${game.bet.toLocaleString()}\n`;
      msg += `💰 Balance: $${user.balance.toLocaleString()}`;

      return { success: true, message: msg, won: false };
    }

    if (playerValue === 21) {
      return await this.stand(whatsappId);
    }

    let msg = `🃏 *BLACKJACK*\n\n`;
    msg += `👤 Tu mano: ${this.formatHand(game.playerHand)}\n`;
    msg += `   Valor: *${playerValue}*\n\n`;
    msg += `🎩 Dealer: ${this.formatHand(game.dealerHand, true)}\n`;
    msg += `   Carta visible: ${dealerUpCard}\n\n`;
    msg += `*!hit* - Pedir otra carta 🎴\n`;
    msg += `*!stand* - Plantarse ✋`;

    return { success: true, message: msg };
  }

  // ==========================================
  // PLANTARSE (!stand)
  // ==========================================
  async stand(whatsappId) {
    const game = activeGames.get(whatsappId);
    if (!game) {
      return { 
        success: false, 
        message: '❌ No tienes juego activo\n\n💡 Usa *!bj [apuesta]* para empezar' 
      };
    }

    activeGames.delete(whatsappId);

    const playerValue = this.calculateHandValue(game.playerHand);

    let dealerValue = this.calculateHandValue(game.dealerHand);
    while (dealerValue < 17) {
      game.dealerHand.push(game.deck.pop());
      dealerValue = this.calculateHandValue(game.dealerHand);
    }

    let won = false;
    let multiplier = 0;
    let result = '';

    if (dealerValue > 21) {
      won = true;
      multiplier = 2;
      result = 'Dealer se pasó - ¡Ganaste!';
    } else if (playerValue > dealerValue) {
      won = true;
      multiplier = 2;
      result = '¡Ganaste!';
    } else if (playerValue < dealerValue) {
      result = 'Dealer gana';
    } else {
      multiplier = 1;
      result = 'Empate - Apuesta devuelta';
    }

    return await this.finishGame(whatsappId, game, won, multiplier, result, playerValue, dealerValue);
  }

  // ==========================================
  // MANEJAR BLACKJACK NATURAL
  // ==========================================
  async handleBlackjack(whatsappId, user, bet, playerHand, dealerHand) {
    const dealerValue = this.calculateHandValue(dealerHand);
    
    let won = false;
    let multiplier = 1;
    let result = '';

    if (dealerValue === 21) {
      result = 'Empate - Ambos Blackjack';
      multiplier = 1;
    } else {
      won = true;
      multiplier = 2.5;
      result = '¡BLACKJACK NATURAL!';
    }

    let netResult = 0;
    const economy = await economyEngine.getEconomy();

    if (multiplier > 1) {
      const winnings = Math.floor(bet * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_blackjack');
      netResult = taxResult.netAmount;
      user.balance += netResult;
      
      economy.moneySupply = Math.max(0, economy.moneySupply + netResult - bet);
      await economy.save();
      economyEngine.invalidateCache();
    } else {
      user.balance += bet;
    }

    user.stats.casinoWins = (user.stats.casinoWins || 0) + 1;
    await user.save();

    logger.casino(whatsappId, 'blackjack', bet, result, netResult - bet);

    let msg = `🃏 *BLACKJACK*\n\n`;
    msg += `👤 Tu mano: ${this.formatHand(playerHand)}\n`;
    msg += `   Valor: *21*\n\n`;
    msg += `🎩 Dealer: ${this.formatHand(dealerHand)}\n`;
    msg += `   Valor: ${dealerValue}\n\n`;
    msg += `🎉 *${result}*\n\n`;
    
    if (won) {
      msg += `💰 Multiplicador: x${multiplier}\n`;
      msg += `💵 Ganancia: $${(netResult - bet).toLocaleString()}\n`;
    } else {
      msg += `🔄 Apuesta devuelta\n`;
    }
    msg += `💰 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message: msg, won };
  }

  // ==========================================
  // FINALIZAR JUEGO
  // ==========================================
  async finishGame(whatsappId, game, won, multiplier, result, playerValue, dealerValue) {
    const user = await economyEngine.getUser(whatsappId);
    let netResult = 0;
    const economy = await economyEngine.getEconomy();

    if (multiplier > 1) {
      const winnings = Math.floor(game.bet * multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_blackjack');
      netResult = taxResult.netAmount;
      user.balance += netResult;
      
      economy.moneySupply = Math.max(0, economy.moneySupply + netResult - game.bet);
      user.stats.casinoWins = (user.stats.casinoWins || 0) + 1;
    } else if (multiplier === 1) {
      user.balance += game.bet;
      netResult = game.bet;
    } else {
      economy.moneySupply = Math.max(0, economy.moneySupply - game.bet);
      economy.nationalFund += game.bet * 0.5;
      user.stats.casinoLosses = (user.stats.casinoLosses || 0) + 1;
    }

    await economy.save();
    economyEngine.invalidateCache();
    await user.save();

    logger.casino(whatsappId, 'blackjack', game.bet, result, netResult - game.bet);

    let msg = `🃏 *BLACKJACK - RESULTADO*\n\n`;
    msg += `👤 Tu mano: ${this.formatHand(game.playerHand)}\n`;
    msg += `   Valor: *${playerValue}*\n\n`;
    msg += `🎩 Dealer: ${this.formatHand(game.dealerHand)}\n`;
    msg += `   Valor: ${dealerValue}\n\n`;
    msg += `📊 *${result}*\n\n`;
    
    if (won) {
      msg += `🎉 ¡GANASTE!\n`;
      msg += `💰 Multiplicador: x${multiplier}\n`;
      msg += `💵 Ganancia: $${(netResult - game.bet).toLocaleString()}\n`;
    } else if (multiplier === 1) {
      msg += `🔄 Empate - Apuesta devuelta\n`;
    } else {
      msg += `😔 Perdiste\n`;
      msg += `💸 Pérdida: $${game.bet.toLocaleString()}\n`;
    }
    msg += `💰 Balance: $${user.balance.toLocaleString()}`;

    return { success: true, message: msg, won };
  }
}

export default new BlackjackGame();
