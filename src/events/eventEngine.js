import economyEngine from '../economy/economyEngine.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';
import User from '../models/userModel.js';

class EventEngine {
  
  // ==========================================
  // 🎉 CREAR EVENTO
  // ==========================================
  async createEvent(adminId, eventType, durationMinutes, adminList) {
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) return { success: false, message: adminCheck.error };

    const validTypes = ['boost', 'xp', 'dinero', 'top', 'supervivencia', 'casino', 'guerra'];
    if (!validTypes.includes(eventType.toLowerCase())) {
      return { 
        success: false, 
        message: `❌ Tipo inválido\n\n*Tipos:*\nboost, xp, dinero, top, supervivencia, casino, guerra` 
      };
    }

    const durationValidation = validators.isInRange(durationMinutes, 1, 1440, 'duración');
    if (!durationValidation.valid) return { success: false, message: durationValidation.error };

    const economy = await economyEngine.getEconomy();

    if (economy.activeEvent?.isActive) {
      return { success: false, message: '❌ Ya hay un evento activo\nCiérralo con !cerrarevento' };
    }

    const endDate = new Date();
    endDate.setMinutes(endDate.getMinutes() + durationValidation.value);

    economy.activeEvent = {
      isActive: true,
      type: eventType.toLowerCase(),
      startDate: new Date(),
      endDate: endDate,
      duration: durationValidation.value,
      participants: [],
      leaderboard: {
        dinero: {},
        xp: {},
        boost: {}
      }
    };

    await User.updateMany({}, {
      'events.participating': false,
      'events.currentEvent': '',
      'events.eventScore': 0,
      'events.stats.moneyEarned': 0,
      'events.stats.xpGained': 0,
      'events.stats.boostUsed': 0
    });

    await economy.save();
    economyEngine.invalidateCache();

    logger.event('EVENT_CREATED', { adminId, type: eventType, duration: durationValidation.value });

    const descriptions = {
      boost: '⚡ Boost: Usa más boosts, protecciones y multiplicadores',
      xp: '⭐ XP: Gana más experiencia trabajando y jugando',
      dinero: '💰 Dinero: Acumula la mayor cantidad de dinero',
      top: '🏆 Top: Compite en TODAS las categorías',
      supervivencia: '🛡️ Supervivencia: No pierdas dinero',
      casino: '🎰 Casino: Gana más en los juegos',
      guerra: '⚔️ Guerra: Roba y gana duelos'
    };

    let msg = `🎉 *EVENTO INICIADO*\n\n`;
    msg += `📋 Tipo: *${eventType.toUpperCase()}*\n`;
    msg += `📖 ${descriptions[eventType.toLowerCase()]}\n`;
    msg += `⏰ Duración: ${durationValidation.value} min\n`;
    msg += `🏁 Finaliza: ${endDate.toLocaleTimeString()}\n\n`;
    msg += `📝 Participa: *!participar*`;

