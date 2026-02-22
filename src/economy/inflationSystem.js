import economyEngine from './economyEngine.js';
import logger from '../utils/logger.js';

class InflationSystem {
  constructor() {
    this.monitoringInterval = null;
    this.lastAlertTime = null;
    this.alertCooldown = 10 * 60 * 1000; // 10 minutos
  }

  // ==========================================
  // 🚀 INICIAR MONITOREO CON RECESIÓN
  // ==========================================
  startMonitoring(intervalMinutes = 5) {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }

    this.monitoringInterval = setInterval(async () => {
      try {
        const economy = await economyEngine.getEconomy();
        
        // Calcular inflación (incluye activación automática de recesión)
        if (typeof economy.calculateInflation === 'function') {
          economy.calculateInflation();
        } else {
          const baseSupply = 1000000;
          const excessSupply = Math.max(0, economy.moneySupply - baseSupply);
          economy.inflationRate = (excessSupply / baseSupply) * 100;
        }

        // Actualizar control
        economy.inflationControl.lastCheck = new Date();

        // 🚨 MODO CRÍTICO
        if (economy.inflationRate >= 50 && !economy.inflationControl.criticalMode) {
          economy.inflationControl.criticalMode = true;
          economy.inflationControl.alertCount += 1;
          logger.info('INFLATION', 'Modo crítico activado', { rate: economy.inflationRate });
        }

        // ✅ MODO NORMAL
        if (economy.inflationRate < 30 && economy.inflationControl.criticalMode) {
          economy.inflationControl.criticalMode = false;
          logger.info('INFLATION', 'Modo crítico desactivado', { rate: economy.inflationRate });
        }

        // 💣 MODO RECESIÓN AUTOMÁTICO
        if (economy.recessionMode.active) {
          await this.applyRecession(economy);
        }

        // 💥 AUTO-COLAPSO
        if (economy.inflationRate >= 100) {
          logger.critical('INFLATION', 'Auto-colapso activado', { rate: economy.inflationRate });
          await economyEngine.applyCollapse(economy);
        }

        await economy.save();
        economyEngine.invalidateCache();

        const status = economy.recessionMode.active ? '💣 RECESIÓN' : '📊 Normal';
        console.log(`[INFLATION] ${status} | Rate: ${economy.inflationRate.toFixed(2)}% | Supply: $${economy.moneySupply.toLocaleString()}`);
      } catch (error) {
        console.error('[INFLATION] Error en monitoreo:', error);
      }
    }, intervalMinutes * 60 * 1000);

