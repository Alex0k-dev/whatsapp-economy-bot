// Probabilidades exactas para cada tipo de cofre

export const CHEST_PRICES = {
  bronce: 5000,
  plata: 15000,
  oro: 50000,
  mitico: 150000,
  presidencial: 500000,
  guerra: 100000,
  crisis: 75000
};

export const CHEST_PROBABILITIES = {
  bronce: {
    // Cofre básico
    rewards: [
      { type: 'money', min: 1000, max: 5000, probability: 0.70 }, // 70%
      { type: 'experience', min: 50, max: 150, probability: 0.20 }, // 20%
      { type: 'item', item: 'boost', amount: 1, probability: 0.08 }, // 8%
      { type: 'chest', chest: 'plata', amount: 1, probability: 0.02 } // 2%
    ]
  },
  
  plata: {
    // Cofre intermedio
    rewards: [
      { type: 'money', min: 5000, max: 20000, probability: 0.60 }, // 60%
      { type: 'experience', min: 150, max: 400, probability: 0.15 }, // 15%
      { type: 'item', item: 'boost', amount: 2, probability: 0.10 }, // 10%
      { type: 'item', item: 'multiplicador', amount: 1, probability: 0.08 }, // 8%
      { type: 'item', item: 'proteccion', amount: 1, probability: 0.05 }, // 5%
      { type: 'chest', chest: 'oro', amount: 1, probability: 0.02 } // 2%
    ]
  },
  
  oro: {
    // Cofre avanzado
    rewards: [
      { type: 'money', min: 20000, max: 100000, probability: 0.50 }, // 50%
      { type: 'experience', min: 400, max: 1000, probability: 0.15 }, // 15%
      { type: 'item', item: 'multiplicador', amount: 2, probability: 0.12 }, // 12%
      { type: 'item', item: 'proteccion', amount: 2, probability: 0.10 }, // 10%
      { type: 'item', item: 'boost', amount: 3, probability: 0.08 }, // 8%
      { type: 'chest', chest: 'mitico', amount: 1, probability: 0.03 }, // 3%
      { type: 'vip', duration: 7, probability: 0.02 } // 2% - 7 días VIP
    ]
  },
  
  mitico: {
    // Cofre legendario
    rewards: [
      { type: 'money', min: 100000, max: 500000, probability: 0.40 }, // 40%
      { type: 'experience', min: 1000, max: 3000, probability: 0.15 }, // 15%
      { type: 'item', item: 'multiplicador', amount: 5, probability: 0.15 }, // 15%
      { type: 'item', item: 'proteccion', amount: 5, probability: 0.12 }, // 12%
      { type: 'item', item: 'antiReset', amount: 1, probability: 0.10 }, // 10%
      { type: 'vip', duration: 30, probability: 0.05 }, // 5% - 30 días VIP
      { type: 'supervip', duration: 7, probability: 0.02 }, // 2% - 7 días SUPER VIP
      { type: 'chest', chest: 'presidencial', amount: 1, probability: 0.01 } // 1%
    ]
  },
  
  presidencial: {
    // Cofre supremo
    rewards: [
      { type: 'money', min: 500000, max: 2000000, probability: 0.35 }, // 35%
      { type: 'experience', min: 3000, max: 10000, probability: 0.15 }, // 15%
      { type: 'item', item: 'antiReset', amount: 3, probability: 0.20 }, // 20%
      { type: 'item', item: 'multiplicador', amount: 10, probability: 0.12 }, // 12%
      { type: 'vip', duration: 90, probability: 0.08 }, // 8% - 90 días VIP
      { type: 'supervip', duration: 30, probability: 0.07 }, // 7% - 30 días SUPER VIP
      { type: 'level_boost', levels: 5, probability: 0.03 } // 3% - 5 niveles
    ]
  },
  
  guerra: {
    // Cofre de evento de guerra
    rewards: [
      { type: 'money', min: 50000, max: 200000, probability: 0.45 }, // 45%
      { type: 'experience', min: 500, max: 2000, probability: 0.20 }, // 20%
      { type: 'item', item: 'proteccion', amount: 3, probability: 0.15 }, // 15%
      { type: 'item', item: 'boost', amount: 5, probability: 0.10 }, // 10%
      { type: 'item', item: 'antiReset', amount: 1, probability: 0.07 }, // 7%
      { type: 'chest', chest: 'mitico', amount: 1, probability: 0.03 } // 3%
    ]
  },
  
  crisis: {
    // Cofre especial (puede dar negativo)
    rewards: [
      { type: 'money', min: -50000, max: 300000, probability: 0.50 }, // 50% - puede perder dinero
      { type: 'experience', min: -200, max: 1500, probability: 0.20 }, // 20%
      { type: 'item', item: 'antiReset', amount: 2, probability: 0.15 }, // 15%
      { type: 'reset', partial: true, probability: 0.10 }, // 10% - reset parcial
      { type: 'chest', chest: 'presidencial', amount: 1, probability: 0.03 }, // 3%
      { type: 'supervip', duration: 60, probability: 0.02 } // 2% - 60 días SUPER VIP
    ]
  }
};

export function selectReward(chestType) {
  const probabilities = CHEST_PROBABILITIES[chestType];
  if (!probabilities) {
    throw new Error(`Tipo de cofre desconocido: ${chestType}`);
  }

  const random = Math.random();
  let cumulative = 0;

  for (const reward of probabilities.rewards) {
    cumulative += reward.probability;
    if (random <= cumulative) {
      return reward;
    }
  }

  // Fallback al primer reward si algo falla
  return probabilities.rewards[0];
}

export function calculateRewardValue(reward) {
  switch (reward.type) {
    case 'money':
      return Math.floor(Math.random() * (reward.max - reward.min + 1)) + reward.min;
    
    case 'experience':
      return Math.floor(Math.random() * (reward.max - reward.min + 1)) + reward.min;
    
    case 'item':
      return { item: reward.item, amount: reward.amount };
    
    case 'chest':
      return { chest: reward.chest, amount: reward.amount };
    
    case 'vip':
      return { type: 'vip', duration: reward.duration };
    
    case 'supervip':
      return { type: 'supervip', duration: reward.duration };
    
    case 'level_boost':
      return { levels: reward.levels };
    
    case 'reset':
      return { partial: reward.partial };
    
    default:
      return null;
  }
}
