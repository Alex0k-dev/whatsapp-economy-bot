import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import mongoose from 'mongoose';
import fs from 'fs';

// IMPORTS DEL BOT
import economyEngine from './economy/economyEngine.js';
import inflationSystem from './economy/inflationSystem.js';
import bankSystem from './economy/bankSystem.js';
import taxSystem from './economy/taxSystem.js';
import chestEngine from './cofres/chestEngine.js';

// Casino clásico
import slotsGame from './casino/slots.js';
import ruletaGame from './casino/ruleta.js';
import blackjackGame from './casino/blackjack.js';
import dadosGame from './casino/dados.js';
import pokerGame from './casino/poker.js';

// Casino nuevo
import newCasinoGames from './casino/newCasinoGames.js';

// Política y eventos
import electionEngine from './politics/electionEngine.js';
import eventEngine from './events/eventEngine.js';
import eventGames from './events/eventGames.js';

// Multijugador
import dueloSystem from './multiplayer/duelo.js';
import guerraSystem from './multiplayer/guerra.js';

// Utils
import logger from './utils/logger.js';
import User from './models/userModel.js';

// ========================
// CONFIGURACIÓN
// ========================

const MONGO_URI = 'mongodb://localhost:27017/whatsapp-bot';
const USE_MONGODB = true;

const ADMIN_LIST = [
  '523332297508@s.whatsapp.net',
  '176909887471623@lid',
];

const PREFIX = '!';
const GROUPS_FILE = './grupos_permitidos.json';

// Cargar grupos permitidos
let ALLOWED_GROUPS = [];
if (fs.existsSync(GROUPS_FILE)) {
  ALLOWED_GROUPS = JSON.parse(fs.readFileSync(GROUPS_FILE, 'utf8'));
} else {
  fs.writeFileSync(GROUPS_FILE, JSON.stringify([]));
}

function saveGroups() {
  fs.writeFileSync(GROUPS_FILE, JSON.stringify(ALLOWED_GROUPS, null, 2));
}

// ========================
// BASE DE DATOS
// ========================

async function connectDatabase() {
  if (!USE_MONGODB) {
    console.log('📦 Usando almacenamiento local JSON');
    return;
  }

  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ MongoDB conectado');
  } catch (error) {
    console.error('❌ Error MongoDB:', error.message);
    console.log('💡 Cambia USE_MONGODB a false para usar JSON');
    process.exit(1);
  }
}

// ========================
// HELPER FUNCTIONS
// ========================

function extractMention(message) {
  const mentionRegex = /@(\d+)/;
  const match = message.match(mentionRegex);
  if (match) {
    return match[1] + '@s.whatsapp.net';
  }
  return null;
}

