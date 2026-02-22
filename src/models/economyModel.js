import mongoose from 'mongoose';

const economySchema = new mongoose.Schema({
  isGlobal: {
    type: Boolean,
    default: true,
    unique: true
  },

  // ===== MÉTRICAS ECONÓMICAS =====
  moneySupply: {
    type: Number,
    default: 0,
    min: 0
  },

  nationalFund: {
    type: Number,
    default: 0,
    min: 0
  },

  economicActivity: {
    type: Number,
    default: 0
  },

  inflationRate: {
    type: Number,
    default: 0,
    min: 0
  },

  taxRate: {
    type: Number,
    default: 10,
    min: 0,
    max: 90
  },

  // ===== ESTADO DEL SISTEMA =====
  totalUsers: {
    type: Number,
    default: 0
  },

  isCollapsed: {
    type: Boolean,
    default: false
  },

  lastCollapseDate: {
    type: Date,
    default: null
  },

  // ===== MODO RECESIÓN =====
  recessionMode: {
    active: { type: Boolean, default: false },
    startedAt: { type: Date, default: null },
    severity: { type: Number, default: 0 }, // 0-100
    autoAdjustTax: { type: Boolean, default: false }
  },

  // ===== EVENTO ACTIVO (CORREGIDO) =====
  activeEvent: {
    isActive: { type: Boolean, default: false },
    type: { type: String, default: '' },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    duration: { type: Number, default: 0 },
    participants: { type: [String], default: [] },

    leaderboard: {
      dinero: { type: Map, of: Number, default: {} },
      xp: { type: Map, of: Number, default: {} },
      boost: { type: Map, of: Number, default: {} }
    }
  },

  // ===== ELECCIÓN ACTIVA =====
  activeElection: {
    isActive: { type: Boolean, default: false },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    candidates: { type: [String], default: [] },
    votes: { type: Map, of: Number, default: {} }
  },

  // ===== PRESIDENTE ACTUAL =====
  currentPresident: {
    whatsappId: { type: String, default: null },
    electedAt: { type: Date, default: null },
    term: { type: Number, default: 0 }
  },

  // ===== HISTORIAL =====
  history: [{
    event: String,
    data: mongoose.Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now }
  }],

  // ===== CONTROL DE INFLACIÓN =====
  inflationControl: {
    lastAlert: { type: Date, default: null },
    alertCount: { type: Number, default: 0 },
    criticalMode: { type: Boolean, default: false },
    lastCheck: { type: Date, default: Date.now },
    fundBurnRate: { type: Number, default: 0 } // % del fondo a quemar
  }

}, {
  timestamps: true
});

// ===== MÉTODOS =====
economySchema.methods.addHistory = function(event, data) {
  this.history.push({ event, data, timestamp: new Date() });
  if (this.history.length > 100) {
    this.history = this.history.slice(-100);
  }
};

economySchema.methods.calculateInflation = function() {
  const baseSupply = 50000000;  // BASE AUMENTADA A $50M
  const excessSupply = Math.max(0, this.moneySupply - baseSupply);
  this.inflationRate = (excessSupply / baseSupply) * 100;
  
  // Modo crítico
  if (this.inflationRate >= 50) {
    this.inflationControl.criticalMode = true;
  } else if (this.inflationRate < 30) {
    this.inflationControl.criticalMode = false;
  }

  // Activar recesión automática si inflación > 60%
  if (this.inflationRate >= 60 && !this.recessionMode.active) {
    this.recessionMode.active = true;
    this.recessionMode.startedAt = new Date();
    this.recessionMode.severity = Math.min(100, (this.inflationRate - 60) * 2.5);
    this.recessionMode.autoAdjustTax = true;
  }

  // Desactivar recesión si inflación < 40%
  if (this.inflationRate < 40 && this.recessionMode.active) {
    this.recessionMode.active = false;
    this.recessionMode.severity = 0;
    this.recessionMode.autoAdjustTax = false;
  }
};

economySchema.methods.resetEvent = function() {
  this.activeEvent = {
    isActive: false,
    type: '',
    startDate: null,
    endDate: null,
    duration: 0,
    participants: [],
    leaderboard: { dinero: {}, xp: {}, boost: {} }
  };
};

// Devaluación dinámica de premios
economySchema.methods.applyInflationToAmount = function(amount) {
  if (this.inflationRate <= 10) return amount;
  
  // Reducir premios según inflación
  const reductionFactor = 1 - (this.inflationRate / 200); // Máx 50% reducción
  return Math.floor(amount * Math.max(0.5, reductionFactor));
};

// Calcular impuesto dinámico por recesión
economySchema.methods.getEffectiveTaxRate = function() {
  if (!this.recessionMode.active) return this.taxRate;
  
  // Aumentar impuestos en recesión (hasta +30%)
  const extraTax = (this.recessionMode.severity / 100) * 30;
  return Math.min(90, this.taxRate + extraTax);
};

const Economy = mongoose.model('Economy', economySchema);

export default Economy;
