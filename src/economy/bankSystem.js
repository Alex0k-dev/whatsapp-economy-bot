import economyEngine from './economyEngine.js';
import logger from '../utils/logger.js';
import validators from '../utils/validators.js';
import User from '../models/userModel.js';

class BankSystem {
  constructor() {
    this.MIN_LEVEL = 20;
    this.MIN_DEPOSIT = 100000;
    this.MAX_DEPOSIT = 1500000;
    this.MIN_LOAN = 100000;
    this.MAX_LOAN = 1500000;
    this.DAILY_INTEREST_RATE = 0.02; // 2% diario sobre préstamos
    this.SAVINGS_INTEREST_RATE = 0.01; // 1% diario sobre ahorros
  }

  // Iniciar proceso de intereses automáticos
  startInterestProcess() {
    // Ejecutar cada 24 horas
    setInterval(async () => {
      await this.processAllInterests();
    }, 24 * 60 * 60 * 1000);

    logger.info('BANK', 'Sistema de intereses iniciado', {});
  }

  // Procesar intereses de todos los usuarios
  async processAllInterests() {
    try {
      const users = await User.find({
        $or: [
          { 'bank.balance': { $gt: 0 } },
          { 'bank.loan': { $gt: 0 } }
        ]
      });

      let totalInterestPaid = 0;
      let totalInterestCharged = 0;

      for (const user of users) {
        // Interés sobre ahorros
        if (user.bank.balance > 0) {
          const interest = Math.floor(user.bank.balance * this.SAVINGS_INTEREST_RATE);
          user.bank.balance += interest;
          totalInterestPaid += interest;
          
          logger.economyLog('BANK_INTEREST_PAID', user.whatsappId, interest, {
            balance: user.bank.balance
          });
        }

        // Interés sobre préstamos
        if (user.bank.loan > 0) {
          const interest = Math.floor(user.bank.loan * this.DAILY_INTEREST_RATE);
          user.bank.loan += interest;
          totalInterestCharged += interest;
          
          logger.economyLog('BANK_INTEREST_CHARGED', user.whatsappId, interest, {
            loan: user.bank.loan
          });

          // Verificar si la deuda es muy alta
          if (user.bank.loan > user.balance * 10) {
            await this.handleDefaultedLoan(user);
          }
        }

        user.bank.lastInterest = new Date();
        await user.save();
      }

      logger.info('BANK', 'Intereses procesados', {
        totalPaid: totalInterestPaid,
        totalCharged: totalInterestCharged,
        usersProcessed: users.length
      });
    } catch (error) {
      logger.error('BANK', 'Error procesando intereses', { error: error.message });
    }
  }

  // Manejar préstamo impagado
  async handleDefaultedLoan(user) {
    // Aplicar penalización
    if (user.inventory.items.antiReset > 0) {
      // Tiene protección: solo reduce balance a 0
      user.balance = 0;
      user.bank.loan = Math.floor(user.bank.loan * 0.5);
      user.inventory.items.antiReset -= 1;
      
      logger.security('LOAN_DEFAULT_PROTECTED', user.whatsappId, {
        remainingLoan: user.bank.loan
      });
    } else {
      // Sin protección: reset total
      user.balance = 1000; // Balance inicial
      user.bank.balance = 0;
      user.bank.loan = 0;
      user.level = Math.max(1, Math.floor(user.level * 0.5));
      user.experience = 0;
      user.penalties.resetCount += 1;
      user.penalties.lastReset = new Date();
      
      logger.security('LOAN_DEFAULT_RESET', user.whatsappId, {
        resetCount: user.penalties.resetCount
      });
    }

    await user.save();
  }

  // Depositar dinero en el banco
  async deposit(whatsappId, amount) {
    const user = await economyEngine.getUser(whatsappId);

    // Validaciones
    const levelCheck = validators.hasMinLevel(user, this.MIN_LEVEL, 'usar el banco');
    if (!levelCheck.valid) {
      return { success: false, message: levelCheck.error };
    }

    const amountValidation = validators.validateTransactionAmount(
      amount,
      this.MIN_DEPOSIT,
      this.MAX_DEPOSIT,
      user.balance
    );
    if (!amountValidation.valid) {
      return { success: false, message: amountValidation.error };
    }

    const banCheck = validators.isNotBanned(user);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    // Realizar depósito
    user.balance -= amountValidation.value;
    user.bank.balance += amountValidation.value;

    await user.save();

    logger.economyLog('BANK_DEPOSIT', whatsappId, amountValidation.value, {
      newBankBalance: user.bank.balance,
      newBalance: user.balance
    });

    const message = `🏦 *Depósito Exitoso*\n\n` +
                   `💵 Depositado: $${amountValidation.value.toLocaleString()}\n` +
                   `🏦 Balance en banco: $${user.bank.balance.toLocaleString()}\n` +
                   `💰 Balance en efectivo: $${user.balance.toLocaleString()}\n\n` +
                   `📈 Ganarás ${(this.SAVINGS_INTEREST_RATE * 100).toFixed(1)}% de interés diario`;

    return { success: true, message, user };
  }