function getHelpMessage(isAdmin) {
  let help = `📖 *MENÚ DE COMANDOS*\n\n`;

  help += `💰 *ECONOMÍA*\n`;
  help += `!saldo | !bal - Ver balance\n`;
  help += `!work - Trabajar (5 min)\n`;
  help += `!robar @user - Robar (20 min)\n`;
  help += `!deposit [cant] - Depositar\n`;
  help += `!retirar [cant] - Retirar\n`;
  help += `!pay [cant] @user - Transferir\n`;
  help += `!donar [cant] - Donar al fondo\n`;
  help += `!einfo - Ver stats/cooldowns\n`;
  help += `!ranking - Top 10\n\n`;

  help += `🏦 *BANCO*\n`;
  help += `!balancebanco - Ver banco\n`;
  help += `!prestamo [cant] - Pedir préstamo\n`;
  help += `!pagarprestamo [cant] - Pagar\n`;
  help += `!infobanco - Info banco\n\n`;

  help += `📦 *COFRES*\n`;
  help += `!cofres - Ver inventario\n`;
  help += `!precios_cofres - Ver precios\n`;
  help += `!comprar_cofre [tipo] - Comprar\n`;
  help += `!abrir_cofre [tipo] - Abrir\n\n`;

  help += `🎰 *CASINO CLÁSICO*\n`;
  help += `!slots [ap] - Tragamonedas\n`;
  help += `!ruleta [ap] [rojo|negro|num]\n`;
  help += `!blackjack [ap] - Blackjack\n`;
  help += `  • !hit - Pedir carta\n`;
  help += `  • !stand - Plantarse\n`;
  help += `!dados [ap] - Dados\n`;
  help += `!poker [ap] - Poker\n\n`;

  help += `🎲 *CASINO NUEVOS*\n`;
  help += `!dado [ap] - 1 vs Bot ($500+)\n`;
  help += `!coinflip [ap] [cara|cruz]\n`;
  help += `!raspa [ap] - Raspa (10/día)\n`;
  help += `!ladder [ap] - Escalera\n`;
  help += `  • !subir - Subir nivel\n`;
  help += `  • !cobrar - Retirar\n`;
  help += `!bet [ap] - Mesa grupal\n`;
  help += `  • !join - Unirse\n`;
  help += `  • !tirar - Lanzar dado\n\n`;

  help += `ℹ️ *INFO*\n`;
  help += `!infobj - Reglas Blackjack\n`;
  help += `!infopoker - Reglas Poker\n\n`;

  help += `🎉 *EVENTOS*\n`;
  help += `!evento - Ver evento activo\n`;
  help += `!participar - Unirse\n\n`;

  help += `⚔️ *MULTIJUGADOR*\n`;
  help += `!duelo @user [ap] - Desafiar\n`;
  help += `!guerra - Guerra grupal\n`;
  help += `!estadoguerra - Ver estado\n\n`;

  help += `🏛️ *POLÍTICA*\n`;
  help += `!postularme - Postularse\n`;
  help += `!votar @user - Votar\n`;
  help += `!candidatos - Ver candidatos\n`;
  help += `!resultados - Ver resultados\n\n`;

  help += `📊 *INFO*\n`;
  help += `!inflacion - Ver inflación\n`;
  help += `!impuestos - Ver impuestos\n`;
  help += `!setnombre [nombre] - Cambiar nombre\n`;

  if (isAdmin) {
    help += `\n\n👑 *ADMIN - GRUPOS*\n`;
    help += `!activargrupo - Activar este grupo\n`;
    help += `!desactivargrupo - Desactivar\n`;
    help += `!grupos - Ver grupos activos\n`;
    help += `!idgrupo - Ver ID del grupo\n\n`;

    help += `👑 *ADMIN - ECONOMÍA*\n`;
    help += `!ajustar_impuesto [%]\n`;
    help += `!retirarfondo [cant] [razón]\n`;
    help += `!dardinero @user [cant]\n`;
    help += `!quitardinero @user [cant]\n`;
    help += `!forzarcolapso\n\n`;

    help += `👑 *ADMIN - EVENTOS*\n`;
    help += `!crearevento [tipo] [min]\n`;
    help += `  Tipos: boost, xp, dinero,\n`;
    help += `         top, supervivencia,\n`;
    help += `         casino, guerra\n`;
    help += `!cerrarevento - Finalizar\n`;
    help += `!ruleta [p1|p2|p3...]\n`;
    help += `  Ej: !ruleta 5000|cofre_oro\n`;
    help += `!recompensar @user [tipo] [cant]\n\n`;

    help += `👑 *ADMIN - JUGADORES*\n`;
    help += `!ban @user\n`;
    help += `!unban @user\n`;
    help += `!darvip @user [días]\n`;
    help += `!darsupervip @user [días]\n\n`;

    help += `👑 *ADMIN - POLÍTICA*\n`;
    help += `!iniciar_eleccion [min]\n`;
    help += `!cerrar_eleccion\n\n`;

    help += `👑 *ADMIN - GUERRA*\n`;
    help += `!iniciarguerra [min]\n`;
    help += `!finalizarguerra\n\n`;

    help += `👑 *ADMIN - SISTEMA*\n`;
    help += `!estadosistema - Ver estado`;
  }

  return help;
}

// ========================
// CONEXIÓN WHATSAPP
// ========================

