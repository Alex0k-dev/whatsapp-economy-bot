import User from '../models/userModel.js';
import Economy from '../models/economyModel.js';
import EconomyLog from '../models/economyLogModel.js';
import logger from '../utils/logger.js';
import validators from '../utils/validators.js';

class EconomyEngine {
  constructor() {
    this.economyCache = null;
    this.cacheExpiry = null;
  }

  async getEconomy() {
    if (this.economyCache && this.cacheExpiry && Date.now() < this.cacheExpiry) {
      return this.economyCache;
    }

    let economy = await Economy.findOne({ isGlobal: true });
    if (!economy) {
      economy = await Economy.create({ isGlobal: true });
      logger.info('ECONOMY', 'Economía global creada', {});
    }

    this.economyCache = economy;
    this.cacheExpiry = Date.now() + 30000;
    return economy;
  }

  invalidateCache() {
    this.economyCache = null;
    this.cacheExpiry = null;
  }

  async getUser(whatsappId) {
    let user = await User.findOne({ whatsappId });
    if (!user) {
      user = await User.create({ whatsappId });
      const economy = await this.getEconomy();
      economy.totalUsers += 1;
      await economy.save();
      this.invalidateCache();
    }

    user.lastActive = new Date();
    await user.save();
    return user;
  }

  // 💼 TRABAJO CON RECESIÓN
  async work(whatsappId) {
    const user = await this.getUser(whatsappId);
    const economy = await this.getEconomy();

    const cooldown = validators.checkCooldown(user.cooldowns.work, 5, 'trabajar');
    if (!cooldown.ready) return { success: false, message: cooldown.error };

    const ban = validators.isNotBanned(user);
    if (!ban.valid) return { success: false, message: ban.error };

    let earnings = Math.floor(Math.random() * 401) + 100;

    // Bonus VIP
    if (user.vipStatus === 'vip') earnings = Math.floor(earnings * 1.2);
    if (user.vipStatus === 'supervip') earnings = Math.floor(earnings * 1.4);

    // Multiplicador de item
    if (user.inventory?.items?.multiplicador > 0) {
      earnings = Math.floor(earnings * 1.5);
      user.inventory.items.multiplicador -= 1;
    }

    // 💣 REDUCCIÓN POR RECESIÓN
    if (economy.recessionMode.active) {
      const reductionFactor = 1 - (economy.recessionMode.severity / 200);
      earnings = Math.floor(earnings * Math.max(0.5, reductionFactor));
    }

    // Impuestos dinámicos
    const taxRate = economy.getEffectiveTaxRate();
    const tax = Math.floor(earnings * (taxRate / 100));
    const net = earnings - tax;

    user.balance += net;
    user.stats.totalEarned += net;
    user.stats.workCount += 1;
    user.experience += 10;
    user.cooldowns.work = new Date();

    economy.moneySupply += net;
    economy.nationalFund += tax;
    economy.economicActivity += earnings;

    if (typeof economy.calculateInflation === 'function') {
      economy.calculateInflation();
    }

    const levelUp = this.checkLevelUp(user);

    await user.save();
    await economy.save();
    this.invalidateCache();

    logger.economyLog('WORK', whatsappId, net, { tax });

    try {
      await EconomyLog.create({ 
        action: 'WORK', 
        user: whatsappId, 
        amount: net, 
        reason: `Trabajo - Impuesto: $${tax}` 
      });
    } catch (e) {}

    const trabajos = [
      '🔨 Trabajaste como carpintero',
      '💻 Programaste toda la noche',
      '🚗 Manejaste un taxi',
      '🍕 Repartiste pizzas',
      '📦 Trabajaste en bodega',
      '🌱 Sembraste en el campo',
      '🏗️ Construiste un edificio',
      '🎨 Pintaste una casa',
      '🔧 Reparaste autos',
      '📚 Diste clases particulares'
    ];
    const trabajo = trabajos[Math.floor(Math.random() * trabajos.length)];

    let msg = `💼 *Trabajo completado*\n\n`;
    msg += `${trabajo}\n\n`;
    msg += `💰 Ganaste: $${earnings.toLocaleString()}\n`;
    
    if (economy.recessionMode.active) {
      msg += `💣 Recesión: -${economy.recessionMode.severity.toFixed(0)}%\n`;
    }
    
    msg += `📊 Impuestos (${taxRate}%): -$${tax.toLocaleString()}\n`;
    msg += `✅ Recibido: $${net.toLocaleString()}\n`;
    msg += `💵 Balance total: $${user.balance.toLocaleString()}`;

    if (levelUp) msg += `\n\n🎉 ¡Subiste al nivel ${user.level}!`;

    return { success: true, message: msg };
  }