    return { success: true, message: msg };
  }

  // ==========================================
  // 🏁 CERRAR EVENTO (CORREGIDO + DEVALUACIÓN)
  // ==========================================
  async closeEvent(adminId, adminList) {
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) return { success: false, message: adminCheck.error };

    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive) {
      return { success: false, message: '❌ No hay evento activo' };
    }

    const eventType = economy.activeEvent.type;
    const participants = await User.find({ 'events.participating': true });

    if (participants.length === 0) {
      economy.activeEvent = {
        isActive: false,
        type: '',
        startDate: null,
        endDate: null,
        duration: 0,
        participants: [],
        leaderboard: { dinero: {}, xp: {}, boost: {} }
      };

      await economy.save();
      economyEngine.invalidateCache();

      return { success: false, message: '❌ No hubo participantes' };
    }

    // =============================
    // CALCULAR TOPS
    // =============================
    const topDinero = [...participants].sort((a, b) =>
      (b.events.stats?.moneyEarned || 0) - (a.events.stats?.moneyEarned || 0)
    ).slice(0, 5);

    const topXP = [...participants].sort((a, b) =>
      (b.events.stats?.xpGained || 0) - (a.events.stats?.xpGained || 0)
    ).slice(0, 5);

    const topBoost = [...participants].sort((a, b) =>
      (b.events.stats?.boostUsed || 0) - (a.events.stats?.boostUsed || 0)
    ).slice(0, 5);

    // =============================
    // GANADOR GENERAL
    // =============================
    const topCounts = {};
    [...topDinero.slice(0, 3), ...topXP.slice(0, 3), ...topBoost.slice(0, 3)]
      .forEach(user => {
        topCounts[user.whatsappId] = (topCounts[user.whatsappId] || 0) + 1;
      });

    const overallWinner = Object.entries(topCounts)
      .sort((a, b) => b[1] - a[1])[0]?.[0];

    let rewardMessage = '';

    if (overallWinner) {
      const winner = await User.findOne({ whatsappId: overallWinner });

      if (winner) {
        // 💰 Premio monetario CON DEVALUACIÓN
        let baseReward = Math.floor(economy.nationalFund * 0.05);
        const maxReward = 5000000;
        
        // Aplicar devaluación por inflación
        baseReward = economy.applyInflationToAmount(baseReward);
        const finalReward = Math.min(baseReward, maxReward);

        if (finalReward > 0 && economy.nationalFund >= finalReward) {
          winner.balance += finalReward;
          economy.nationalFund -= finalReward;

          const inflationNote = economy.inflationRate > 10 ? 
            ` (ajustado por inflación ${economy.inflationRate.toFixed(1)}%)` : '';
          rewardMessage += `💰 Premio: $${finalReward.toLocaleString()}${inflationNote}\n`;
        }

        // 📦 Cofre seguro
        const chestTypes = ['bronce', 'plata', 'oro', 'mitico'];
        const randomChest = chestTypes[Math.floor(Math.random() * chestTypes.length)];

        if (!winner.inventory) {
          winner.inventory = { cofres: {}, items: {} };
        }
        if (!winner.inventory.cofres) {
          winner.inventory.cofres = {};
        }

        winner.inventory.cofres[randomChest] =
          (winner.inventory.cofres[randomChest] || 0) + 1;

        rewardMessage += `📦 Cofre ${randomChest}\n`;

        // 🎁 Items aleatorios (3-6)
        const itemCount = Math.floor(Math.random() * 4) + 3;
        const items = ['boost', 'multiplicador', 'proteccion', 'antiReset'];
        
        if (!winner.inventory.items) {
          winner.inventory.items = {};
        }

        for (let i = 0; i < itemCount; i++) {
          const randomItem = items[Math.floor(Math.random() * items.length)];
          winner.inventory.items[randomItem] = 
            (winner.inventory.items[randomItem] || 0) + 1;
        }

        rewardMessage += `🎁 ${itemCount} items especiales\n`;

        await winner.save();
        await economy.save();
        economyEngine.invalidateCache();
      }
    }

    // =============================
    // RESETEAR EVENTO COMPLETAMENTE
    // =============================
    economy.activeEvent = {
      isActive: false,
      type: '',
      startDate: null,
      endDate: null,
      duration: 0,
      participants: [],
      leaderboard: { dinero: {}, xp: {}, boost: {} }
    };

    await economy.save();
    economyEngine.invalidateCache();

    await User.updateMany({}, {
      'events.participating': false,
      'events.currentEvent': '',
      'events.eventScore': 0,
      'events.stats.moneyEarned': 0,
      'events.stats.xpGained': 0,
      'events.stats.boostUsed': 0
    });

    logger.event('EVENT_CLOSED', { type: eventType, participants: participants.length });

    // =============================
    // MENSAJE FINAL
    // =============================
    let msg = `🏁 *EVENTO FINALIZADO*\n\n`;
    msg += `📋 Tipo: *${eventType.toUpperCase()}*\n`;
    msg += `👥 Participantes: ${participants.length}\n\n`;

    msg += `💰 *TOP 5 DINERO*\n`;
    topDinero.forEach((u, i) => {
      const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
      msg += `${medals[i]} ${u.nombre || u.whatsappId.split('@')[0]}: $${(u.events.stats?.moneyEarned || 0).toLocaleString()}\n`;
    });

    msg += `\n⭐ *TOP 5 XP*\n`;
    topXP.forEach((u, i) => {
      const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
      msg += `${medals[i]} ${u.nombre || u.whatsappId.split('@')[0]}: ${u.events.stats?.xpGained || 0} XP\n`;
    });

    msg += `\n⚡ *TOP 5 BOOST*\n`;
    topBoost.forEach((u, i) => {
      const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
      msg += `${medals[i]} ${u.nombre || u.whatsappId.split('@')[0]}: ${u.events.stats?.boostUsed || 0}\n`;
    });

    if (overallWinner) {
      const winnerUser = await User.findOne({ whatsappId: overallWinner });
      msg += `\n\n🏆 *GANADOR GENERAL*\n`;
      msg += `👑 ${winnerUser?.nombre || overallWinner.split('@')[0]}\n`;
      msg += rewardMessage;
    }

    return { success: true, message: msg };
  }

  // ==========================================
  // 🎡 RULETA DE PREMIOS
  // ==========================================
  async createRoulette(adminId, prizes, adminList) {
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) return { success: false, message: adminCheck.error };

    if (!Array.isArray(prizes) || prizes.length < 2) {
      return { 
        success: false, 
        message: '❌ Define al menos 2 premios\n\nEjemplo:\n!ruleta 5000|cofre_oro|vip_7' 
      };
    }

    const economy = await economyEngine.getEconomy();
    const participants = await User.find({ 'events.participating': true });

    if (participants.length === 0) {
      return { success: false, message: '❌ No hay participantes' };
    }

    const winners = [];
    const shuffled = [...participants].sort(() => Math.random() - 0.5);
    
    for (let i = 0; i < Math.min(prizes.length, shuffled.length); i++) {
      winners.push({
        user: shuffled[i],
        prize: prizes[i]
      });
    }

    // Dar premios usando fondo nacional
    for (const { user, prize } of winners) {
      await this.applyPrize(user, prize, economy);
    }

    await economy.save();
    economyEngine.invalidateCache();

    let msg = `🎡 *RULETA DE PREMIOS*\n\n`;
    msg += `🎉 Ganadores:\n\n`;
    
    winners.forEach(({ user, prize }) => {
      msg += `🎁 ${user.nombre || user.whatsappId.split('@')[0]}\n`;
      msg += `   → ${this.formatPrize(prize)}\n\n`;
    });

    logger.event('ROULETTE_COMPLETED', { winners: winners.length });

    return { success: true, message: msg };
  }

  async applyPrize(user, prize, economy) {
    const prizeStr = prize.toLowerCase();
    
    // Dinero del fondo con devaluación
    if (!isNaN(prize)) {
      let amount = parseInt(prize);
      amount = economy.applyInflationToAmount(amount);
      
      if (economy.nationalFund >= amount) {
        user.balance += amount;
        economy.nationalFund -= amount;
      }
    }
    // Cofres seguros
    else if (prizeStr.includes('cofre')) {
      const type = prizeStr.split('_')[1] || 'bronce';
      if (!user.inventory) user.inventory = { cofres: {}, items: {} };
      if (!user.inventory.cofres) user.inventory.cofres = {};
      user.inventory.cofres[type] = (user.inventory.cofres[type] || 0) + 1;
    }
    // VIP
    else if (prizeStr.includes('vip')) {
      const days = parseInt(prizeStr.split('_')[1]) || 7;
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + days);
      user.vipStatus = prizeStr.includes('super') ? 'supervip' : 'vip';
      user.vipExpiry = expiry;
    }
    // Items seguros
    else if (prizeStr.includes('boost') || prizeStr.includes('multiplicador') || 
             prizeStr.includes('proteccion') || prizeStr.includes('antireset')) {
      if (!user.inventory) user.inventory = { cofres: {}, items: {} };
      if (!user.inventory.items) user.inventory.items = {};
      
      let itemName = 'boost';
      if (prizeStr.includes('multiplicador')) itemName = 'multiplicador';
      else if (prizeStr.includes('proteccion')) itemName = 'proteccion';
      else if (prizeStr.includes('antireset')) itemName = 'antiReset';
      
      user.inventory.items[itemName] = (user.inventory.items[itemName] || 0) + 1;
    }
    
    await user.save();
  }

  formatPrize(prize) {
    const prizeStr = prize.toLowerCase();
    if (!isNaN(prize)) return `$${parseInt(prize).toLocaleString()}`;
    if (prizeStr.includes('cofre')) return `📦 Cofre ${prizeStr.split('_')[1]}`;
    if (prizeStr.includes('vip')) return `⭐ VIP ${prizeStr.split('_')[1]} días`;
    if (prizeStr.includes('boost')) return `⚡ Boost`;
    if (prizeStr.includes('multiplicador')) return `✖️ Multiplicador`;
    if (prizeStr.includes('proteccion')) return `🛡️ Protección`;
    return prize;
  }

  // ==========================================
  // 📝 PARTICIPAR
  // ==========================================
  async participate(whatsappId) {
    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive) {
      return { success: false, message: '❌ No hay evento activo' };
    }

    if (user.events.participating) {
      return { success: false, message: '✅ Ya estás participando' };
    }

    user.events.participating = true;
    user.events.currentEvent = economy.activeEvent.type;
    user.events.eventScore = 0;
    user.events.stats = {
      moneyEarned: 0,
      xpGained: 0,
      boostUsed: 0
    };
    
    await user.save();

    if (!economy.activeEvent.participants.includes(whatsappId)) {
      economy.activeEvent.participants.push(whatsappId);
      await economy.save();
      economyEngine.invalidateCache();
    }

    const timeLeft = Math.floor((economy.activeEvent.endDate - new Date()) / 60000);

    let msg = `✅ *PARTICIPACIÓN REGISTRADA*\n\n`;
    msg += `🎉 Evento: *${economy.activeEvent.type.toUpperCase()}*\n`;
    msg += `⏰ Tiempo restante: ${timeLeft} min\n`;
    msg += `👥 Participantes: ${economy.activeEvent.participants.length}\n\n`;
    msg += `💡 ¡Acumula puntos y gana premios!`;

    return { success: true, message: msg };
  }

  // ==========================================
  // 📊 VER EVENTO
  // ==========================================
  async viewEvent() {
    const economy = await economyEngine.getEconomy();

    if (!economy.activeEvent?.isActive) {
      return { 
        success: true, 
        message: '📋 No hay evento activo\n\n💡 Los admins pueden crear con !crearevento' 
      };
    }

    const timeLeft = Math.floor((economy.activeEvent.endDate - new Date()) / 60000);
    const participants = await User.find({ 'events.participating': true })
      .sort({ 'events.eventScore': -1 })
      .limit(5);

    let msg = `🎉 *EVENTO ACTIVO*\n\n`;
    msg += `📋 Tipo: *${economy.activeEvent.type.toUpperCase()}*\n`;
    msg += `⏰ Tiempo restante: ${timeLeft} min\n`;
    msg += `👥 Participantes: ${economy.activeEvent.participants.length}\n\n`;

    if (participants.length > 0) {
      msg += `🏆 *TOP 5 Actual:*\n`;
      participants.forEach((p, i) => {
        msg += `${i + 1}. ${p.nombre || p.whatsappId.split('@')[0]}: ${p.events.eventScore} pts\n`;
      });
      msg += `\n`;
    }

    msg += `📝 Participa: *!participar*`;

    return { success: true, message: msg };
  }

  // Agregar puntos
  async addEventScore(whatsappId, points, type = 'general') {
    const user = await User.findOne({ whatsappId });
    if (!user || !user.events.participating) return;

    user.events.eventScore += points;
    
    if (type === 'money') {
      user.events.stats = user.events.stats || {};
      user.events.stats.moneyEarned = (user.events.stats.moneyEarned || 0) + points;
    } else if (type === 'xp') {
      user.events.stats = user.events.stats || {};
      user.events.stats.xpGained = (user.events.stats.xpGained || 0) + points;
    } else if (type === 'boost') {
      user.events.stats = user.events.stats || {};
      user.events.stats.boostUsed = (user.events.stats.boostUsed || 0) + 1;
    }
    
    await user.save();
  }
}

export default new EventEngine();