async function connectToWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
  const { version } = await fetchLatestBaileysVersion();

  console.log('📦 Usando versión WA:', version);

  const sock = makeWASocket({
    auth: state,
    version,
    logger: pino({ level: 'silent' })
  });

  // ========================================
  // SISTEMA DE BIENVENIDA/DESPEDIDA
  // ========================================
  sock.ev.on('group-participants.update', async (update) => {
    try {
      const { id: groupId, participants, action } = update;
      
      if (!ALLOWED_GROUPS.includes(groupId)) return;

      for (const participant of participants) {
        if (action === 'add') {
          const userName = participant.split('@')[0];
          const welcomeMsg = `👋 *¡Bienvenido al grupo!*\n\n` +
                            `Hola @${userName} 😊\n\n` +
                            `🤖 Soy el bot de economía y casino\n` +
                            `💡 Usa *!ayuda* para ver comandos\n` +
                            `💰 Empieza con *!balance* y *!work*\n\n` +
                            `¡Diviértete! 🎉`;
          
          await sock.sendMessage(groupId, { 
            text: welcomeMsg,
            mentions: [participant]
          });
        } else if (action === 'remove') {
          const userName = participant.split('@')[0];
          const byeMsg = `👋 *Hasta luego*\n\n` +
                        `@${userName} salió del grupo\n` +
                        `¡Vuelve pronto! 😢`;
          
          await sock.sendMessage(groupId, {
            text: byeMsg,
            mentions: [participant]
          });
        }
      }
    } catch (error) {
      console.error('Error en bienvenida:', error);
    }
  });

  sock.ev.on('connection.update', async (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr) {
      console.log('\n📱 Escanea este QR:\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('\n✅ Bot conectado');
      console.log(`📱 Grupos activos: ${ALLOWED_GROUPS.length}`);
      console.log('💬 Esperando mensajes...\n');
    }

    if (connection === 'close') {
      const reason = new Boom(lastDisconnect?.error)?.output?.statusCode;
      const shouldReconnect = reason !== DisconnectReason.loggedOut;

      console.log('❌ Conexión cerrada. Reconectar:', shouldReconnect);

      if (shouldReconnect) {
        setTimeout(() => connectToWhatsApp(), 3000);
      }
    }
  });

  sock.ev.on('creds.update', saveCreds);

  // CONTINUARÁ EN LA SIGUIENTE PARTE...
  // ========================================
  // MANEJADOR DE MENSAJES
  // ========================================
  sock.ev.on('messages.upsert', async (m) => {
    try {
      const msg = m.messages[0];
      if (!msg.message) return;
      if (msg.key.fromMe) return;

      const from = msg.key.remoteJid;
      const isGroup = from.endsWith('@g.us');
      const sender = msg.key.participant || msg.key.remoteJid;
      
      // Ignorar mensajes privados
      if (!isGroup) {
        console.log('📨 Mensaje privado ignorado');
        return;
      }

      // Verificar grupo permitido
      if (!ALLOWED_GROUPS.includes(from)) {
        console.log(`⛔ Grupo no permitido: ${from.substring(0, 20)}...`);
        return;
      }

      const messageType = Object.keys(msg.message)[0];
      let body = '';

      if (messageType === 'conversation') {
        body = msg.message.conversation;
      } else if (messageType === 'extendedTextMessage') {
        body = msg.message.extendedTextMessage.text;
      } else if (messageType === 'imageMessage' && msg.message.imageMessage.caption) {
        body = msg.message.imageMessage.caption;
      }

      if (!body || !body.startsWith(PREFIX)) return;

      const args = body.slice(PREFIX.length).trim().split(/ +/);
      const command = args.shift().toLowerCase();
      const isAdmin = ADMIN_LIST.includes(sender);
      const message = body;

      console.log(`⚡ Comando: !${command} | De: ${sender.substring(0, 20)}`);

      let responseText = '';

      try {
        // ========================================
        // COMANDOS DE ADMIN - GRUPOS
        // ========================================
        if (command === 'activargrupo' && isAdmin) {
          if (!ALLOWED_GROUPS.includes(from)) {
            ALLOWED_GROUPS.push(from);
            saveGroups();
            responseText = `✅ *Grupo Activado*\n\nEl bot ahora responderá aquí\nGrupos activos: ${ALLOWED_GROUPS.length}`;
          } else {
            responseText = '⚠️ Este grupo ya está activado';
          }
        }

        else if (command === 'desactivargrupo' && isAdmin) {
          const index = ALLOWED_GROUPS.indexOf(from);
          if (index > -1) {
            ALLOWED_GROUPS.splice(index, 1);
            saveGroups();
            responseText = `🔴 *Grupo Desactivado*\n\nEl bot ya no responderá aquí\nGrupos activos: ${ALLOWED_GROUPS.length}`;
          } else {
            responseText = '⚠️ Este grupo no estaba activado';
          }
        }

        else if (command === 'grupos' && isAdmin) {
          responseText = `📱 *Grupos Activos: ${ALLOWED_GROUPS.length}*\n\n`;
          if (ALLOWED_GROUPS.length === 0) {
            responseText += 'No hay grupos activados\nUsa !activargrupo en un grupo';
          } else {
            ALLOWED_GROUPS.forEach((g, i) => {
              responseText += `${i + 1}. ${g.substring(0, 25)}...\n`;
            });
          }
        }

        else if (command === 'idgrupo') {
          responseText = `🆔 *ID de este grupo:*\n\n\`${from}\`\n\n💡 Úsalo para activar el bot`;
        }

        // ========================================
        // COMANDOS DE ECONOMÍA MEJORADOS
        // ========================================
        else if (command === 'saldo' || command === 'bal' || command === 'balance') {
          const mentioned = extractMention(message);
          const targetId = mentioned || sender;
          const result = await economyEngine.getBalance(targetId);
          responseText = result.message;
        }

        else if (command === 'work' || command === 'trabajar') {
          const result = await economyEngine.work(sender);
          if (result.success) {
            await eventEngine.addEventScore(sender, 10, 'money');
          }
          responseText = result.message;
        }

        else if (command === 'robar' || command === 'rob') {
          if (!args[0]) {
            responseText = '❌ Uso: !robar @usuario\n💡 Roba dinero a otro jugador\n⚠️ Necesitas nivel 20';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario que quieres robar\nEjemplo: !robar @usuario';
            } else {
              const result = await economyEngine.rob(sender, mentioned);
              if (result.success && result.robber) {
                await eventEngine.addEventScore(sender, 15, 'money');
              }
              responseText = result.message;
            }
          }
        }

        else if (command === 'deposit' || command === 'depositar') {
          if (!args[0]) {
            responseText = '❌ Uso: !deposit [cantidad]\n💡 Guarda tu dinero en el banco\n📊 Gana intereses diarios';
          } else {
            const result = await bankSystem.deposit(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'retirar' || command === 'withdraw') {
          if (!args[0]) {
            responseText = '❌ Uso: !retirar [cantidad]\n💡 Retira dinero del banco';
          } else {
            const result = await bankSystem.withdraw(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'pay' || command === 'pagar' || command === 'transferir') {
          if (args.length < 2) {
            responseText = '❌ Uso: !pay [cantidad] @usuario\n💡 Transfiere dinero a otro jugador\nEjemplo: !pay 1000 @usuario';
          } else {
            const amount = parseFloat(args[0]);
            if (isNaN(amount) || amount <= 0) {
              responseText = '❌ La cantidad debe ser un número positivo';
            } else {
              const mentioned = extractMention(message);
              if (!mentioned) {
                responseText = '❌ Menciona al usuario receptor\nEjemplo: !pay 1000 @usuario';
              } else if (sender === mentioned) {
                responseText = '❌ No puedes transferirte dinero a ti mismo';
              } else {
                const user = await economyEngine.getUser(sender);
                if (user.balance < amount) {
                  responseText = `❌ Saldo insuficiente\n💰 Tienes: $${user.balance.toLocaleString()}`;
                } else {
                  user.balance -= amount;
                  await user.save();
                  
                  const recipient = await economyEngine.getUser(mentioned);
                  recipient.balance += amount;
                  await recipient.save();
                  
                  logger.transaction(sender, mentioned, amount, 'transfer');
                  
                  responseText = `✅ *Transferencia Exitosa*\n\n` +
                               `💸 Enviaste: $${amount.toLocaleString()}\n` +
                               `👤 A: ${recipient.nombre || mentioned.split('@')[0]}\n` +
                               `💰 Tu balance: $${user.balance.toLocaleString()}`;
                }
              }
            }
          }
        }

        else if (command === 'donar' || command === 'donate') {
          if (!args[0]) {
            responseText = '❌ Uso: !donar [cantidad]\n💡 Dona al fondo nacional';
          } else {
            const result = await economyEngine.donate(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'einfo' || command === 'cooldowns' || command === 'stats') {
          const user = await economyEngine.getUser(sender);
          const economy = await economyEngine.getEconomy();
          
          const workCooldown = user.cooldowns.work 
            ? Math.max(0, 5 - Math.floor((Date.now() - user.cooldowns.work.getTime()) / 60000))
            : 0;
          const robCooldown = user.cooldowns.rob
            ? Math.max(0, 20 - Math.floor((Date.now() - user.cooldowns.rob.getTime()) / 60000))
            : 0;
          
          responseText = `⏰ *COOLDOWNS Y STATS*\n\n`;
          responseText += `*⏱️ Cooldowns:*\n`;
          responseText += `💼 Work: ${workCooldown > 0 ? `⏳ ${workCooldown} min` : '✅ Disponible'}\n`;
          responseText += `🦹 Robar: ${robCooldown > 0 ? `⏳ ${robCooldown} min` : '✅ Disponible'}\n\n`;
          responseText += `*📊 Tu Estado:*\n`;
          responseText += `💰 Efectivo: $${user.balance.toLocaleString()}\n`;
          responseText += `🏦 Banco: $${user.bank.balance.toLocaleString()}\n`;
          if (user.bank.loan > 0) {
            responseText += `💳 Deuda: $${user.bank.loan.toLocaleString()}\n`;
          }
          responseText += `📈 Nivel: ${user.level} (${user.experience} XP)\n`;
          const vipEmoji = user.vipStatus === 'supervip' ? '👑' : user.vipStatus === 'vip' ? '⭐' : '👤';
          responseText += `${vipEmoji} VIP: ${user.vipStatus.toUpperCase()}\n\n`;
          responseText += `*🌍 Economía Global:*\n`;
          responseText += `📈 Inflación: ${economy.inflationRate.toFixed(2)}%\n`;
          responseText += `💵 Impuestos: ${economy.taxRate}%\n`;
          responseText += `🏦 Fondo Nacional: $${economy.nationalFund.toLocaleString()}`;
        }

        else if (command === 'ranking' || command === 'top') {
          const users = await User.find({}).sort({ balance: -1 }).limit(10);
          
          responseText = `🏆 *TOP 10 JUGADORES*\n\n`;
          users.forEach((u, index) => {
            const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
            const vipEmoji = u.vipStatus === 'supervip' ? '👑' : u.vipStatus === 'vip' ? '⭐' : '';
            const displayName = u.nombre || u.whatsappId.split('@')[0];
            responseText += `${medals[index]} ${vipEmoji}${displayName}\n`;
            responseText += `   💰 $${u.balance.toLocaleString()} | 📊 Nv.${u.level}\n\n`;
          });
        }

        else if (command === 'setnombre' || command === 'nombre') {
          if (!args[0]) {
            responseText = '❌ Uso: !setnombre [nombre]\n💡 Cambia tu nombre en el ranking\n📝 Máximo 20 caracteres';
          } else {
            const newName = args.join(' ').substring(0, 20);
            const user = await economyEngine.getUser(sender);
            user.nombre = newName;
            await user.save();
            responseText = `✅ *Nombre Actualizado*\n\n👤 Tu nuevo nombre: *${newName}*`;
          }
        }

        // CONTINÚA EN PARTE 3...
        // ========================================
        // COMANDOS DE BANCO
        // ========================================
        else if (command === 'balancebanco' || command === 'banco') {
          const result = await bankSystem.getBankBalance(sender);
          responseText = result.message;
        }

        else if (command === 'prestamo' || command === 'loan') {
          if (!args[0]) {
            responseText = '❌ Uso: !prestamo [cantidad]\n💡 Pide un préstamo al banco\n⚠️ Paga con intereses';
          } else {
            const result = await bankSystem.requestLoan(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'pagarprestamo' || command === 'pagar') {
          if (!args[0]) {
            responseText = '❌ Uso: !pagarprestamo [cantidad]\n💡 Paga tu préstamo del banco';
          } else {
            const result = await bankSystem.payLoan(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'infobanco' || command === 'bankinfo') {
          const result = await bankSystem.getBankInfo();
          responseText = result.message;
        }

        // ========================================
        // COMANDOS DE COFRES
        // ========================================
        else if (command === 'cofres' || command === 'inventario') {
          const result = await chestEngine.viewChests(sender);
          responseText = result.message;
        }

        else if (command === 'precios_cofres' || command === 'precios') {
          const result = await chestEngine.viewPrices();
          responseText = result.message;
        }

        else if (command === 'comprar_cofre' || command === 'comprarcofre') {
          if (!args[0]) {
            responseText = '❌ Uso: !comprar_cofre [tipo]\n💡 Tipos: bronce, plata, oro, mitico, presidencial, guerra, crisis';
          } else {
            const result = await chestEngine.buyChest(sender, args[0]);
            responseText = result.message;
          }
        }

        else if (command === 'abrir_cofre' || command === 'abrircofre') {
          if (!args[0]) {
            responseText = '❌ Uso: !abrir_cofre [tipo]\n💡 Abre un cofre de tu inventario';
          } else {
            const result = await chestEngine.openChest(sender, args[0]);
            responseText = result.message;
          }
        }

        // ========================================
        // CASINO CLÁSICO
        // ========================================
        else if (command === 'slots' || command === 'tragamonedas') {
          if (!args[0]) {
            responseText = '❌ Uso: !slots [apuesta]\n🎰 Juega a las tragamonedas\n💡 Gana con símbolos iguales';
          } else {
            const result = await slotsGame.play(sender, parseFloat(args[0]));
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        else if (command === 'ruleta' || command === 'roulette') {
          if (args.length < 2) {
            responseText = '❌ Uso: !ruleta [apuesta] [opción]\n🎡 Opciones: rojo, negro, par, impar, 0-36\nEjemplo: !ruleta 1000 rojo';
          } else {
            const result = await ruletaGame.play(sender, parseFloat(args[0]), args[1]);
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        else if (command === 'blackjack' || command === 'bj' || command === '21') {
          if (!args[0]) {
            responseText = '❌ Uso: !blackjack [apuesta]\n🃏 Juega blackjack vs la casa\n💡 Usa !hit (pedir) y !stand (plantarse)';
          } else {
            const result = await blackjackGame.start(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'hit' || command === 'pedir') {
          const result = await blackjackGame.hit(sender);
          if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
          responseText = result.message;
        }

        else if (command === 'stand' || command === 'plantarse') {
          const result = await blackjackGame.stand(sender);
          if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
          responseText = result.message;
        }

        else if (command === 'dados' || command === 'dice') {
          if (!args[0]) {
            responseText = '❌ Uso: !dados [apuesta]\n🎲 Lanza 2 dados y apuesta\n💡 Gana con sumas específicas';
          } else {
            const result = await dadosGame.play(sender, parseFloat(args[0]));
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        else if (command === 'poker') {
          if (!args[0]) {
            responseText = '❌ Uso: !poker [apuesta]\n🃏 Juega poker de 5 cartas\n💡 Gana con buenas manos';
          } else {
            const result = await pokerGame.play(sender, parseFloat(args[0]));
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        // ========================================
        // CASINO NUEVOS JUEGOS
        // ========================================
        else if (command === 'dado') {
          if (!args[0]) {
            responseText = '❌ Uso: !dado [apuesta]\n🎲 Juega 1 vs Bot\n💡 Mínimo: $500';
          } else {
            const result = await newCasinoGames.dado(sender, parseFloat(args[0]));
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        else if (command === 'coinflip') {
          if (args.length < 2) {
            responseText = '❌ Uso: !coinflip [apuesta] [cara|cruz]\n🪙 Cara o cruz instantáneo\nEjemplo: !coinflip 500 cara';
          } else {
            const result = await newCasinoGames.coinflip(sender, parseFloat(args[0]), args[1]);
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        else if (command === 'raspa') {
          if (!args[0]) {
            responseText = '❌ Uso: !raspa [apuesta]\n🎫 Raspa-y-Gana\n💡 10 intentos diarios';
          } else {
            const result = await newCasinoGames.raspa(sender, parseFloat(args[0]));
            if (result.won) await eventEngine.addEventScore(sender, 5, 'money');
            responseText = result.message;
          }
        }

        else if (command === 'ladder' || command === 'escalera') {
          if (!args[0]) {
            responseText = '❌ Uso: !ladder [apuesta]\n🪜 Sube la escalera del riesgo\n💡 Usa !subir y !cobrar';
          } else {
            const result = await newCasinoGames.ladderStart(sender, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'subir' || command === 'climb') {
          const result = await newCasinoGames.ladderClimb(sender);
          if (result.won) await eventEngine.addEventScore(sender, 10, 'money');
          responseText = result.message;
        }

        else if (command === 'cobrar' || command === 'cashout') {
          const result = await newCasinoGames.ladderCashout(sender);
          if (result.won) await eventEngine.addEventScore(sender, 10, 'money');
          responseText = result.message;
        }

        else if (command === 'bet' || command === 'mesa') {
          if (!args[0]) {
            responseText = '❌ Uso: !bet [apuesta]\n🎲 Crea una mesa grupal de apuestas\n💡 Otros usan !join y !tirar';
          } else {
            const result = await newCasinoGames.betStart(sender, from, parseFloat(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'join' || command === 'unirse') {
          const result = await newCasinoGames.betJoin(sender, from);
          responseText = result.message;
        }

        else if (command === 'tirar' || command === 'roll') {
          const result = await newCasinoGames.betRoll(sender, from);
          responseText = result.message;
        }

        // INFO DE JUEGOS
        else if (command === 'infobj' || command === 'reglasblackjack') {
          responseText = `🃏 *REGLAS DEL BLACKJACK*\n\n`;
          responseText += `🎯 *Objetivo:* Llegar a 21 sin pasarte\n\n`;
          responseText += `*Cómo jugar:*\n`;
          responseText += `1️⃣ !blackjack [apuesta] - Iniciar\n`;
          responseText += `2️⃣ !hit - Pedir carta\n`;
          responseText += `3️⃣ !stand - Plantarse\n\n`;
          responseText += `*Pagos:*\n`;
          responseText += `🎉 Blackjack natural: x2.5\n`;
          responseText += `✅ Ganas: x2\n`;
          responseText += `🤝 Empate: Devuelve apuesta\n`;
          responseText += `💸 Más de 21: Pierdes\n\n`;
          responseText += `*Valores:*\n`;
          responseText += `As = 1 o 11\n`;
          responseText += `J, Q, K = 10\n`;
          responseText += `2-10 = Valor nominal`;
        }

        else if (command === 'infopoker' || command === 'reglaspoker') {
          responseText = `🃏 *POKER 3 CARTAS*\n\n`;
          responseText += `*Manos (de mayor a menor):*\n`;
          responseText += `👑 Escalera Real: x20\n`;
          responseText += `🎴 Trío: x10\n`;
          responseText += `📈 Escalera: x5\n`;
          responseText += `🎨 Color: x4\n`;
          responseText += `👥 Par: x2\n`;
          responseText += `📄 Carta Alta: Pierdes\n\n`;
          responseText += `*Uso:* !poker [apuesta]`;
        }

        // CONTINÚA EN PARTE 4...
        // ========================================
        // EVENTOS MEJORADOS
        // ========================================
        else if (command === 'evento' || command === 'event') {
          const result = await eventEngine.viewEvent();
          responseText = result.message;
        }

        else if (command === 'participar') {
          const result = await eventEngine.participate(sender);
          responseText = result.message;
        }

        // ========================================
        // MULTIJUGADOR
        // ========================================
        else if (command === 'duelo') {
          if (args.length < 2) {
            responseText = '❌ Uso: !duelo @usuario [apuesta]\n⚔️ Desafía a otro jugador a un duelo';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario que quieres desafiar';
            } else {
              const result = await dueloSystem.challenge(sender, mentioned, parseFloat(args[0]));
              responseText = result.message;
            }
          }
        }

        else if (command === 'guerra') {
          const result = await guerraSystem.join(sender);
          responseText = result.message;
        }

        else if (command === 'estadoguerra') {
          const result = await guerraSystem.getStatus();
          responseText = result.message;
        }

        // ========================================
        // POLÍTICA
        // ========================================
        else if (command === 'postularme') {
          const result = await electionEngine.registerCandidate(sender);
          responseText = result.message;
        }

        else if (command === 'votar') {
          const mentioned = extractMention(message);
          if (!mentioned) {
            responseText = '❌ Uso: !votar @usuario\n🗳️ Vota por un candidato';
          } else {
            const result = await electionEngine.vote(sender, mentioned);
            responseText = result.message;
          }
        }

        else if (command === 'candidatos') {
          const result = await electionEngine.viewCandidates();
          responseText = result.message;
        }

        else if (command === 'resultados') {
          const result = await electionEngine.viewResults();
          responseText = result.message;
        }

        // ========================================
        // INFORMACIÓN
        // ========================================
        else if (command === 'inflacion') {
          const result = await inflationSystem.getInflationReport();
          responseText = result.message;
        }

        else if (command === 'impuestos') {
          const result = await taxSystem.getTaxInfo();
          responseText = result.message;
        }

        else if (command === 'ayuda' || command === 'help' || command === 'comandos') {
          responseText = getHelpMessage(isAdmin);
        }

        // ========================================
        // COMANDOS DE ADMIN - ECONOMÍA
        // ========================================
        else if (command === 'ajustar_impuesto' && isAdmin) {
          if (!args[0]) {
            responseText = '❌ Uso: !ajustar_impuesto [tasa]\n💡 Cambia la tasa de impuestos (0-90%)';
          } else {
            const result = await taxSystem.adjustTaxRate(sender, parseFloat(args[0]), ADMIN_LIST);
            responseText = result.message;
          }
        }

        else if (command === 'retirarfondo' && isAdmin) {
          if (args.length < 2) {
            responseText = '❌ Uso: !retirarfondo [cantidad] [razón]\n💡 Retira del fondo nacional';
          } else {
            const amount = parseFloat(args[0]);
            const reason = args.slice(1).join(' ');
            const result = await taxSystem.withdrawFromFund(sender, amount, reason, ADMIN_LIST);
            responseText = result.message;
          }
        }

        else if (command === 'dardinero' && isAdmin) {
          if (args.length < 2) {
            responseText = '❌ Uso: !dardinero @usuario [cantidad]\n💡 Da dinero a un jugador';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario receptor';
            } else {
              const amount = parseFloat(args[0]);
              await economyEngine.addMoney(mentioned, amount, 'admin_give');
              responseText = `✅ *Dinero Otorgado*\n\n💰 Se dieron $${amount.toLocaleString()} a ${mentioned.split('@')[0]}`;
            }
          }
        }

        else if (command === 'quitardinero' && isAdmin) {
          if (args.length < 2) {
            responseText = '❌ Uso: !quitardinero @usuario [cantidad]\n💡 Quita dinero a un jugador';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario';
            } else {
              const amount = parseFloat(args[0]);
              await economyEngine.removeMoney(mentioned, amount, 'admin_remove');
              responseText = `✅ *Dinero Quitado*\n\n💸 Se quitaron $${amount.toLocaleString()} a ${mentioned.split('@')[0]}`;
            }
          }
        }

        else if (command === 'forzarcolapso' && isAdmin) {
          const economy = await economyEngine.getEconomy();
          await economyEngine.applyCollapse(economy);
          responseText = `💥 *COLAPSO FORZADO*\n\n⚠️ La economía ha sido reseteada\n💰 Los balances se redujeron\n🏦 Los bancos se ajustaron`;
        }

        // ========================================
        // COMANDOS DE ADMIN - EVENTOS
        // ========================================
        else if (command === 'crearevento' && isAdmin) {
          if (args.length < 2) {
            responseText = `❌ Uso: !crearevento [tipo] [minutos]\n\n*Tipos disponibles:*\n`;
            responseText += `• boost - Usa más boosts\n`;
            responseText += `• xp - Gana más experiencia\n`;
            responseText += `• dinero - Acumula dinero\n`;
            responseText += `• top - Compite en todo\n`;
            responseText += `• supervivencia - No pierdas\n`;
            responseText += `• casino - Gana en casino\n`;
            responseText += `• guerra - Roba y duelos\n\n`;
            responseText += `Ejemplo: !crearevento dinero 30`;
          } else {
            const result = await eventEngine.createEvent(sender, args[0], parseInt(args[1]), ADMIN_LIST);
            responseText = result.message;
          }
        }

        else if (command === 'cerrarevento' && isAdmin) {
          const result = await eventEngine.closeEvent(sender, ADMIN_LIST);
          responseText = result.message;
        }

        else if (command === 'ruleta' && isAdmin) {
          if (!args[0]) {
            responseText = `❌ Uso: !ruleta [premio1|premio2|premio3...]\n\n*Ejemplos de premios:*\n`;
            responseText += `• 5000 (dinero)\n`;
            responseText += `• cofre_oro\n`;
            responseText += `• cofre_mitico\n`;
            responseText += `• vip_7 (7 días VIP)\n`;
            responseText += `• supervip_15\n`;
            responseText += `• boost\n`;
            responseText += `• multiplicador\n`;
            responseText += `• proteccion\n\n`;
            responseText += `Ejemplo:\n!ruleta 5000|cofre_oro|vip_7|boost`;
          } else {
            const prizes = args.join(' ').split('|');
            const result = await eventEngine.createRoulette(sender, prizes, ADMIN_LIST);
            responseText = result.message;
          }
        }

        else if (command === 'recompensar' && isAdmin) {
          if (args.length < 3) {
            responseText = '❌ Uso: !recompensar @usuario [tipo] [cantidad]\n💡 Da recompensas a jugadores';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario receptor';
            } else {
              const rewardType = args[0];
              const amount = parseFloat(args[1]);
              const result = await eventEngine.giveReward(sender, mentioned, rewardType, amount, ADMIN_LIST);
              responseText = result.message;
            }
          }
        }

        // ========================================
        // COMANDOS DE ADMIN - JUGADORES
        // ========================================
        else if (command === 'ban' && isAdmin) {
          const mentioned = extractMention(message);
          if (!mentioned) {
            responseText = '❌ Uso: !ban @usuario\n💡 Banea a un jugador';
          } else {
            const user = await economyEngine.getUser(mentioned);
            user.penalties.banned = true;
            await user.save();
            responseText = `🔨 *Usuario Baneado*\n\n❌ ${mentioned.split('@')[0]} no podrá usar comandos`;
          }
        }

        else if (command === 'unban' && isAdmin) {
          const mentioned = extractMention(message);
          if (!mentioned) {
            responseText = '❌ Uso: !unban @usuario\n💡 Desbanea a un jugador';
          } else {
            const user = await economyEngine.getUser(mentioned);
            user.penalties.banned = false;
            await user.save();
            responseText = `✅ *Usuario Desbaneado*\n\n${mentioned.split('@')[0]} puede usar comandos nuevamente`;
          }
        }

        else if (command === 'darvip' && isAdmin) {
          if (args.length < 2) {
            responseText = '❌ Uso: !darvip @usuario [días]\n💡 Da VIP a un jugador';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario';
            } else {
              const days = parseInt(args[0]);
              const user = await economyEngine.getUser(mentioned);
              const expiry = new Date();
              expiry.setDate(expiry.getDate() + days);
              user.vipStatus = 'vip';
              user.vipExpiry = expiry;
              await user.save();
              responseText = `⭐ *VIP Otorgado*\n\n${mentioned.split('@')[0]} ahora es VIP por ${days} días`;
            }
          }
        }

        else if (command === 'darsupervip' && isAdmin) {
          if (args.length < 2) {
            responseText = '❌ Uso: !darsupervip @usuario [días]\n💡 Da SUPER VIP a un jugador';
          } else {
            const mentioned = extractMention(message);
            if (!mentioned) {
              responseText = '❌ Menciona al usuario';
            } else {
              const days = parseInt(args[0]);
              const user = await economyEngine.getUser(mentioned);
              const expiry = new Date();
              expiry.setDate(expiry.getDate() + days);
              user.vipStatus = 'supervip';
              user.vipExpiry = expiry;
              await user.save();
              responseText = `👑 *SUPER VIP Otorgado*\n\n${mentioned.split('@')[0]} ahora es SUPER VIP por ${days} días`;
            }
          }
        }

        // ========================================
        // COMANDOS DE ADMIN - POLÍTICA
        // ========================================
        else if (command === 'iniciar_eleccion' && isAdmin) {
          if (!args[0]) {
            responseText = '❌ Uso: !iniciar_eleccion [minutos]\n💡 Inicia una elección presidencial';
          } else {
            const result = await electionEngine.startElection(sender, parseInt(args[0]), ADMIN_LIST);
            responseText = result.message;
          }
        }

        else if (command === 'cerrar_eleccion' && isAdmin) {
          const result = await electionEngine.closeElection(sender, ADMIN_LIST);
          responseText = result.message;
        }

        // ========================================
        // COMANDOS DE ADMIN - GUERRA
        // ========================================
        else if (command === 'iniciarguerra' && isAdmin) {
          if (!args[0]) {
            responseText = '❌ Uso: !iniciarguerra [minutos]\n💡 Inicia una guerra grupal';
          } else {
            const result = await guerraSystem.start(parseInt(args[0]));
            responseText = result.message;
          }
        }

        else if (command === 'finalizarguerra' && isAdmin) {
          const result = await guerraSystem.end();
          responseText = result.message;
        }

        // ========================================
        // COMANDO DE ADMIN - SISTEMA
        // ========================================
        else if (command === 'estadosistema' && isAdmin) {
          const result = await inflationSystem.getAdminStatus();
          responseText = result.message;
        }

        // ========================================
        // COMANDO NO RECONOCIDO
        // ========================================
        else {
          responseText = `❓ Comando no reconocido: !${command}\n\n💡 Usa *!ayuda* para ver todos los comandos disponibles`;
        }

      } catch (error) {
        console.error(`[ERROR] COMMAND_HANDLER: Error en comando: ${command}`, { error: error.message });
        responseText = `❌ *Error al procesar comando*\n\n${error.message}\n\n💡 Contacta al administrador si el error persiste`;
      }

      // Enviar respuesta
      if (responseText) {
        try {
          await sock.sendMessage(from, { text: responseText });
          console.log('✅ Respuesta enviada\n');
        } catch (error) {
          console.error('Error al enviar mensaje:', error);
        }
      }

    } catch (error) {
      console.error('Error en manejador de mensajes:', error);
    }
  });

  return sock;
}

// ========================
// INICIAR BOT
// ========================

async function startBot() {
  console.log('🤖 Iniciando bot v3.0 MEJORADO...\n');

  await connectDatabase();
  
  // Iniciar sistemas
  inflationSystem.startMonitoring(5);
  bankSystem.startInterestProcess();

  console.log('\n✅ Bot listo');
  console.log(`📋 Prefijo: ${PREFIX}`);
  console.log(`👑 Admin: ${ADMIN_LIST[0].split('@')[0]}`);
  console.log(`📱 Grupos activos: ${ALLOWED_GROUPS.length}`);
  console.log('\n💡 Usa !activargrupo en un grupo para activarlo\n');

  await connectToWhatsApp();
}

// Manejar errores no capturados
process.on('unhandledRejection', (error) => {
  console.error('Unhandled rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

// INICIAR
startBot();
