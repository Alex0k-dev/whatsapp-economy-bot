import economyEngine from '../economy/economyEngine.js';
import validators from '../utils/validators.js';
import logger from '../utils/logger.js';
import User from '../models/userModel.js';

class GuerraSystem {
  constructor() {
    this.activeWar = null;
    this.teams = { red: [], blue: [] };
  }

  // Iniciar guerra
  async startWar(duration = 10) {
    if (this.activeWar) {
      return {
        success: false,
        message: '❌ Ya hay una guerra activa'
      };
    }

    this.activeWar = {
      startTime: Date.now(),
      duration: duration * 60 * 1000, // minutos a milisegundos
      teams: { red: [], blue: [] },
      scores: { red: 0, blue: 0 }
    };

    logger.info('WAR', 'Guerra iniciada', { duration });

    const message = `⚔️ *GUERRA INICIADA*\n\n` +
                   `⏰ Duración: ${duration} minutos\n` +
                   `🔴 Equipo Rojo vs 🔵 Equipo Azul\n\n` +
                   `📝 Únete con: !guerra`;

    return { success: true, message };
  }

  // Unirse a guerra
  async joinWar(whatsappId) {
    if (!this.activeWar) {
      return {
        success: false,
        message: '❌ No hay ninguna guerra activa'
      };
    }

    const user = await economyEngine.getUser(whatsappId);
    const banCheck = validators.isNotBanned(user);
    if (!banCheck.valid) {
      return { success: false, message: banCheck.error };
    }

    // Verificar si ya está en un equipo
    const inRed = this.activeWar.teams.red.includes(whatsappId);
    const inBlue = this.activeWar.teams.blue.includes(whatsappId);

    if (inRed || inBlue) {
      const team = inRed ? 'Rojo' : 'Azul';
      return {
        success: false,
        message: `✅ Ya estás en el equipo ${team}`
      };
    }

    // Asignar al equipo con menos miembros
    const redCount = this.activeWar.teams.red.length;
    const blueCount = this.activeWar.teams.blue.length;

    let assignedTeam;
    if (redCount <= blueCount) {
      this.activeWar.teams.red.push(whatsappId);
      assignedTeam = 'red';
    } else {
      this.activeWar.teams.blue.push(whatsappId);
      assignedTeam = 'blue';
    }

    logger.info('WAR', 'Jugador unido', { whatsappId, team: assignedTeam });

    const teamEmoji = assignedTeam === 'red' ? '🔴' : '🔵';
    const teamName = assignedTeam === 'red' ? 'Rojo' : 'Azul';

    const message = `✅ *Te uniste a la guerra*\n\n` +
                   `${teamEmoji} Equipo: ${teamName}\n` +
                   `👥 Miembros: ${this.activeWar.teams[assignedTeam].length}\n\n` +
                   `💡 Gana puntos trabajando, robando y en el casino`;

    return { success: true, message, team: assignedTeam };
  }

  // Finalizar guerra
  async endWar() {
    if (!this.activeWar) {
      return {
        success: false,
        message: '❌ No hay ninguna guerra activa'
      };
    }

    const winner = this.activeWar.scores.red > this.activeWar.scores.blue ? 'red' : 'blue';
    const winnerName = winner === 'red' ? 'Rojo' : 'Azul';
    const winnerEmoji = winner === 'red' ? '🔴' : '🔵';

    // Recompensar equipo ganador
    const reward = 5000;
    for (const memberId of this.activeWar.teams[winner]) {
      const user = await User.findOne({ whatsappId: memberId });
      if (user) {
        user.balance += reward;
        await user.save();
      }
    }

    const economy = await economyEngine.getEconomy();
    economy.moneySupply += reward * this.activeWar.teams[winner].length;
    await economy.save();
    economyEngine.invalidateCache();

    logger.info('WAR', 'Guerra finalizada', {
      winner,
      redScore: this.activeWar.scores.red,
      blueScore: this.activeWar.scores.blue
    });

    let message = `🏆 *GUERRA FINALIZADA*\n\n`;
    message += `${winnerEmoji} Ganador: Equipo ${winnerName}\n\n`;
    message += `📊 *Puntajes Finales:*\n`;
    message += `🔴 Rojo: ${this.activeWar.scores.red} pts (${this.activeWar.teams.red.length} miembros)\n`;
    message += `🔵 Azul: ${this.activeWar.scores.blue} pts (${this.activeWar.teams.blue.length} miembros)\n\n`;
    message += `💰 Recompensa: $${reward.toLocaleString()} por miembro ganador`;

    this.activeWar = null;

    return { success: true, message, winner };
  }

  // Agregar puntos al equipo
  async addTeamScore(whatsappId, points) {
    if (!this.activeWar) return;

    const inRed = this.activeWar.teams.red.includes(whatsappId);
    const inBlue = this.activeWar.teams.blue.includes(whatsappId);

    if (inRed) {
      this.activeWar.scores.red += points;
    } else if (inBlue) {
      this.activeWar.scores.blue += points;
    }
  }

  // Ver estado de guerra
  async getWarStatus() {
    if (!this.activeWar) {
      return {
        success: true,
        message: '📋 No hay ninguna guerra activa\n\n💡 Los participantes pueden ganar puntos para su equipo'
      };
    }

    const timeLeft = Math.floor((this.activeWar.duration - (Date.now() - this.activeWar.startTime)) / 60000);

    let message = `⚔️ *GUERRA ACTIVA*\n\n`;
    message += `⏰ Tiempo restante: ${timeLeft} minutos\n\n`;
    message += `📊 *Puntajes:*\n`;
    message += `🔴 Rojo: ${this.activeWar.scores.red} pts (${this.activeWar.teams.red.length} miembros)\n`;
    message += `🔵 Azul: ${this.activeWar.scores.blue} pts (${this.activeWar.teams.blue.length} miembros)\n\n`;
    message += `📝 Únete con: !guerra`;

    return { success: true, message, war: this.activeWar };
  }

  // Auto-finalizar guerra cuando expira el tiempo
  checkWarExpiration() {
    if (!this.activeWar) return;

    const timeElapsed = Date.now() - this.activeWar.startTime;
    if (timeElapsed >= this.activeWar.duration) {
      this.endWar();
    }
  }
}

export default new GuerraSystem();