  // Retirar dinero del banco
  async withdraw(whatsappId, amount) {
    const user = await economyEngine.getUser(whatsappId);

    // Validaciones
    const levelCheck = validators.hasMinLevel(user, this.MIN_LEVEL, 'usar el banco');
    if (!levelCheck.valid) {
      return { success: false, message: levelCheck.error };
    }

    const amountValidation = validators.isPositiveNumber(amount, 'cantidad');
    if (!amountValidation.valid) {
      return { success: false, message: amountValidation.error };
    }

    if (user.bank.balance < amountValidation.value) {
      return {
        success: false,
        message: `❌ Fondos insuficientes en el banco. Tienes: $${user.bank.balance.toLocaleString()}`
      };
    }

    const banCheck = validators.isNotBanned(user);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    // Realizar retiro
    user.bank.balance -= amountValidation.value;
    user.balance += amountValidation.value;

    await user.save();

    logger.economyLog('BANK_WITHDRAWAL', whatsappId, amountValidation.value, {
      newBankBalance: user.bank.balance,
      newBalance: user.balance
    });

    const message = `🏦 *Retiro Exitoso*\n\n` +
                   `💵 Retirado: $${amountValidation.value.toLocaleString()}\n` +
                   `🏦 Balance en banco: $${user.bank.balance.toLocaleString()}\n` +
                   `💰 Balance en efectivo: $${user.balance.toLocaleString()}`;

    return { success: true, message, user };
  }

  // Solicitar préstamo
  async requestLoan(whatsappId, amount) {
    const user = await economyEngine.getUser(whatsappId);

    // Validaciones
    const levelCheck = validators.hasMinLevel(user, this.MIN_LEVEL, 'solicitar préstamos');
    if (!levelCheck.valid) {
      return { success: false, message: levelCheck.error };
    }

    if (user.bank.loan > 0) {
      return {
        success: false,
        message: `❌ Ya tienes un préstamo activo de $${user.bank.loan.toLocaleString()}. Págalo primero.`
      };
    }

    const amountValidation = validators.isInRange(
      amount,
      this.MIN_LOAN,
      this.MAX_LOAN,
      'monto del préstamo'
    );
    if (!amountValidation.valid) {
      return { success: false, message: amountValidation.error };
    }

    const banCheck = validators.isNotBanned(user);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    // Otorgar préstamo
    user.balance += amountValidation.value;
    user.bank.loan = amountValidation.value;
    user.bank.loanDate = new Date();

    const economy = await economyEngine.getEconomy();
    economy.moneySupply += amountValidation.value;
    await economy.save();
    economyEngine.invalidateCache();

    await user.save();

    logger.economyLog('BANK_LOAN', whatsappId, amountValidation.value, {
      loanAmount: user.bank.loan
    });

    const message = `🏦 *Préstamo Aprobado*\n\n` +
                   `💵 Monto prestado: $${amountValidation.value.toLocaleString()}\n` +
                   `💰 Tu nuevo balance: $${user.balance.toLocaleString()}\n` +
                   `💳 Deuda actual: $${user.bank.loan.toLocaleString()}\n\n` +
                   `⚠️ *IMPORTANTE:*\n` +
                   `• Interés: ${(this.DAILY_INTEREST_RATE * 100).toFixed(1)}% diario\n` +
                   `• Si no pagas, perderás todo en un reset\n` +
                   `• Paga usando: !pagarprestamo [cantidad]`;

    return { success: true, message, user };
  }

