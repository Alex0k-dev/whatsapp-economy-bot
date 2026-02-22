import economyEngine from '../economy/economyEngine.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';
import User from '../models/userModel.js';

class ElectionEngine {
  // Iniciar elección
  async startElection(adminId, durationMinutes, adminList) {
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) {
      return { success: false, message: adminCheck.error };
    }

    const durationValidation = validators.isInRange(durationMinutes, 1, 1440, 'duración');
    if (!durationValidation.valid) {
      return { success: false, message: durationValidation.error };
    }

    const economy = await economyEngine.getEconomy();

    if (economy.activeElection.isActive) {
      return {
        success: false,
        message: '❌ Ya hay una elección activa. Ciérrala primero con !cerrar_eleccion'
      };
    }

    const endDate = new Date();
    endDate.setMinutes(endDate.getMinutes() + durationValidation.value);

    economy.activeElection.isActive = true;
    economy.activeElection.startDate = new Date();
    economy.activeElection.endDate = endDate;
    economy.activeElection.candidates = [];

    // Resetear candidaturas y votos de todos los usuarios
    await User.updateMany({}, {
      'political.isCandidate': false,
      'political.votes': 0
    });

    await economy.save();
    economyEngine.invalidateCache();

    logger.election('ELECTION_STARTED', {
      adminId,
      duration: durationValidation.value,
      endDate
    });

    const message = `🗳️ *ELECCIÓN INICIADA*\n\n` +
                   `📅 Inicio: ${economy.activeElection.startDate.toLocaleTimeString()}\n` +
                   `⏰ Duración: ${durationValidation.value} minutos\n` +
                   `🏁 Fin: ${endDate.toLocaleTimeString()}\n\n` +
                   `💎 Solo usuarios SUPER VIP pueden postularse\n` +
                   `📝 Postularse: !postularme\n` +
                   `🗳️ Votar: !votar @usuario`;

