import economyEngine from '../economy/economyEngine.js';
import { CHEST_PRICES, selectReward, calculateRewardValue } from './chestProbabilities.js';
import logger from '../utils/logger.js';
import validators from '../utils/validators.js';

class ChestEngine {
  // Comprar cofre
  async buyChest(whatsappId, chestType) {
    const typeValidation = validators.isValidChestType(chestType);
    if (!typeValidation.valid) {
      return { success: false, message: typeValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    const banCheck = validators.isNotBanned(user);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    const price = CHEST_PRICES[typeValidation.type];
    const balanceCheck = validators.hasSufficientBalance(user, price);
    if (!balanceCheck.valid) {
      return { success: false, message: balanceCheck.error };
    }

    // Comprar cofre
    user.balance -= price;
    user.inventory.cofres[typeValidation.type] += 1;

    const economy = await economyEngine.getEconomy();
    economy.moneySupply -= price;
    await economy.save();
    economyEngine.invalidateCache();

    await user.save();

    logger.economyLog('CHEST_PURCHASE', whatsappId, price, {
      chestType: typeValidation.type,
      newBalance: user.balance
    });

    const message = `📦 *Cofre Comprado*\n\n` +
                   `🎁 Tipo: ${typeValidation.type.toUpperCase()}\n` +
                   `💰 Precio: $${price.toLocaleString()}\n` +
                   `📦 Cofres ${typeValidation.type}: ${user.inventory.cofres[typeValidation.type]}\n` +
                   `💵 Balance: $${user.balance.toLocaleString()}\n\n` +
                   `Usa !abrir_cofre ${typeValidation.type} para abrirlo`;

    return { success: true, message, user };
  }

  // Abrir cofre
  async openChest(whatsappId, chestType) {
    const typeValidation = validators.isValidChestType(chestType);
    if (!typeValidation.valid) {
      return { success: false, message: typeValidation.error };
    }

    const user = await economyEngine.getUser(whatsappId);
    
    // Verificar que tenga el cofre
    if (user.inventory.cofres[typeValidation.type] <= 0) {
      return {
        success: false,
        message: `❌ No tienes cofres de tipo ${typeValidation.type}. Cómpralos con !comprar_cofre ${typeValidation.type}`
      };
    }

    // Seleccionar recompensa
    const reward = selectReward(typeValidation.type);
    const rewardValue = calculateRewardValue(reward);

    // Aplicar recompensa
    let rewardMessage = '';
    const economy = await economyEngine.getEconomy();

    switch (reward.type) {
      case 'money':
        if (rewardValue >= 0) {
          user.balance += rewardValue;
          economy.moneySupply += rewardValue;
          rewardMessage = `💰 ¡Ganaste $${rewardValue.toLocaleString()}!`;
        } else {
          const loss = Math.abs(rewardValue);
          if (user.balance >= loss) {
            user.balance -= loss;
            economy.moneySupply -= loss;
          } else {
            user.balance = 0;
          }
          rewardMessage = `💸 ¡Perdiste $${loss.toLocaleString()}!`;
        }
        break;

      case 'experience':
        if (rewardValue >= 0) {
          user.experience += rewardValue;
          rewardMessage = `⭐ ¡Ganaste ${rewardValue} XP!`;
          // Verificar level up
          const leveledUp = economyEngine.checkLevelUp(user);
          if (leveledUp) {
            rewardMessage += `\n🎉 ¡Subiste al nivel ${user.level}!`;
          }
        } else {
          const loss = Math.abs(rewardValue);
          user.experience = Math.max(0, user.experience - loss);
          rewardMessage = `📉 ¡Perdiste ${loss} XP!`;
        }
        break;

      case 'item':
        user.inventory.items[rewardValue.item] += rewardValue.amount;
        const itemNames = {
          boost: '⚡ Boost',
          multiplicador: '✖️ Multiplicador',
          proteccion: '🛡️ Protección',
          antiReset: '🔰 Anti-Reset'
        };
        rewardMessage = `🎁 ¡Ganaste ${rewardValue.amount}x ${itemNames[rewardValue.item]}!`;
        break;

      case 'chest':
        user.inventory.cofres[rewardValue.chest] += rewardValue.amount;
        rewardMessage = `📦 ¡Ganaste ${rewardValue.amount}x cofre ${rewardValue.chest.toUpperCase()}!`;
        break;

      case 'vip':
        const vipExpiry = new Date();
        vipExpiry.setDate(vipExpiry.getDate() + rewardValue.duration);
        user.vipStatus = 'vip';
        user.vipExpiry = vipExpiry;
        rewardMessage = `⭐ ¡Ganaste ${rewardValue.duration} días de VIP!`;
        break;

      case 'supervip':
        const superVipExpiry = new Date();
        superVipExpiry.setDate(superVipExpiry.getDate() + rewardValue.duration);
        user.vipStatus = 'supervip';
        user.vipExpiry = superVipExpiry;
        rewardMessage = `💎 ¡Ganaste ${rewardValue.duration} días de SUPER VIP!`;
        break;

      case 'level_boost':
        user.level += rewardValue.levels;
        rewardMessage = `🚀 ¡Subiste ${rewardValue.levels} niveles! Nivel actual: ${user.level}`;
        break;

      case 'reset':
        if (user.inventory.items.antiReset > 0) {
          user.inventory.items.antiReset -= 1;
          rewardMessage = `🛡️ ¡Iba a ser un reset pero tu Anti-Reset te protegió!`;
        } else if (rewardValue.partial) {
          user.balance = Math.floor(user.balance * 0.3);
          user.bank.balance = Math.floor(user.bank.balance * 0.3);
          user.level = Math.max(1, Math.floor(user.level * 0.7));
          rewardMessage = `⚠️ ¡Reset parcial! Perdiste 70% de tu progreso`;
        } else {
          user.balance = 1000;
          user.bank.balance = 0;
          user.level = 1;
          user.experience = 0;
          rewardMessage = `💀 ¡Reset total! Vuelves a empezar`;
        }
        user.penalties.resetCount += 1;
        user.penalties.lastReset = new Date();
        break;
    }

    // Remover cofre usado
    user.inventory.cofres[typeValidation.type] -= 1;

    await user.save();
    await economy.save();
    economyEngine.invalidateCache();

    logger.chest(whatsappId, typeValidation.type, {
      reward: reward.type,
      value: rewardValue
    });

    let message = `🎁 *Cofre ${typeValidation.type.toUpperCase()} Abierto*\n\n`;
    message += rewardMessage;
    message += `\n\n💰 Balance: $${user.balance.toLocaleString()}`;
    message += `\n📊 Nivel: ${user.level}`;
    message += `\n📦 Cofres restantes: ${user.inventory.cofres[typeValidation.type]}`;

    return { success: true, message, user, reward: rewardMessage };
  }

  // Ver inventario de cofres
  async viewChests(whatsappId) {
    const user = await economyEngine.getUser(whatsappId);

    let message = `📦 *Tu Inventario de Cofres*\n\n`;
    
    const chestTypes = ['bronce', 'plata', 'oro', 'mitico', 'presidencial', 'guerra', 'crisis'];
    let hasChests = false;

    for (const type of chestTypes) {
      const count = user.inventory.cofres[type];
      if (count > 0) {
        hasChests = true;
        const price = CHEST_PRICES[type];
        message += `📦 ${type.toUpperCase()}: ${count} (precio: $${price.toLocaleString()})\n`;
      }
    }

    if (!hasChests) {
      message += `No tienes cofres.\n\n`;
      message += `💡 Compra cofres con: !comprar_cofre [tipo]`;
    } else {
      message += `\n💡 Abre cofres con: !abrir_cofre [tipo]`;
    }

    message += `\n\n🎁 *Items Especiales:*\n`;
    message += `⚡ Boost: ${user.inventory.items.boost}\n`;
    message += `✖️ Multiplicador: ${user.inventory.items.multiplicador}\n`;
    message += `🛡️ Protección: ${user.inventory.items.proteccion}\n`;
    message += `🔰 Anti-Reset: ${user.inventory.items.antiReset}`;

    return { success: true, message, user };
  }

  // Ver precios de cofres
  async viewPrices() {
    let message = `💰 *Precios de Cofres*\n\n`;
    
    for (const [type, price] of Object.entries(CHEST_PRICES)) {
      message += `📦 ${type.toUpperCase()}: $${price.toLocaleString()}\n`;
    }

    message += `\n💡 Compra con: !comprar_cofre [tipo]`;

    return { success: true, message };
  }
}

export default new ChestEngine();
