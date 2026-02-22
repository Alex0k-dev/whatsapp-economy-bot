# 🤖 Bot de WhatsApp - Economía, Casino y Política

Bot completo de WhatsApp con sistema económico avanzado, inflación real, casino, cofres, política, eventos y más.

## 📋 Características

### 💰 Sistema Económico
- Economía global con inflación real
- Fórmula: `inflationRate = ((moneySupply - economicActivity) / economicActivity) * 100`
- Colapso económico automático al 80% de inflación
- Sistema de impuestos ajustable
- Fondo nacional administrado por el presidente

### 🏦 Banco
- Depósitos y retiros (nivel mínimo 50)
- Préstamos con intereses
- Interés diario automático
- Protección contra impagos

### 💼 Trabajo y Robo
- Trabajo con cooldown de 1 hora
- Ganancias: $100-$500 (con bonuses VIP)
- Robo con probabilidad de éxito
- Sistema de multas

### 🎰 Casino
- Slots, Ruleta, Blackjack, Dados, Poker
- Probabilidades matemáticas reales
- Afecta economía global

### 📦 Cofres
- 7 tipos: Bronce, Plata, Oro, Mítico, Presidencial, Guerra, Crisis
- Probabilidades exactas configuradas
- Recompensas variadas (dinero, XP, items, VIP)
- Item Anti-Reset para protección

### 🏛️ Sistema Político
- **Presidente (Admin)**: Control total
- **Vicepresidente**: Solo SUPER VIP pueden postularse
- Sistema de elecciones
- Votos y candidatos

### 🎉 Eventos
- Tipos: Guerra, Casino, Economía, Supervivencia, Lotería, Ranking
- Recompensas personalizables
- Duración configurable

### 👥 Multijugador
- Duelos entre usuarios
- Guerras grupales

### ⭐ Sistema VIP
- VIP: +20% en work, 45% robo
- SUPER VIP: +40% en work, 50% robo, puede ser vicepresidente

## 🚀 Instalación

### Requisitos
- Node.js 18+
- MongoDB (o usar JSON local)
- Cuenta de WhatsApp

### Pasos

