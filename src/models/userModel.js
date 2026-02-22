import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  whatsappId: { type: String, required: true, unique: true },
  
  // 🔥 NUEVO: Nombre del perfil de WhatsApp
  nombre: { type: String, default: '' },
  
  balance: { type: Number, default: 1000 },
  level: { type: Number, default: 1 },
  experience: { type: Number, default: 0 },
  vipStatus: { type: String, enum: ['none', 'vip', 'supervip'], default: 'none' },
  vipExpiry: Date,
  
  bank: {
    balance: { type: Number, default: 0 },
    loan: { type: Number, default: 0 },
    loanDate: Date,
    lastInterest: Date
  },
  
  inventory: {
    cofres: {
      bronce: { type: Number, default: 0 },
      plata: { type: Number, default: 0 },
      oro: { type: Number, default: 0 },
      mitico: { type: Number, default: 0 },
      presidencial: { type: Number, default: 0 },
      guerra: { type: Number, default: 0 },
      crisis: { type: Number, default: 0 }
    },
    items: {
      boost: { type: Number, default: 0 },
      multiplicador: { type: Number, default: 0 },
      proteccion: { type: Number, default: 0 },
      antiReset: { type: Number, default: 0 }
    }
  },
  
  cooldowns: { work: Date, rob: Date },
  
  stats: {
    totalEarned: { type: Number, default: 0 },
    workCount: { type: Number, default: 0 },
    casinoWins: { type: Number, default: 0 },
    casinoLosses: { type: Number, default: 0 }
  },
  
  political: {
    role: { type: String, enum: ['citizen', 'vicepresident'], default: 'citizen' },
    isCandidate: { type: Boolean, default: false },
    votes: { type: Number, default: 0 }
  },
  
  events: {
    participating: { type: Boolean, default: false },
    currentEvent: String,
    eventScore: { type: Number, default: 0 }
  },
  
  penalties: {
    banned: { type: Boolean, default: false },
    resetCount: { type: Number, default: 0 },
    lastReset: Date
  },
  
  lastActive: Date,
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('User', userSchema);