  async rob(robberId, victimId) {
    const robber = await this.getUser(robberId);
    const victim = await this.getUser(victimId);

    if (robber.level < 20) {
      return {
        success: false,
        message: '❌ Necesitas nivel 20 para poder robar\n💡 Sigue trabajando para subir de nivel'
      };
    }

    const cooldown = validators.checkCooldown(robber.cooldowns.rob, 20, 'robar');
    if (!cooldown.ready) return { success: false, message: cooldown.error };

    const ban = validators.isNotBanned(robber);
    if (!ban.valid) return { success: false, message: ban.error };

    if (victim.balance < 100) {
      return { 
        success: false, 
        message: `❌ ${victim.nombre || victimId.split('@')[0]} no tiene suficiente dinero para robar (mínimo $100)` 
      };
    }

    if (victim.inventory?.items?.proteccion > 0) {
      victim.inventory.items.proteccion -= 1;
      await victim.save();
      robber.cooldowns.rob = new Date();
      await robber.save();
      return { 
        success: false, 
        message: `🛡️ ${victim.nombre || victimId.split('@')[0]} tenía protección activa\n\n❌ ¡El robo falló!\n⏰ Cooldown activado` 
      };
    }

    robber.cooldowns.rob = new Date();

    let successChance = 0.5;
    if (robber.vipStatus === 'vip') successChance = 0.55;
    if (robber.vipStatus === 'supervip') successChance = 0.6;

    const success = Math.random() < successChance;

    if (success) {
      const maxSteal = Math.floor(victim.balance * 0.3);
      const stolen = Math.floor(Math.random() * maxSteal) + 50;
      const actual = Math.min(stolen, victim.balance);

      robber.balance += actual;
      victim.balance -= actual;

      await robber.save();
      await victim.save();

      const economy = await this.getEconomy();
      this.invalidateCache();

      logger.robbery(robberId, victimId, actual, true);

      return {
        success: true,
        robber: true,
        message: `🦹 *¡Robo exitoso!*\n\n` +
                `💰 Robaste: $${actual.toLocaleString()}\n` +
                `👤 A: ${victim.nombre || victimId.split('@')[0]}\n` +
                `💵 Tu balance: $${robber.balance.toLocaleString()}`
      };
    } else {
      const fine = Math.floor(robber.balance * 0.1);
      robber.balance = Math.max(0, robber.balance - fine);
      await robber.save();

      logger.robbery(robberId, victimId, fine, false);

      return {
        success: false,
        message: `👮 *¡Te atraparon!*\n\n` +
                `❌ El robo a ${victim.nombre || victimId.split('@')[0]} falló\n` +
                `💸 Multa: $${fine.toLocaleString()}\n` +
                `💵 Tu balance: $${robber.balance.toLocaleString()}`
      };
    }
  }

  async donate(whatsappId, amount) {
    if (isNaN(amount) || amount <= 0) {
      return { success: false, message: '❌ Cantidad inválida\n💡 Debes donar un número positivo' };
    }

    const user = await this.getUser(whatsappId);

    if (user.balance < amount) {
      return { 
        success: false, 
        message: `❌ Saldo insuficiente\n💰 Tienes: $${user.balance.toLocaleString()}\n💡 Necesitas: $${amount.toLocaleString()}` 
      };
    }

    user.balance -= amount;
    await user.save();

    const economy = await this.getEconomy();
    economy.nationalFund += amount;
    await economy.save();
    this.invalidateCache();

    logger.economyLog('DONATION', whatsappId, amount, { fund: economy.nationalFund });

    return {
      success: true,
      message: `🎁 *Donación realizada*\n\n` +
              `💰 Donaste: $${amount.toLocaleString()}\n` +
              `🏛️ Al fondo nacional\n` +
              `💵 Tu balance: $${user.balance.toLocaleString()}\n\n` +
              `¡Gracias por tu contribución! 🙏`
    };
  }