  // Pagar préstamo
  async payLoan(whatsappId, amount) {
    const user = await economyEngine.getUser(whatsappId);

    // Validaciones
    if (user.bank.loan === 0) {
      return { success: false, message: '✅ No tienes ningún préstamo activo' };
    }

    const amountValidation = validators.isPositiveNumber(amount, 'cantidad');
    if (!amountValidation.valid) {
      return { success: false, message: amountValidation.error };
    }

    if (user.balance < amountValidation.value) {
      return {
        success: false,
        message: `❌ No tienes suficiente dinero. Balance: $${user.balance.toLocaleString()}`
      };
    }

    // Calcular pago
    const paymentAmount = Math.min(amountValidation.value, user.bank.loan);
    
    user.balance -= paymentAmount;
    user.bank.loan -= paymentAmount;

    const economy = await economyEngine.getEconomy();
    economy.moneySupply -= paymentAmount;
    await economy.save();
    economyEngine.invalidateCache();

    await user.save();

    logger.economyLog('BANK_LOAN_PAYMENT', whatsappId, paymentAmount, {
      remainingLoan: user.bank.loan
    });

    let message = `💳 *Pago de Préstamo*\n\n` +
                 `💵 Pagaste: $${paymentAmount.toLocaleString()}\n` +
                 `💰 Balance restante: $${user.balance.toLocaleString()}\n`;

    if (user.bank.loan === 0) {
      message += `\n✅ *¡Préstamo pagado completamente!*`;
    } else {
      message += `💳 Deuda restante: $${user.bank.loan.toLocaleString()}\n`;
      message += `⚠️ Sigue acumulando ${(this.DAILY_INTEREST_RATE * 100).toFixed(1)}% de interés diario`;
    }

    return { success: true, message, user };
  }

  // Ver balance del banco
  async getBankBalance(whatsappId) {
    const user = await economyEngine.getUser(whatsappId);

    let message = `🏦 *Tu Balance Bancario*\n\n`;
    message += `💰 Ahorros: $${user.bank.balance.toLocaleString()}\n`;
    
    if (user.bank.balance > 0) {
      const dailyInterest = Math.floor(user.bank.balance * this.SAVINGS_INTEREST_RATE);
      message += `📈 Interés diario: +$${dailyInterest.toLocaleString()} (${(this.SAVINGS_INTEREST_RATE * 100).toFixed(1)}%)\n`;
    }

    if (user.bank.loan > 0) {
      const dailyInterest = Math.floor(user.bank.loan * this.DAILY_INTEREST_RATE);
      message += `\n💳 Deuda: $${user.bank.loan.toLocaleString()}\n`;
      message += `📉 Interés diario: +$${dailyInterest.toLocaleString()} (${(this.DAILY_INTEREST_RATE * 100).toFixed(1)}%)\n`;
      
      if (user.bank.loanDate) {
        const daysSince = Math.floor((Date.now() - user.bank.loanDate.getTime()) / (1000 * 60 * 60 * 24));
        message += `📅 Días desde préstamo: ${daysSince}\n`;
      }
    }

    if (user.bank.lastInterest) {
      const hoursSince = Math.floor((Date.now() - user.bank.lastInterest.getTime()) / (1000 * 60 * 60));
      message += `\n⏰ Último interés: Hace ${hoursSince} horas`;
    }

    message += `\n\n💵 Efectivo: $${user.balance.toLocaleString()}`;

    if (user.level < this.MIN_LEVEL) {
      message += `\n\n⚠️ Necesitas nivel ${this.MIN_LEVEL} para usar el banco (nivel actual: ${user.level})`;
    }

    return { success: true, message, user };
  }

  // Obtener información del banco
  async getBankInfo() {
    let message = `🏦 *Información del Banco*\n\n`;
    message += `📋 *Requisitos:*\n`;
    message += `• Nivel mínimo: ${this.MIN_LEVEL}\n\n`;
    
    message += `💰 *Depósitos:*\n`;
    message += `• Mínimo: $${this.MIN_DEPOSIT.toLocaleString()}\n`;
    message += `• Máximo: $${this.MAX_DEPOSIT.toLocaleString()}\n`;
    message += `• Interés: ${(this.SAVINGS_INTEREST_RATE * 100).toFixed(1)}% diario\n\n`;
    
    message += `💳 *Préstamos:*\n`;
    message += `• Mínimo: $${this.MIN_LOAN.toLocaleString()}\n`;
    message += `• Máximo: $${this.MAX_LOAN.toLocaleString()}\n`;
    message += `• Interés: ${(this.DAILY_INTEREST_RATE * 100).toFixed(1)}% diario\n`;
    message += `• Solo un préstamo activo a la vez\n\n`;
    
    message += `⚠️ *Advertencia:*\n`;
    message += `Si no pagas tu préstamo, perderás todo tu progreso en un reset.`;

    return { success: true, message };
  }
}

export default new BankSystem();
