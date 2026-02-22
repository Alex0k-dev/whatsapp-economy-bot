import economyEngine from '../economy/economyEngine.js';
import taxSystem from '../economy/taxSystem.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';

class PokerGame {
  constructor() {
    this.suits = ['♠️', '♥️', '♦️', '♣️'];
    this.values = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    this.valueMap = {
      '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
      '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14
    };
  }

  createDeck() {
    const deck = [];
    for (const suit of this.suits) {
      for (const value of this.values) {
        deck.push({ suit, value, numValue: this.valueMap[value] });
      }
    }
    return deck;
  }

  shuffleDeck(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  drawCards(deck, count) {
    return deck.splice(0, count);
  }

  evaluateHand(hand) {
    const values = hand.map(c => c.numValue).sort((a, b) => a - b);
    const suits = hand.map(c => c.suit);
    
    // Contar valores
    const valueCounts = {};
    values.forEach(v => {
      valueCounts[v] = (valueCounts[v] || 0) + 1;
    });
    
    const counts = Object.values(valueCounts).sort((a, b) => b - a);
    const isFlush = suits.every(s => s === suits[0]);
    
    // Verificar escalera
    let isStraight = false;
    if (values.length === 5) {
      isStraight = values[4] - values[0] === 4 && new Set(values).size === 5;
      // Escalera especial A-2-3-4-5
      if (!isStraight && values.includes(14)) {
        const lowAce = [2, 3, 4, 5, 14];
        isStraight = values.every(v => lowAce.includes(v));
      }
    }

    // Determinar mano
    if (isStraight && isFlush && values.includes(14) && values.includes(13)) {
      return { rank: 10, name: 'Escalera Real', multiplier: 250 };
    }
    if (isStraight && isFlush) {
      return { rank: 9, name: 'Escalera de Color', multiplier: 100 };
    }
    if (counts[0] === 4) {
      return { rank: 8, name: 'Poker', multiplier: 50 };
    }
    if (counts[0] === 3 && counts[1] === 2) {
      return { rank: 7, name: 'Full House', multiplier: 25 };
    }
    if (isFlush) {
      return { rank: 6, name: 'Color', multiplier: 15 };
    }
    if (isStraight) {
      return { rank: 5, name: 'Escalera', multiplier: 10 };
    }
    if (counts[0] === 3) {
      return { rank: 4, name: 'Trío', multiplier: 5 };
    }
    if (counts[0] === 2 && counts[1] === 2) {
      return { rank: 3, name: 'Dos Pares', multiplier: 3 };
    }
    if (counts[0] === 2) {
      return { rank: 2, name: 'Par', multiplier: 2 };
    }
    
    return { rank: 1, name: 'Carta Alta', multiplier: 0 };
  }

  formatHand(hand) {
    return hand.map(card => `${card.value}${card.suit}`).join(' ');
  }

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

    // Crear y mezclar mazo
    let deck = this.createDeck();
    deck = this.shuffleDeck(deck);

    // Repartir 5 cartas
    const hand = this.drawCards(deck, 5);
    const evaluation = this.evaluateHand(hand);

    let won = evaluation.multiplier > 0;
    let netResult = 0;

    if (won) {
      const winnings = Math.floor(betValidation.value * evaluation.multiplier);
      const taxResult = await taxSystem.applyTax(winnings, 'casino_poker');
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

    logger.casino(whatsappId, 'poker', betValidation.value, evaluation.name, netResult);

    let message = `🃏 *POKER*\n\n`;
    message += `🎴 Tu mano:\n${this.formatHand(hand)}\n\n`;
    message += `🏆 Resultado: ${evaluation.name}\n\n`;
    
    if (won) {
      message += `🎉 ¡GANASTE!\n`;
      message += `💰 Multiplicador: x${evaluation.multiplier}\n`;
      message += `💵 Ganancia: $${Math.abs(netResult).toLocaleString()}\n`;
    } else {
      message += `❌ Sin premio\n`;
      message += `💸 Pérdida: $${betValidation.value.toLocaleString()}\n`;
    }
    
    message += `💰 Balance: $${user.balance.toLocaleString()}\n\n`;
    message += `📋 *Tabla de Pagos:*\n`;
    message += `Escalera Real: x250\n`;
    message += `Escalera de Color: x100\n`;
    message += `Poker: x50\n`;
    message += `Full House: x25\n`;
    message += `Color: x15\n`;
    message += `Escalera: x10\n`;
    message += `Trío: x5\n`;
    message += `Dos Pares: x3\n`;
    message += `Par: x2`;

    return { success: true, message, won, netResult, hand: evaluation.name };
  }
}

export default new PokerGame();