  async getBalance(whatsappId) {
    const user = await this.getUser(whatsappId);
    const economy = await this.getEconomy();

    const vipEmoji = user.vipStatus === 'supervip' ? '👑' : user.vipStatus === 'vip' ? '⭐' : '👤';
    const displayName = user.nombre || whatsappId.split('@')[0];

    let msg = `💰 *Balance de ${displayName}*\n\n`;
    msg += `${vipEmoji} Estado: *${user.vipStatus.toUpperCase()}*\n`;
    msg += `📊 Nivel: ${user.level} (${user.experience} XP)\n\n`;
    msg += `💵 Efectivo: $${user.balance.toLocaleString()}\n`;
    msg += `🏦 Banco: $${user.bank.balance.toLocaleString()}\n`;
    
    if (user.bank.loan > 0) {
      msg += `💳 Deuda: $${user.bank.loan.toLocaleString()}\n`;
    }
    
    const totalWealth = user.balance + user.bank.balance - user.bank.loan;
    msg += `\n💎 Patrimonio total: $${totalWealth.toLocaleString()}\n`;
    msg += `\n📈 Inflación actual: ${economy.inflationRate.toFixed(2)}%\n`;
    
    if (economy.recessionMode.active) {
      msg += `💣 Recesión activa: ${economy.recessionMode.severity.toFixed(1)}%\n`;
    }
    
    msg += `💼 Trabajos realizados: ${user.stats.workCount}`;

    return { success: true, message: msg };
  }

  checkLevelUp(user) {
    const need = user.level * 100;
    if (user.experience >= need) {
      user.level += 1;
      user.experience -= need;
      return true;
    }
    return false;
  }

  async applyCollapse(economy) {
    logger.collapse(economy.inflationRate, economy.moneySupply);

    economy.moneySupply = Math.floor(economy.moneySupply * 0.3);
    economy.nationalFund = Math.floor(economy.nationalFund * 0.5);
    economy.economicActivity = Math.floor(economy.economicActivity * 0.4);
    economy.inflationRate = 0;
    economy.isCollapsed = false;
    economy.lastCollapseDate = new Date();

    // Desactivar recesión en colapso
    economy.recessionMode = {
      active: false,
      startedAt: null,
      severity: 0,
      autoAdjustTax: false
    };

    const users = await User.find({});
    for (const user of users) {
      if (user.inventory?.items?.antiReset > 0) {
        user.balance = Math.floor(user.balance * 0.5);
        user.bank.balance = Math.floor(user.bank.balance * 0.5);
        user.inventory.items.antiReset -= 1;
      } else {
        user.balance = Math.floor(user.balance * 0.2);
        user.bank.balance = Math.floor(user.bank.balance * 0.2);
      }
      user.bank.loan = Math.floor(user.bank.loan * 0.3);
      await user.save();
    }

    if (typeof economy.addHistory === 'function') {
      economy.addHistory('ECONOMIC_COLLAPSE', {
        reason: 'Inflación >= umbral',
        date: new Date()
      });
    }

    await economy.save();
    this.invalidateCache();
  }

  async addMoney(whatsappId, amount, reason = 'admin') {
    const user = await this.getUser(whatsappId);
    user.balance += amount;
    await user.save();

    const economy = await this.getEconomy();
    economy.moneySupply += amount;
    await economy.save();
    this.invalidateCache();

    logger.adminAction('SYSTEM', 'ADD_MONEY', { user: whatsappId, amount, reason });
  }

  async removeMoney(whatsappId, amount, reason = 'admin') {
    const user = await this.getUser(whatsappId);
    user.balance = Math.max(0, user.balance - amount);
    await user.save();

    const economy = await this.getEconomy();
    economy.moneySupply = Math.max(0, economy.moneySupply - amount);
    await economy.save();
    this.invalidateCache();

    logger.adminAction('SYSTEM', 'REMOVE_MONEY', { user: whatsappId, amount, reason });
  }

  async getEconomyLog(limit = 20) {
    try {
      const logs = await EconomyLog.find({})
        .sort({ createdAt: -1 })
        .limit(limit);

      if (!logs.length) {
        return { success: true, message: '📭 No hay registros económicos.' };
      }

      let msg = `📜 *REGISTROS ECONÓMICOS*\n\n`;
      logs.forEach((l, i) => {
        msg += `${i + 1}. ${l.action}\n`;
        msg += `👤 ${l.user?.split('@')[0] || 'Sistema'}\n`;
        msg += `💰 $${l.amount?.toLocaleString() || 0}\n`;
        msg += `📅 ${new Date(l.createdAt).toLocaleString()}\n\n`;
      });

      return { success: true, message: msg };
    } catch (e) {
      return { success: false, message: '❌ Error al obtener logs' };
    }
  }
}

export default new EconomyEngine();
