import mongoose from 'mongoose';

const economyLogSchema = new mongoose.Schema({
  action: {
    type: String,
    required: true
  },
  user: {
    type: String,
    default: 'Sistema'
  },
  amount: {
    type: Number,
    default: 0
  },
  reason: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

economyLogSchema.index({ createdAt: -1 });

export default mongoose.model('EconomyLog', economyLogSchema);