1. **Clonar e instalar dependencias**
\`\`\`bash
npm install
\`\`\`

2. **Configurar base de datos**

Editar \`src/index.js\` para configurar MongoDB:
\`\`\`javascript
const MONGO_URI = 'mongodb://localhost:27017/whatsapp-bot';
\`\`\`

O usar JSON local (archivo se crea automáticamente).

3. **Configurar administradores**

En \`src/index.js\`, agregar los IDs de WhatsApp de los admins:
\`\`\`javascript
const ADMIN_LIST = [
  '1234567890@s.whatsapp.net',  // Reemplazar con tu número
];
\`\`\`

4. **Iniciar el bot**
\`\`\`bash
npm start
\`\`\`

5. **Escanear código QR**
- Se mostrará un código QR en la terminal
- Escanear con WhatsApp

## 📱 Comandos

### Comandos de Usuario

#### Economía Básica
- \`!balance\` - Ver tu balance y economía global
- \`!work\` - Trabajar para ganar dinero (cooldown 1h)
- \`!robar @usuario\` - Intentar robar a otro usuario (cooldown 2h)
- \`!donar [cantidad]\` - Donar al fondo nacional

#### Banco
- \`!balancebanco\` - Ver balance bancario
- \`!depositar [cantidad]\` - Depositar en el banco (100k-1.5M)
- \`!retirar [cantidad]\` - Retirar del banco
- \`!prestamo [cantidad]\` - Solicitar préstamo (100k-1.5M)
- \`!pagarprestamo [cantidad]\` - Pagar préstamo

#### Cofres
- \`!cofres\` - Ver inventario de cofres
- \`!precios_cofres\` - Ver precios
- \`!comprar_cofre [tipo]\` - Comprar cofre
- \`!abrir_cofre [tipo]\` - Abrir cofre

Tipos: bronce, plata, oro, mitico, presidencial, guerra, crisis

#### Casino
- \`!slots [apuesta]\` - Jugar slots
- \`!ruleta [apuesta] [color/numero]\` - Jugar ruleta
- \`!blackjack [apuesta]\` - Jugar blackjack
- \`!dados [apuesta]\` - Jugar dados
- \`!poker [apuesta]\` - Jugar poker

#### Multijugador
- \`!duelo @usuario [cantidad]\` - Desafiar a duelo
- \`!guerra\` - Participar en guerra

#### Política
- \`!postularme\` - Postularse a vicepresidente (SUPER VIP)
- \`!votar @usuario\` - Votar por un candidato
- \`!candidatos\` - Ver candidatos
- \`!resultados\` - Ver resultados

#### Eventos
- \`!evento\` - Ver evento activo
- \`!participar\` - Participar en evento

#### Información
- \`!inflacion\` - Ver reporte de inflación
- \`!impuestos\` - Ver info de impuestos
- \`!infobanco\` - Ver info del banco
- \`!ranking\` - Ver ranking de jugadores

### Comandos VIP

- \`!usarboost\` - Usar boost (VIP)
- \`!usarmultiplicador\` - Usar multiplicador (VIP)

### Comandos de Administrador

#### Economía
- \`!ajustar_impuesto [tasa]\` - Ajustar tasa de impuestos (0-90%)
- \`!retirarfondo [cantidad] [razon]\` - Retirar del fondo nacional
- \`!forzarcolapso\` - Forzar colapso económico

#### Eventos
- \`!crearevento [tipo] [duracion_minutos]\` - Crear evento
- \`!cerrarevento\` - Cerrar evento activo
- \`!recompensar @usuario [tipo] [cantidad]\` - Dar recompensa

Tipos de evento: guerra, casino, economia, supervivencia, loteria, ranking
Tipos de recompensa: dinero, cofre_mitico, cofre_oro, vip, supervip, proteccion, boost, multiplicador

#### Política
- \`!iniciar_eleccion [duracion_minutos]\` - Iniciar elección
- \`!cerrar_eleccion\` - Cerrar elección

#### Jugadores
- \`!ban @usuario\` - Banear usuario
- \`!unban @usuario\` - Desbanear usuario
- \`!dardinero @usuario [cantidad]\` - Dar dinero
- \`!quitardinero @usuario [cantidad]\` - Quitar dinero
- \`!darvip @usuario [dias]\` - Dar VIP
- \`!darsupervip @usuario [dias]\` - Dar SUPER VIP

## 📊 Sistema de Inflación

La inflación se calcula automáticamente cada 5 minutos:

\`\`\`
inflationRate = ((moneySupply - economicActivity) / economicActivity) * 100
\`\`\`

### Estados de Inflación
- **< 0%**: Deflación 📉
- **0-5%**: Saludable ✅
- **5-15%**: Moderada ⚠️
- **15-30%**: Alta 🔶
- **30-50%**: Muy Alta 🔴
- **50-80%**: Crítica 💥
- **≥ 80%**: Colapso ☠️

### Colapso Económico
Al llegar a 80% de inflación:
- Reset automático de economía
- Usuarios pierden 80% del dinero
- Usuarios con Anti-Reset pierden solo 50%
- Deudas reducidas a 30%

## 🎁 Sistema de Cofres

### Tipos y Precios

| Cofre | Precio | Descripción |
|-------|---------|-------------|
| Bronce | $5,000 | Básico |
| Plata | $15,000 | Intermedio |
| Oro | $50,000 | Avanzado |
| Mítico | $150,000 | Legendario |
| Presidencial | $500,000 | Supremo |
| Guerra | $100,000 | Evento |
| Crisis | $75,000 | Riesgo/Recompensa |

### Items Especiales
- **⚡ Boost**: Ventaja temporal
- **✖️ Multiplicador**: x1.5 en próximo work
- **🛡️ Protección**: Bloquea próximo robo
- **🔰 Anti-Reset**: Protección contra reset (mantiene 50%)

## 🏦 Sistema Bancario

### Depósitos
- Rango: $100,000 - $1,500,000
- Interés: 1% diario
- Nivel mínimo: 50

### Préstamos
- Rango: $100,000 - $1,500,000
- Interés: 2% diario
- Solo un préstamo activo
- Riesgo de reset si no se paga

## 🎰 Casino

Todos los juegos usan probabilidades matemáticas reales y afectan la economía global.

### Slots
- 3 rodillos con símbolos
- Multiplicadores según combinación
- Casa: ~5% ventaja

### Ruleta
- Rojo/Negro: paga 2x
- Números: paga 36x
- Casa: ~2.7% ventaja

### Blackjack
- Meta: llegar a 21
- Estrategia básica
- Casa: ~0.5% ventaja

### Dados
- Suma de 2 dados
- Varios tipos de apuestas
- Casa: ~2.8% ventaja

### Poker
- 5 cartas
- Pagos según mano
- Casa: ~2.3% ventaja

## 🏛️ Sistema Político

### Presidente (Admin)
- Control total de economía
- Puede crear/cerrar eventos
- Administra fondo nacional
- Ajusta impuestos
- Da recompensas

### Vicepresidente
- Solo SUPER VIP pueden postularse
- Todos pueden votar
- Solo acciones legales
- Intentos ilegales = ban + log

### Elecciones
1. Admin inicia elección con \`!iniciar_eleccion [minutos]\`
2. SUPER VIPs se postulan con \`!postularme\`
3. Usuarios votan con \`!votar @usuario\`
4. Admin cierra con \`!cerrar_eleccion\`
5. Ganador se convierte en vicepresidente

## 📁 Estructura del Proyecto

\`\`\`
/src
  /commands
    adminCommands.js    # Comandos de administrador
    userCommands.js     # Comandos de usuario
    casinoCommands.js   # Comandos de casino
    cofreCommands.js    # Comandos de cofres
    vipCommands.js      # Comandos VIP
    eventCommands.js    # Comandos de eventos
    politicalCommands.js # Comandos políticos
  /economy
    economyEngine.js    # Motor económico principal
    inflationSystem.js  # Sistema de inflación
    taxSystem.js        # Sistema de impuestos
    bankSystem.js       # Sistema bancario
  /casino
    slots.js            # Slots
    ruleta.js           # Ruleta
    blackjack.js        # Blackjack
    dados.js            # Dados
    poker.js            # Poker
  /cofres
    chestEngine.js      # Motor de cofres
    chestProbabilities.js # Probabilidades
  /multiplayer
    duelo.js            # Sistema de duelos
    guerra.js           # Sistema de guerras
  /events
    eventEngine.js      # Motor de eventos
    eventTypes.js       # Tipos de eventos
    eventRewards.js     # Recompensas
  /politics
    electionEngine.js   # Motor de elecciones
    votingSystem.js     # Sistema de votos
    politicalPermissions.js # Permisos
  /models
    userModel.js        # Modelo de usuario
    economyModel.js     # Modelo de economía
  /utils
    logger.js           # Sistema de logs
    validators.js       # Validaciones
  index.js              # Archivo principal
\`\`\`

## 📝 Logs

El sistema genera logs automáticos en \`/logs\`:
- \`bot-YYYY-MM-DD.log\` - Logs generales
- \`economy-YYYY-MM-DD.log\` - Transacciones económicas
- \`security-YYYY-MM-DD.log\` - Intentos ilegales y seguridad

## 🔒 Seguridad

- Todas las acciones validadas
- Logs de intentos ilegales
- Sistema de ban automático
- Protección contra exploits
- Validación de permisos
- Manejo de errores global

## 🛠️ Personalización

### Ajustar Economía
En \`src/models/economyModel.js`:
\`\`\`javascript
moneySupply: 10000000,  // Cambiar suministro inicial
nationalFund: 5000000,  // Cambiar fondo inicial
collapseThreshold: 80   // Cambiar umbral de colapso
\`\`\`

### Ajustar Probabilidades de Cofres
En \`src/cofres/chestProbabilities.js\`: Modificar el objeto \`CHEST_PROBABILITIES\`

### Ajustar Tasas de Banco
En \`src/economy/bankSystem.js\`:
\`\`\`javascript
DAILY_INTEREST_RATE: 0.02,     // 2% sobre préstamos
SAVINGS_INTEREST_RATE: 0.01,   // 1% sobre ahorros
\`\`\`

### Ajustar Work y Robo
En \`src/economy/economyEngine.js\`: Modificar las funciones \`work()\` y \`rob()\`

## 📞 Soporte

Para ayuda o reportar bugs, revisar los logs en \`/logs\`.

## 📄 Licencia

MIT License

---

**Desarrollado para WhatsApp usando Baileys**