    return { success: true, message, economy };
  }

  // Cerrar elección
  async closeElection(adminId, adminList) {
    const adminCheck = validators.isAdmin(adminId, adminList);
    if (!adminCheck.valid) {
      return { success: false, message: adminCheck.error };
    }

    const economy = await economyEngine.getEconomy();

    if (!economy.activeElection.isActive) {
      return {
        success: false,
        message: '❌ No hay ninguna elección activa'
      };
    }

    // Obtener candidatos
    const candidates = await User.find({ 'political.isCandidate': true })
      .sort({ 'political.votes': -1 });

    if (candidates.length === 0) {
      economy.activeElection.isActive = false;
      await economy.save();
      economyEngine.invalidateCache();
      return {
        success: false,
        message: '❌ No hubo candidatos en esta elección'
      };
    }

    // Determinar ganador
    const winner = candidates[0];

    // Resetear vicepresidente anterior
    await User.updateMany(
      { 'political.role': 'vicepresident' },
      { 'political.role': 'citizen' }
    );

    // Asignar nuevo vicepresidente
    winner.political.role = 'vicepresident';
    await winner.save();

    // Cerrar elección
    economy.activeElection.isActive = false;
    economy.addHistory('ELECTION_COMPLETED', {
      winner: winner.whatsappId,
      votes: winner.political.votes,
      totalCandidates: candidates.length
    });

    // Resetear todos los candidatos y votos
    await User.updateMany({}, {
      'political.isCandidate': false,
      'political.votes': 0
    });

    await economy.save();
    economyEngine.invalidateCache();

    logger.election('ELECTION_CLOSED', {
      winner: winner.whatsappId,
      votes: winner.political.votes,
      totalCandidates: candidates.length
    });

    let message = `🏆 *ELECCIÓN FINALIZADA*\n\n`;
    message += `👑 Vicepresidente electo: ${winner.whatsappId.split('@')[0]}\n`;
    message += `🗳️ Votos obtenidos: ${winner.political.votes}\n\n`;
    message += `📊 *Top 3 Candidatos:*\n`;

    candidates.slice(0, 3).forEach((candidate, index) => {
      const medals = ['🥇', '🥈', '🥉'];
      message += `${medals[index]} ${candidate.whatsappId.split('@')[0]}: ${candidate.political.votes} votos\n`;
    });

    return { success: true, message, winner, candidates };
  }

  // Postularse como candidato
  async registerCandidate(whatsappId) {
    const user = await economyEngine.getUser(whatsappId);
    const economy = await economyEngine.getEconomy();

    // Validaciones
    if (!economy.activeElection.isActive) {
      return {
        success: false,
        message: '❌ No hay ninguna elección activa'
      };
    }

    const vipCheck = validators.hasVipStatus(user, 'supervip');
    if (!vipCheck.valid) {
      logger.security('UNAUTHORIZED_CANDIDACY', whatsappId, {
        vipStatus: user.vipStatus
      });
      return {
        success: false,
        message: '❌ Solo usuarios SUPER VIP pueden postularse a vicepresidente'
      };
    }

    const banCheck = validators.isNotBanned(user);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    if (user.political.isCandidate) {
      return {
        success: false,
        message: '✅ Ya estás registrado como candidato'
      };
    }

    // Registrar candidato
    user.political.isCandidate = true;
    user.political.votes = 0;
    await user.save();

    // Agregar a lista de candidatos
    if (!economy.activeElection.candidates.includes(whatsappId)) {
      economy.activeElection.candidates.push(whatsappId);
      await economy.save();
      economyEngine.invalidateCache();
    }

    logger.election('CANDIDATE_REGISTERED', { whatsappId });

    const timeLeft = Math.floor((economy.activeElection.endDate - new Date()) / 60000);

    const message = `✅ *Candidatura Registrada*\n\n` +
                   `🎖️ Ahora eres candidato a Vicepresidente\n` +
                   `⏰ Tiempo restante: ${timeLeft} minutos\n` +
                   `🗳️ ¡Que otros voten por ti con !votar @tu_usuario!`;

    return { success: true, message, user };
  }

  // Votar por un candidato
  async vote(voterId, candidateId) {
    const voter = await economyEngine.getUser(voterId);
    const economy = await economyEngine.getEconomy();

    // Validaciones
    if (!economy.activeElection.isActive) {
      return {
        success: false,
        message: '❌ No hay ninguna elección activa'
      };
    }

    const selfCheck = validators.preventSelfAction(voterId, candidateId, 'votar por');
    if (!selfCheck.valid) {
      return { success: false, message: selfCheck.error };
    }

    const banCheck = validators.isNotBanned(voter);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    // Verificar que el candidato existe y está registrado
    const candidate = await User.findOne({ whatsappId: candidateId });
    if (!candidate) {
      return {
        success: false,
        message: '❌ El usuario mencionado no existe'
      };
    }

    if (!candidate.political.isCandidate) {
      return {
        success: false,
        message: '❌ El usuario mencionado no es candidato'
      };
    }

    // Registrar voto
    candidate.political.votes += 1;
    await candidate.save();

    logger.election('VOTE_CAST', {
      voter: voterId,
      candidate: candidateId,
      newVotes: candidate.political.votes
    });

    const message = `✅ *Voto Registrado*\n\n` +
                   `🗳️ Votaste por: ${candidateId.split('@')[0]}\n` +
                   `📊 Votos actuales: ${candidate.political.votes}`;

    return { success: true, message, candidate };
  }

  // Ver candidatos
  async viewCandidates() {
    const economy = await economyEngine.getEconomy();

    if (!economy.activeElection.isActive) {
      return {
        success: false,
        message: '❌ No hay ninguna elección activa'
      };
    }

    const candidates = await User.find({ 'political.isCandidate': true })
      .sort({ 'political.votes': -1 });

    if (candidates.length === 0) {
      return {
        success: true,
        message: '📋 No hay candidatos registrados aún\n\n💎 Solo SUPER VIP pueden postularse con !postularme'
      };
    }

    const timeLeft = Math.floor((economy.activeElection.endDate - new Date()) / 60000);

    let message = `📋 *CANDIDATOS A VICEPRESIDENTE*\n\n`;
    message += `⏰ Tiempo restante: ${timeLeft} minutos\n\n`;

    candidates.forEach((candidate, index) => {
      message += `${index + 1}. ${candidate.whatsappId.split('@')[0]}\n`;
      message += `   🗳️ Votos: ${candidate.political.votes}\n`;
      message += `   💎 VIP: ${candidate.vipStatus}\n\n`;
    });

    message += `💡 Vota con: !votar @usuario`;

    return { success: true, message, candidates };
  }

  // Ver resultados
  async viewResults() {
    const economy = await economyEngine.getEconomy();
    
    const currentVP = await User.findOne({ 'political.role': 'vicepresident' });

    let message = `🏛️ *SISTEMA POLÍTICO*\n\n`;

    if (currentVP) {
      message += `👑 *Vicepresidente Actual:*\n`;
      message += `${currentVP.whatsappId.split('@')[0]}\n\n`;
    } else {
      message += `👑 Vicepresidente: Ninguno\n\n`;
    }

    if (economy.activeElection.isActive) {
      const candidates = await User.find({ 'political.isCandidate': true })
        .sort({ 'political.votes': -1 });
      
      const timeLeft = Math.floor((economy.activeElection.endDate - new Date()) / 60000);
      
      message += `🗳️ *Elección Activa*\n`;
      message += `⏰ Tiempo restante: ${timeLeft} minutos\n`;
      message += `📊 Candidatos: ${candidates.length}\n\n`;
      
      if (candidates.length > 0) {
        message += `*Top 3:*\n`;
        candidates.slice(0, 3).forEach((c, i) => {
          message += `${i + 1}. ${c.whatsappId.split('@')[0]}: ${c.political.votes} votos\n`;
        });
      }
    } else {
      message += `No hay elección activa`;
    }

    return { success: true, message };
  }
}

export default new ElectionEngine();