    console.log(`[INFO] INFLATION: Sistema iniciado (check cada ${intervalMinutes} min)`);
  }

  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  // ==========================================
  // 💣 APLICAR RECESIÓN AUTOMÁTICA
  // ==========================================
  async applyRecession(economy) {
    const severity = economy.recessionMode.severity;

    // 1️⃣ AJUSTAR IMPUESTOS AUTOMÁTICAMENTE
    if (economy.recessionMode.autoAdjustTax) {
      const targetTax = Math.min(90, 40 + (severity / 2));
      if (economy.taxRate < targetTax) {
        economy.taxRate = Math.min(90, economy.taxRate + 2); // Subir gradualmente
      }
    }

    // 2️⃣ QUEMAR FONDO NACIONAL AUTOMÁTICAMENTE
    const burnRate = (severity / 100) * 0.02; // Hasta 2% del fondo cada check
    const burnAmount = Math.floor(economy.nationalFund * burnRate);
    
    if (burnAmount > 0 && economy.nationalFund > 0) {
      economy.nationalFund = Math.max(0, economy.nationalFund - burnAmount);
      economy.moneySupply = Math.max(0, economy.moneySupply - burnAmount);
      
      economy.inflationControl.fundBurnRate = burnRate * 100;
      
      logger.info('RECESSION', 'Fondo quemado', { 
        amount: burnAmount, 
        remaining: economy.nationalFund 
      });
    }

    // 3️⃣ REGISTRAR EN HISTORIAL
    if (typeof economy.addHistory === 'function') {
      economy.addHistory('RECESSION_CYCLE', {
        severity,
        taxRate: economy.taxRate,
        burnAmount,
        inflationRate: economy.inflationRate
      });
    }
  }

  // ==========================================
  // 📊 REPORTE DE INFLACIÓN MEJORADO
  // ==========================================
  async getInflationReport() {
    const economy = await economyEngine.getEconomy();

    const rate = economy.inflationRate || 0;
    let status = '';
    let emoji = '';
    let level = '';
    let consejos = [];

    // Determinar nivel y estado
    if (rate < 10) {
      status = 'SALUDABLE';
      emoji = '✅';
      level = '🟢 Bajo';
      consejos = [
        '💡 La economía está estable',
        '✅ No hay riesgo de colapso',
        '📈 Puedes trabajar y jugar normalmente'
      ];
    } else if (rate < 30) {
      status = 'MODERADA';
      emoji = '⚠️';
      level = '🟡 Moderado';
      consejos = [
        '⚠️ La inflación está subiendo',
        '💰 Considera guardar dinero en el banco',
        '📊 Evita crear dinero sin razón',
        '🎰 Reduce las apuestas grandes'
      ];
    } else if (rate < 50) {
      status = 'ELEVADA';
      emoji = '🔶';
      level = '🟠 Alto';
      consejos = [
        '🔶 ¡Inflación elevada!',
        '🏦 GUARDA dinero en el banco YA',
        '💸 Evita trabajar excesivamente',
        '🚫 NO hagas eventos de dinero',
        '📉 Considera donar al fondo nacional',
        '⏳ Los admins deben actuar pronto'
      ];
    } else if (rate < 80) {
      status = 'CRÍTICA';
      emoji = '🚨';
      level = '🔴 Crítico';
      consejos = [
        '🚨 ¡INFLACIÓN CRÍTICA!',
        '⚠️ El colapso está cerca',
        '📦 Compra COFRES para proteger valor',
        '🛡️ Usa items de protección',
        '💎 Convierte dinero a VIP',
        '🏛️ DONA al fondo nacional',
        '❌ NO trabajes ni juegues casino',
        '👑 Admins: Ajusten impuestos al máximo',
        '💰 Admins: Retiren del fondo para quemar dinero'
      ];
    } else {
      status = 'EXTREMA';
      emoji = '💥';
      level = '⚫ EXTREMO';
      consejos = [
        '💥 ¡COLAPSO INMINENTE!',
        '⏰ Quedan minutos antes del reset',
        '🛡️ Compra Anti-Reset URGENTE',
        '💎 Gasta todo en items protegidos',
        '📦 Cofres mantendrán valor',
        '👑 VIP sobrevivirá al colapso',
        '❌ NO acumules dinero en efectivo',
        '🏦 El banco se reseteará',
        '⚠️ Al llegar a 100% = COLAPSO AUTOMÁTICO',
        '🔄 Todos perderán 80% de su dinero'
      ];
    }

    // Calcular proyección
    const baseSafe = 50000000;  // BASE AUMENTADA A $50M
    const current = economy.moneySupply;
    const dangerZone = Math.max(0, current - baseSafe);

    let msg = `📊 *ESTADO INFLACIONARIO*\n\n`;
    msg += `${emoji} *${status}*\n`;
    msg += `${level}\n\n`;

    msg += `📈 *Métricas:*\n`;
    msg += `💰 Inflación: *${rate.toFixed(2)}%*\n`;
    msg += `💵 Dinero Total: $${current.toLocaleString()}\n`;
    msg += `🏛️ Fondo Nacional: $${economy.nationalFund.toLocaleString()}\n`;
    msg += `📊 Suministro Base: $${baseSafe.toLocaleString()}\n`;
    msg += `💸 Impuestos: ${economy.getEffectiveTaxRate()}%\n\n`;

    // 💣 MODO RECESIÓN
    if (economy.recessionMode.active) {
      msg += `💣 *MODO RECESIÓN ACTIVO*\n`;
      msg += `📉 Severidad: ${economy.recessionMode.severity.toFixed(1)}%\n`;
      msg += `🔥 Quema automática: ${economy.inflationControl.fundBurnRate.toFixed(2)}%\n`;
      msg += `📈 Impuestos dinámicos: ${economy.taxRate}% → ${economy.getEffectiveTaxRate()}%\n`;
      msg += `⚠️ *Efectos activos:*\n`;
      msg += `• Trabajos dan menos dinero\n`;
      msg += `• Premios reducidos\n`;
      msg += `• Fondo se quema automáticamente\n\n`;
    }

    if (rate >= 30) {
      msg += `⚠️ *Zona de Peligro:*\n`;
      msg += `💸 Exceso: $${dangerZone.toLocaleString()}\n`;
      msg += `🔥 Riesgo: ${rate >= 80 ? 'MUY ALTO' : rate >= 50 ? 'ALTO' : 'MEDIO'}\n\n`;
    }

    msg += `💡 *Cómo evitar el colapso:*\n`;
    consejos.forEach(c => msg += `${c}\n`);

    msg += `\n📉 *Sistema de Control:*\n`;
    msg += `🎯 Modo Crítico: ${economy.inflationControl.criticalMode ? '🔴 Activo' : '🟢 Inactivo'}\n`;
    msg += `💣 Modo Recesión: ${economy.recessionMode.active ? '🔴 Activo' : '🟢 Inactivo'}\n`;
    msg += `🔔 Alertas: ${economy.inflationControl.alertCount || 0}\n`;
    msg += `⏱️ Último check: ${new Date(economy.inflationControl.lastCheck).toLocaleTimeString()}\n\n`;

    msg += `⚡ *Acciones Admin:*\n`;
    if (rate >= 50) {
      msg += `1. !ajustar_impuesto 90\n`;
      msg += `2. !retirarfondo [cantidad] quemar\n`;
      msg += `3. Bloquear eventos de dinero\n`;
      msg += `4. !forzarcolapso (si > 80%)\n`;
    } else if (rate >= 30) {
      msg += `1. !ajustar_impuesto 50-70\n`;
      msg += `2. Reducir premios de eventos\n`;
      msg += `3. Monitorear de cerca\n`;
    } else {
      msg += `✅ No se requiere acción`;
    }

    return { success: true, message: msg };
  }

  // ==========================================
  // 🚨 ALERTA AUTOMÁTICA
  // ==========================================
  async shouldSendAlert() {
    const now = Date.now();
    if (this.lastAlertTime && (now - this.lastAlertTime) < this.alertCooldown) {
      return false;
    }

    const economy = await economyEngine.getEconomy();
    
    if (economy.inflationRate >= 50) {
      this.lastAlertTime = now;
      return true;
    }

    return false;
  }

  async getAlertMessage() {
    const economy = await economyEngine.getEconomy();
    const rate = economy.inflationRate;

    let msg = `🚨 *ALERTA DE INFLACIÓN*\n\n`;
    msg += `⚠️ La inflación alcanzó *${rate.toFixed(2)}%*\n\n`;
    
    if (economy.recessionMode.active) {
      msg += `💣 *MODO RECESIÓN ACTIVADO*\n`;
      msg += `📉 Severidad: ${economy.recessionMode.severity.toFixed(1)}%\n\n`;
      msg += `⚠️ *Efectos:*\n`;
      msg += `• Trabajos dan menos dinero\n`;
      msg += `• Premios reducidos automáticamente\n`;
      msg += `• Impuestos aumentados\n`;
      msg += `• Fondo se quema solo\n\n`;
    }
    
    if (rate >= 80) {
      msg += `💥 *COLAPSO INMINENTE*\n`;
      msg += `⏰ El reset puede ocurrir EN CUALQUIER MOMENTO\n\n`;
      msg += `🛡️ *Protégete:*\n`;
      msg += `• Compra Anti-Reset URGENTE\n`;
      msg += `• Convierte dinero a items\n`;
      msg += `• Los cofres mantendrán valor\n`;
    } else {
      msg += `🔶 *INFLACIÓN CRÍTICA*\n\n`;
      msg += `💡 *Qué hacer:*\n`;
      msg += `• Guarda dinero en el banco\n`;
      msg += `• Compra cofres y items\n`;
      msg += `• Evita trabajar o jugar casino\n`;
      msg += `• Dona al fondo nacional\n`;
    }

    msg += `\n📊 Usa *!inflacion* para más detalles`;

    return msg;
  }

  // ==========================================
  // 📈 INFO DE ADMIN
  // ==========================================
  async getAdminStatus() {
    const economy = await economyEngine.getEconomy();

    let msg = `👑 *ESTADO DEL SISTEMA*\n\n`;
    msg += `💰 *Economía:*\n`;
    msg += `• Money Supply: $${economy.moneySupply.toLocaleString()}\n`;
    msg += `• Fondo Nacional: $${economy.nationalFund.toLocaleString()}\n`;
    msg += `• Inflación: ${economy.inflationRate.toFixed(2)}%\n`;
    msg += `• Impuestos Base: ${economy.taxRate}%\n`;
    msg += `• Impuestos Efectivos: ${economy.getEffectiveTaxRate()}%\n`;
    msg += `• Actividad: $${economy.economicActivity.toLocaleString()}\n\n`;

    msg += `👥 *Usuarios:*\n`;
    msg += `• Total: ${economy.totalUsers}\n\n`;

    msg += `💣 *Modo Recesión:*\n`;
    msg += `• Activo: ${economy.recessionMode.active ? '🔴 SÍ' : '🟢 NO'}\n`;
    if (economy.recessionMode.active) {
      msg += `• Severidad: ${economy.recessionMode.severity.toFixed(1)}%\n`;
      msg += `• Quema automática: ${economy.inflationControl.fundBurnRate.toFixed(2)}%\n`;
      msg += `• Ajuste impuestos: ${economy.recessionMode.autoAdjustTax ? '✅' : '❌'}\n`;
    }
    msg += `\n`;

    msg += `🚨 *Control de Inflación:*\n`;
    msg += `• Modo Crítico: ${economy.inflationControl.criticalMode ? '🔴 SÍ' : '🟢 NO'}\n`;
    msg += `• Alertas: ${economy.inflationControl.alertCount || 0}\n`;
    msg += `• Última alerta: ${economy.inflationControl.lastAlert ? new Date(economy.inflationControl.lastAlert).toLocaleString() : 'Nunca'}\n\n`;

    msg += `🎯 *Evento:*\n`;
    msg += `• Activo: ${economy.activeEvent?.isActive ? '✅' : '❌'}\n`;
    if (economy.activeEvent?.isActive) {
      msg += `• Tipo: ${economy.activeEvent.type}\n`;
      msg += `• Participantes: ${economy.activeEvent.participants.length}\n`;
    }

    msg += `\n📅 Último colapso: ${economy.lastCollapseDate ? new Date(economy.lastCollapseDate).toLocaleString() : 'Nunca'}`;

    return { success: true, message: msg };
  }
}

export default new InflationSystem();
