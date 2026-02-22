import economyEngine from './economyEngine.js';
import logger from '../utils/logger.js';
import validators from '../utils/validators.js';

class TaxSystem {
  // Ajustar tasa de impuestos (solo admin)
  async adjustTaxRate(adminId, newRate, adminList) {
    // Validar permisos
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) {
      return { success: false, message: adminCheck.error };
    }

    // Validar rango
    const rateValidation = validators.isInRange(newRate, 0, 90, 'tasa de impuestos');
    if (!rateValidation.valid) {
      return { success: false, message: rateValidation.error };
    }

    const economy = await economyEngine.getEconomy();
    const previousRate = economy.taxRate;
    
    economy.taxRate = rateValidation.value;
    economy.addHistory('TAX_ADJUSTMENT', {
      adminId,
      previousRate,
      newRate: rateValidation.value,
      date: new Date()
    });

    await economy.save();
    economyEngine.invalidateCache();

    logger.adminAction(adminId, 'ADJUST_TAX', {
      previousRate,
      newRate: rateValidation.value
    });

    const message = `📊 *Tasa de Impuestos Ajustada*\n\n` +
                   `📉 Tasa anterior: ${previousRate}%\n` +
                   `📈 Nueva tasa: ${rateValidation.value}%\n\n` +
                   `🏛️ Fondo Nacional: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message, economy };
  }

  // Calcular impuestos sobre una cantidad
  calculateTax(amount, taxRate) {
    return Math.floor(amount * (taxRate / 100));
  }

  // Aplicar impuestos a una transacción
  async applyTax(amount, reason = 'transaction') {
    const economy = await economyEngine.getEconomy();
    const tax = this.calculateTax(amount, economy.taxRate);
    const netAmount = amount - tax;

    economy.nationalFund += tax;
    await economy.save();
    economyEngine.invalidateCache();

    logger.economyLog('TAX_APPLIED', 'SYSTEM', tax, {
      grossAmount: amount,
      netAmount,
      taxRate: economy.taxRate,
      reason
    });

    return {
      grossAmount: amount,
      tax,
      netAmount,
      taxRate: economy.taxRate
    };
  }

  // Obtener información sobre impuestos
  async getTaxInfo() {
    const economy = await economyEngine.getEconomy();

    let message = `📊 *Sistema de Impuestos*\n\n`;
    message += `💼 Tasa actual: ${economy.taxRate}%\n`;
    message += `🏛️ Fondo Nacional: $${economy.nationalFund.toLocaleString()}\n\n`;
    message += `📝 *Aplicación de Impuestos:*\n`;
    message += `• Work: ${economy.taxRate}% de las ganancias\n`;
    message += `• Casino: ${economy.taxRate}% de las ganancias\n`;
    message += `• Otros ingresos gravables\n\n`;
    message += `💡 Los impuestos financian el fondo nacional que el Presidente puede usar para eventos y recompensas.`;

    return { success: true, message, economy };
  }

  // Retirar dinero del fondo nacional (solo admin)
  async withdrawFromFund(adminId, amount, reason, adminList) {
    // Validar permisos
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) {
      return { success: false, message: adminCheck.error };
    }

    // Validar cantidad
    const amountValidation = validators.isPositiveNumber(amount, 'cantidad');
    if (!amountValidation.valid) {
      return { success: false, message: amountValidation.error };
    }

    const economy = await economyEngine.getEconomy();

    // Validar fondos suficientes
    if (economy.nationalFund < amountValidation.value) {
      return {
        success: false,
        message: `❌ Fondos insuficientes. Fondo disponible: $${economy.nationalFund.toLocaleString()}`
      };
    }

    economy.nationalFund -= amountValidation.value;
   
    economy.addHistory('FUND_WITHDRAWAL', {
      adminId,
      amount: amountValidation.value,
      reason,
      date: new Date()
    });

    await economy.save();
    economyEngine.invalidateCache();

    logger.adminAction(adminId, 'WITHDRAW_FUND', {
      amount: amountValidation.value,
      reason,
      remainingFund: economy.nationalFund
    });

    const message = `💰 *Retiro del Fondo Nacional*\n\n` +
                   `💵 Cantidad retirada: $${amountValidation.value.toLocaleString()}\n` +
                   `📝 Razón: ${reason}\n` +
                   `🏛️ Fondo restante: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message, economy };
  }

  // Depositar en el fondo nacional (admin o sistema)
  async depositToFund(amount, reason = 'deposit', adminId = null) {
    const amountValidation = validators.isPositiveNumber(amount, 'cantidad');
    if (!amountValidation.valid) {
      return { success: false, message: amountValidation.error };
    }

    const economy = await economyEngine.getEconomy();

    economy.nationalFund += amountValidation.value;
    
    economy.addHistory('FUND_DEPOSIT', {
      adminId: adminId || 'SYSTEM',
      amount: amountValidation.value,
      reason,
      date: new Date()
    });

    await economy.save();
    economyEngine.invalidateCache();

    if (adminId) {
      logger.adminAction(adminId, 'DEPOSIT_FUND', {
        amount: amountValidation.value,
        reason
      });
    } else {
      logger.economyLog('FUND_DEPOSIT', 'SYSTEM', amountValidation.value, { reason });
    }

    const message = `💰 *Depósito al Fondo Nacional*\n\n` +
                   `💵 Cantidad depositada: $${amountValidation.value.toLocaleString()}\n` +
                   `📝 Razón: ${reason}\n` +
                   `🏛️ Fondo actual: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message, economy };
  }

  // Ver historial de movimientos del fondo
  async getFundHistory(limit = 10) {
    const economy = await economyEngine.getEconomy();
    
    const fundHistory = economy.history
      .filter(h => h.action === 'FUND_WITHDRAWAL' || h.action === 'FUND_DEPOSIT' || h.action === 'TAX_ADJUSTMENT')
      .slice(-limit)
      .reverse();

    if (fundHistory.length === 0) {
      return {
        success: true,
        message: '📋 No hay movimientos recientes en el fondo nacional'
      };
    }

    let message = `📋 *Historial del Fondo Nacional*\n\n`;
    
    fundHistory.forEach((entry, index) => {
      const date = new Date(entry.date).toLocaleDateString();
      message += `${index + 1}. ${date}\n`;
      message += `   Acción: ${entry.action}\n`;
      
      if (entry.details.amount) {
        message += `   Monto: $${entry.details.amount.toLocaleString()}\n`;
      }
      if (entry.details.reason) {
        message += `   Razón: ${entry.details.reason}\n`;
      }
      if (entry.details.newRate !== undefined) {
        message += `   Nueva tasa: ${entry.details.newRate}%\n`;
      }
      message += `\n`;
    });

    message += `🏛️ Fondo actual: $${economy.nationalFund.toLocaleString()}`;

    return { success: true, message, history: fundHistory };
  }
}

export default new TaxSystem();
