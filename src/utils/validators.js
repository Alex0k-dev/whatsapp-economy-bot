import logger from './logger.js';

class Validators {
  // Validar número positivo
  isPositiveNumber(value, fieldName = 'valor') {
    const num = Number(value);
    if (isNaN(num) || num <= 0) {
      return { valid: false, error: `${fieldName} debe ser un número positivo` };
    }
    return { valid: true, value: num };
  }

  // Validar rango
  isInRange(value, min, max, fieldName = 'valor') {
    const num = Number(value);
    if (isNaN(num)) {
      return { valid: false, error: `${fieldName} debe ser un número` };
    }
    if (num < min || num > max) {
      return { valid: false, error: `${fieldName} debe estar entre ${min} y ${max}` };
    }
    return { valid: true, value: num };
  }

  // Validar balance suficiente
  hasSufficientBalance(user, amount, fieldName = 'balance') {
    const num = Number(amount);
    if (isNaN(num) || num <= 0) {
      return { valid: false, error: 'Cantidad inválida' };
    }
    if (user.balance < num) {
      return { valid: false, error: `No tienes suficiente dinero. Tienes: $${user.balance.toLocaleString()}` };
    }
    return { valid: true, value: num };
  }

  // Validar cooldown
  checkCooldown(lastTime, cooldownMinutes, actionName) {
    if (!lastTime) return { ready: true };
    
    const now = Date.now();
    const timePassed = now - lastTime.getTime();
    const cooldownMs = cooldownMinutes * 60 * 1000;
    
    if (timePassed < cooldownMs) {
      const timeLeft = cooldownMs - timePassed;
      const minutesLeft = Math.ceil(timeLeft / 60000);
      return {
        ready: false,
        error: `Debes esperar ${minutesLeft} minuto(s) para usar ${actionName} nuevamente`
      };
    }
    
    return { ready: true };
  }

  // Validar nivel mínimo
  hasMinLevel(user, minLevel, actionName) {
    if (user.level < minLevel) {
      return {
        valid: false,
        error: `Necesitas nivel ${minLevel} para ${actionName}. Tu nivel actual: ${user.level}`
      };
    }
    return { valid: true };
  }

  // Validar VIP
  hasVipStatus(user, requiredStatus = 'vip') {
    if (user.vipStatus === 'none') {
      return { valid: false, error: 'Necesitas ser VIP para usar este comando' };
    }
    
    if (requiredStatus === 'supervip' && user.vipStatus !== 'supervip') {
      return { valid: false, error: 'Necesitas ser SUPER VIP para usar este comando' };
    }
    
    // Verificar expiración
    if (user.vipExpiry && new Date() > user.vipExpiry) {
      return { valid: false, error: 'Tu membresía VIP ha expirado' };
    }
    
    return { valid: true };
  }

  // Validar mención de WhatsApp
  extractMention(message) {
    const mentionRegex = /@(\d+)/;
    const match = message.match(mentionRegex);
    
    if (!match) {
      return { valid: false, error: 'Debes mencionar a un usuario (@usuario)' };
    }
    
    return { valid: true, userId: match[1] + '@s.whatsapp.net' };
  }

  // Validar no auto-acción
  preventSelfAction(userId, targetId, action) {
    if (userId === targetId) {
      return { valid: false, error: `No puedes ${action} a ti mismo` };
    }
    return { valid: true };
  }

  // Validar permisos de admin
  isAdmin(userId, adminList) {
    if (!adminList.includes(userId)) {
      logger.security('UNAUTHORIZED_ADMIN_ATTEMPT', userId, { action: 'admin_command' });
      return { valid: false, error: '❌ No tienes permisos de administrador' };
    }
    return { valid: true };
  }

  // Validar no está baneado
  isNotBanned(user) {
    if (user.penalties.banned) {
      return { valid: false, error: '❌ Estás baneado del bot' };
    }
    return { valid: true };
  }

  // Validar tipo de cofre
  isValidChestType(type) {
    const validTypes = ['bronce', 'plata', 'oro', 'mitico', 'presidencial', 'guerra', 'crisis'];
    if (!validTypes.includes(type.toLowerCase())) {
      return {
        valid: false,
        error: `Tipo de cofre inválido. Tipos disponibles: ${validTypes.join(', ')}`
      };
    }
    return { valid: true, type: type.toLowerCase() };
  }

  // Validar tipo de evento
  isValidEventType(type) {
    const validTypes = ['guerra', 'casino', 'economia', 'supervivencia', 'loteria', 'ranking'];
    if (!validTypes.includes(type.toLowerCase())) {
      return {
        valid: false,
        error: `Tipo de evento inválido. Tipos disponibles: ${validTypes.join(', ')}`
      };
    }
    return { valid: true, type: type.toLowerCase() };
  }

  // Validar tipo de recompensa
  isValidRewardType(type) {
    const validTypes = ['dinero', 'cofre_mitico', 'cofre_oro', 'vip', 'supervip', 'proteccion', 'boost', 'multiplicador'];
    if (!validTypes.includes(type.toLowerCase())) {
      return {
        valid: false,
        error: `Tipo de recompensa inválido. Tipos disponibles: ${validTypes.join(', ')}`
      };
    }
    return { valid: true, type: type.toLowerCase() };
  }

  // Sanitizar input
  sanitizeInput(input) {
    if (typeof input !== 'string') return input;
    return input.trim().replace(/[<>]/g, '');
  }

  // Validar cantidad para transacción
  validateTransactionAmount(amount, min, max, balance = Infinity) {
    const validation = this.isInRange(amount, min, max, 'cantidad');
    if (!validation.valid) return validation;
    
    if (validation.value > balance) {
      return { valid: false, error: `No tienes suficiente dinero. Balance: $${balance.toLocaleString()}` };
    }
    
    return validation;
  }
}

export default new Validators();
