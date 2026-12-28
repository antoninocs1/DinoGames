"use strict";

// =====================================================================
// Dino Rally — corrida de resistência em pseudo-3D (DinoGames)
// Resistência: ultrapasse a meta de carros de cada dia, por 7 dias.
// Corrida: largada no farol, chegada com bandeira quadriculada.
// =====================================================================

// ---------- Mundo / estrada ----------
const SEG_LEN = 200; // comprimento de cada segmento da pista
const ROAD_W = 2000; // meia largura da pista
const CAM_H = 1000; // altura da câmera
const CAM_DEPTH = 1 / Math.tan((100 / 2) * (Math.PI / 180)); // campo de visão de 100°
const DRAW_DIST = 220; // segmentos desenhados
const TRACK_SEGS = 3200;
const TRACK_LEN = TRACK_SEGS * SEG_LEN;
const RUMBLE_LEN = 3; // segmentos por faixa de zebra
const PLAYER_Z = CAM_H * CAM_DEPTH; // distância do carro do jogador à câmera

// ---------- Física ----------
const MAX_SPEED = SEG_LEN * 60; // um segmento por quadro a 60 FPS
const ACCEL = MAX_SPEED / 5;
const BRAKE = -MAX_SPEED;
const DECEL = -MAX_SPEED / 5;
const OFFROAD_DECEL = -MAX_SPEED / 2;
const OFFROAD_LIMIT = MAX_SPEED / 4;
const CENTRIFUGAL = 0.3;
const KMH_AT_MAX = 240;

// ---------- Carros ----------
const CAR_W = 520; // largura do carro no mundo
const CAR_HALF = CAR_W / 2 / ROAD_W; // meia largura em unidades da pista
const REVERSE_MAX = MAX_SPEED * 0.12; // ré: bem devagar
const REVERSE_HOLD = 0.35; // segurar o freio parado por esse tempo engata a ré
const CRAWL = 0.05; // parado, as setas ainda deixam manobrar um pouquinho para o lado
const EXHAUST_X = 0.22; // posição das duas saídas da descarga (fração da largura do carro, a partir do centro)
const LANES = [-0.66, 0, 0.66];
const N_CARS = 70;

// ---------- Dia ----------
const PHASE_LEN = 22; // segundos por fase do dia
const BLEND = 4; // segundos de transição entre fases
const BASE_QUOTA = 40;
const QUOTA_STEP = 10;
const MAX_DAYS = 7; // padrão: completar o 7º dia vence o modo resistência
const DAYS_OPTIONS = [1, 3, 7, 0]; // 0 = sem fim (a meta continua subindo)
const QUOTA_FACTORS = { leve: 0.7, normal: 1, puxada: 1.3 };
const DAYS_KEY = "dinogames-rally-days";
const QUOTA_KEY = "dinogames-rally-quota";
const TRAFFIC_KEY = "dinogames-rally-traffic";
const HEAVY_EVERY = 8; // trânsito misto: 1 em cada 8 veículos é caminhão ou ônibus
const HEAVY_WIDE = 1.3; // caminhão e ônibus são mais largos que um carro
const PODIUM_TIME = 7; // segundos da cerimônia do pódio antes do menu

// ---------- Corrida ----------
const KM_PER_UNIT = 0.0055 / 1000; // unidades da pista -> km (mesma conta do odômetro)
const N_RIVALS = 11;
const COUNTDOWN = 3; // segundos no vermelho antes do verde
const GRID_ROW_GAP = 3; // segmentos entre as filas do grid
const raceKmFor = (level) => 3 + level; // corrida 1 = 4 km, corrida 2 = 5 km...
// Fase do dia em que cada corrida começa (corrida 2 cai no meio-dia com neve)
const RACE_START_PHASE = [1, 2, 3, 4, 5, 6, 7, 0];

const BEST_KEY = "dinogames-rally-best";
const SOUND_KEY = "dinogames-rally-sound";
const MODE_KEY = "dinogames-rally-mode";
const LAPS_KEY = "dinogames-rally-laps";
const CAR_KEY = "dinogames-rally-car";
const MINIMAP_KEY = "dinogames-rally-minimap";
const STEER_KEY = "dinogames-rally-steer";
const DAMAGE_KEY = "dinogames-rally-damage";
// Batidas até quebrar (opção do menu): 0 = desligado (o carro nunca quebra).
const DAMAGE_LEVELS = [0, 3, 5, 8, 10];
const WRECK_TIME = 2.8; // segundos do carro parando e soltando fumaça antes do fim
// Oficinas à beira da pista (só com Batidas até quebrar): entrando devagar no pátio, o carro é consertado.
// Ficam fora dos vilarejos, alternando o lado (1 = direita, -1 = esquerda).
const PITS = [{ at: 400, side: 1 }, { at: 1260, side: -1 }, { at: 1900, side: 1 }, { at: 2420, side: -1 }];
const PIT_LEN = 36; // segmentos do pátio
const PIT_RAMP = 6; // segmentos da entrada e da saída (o pátio vai alargando)
const PIT_WIDE = 1.2; // largura do pátio além da pista (em meias larguras)
const PIT_SPEED = MAX_SPEED * (100 / KMH_AT_MAX); // conserta abaixo de 100 km/h
// Sensibilidade da direção (botões, teclas e dedo): 1 = normal; menor = o carro vira mais devagar.
// 2 = Imediata: o carro vai para o lado na hora, sem a demora do volante (com a rapidez de "Muito rápida").
const STEER_LEVELS = [0.5, 0.75, 1, 1.3, 1.6, 2];
let steerSens = 1.6; // padrão: Muito rápida
const STEER_IMMEDIATE = 2;
const steerK = () => (steerSens >= STEER_IMMEDIATE ? 1.6 : steerSens);

// ---------- Câmera (opção do menu) ----------
// zoom: aproxima a pista e os carros; horizon: altura do horizonte na tela (menor = câmera mais alta,
// olhando mais para baixo); pitch: quanto do teto e da tampa traseira dos carros aparece.
const CAMERA_KEY = "dinogames-rally-camera";
const CAMERAS = {
    perto: { zoom: 1.3, horizon: 0.3, pitch: 0.35 }, // atrás do carro, um pouco acima (padrão)
    longe: { zoom: 1, horizon: 0.42, pitch: 0.35 }, // a visão clássica, de mais longe
};
let cameraMode = "perto";

// ---------- Relevo, marcha, vibração (opções do menu) ----------
const HILLS_KEY = "dinogames-rally-hills";
const BUILDINGS_KEY = "dinogames-rally-buildings";
// Casas, prédios e arranha-céus: "full" (com todos os detalhes), "simple" (desenho simples, mais leve
// para celulares mais fracos) ou "off" (sem eles na beira da pista)
const BUILDING_TYPES = new Set(["house", "building", "tower"]);
// Desligados: também sem o túnel (a pista passa ali a céu aberto) e sem as placas dele
const tunnelOn = () => settings.buildings !== "off";
const hiddenSprite = (s) => s.down || (settings.buildings === "off" && (BUILDING_TYPES.has(s.type) || (s.type === "distSign" && s.label === "TÚNEL")));
const applyTunnel = () => segments.forEach((seg, i) => (seg.tunnel = tunnelOn() && i >= TUNNEL.from && i < TUNNEL.to));
const detailed = () => settings.buildings !== "simple";
const GEAR_KEY = "dinogames-rally-gear";
const VIBRATE_KEY = "dinogames-rally-vibrate";
const GEARS = 5; // as mesmas 5 marchas do som do motor

// ---------- Cenários especiais (trechos fixos da pista, fora dos vilarejos e das oficinas) ----------
// Pontes: a grande sobre o canal que leva ao mar (água dos dois lados) e uma menor sobre um rio
const BRIDGES = [{ from: 740, to: 900, kind: "canal" }, { from: 1400, to: 1442, kind: "rio" }];
const BRIDGE = BRIDGES[0];
const RAIL_X = 1.17; // guarda-corpo da ponte (em meias larguras da pista)
const BANK = 7; // segmentos de barranco nas margens do rio
const TUNNEL = { from: 2770, to: 2900 }; // túnel com luzes
const TUNNEL_H = 2600; // altura do teto do túnel (mundo)
const TUNNEL_W = 1.45; // meia largura do túnel (em meias larguras da pista)

// Cenários ao longo da pista: o chão e a vegetação mudam aos poucos entre um ponto e outro.
// campo → praia (depois da ponte) → campo → cerrado → caatinga → cerrado → campo → cidade (depois do túnel)
const BIOME_STOPS = [
    [0, "campo"], [880, "campo"], [970, "praia"], [1180, "praia"], [1265, "campo"],
    [1945, "campo"], [2020, "cerrado"], [2095, "cerrado"], [2170, "caatinga"], [2285, "caatinga"], [2350, "cerrado"], [2385, "cerrado"], [2414, "campo"],
    [2990, "campo"], [3040, "cidade"], [3112, "cidade"], [3160, "campo"], [TRACK_SEGS, "campo"],
];
const BIOME_GROUND = {
    praia: [[226, 206, 152], [218, 197, 142]],
    cerrado: [[178, 166, 86], [168, 156, 79]],
    caatinga: [[186, 140, 92], [176, 130, 84]],
    cidade: [[150, 150, 156], [141, 141, 148]],
};
// O mar da praia aparece e some aos poucos (0 a 1)
const SEA_STOPS = [[0, 0], [905, 0], [985, 1], [1170, 1], [1250, 0], [TRACK_SEGS, 0]];
// Cidade: placa de boas-vindas, casas, prédios baixos, arranha-céus no centro, prédios baixos, casas
// e a placa de saída. Ela vale mesmo onde haveria um vilarejo.
const CITY_NAMES = ["Dinópolis", "Raptorlândia", "Porto Fóssil", "São Tricerátops", "Brontópolis", "Nova Jurássica", "Vale dos Ovos", "Santa Pegada"];
const VILLAGE_NAMES = ["Vila Rex", "Pedra Lascada", "Ninho Verde", "Vila Escama", "Rabo-Longo", "Bom Fóssil", "Vila Samambaia", "Pé de Ovo"];
const CITY = { from: 2925, houses1: 2935, low1: 2985, towers: 3035, low2: 3115, houses2: 3160, to: 3192 };

// Placas de distância (1 km = 909 segmentos)
const SEGS_PER_KM = Math.round(1 / (SEG_LEN * KM_PER_UNIT));
const TRACK_SEED = 20261218; // a pista é sempre a mesma (os recordes de volta valem entre partidas)

// ---------- Retrovisor, farol alto, setas do jogador, conquistas ----------
const MIRROR_KEY = "dinogames-rally-mirror";
const BEST_LAP_KEY = "dinogames-rally-bestlap";
const ACH_KEY = "dinogames-rally-ach";
const SIGNAL_MAX = 8; // a seta do jogador desliga sozinha depois disso (segundos)
const YIELD_RANGE = SEG_LEN * 14; // carros atrás que abrem espaço quando você dá seta

// ---------- Outros carros: seta e luz de freio ----------
const SIGNAL_LEAD = 0.85; // segundos piscando a seta antes de começar a mudar de faixa
const HORN_RANGE = SEG_LEN * 18; // até onde a buzina é ouvida pelos carros da frente

// ---------- Nitro ----------
const NITRO_MAX_SPEED = MAX_SPEED * 1.3; // com nitro passa da velocidade máxima
const NITRO_DURATION = 3; // segundos com a barra cheia
const NITRO_MIN = 0.25; // carga mínima para acionar
const NITRO_PASS = { endurance: 0.08, race: 0.15 }; // carga por ultrapassagem
const NITRO_IDLE = 0.015; // carga por segundo, devagar

// ---------- Carro do jogador (cor e número escolhidos no menu) ----------
const PLAYER_CARS = [
    { id: "verde", name: "Verde-água", rgb: [47, 191, 149], number: 1 },
    { id: "vermelho", name: "Vermelho", rgb: [214, 48, 49], number: 7 },
    { id: "azul", name: "Azul", rgb: [40, 110, 225], number: 3 },
    { id: "amarelo", name: "Amarelo", rgb: [245, 200, 40], number: 5 },
    { id: "laranja", name: "Laranja", rgb: [245, 130, 30], number: 9 },
    { id: "roxo", name: "Roxo", rgb: [135, 75, 205], number: 8 },
    { id: "branco", name: "Branco", rgb: [236, 236, 240], number: 10 },
    { id: "preto", name: "Preto", rgb: [42, 42, 50], number: 13 },
];

// Medalhas por posição de chegada
const MEDALS = { 1: { icon: "🥇", name: "ouro" }, 2: { icon: "🥈", name: "prata" }, 3: { icon: "🥉", name: "bronze" } };

// Fases do dia: cores do céu, chão, estrada, neblina e luz.
const PHASES = [
    { name: "Amanhecer", skyTop: "#2a2f6b", skyBot: "#f2a65a", grass1: "#3d6b35", grass2: "#386331", road1: "#4a4a52", road2: "#47474f", rumble1: "#d8d8d8", rumble2: "#c0392b", lane: "#e8e8e8", fog: "#e9a877", fogDensity: 1.2, light: 0.75, mountFar: "#6b4f7a", mountNear: "#3f3552", sun: 0.15 },
    { name: "Manhã", skyTop: "#2f86e0", skyBot: "#bfe6ff", grass1: "#4caf50", grass2: "#43a047", road1: "#6b6b70", road2: "#66666b", rumble1: "#ffffff", rumble2: "#c0392b", lane: "#ffffff", fog: "#cfeaff", fogDensity: 0.7, light: 1, mountFar: "#7aa5c9", mountNear: "#4f7f6a", sun: 0.45 },
    { name: "Meio-dia", skyTop: "#1f74d6", skyBot: "#9fd4ff", grass1: "#5cb85c", grass2: "#52a852", road1: "#707075", road2: "#6a6a70", rumble1: "#ffffff", rumble2: "#c0392b", lane: "#ffffff", fog: "#bfe0ff", fogDensity: 0.6, light: 1, mountFar: "#86b0d4", mountNear: "#5a8a6c", sun: 0.8 },
    { name: "Tarde", skyTop: "#2f7dd6", skyBot: "#ffd59e", grass1: "#6a9f3a", grass2: "#5f8f33", road1: "#66656b", road2: "#616066", rumble1: "#ffffff", rumble2: "#c0392b", lane: "#ffffff", fog: "#f5d6a8", fogDensity: 0.8, light: 0.95, mountFar: "#9a8fb0", mountNear: "#5d6f45", sun: 0.6 },
    { name: "Pôr do sol", skyTop: "#3b1d5c", skyBot: "#ff7a45", grass1: "#3e5a26", grass2: "#36501f", road1: "#4b4550", road2: "#47414c", rumble1: "#e0d0c8", rumble2: "#9b2c2c", lane: "#f3e3d3", fog: "#ff8f5a", fogDensity: 1.1, light: 0.6, mountFar: "#7a3f6a", mountNear: "#3b2440", sun: 0.05 },
    { name: "Noite", skyTop: "#03040f", skyBot: "#131a3d", grass1: "#0b1a0e", grass2: "#09150b", road1: "#18181d", road2: "#16161b", rumble1: "#4a4a50", rumble2: "#3a1515", lane: "#5a5a60", fog: "#0d1230", fogDensity: 1.6, light: 0.15, mountFar: "#141838", mountNear: "#0b0e22", sun: -1 },
    { name: "Neblina", skyTop: "#3a3f4a", skyBot: "#7d8590", grass1: "#2c3a2c", grass2: "#283528", road1: "#3a3a40", road2: "#37373d", rumble1: "#8a8a90", rumble2: "#5a2a2a", lane: "#9a9aa0", fog: "#7d8590", fogDensity: 5.5, light: 0.35, mountFar: "#6a707b", mountNear: "#555b66", sun: -1 },
    { name: "Madrugada", skyTop: "#0b0d26", skyBot: "#3a2a5a", grass1: "#14241a", grass2: "#112016", road1: "#232329", road2: "#212127", rumble1: "#5a5a60", rumble2: "#4a1c1c", lane: "#6a6a70", fog: "#2a2148", fogDensity: 1.5, light: 0.25, mountFar: "#241c46", mountNear: "#16122e", sun: -1 },
];

// Nos dias pares, o meio-dia vira neve (pista escorregadia).
const SNOW_PHASE = { name: "Neve", skyTop: "#8fa6bd", skyBot: "#e8f0f7", grass1: "#f2f6fa", grass2: "#e3eaf1", road1: "#8a8f96", road2: "#858a91", rumble1: "#ffffff", rumble2: "#c0392b", lane: "#ffffff", fog: "#e8f0f7", fogDensity: 2.2, light: 0.9, mountFar: "#c6d3e0", mountNear: "#9fb0c2", sun: -1, snow: true };

// Nos dias ímpares a partir do 3º, a tarde vira chuva (pista molhada, com reflexos e menos aderência).
const RAIN_PHASE = { name: "Chuva", skyTop: "#3d4a5c", skyBot: "#8a97a8", grass1: "#355a3a", grass2: "#305234", road1: "#3c3f46", road2: "#393c43", rumble1: "#c8c8c8", rumble2: "#8f2a22", lane: "#d8d8d8", fog: "#7c8898", fogDensity: 2.4, light: 0.55, mountFar: "#66748a", mountNear: "#465468", sun: -1, rain: true };
const isSnowDay = (day) => day % 2 === 0;
const isRainDay = (day) => day % 2 === 1 && day >= 3;

const DAY_LEN = PHASES.length * PHASE_LEN;

// =====================================================================
// Utilitários
// =====================================================================

const storage = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* indisponível */ } },
};

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
const hexToRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hslToRgb = (h, s, l) => {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
};
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c, a = 1) => `rgba(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0}, ${a})`;
const wrapZ = (z) => ((z % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
// Distância relativa na pista circular, no intervalo (-L/2, L/2]
const relZ = (z) => {
    let d = wrapZ(z);
    if (d > TRACK_LEN / 2) d -= TRACK_LEN;
    return d;
};

// Paleta convertida para RGB (para interpolar entre fases)
const toPalette = (p) => {
    const out = { ...p };
    ["skyTop", "skyBot", "grass1", "grass2", "road1", "road2", "rumble1", "rumble2", "lane", "fog", "mountFar", "mountNear"]
        .forEach((k) => (out[k] = hexToRgb(p[k])));
    return out;
};
const PALETTES = PHASES.map(toPalette);
const SNOW_PALETTE = toPalette(SNOW_PHASE);
const RAIN_PALETTE = toPalette(RAIN_PHASE);
// Paleta da fase i num dia (meio-dia com neve nos dias pares, tarde com chuva nos ímpares a partir do 3º)
const phasePalette = (i, day) => (i === 2 && isSnowDay(day) ? SNOW_PALETTE : i === 3 && isRainDay(day) ? RAIN_PALETTE : PALETTES[i]);

const blendPalette = (a, b, t) => {
    const out = {};
    Object.keys(a).forEach((k) => {
        if (Array.isArray(a[k])) out[k] = mixRgb(a[k], b[k], t);
        else if (typeof a[k] === "number") out[k] = lerp(a[k], b[k], t);
        else out[k] = t < 0.5 ? a[k] : b[k];
    });
    out.snowAmount = (a.snow ? 1 - t : 0) + (b.snow ? t : 0);
    out.rainAmount = (a.rain ? 1 - t : 0) + (b.rain ? t : 0);
    return out;
};

// =====================================================================
// Pista procedural (retas e curvas suaves)
// =====================================================================

const segments = [];
const HOUSE_COLORS = [[236, 214, 170], [214, 120, 90], [150, 190, 220], [240, 240, 230], [170, 210, 150], [245, 200, 90]];

// Gerador pseudoaleatório com semente (a mesma pista toda vez)
const mulberry32 = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const buildTrack = () => {
    // curvas e morros com semente fixa; o resto (carros, árvores) continua variando
    const realRandom = Math.random;
    Math.random = mulberry32(TRACK_SEED);
    try { buildTrackShape(); } finally { Math.random = realRandom; }
    applyTunnel();
    placeScenery(true, false);
};

const buildTrackShape = () => {
    segments.length = 0;
    const add = (curve) => segments.push({ index: segments.length, curve });
    const addRoad = (enter, hold, leave, curve) => {
        for (let i = 0; i < enter; i++) add(easeIn(0, curve, i / enter));
        for (let i = 0; i < hold; i++) add(curve);
        for (let i = 0; i < leave; i++) add(easeInOut(curve, 0, i / leave));
    };
    addRoad(0, 120, 0, 0); // largada reta
    while (segments.length < TRACK_SEGS - 150) {
        const r = Math.random();
        if (r < 0.3) addRoad(0, Math.floor(rand(60, 160)), 0, 0);
        else {
            const curve = (Math.random() < 0.5 ? -1 : 1) * rand(1.5, 5.5);
            const len = Math.floor(rand(40, 110));
            addRoad(len, Math.floor(rand(40, 140)), len, curve);
        }
    }
    while (segments.length < TRACK_SEGS) add(0);
    segments.length = TRACK_SEGS; // a última curva pode passar do tamanho da pista

    // Ponte e túnel: as curvas vão ficando suaves antes de entrar (sem emenda brusca)
    [...BRIDGES, TUNNEL].forEach(({ from, to }) => {
        const ramp = 40;
        for (let i = from - ramp; i < to + ramp; i++) {
            const k = Math.min(1, Math.max(0, from - i) / ramp + Math.max(0, i - to) / ramp);
            segments[i].curve *= lerp(0.25, 1, k);
        }
    });
    segments.forEach((seg, i) => {
        const br = BRIDGES.find((b) => i >= b.from && i < b.to);
        seg.bridge = br ? br.kind : false;
        // barranco de terra nas margens do rio
        seg.bank = BRIDGES.some((b) => b.kind === "rio" && ((i >= b.from - BANK && i < b.from) || (i >= b.to && i < b.to + BANK)));
        seg.tunnel = false; // ligado por applyTunnel (opção Prédios e túnel)
    });

    // cenário de cada segmento: mistura de dois tipos (bA → bB) e o mar da praia
    const between = (stops, i) => {
        let k = 1;
        while (k < stops.length - 1 && stops[k][0] <= i) k++;
        const [a, va] = stops[k - 1], [b, vb] = stops[k];
        const t = b === a ? 0 : clamp((i - a) / (b - a), 0, 1);
        return [va, vb, t * t * (3 - 2 * t)];
    };
    segments.forEach((seg, i) => {
        const [bA, bB, t] = between(BIOME_STOPS, i);
        seg.bA = bA;
        seg.bB = bB;
        seg.bT = bA === bB ? 0 : t;
        const [s0, s1, st] = between(SEA_STOPS, i);
        seg.seaK = lerp(s0, s1, st);
    });

    buildHills();
};

// Subidas e descidas: pontos de controle (segmento, altura) ligados por curvas suaves. A largada, a ponte
// e o túnel ficam planos e a pista volta à altura zero no fim da volta (emenda sem degrau).
const buildHills = () => {
    const pts = [[0, 0], [150, 0]];
    let i = 150, h = 0;
    while (i < TRACK_SEGS - 420) {
        const r = Math.random();
        let len, target;
        if (r < 0.25) { len = Math.floor(rand(60, 140)); target = h; } // trecho reto, sem morro
        else if (r < 0.55) { len = Math.floor(rand(40, 70)); target = h + rand(10, 18) * SEG_LEN * (Math.random() < 0.6 ? 1 : -1); } // lombada
        else { len = Math.floor(rand(110, 220)); target = h + rand(25, 50) * SEG_LEN * (Math.random() < 0.5 ? 1 : -1); } // morro grande
        target = clamp(target, -45 * SEG_LEN, 70 * SEG_LEN);
        i += len;
        h = target;
        pts.push([i, h]);
        // lombada: sobe e logo desce (o carro da frente some atrás dela)
        if (r >= 0.25 && r < 0.55 && Math.random() < 0.7) {
            i += len;
            h = clamp(h - (h - pts[pts.length - 2][1]) * rand(0.7, 1.1), -45 * SEG_LEN, 70 * SEG_LEN);
            pts.push([i, h]);
        }
    }
    pts.push([TRACK_SEGS, 0]);
    const heightAt = (n) => {
        let k = 1;
        while (k < pts.length - 1 && pts[k][0] < n) k++;
        const [a, ha] = pts[k - 1], [b, hb] = pts[k];
        return b === a ? hb : easeInOut(ha, hb, clamp((n - a) / (b - a), 0, 1));
    };
    // Ponte e túnel planos: tira os pontos dentro do trecho (com folga) e prende a altura
    [...BRIDGES, TUNNEL].forEach(({ from, to }) => {
        const a = from - 25, b = to + 25;
        const ha = heightAt(a);
        for (let k = pts.length - 1; k >= 0; k--) if (pts[k][0] >= a && pts[k][0] <= b) pts.splice(k, 1);
        const at = pts.findIndex((p) => p[0] > b);
        pts.splice(at, 0, [a, ha], [b, ha]);
    });
    segments.forEach((seg, n) => (seg.hill = heightAt(n)));
};

/** Altura da pista no segmento i (0 com a opção Relevo plana). */
const segY = (i) => (settings.hills ? segments[((i % TRACK_SEGS) + TRACK_SEGS) % TRACK_SEGS].hill : 0);
/** Altura da pista no ponto z do mundo (interpolada dentro do segmento). */
const roadYAt = (z) => {
    if (!settings.hills) return 0;
    const w = wrapZ(z);
    const i = Math.floor(w / SEG_LEN);
    return lerp(segY(i), segY(i + 1), (w % SEG_LEN) / SEG_LEN);
};

// Túnel: nada à beira da pista (as luzes ficam nas paredes e no teto).
// Ponte: guarda-corpo dos dois lados, postes de luz e, de vez em quando, um barco na água.
const placeSpecial = (seg, i) => {
    if (seg.tunnel) return;
    seg.sprites.push({ type: "rail", offset: -1 }, { type: "rail", offset: 1 });
    if (i % 12 === 0) seg.sprites.push({ type: "lamp", offset: (i / 12) % 2 ? 1.28 : -1.28 });
    if (seg.bridge === "canal" && i % 37 === 5) seg.sprites.push({ type: "boat", offset: (Math.random() < 0.5 ? -1 : 1) * rand(3.5, 7), scale: rand(0.8, 1.2), color: Math.floor(Math.random() * HOUSE_COLORS.length) });
};

// Placa verde de distância (do lado oposto ao de uma oficina, se houver uma ali)
const distSign = (at, label, dist, side) => {
    const i = ((Math.round(at) % TRACK_SEGS) + TRACK_SEGS) % TRACK_SEGS;
    const seg = segments[i];
    seg.sprites = seg.sprites.filter((sp) => sp.type !== "tree" || Math.sign(sp.offset) !== side);
    seg.sprites.push({ type: "distSign", offset: side * 1.75, label, dist });
};

/** Peso de um tipo de cenário no segmento (0 a 1). */
const biomeWeight = (seg, kind) => (seg.bA === kind ? 1 - seg.bT : 0) + (seg.bB === kind ? seg.bT : 0);
/** Sorteia o tipo de cenário de um objeto conforme a mistura do segmento (a transição fica gradual). */
const pickBiome = (seg) => (Math.random() < seg.bT ? seg.bB : seg.bA);

// Vegetação de cada cenário nos mesmos lugares das árvores do campo
const placeBiome = (seg, i) => {
    const side = () => (Math.random() < 0.5 ? -1 : 1);
    const sea = seg.seaK > 0.5;
    if (i % 6 === 0) seg.sprites.push({ type: "post", offset: 1.25 }, { type: "post", offset: -1.25 });
    const plant = (offset) => {
        const kind = pickBiome(seg);
        const sc = rand(0.8, 1.25);
        if (kind === "praia") seg.sprites.push({ type: "palm", offset: offset < 0 && sea ? -rand(1.55, 1.8) : offset, scale: sc });
        else if (kind === "cerrado") seg.sprites.push({ type: Math.random() < 0.75 ? "cerradoTree" : "termite", offset, scale: sc });
        else if (kind === "caatinga") seg.sprites.push({ type: Math.random() < 0.45 ? "cactus" : "dryBush", offset, scale: sc });
        else if (!(offset < 0 && sea)) seg.sprites.push({ type: "tree", offset, scale: sc });
    };
    if (i % 11 === 0) plant(-rand(1.6, 3.4));
    if (i % 13 === 0) plant(rand(1.6, 3.4));
    // detalhes do chão: capim no cerrado, xique-xique e pedras na caatinga, guarda-sóis na areia
    if (i % 7 === 3) {
        const kind = pickBiome(seg);
        if (kind === "cerrado") seg.sprites.push({ type: "grass", offset: side() * rand(1.5, 4.2), scale: rand(0.7, 1.3) });
        else if (kind === "caatinga") seg.sprites.push({ type: Math.random() < 0.6 ? "xique" : "rock", offset: side() * rand(1.5, 4.4), scale: rand(0.6, 1.3) });
        else if (kind === "praia" && sea && seg.seaK > 0.8 && i % 14 === 3) seg.sprites.push({ type: "umbrella", offset: -rand(2.0, 2.45), color: Math.floor(Math.random() * 4) });
    }
    // barcos lá longe no mar
    if (seg.seaK > 0.7 && i % 31 === 11) seg.sprites.push({ type: "boat", offset: -rand(5.5, 10), scale: rand(0.8, 1.4), color: Math.floor(Math.random() * HOUSE_COLORS.length) });
    if (i % 97 === 0) seg.sprites.push({ type: "sign", offset: 1.6, dir: Math.sign(segments[Math.min(i + 30, segments.length - 1)].curve) });
};

// Cidade em bairros: casas → prédios baixos → arranha-céus (mais altos no centro) → prédios baixos → casas
const placeCity = (seg, i) => {
    const side = () => (Math.random() < 0.5 ? -1 : 1);
    const color = () => Math.floor(Math.random() * HOUSE_COLORS.length);
    if (i === CITY.from) seg.sprites.push({ type: "citySign", offset: 1.8, welcome: true, name: sceneryNames.city });
    if (i === CITY.to) seg.sprites.push({ type: "citySign", offset: 1.8, welcome: false, name: sceneryNames.city });
    const center = i >= CITY.towers && i < CITY.low2;
    if (!center && i % 6 === 0) seg.sprites.push({ type: "post", offset: 1.25 }, { type: "post", offset: -1.25 });
    if (i % 10 === 0) seg.sprites.push({ type: "lamp", offset: (i / 10) % 2 ? 1.4 : -1.4 });
    if (i < CITY.houses1 || i > CITY.to - 3) return;
    const houses = i < CITY.low1 || i >= CITY.houses2;
    if (houses) {
        if (i % 7 === 3) seg.sprites.push({ type: "house", offset: side() * rand(2.9, 3.9), scale: rand(0.85, 1.2), color: color(), roof: Math.random() < 0.5 });
        if (i % 9 === 0) seg.sprites.push({ type: "tree", offset: side() * rand(4.4, 5), scale: rand(0.8, 1.1) });
    } else if (!center) {
        // prédios baixos, um pouco mais altos perto do centro
        const near = i < CITY.towers ? (i - CITY.low1) / (CITY.towers - CITY.low1) : 1 - (i - CITY.low2) / (CITY.houses2 - CITY.low2);
        if (i % 4 === 2) seg.sprites.push({ type: "building", offset: (i % 8 === 2 ? 1 : -1) * rand(3.3, 4.1), floors: 2 + Math.floor(near * 2.5 + Math.random()), scale: rand(0.9, 1.1), color: color() });
    } else {
        // arranha-céus: crescem até o meio do centro e depois diminuem
        const t = (i - CITY.towers) / (CITY.low2 - CITY.towers);
        const bell = Math.sin(t * Math.PI);
        if (i % 4 === 3) seg.sprites.push({ type: "tower", offset: (i % 8 === 3 ? 1 : -1) * rand(2.9, 3.6), floors: 6 + Math.round(bell * 8 + Math.random() * 2), color: Math.floor(Math.random() * 4), scale: rand(0.9, 1.15) });
    }
};

// Objetos à beira da pista. Com trânsito misto a pista passa de tempos em tempos por um vilarejo:
// casas e prédios de 2 ou 3 andares bem afastados da pista e postes de luz no lugar das árvores.
// Nomes fictícios sorteados a cada partida (a cidade e os vilarejos)
const sceneryNames = { city: CITY_NAMES[0], villages: [] };
const placeScenery = (village, pits) => {
    sceneryNames.city = CITY_NAMES[Math.floor(Math.random() * CITY_NAMES.length)];
    sceneryNames.villages = [...VILLAGE_NAMES].sort(() => Math.random() - 0.5);
    segments.forEach((seg, i) => {
        seg.sprites = [];
        if (i < 10) return;
        if (seg.tunnel || seg.bridge) return placeSpecial(seg, i);
        if (i >= CITY.from && i <= CITY.to) return placeCity(seg, i);
        const inVillage = village && i > 200 && i % 520 < 150;
        if (!inVillage && (seg.bA !== "campo" || seg.bB !== "campo" || seg.seaK > 0)) return placeBiome(seg, i);
        if (i % 6 === 0) {
            seg.sprites.push({ type: "post", offset: -1.25 });
            seg.sprites.push({ type: "post", offset: 1.25 });
        }
        if (village && i > 200 && i % 520 < 150) {
            const k = i % 520;
            // placas de entrada e de saída do vilarejo
            const name = sceneryNames.villages[Math.floor(i / 520) % sceneryNames.villages.length];
            if (k === 2 || k === 147) seg.sprites.push({ type: "citySign", offset: 1.8, welcome: k === 2, name, small: true });
            if (k % 10 === 0) seg.sprites.push({ type: "lamp", offset: (k / 10) % 2 ? 1.4 : -1.4 });
            const sea = seg.seaK > 0.2; // vilarejo da praia: as casas ficam só do lado de terra
            if (k % 7 === 3) {
                const side = sea || Math.random() < 0.5 ? 1 : -1;
                const color = Math.floor(Math.random() * HOUSE_COLORS.length);
                if (Math.random() < 0.35) seg.sprites.push({ type: "building", offset: side * rand(3.4, 4.3), floors: Math.random() < 0.5 ? 2 : 3, scale: rand(0.9, 1.1), color });
                else seg.sprites.push({ type: "house", offset: side * rand(2.9, 3.9), scale: rand(0.85, 1.2), color, roof: Math.random() < 0.5 });
            }
            if (k % 23 === 0) seg.sprites.push({ type: sea ? "palm" : "tree", offset: (sea || Math.random() < 0.5 ? 1 : -1) * rand(4.6, 5.2), scale: rand(0.8, 1.1) });
            if (sea && k % 29 === 7) seg.sprites.push({ type: "boat", offset: -rand(5.5, 9), scale: rand(0.8, 1.3), color: Math.floor(Math.random() * HOUSE_COLORS.length) });
            return;
        }
        if (i % 11 === 0) seg.sprites.push({ type: "tree", offset: -rand(1.6, 3.4), scale: rand(0.8, 1.3) });
        if (i % 13 === 0) seg.sprites.push({ type: "tree", offset: rand(1.6, 3.4), scale: rand(0.8, 1.3) });
        if (i % 97 === 0) seg.sprites.push({ type: "sign", offset: Math.random() < 0.5 ? -1.6 : 1.6, dir: Math.sign(segments[Math.min(i + 30, segments.length - 1)].curve) });
    });
    segments.forEach((seg) => (seg.pit = 0));
    // placas de distância da ponte e do túnel
    distSign(BRIDGE.from - SEGS_PER_KM, "PONTE", "1 km", 1);
    distSign(BRIDGE.from - Math.round(SEGS_PER_KM * 0.3), "PONTE", "300 m", 1);
    distSign(BRIDGES[1].from - Math.round(SEGS_PER_KM * 0.3), "RIO", "300 m", 1);
    distSign(TUNNEL.from - SEGS_PER_KM, "TÚNEL", "1 km", 1);
    distSign(TUNNEL.from - Math.round(SEGS_PER_KM * 0.3), "TÚNEL", "300 m", 1);
    if (!pits) return;
    PITS.forEach(({ at, side }) => {
        // tira árvores, postes e placas do lado da oficina
        for (let i = at - 8; i < at + PIT_LEN + 8; i++) {
            const seg = segments[i];
            seg.sprites = seg.sprites.filter((sp) => Math.sign(sp.offset) !== side);
            if (i >= at && i < at + PIT_LEN) seg.pit = side;
        }
        segments[at - 130].sprites.push({ type: "pitSign", offset: side * 1.5 });
        distSign(at - SEGS_PER_KM / 2, "OFICINA", "500 m", side);
        segments[at + Math.round(PIT_LEN * 0.55)].sprites.push({ type: "garage", offset: side * 2.75 });
    });
};

/** Largura do pátio da oficina no segmento i (0 fora dela; cresce na entrada e diminui na saída). */
const pitWidth = (i) => {
    const seg = segments[i % TRACK_SEGS];
    if (!seg.pit) return 0;
    const pit = PITS.find((pt) => seg.pit === pt.side && i >= pt.at && i < pt.at + PIT_LEN);
    if (!pit) return 0;
    const k = Math.min(1, (i - pit.at + 1) / PIT_RAMP, (pit.at + PIT_LEN - i) / PIT_RAMP);
    return PIT_WIDE * k;
};

// =====================================================================
// Montanhas e estrelas (geradas uma vez)
// =====================================================================

const makeRidge = (points, minH, maxH) => {
    const ridge = [];
    for (let i = 0; i <= points; i++) ridge.push(rand(minH, maxH));
    ridge[points] = ridge[0]; // emenda sem costura ao repetir
    return ridge;
};
const RIDGE_FAR = makeRidge(24, 0.25, 1);
const RIDGE_NEAR = makeRidge(16, 0.15, 0.7);
const STARS = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random() * 0.9, r: rand(0.4, 1.4), tw: rand(0, 6) }));

// Nuvens: de vez em quando uma nuvem surge, fica um tempo andando com o vento e some suavemente.
// age < 0 é o tempo de espera (céu sem aquela nuvem); depois de "life" segundos ela some e volta a esperar.
const CLOUD_FADE = 6; // segundos para aparecer e para sumir
const makeCloud = (first = false) => {
    const puffs = [];
    const n = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : i / (n - 1);
        puffs.push({
            dx: (t - 0.5) * 2.6 + rand(-0.15, 0.15),
            dy: -Math.sin(t * Math.PI) * rand(0.16, 0.36),
            r: rand(0.38, 0.6) * (0.78 + Math.sin(t * Math.PI) * 0.38),
        });
    }
    return {
        x: Math.random(),
        y: rand(0.15, 0.62),
        size: rand(0.7, 1.35),
        drift: rand(0.004, 0.012) * (Math.random() < 0.5 ? -1 : 1),
        life: rand(22, 45),
        age: first ? rand(-25, 30) : -rand(8, 35),
        puffs,
    };
};
const CLOUDS = Array.from({ length: 6 }, () => makeCloud(true));

const updateClouds = (dt) => {
    CLOUDS.forEach((c, i) => {
        c.age += dt;
        c.x += c.drift * dt * 0.1;
        if (c.age > c.life) CLOUDS[i] = makeCloud();
    });
};

// =====================================================================
// Som (motor grave e suave, sem o "zumbido" estridente)
// =====================================================================

const sound = {
    ctx: null,
    master: null,
    engine: null,
    enabled: storage.get(SOUND_KEY) !== "0",

    ensure() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            this.ctx = new AC();
            this.master = this.ctx.createGain();
            this.master.gain.value = this.enabled ? 0.5 : 0;
            this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === "suspended") this.ctx.resume();
        return this.ctx;
    },

    // Motor: dois osciladores graves (dente de serra + triângulo uma oitava abaixo) passando por um
    // filtro passa-baixa que abre com a rotação, mais um ronco de ruído filtrado. Volume baixo.
    startEngine() {
        const ctx = this.ensure();
        if (!ctx || this.engine) return;
        const saw = ctx.createOscillator();
        saw.type = "sawtooth";
        const sub = ctx.createOscillator();
        sub.type = "triangle";
        const lfo = ctx.createOscillator(); // leve vibração do motor
        lfo.frequency.value = 9;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 1.2;
        lfo.connect(lfoGain);
        lfoGain.connect(saw.frequency);
        lfoGain.connect(sub.frequency);

        const sawGain = ctx.createGain();
        sawGain.gain.value = 0.35;
        const subGain = ctx.createGain();
        subGain.gain.value = 0.8;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.Q.value = 0.6;
        filter.frequency.value = 200;

        // Ronco: ruído filtrado bem grave
        const noiseLen = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = "lowpass";
        noiseFilter.frequency.value = 140;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.05;

        const out = ctx.createGain();
        out.gain.value = 0;

        saw.connect(sawGain).connect(filter);
        sub.connect(subGain).connect(filter);
        noise.connect(noiseFilter).connect(noiseGain).connect(filter);
        filter.connect(out).connect(this.master);

        [saw, sub, lfo, noise].forEach((n) => n.start());
        this.engine = { saw, sub, filter, out, noiseGain, nodes: [saw, sub, lfo, noise] };
    },

    updateEngine(speedRatio, offroad, running) {
        if (!this.engine) return;
        const t = this.ctx.currentTime;
        // Rotação simulada com 5 marchas
        const gears = 5;
        const g = Math.min(gears - 1, Math.floor(speedRatio * gears));
        const inGear = speedRatio * gears - g;
        const rpm = 0.3 + 0.7 * clamp(inGear, 0, 1);
        const freq = 34 + rpm * 48 + g * 5;
        this.engine.saw.frequency.setTargetAtTime(freq, t, 0.06);
        this.engine.sub.frequency.setTargetAtTime(freq / 2, t, 0.06);
        this.engine.filter.frequency.setTargetAtTime(170 + rpm * 520 + speedRatio * 200, t, 0.08);
        this.engine.noiseGain.gain.setTargetAtTime(offroad ? 0.35 : 0.05 + speedRatio * 0.05, t, 0.1);
        this.engine.out.gain.setTargetAtTime(running ? 0.16 + speedRatio * 0.08 : 0, t, 0.15);
    },

    noise(duration, freq, gain, decay = 5, type = "lowpass") {
        const ctx = this.ensure();
        if (!ctx) return;
        const len = Math.floor(ctx.sampleRate * duration);
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * decay);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = gain;
        src.connect(f).connect(g).connect(this.master);
        src.start();
    },

    tone(freq, duration, gain = 0.1, delay = 0, type = "triangle") {
        const ctx = this.ensure();
        if (!ctx) return;
        const t = ctx.currentTime + delay;
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        o.connect(g).connect(this.master);
        o.start(t);
        o.stop(t + duration + 0.05);
    },

    scrape() {
        // metal raspando no concreto
        this.noise(0.18, 2600, 0.22, 3, "bandpass");
        this.tone(rand(600, 900), 0.12, 0.03, 0, "triangle");
    },
    bump() {
        this.noise(0.25, 400, 0.5, 7);
        this.tone(55, 0.2, 0.25, 0, "sine");
    },
    crash() {
        this.noise(0.6, 900, 0.9, 6);
        this.tone(60, 0.35, 0.4, 0, "sine");
    },
    pass() {
        this.noise(0.25, 1800, 0.12, 5, "bandpass");
    },
    goal() {
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 0.12, i * 0.1));
    },
    newDay() {
        [392, 523, 659].forEach((f, i) => this.tone(f, 0.35, 0.1, i * 0.14));
    },
    nitro() {
        this.noise(0.9, 700, 0.35, 2.5, "bandpass");
        this.tone(160, 0.5, 0.08, 0, "sawtooth");
    },
    beep(go) {
        this.tone(go ? 880 : 440, go ? 0.5 : 0.22, 0.13, 0, "triangle");
    },
    gameOver() {
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, 0.12, i * 0.2));
    },
    repair() {
        // chave catraca e um sininho
        for (let i = 0; i < 4; i++) this.tone(900, 0.04, 0.06, i * 0.08, "triangle");
        [659, 880, 1175].forEach((f, i) => this.tone(f, 0.25, 0.1, 0.36 + i * 0.09));
    },
    wreck() {
        // estouro do motor e o chiado do vapor saindo
        this.noise(0.5, 300, 0.5, 1, "lowpass");
        this.noise(1.6, 2500, 0.18, 0.6, "bandpass");
        this.tone(70, 0.7, 0.12, 0, "sawtooth");
    },

    // Buzina de dois tons (fica tocando enquanto o botão/tecla estiver pressionado)
    hornStart() {
        const ctx = this.ensure();
        if (!ctx || this.horn) return;
        const out = ctx.createGain();
        out.gain.setValueAtTime(0.0001, ctx.currentTime);
        out.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 0.03);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1800;
        const oscs = [370, 466].map((f) => {
            const o = ctx.createOscillator();
            o.type = "sawtooth";
            o.frequency.value = f;
            o.connect(filter);
            o.start();
            return o;
        });
        filter.connect(out).connect(this.master);
        this.horn = { out, oscs, started: ctx.currentTime };
    },
    hornStop() {
        if (!this.horn) return;
        const { out, oscs, started } = this.horn;
        this.horn = null;
        const t = Math.max(this.ctx.currentTime, started + 0.25); // um toque rápido ainda soa um pouquinho
        out.gain.setValueAtTime(0.16, t);
        out.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        oscs.forEach((o) => o.stop(t + 0.1));
    },
    // Chuva: chiado contínuo (ruído filtrado) com o volume conforme a intensidade
    updateRain(amount) {
        if (!this.ctx || (!this.rain && amount <= 0.01)) return;
        if (!this.rain) {
            const ctx = this.ctx;
            const len = ctx.sampleRate * 2;
            const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = buffer.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.loop = true;
            const hp = ctx.createBiquadFilter();
            hp.type = "bandpass";
            hp.frequency.value = 2600;
            hp.Q.value = 0.4;
            const gain = ctx.createGain();
            gain.gain.value = 0;
            src.connect(hp).connect(gain).connect(this.master);
            src.start();
            this.rain = gain;
        }
        this.rain.gain.setTargetAtTime(amount * 0.09, this.ctx.currentTime, 0.4);
    },
    thunder() {
        this.noise(2.2, 160, 0.55, 2.2, "lowpass");
        this.tone(45, 1.2, 0.12, 0.1, "sine");
    },

    toggle() {
        this.enabled = !this.enabled;
        storage.set(SOUND_KEY, this.enabled ? "1" : "0");
        // sem corte seco (estalo): o volume desliza para o novo valor
        if (this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.5 : 0, this.ctx.currentTime, 0.015);
    },
};

/** Vibração do celular (opção do menu): batida, nitro e carro quebrado. */
const vibrate = (pattern) => {
    if (!settings.vibrate || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch { /* sem suporte */ }
};

// =====================================================================
// Estado
// =====================================================================

const best = (() => {
    const empty = { km: 0, day: 0, race: 0, medals: {} }; // medals: { corrida: melhor posição }
    try {
        const saved = { ...empty, ...JSON.parse(storage.get(BEST_KEY)) };
        saved.medals = saved.medals || {};
        return saved;
    } catch { return empty; }
})();

const state = {
    phase: "start", // start | countdown | playing | paused | dayDone | over | victory | finished
    resumePhase: "playing", // fase para onde a pausa volta
    mode: "endurance", // endurance | race
    position: 0,
    dist: 0, // distância total da câmera (sem dar a volta na pista)
    playerX: 0,
    speed: 0,
    day: 1,
    dayTime: 0,
    passed: 0,
    quota: BASE_QUOTA,
    goalReached: false,
    km: 0,
    dayResult: null, // resumo do dia que acabou de terminar
    // Corrida
    level: 1,
    startZ: 0, // linha de largada (z do mundo, sem dar a volta)
    finishZ: 0, // linha de chegada
    raceUnits: 0,
    raceKm: 0,
    countdown: 0,
    raceTime: 0,
    finishPos: 0,
    lapsTotal: 0, // 0 = corrida por distância
    lap: 1,
    lines: [], // linhas da corrida: largada, voltas e chegada
    newMedal: false,
    nitro: 0, // carga do nitro (0 a 1)
    nitroOn: false,
    needle: 0, // ponteiro do velocímetro analógico (km/h, suavizado)
    bgOffset: 0,
    shake: 0,
    crashTimer: 0,
    hits: 0, // batidas que amassaram o carro (com a opção Batidas até quebrar)
    dents: [], // amassados desenhados na carroceria: { x, y, r } (frações do carro)
    scratches: [], // riscos de raspar na parede: { x, y, len } (frações do carro)
    revHold: 0, // tempo segurando o freio parado (para engatar a ré)
    scrapeT: 0, // raspando na parede (para o som e as faíscas)
    wreck: 0, // > 0: o carro quebrou e está parando (segundos que faltam para o fim)
    overReason: "", // "wreck" = fim porque o carro quebrou
    time: 0,
    steer: 0,
    cars: [],
    particles: [],
    popups: [],
    drops: [], // gotas de chuva escorrendo na tela
    flash: 0, // clarão do relâmpago
    thunderIn: 10,
    inTunnel: 0, // 0 a 1: quanto o jogador está dentro do túnel (para escurecer e ligar os faróis)
    playerY: 0, // altura da pista sob o carro do jogador
    palette: PALETTES[0],
};

const input = { left: false, right: false, gas: false, brake: false };
// Mouse/dedo: x = posição desejada na pista (null = sem controle pelo ponteiro);
// botão esquerdo acelera e o direito freia.
const pointer = { x: null, gas: false, brake: false };
const braking = () => input.brake || pointer.brake;

// Número do i-ésimo carro adversário (1, 2, 3... pulando o número do jogador)
const rivalNumber = (i) => {
    const n = i + 1;
    return n >= playerCar().number ? n + 1 : n;
};

const createCars = () => {
    state.cars = [];
    for (let i = 0; i < N_CARS; i++) {
        const z = PLAYER_Z + 3000 + (i / N_CARS) * (TRACK_LEN - 6000) + rand(-400, 400);
        const hue = rand(0, 360);
        state.cars.push({
            rgb: hslToRgb(hue, rand(0.55, 0.85), rand(0.42, 0.58)),
            number: rivalNumber(i),
            z: wrapZ(z),
            dist: z,
            accel: 0.15,
            offset: LANES[Math.floor(Math.random() * 3)] + rand(-0.08, 0.08),
            speed: 0,
            cruise: MAX_SPEED * rand(0.22, 0.5), // velocidade que o carro gosta de andar
            target: 0, // faixa de destino (offset)
            bump: 0, // segundos balançando depois de uma batida
            lastRel: 0,
        });
        // Trânsito misto: alguns caminhões e ônibus, mais lentos e mais largos.
        if (state.mode === "endurance" && state.traffic === "misto" && i % HEAVY_EVERY === 3) {
            const car = state.cars[state.cars.length - 1];
            car.kind = (i / HEAVY_EVERY) % 2 < 1 ? "truck" : "bus";
            car.wide = HEAVY_WIDE;
            car.cruise = MAX_SPEED * rand(0.2, 0.32);
            car.accel = 0.08;
            if (car.kind === "bus") car.rgb = [[230, 180, 40], [60, 130, 210], [220, 70, 60], [240, 240, 240]][Math.floor(Math.random() * 4)];
        }
    }
    state.cars.forEach((car) => {
        car.speed = car.cruise;
        car.target = car.offset;
    });
};

// Corrida: rivais no grid atrás da linha de largada, todos parados. O jogador larga na última fila.
const createRivals = (level) => {
    state.cars = [];
    const rows = Math.ceil((N_RIVALS + 1) / 3);
    state.startZ = PLAYER_Z + SEG_LEN * (1 + GRID_ROW_GAP * (rows - 1));
    const base = Math.min(0.9, 0.6 + 0.035 * (level - 1));
    let slot = 0;
    for (let i = 0; i < N_RIVALS; i++) {
        // a última fila tem o jogador no meio
        if (Math.floor(slot / 3) === rows - 1 && slot % 3 === 1) slot++;
        const row = Math.floor(slot / 3);
        const lane = LANES[slot % 3];
        slot++;
        const z = state.startZ - SEG_LEN * (1 + GRID_ROW_GAP * row);
        const hue = (i * 360) / N_RIVALS + rand(-10, 10);
        state.cars.push({
            rgb: hslToRgb(hue, rand(0.6, 0.85), rand(0.42, 0.56)),
            number: rivalNumber(i),
            z: wrapZ(z),
            dist: z,
            offset: lane,
            target: lane,
            speed: 0,
            cruise: MAX_SPEED * Math.min(0.98, base + rand(0, 0.22)),
            accel: 0.2,
            bump: 0,
            lastRel: 0,
        });
    }
};

const quotaFor = (day) => Math.round((BASE_QUOTA + QUOTA_STEP * (day - 1)) * (QUOTA_FACTORS[state.quotaLvl] || 1));
// Dias da prova de resistência (Infinity = sem fim) e texto "dia X de Y".
const totalDays = () => state.maxDays || settings.days || Infinity;
const dayOf = (d) => (Number.isFinite(totalDays()) ? `${d}/${totalDays()}` : `${d}`);
const dayOfLong = (d) => (Number.isFinite(totalDays()) ? `dia ${d} de ${totalDays()}` : `dia ${d}`);

const resetCommon = () => {
    Object.assign(state, {
        position: 0,
        dist: 0,
        playerX: 0,
        speed: 0,
        dayTime: 0,
        km: 0,
        shake: 0,
        crashTimer: 0,
        hits: 0,
        dents: [],
        scratches: [],
        revHold: 0,
        scrapeT: 0,
        wreck: 0,
        overReason: "",
        steer: 0,
        particles: [],
        popups: [],
        dayResult: null,
        nitro: 0,
        nitroOn: false,
        pitWarn: 0,
        drops: [],
        flash: 0,
        thunderIn: rand(6, 14),
        signal: 0, // seta do jogador: -1 esquerda, 1 direita
        signalT: 0,
        signalX: 0,
        highBeam: false,
        lapStart: 0,
        lapTimes: [],
        newLapRecord: false,
        newAch: [], // conquistas desta partida (aparecem na tela final)
        seenZones: new Set(),
        prevTunnel: false,
        tunnelNitro: false,
        dayHits: 0,
        sawRain: false,
        sawSnow: false,
    });
};

// ---------- Conquistas (ficam salvas no aparelho) ----------
const ACHIEVEMENTS = [
    { id: "vitoria", icon: "🥇", name: "Primeira vitória", desc: "Chegue em 1º lugar numa corrida." },
    { id: "campeao", icon: "🏆", name: "Campeão", desc: "Vença a prova de resistência de 7 dias (ou mais)." },
    { id: "perfeito", icon: "✨", name: "Dia perfeito", desc: "Complete um dia da resistência sem bater." },
    { id: "cem", icon: "🚗", name: "100 ultrapassagens", desc: "Ultrapasse 100 carros (somando as partidas)." },
    { id: "mil", icon: "🏎️", name: "1.000 ultrapassagens", desc: "Ultrapasse 1.000 carros (somando as partidas)." },
    { id: "velocidade", icon: "⚡", name: "300 km/h", desc: "Passe de 300 km/h (com o nitro)." },
    { id: "tunel", icon: "🔥", name: "Foguete no túnel", desc: "Atravesse o túnel inteiro com o nitro ligado." },
    { id: "chuva", icon: "🌧️", name: "Vitória na chuva", desc: "Vença uma corrida que teve chuva." },
    { id: "neve", icon: "❄️", name: "Vitória na neve", desc: "Vença uma corrida que teve neve." },
    { id: "turista", icon: "🗺️", name: "Turista", desc: "Passe pelo campo, ponte, praia, caatinga, túnel e cidade numa só partida." },
    { id: "mecanico", icon: "🔧", name: "Mecânico", desc: "Conserte o carro numa oficina." },
    { id: "buzina", icon: "📯", name: "Abre-alas", desc: "Faça 10 carros darem passagem com a buzina." },
    { id: "seta", icon: "↔️", name: "Motorista educado", desc: "Dê seta e mude de faixa 10 vezes." },
];
const ach = (() => {
    const empty = { got: {}, passes: 0, honks: 0, signals: 0 };
    try { return { ...empty, ...JSON.parse(storage.get(ACH_KEY)) }; } catch { return empty; }
})();
const saveAch = () => storage.set(ACH_KEY, JSON.stringify(ach));
const unlock = (id) => {
    if (ach.got[id]) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    ach.got[id] = Date.now();
    saveAch();
    state.newAch.push(a);
    popup(`🏅 ${a.name}`, "#ffd36b");
    [784, 988, 1319].forEach((f, i) => sound.tone(f, 0.22, 0.09, i * 0.08));
    renderAchievements();
};
/** Lista de conquistas no menu (as que faltam aparecem apagadas). */
function renderAchievements() {
    const box = document.getElementById("ach");
    if (!box) return;
    const n = ACHIEVEMENTS.filter((a) => ach.got[a.id]).length;
    box.querySelector("summary").textContent = `🏅 Conquistas (${n} de ${ACHIEVEMENTS.length})`;
    const list = box.querySelector(".ach-list");
    list.innerHTML = "";
    ACHIEVEMENTS.forEach((a) => {
        const li = document.createElement("li");
        li.className = ach.got[a.id] ? "got" : "";
        const icon = document.createElement("span");
        icon.className = "ach-icon";
        icon.textContent = ach.got[a.id] ? a.icon : "🔒";
        const txt = document.createElement("span");
        const b = document.createElement("b");
        b.textContent = a.name;
        txt.append(b, document.createElement("br"), a.desc);
        li.append(icon, txt);
        list.append(li);
    });
}

let bestLap = Number(storage.get(BEST_LAP_KEY)) || 0; // melhor volta (segundos; 0 = nenhuma)

const startRace = (level) => {
    resetCommon();
    const laps = settings.laps; // 0 = por distância
    const raceUnits = laps ? laps * TRACK_LEN : raceKmFor(level) / KM_PER_UNIT;
    Object.assign(state, {
        mode: "race",
        phase: "countdown",
        level,
        day: level, // nas corridas pares o meio-dia tem neve
        dayTime: RACE_START_PHASE[(level - 1) % RACE_START_PHASE.length] * PHASE_LEN,
        raceKm: Math.round(raceUnits * KM_PER_UNIT * 10) / 10,
        raceUnits,
        lapsTotal: laps,
        lap: 1,
        newMedal: false,
        countdown: COUNTDOWN,
        raceTime: 0,
        finishPos: 0,
        passed: 0,
        goalReached: false,
    });
    placeScenery(true, settings.damage > 0);
    createRivals(level);
    state.finishZ = state.startZ + state.raceUnits;
    // Linhas pintadas na pista: largada, uma por volta e chegada (todas no mesmo ponto no modo voltas)
    state.lines = [{ z: state.startZ, kind: "start" }];
    for (let k = 1; k < laps; k++) {
        state.lines.push({ z: state.startZ + k * TRACK_LEN, kind: "lap", label: k + 1 === laps ? "ÚLTIMA VOLTA" : `VOLTA ${k + 1}` });
    }
    state.lines.push({ z: state.finishZ, kind: "finish" });
    state.cars.forEach((car) => (car.lastRel = relZ(car.z - (state.position + PLAYER_Z))));
    sound.startEngine();
    sound.beep(false);
};

const resetGame = (quiet = false) => {
    resetCommon();
    Object.assign(state, {
        mode: "endurance",
        phase: "playing",
        maxDays: settings.days || Infinity,
        quotaLvl: settings.quota,
        traffic: settings.traffic,
        position: 0,
        playerX: 0,
        speed: 0,
        day: 1,
        dayTime: 0,
        passed: 0,
        quota: quotaFor(1),
        goalReached: false,
        km: 0,
        shake: 0,
        crashTimer: 0,
        particles: [],
        popups: [],
    });
    placeScenery(true, settings.damage > 0); // vilarejos sempre (o trânsito misto só traz caminhões e ônibus)
    state.quota = quotaFor(1);
    createCars();
    state.cars.forEach((car) => (car.lastRel = relZ(car.z - (state.position + PLAYER_Z))));
    sound.startEngine();
    if (quiet) return;
    popup("DIA 1", "#ffd36b");
    sound.newDay();
};

const popup = (text, color = "#ffffff") => state.popups.push({ text, color, t: 0 });

// =====================================================================
// Atualização
// =====================================================================

const currentPalette = () => {
    const time = state.dayTime % DAY_LEN; // no resumo do fim do dia o relógio fica parado no fim
    const phaseIdx = Math.floor(time / PHASE_LEN) % PHASES.length;
    const within = time - phaseIdx * PHASE_LEN;
    const a = phasePalette(phaseIdx, state.day);
    const b = phasePalette((phaseIdx + 1) % PHASES.length, state.day);
    const t = within > PHASE_LEN - BLEND ? (within - (PHASE_LEN - BLEND)) / BLEND : 0;
    return blendPalette(a, b, t);
};

const findSegment = (z) => segments[Math.floor(wrapZ(z) / SEG_LEN) % TRACK_SEGS];

const addParticle = (p) => state.particles.push(p);

const update = (dt) => {
    state.time += dt;
    if (state.phase !== "paused") {
        updateClouds(dt);
        updateSky(dt);
    }
    state.popups.forEach((p) => (p.t += dt));
    state.popups = state.popups.filter((p) => p.t < 2);
    updateParticles(dt);
    state.palette = currentPalette();
    const here = state.position + PLAYER_Z;
    state.playerY = roadYAt(here);
    state.inTunnel = lerp(state.inTunnel, findSegment(here).tunnel ? 1 : 0, Math.min(1, dt * 5));
    updateWeather(dt);

    // Ponteiro do velocímetro: segue a velocidade com um pouco de atraso
    const kmhNow = (Math.abs(state.speed) / MAX_SPEED) * KMH_AT_MAX;
    state.needle = lerp(state.needle, kmhNow, Math.min(1, dt * 8));

    const running = state.phase === "playing";
    const countdown = state.phase === "countdown";
    sound.updateEngine(Math.abs(state.speed) / MAX_SPEED, Math.abs(state.playerX) > 1, running || countdown);
    if (countdown) {
        // Farol vermelho: ninguém sai do lugar. Um bipe por segundo; no zero, verde.
        const before = Math.ceil(state.countdown);
        state.countdown -= dt;
        if (state.countdown <= 0) {
            state.countdown = 0;
            state.phase = "playing";
            popup("VAI!", "#5dff8a");
            sound.beep(true);
        } else if (Math.ceil(state.countdown) !== before) {
            sound.beep(false);
        }
        return;
    }
    if (state.phase === "podium") {
        // Cerimônia: confete caindo e, depois de alguns segundos, o menu
        state.podiumT += dt;
        for (let i = 0; i < 3; i++) {
            addParticle({
                kind: "confetti", x: rand(0, view.w), y: -10, vx: rand(-40, 40), vy: rand(90, 190), life: 5,
                size: rand(3, 6), color: hslToRgb(rand(0, 360), 0.85, 0.6), spin: rand(0, 6),
            });
        }
        if (state.podiumT >= PODIUM_TIME) state.phase = "finished";
        return;
    }
    if (!running) return;

    const pal = state.palette;
    const playerSeg = findSegment(state.position + PLAYER_Z);
    const speedRatio = Math.abs(state.speed) / MAX_SPEED;
    // parado ou bem devagar, ainda dá para manobrar um pouco (para sair da frente de uma parede)
    const dx = dt * 2 * Math.max(speedRatio, CRAWL);
    // neve: menos aderência; chuva: um pouco menos (no túnel a pista está seca)
    const grip = 1 - 0.45 * pal.snowAmount - 0.22 * pal.rainAmount * (1 - state.inTunnel);
    const wrecked = state.wreck > 0;
    const crashed = state.crashTimer > 0 || wrecked;
    state.crashTimer = Math.max(0, state.crashTimer - dt);
    bumpCool = Math.max(0, bumpCool - dt);

    // Direção (com leve inércia, mais forte na neve)
    // A sensibilidade muda a rapidez com que o carro vai para o lado (e a resposta do volante).
    const keySteer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const pointerSteer = pointer.x === null ? 0 : clamp((pointer.x - state.playerX) * 3 * steerK(), -1, 1);
    const target = crashed ? 0 : keySteer || pointerSteer;
    if (steerSens >= STEER_IMMEDIATE) state.steer = target; // direção imediata: sem inércia
    else state.steer = lerp(state.steer, target, Math.min(1, dt * (6 * grip + 2) * Math.sqrt(steerSens)));
    state.playerX += state.steer * dx * (0.6 + 0.4 * grip) * steerK();
    state.playerX -= dt * 2 * speedRatio * speedRatio * playerSeg.curve * CENTRIFUGAL;

    // Aceleração
    const prevSpeed = state.speed;
    if (crashed) state.nitroOn = false;
    if (state.nitroOn) {
        state.nitro = Math.max(0, state.nitro - dt / NITRO_DURATION);
        if (state.nitro <= 0) state.nitroOn = false;
    } else {
        state.nitro = Math.min(1, state.nitro + NITRO_IDLE * dt);
    }

    // Ré: parado, segurando o freio (↓ ou a parte de baixo da tela) por um instante, o carro anda para trás.
    const toward0 = (v, a) => (v > 0 ? Math.max(0, v - a) : Math.min(0, v + a));
    const gas = input.gas || pointer.gas;
    if (braking() && !gas && state.speed <= 0 && !crashed) state.revHold += dt;
    else if (!braking() || gas) state.revHold = 0;
    if (wrecked) state.speed = toward0(state.speed, -BRAKE * 0.45 * dt); // quebrado: o carro vai parando
    else if (crashed) state.speed = toward0(state.speed, -DECEL * dt);
    else if (state.speed < 0 && gas) state.speed = Math.min(0, state.speed - BRAKE * dt); // de ré, acelerar freia
    else if (state.nitroOn) state.speed += ACCEL * 1.8 * dt; // o nitro empurra mesmo sem acelerar
    else if (gas) state.speed += ACCEL * dt;
    else if (braking()) {
        if (state.speed > 0) state.speed = Math.max(0, state.speed + BRAKE * dt);
        else if (state.revHold >= REVERSE_HOLD) state.speed -= ACCEL * 0.5 * dt;
    } else state.speed = toward0(state.speed, -DECEL * dt);
    // Subidas seguram um pouco o carro e as descidas empurram (só com a opção Relevo com morros)
    if (settings.hills && !crashed && state.speed > 0) {
        const slope = (segY(playerSeg.index + 1) - segY(playerSeg.index)) / SEG_LEN;
        state.speed -= slope * MAX_SPEED * 0.12 * dt;
    }

    // No pátio da oficina o chão é asfaltado: não perde velocidade como na grama.
    const pitW = pitWidth(playerSeg.index);
    const onPit = pitW > 0 && state.playerX * playerSeg.pit > 1 && Math.abs(state.playerX) < 1 + pitW + CAR_HALF;
    // dentro do túnel e na ponte o acostamento também é pavimentado
    const offroad = Math.abs(state.playerX) > 1 && !onPit && !playerSeg.tunnel && !playerSeg.bridge;
    if (offroad && state.speed > OFFROAD_LIMIT) state.speed += OFFROAD_DECEL * dt;
    // Acabando o nitro, a velocidade volta ao normal aos poucos
    const cap = state.nitroOn ? NITRO_MAX_SPEED : Math.max(MAX_SPEED, prevSpeed - MAX_SPEED * 0.4 * dt);
    state.speed = clamp(state.speed, -REVERSE_MAX, cap);
    state.playerX = clamp(state.playerX, -2.4, 2.4);

    // Paredes do túnel e guarda-corpo da ponte: o carro raspa, mas não atravessa.
    // Chegando de fora da largura deles, bate de frente e para.
    const step = state.speed * dt;
    const blocked = hitAhead(step);
    if (blocked) {
        hitWall(blocked);
    }
    const wallSeg = findSegment(state.position + PLAYER_Z + (blocked ? 0 : step));
    const lim = wallLimit(wallSeg);
    if (lim && Math.abs(state.playerX) > lim) {
        const side = Math.sign(state.playerX);
        const push = state.steer * side > 0.05; // ainda virando para a parede
        state.playerX = side * lim;
        scrapeWall(side, push, dt, wallSeg);
    } else state.scrapeT = Math.max(0, state.scrapeT - dt);

    // Fundo acompanha as curvas
    state.bgOffset += playerSeg.curve * speedRatio * dt * 0.05;

    const move = blocked ? 0 : state.speed * dt;
    state.position = wrapZ(state.position + move);
    state.dist += move;
    state.km += Math.abs(move) * KM_PER_UNIT;

    // Partículas do carro
    const carScreen = playerScreen();
    if (offroad && state.speed > 500) {
        for (let i = 0; i < 2; i++) {
            addParticle({
                kind: "dust", x: carScreen.x + rand(-carScreen.w * 0.45, carScreen.w * 0.45), y: carScreen.y - 4,
                vx: rand(-60, 60), vy: rand(-90, -30), life: rand(0.4, 0.8), size: rand(5, 11),
                color: pal.snowAmount > 0.5 ? [240, 245, 250] : [150, 120, 80],
            });
        }
        state.shake = Math.max(state.shake, 3 * speedRatio);
    }
    if (state.nitroOn) {
        for (let i = 0; i < 3; i++) {
            addParticle({
                kind: "spark", x: carScreen.x + carScreen.w * (Math.random() < 0.5 ? -EXHAUST_X : EXHAUST_X) + rand(-3, 3),
                y: carScreen.y - carScreen.h * 0.15, vx: rand(-40, 40), vy: rand(40, 140), life: rand(0.12, 0.3),
                size: rand(2, 5), color: Math.random() < 0.5 ? [120, 190, 255] : [255, 170, 60],
            });
        }
    }
    // Pista molhada: os pneus levantam água
    const wet = pal.rainAmount * (1 - state.inTunnel);
    if (wet > 0.2 && state.speed > MAX_SPEED * 0.15) {
        for (let i = 0; i < Math.ceil(3 * wet * speedRatio); i++) {
            const side = Math.random() < 0.5 ? -0.4 : 0.4;
            addParticle({
                kind: "spray", x: carScreen.x + carScreen.w * side + rand(-6, 6), y: carScreen.y - 2,
                vx: side * rand(60, 160), vy: rand(-110, -40), life: rand(0.25, 0.5), size: rand(4, 9), color: [210, 220, 232],
            });
        }
    }
    if (state.speed > 300 && Math.random() < 0.5) {
        addParticle({
            kind: "smoke", x: carScreen.x + carScreen.w * (Math.random() < 0.5 ? -EXHAUST_X : EXHAUST_X), y: carScreen.y - carScreen.h * 0.15,
            vx: rand(-15, 15), vy: rand(10, 40), life: rand(0.3, 0.6), size: rand(3, 6), color: [200, 200, 210],
        });
    }

    emitDamageSmoke(carScreen, dt);

    // Oficina: entrando devagar no pátio, desamassa e conserta o carro.
    state.pitWarn = Math.max(0, state.pitWarn - dt);
    if (onPit && !wrecked && state.hits > 0) {
        if (state.speed <= PIT_SPEED) {
            state.hits = 0;
            state.dents = [];
            state.scratches = [];
            popup("CARRO CONSERTADO!", "#7dffb0");
            sound.repair();
            unlock("mecanico");
        } else if (state.pitWarn <= 0) {
            popup("DEVAGAR PARA CONSERTAR!", "#ffb347");
            state.pitWarn = 1.5;
        }
    }

    updateCars(dt);
    updatePlayerSignal(dt);
    updateHighBeam(dt);
    trackAchievements(playerSeg);
    state.shake = Math.max(0, state.shake - dt * 30);

    // Carro quebrado: depois de parar e soltar fumaça, fim de jogo.
    if (wrecked) {
        state.wreck = Math.max(0, state.wreck - dt);
        if (state.wreck <= 0) { endGame("wreck"); return; }
        if (state.mode !== "race") state.dayTime = Math.min(state.dayTime, DAY_LEN - 0.01); // o dia não termina enquanto quebra
        return;
    }

    if (state.mode === "race") {
        // Na corrida o dia passa devagar (só para mudar o cenário)
        state.dayTime = (state.dayTime + dt * 0.35) % DAY_LEN;
        state.raceTime += dt;
        if (state.lapsTotal) {
            const lap = Math.min(state.lapsTotal, Math.floor(Math.max(0, raceProgress()) / TRACK_LEN) + 1);
            if (lap > state.lap) {
                finishLap();
                state.lap = lap;
                popup(lap === state.lapsTotal ? "ÚLTIMA VOLTA!" : `VOLTA ${lap}`, "#8fe3ff");
                sound.newDay();
            }
        }
        if (raceProgress() >= state.raceUnits) finishRace();
        return;
    }

    // Relógio do dia
    state.dayTime += dt;
    if (!state.goalReached && state.passed >= state.quota) {
        state.goalReached = true;
        popup("META ATINGIDA!", "#7dffb0");
        sound.goal();
    }
    if (state.dayTime >= DAY_LEN) {
        if (!state.goalReached) endGame();
        else if (state.day >= totalDays()) winEndurance();
        else {
            // Dia completo: pausa com o resumo e o que vem no próximo dia
            state.dayResult = { day: state.day, passed: state.passed, quota: state.quota };
            if (state.dayHits === 0) unlock("perfeito");
            state.phase = "dayDone";
            Object.keys(input).forEach((k) => (input[k] = false));
            pointer.gas = pointer.brake = false;
            sound.goal();
        }
    }
};

// ---------- Seta do jogador (Q / E ou os botões ⇦ ⇨) ----------
const toggleSignal = (dir) => {
    if (state.phase !== "playing" && state.phase !== "countdown") return;
    if (state.signal === dir) { state.signal = 0; return; }
    state.signal = dir;
    state.signalT = 0;
    state.signalX = state.playerX;
};
let lastBlink = false;
const updatePlayerSignal = (dt) => {
    if (!state.signal) return;
    state.signalT += dt;
    // tique-taque do pisca
    const on = blinkOn();
    if (on !== lastBlink) sound.tone(on ? 1300 : 1000, 0.025, 0.06, 0, "triangle");
    lastBlink = on;
    // mudou de faixa (uns 2/3 da distância entre faixas): a seta desliga sozinha
    if ((state.playerX - state.signalX) * state.signal > 0.5) {
        state.signal = 0;
        ach.signals++;
        saveAch();
        if (ach.signals >= 10) unlock("seta");
        return;
    }
    if (state.signalT > SIGNAL_MAX) { state.signal = 0; return; }
    // quem vem atrás na faixa para onde você vai tira o pé para você entrar
    const playerZ = state.position + PLAYER_Z;
    const lane = state.playerX + state.signal * 0.66;
    state.cars.forEach((car) => {
        const d = relZ(car.z - playerZ);
        if (d < -CAR_LEN * 0.5 && d > -YIELD_RANGE && Math.abs(car.offset - lane) < SIDE_GAP * 1.1) car.yieldT = 0.5;
    });
};

// ---------- Farol alto (F ou o botão 💡) ----------
/** Quanto está escuro para os faróis (noite, madrugada, neblina, túnel): 0 a 1. */
const darkness = (pal) => Math.max(clamp((0.6 - pal.light) / 0.5, 0, 1), state.inTunnel * 0.8);
const toggleHighBeam = () => {
    if (state.phase !== "playing" && state.phase !== "countdown") return;
    state.highBeam = !state.highBeam;
    sound.tone(state.highBeam ? 900 : 600, 0.04, 0.07, 0, "triangle");
};
// O carro logo à frente na sua faixa, ofuscado pelo farol alto, reclama: pisca o freio e o pisca-alerta
const updateHighBeam = (dt) => {
    if (!state.highBeam || darkness(state.palette) < 0.3) return;
    const playerZ = state.position + PLAYER_Z;
    state.cars.forEach((car) => {
        const d = relZ(car.z - playerZ);
        if (d > 0 && d < SEG_LEN * 12 && Math.abs(car.offset - state.playerX) < SIDE_GAP) {
            car.glare = (car.glare || 0) + dt;
            if (car.glare > 1.5 && !(car.annoyT > 0)) {
                car.annoyT = 2;
                car.glare = 0;
            }
        } else car.glare = 0;
    });
};

// ---------- Conquistas acompanhadas durante a corrida ----------
const trackAchievements = (seg) => {
    if ((state.speed / MAX_SPEED) * KMH_AT_MAX >= 300) unlock("velocidade");
    // cenários visitados nesta partida
    const main = seg.bT < 0.5 ? seg.bA : seg.bB;
    state.seenZones.add(seg.tunnel ? "tunel" : seg.bridge ? "ponte" : main);
    if (["campo", "ponte", "praia", "caatinga", "tunel", "cidade"].every((z) => state.seenZones.has(z) || (z === "tunel" && !tunnelOn()))) unlock("turista");
    // túnel no nitro: entrou e saiu com o nitro ligado, sem desligar no meio
    if (seg.tunnel && !state.prevTunnel) state.tunnelNitro = state.nitroOn;
    else if (seg.tunnel && !state.nitroOn) state.tunnelNitro = false;
    else if (!seg.tunnel && state.prevTunnel && state.tunnelNitro) unlock("tunel");
    state.prevTunnel = seg.tunnel;
    if (state.mode === "race") {
        if (state.palette.rainAmount > 0.5) state.sawRain = true;
        if (state.palette.snowAmount > 0.5) state.sawSnow = true;
    }
};

/** Fecha uma volta: guarda o tempo, mostra e confere o recorde. */
const finishLap = (show = true) => {
    const t = state.raceTime - state.lapStart;
    state.lapStart = state.raceTime;
    state.lapTimes.push(t);
    const record = !bestLap || t < bestLap;
    if (record) {
        bestLap = t;
        storage.set(BEST_LAP_KEY, String(t));
        state.newLapRecord = true;
    }
    if (show) {
        popup(`VOLTA ${state.lapTimes.length}: ${fmtTime(t)}`, "#8fe3ff");
        if (record) popup("NOVO RECORDE DE VOLTA!", "#ffd36b");
    }
};

const activateNitro = () => {
    if (state.phase !== "playing" || state.nitroOn || state.nitro < NITRO_MIN || state.crashTimer > 0 || state.wreck > 0) return;
    state.nitroOn = true;
    state.shake = Math.max(state.shake, 5);
    sound.nitro();
    vibrate([40, 30, 40, 30, 120]);
};

// Buzina: tecla H ou botão 📯 (soa enquanto estiver pressionada)
const hornDown = () => {
    if (state.phase !== "playing" && state.phase !== "countdown") return;
    sound.hornStart();
    honkAhead();
};
const hornUp = () => sound.hornStop();

/**
 * Chuva: gotas que caem na tela e escorrem, relâmpago com trovão de vez em quando e o chiado da chuva.
 * No túnel não chove.
 */
const updateWeather = (dt) => {
    const live = state.phase === "playing" || state.phase === "countdown";
    const rain = state.palette.rainAmount * (1 - state.inTunnel);
    sound.updateRain(live ? rain : 0);
    state.flash = Math.max(0, state.flash - dt * 2.5);
    if (!live) return;
    state.drops.forEach((d) => {
        d.life -= dt;
        // a gota fica parada um tempo e depois escorre, mais rápido com o carro correndo
        if (d.life < d.slideAt) d.y += (20 + (state.speed / MAX_SPEED) * 60) * dt;
        d.x -= state.steer * 12 * dt;
    });
    state.drops = state.drops.filter((d) => d.life > 0);
    if (rain > 0.1 && state.drops.length < 26 * rain && Math.random() < dt * 14 * rain) {
        state.drops.push({ x: rand(0, view.w), y: rand(0, view.h * 0.85), r: rand(4, 10), life: rand(1.5, 3.5), slideAt: rand(0.8, 2), max: 0 });
        state.drops[state.drops.length - 1].max = state.drops[state.drops.length - 1].life;
    }
    if (rain > 0.6 && state.phase === "playing") {
        state.thunderIn -= dt;
        if (state.thunderIn <= 0) {
            state.thunderIn = rand(9, 20);
            state.flash = 1;
            setTimeout(() => sound.thunder(), rand(300, 1100));
        }
    }
};

const nextDay = () => {
    state.day++;
    state.dayTime = 0;
    state.passed = 0;
    state.quota = quotaFor(state.day);
    state.goalReached = false;
    state.dayResult = null;
    state.dayHits = 0;
    state.cars.forEach((car) => (car.cruise = Math.min(MAX_SPEED * (car.kind ? 0.4 : 0.7), car.cruise * 1.06)));
    state.phase = "playing";
    popup(`DIA ${state.day}`, "#ffd36b");
    sound.newDay();
};

// ---------- Corrida ----------
const playerWorldZ = () => state.dist + PLAYER_Z;
const raceProgress = () => playerWorldZ() - state.startZ;
const racePosition = () => 1 + state.cars.filter((car) => car.dist > playerWorldZ()).length;

const saveBest = () => storage.set(BEST_KEY, JSON.stringify(best));

const finishRace = () => {
    state.finishPos = racePosition();
    // Corrida com voltas: o placar mostra a melhor volta (a colocação já está na tela do jogo).
    window.DinoRanking?.result("dino-rally", "Corridas", state.finishPos === 1 ? "v" : "d", { show: !state.lapsTotal });
    if (state.lapsTotal) {
        finishLap(false);
        window.DinoRanking?.score("dino-rally", "Melhor volta", Math.min(...state.lapTimes), { lower: true, unit: "tempo" });
    }
    if (state.finishPos === 1) {
        unlock("vitoria");
        if (state.sawRain) unlock("chuva");
        if (state.sawSnow) unlock("neve");
    }
    // Os 3 primeiros para o pódio (quem chegou antes e, depois, quem está mais perto da chegada)
    const me = playerCar();
    const order = state.cars.map((car) => ({ dist: car.dist, rgb: car.rgb, number: car.number, player: false }));
    order.push({ dist: playerWorldZ(), rgb: me.rgb, number: me.number, player: true });
    order.sort((a, b) => b.dist - a.dist);
    const mine = order.findIndex((o) => o.player);
    if (mine !== state.finishPos - 1) order.splice(state.finishPos - 1, 0, order.splice(mine, 1)[0]);
    state.podium = order.slice(0, 3);
    state.podiumT = 0;
    state.phase = "podium";
    Object.keys(input).forEach((k) => (input[k] = false));
    pointer.gas = pointer.brake = false;
    if (state.level > best.race) best.race = state.level;
    const prev = best.medals[state.level] || 99;
    state.newMedal = state.finishPos <= 3 && state.finishPos < prev;
    if (state.finishPos < prev) best.medals[state.level] = state.finishPos;
    saveBest();
    sound.goal();
};

const winEndurance = () => {
    if (state.dayHits === 0) unlock("perfeito");
    if (state.maxDays >= 7) unlock("campeao");
    state.phase = "victory";
    window.DinoRanking?.score("dino-rally", "Resistência", state.km, { unit: "km" });
    best.day = Math.max(best.day, state.day);
    best.km = Math.max(best.km, state.km);
    saveBest();
    sound.goal();
};

// ---------- Tráfego: os carros não se atravessam ----------
const CAR_LEN = SEG_LEN * 0.8; // comprimento do carro na pista
const LOOK_AHEAD = SEG_LEN * 10; // até onde o motorista enxerga
const SIDE_GAP = CAR_HALF * 2.1; // abaixo disso, dois carros dividem a faixa

// Algo ocupando a faixa `offset` entre `from` e `to` (relativo ao carro)?
const laneBlocked = (car, offset, from, to, playerZ) => {
    const busy = (z, off) => {
        const d = relZ(z - car.z);
        return d > from && d < to && Math.abs(off - offset) < SIDE_GAP;
    };
    if (busy(playerZ, state.playerX)) return true;
    return state.cars.some((o) => o !== car && (busy(o.z, o.offset) || busy(o.z, o.target) || (o.pending !== undefined && busy(o.z, o.pending))));
};

/**
 * Mudança de faixa com seta: o carro pisca a seta para o lado da faixa livre e só começa a ir para lá
 * depois de SIGNAL_LEAD segundos (se a faixa ainda estiver livre). Dá para prever a manobra.
 */
const planLaneChange = (car, playerZ) => {
    if (car.pending !== undefined || Math.abs(car.target - car.offset) > 0.02) return false;
    const lane = LANES.reduce((best, l) => (Math.abs(l - car.offset) < Math.abs(best - car.offset) ? l : best), LANES[0]);
    const options = LANES.filter((l) => l !== lane && Math.abs(l - lane) < 0.7).sort(() => Math.random() - 0.5);
    const free = options.find((l) => !laneBlocked(car, l, -CAR_LEN * 2, CAR_LEN * 6, playerZ));
    if (free === undefined) return false;
    car.pending = free + rand(-0.06, 0.06);
    car.signalT = SIGNAL_LEAD;
    car.signal = Math.sign(car.pending - car.offset);
    return true;
};

const updateSignal = (car, dt, playerZ) => {
    if (car.pending !== undefined) {
        car.signalT -= dt;
        if (car.signalT <= 0) {
            const go = car.pending;
            car.pending = undefined;
            // a faixa ficou ocupada enquanto piscava: desiste
            if (laneBlocked(car, go, -CAR_LEN * 1.5, CAR_LEN * 4, playerZ)) car.signal = 0;
            else car.target = go;
        }
    } else if (car.signal && Math.abs(car.target - car.offset) < 0.03) {
        car.signal = 0; // chegou na faixa nova: desliga a seta
    }
};

/** Buzina: os carros logo à frente na faixa do jogador dão passagem (com seta), se tiver faixa livre. */
const honkAhead = () => {
    if (state.phase !== "playing") return;
    const playerZ = state.position + PLAYER_Z;
    state.cars.forEach((car) => {
        const d = relZ(car.z - playerZ);
        if (d > 0 && d < HORN_RANGE && Math.abs(car.offset - state.playerX) < SIDE_GAP * 1.1 && planLaneChange(car, playerZ)) {
            ach.honks++;
            saveAch();
            if (ach.honks >= 10) unlock("buzina");
        }
    });
};

const bumpSound = (rel) => {
    // Só se ouve a batida quando ela acontece perto do jogador
    if (Math.abs(rel) < SEG_LEN * 30) sound.crash();
};

const updateTraffic = (dt, playerZ) => {
    state.cars.forEach((car) => {
        car.bump = Math.max(0, car.bump - dt);
        // Obstáculo mais próximo à frente na mesma faixa (outro carro ou o jogador)
        let ahead = null;
        let gap = Infinity;
        const consider = (z, offset, speed, isPlayer) => {
            const d = relZ(z - car.z);
            if (d > 0 && d < LOOK_AHEAD && d < gap && Math.abs(offset - car.offset) < SIDE_GAP) {
                gap = d;
                ahead = { speed, isPlayer, offset };
            }
        };
        if (state.phase === "playing") consider(playerZ, state.playerX, state.speed, true);
        state.cars.forEach((o) => o !== car && consider(o.z, o.offset, o.speed, false));

        let want = car.cruise;
        if (ahead && ahead.speed < car.cruise) {
            // Tenta ultrapassar pela faixa vizinha livre (piscando a seta antes); senão, segue atrás
            planLaneChange(car, playerZ);
            if (gap < CAR_LEN * 5) want = Math.min(want, ahead.speed * (gap < CAR_LEN * 2 ? 0.9 : 1));
        }
        // abrindo espaço para o jogador que deu seta
        if (car.yieldT > 0) {
            car.yieldT -= dt;
            want = Math.min(want, state.speed * 0.85);
        }
        car.annoyT = Math.max(0, (car.annoyT || 0) - dt);
        updateSignal(car, dt, playerZ);
        const rate = want < car.speed ? MAX_SPEED * 0.9 : MAX_SPEED * car.accel; // freia forte, acelera devagar
        const before = car.speed;
        car.speed += clamp(want - car.speed, -rate * dt, rate * dt);
        // Luz de freio: acende quando reduz de verdade e fica acesa um instante (não pisca à toa)
        if (before - car.speed > MAX_SPEED * 0.08 * dt) car.brakeT = 0.45;
        else car.brakeT = Math.max(0, (car.brakeT || 0) - dt);
        car.offset += clamp(car.target - car.offset, -0.7 * dt, 0.7 * dt);

        // Encostou mesmo assim: batida
        if (ahead && gap < CAR_LEN && car.speed > ahead.speed) {
            const rel = relZ(car.z - playerZ);
            car.speed = ahead.speed * 0.8;
            car.bump = 0.6;
            car.brakeT = 0.8;
            car.pending = undefined;
            car.signal = 0;
            car.target = clamp(car.offset + (car.offset <= ahead.offset ? -0.25 : 0.25), -0.9, 0.9);
            if (ahead.isPlayer) {
                // Bateram na sua traseira: tranco e um empurrãozinho
                state.shake = Math.max(state.shake, 8);
                state.speed = Math.min(MAX_SPEED, state.speed + MAX_SPEED * 0.05);
            } else {
                const other = state.cars.find((o) => o !== car && relZ(o.z - car.z) === gap);
                if (other) {
                    other.bump = 0.6;
                    other.speed = Math.min(other.speed + MAX_SPEED * 0.03, other.cruise);
                }
            }
            bumpSound(rel);
        }
    });
};

const updateCars = (dt) => {
    const playerZ = state.position + PLAYER_Z;
    updateTraffic(dt, playerZ);
    state.cars.forEach((car) => {
        car.dist += car.speed * dt;
        car.z = wrapZ(car.dist);
        const rel = relZ(car.z - playerZ);

        // Ultrapassagens: o carro passou de "à frente" para "atrás" (ou o contrário)
        if (Math.abs(rel - car.lastRel) < TRACK_LEN / 4) {
            if (car.lastRel > 0 && rel <= 0) {
                if (state.mode === "endurance") state.passed++;
                ach.passes++;
                saveAch();
                if (ach.passes >= 100) unlock("cem");
                if (ach.passes >= 1000) unlock("mil");
                state.nitro = Math.min(1, state.nitro + NITRO_PASS[state.mode]);
                sound.pass();
            } else if (car.lastRel <= 0 && rel > 0 && state.mode === "endurance") {
                // Fui ultrapassado: a conta de carros que faltam volta a subir, até o fim do dia.
                // Com a meta já batida, a sobra diminui; ficando abaixo da meta, ela é perdida.
                state.passed = Math.max(0, state.passed - 1);
                if (state.goalReached && state.passed < state.quota) {
                    state.goalReached = false;
                    popup("META PERDIDA!", "#ff6b5a");
                }
            }
        }
        car.lastRel = rel;

        // Colisão
        if (state.crashTimer <= 0 && state.wreck <= 0 && rel > -SEG_LEN * 0.6 && rel < SEG_LEN * 0.9 &&
            Math.abs(car.offset - state.playerX) < CAR_HALF * (0.9 + 0.9 * (car.wide || 1)) && state.speed > car.speed) {
            crash(car);
        }
    });
};

// ---------- Paredes e obstáculos sólidos ----------

// Até onde o carro pode ir para o lado neste trecho (0 = sem parede)
const wallLimit = (seg) => (seg.tunnel ? TUNNEL_W - CAR_HALF - 0.03 : seg.bridge ? RAIL_X - CAR_HALF - 0.03 : 0);

// Obstáculos do cenário: largura no mundo e a parte dura (fração da largura; árvore = só o tronco)
const SOLID = {
    tree: [700, 0.09], palm: [800, 0.06], cerradoTree: [700, 0.1], cactus: [520, 0.14], termite: [520, 0.28],
    rock: [380, 0.4], house: [1100, 0.5], building: [1300, 0.5], tower: [1400, 0.5], garage: [1500, 0.5],
    sign: [260, 0.12], distSign: [560, 0.46], citySign: [900, 0.46], pitSign: [300, 0.15], lamp: [110, 0.45],
};
const KNOCK = { post: [90, 0.6], umbrella: [420, 0.35] }; // derrubados pelo carro
const BRUSH = { dryBush: [560, 0.3], xique: [320, 0.3], grass: [260, 0.3] }; // só seguram um pouco
const hitWidth = (table, s) => (table[s.type][0] * (s.type === "citySign" && s.small ? 0.78 : s.scale || 1) * table[s.type][1]) / ROAD_W;
const HIT_LEN = SEG_LEN * 0.45; // meio comprimento do carro (para achar o que está bem na frente)
let bumpCool = 0;
let scrapeSnd = 0;

/** Procura uma parede ou obstáculo no caminho deste passo; devolve o que bateu (ou null). */
const hitAhead = (step) => {
    if (Math.abs(step) < 0.01) return null;
    const x = state.playerX;
    const edge = state.position + PLAYER_Z + (step > 0 ? HIT_LEN : -HIT_LEN);
    const a = Math.floor(wrapZ(edge) / SEG_LEN);
    const b = Math.floor(wrapZ(edge + step) / SEG_LEN);
    if (a === b) return null;
    const dir = Math.sign(step);
    const k = ((a + dir) % TRACK_SEGS + TRACK_SEGS) % TRACK_SEGS;
    const seg = segments[k], prev = segments[a];
    const lim = wallLimit(seg), limPrev = wallLimit(prev);
    if (lim && Math.abs(x) > lim + 0.02 && (!limPrev || Math.abs(x) <= limPrev + 0.02)) {
        return { kind: seg.tunnel ? "tunnel" : "rail", side: Math.sign(x) };
    }
    // de frente, a parte de trás do carro entra no segmento k quando anda para trás; os objetos ficam no início do segmento
    const objSeg = dir > 0 ? seg : prev;
    for (const s of objSeg.sprites) {
        if (hiddenSprite(s)) continue;
        if (SOLID[s.type] && Math.abs(s.offset - x) < hitWidth(SOLID, s) + CAR_HALF * 0.85) return { kind: s.type, side: Math.sign(s.offset - x) || 1, sprite: s };
        if (KNOCK[s.type] && Math.abs(s.offset - x) < hitWidth(KNOCK, s) + CAR_HALF * 0.85) knockDown(s);
        if (BRUSH[s.type] && Math.abs(s.offset - x) < hitWidth(BRUSH, s) + CAR_HALF * 0.85) {
            state.speed *= 0.88;
            state.shake = Math.max(state.shake, 3);
            debris([[120, 100, 60], [90, 120, 50]], 6);
        }
    }
    return null;
};

const debris = (colors, n) => {
    const p = playerScreen();
    for (let i = 0; i < n; i++) {
        addParticle({
            kind: "dust", x: p.x + rand(-p.w * 0.4, p.w * 0.4), y: p.y - p.h * rand(0.3, 0.9),
            vx: rand(-160, 160), vy: rand(-260, -60), life: rand(0.4, 0.8), size: rand(3, 7), color: colors[i % colors.length],
        });
    }
};

// Poste de cerca ou guarda-sol: cai e o carro perde um pouco de velocidade
const knockDown = (s) => {
    s.down = true;
    state.speed *= 0.8;
    state.shake = Math.max(state.shake, 5);
    sound.bump();
    vibrate(40);
    debris(s.type === "umbrella" ? [[230, 70, 60], [250, 250, 240]] : [[235, 235, 235], [120, 90, 60]], 10);
};

/** Bateu de frente numa parede, árvore, casa...: o carro para na hora (e volta um pouquinho). */
const hitWall = (hit) => {
    const impact = Math.abs(state.speed) / MAX_SPEED;
    const dir = Math.sign(state.speed) || 1;
    state.speed = -dir * Math.min(REVERSE_MAX * 0.4, Math.abs(state.speed) * 0.08);
    state.nitroOn = false;
    if (impact < 0.06 || bumpCool > 0) return;
    bumpCool = 0.4;
    const p = playerScreen();
    if (impact < 0.15) {
        sound.bump();
        state.shake = Math.max(state.shake, 5);
        vibrate(50);
        return;
    }
    state.crashTimer = 0.5;
    state.shake = 10 + 10 * Math.min(1, impact);
    sound.crash();
    vibrate([120, 40, 160]);
    state.dayHits++;
    addDamage(hit.side);
    const plant = /tree|palm|cactus/i.test(hit.kind);
    const wall = hit.kind === "tunnel" || hit.kind === "rail" || hit.kind === "house" || hit.kind === "building" || hit.kind === "tower" || hit.kind === "garage";
    if (!state.wreck) popup(hit.kind === "tunnel" ? "BATEU NA PAREDE!" : hit.kind === "rail" ? "BATEU NA PONTE!" : plant ? "BATEU NA ÁRVORE!" : wall ? "BATEU!" : "BATEU NA PLACA!", "#ffb347");
    for (let i = 0; i < 22; i++) {
        addParticle({
            kind: "spark", x: p.x + rand(-p.w * 0.3, p.w * 0.3), y: p.y - p.h * 0.7,
            vx: rand(-240, 240), vy: rand(-300, -60), life: rand(0.3, 0.6), size: rand(2, 4), color: [255, rand(160, 230), 80],
        });
    }
    if (plant) debris([[60, 130, 50], [90, 160, 60], [110, 80, 50]], 16);
    else debris([[150, 145, 140], [110, 105, 100]], 10);
};

/** Raspando na parede do túnel ou no guarda-corpo da ponte: faíscas, barulho, perde velocidade e risca a pintura. */
const scrapeWall = (side, push, dt, seg) => {
    const ratio = Math.abs(state.speed) / MAX_SPEED;
    if (ratio < 0.03) return;
    state.speed -= Math.sign(state.speed) * MAX_SPEED * (push ? 0.3 : 0.15) * dt;
    state.playerX -= side * 0.004; // a parede empurra de volta
    state.shake = Math.max(state.shake, 2 + 3 * ratio);
    state.nitroOn = state.nitroOn && !push;
    const p = playerScreen();
    for (let i = 0; i < 2 + Math.round(4 * ratio); i++) {
        addParticle({
            kind: "spark", x: p.x + side * p.w * 0.5, y: p.y - p.h * rand(0.25, 0.55),
            vx: -side * rand(20, 120) + rand(-30, 30), vy: rand(-120, 60), life: rand(0.15, 0.4), size: rand(1.5, 3.5), color: [255, rand(170, 235), 90],
        });
    }
    scrapeSnd -= dt;
    if (scrapeSnd <= 0) {
        sound.scrape();
        scrapeSnd = 0.11;
        if (ratio > 0.25) vibrate(25);
    }
    state.scrapeT = 0.3;
    if (ratio > 0.15 && state.scratches.length < 14 && Math.random() < dt * 4) {
        state.scratches.push({ x: side * rand(0.32, 0.47), y: rand(-0.55, -0.18), len: rand(0.08, 0.2) });
    }
};

const crash = (car) => {
    state.speed = car.speed * 0.55;
    state.crashTimer = 0.8;
    state.shake = 14;
    state.nitroOn = false;
    state.playerX += state.playerX < car.offset ? -0.18 : 0.18;
    // recua para trás do carro atingido (sem contar ultrapassagem)
    const before = state.position;
    state.position = wrapZ(car.z - PLAYER_Z - SEG_LEN);
    state.dist += relZ(state.position - before);
    car.lastRel = relZ(car.z - (state.position + PLAYER_Z));
    sound.crash();
    vibrate([90, 40, 140]);
    state.dayHits++;
    addDamage(state.playerX < car.offset ? 1 : -1);
    const p = playerScreen();
    for (let i = 0; i < 26; i++) {
        addParticle({
            kind: "spark", x: p.x + rand(-p.w * 0.3, p.w * 0.3), y: p.y - p.h * 0.7,
            vx: rand(-260, 260), vy: rand(-320, -60), life: rand(0.3, 0.7), size: rand(2, 4), color: [255, rand(160, 230), 80],
        });
    }
};

/**
 * Batidas até quebrar: cada batida amassa o lado que bateu. Na última, o carro quebra:
 * vai parando, solta fumaça preta e é fim de jogo.
 */
const addDamage = (side) => {
    if (!settings.damage) return;
    state.hits++;
    const x = side * rand(0.12, 0.42);
    state.dents.push({ x, y: rand(-0.66, -0.3), r: rand(0.06, 0.1) });
    const left = settings.damage - state.hits;
    if (left <= 0) {
        state.wreck = WRECK_TIME;
        state.nitroOn = false;
        state.shake = 20;
        popup("CARRO QUEBRADO!", "#ff6b5a");
        sound.wreck();
        vibrate([200, 80, 300, 80, 400]);
    } else {
        popup(left === 1 ? "MAIS UMA BATIDA E QUEBRA!" : `AMASSOU! ${state.hits}/${settings.damage}`, left === 1 ? "#ff6b5a" : "#ffb347");
    }
};
/** Fração do carro já estragada (0 = novo, 1 = quebrado). */
const damageRatio = () => (settings.damage ? Math.min(1, state.hits / settings.damage) : 0);

/** Fumaça do capô: cinza com o carro muito amassado; preta (e faíscas de fogo) quando quebra. */
const emitDamageSmoke = (p, dt) => {
    const d = damageRatio();
    if (d < 0.5 && !state.wreck) return;
    const heavy = state.wreck > 0;
    const rate = heavy ? 38 : d >= 0.75 ? 16 : 7; // nuvens por segundo
    let n = rate * dt;
    while (n > 0) {
        if (n < 1 && Math.random() > n) break;
        n--;
        const gray = heavy ? rand(25, 55) : d >= 0.75 ? rand(80, 110) : rand(150, 180);
        addParticle({
            kind: "smoke", x: p.x + rand(-p.w * 0.25, p.w * 0.25), y: p.y - p.h * rand(0.85, 1),
            vx: rand(-25, 25) - state.steer * 30, vy: rand(-110, -50), life: heavy ? rand(1, 1.8) : rand(0.6, 1.1),
            size: heavy ? rand(7, 13) : rand(4, 8), color: [gray, gray, gray + 5],
        });
    }
    if (heavy && Math.random() < 0.6) {
        addParticle({
            kind: "spark", x: p.x + rand(-p.w * 0.2, p.w * 0.2), y: p.y - p.h * 0.8, vx: rand(-40, 40), vy: rand(-160, -60),
            life: rand(0.2, 0.45), size: rand(3, 6), color: [255, rand(90, 170), 30],
        });
    }
};

const endGame = (reason = "") => {
    state.phase = "over";
    state.overReason = reason;
    state.wreck = 0;
    sound.gameOver();
    if (state.mode === "race") return;
    window.DinoRanking?.score("dino-rally", "Resistência", state.km, { unit: "km" });
    if (state.km > best.km || state.day > best.day) {
        best.km = Math.max(best.km, state.km);
        best.day = Math.max(best.day, state.day);
        saveBest();
    }
};

const updateParticles = (dt) => {
    state.particles = state.particles.filter((p) => {
        p.life -= dt;
        if (p.life <= 0) return false;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === "spark") p.vy += 700 * dt;
        if (p.kind === "dust" || p.kind === "smoke" || p.kind === "spray") p.size += dt * 14;
        return true;
    });

    // Chuva caindo (riscos inclinados pelo vento e pela velocidade); no túnel não chove
    const rain = (state.palette.rainAmount || 0) * (1 - state.inTunnel);
    if (rain > 0.05) {
        const count = Math.floor(rain * 9);
        for (let i = 0; i < count; i++) {
            addParticle({
                kind: "rain", x: rand(-80, view.w + 80), y: rand(-30, view.h * 0.6), vx: -state.steer * 120 - 60,
                vy: rand(900, 1300), life: rand(0.25, 0.6), size: rand(10, 22), color: [200, 215, 235],
            });
        }
    }

    // Neve caindo
    const snow = state.palette.snowAmount || 0;
    if (snow > 0.05) {
        const count = Math.floor(snow * 4);
        for (let i = 0; i < count; i++) {
            addParticle({
                kind: "snow", x: rand(-50, view.w + 50), y: -10, vx: rand(-30, 30) - state.steer * 60,
                vy: rand(80, 200) + (state.speed / MAX_SPEED) * 160, life: 4, size: rand(1, 3), color: [255, 255, 255],
            });
        }
    }
};

// =====================================================================
// Desenho
// =====================================================================

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const view = { w: 960, h: 540, scale: 1, horizon: 540 * 0.42 };

const fitCanvas = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth || window.innerWidth;
    const ch = canvas.clientHeight || window.innerHeight;
    // Mantém pelo menos 300 de largura lógica; em telas em pé a altura lógica cresce.
    view.w = Math.max(300, (cw / ch) * 540);
    view.h = (view.w * ch) / cw;
    const cam = CAMERAS[cameraMode] || CAMERAS.perto;
    // Em pé (celular), o painel ocupa o alto da tela: o horizonte não sobe tanto e o zoom é menor.
    const portrait = view.h > view.w * 1.1;
    const zoom = portrait ? Math.min(cam.zoom, 1.12) : cam.zoom;
    view.horizon = view.h * (portrait ? Math.max(cam.horizon, 0.37) : cam.horizon);
    view.sx = (view.w / 2) * zoom; // escala horizontal da projeção
    view.sy = (view.h / 2) * zoom; // escala vertical da projeção
    view.pitch = cam.pitch;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    view.scale = canvas.width / view.w;
};

// Posição/tamanho do carro do jogador na tela
const playerScreen = () => {
    const w = (CAR_W / CAM_H) * view.sx * 1.05;
    const h = w * 0.55;
    const bounce = Math.sin(state.time * 30) * (Math.abs(state.speed) / MAX_SPEED) * 1.2;
    // Com controles de toque, o carro sobe um pouco para não ficar atrás dos botões
    const lift = isTouch ? Math.min(view.h * 0.1, 70) : 0;
    return { x: view.w / 2, y: view.horizon + view.sy - 6 - lift + bounce, w, h };
};

const poly = (x1, y1, x2, y2, x3, y3, x4, y4, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
};

const drawSky = (pal) => {
    const grad = ctx.createLinearGradient(0, 0, 0, view.horizon);
    grad.addColorStop(0, rgb(pal.skyTop));
    grad.addColorStop(1, rgb(pal.skyBot));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, view.w, view.horizon + 2);

    // Estrelas quando escurece
    const night = clamp((0.5 - pal.light) / 0.4, 0, 1);
    if (night > 0) {
        STARS.forEach((s) => {
            const tw = 0.6 + 0.4 * Math.sin(state.time * 2 + s.tw);
            ctx.fillStyle = `rgba(255, 255, 255, ${night * tw * 0.9})`;
            const x = ((s.x * view.w - state.bgOffset * 40) % view.w + view.w) % view.w;
            ctx.fillRect(x, s.y * view.horizon, s.r, s.r);
        });
    }

    // Sol (dia) ou lua (noite)
    const sunPos = pal.sun;
    if (sunPos > -0.5) {
        const sx = view.w * 0.72 - state.bgOffset * 60 % view.w;
        const sy = view.horizon * (0.95 - 0.75 * clamp(sunPos, 0, 1));
        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 90);
        glow.addColorStop(0, "rgba(255, 245, 200, 0.95)");
        glow.addColorStop(0.15, "rgba(255, 220, 140, 0.8)");
        glow.addColorStop(1, "rgba(255, 180, 100, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(sx - 90, sy - 90, 180, 180);
    } else if (night > 0.3) {
        const mx = view.w * 0.25 - state.bgOffset * 30;
        const wx = ((mx % view.w) + view.w) % view.w;
        ctx.fillStyle = `rgba(235, 240, 255, ${night})`;
        ctx.beginPath();
        ctx.arc(wx, view.horizon * 0.25, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgb(pal.skyTop);
        ctx.beginPath();
        ctx.arc(wx + 7, view.horizon * 0.25 - 4, 14, 0, Math.PI * 2);
        ctx.fill();
    }

    drawSkyLife(pal);
    drawClouds(pal);
};

// Céu animado: de vez em quando um bando de pássaros (de dia), um balão subindo devagar (com tempo bom)
// e um avião bem alto deixando o rastro branco (à noite só as luzes piscando).
const SKY = { birds: null, balloon: null, plane: null, birdsIn: rand(3, 8), balloonIn: rand(8, 25), planeIn: rand(12, 30) };
const BALLOON_COLORS = [[[230, 60, 60], [250, 200, 50]], [[40, 120, 220], [250, 250, 245]], [[130, 70, 200], [60, 200, 160]], [[245, 130, 30], [230, 60, 90]]];

const updateSky = (dt) => {
    const pal = state.palette;
    const clear = pal.fogDensity < 3 && !(pal.rainAmount > 0.4);
    const dir = () => (Math.random() < 0.5 ? -1 : 1);
    const spawnX = (d) => (d > 0 ? -0.12 : 1.12);
    const out = (o) => o.x < -0.2 || o.x > 1.2;
    // pássaros
    if (SKY.birds) {
        SKY.birds.x += SKY.birds.dir * SKY.birds.speed * dt;
        if (out(SKY.birds)) { SKY.birds = null; SKY.birdsIn = rand(6, 16); }
    } else if ((SKY.birdsIn -= dt) <= 0) {
        if (pal.light > 0.45 && clear) {
            const d = dir();
            SKY.birds = { x: spawnX(d), y: rand(0.2, 0.55), dir: d, speed: rand(0.05, 0.08), n: 3 + Math.floor(Math.random() * 5), b0: state.bgOffset };
        } else SKY.birdsIn = rand(4, 8);
    }
    // balão
    if (SKY.balloon) {
        const b = SKY.balloon;
        b.x += b.dir * b.speed * dt;
        b.y = Math.max(0.08, b.y - dt * 0.004);
        if (out(b)) { SKY.balloon = null; SKY.balloonIn = rand(25, 50); }
    } else if ((SKY.balloonIn -= dt) <= 0) {
        if (pal.light > 0.5 && clear) {
            const d = dir();
            SKY.balloon = { x: spawnX(d), y: rand(0.3, 0.6), dir: d, speed: rand(0.012, 0.02), size: rand(0.8, 1.25), color: Math.floor(Math.random() * BALLOON_COLORS.length), b0: state.bgOffset };
        } else SKY.balloonIn = rand(8, 15);
    }
    // avião
    if (SKY.plane) {
        SKY.plane.x += SKY.plane.dir * SKY.plane.speed * dt;
        if (out(SKY.plane)) { SKY.plane = null; SKY.planeIn = rand(20, 45); }
    } else if ((SKY.planeIn -= dt) <= 0) {
        const d = dir();
        SKY.plane = { x: spawnX(d), y: rand(0.08, 0.24), dir: d, speed: rand(0.03, 0.045), b0: state.bgOffset, start: spawnX(d) };
    }
};

const skyX = (o) => o.x * view.w - (state.bgOffset - o.b0) * 40;

const drawSkyLife = (pal) => {
    const light = clamp(pal.light, 0, 1);
    // avião com o rastro (o rastro vai sumindo para trás)
    if (SKY.plane) {
        const p = SKY.plane;
        const x = skyX(p), y = p.y * view.horizon;
        const u = Math.max(2, view.w * 0.007);
        const d = p.dir;
        if (light > 0.3) {
            const len = Math.min(Math.abs(p.x - p.start) * view.w, view.w * 0.45);
            const g = ctx.createLinearGradient(x, 0, x - d * len, 0);
            g.addColorStop(0, `rgba(255, 255, 255, ${0.55 * light})`);
            g.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(Math.min(x, x - d * len), y - u * 0.25, len, u * 0.5);
        }
        ctx.fillStyle = light > 0.3 ? rgb(mixRgb([235, 238, 245], pal.skyTop, 0.25)) : "#1a1d2a";
        ctx.beginPath();
        ctx.moveTo(x + d * u * 2.2, y);
        ctx.lineTo(x - d * u * 2, y - u * 0.35);
        ctx.lineTo(x - d * u * 2, y + u * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + d * u * 0.4, y);
        ctx.lineTo(x - d * u * 0.6, y + u * 1.4);
        ctx.lineTo(x - d * u * 1.0, y + u * 1.4);
        ctx.lineTo(x - d * u * 0.3, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(x - d * u * 2.1 - u * 0.2, y - u * 1, u * 0.4, u);
        if (Math.floor(state.time * 2.5) % 2 === 0) {
            ctx.fillStyle = "#ff4d3a";
            ctx.fillRect(x - d * u * 0.8 - 1, y + u * 1.3, 2, 2);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(x - d * u * 2.1 - 1, y - u * 1.1, 2, 2);
        }
    }
    // balão: gomos listrados, luz no alto à esquerda, cordas e o cesto
    if (SKY.balloon) {
        const b = SKY.balloon;
        const r = view.h * 0.03 * b.size;
        const x = skyX(b), y = b.y * view.horizon + Math.sin(state.time * 0.8) * r * 0.1;
        const [c1, c2] = BALLOON_COLORS[b.color];
        const shape = () => {
            ctx.beginPath();
            ctx.moveTo(x - r * 0.35, y + r * 1.1);
            ctx.bezierCurveTo(x - r * 1.3, y + r * 0.4, x - r * 1.1, y - r * 1.05, x, y - r * 1.05);
            ctx.bezierCurveTo(x + r * 1.1, y - r * 1.05, x + r * 1.3, y + r * 0.4, x + r * 0.35, y + r * 1.1);
            ctx.closePath();
        };
        const tone = (c, k) => rgb(c.map((v) => v * (0.3 + 0.7 * light) * k));
        ctx.save();
        shape();
        ctx.clip();
        for (let k = -3; k <= 3; k++) {
            ctx.fillStyle = tone(k % 2 ? c2 : c1, 1);
            ctx.fillRect(x + (k - 0.5) * r * 0.36, y - r * 1.2, r * 0.36, r * 2.4);
        }
        const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r * 1.3);
        g.addColorStop(0, "rgba(255, 255, 255, 0.35)");
        g.addColorStop(0.5, "rgba(255, 255, 255, 0)");
        g.addColorStop(1, "rgba(0, 0, 0, 0.4)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r * 1.4, y - r * 1.2, r * 2.8, r * 2.4);
        ctx.restore();
        ctx.strokeStyle = tone([90, 70, 50], 1);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.33, y + r * 1.1);
        ctx.lineTo(x - r * 0.15, y + r * 1.45);
        ctx.moveTo(x + r * 0.33, y + r * 1.1);
        ctx.lineTo(x + r * 0.15, y + r * 1.45);
        ctx.stroke();
        ctx.fillStyle = tone([140, 95, 55], 1);
        ctx.fillRect(x - r * 0.17, y + r * 1.42, r * 0.34, r * 0.25);
    }
    // pássaros em V, batendo as asas
    if (SKY.birds) {
        const b = SKY.birds;
        const x0 = skyX(b), y0 = b.y * view.horizon;
        const u = Math.max(3, view.w * 0.006);
        ctx.strokeStyle = rgb(mixRgb([30, 30, 40], pal.skyBot, 0.25));
        ctx.lineWidth = Math.max(1, u * 0.3);
        ctx.lineCap = "round";
        for (let k = 0; k < b.n; k++) {
            const row = Math.ceil(k / 2), sideK = k % 2 ? 1 : -1;
            const bx = x0 - b.dir * row * u * 3, by = y0 + (k ? sideK * row * u * 2 : 0);
            const flap = Math.sin(state.time * 9 + k * 1.3) * u * 0.7;
            ctx.beginPath();
            ctx.moveTo(bx - u, by - flap);
            ctx.quadraticCurveTo(bx - u * 0.4, by - u * 0.2, bx, by);
            ctx.quadraticCurveTo(bx + u * 0.4, by - u * 0.2, bx + u, by - flap);
            ctx.stroke();
        }
        ctx.lineCap = "butt";
    }
};

const drawClouds = (pal) => {
    // Cor acompanha a luz do dia: brancas de dia, alaranjadas no pôr do sol, cinzentas e apagadas à noite
    const light = clamp(pal.light, 0, 1);
    const body = mixRgb(pal.skyBot, [255, 255, 255], 0.3 + 0.6 * light);
    const shade = mixRgb(body, pal.skyTop, 0.35);
    const strength = 0.3 + 0.6 * light;
    const wrapW = view.w * 1.6;
    CLOUDS.forEach((c) => {
        if (c.age <= 0) return;
        const fade = clamp(Math.min(c.age, c.life - c.age) / CLOUD_FADE, 0, 1);
        const alpha = fade * fade * (3 - 2 * fade) * strength; // entrada e saída suaves
        if (alpha < 0.01) return;
        const unit = view.w * 0.045 * c.size;
        const cx = ((((c.x * wrapW - state.bgOffset * wrapW * 0.15) % wrapW) + wrapW) % wrapW) - view.w * 0.3;
        const cy = view.horizon * c.y;
        if (cx < -unit * 3 || cx > view.w + unit * 3) return;
        const puffs = (dy) => {
            ctx.beginPath();
            c.puffs.forEach((p) => {
                // bolinhas um pouco achatadas
                ctx.moveTo(cx + p.dx * unit + p.r * unit * 1.2, cy + p.dy * unit + dy);
                ctx.ellipse(cx + p.dx * unit, cy + p.dy * unit + dy, p.r * unit * 1.2, p.r * unit * 0.82, 0, 0, Math.PI * 2);
            });
            ctx.fill();
        };
        // Degradê: topo quase branco, base puxando para a cor do céu
        const top = cy + Math.min(...c.puffs.map((p) => p.dy - p.r * 0.82)) * unit;
        const bottom = cy + Math.max(...c.puffs.map((p) => p.dy + p.r * 0.82)) * unit;
        const grad = ctx.createLinearGradient(0, top, 0, bottom);
        grad.addColorStop(0, rgb(mixRgb(body, [255, 255, 255], 0.6)));
        grad.addColorStop(0.55, rgb(body));
        grad.addColorStop(1, rgb(mixRgb(body, shade, 0.7)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = rgb(mixRgb(shade, pal.skyTop, 0.2));
        puffs(unit * 0.1); // sombra embaixo
        ctx.fillStyle = grad;
        puffs(0);
        // brilho do lado do sol (alto, à esquerda) e um contorno mais escuro embaixo
        ctx.globalAlpha = alpha * (0.25 + 0.35 * light);
        ctx.fillStyle = rgb(mixRgb(body, [255, 255, 255], 0.85));
        ctx.beginPath();
        c.puffs.forEach((p) => {
            if (p.dy > -0.05 && p.r < 0.5) return;
            const px = cx + p.dx * unit - p.r * unit * 0.25, py = cy + p.dy * unit - p.r * unit * 0.3;
            ctx.moveTo(px + p.r * unit * 0.7, py);
            ctx.ellipse(px, py, p.r * unit * 0.7, p.r * unit * 0.42, 0, 0, Math.PI * 2);
        });
        ctx.fill();
        ctx.restore();
    });
};

// Montanhas com volume: degradê (cume mais claro, base sumindo na névoa), a encosta do lado contrário
// ao sol na sombra e um brilho na encosta iluminada. Com morros, sobem e descem um pouco com a pista.
const drawRidge = (ridge, color, height, parallax, snowCaps, pal) => {
    const width = view.w * 1.5;
    const offset = ((state.bgOffset * parallax * width) % width + width) % width;
    const n = ridge.length - 1;
    const base = view.horizon + 1 + clamp(state.playerY / (60 * SEG_LEN), -1, 1) * height * 0.25 * parallax;
    const bottom = Math.max(base, view.horizon + 1); // sem fresta de céu embaixo quando sobem
    const points = [];
    for (let rep = -1; rep <= 1; rep++) {
        for (let i = 0; i <= n; i++) {
            const x = rep * width + (i / n) * width - offset;
            if (x < -width / n || x > view.w + width / n) continue;
            points.push([x, base - ridge[i] * height, i]);
        }
    }
    const g = ctx.createLinearGradient(0, base - height, 0, base);
    g.addColorStop(0, rgb(color.map((c) => clamp(c * 1.15 + 8, 0, 255))));
    g.addColorStop(0.6, rgb(color));
    g.addColorStop(1, rgb(mixRgb(color, pal.fog, 0.45)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, bottom);
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.lineTo(view.w, bottom);
    ctx.closePath();
    ctx.fill();
    // encostas: descendo para a direita ficam na sombra; subindo, levam um brilho suave
    for (let k = 0; k < points.length - 1; k++) {
        const [x1, y1] = points[k], [x2, y2] = points[k + 1];
        const down = y2 > y1;
        ctx.fillStyle = down ? `rgba(0, 0, 20, ${0.16 + 0.1 * pal.light})` : `rgba(255, 255, 240, ${0.07 * pal.light})`;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - (x2 - x1) * 0.45, bottom);
        ctx.lineTo(x1, bottom);
        ctx.closePath();
        ctx.fill();
    }
    const horizonY = base - 1;

    if (snowCaps > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * snowCaps})`;
        for (let rep = -1; rep <= 1; rep++) {
            for (let i = 0; i < n; i++) {
                const h = ridge[i] * height;
                if (h < height * 0.55) continue;
                const x = rep * width + (i / n) * width - offset;
                if (x < -50 || x > view.w + 50) continue;
                ctx.beginPath();
                ctx.moveTo(x, horizonY - h);
                ctx.lineTo(x - 14, horizonY - h + 16);
                ctx.lineTo(x + 14, horizonY - h + 16);
                ctx.closePath();
                ctx.fill();
            }
        }
    }
};

// Projeção 3D → tela (camY: altura do ponto menos a altura da câmera)
const project = (camX, camY, camZ) => {
    const scale = CAM_DEPTH / camZ;
    return {
        x: view.w / 2 + scale * camX * view.sx,
        y: view.horizon - scale * camY * view.sy,
        w: scale * ROAD_W * view.sx,
        scale,
    };
};

let frameId = 0;

// Iluminação própria do túnel (as lâmpadas do teto), independente da hora do dia
const TUNNEL_HAZE = [24, 22, 20];
const TUNNEL_ROAD = [[62, 60, 58], [57, 55, 53]];
const TUNNEL_SIDE = [74, 71, 66];

// Pseudoaleatório fixo por número (ondas da água e detalhes que não podem tremer a cada quadro)
const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
};

// Trecho visível do segmento: se a ponta de perto (p1) ficou abaixo de maxY (escondida atrás de um morro
// mais perto), corta o trecho na altura de maxY para não pintar por cima do que está na frente.
const clipNear = (p1, p2, maxY) => {
    if (p1.y <= maxY) return p1;
    const t = (maxY - p2.y) / (p1.y - p2.y);
    return { x: lerp(p2.x, p1.x, t), y: maxY, w: lerp(p2.w, p1.w, t), scale: lerp(p2.scale, p1.scale, t) };
};

const drawRoad = (pal) => {
    frameId++;
    const baseIdx = Math.floor(state.position / SEG_LEN) % TRACK_SEGS;
    const basePercent = (state.position % SEG_LEN) / SEG_LEN;
    const baseSeg = segments[baseIdx];
    let x = 0;
    let dx = -(baseSeg.curve * basePercent);
    let maxY = view.h;
    const playerWorldX = state.playerX * ROAD_W;
    const camY = state.playerY + CAM_H; // a câmera acompanha a altura da pista sob o carro
    const wet = pal.rainAmount || 0;
    // com o farol alto no escuro, a neblina "abre" e dá para ver mais longe
    const fogDensity = pal.fogDensity * (state.highBeam ? 1 - 0.4 * darkness(pal) : 1);
    const visible = [];
    const camInTunnel = !!findSegment(state.position).tunnel;

    // Chão ao longe (cor da neblina): cobre a faixa entre o horizonte e o último segmento desenhado
    ctx.fillStyle = rgb(mixRgb(pal.fog, pal.grass1, 0.15));
    ctx.fillRect(0, view.horizon, view.w, view.h - view.horizon);

    for (let n = 0; n < DRAW_DIST; n++) {
        const seg = segments[(baseIdx + n) % TRACK_SEGS];
        const looped = seg.index < baseIdx;
        const z1 = seg.index * SEG_LEN - (state.position - (looped ? TRACK_LEN : 0));
        const z2 = z1 + SEG_LEN;
        const p1 = project(x - playerWorldX, segY(seg.index) - camY, z1);
        const p2 = project(x + dx - playerWorldX, segY(seg.index + 1) - camY, z2);
        x += dx;
        dx += seg.curve;

        seg.view = { frame: frameId, p1, p2, clip: maxY, n, fog: Math.exp(-Math.pow(n / DRAW_DIST, 2) * fogDensity), drawn: false };
        visible.push(seg);

        if (z1 <= CAM_DEPTH || p2.y >= p1.y || p2.y >= maxY) continue;
        seg.view.drawn = true;

        const fog = seg.view.fog;
        const alt = Math.floor(seg.index / RUMBLE_LEN) % 2;
        const tunnel = seg.tunnel;
        const hazeFog = tunnel ? Math.exp(-Math.pow(n / 90, 2) * 1.2) : fog;
        const f = tunnel ? (c) => rgb(mixRgb(TUNNEL_HAZE, c, hazeFog)) : (c) => rgb(mixRgb(pal.fog, c, fog));
        const q1 = clipNear(p1, p2, maxY);
        const y1 = q1.y + 1;

        // Chão dos lados: grama, água (ponte) ou a calçada do túnel
        if (seg.bridge) drawWater(seg, q1, p2, pal, fog);
        else {
            // Visto de fora, o chão do túnel só existe entre as paredes; dos lados (além da montanha) é campo
            const tunnelFloor = tunnel && camInTunnel;
            let ground = tunnelFloor ? TUNNEL_SIDE : alt ? pal.grass1 : pal.grass2;
            // praia, cerrado, caatinga e cidade: o chão muda aos poucos (com neve fica quase todo branco)
            const land = ground;
            const tint = (kind) => mixRgb(land, BIOME_GROUND[kind][alt].map((c) => c * darken(pal.light)), 1 - 0.85 * pal.snowAmount);
            if (!tunnel && (seg.bA !== "campo" || seg.bB !== "campo")) {
                // a praia fica só do lado do mar: do outro lado continua o campo
                const side = (kind) => (kind === "campo" || kind === "praia" ? land : tint(kind));
                ground = mixRgb(side(seg.bA), side(seg.bB), seg.bT);
            }
            // margens do rio: barranco de terra
            if (seg.bank && !tunnel) ground = mixRgb(ground, [118, 92, 60].map((c) => c * darken(pal.light)), 0.85);
            ctx.fillStyle = tunnel && !tunnelFloor ? rgb(mixRgb(pal.fog, ground, fog)) : f(ground);
            ctx.fillRect(0, p2.y, view.w, q1.y - p2.y + 1);
            if (tunnel && !tunnelFloor) poly(q1.x - q1.w * TUNNEL_W, y1, q1.x + q1.w * TUNNEL_W, y1, p2.x + p2.w * TUNNEL_W, p2.y, p2.x - p2.w * TUNNEL_W, p2.y, f(TUNNEL_SIDE));
            // faixa de areia entre a pista e o mar (só do lado esquerdo)
            const beach = tunnel ? 0 : biomeWeight(seg, "praia");
            if (beach > 0.02) poly(-2, y1, q1.x - q1.w, y1, p2.x - p2.w, p2.y, -2, p2.y, f(mixRgb(ground, tint("praia"), beach)));
            // o mar à esquerda da praia, com a espuma na beira
            // caatinga: rachaduras no chão seco
            const dry = biomeWeight(seg, "caatinga");
            if (dry > 0.3 && !tunnel && hash(seg.index * 3) < 0.35 && q1.y - p2.y > 1.5) {
                ctx.strokeStyle = `rgba(70, 40, 20, ${0.35 * dry * fog})`;
                ctx.lineWidth = Math.max(0.6, (q1.y - p2.y) * 0.12);
                [-1, 1].forEach((sd) => {
                    const u = sd * (1.6 + hash(seg.index + sd) * 3);
                    const cx = lerp(q1.x, p2.x, 0.5) + u * lerp(q1.w, p2.w, 0.5);
                    const cw = lerp(q1.w, p2.w, 0.5) * 0.4, cy = lerp(q1.y, p2.y, 0.5);
                    ctx.beginPath();
                    ctx.moveTo(cx - cw, cy);
                    ctx.lineTo(cx - cw * 0.3, cy - (q1.y - p2.y) * 0.3);
                    ctx.lineTo(cx + cw * 0.2, cy + (q1.y - p2.y) * 0.2);
                    ctx.lineTo(cx + cw, cy - (q1.y - p2.y) * 0.1);
                    ctx.stroke();
                });
            }
            if (seg.seaK > 0.02) {
                const off = lerp(9, 2.7, seg.seaK);
                const s1 = q1.x - q1.w * off, s2 = p2.x - p2.w * off;
                if (s1 > 0 || s2 > 0) {
                    const band = Math.floor((seg.index + state.time * 2) / 2) % 2;
                    const sea = waterColor(pal);
                    poly(-2, y1, s1, y1, s2, p2.y, -2, p2.y, f(band ? sea : sea.map((c) => c * 0.92)));
                    const fw1 = q1.w * 0.12, fw2 = p2.w * 0.12;
                    poly(s1, y1, s1 + fw1, y1, s2 + fw2, p2.y, s2, p2.y, f(mixRgb([250, 250, 245], sea, 0.25 + 0.3 * Math.sin(state.time * 3 + seg.index * 0.4))));
                }
            }
        }
        // A pista é desenhada de perto para longe e a grama acima desce 1 px sobre o trecho da frente:
        // o asfalto, a zebra e o pátio também descem 1 px (y1) para cobrir essa fresta, senão aparece
        // um risco de grama atravessando a pista na emenda dos trechos.

        // Pátio da oficina (asfalto mais claro do lado da pista)
        if (seg.pit) {
            const w1 = pitWidth(seg.index), w2 = pitWidth(seg.index + 1);
            const sd = seg.pit, apron = f(pal.road1.map((c) => Math.min(255, c * 1.25 + 14)));
            poly(q1.x + sd * q1.w, y1, q1.x + sd * q1.w * (1 + w1), y1, p2.x + sd * p2.w * (1 + w2), p2.y, p2.x + sd * p2.w, p2.y, apron);
        }

        const r1 = q1.w / 6, r2 = p2.w / 6;
        // na ponte a beira é uma mureta de concreto; no túnel, faixas amarelas e pretas
        const rumble = seg.bridge ? (alt ? [196, 196, 190] : [170, 170, 166]) : tunnel ? (alt ? [215, 180, 40] : [40, 40, 44]) : alt ? pal.rumble1 : pal.rumble2;
        poly(q1.x - q1.w - r1, y1, q1.x - q1.w, y1, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, f(rumble));
        poly(q1.x + q1.w + r1, y1, q1.x + q1.w, y1, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, f(rumble));
        let road = tunnel ? TUNNEL_ROAD[alt] : alt ? pal.road1 : pal.road2;
        // Chuva: o asfalto molhado fica mais escuro e reflete o céu
        if (wet > 0 && !tunnel) road = mixRgb(road.map((c) => c * (1 - 0.15 * wet)), pal.skyBot, 0.12 * wet);
        poly(q1.x - q1.w, y1, q1.x + q1.w, y1, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, f(road));
        // poças com o brilho do céu, em pontos fixos da pista
        if (wet > 0.2 && !tunnel && n > 6 && hash(seg.index) < 0.18) {
            const u = hash(seg.index + 7) * 1.4 - 0.7;
            const pw = 0.18 + hash(seg.index + 3) * 0.2;
            ctx.fillStyle = rgb(mixRgb(pal.skyBot, [255, 255, 255], 0.2), 0.22 * wet * fog);
            ctx.beginPath();
            ctx.ellipse(lerp(q1.x, p2.x, 0.5) + u * lerp(q1.w, p2.w, 0.5), lerp(q1.y, p2.y, 0.5), pw * lerp(q1.w, p2.w, 0.5), Math.max(0.5, (q1.y - p2.y) * 0.35), 0, 0, Math.PI * 2);
            ctx.fill();
        }

        if (alt) {
            const l1 = q1.w / 32, l2 = p2.w / 32;
            const laneColor = f(tunnel ? [235, 215, 150] : pal.lane);
            [-1 / 3, 1 / 3].forEach((lane) => {
                const lx1 = q1.x + q1.w * 2 * lane;
                const lx2 = p2.x + p2.w * 2 * lane;
                poly(lx1 - l1 / 2, q1.y, lx1 + l1 / 2, q1.y, lx2 + l2 / 2, p2.y, lx2 - l2 / 2, p2.y, laneColor);
            });
        }
        // Corrida: faixas quadriculadas de largada e chegada pintadas na pista
        if (state.mode === "race") {
            const abs = state.dist + z1; // z do mundo do começo deste segmento
            const inSeg = (lineZ) => lineZ >= abs && lineZ < abs + SEG_LEN;
            if (state.lines.some((line) => inSeg(line.z))) drawChecker(q1, p2, f);
        }
        maxY = p2.y;
    }
    return visible;
};

// Água embaixo da ponte: azul com o reflexo do céu, faixas de ondas e brilhos que andam
const waterColor = (pal) => mixRgb(mixRgb(pal.skyBot, [28, 92, 150], 0.6), [10, 20, 40], clamp(0.6 - pal.light, 0, 0.6));
const drawWater = (seg, p1, p2, pal, fog) => {
    const river = seg.bridge === "rio";
    // rio: água esverdeada correndo de lado (os brilhos andam da direita para a esquerda)
    const base = river ? mixRgb(waterColor(pal), [60, 125, 125].map((c) => c * darken(pal.light)), 0.35) : waterColor(pal);
    const band = Math.floor((seg.index + state.time * 2) / 2) % 2;
    ctx.fillStyle = rgb(mixRgb(pal.fog, band ? base : base.map((c) => c * 0.9), fog));
    ctx.fillRect(0, p2.y, view.w, p1.y - p2.y + 1);
    // brilhos das ondas (fixos por segmento, piscando devagar)
    const h = p1.y - p2.y;
    if (h < 0.6) return;
    const glint = 0.35 + 0.35 * Math.sin(state.time * 2 + seg.index);
    ctx.fillStyle = `rgba(255, 255, 255, ${glint * fog * (0.25 + 0.5 * pal.light)})`;
    for (let k = 0; k < 4; k++) {
        const u = river ? ((hash(seg.index * 4 + k) * 14 - state.time * 1.6) % 14 + 14) % 14 - 7 : (hash(seg.index * 4 + k) * 2 - 1) * 7;
        if (Math.abs(u) < 1.25) continue; // embaixo da pista não aparece
        const cx = lerp(p1.x, p2.x, 0.5) + u * lerp(p1.w, p2.w, 0.5);
        const ww = lerp(p1.w, p2.w, 0.5) * 0.35;
        ctx.fillRect(cx - ww / 2, p2.y + h * 0.3, ww, Math.max(0.6, h * 0.3));
    }
};

/**
 * Túnel: paredes, teto e lâmpadas, desenhados de longe para perto por cima da pista. Na entrada, a
 * encosta do morro com a boca do túnel; dentro dele, a moldura escura em volta da tela.
 */
const drawTunnel = (visible, pal) => {
    const inside = findSegment(state.position).tunnel; // a câmera está dentro do túnel
    let nearest = null;
    for (let k = visible.length - 1; k >= 0; k--) {
        const seg = visible[k];
        const { p1, p2, n } = seg.view;
        if (n < 1) continue;
        if (!seg.view.drawn) {
            // A pista da entrada está escondida atrás de uma lombada, mas a montanha é alta:
            // aparece de longe por cima dela (antes só surgia bem perto).
            if (seg.index === TUNNEL.from && seg.tunnel && !inside && p1.scale > 0) drawPortal(seg, pal, true);
            continue;
        }
        if (seg.tunnel) {
            const fogT = Math.exp(-Math.pow(n / 90, 2) * 1.2);
            const f = (c) => rgb(mixRgb(TUNNEL_HAZE, c, fogT));
            const tw1 = p1.w * TUNNEL_W, tw2 = p2.w * TUNNEL_W;
            const c1 = p1.y - p1.scale * TUNNEL_H * view.sy, c2 = p2.y - p2.scale * TUNNEL_H * view.sy;
            const alt = Math.floor(seg.index / 2) % 2;
            // paredes: barrado claro embaixo (azulejo) e concreto em cima
            const wall = (sx) => {
                const xa = p1.x + sx * tw1, xb = p2.x + sx * tw2;
                const ma = lerp(p1.y, c1, 0.32), mb = lerp(p2.y, c2, 0.32);
                poly(xa, p1.y + 1, xa, ma, xb, mb, xb, p2.y, f(alt ? [150, 148, 140] : [140, 138, 131]));
                poly(xa, ma, xa, c1, xb, c2, xb, mb, f(alt ? [92, 88, 84] : [86, 82, 78]));
                // luzes de sinalização na parede, a meia altura
                if (seg.index % 3 === 0) {
                    const ly = lerp(p1.y, c1, 0.42), lw = Math.max(1, p1.w * 0.03);
                    ctx.fillStyle = f([255, 170, 60]);
                    ctx.fillRect(xa - lw / 2, ly - lw, lw, lw * 2);
                }
            };
            wall(-1);
            wall(1);
            poly(p1.x - tw1, c1, p1.x + tw1, c1, p2.x + tw2, c2, p2.x - tw2, c2, f(alt ? [52, 50, 48] : [47, 45, 43]));
            // lâmpadas do teto (passam por cima do carro), com o clarão
            if (seg.index % 4 === 0) {
                const lw1 = p1.w * 0.22;
                const lyA = c1, lyB = lerp(c1, c2, 0.45);
                poly(p1.x - lw1, lyA, p1.x + lw1, lyA, lerp(p1.x, p2.x, 0.45) + lw1 * 0.9, lyB, lerp(p1.x, p2.x, 0.45) - lw1 * 0.9, lyB, f([255, 236, 170]));
                if (n < 40 && detailed()) { // só as de perto (as de longe somadas estouravam em branco); no Simples, sem o clarão
                    ctx.save();
                    ctx.globalCompositeOperation = "lighter";
                    const gx = p1.x, gy = (lyA + lyB) / 2, gr = p1.w * 0.9;
                    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
                    g.addColorStop(0, `rgba(255, 220, 140, ${0.3 * (1 - n / 40)})`);
                    g.addColorStop(1, "rgba(255, 220, 140, 0)");
                    ctx.fillStyle = g;
                    ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
                    ctx.restore();
                }
            }
            if (inside && p1.y > view.horizon) nearest = seg;
        }
        // entrada vista de fora: a encosta com a boca do túnel
        if (seg.index === TUNNEL.from && seg.tunnel && !inside) drawPortal(seg, pal);
    }
    // Dentro do túnel: tudo fora da seção mais próxima é parede ou teto (moldura escura)
    if (inside && nearest) {
        const { p1 } = nearest.view;
        const tw = p1.w * TUNNEL_W, c = p1.y - p1.scale * TUNNEL_H * view.sy;
        ctx.fillStyle = rgb([44, 42, 40]);
        ctx.beginPath();
        ctx.rect(-10, -10, view.w + 20, view.h + 20);
        ctx.rect(p1.x - tw, c, tw * 2, view.h + 10 - c);
        ctx.fill("evenodd");
    }
};

/** Retângulo da boca do túnel no começo do segmento (para recortar o que fica lá dentro). */
const tunnelMouth = (seg) => {
    const { p1 } = seg.view;
    const tw = p1.w * TUNNEL_W;
    return { x: p1.x - tw, y: p1.y - p1.scale * TUNNEL_H * view.sy, w: tw * 2, h: view.h - (p1.y - p1.scale * TUNNEL_H * view.sy) };
};

// Encosta do morro em volta da entrada: rocha com degradê, grama no alto e a moldura de concreto da boca
const drawPortal = (seg, pal, hidden = false) => {
    const { p1, fog } = seg.view;
    const m = tunnelMouth(seg);
    const u = p1.scale * view.sx;
    const top = p1.y - p1.scale * TUNNEL_H * 2.6 * view.sy;
    const span = ROAD_W * 9 * u;
    const shade = darken(pal.light);
    const f = (c, k = 1) => rgb(mixRgb(pal.fog, c.map((v) => v * shade * k), fog));
    ctx.save();
    // um morro mais perto pode esconder parte da encosta
    ctx.beginPath();
    ctx.rect(0, 0, view.w, seg.view.clip);
    ctx.clip();
    // silhueta do morro (arredondada) com o buraco da boca
    const hill = () => {
        ctx.moveTo(p1.x - span, p1.y + 1);
        for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            const bump = Math.pow(Math.sin(t * Math.PI), 0.6) + 0.08 * Math.sin(t * 31);
            ctx.lineTo(p1.x - span + t * span * 2, p1.y - (p1.y - top) * bump);
        }
        ctx.lineTo(p1.x + span, p1.y + 1);
        ctx.closePath();
    };
    const g = ctx.createLinearGradient(0, top, 0, p1.y);
    g.addColorStop(0, f([92, 120, 70]));
    g.addColorStop(0.18, f([110, 100, 88]));
    g.addColorStop(1, f([70, 64, 58]));
    ctx.fillStyle = g;
    ctx.beginPath();
    hill();
    ctx.rect(m.x, m.y, m.w, m.h);
    ctx.fill("evenodd");
    // de longe (a pista da entrada escondida pela lombada), o lado de dentro ainda não foi desenhado: boca escura
    if (hidden) {
        ctx.fillStyle = rgb(mixRgb(pal.fog, TUNNEL_HAZE.map((v) => v * 0.7), fog));
        ctx.fillRect(m.x, m.y, m.w, m.h);
    }
    // moldura de concreto em volta da boca (com brilho no alto)
    const fr = Math.max(1, ROAD_W * 0.12 * u);
    ctx.fillStyle = f([190, 186, 176]);
    ctx.beginPath();
    ctx.rect(m.x - fr, m.y - fr, m.w + fr * 2, p1.y - m.y + fr);
    ctx.rect(m.x, m.y, m.w, p1.y - m.y + 1);
    ctx.fill("evenodd");
    ctx.fillStyle = `rgba(255, 255, 255, ${0.25 * pal.light * fog})`;
    ctx.fillRect(m.x - fr, m.y - fr, m.w + fr * 2, fr * 0.35);
    // placa TÚNEL em cima da boca
    const size = fr * 1.6;
    if (size >= 5) {
        ctx.fillStyle = f([30, 90, 190]);
        ctx.fillRect(p1.x - size * 2.6, m.y - fr - size * 1.5, size * 5.2, size * 1.3);
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 ${size}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("TÚNEL", p1.x, m.y - fr - size * 0.85);
    }
    ctx.restore();
};

const CHECK_LIGHT = [245, 245, 245];
const CHECK_DARK = [22, 22, 26];

const drawChecker = (p1, p2, f) => {
    const rows = 2, cols = 14;
    for (let r = 0; r < rows; r++) {
        const t1 = r / rows, t2 = (r + 1) / rows;
        const ax = lerp(p1.x, p2.x, t1), aw = lerp(p1.w, p2.w, t1), ay = lerp(p1.y, p2.y, t1);
        const bx = lerp(p1.x, p2.x, t2), bw = lerp(p1.w, p2.w, t2), by = lerp(p1.y, p2.y, t2);
        for (let c = 0; c < cols; c++) {
            const u1 = -1 + (2 * c) / cols, u2 = -1 + (2 * (c + 1)) / cols;
            poly(ax + aw * u1, ay, ax + aw * u2, ay, bx + bw * u2, by, bx + bw * u1, by,
                f((r + c) % 2 ? CHECK_DARK : CHECK_LIGHT));
        }
    }
};

// ---------- Objetos (vetoriais) ----------

const darken = (light) => 0.25 + 0.75 * light;

// Árvore com volume: sombra no chão, tronco com degradê e copa em três andares, cada um com o lado
// esquerdo iluminado, o direito na sombra, a base mais escura e um brilho na ponta (como nos carros).
const drawTree = (x, y, w, pal, alpha) => {
    const h = w * 1.9;
    const shade = darken(pal.light);
    const fancy = w >= 14;
    ctx.globalAlpha = alpha;
    if (fancy) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.22 * pal.light + 0.08})`;
        ctx.beginPath();
        ctx.ellipse(x + w * 0.08, y, w * 0.5, w * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    const trunk = [90, 60, 35];
    if (fancy) {
        const tg = ctx.createLinearGradient(x - w * 0.06, 0, x + w * 0.06, 0);
        tg.addColorStop(0, rgb(trunk.map((c) => c * shade * 1.25)));
        tg.addColorStop(1, rgb(trunk.map((c) => c * shade * 0.55)));
        ctx.fillStyle = tg;
    } else {
        ctx.fillStyle = rgb(trunk.map((c) => c * shade));
    }
    ctx.fillRect(x - w * 0.06, y - h * 0.22, w * 0.12, h * 0.22);
    const green = pal.snowAmount > 0.5 ? [70, 110, 95] : [40, 120, 60];
    for (let i = 0; i < 3; i++) {
        const ty = y - h * 0.18 - i * h * 0.24;
        const tw = w * (0.55 - i * 0.12);
        const tip = ty - h * 0.36;
        const tone = (k) => rgb(green.map((c) => clamp(c * shade * k, 0, 255)));
        if (fancy) {
            const lg = ctx.createLinearGradient(x - tw, 0, x + tw, 0);
            lg.addColorStop(0, tone(1.12 + i * 0.08));
            lg.addColorStop(0.45, tone(1 + i * 0.08));
            lg.addColorStop(0.55, tone(0.74 + i * 0.06));
            lg.addColorStop(1, tone(0.58 + i * 0.05));
            ctx.fillStyle = lg;
        } else {
            ctx.fillStyle = tone(0.85 + i * 0.1);
        }
        ctx.beginPath();
        ctx.moveTo(x, tip);
        ctx.lineTo(x - tw, ty);
        ctx.quadraticCurveTo(x, ty + h * 0.05, x + tw, ty);
        ctx.closePath();
        ctx.fill();
        if (fancy) {
            // base mais escura (a sombra do andar de cima) e um brilho na ponta, do lado da luz
            ctx.fillStyle = `rgba(0, 20, 0, ${0.18 + 0.1 * pal.light})`;
            ctx.beginPath();
            ctx.moveTo(x - tw, ty);
            ctx.quadraticCurveTo(x, ty + h * 0.05, x + tw, ty);
            ctx.lineTo(x + tw * 0.8, ty - h * 0.05);
            ctx.quadraticCurveTo(x, ty - h * 0.01, x - tw * 0.8, ty - h * 0.05);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = `rgba(230, 255, 200, ${0.22 * pal.light})`;
            ctx.beginPath();
            ctx.moveTo(x, tip);
            ctx.lineTo(x - tw * 0.38, tip + h * 0.16);
            ctx.lineTo(x - tw * 0.12, tip + h * 0.17);
            ctx.closePath();
            ctx.fill();
        }
        if (pal.snowAmount > 0.05) {
            ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * pal.snowAmount})`;
            ctx.beginPath();
            ctx.moveTo(x, tip);
            ctx.lineTo(x - tw * 0.45, ty - h * 0.2);
            ctx.lineTo(x + tw * 0.45, ty - h * 0.2);
            ctx.closePath();
            ctx.fill();
        }
    }
    ctx.globalAlpha = 1;
};

// Poste de beira de pista: branco com degradê (redondo) e o refletor
const drawPost = (x, y, w, pal, alpha) => {
    const h = w * 2.6;
    ctx.globalAlpha = alpha;
    if (pal.light > 0.35) {
        if (w >= 6) {
            const g = ctx.createLinearGradient(x - w * 0.12, 0, x + w * 0.12, 0);
            g.addColorStop(0, "#ffffff");
            g.addColorStop(1, "#a8a8b0");
            ctx.fillStyle = g;
        } else {
            ctx.fillStyle = "#e8e8e8";
        }
        ctx.fillRect(x - w * 0.12, y - h, w * 0.24, h);
    }
    // refletor (brilha à noite com os faróis)
    ctx.fillStyle = pal.light > 0.35 ? "#ff5a3c" : "#ffb347";
    ctx.fillRect(x - w * 0.12, y - h, w * 0.24, h * 0.18);
    ctx.globalAlpha = 1;
};

// Placa de curva: poste de metal com brilho, chapa com borda, degradê, chanfro claro em cima e sombra
const drawSign = (x, y, w, dir, pal, alpha) => {
    const h = w * 1.6;
    const fancy = w >= 16;
    const d = dir || 1;
    ctx.globalAlpha = alpha;
    if (fancy) {
        const pg = ctx.createLinearGradient(x - w * 0.05, 0, x + w * 0.05, 0);
        pg.addColorStop(0, "#8a8f96");
        pg.addColorStop(0.4, "#c8ccd2");
        pg.addColorStop(1, "#4a4e55");
        ctx.fillStyle = pg;
        ctx.fillRect(x - w * 0.05, y - h, w * 0.1, h);
        ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
        ctx.beginPath();
        ctx.ellipse(x + w * 0.1, y, w * 0.35, w * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.fillStyle = "#555";
        ctx.fillRect(x - w * 0.05, y - h, w * 0.1, h);
    }
    const bx = x - w * 0.5, by = y - h - w * 0.5, bw = w, bh = w * 0.6;
    const lit = pal.light > 0.35;
    if (fancy) {
        // borda preta, chapa amarela com degradê, chanfro claro e sombra embaixo
        ctx.fillStyle = "#1c1c1c";
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx - w * 0.03, by - w * 0.03, bw + w * 0.06, bh + w * 0.06, w * 0.06);
        else ctx.rect(bx - w * 0.03, by - w * 0.03, bw + w * 0.06, bh + w * 0.06);
        ctx.fill();
        const g = ctx.createLinearGradient(0, by, 0, by + bh);
        g.addColorStop(0, lit ? "#ffe066" : "#d9ad1a");
        g.addColorStop(0.5, lit ? "#ffcc00" : "#c79a00");
        g.addColorStop(1, lit ? "#d9a400" : "#8f6e00");
        ctx.fillStyle = g;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, w * 0.04);
        else ctx.rect(bx, by, bw, bh);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * pal.light})`;
        ctx.fillRect(bx + w * 0.04, by + w * 0.03, bw - w * 0.08, w * 0.04);
    } else {
        ctx.fillStyle = lit ? "#ffcc00" : "#c79a00";
        ctx.fillRect(bx, by, bw, bh);
    }
    // setas (chevrons) apontando para o lado da curva
    ctx.fillStyle = "#222";
    [-0.22, 0.12].forEach((off) => {
        const ax = x + d * (off + 0.12) * w;
        ctx.beginPath();
        ctx.moveTo(ax, y - h - w * 0.2);
        ctx.lineTo(ax - d * w * 0.18, y - h - w * 0.4);
        ctx.lineTo(ax - d * w * 0.28, y - h - w * 0.4);
        ctx.lineTo(ax - d * w * 0.1, y - h - w * 0.2);
        ctx.lineTo(ax - d * w * 0.28, y - h);
        ctx.lineTo(ax - d * w * 0.18, y - h);
        ctx.closePath();
        ctx.fill();
    });
    ctx.globalAlpha = 1;
};

// Carro visto de trás, com volume: degradês na carroceria e na cabine, brilho de verniz, teto visto
// de cima (só uma faixa, maior quanto mais perto o carro está), difusor preto com a descarga de
// duas saídas afastadas. Na noite só as lanternas aparecem com força.
const drawCar = (x, y, w, color, pal, { alpha = 1, player = false, tilt = 0, braking = false, number = 0, dents = null, damage = 0, signal = 0, blinking = false, reversing = false, scratches = null } = {}) => {
    const h = w * 0.55;
    const light = player ? Math.max(pal.light, 0.55) : pal.light;
    const shade = darken(light);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.transform(1, 0, tilt, 1, 0, 0);

    // sombra
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.02, w * 0.55, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // pneus: borracha com degradê (mais clara no meio), cantos arredondados e sulcos
    [-0.48, 0.32].forEach((tx) => {
        if (w < 20) {
            ctx.fillStyle = "#111";
            ctx.fillRect(tx * w, -h * 0.28, w * 0.16, h * 0.28);
            return;
        }
        const tg = ctx.createLinearGradient(tx * w, 0, (tx + 0.16) * w, 0);
        tg.addColorStop(0, "#08080a");
        tg.addColorStop(0.5, "#2e2e34");
        tg.addColorStop(1, "#08080a");
        ctx.fillStyle = tg;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(tx * w, -h * 0.29, w * 0.16, h * 0.29, w * 0.03);
        else ctx.rect(tx * w, -h * 0.29, w * 0.16, h * 0.29);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        for (let i = 1; i < 4; i++) ctx.fillRect((tx + 0.02) * w, -h * 0.29 + i * h * 0.07, w * 0.12, h * 0.022);
    });

    // carroceria (cor escurecida conforme a luz do ambiente): clara no alto, escura embaixo e nas pontas
    const paint = (k) => rgb(color.map((c) => clamp(c * shade * k + (k > 1 ? (k - 1) * 70 * shade : 0), 0, 255)));
    const fancy = w >= 20;
    const bodyPath = () => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-w * 0.5, -h * 0.72, w, h * 0.55, h * 0.14);
        else ctx.rect(-w * 0.5, -h * 0.72, w, h * 0.55);
    };
    if (fancy) {
        const bg = ctx.createLinearGradient(0, -h * 0.72, 0, -h * 0.17);
        bg.addColorStop(0, paint(1.3));
        bg.addColorStop(0.22, paint(1.05));
        bg.addColorStop(0.6, paint(0.92));
        bg.addColorStop(1, paint(0.62));
        ctx.fillStyle = bg;
    } else {
        ctx.fillStyle = paint(1);
    }
    bodyPath();
    ctx.fill();
    if (fancy) {
        const sides = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
        sides.addColorStop(0, "rgba(0, 0, 0, 0.38)");
        sides.addColorStop(0.15, "rgba(0, 0, 0, 0)");
        sides.addColorStop(0.85, "rgba(0, 0, 0, 0)");
        sides.addColorStop(1, "rgba(0, 0, 0, 0.38)");
        ctx.fillStyle = sides;
        bodyPath();
        ctx.fill();
    }
    // cabine: o alto (onde fica o vidro) com os cantos um pouco arredondados
    const cabin = () => {
        ctx.beginPath();
        ctx.moveTo(-w * 0.36, -h * 0.7);
        ctx.lineTo(-w * 0.285, -h * 0.955);
        ctx.quadraticCurveTo(-w * 0.272, -h, -w * 0.235, -h);
        ctx.lineTo(w * 0.235, -h);
        ctx.quadraticCurveTo(w * 0.272, -h, w * 0.285, -h * 0.955);
        ctx.lineTo(w * 0.36, -h * 0.7);
        ctx.closePath();
    };
    if (fancy) {
        const cg = ctx.createLinearGradient(-w * 0.36, 0, w * 0.36, 0);
        cg.addColorStop(0, paint(0.7));
        cg.addColorStop(0.5, paint(1.02));
        cg.addColorStop(1, paint(0.7));
        ctx.fillStyle = cg;
    }
    cabin();
    ctx.fill();

    // teto visto de cima (como numa câmera um pouco acima do carro), com o reflexo do céu
    const roofH = clamp((y - view.horizon) / view.sy, 0, 1.1) * view.pitch * h * 0.24;
    if (fancy && roofH > 0.8) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.255, -h + 1);
        ctx.bezierCurveTo(-w * 0.26, -h - roofH * 0.75, -w * 0.22, -h - roofH, -w * 0.15, -h - roofH);
        ctx.lineTo(w * 0.15, -h - roofH);
        ctx.bezierCurveTo(w * 0.22, -h - roofH, w * 0.26, -h - roofH * 0.75, w * 0.255, -h + 1);
        ctx.closePath();
        const rg = ctx.createLinearGradient(0, -h - roofH, 0, -h);
        rg.addColorStop(0, paint(1.0));
        rg.addColorStop(1, paint(1.25));
        ctx.fillStyle = rg;
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.22 * light})`;
        ctx.beginPath();
        ctx.ellipse(-w * 0.05, -h - roofH * 0.5, w * 0.12, roofH * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // retrovisores: haste escura e a capa na cor do carro, com um brilho em cima
    if (w >= 20) {
        [-1, 1].forEach((sx) => {
            ctx.fillStyle = "rgba(15, 15, 18, 0.85)";
            ctx.fillRect(sx < 0 ? -w * 0.42 : w * 0.34, -h * 0.79, w * 0.08, h * 0.035);
            ctx.fillStyle = rgb(color.map((c) => c * shade * 0.9));
            ctx.beginPath();
            ctx.ellipse(sx * w * 0.45, -h * 0.79, w * 0.055, h * 0.055, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(255, 255, 255, ${0.25 * light})`;
            ctx.beginPath();
            ctx.ellipse(sx * w * 0.445, -h * 0.815, w * 0.03, h * 0.016, 0, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    // difusor preto embaixo do para-choque, com um recorte no meio e a descarga de duas saídas
    if (fancy) {
        const dg = ctx.createLinearGradient(0, -h * 0.24, 0, -h * 0.09);
        dg.addColorStop(0, "#34343a");
        dg.addColorStop(1, "#0d0d10");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.moveTo(-w * 0.42, -h * 0.24);
        ctx.lineTo(w * 0.42, -h * 0.24);
        ctx.lineTo(w * 0.36, -h * 0.1);
        ctx.lineTo(-w * 0.36, -h * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.14 * light})`;
        ctx.fillRect(-w * 0.4, -h * 0.235, w * 0.8, h * 0.016);
        // um recorte escuro em volta de cada saída da descarga
        ctx.fillStyle = "#060607";
        [-EXHAUST_X, EXHAUST_X].forEach((ex) => {
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect((ex - 0.065) * w, -h * 0.2, w * 0.13, h * 0.09, h * 0.03);
            else ctx.rect((ex - 0.065) * w, -h * 0.2, w * 0.13, h * 0.09);
            ctx.fill();
        });
    } else {
        ctx.fillStyle = "#121215";
        ctx.fillRect(-w * 0.4, -h * 0.22, w * 0.8, h * 0.1);
    }
    [-EXHAUST_X, EXHAUST_X].forEach((ex) => {
        ctx.fillStyle = "#b4b4bc";
        ctx.beginPath();
        ctx.ellipse(ex * w, -h * 0.15, w * 0.042, h * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0b0b0d";
        ctx.beginPath();
        ctx.ellipse(ex * w, -h * 0.148, w * 0.028, h * 0.026, 0, 0, Math.PI * 2);
        ctx.fill();
    });

    // vidro traseiro: escuro embaixo e mais claro no alto, com dois reflexos inclinados
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-w * 0.31, -h * 0.72);
    ctx.lineTo(-w * 0.24, -h * 0.95);
    ctx.lineTo(w * 0.24, -h * 0.95);
    ctx.lineTo(w * 0.31, -h * 0.72);
    ctx.closePath();
    const glass = ctx.createLinearGradient(0, -h * 0.95, 0, -h * 0.72);
    glass.addColorStop(0, "rgba(58, 78, 108, 0.92)");
    glass.addColorStop(1, "rgba(12, 18, 30, 0.92)");
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.clip();

    // motorista dinossauro no carro do jogador
    if (player) drawDriver(w, h);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.08 + 0.14 * light})`;
    ctx.beginPath();
    ctx.moveTo(-w * 0.06, -h * 0.95);
    ctx.lineTo(w * 0.06, -h * 0.95);
    ctx.lineTo(-w * 0.1, -h * 0.72);
    ctx.lineTo(-w * 0.24, -h * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.1, -h * 0.95);
    ctx.lineTo(w * 0.15, -h * 0.95);
    ctx.lineTo(w * 0.01, -h * 0.72);
    ctx.lineTo(-w * 0.04, -h * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // brilho de verniz no alto da carroceria (faixa que some nas pontas) e um reflexo mais forte
    if (fancy) {
        const sh = ctx.createLinearGradient(-w * 0.46, 0, w * 0.46, 0);
        sh.addColorStop(0, "rgba(255, 255, 255, 0)");
        sh.addColorStop(0.3, `rgba(255, 255, 255, ${0.3 * light})`);
        sh.addColorStop(0.7, `rgba(255, 255, 255, ${0.18 * light})`);
        sh.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = sh;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-w * 0.46, -h * 0.69, w * 0.92, h * 0.06, h * 0.03);
        else ctx.rect(-w * 0.46, -h * 0.69, w * 0.92, h * 0.06);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * light})`;
        ctx.beginPath();
        ctx.ellipse(-w * 0.3, -h * 0.665, w * 0.08, h * 0.02, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.18 * light})`;
        ctx.fillRect(-w * 0.45, -h * 0.68, w * 0.9, h * 0.06);
    }

    // placa
    ctx.fillStyle = `rgba(230, 230, 230, ${0.4 + 0.5 * light})`;
    ctx.fillRect(-w * 0.1, -h * 0.36, w * 0.2, h * 0.1);

    // número do carro na traseira
    if (number && w > 24) {
        const bw = w * 0.24, bh = h * 0.21, by = -h * 0.62;
        ctx.fillStyle = `rgba(248, 248, 248, ${0.5 + 0.5 * light})`;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-bw / 2, by, bw, bh, bh * 0.25);
        else ctx.rect(-bw / 2, by, bw, bh);
        ctx.fill();
        ctx.fillStyle = "#111";
        ctx.font = `900 ${bh * 0.86}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(number), 0, by + bh * 0.54, bw * 0.92);
    }

    // lanternas (acendem mais à noite e na frenagem); a do lado muito batido quebra
    const lampOn = light < 0.5 || braking;
    const hitSide = (sx) => (dents || []).filter((d) => Math.sign(d.x) === sx).length;
    const broken = (sx) => damage >= 0.6 && hitSide(sx) >= 2;
    [-1, 1].forEach((sx) => {
        const lx = sx < 0 ? -w * 0.46 : w * 0.3;
        if (broken(sx) || !fancy) {
            ctx.fillStyle = broken(sx) ? "#3a1512" : lampOn ? "#ff3b30" : "#a3241d";
            ctx.fillRect(lx, -h * 0.56, w * 0.16, h * 0.1);
            return;
        }
        const lg = ctx.createLinearGradient(0, -h * 0.56, 0, -h * 0.46);
        lg.addColorStop(0, lampOn ? "#ff9a8c" : "#e0544a");
        lg.addColorStop(0.45, lampOn ? "#ff3b30" : "#a3241d");
        lg.addColorStop(1, lampOn ? "#b3140c" : "#5e100c");
        ctx.fillStyle = lg;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(lx, -h * 0.56, w * 0.16, h * 0.1, h * 0.025);
        else ctx.rect(lx, -h * 0.56, w * 0.16, h * 0.1);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + 0.3 * light})`;
        ctx.fillRect(lx + w * 0.02, -h * 0.548, w * 0.05, h * 0.018);
    });
    // setas (âmbar, logo abaixo das lanternas): a do lado da manobra pisca antes de mudar de faixa
    if (w >= 10) {
        [-1, 1].forEach((sx) => {
            const on = signal === sx || signal === 2;
            const lx = sx < 0 ? -w * 0.46 : w * 0.3;
            ctx.fillStyle = on ? "#ffc23a" : blinking && fancy ? "#8a5a12" : rgb([150, 95, 25].map((c) => c * shade));
            ctx.fillRect(sx < 0 ? lx : lx + w * 0.07, -h * 0.455, w * 0.09, h * 0.05);
        });
    }
    if (scratches && scratches.length) {
        // riscos de raspar na parede: pintura arrancada em traços finos
        ctx.lineWidth = Math.max(0.6, w * 0.005);
        scratches.forEach((sc, i) => {
            const sx = sc.x * w, sy = sc.y * h;
            ctx.strokeStyle = i % 2 ? `rgba(225, 225, 225, ${0.35 + 0.3 * light})` : "rgba(40, 40, 40, 0.45)";
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx - Math.sign(sc.x) * sc.len * w, sy + h * 0.015);
            ctx.stroke();
        });
    }
    if (dents && dents.length) drawDamage(w, h, dents, damage, light);
    if (reversing) {
        // luzes de ré (brancas, por dentro das lanternas)
        [-1, 1].forEach((sx) => {
            const lx = sx < 0 ? -w * 0.29 : w * 0.21;
            ctx.fillStyle = "#f4f8ff";
            ctx.fillRect(lx, -h * 0.545, w * 0.08, h * 0.075);
        });
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        [-0.25, 0.25].forEach((lx) => {
            const g = ctx.createRadialGradient(lx * w, -h * 0.51, 0, lx * w, -h * 0.51, w * 0.18);
            g.addColorStop(0, "rgba(235, 245, 255, 0.45)");
            g.addColorStop(1, "rgba(235, 245, 255, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(lx * w - w * 0.18, -h * 0.51 - w * 0.18, w * 0.36, w * 0.36);
        });
        ctx.restore();
    }
    if (signal) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        (signal === 2 ? [-1, 1] : [signal]).forEach((sd) => {
            const sx = sd * w * 0.42;
            const g = ctx.createRadialGradient(sx, -h * 0.43, 0, sx, -h * 0.43, w * 0.32);
            g.addColorStop(0, "rgba(255, 180, 40, 0.75)");
            g.addColorStop(1, "rgba(255, 180, 40, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(sx - w * 0.32, -h * 0.43 - w * 0.32, w * 0.64, w * 0.64);
        });
        ctx.restore();
    }
    if (lampOn) {
        ctx.globalCompositeOperation = "lighter";
        [-0.38, 0.38].filter((lx) => !broken(Math.sign(lx))).forEach((lx) => {
            const g = ctx.createRadialGradient(lx * w, -h * 0.51, 0, lx * w, -h * 0.51, w * 0.3);
            g.addColorStop(0, `rgba(255, 60, 40, ${braking ? 0.7 : 0.5})`);
            g.addColorStop(1, "rgba(255, 60, 40, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(lx * w - w * 0.3, -h * 0.51 - w * 0.3, w * 0.6, w * 0.6);
        });
    }
    ctx.restore();
};

/**
 * Dino motorista visto de costas pelo vidro traseiro: ombros, pescoço, cabeça com volume e uma
 * placa laranja no alto da cabeça.
 */
const drawDriver = (w, h) => {
    const cx = -w * 0.09;
    const ellipse = (x, y, rx, ry, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    };
    // ombros e pescoço
    ellipse(cx, -h * 0.715, w * 0.13, h * 0.065, "#239b7b");
    ctx.fillStyle = "#2bb18d";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cx - w * 0.042, -h * 0.82, w * 0.084, h * 0.11, w * 0.03);
    else ctx.rect(cx - w * 0.042, -h * 0.82, w * 0.084, h * 0.11);
    ctx.fill();
    // cabeça vista de trás, com luz no alto à esquerda
    const hg = ctx.createRadialGradient(cx - w * 0.03, -h * 0.885, w * 0.01, cx, -h * 0.85, w * 0.085);
    hg.addColorStop(0, "#7debcf");
    hg.addColorStop(0.55, "#34cca3");
    hg.addColorStop(1, "#1f8f72");
    ellipse(cx, -h * 0.85, w * 0.072, h * 0.08, hg);
    // uma placa laranja no alto da cabeça
    // [altura da base, meia largura, altura da placa] (frações de h e w); a metade direita fica na sombra
    [[0.88, 0.026, 0.06]].forEach(([base, half, tall]) => {
        const by = -h * base, ty = -h * (base + tall);
        ctx.fillStyle = "#f5b021";
        ctx.beginPath();
        ctx.moveTo(cx - w * half, by);
        ctx.lineTo(cx, ty);
        ctx.lineTo(cx + w * half, by);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(160, 90, 0, 0.45)";
        ctx.beginPath();
        ctx.moveTo(cx, ty);
        ctx.lineTo(cx + w * half, by);
        ctx.lineTo(cx, by);
        ctx.closePath();
        ctx.fill();
    });
};

/** Amassados (sombra funda com a borda clara) e, muito batido, o vidro trincado e o para-choque solto. */
const drawDamage = (w, h, dents, damage, light) => {
    dents.forEach((d) => {
        const cx = d.x * w, cy = d.y * h, r = d.r * w;
        ctx.fillStyle = `rgba(0, 0, 0, ${0.28 + 0.12 * damage})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.6, d.x * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 * light})`;
        ctx.lineWidth = Math.max(0.6, w * 0.008);
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.6, d.x * 0.8, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        // risco da tinta saindo do amassado
        ctx.strokeStyle = `rgba(200, 200, 200, ${0.35 * light})`;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.2, cy);
        ctx.lineTo(cx + Math.sign(d.x) * r * 1.6, cy + r * 0.3);
        ctx.stroke();
    });
    if (damage >= 0.5) {
        // vidro traseiro trincado
        ctx.strokeStyle = "rgba(220, 230, 255, 0.55)";
        ctx.lineWidth = Math.max(0.6, w * 0.006);
        ctx.beginPath();
        const gx = w * 0.06, gy = -h * 0.84;
        [[-0.2, -0.93], [0.22, -0.9], [-0.27, -0.75], [0.18, -0.74], [0.02, -0.95]].forEach(([tx, ty]) => {
            ctx.moveTo(gx, gy);
            ctx.lineTo(tx * w, ty * h);
        });
        ctx.stroke();
    }
    if (damage >= 0.75) {
        // para-choque solto, caído de um lado
        ctx.strokeStyle = "rgba(30, 30, 34, 0.9)";
        ctx.lineWidth = Math.max(1, h * 0.06);
        ctx.beginPath();
        ctx.moveTo(-w * 0.46, -h * 0.2);
        ctx.lineTo(w * 0.46, -h * 0.1);
        ctx.stroke();
    }
};

// Bandeira quadriculada tremulando presa no topo de um poste
const drawFlag = (px, py, dir, u) => {
    const cols = 5, rows = 4;
    const fw = 380 * u, fh = 260 * u;
    const cw = fw / cols, ch = fh / rows;
    for (let c = 0; c < cols; c++) {
        const wave = Math.sin(state.time * 7 + c * 0.9) * 26 * u * (c / cols);
        for (let r = 0; r < rows; r++) {
            ctx.fillStyle = (r + c) % 2 ? "#16161a" : "#f5f5f5";
            const x = dir > 0 ? px + c * cw : px - (c + 1) * cw;
            ctx.fillRect(x, py + r * ch + wave, cw + 0.5, ch + 0.5);
        }
    }
};

// Pórtico sobre a pista: LARGADA (com o farol) ou CHEGADA (quadriculado com bandeiras)
const drawGantry = (x, y, scale, line, pal, alpha) => {
    const kind = line.kind;
    const u = scale * view.sx;
    const half = ROAD_W * 1.14 * u;
    const poleW = Math.max(1, 70 * u);
    const top = y - 2300 * u;
    const bannerH = 420 * u;
    const shade = darken(Math.max(pal.light, 0.45));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgb([200 * shade, 205 * shade, 214 * shade]);
    ctx.fillRect(x - half - poleW / 2, top, poleW, y - top);
    ctx.fillRect(x + half - poleW / 2, top, poleW, y - top);

    if (kind === "finish") {
        const cols = 20, rows = 2;
        const cw = (half * 2) / cols, ch = bannerH / rows;
        for (let c = 0; c < cols; c++) {
            for (let r = 0; r < rows; r++) {
                ctx.fillStyle = (r + c) % 2 ? "#16161a" : "#f5f5f5";
                ctx.fillRect(x - half + c * cw, top + r * ch, cw + 0.5, ch + 0.5);
            }
        }
        drawFlag(x - half, top - 300 * u, -1, u);
        drawFlag(x + half, top - 300 * u, 1, u);
    } else {
        ctx.fillStyle = "#1b2133";
        ctx.fillRect(x - half, top, half * 2, bannerH);
        ctx.fillStyle = "#34cca3";
        ctx.fillRect(x - half, top + bannerH - 40 * u, half * 2, 40 * u);
    }

    const size = bannerH * 0.6;
    if (size >= 5) {
        const label = kind === "finish" ? "CHEGADA" : kind === "lap" ? line.label : "LARGADA";
        ctx.font = `900 ${size}px ui-monospace, Consolas, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        if (kind === "finish") {
            const tw = ctx.measureText(label).width + size * 0.6;
            ctx.fillStyle = "#c0392b";
            ctx.fillRect(x - tw / 2, top + bannerH * 0.12, tw, bannerH * 0.76);
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, x - (kind === "start" ? half * 0.35 : 0), top + bannerH / 2);
    }

    // Farol da largada (vermelho na contagem, verde depois)
    if (kind === "start") {
        const lr = 70 * u;
        const bw = lr * 7, bh = lr * 2.6;
        const bx = x + half * 0.35 - bw / 2, by = top + (bannerH - bh) / 2;
        ctx.fillStyle = "#07090f";
        ctx.fillRect(bx, by, bw, bh);
        const green = state.phase !== "countdown" && !(state.phase === "paused" && state.resumePhase === "countdown");
        for (let i = 0; i < 3; i++) {
            ctx.fillStyle = green ? "#38ff6a" : "#ff2d2d";
            ctx.beginPath();
            ctx.arc(bx + lr * 1.3 + i * lr * 2.2, by + bh / 2, lr * 0.8, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
};

// ---------- Volume das construções ----------
// Uma casa à direita da pista mostra a parede do lado esquerdo (a que dá para a pista) e vice-versa:
// essa lateral vai "para o fundo", na direção do ponto de fuga (centro do horizonte).
const DEPTH_K = 0.1;
const toVp = (px, py, k = DEPTH_K) => [px + (view.w / 2 - px) * k, py + (view.horizon - py) * k];
const quad = (pts, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fill();
};
/** Parede lateral (lado de dentro) de uma caixa de largura w e altura h com a base em (x, y). */
const sideWall = (x, y, w, h, color) => {
    const side = Math.sign(x - view.w / 2) || 1;
    const ex = x - side * w / 2; // quina do lado da pista
    const [bx1, by1] = toVp(ex, y), [bx2, by2] = toVp(ex, y - h);
    quad([[ex, y], [ex, y - h], [bx2, by2], [bx1, by1]], color);
    return { side, ex, back: [[bx1, by1], [bx2, by2]] };
};
// Fachada com degradê (clara no alto, mais escura e com sombra junto ao chão)
const facade = (x0, y0, w, h, c3, shade) => {
    const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
    g.addColorStop(0, rgb(c3.map((c) => clamp(c * shade * 1.08, 0, 255))));
    g.addColorStop(0.85, rgb(c3.map((c) => c * shade * 0.94)));
    g.addColorStop(1, rgb(c3.map((c) => c * shade * 0.72)));
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
};
// Janela com vidro em degradê, moldura clara e um reflexo inclinado (ou acesa à noite)
const windowPane = (wx, wy, ww, wh, lit, shade, light) => {
    if (lit) {
        ctx.fillStyle = "#ffd66b";
        ctx.fillRect(wx, wy, ww, wh);
        return;
    }
    if (ww < 4) {
        ctx.fillStyle = rgb([60, 90, 120].map((c) => c * shade));
        ctx.fillRect(wx, wy, ww, wh);
        return;
    }
    const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
    g.addColorStop(0, rgb([110, 145, 180].map((c) => c * shade)));
    g.addColorStop(1, rgb([35, 55, 80].map((c) => c * shade)));
    ctx.fillStyle = g;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.25 * light})`;
    ctx.beginPath();
    ctx.moveTo(wx + ww * 0.15, wy);
    ctx.lineTo(wx + ww * 0.45, wy);
    ctx.lineTo(wx + ww * 0.1, wy + wh);
    ctx.lineTo(wx, wy + wh);
    ctx.lineTo(wx, wy + wh * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgb([235, 235, 230].map((c) => c * shade));
    ctx.lineWidth = Math.max(0.6, ww * 0.1);
    ctx.strokeRect(wx, wy, ww, wh);
};
const groundShadow = (x, y, w, light) => {
    ctx.fillStyle = `rgba(0, 0, 0, ${0.12 + 0.18 * light})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.62, w * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
};

// Casa à beira da pista: parede lateral e água do telhado em perspectiva, fachada com degradê,
// janelas com vidro e reflexo (acesas à noite)
const drawHouse = (x, y, w, color, gable, pal, alpha) => {
    const h = w * 0.62;
    const shade = darken(pal.light);
    const fancy = w >= 24 && detailed();
    const base = HOUSE_COLORS[color];
    ctx.globalAlpha = alpha;
    const roofC = [150, 60, 40];
    const roofTop = y - h - w * (gable ? 0.36 : 0.22);
    if (fancy) {
        groundShadow(x, y, w, pal.light);
        const s = sideWall(x, y, w, h, rgb(base.map((c) => c * shade * 0.7)));
        // água do telhado do lado de dentro, indo para o fundo
        const eave = [s.ex - s.side * w * 0.08 * (gable ? 1 : 0.75), y - h];
        const ridge = gable ? [x, roofTop] : [x - s.side * w * 0.42, roofTop];
        quad([eave, ridge, toVp(...ridge), toVp(...eave)], rgb(roofC.map((c) => c * shade * 0.78)));
        facade(x - w / 2, y - h, w, h, base, shade);
    } else {
        ctx.fillStyle = rgb(base.map((c) => c * shade));
        ctx.fillRect(x - w / 2, y - h, w, h);
    }
    // telhado (frente) com degradê
    if (fancy) {
        const rg = ctx.createLinearGradient(0, roofTop, 0, y - h);
        rg.addColorStop(0, rgb(roofC.map((c) => c * shade * 1.2)));
        rg.addColorStop(1, rgb(roofC.map((c) => c * shade * 0.85)));
        ctx.fillStyle = rg;
    } else {
        ctx.fillStyle = rgb(roofC.map((c) => c * shade));
    }
    ctx.beginPath();
    if (gable) {
        ctx.moveTo(x - w * 0.58, y - h);
        ctx.lineTo(x, roofTop);
        ctx.lineTo(x + w * 0.58, y - h);
    } else {
        ctx.moveTo(x - w * 0.56, y - h);
        ctx.lineTo(x - w * 0.42, roofTop);
        ctx.lineTo(x + w * 0.42, roofTop);
        ctx.lineTo(x + w * 0.56, y - h);
    }
    ctx.closePath();
    ctx.fill();
    if (fancy) {
        // telhas (linhas) e a sombra do beiral na parede
        ctx.strokeStyle = "rgba(0, 0, 0, 0.12)";
        ctx.lineWidth = Math.max(0.6, w * 0.006);
        for (let k = 1; k < 4; k++) {
            const ty = lerp(roofTop, y - h, k / 4);
            const half = gable ? w * 0.58 * (k / 4) : w * (0.42 + 0.14 * (k / 4));
            ctx.beginPath();
            ctx.moveTo(x - half, ty);
            ctx.lineTo(x + half, ty);
            ctx.stroke();
        }
        ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
        ctx.fillRect(x - w / 2, y - h, w, h * 0.06);
    }
    if (pal.snowAmount > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * pal.snowAmount})`;
        ctx.fillRect(x - w * 0.5, y - h - w * 0.03, w, w * 0.05);
    }
    // porta (com degradê e maçaneta) e janelas
    ctx.fillStyle = rgb([90, 55, 30].map((c) => c * shade));
    ctx.fillRect(x - w * 0.08, y - h * 0.55, w * 0.16, h * 0.55);
    if (fancy) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
        ctx.fillRect(x - w * 0.08, y - h * 0.55, w * 0.04, h * 0.55);
        ctx.fillStyle = "#e8c860";
        ctx.fillRect(x + w * 0.045, y - h * 0.28, w * 0.015, w * 0.015);
    }
    const lit = pal.light < 0.5;
    [-0.3, 0.3].forEach((wx) => windowPane(x + wx * w - w * 0.09, y - h * 0.72, w * 0.18, h * 0.26, lit, shade, pal.light));
    if (lit) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255, 200, 90, 0.18)";
        [-0.3, 0.3].forEach((wx) => ctx.fillRect(x + wx * w - w * 0.14, y - h * 0.78, w * 0.28, h * 0.38));
        ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
};

// Prédio de 2 ou 3 andares: lateral em perspectiva com faixas de janelas, fachada com degradê,
// faixa entre os andares e janelas com vidro e reflexo (acesas à noite)
const drawBuilding = (x, y, w, floors, color, pal, alpha) => {
    const fh = w * 0.4; // altura de um andar
    const h = fh * floors + w * 0.06;
    const shade = darken(pal.light);
    const fancy = w >= 24 && detailed();
    const base = HOUSE_COLORS[color];
    const lit = pal.light < 0.5;
    ctx.globalAlpha = alpha;
    if (fancy) {
        groundShadow(x, y, w, pal.light);
        const s = sideWall(x, y, w * 1.06, h + w * 0.03, rgb(base.map((c) => c * shade * 0.66)));
        // janelas da lateral (faixas finas indo para o fundo)
        for (let f = 0; f < floors; f++) {
            const wy = y - fh * (f + 1) + fh * 0.3;
            const a1 = [s.ex, wy], a2 = [s.ex, wy + fh * 0.36];
            const k1 = 0.3, k2 = 0.75;
            const pa = toVp(...a1, DEPTH_K * k1), pb = toVp(...a1, DEPTH_K * k2), pc = toVp(...a2, DEPTH_K * k2), pd = toVp(...a2, DEPTH_K * k1);
            quad([pa, pb, pc, pd], lit && (f + color) % 3 !== 0 ? "#e8bc5a" : rgb([45, 65, 90].map((c) => c * shade)));
        }
        facade(x - w / 2, y - h, w, h, base.map((c) => c * 0.92), shade);
    } else {
        ctx.fillStyle = rgb(base.map((c) => c * shade * 0.92));
        ctx.fillRect(x - w / 2, y - h, w, h);
    }
    // platibanda no topo (com brilho em cima)
    ctx.fillStyle = rgb([120, 120, 125].map((c) => c * shade));
    ctx.fillRect(x - w * 0.53, y - h - w * 0.04, w * 1.06, w * 0.07);
    if (fancy) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.25 * pal.light})`;
        ctx.fillRect(x - w * 0.53, y - h - w * 0.04, w * 1.06, w * 0.015);
        ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
        ctx.fillRect(x - w / 2, y - h + w * 0.03, w, w * 0.03);
        // faixas entre os andares
        ctx.fillStyle = rgb(base.map((c) => clamp(c * shade * 1.12, 0, 255)));
        for (let f = 1; f < floors; f++) ctx.fillRect(x - w / 2, y - fh * f - w * 0.012, w, w * 0.024);
    }
    if (pal.snowAmount > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * pal.snowAmount})`;
        ctx.fillRect(x - w * 0.53, y - h - w * 0.06, w * 1.06, w * 0.03);
    }
    // porta no térreo (de vidro)
    ctx.fillStyle = rgb([90, 55, 30].map((c) => c * shade));
    ctx.fillRect(x - w * 0.09, y - fh * 0.7, w * 0.18, fh * 0.7);
    if (fancy) windowPane(x - w * 0.075, y - fh * 0.66, w * 0.15, fh * 0.62, false, shade * 0.8, pal.light);
    const cols = [-0.34, -0.12, 0.12, 0.34];
    const windows = [];
    for (let f = 0; f < floors; f++) {
        const wy = y - fh * (f + 1) + fh * 0.25;
        cols.forEach((wx, c) => {
            if (f === 0 && (c === 1 || c === 2)) return; // espaço da porta
            windows.push([x + wx * w - w * 0.07, wy, w * 0.14, fh * 0.42, (f * 7 + c * 3 + color) % 4 !== 0]);
        });
    }
    windows.forEach(([wx, wy, ww, wh, on]) => windowPane(wx, wy, ww, wh, lit && on, shade, pal.light));
    if (lit) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255, 200, 90, 0.18)";
        windows.forEach(([wx, wy, ww, wh, on]) => on && ctx.fillRect(wx - ww * 0.3, wy - wh * 0.2, ww * 1.6, wh * 1.4));
        ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
};

// ---------- Objetos da praia, da caatinga e da cidade ----------

// Coqueiro: tronco curvo com anéis e degradê, folhas em arco (lado claro e lado na sombra) e cocos
const drawPalm = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 1.9;
    const fancy = w >= 14;
    const lean = (Math.sin(x * 0.013) > 0 ? 1 : -1) * w * 0.25;
    const tx = x + lean, ty = y - h;
    ctx.globalAlpha = alpha;
    if (fancy) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + 0.18 * pal.light})`;
        ctx.beginPath();
        ctx.ellipse(x + w * 0.15, y, w * 0.45, w * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    // tronco
    const trunk = (k) => rgb([150, 110, 70].map((c) => c * shade * k));
    ctx.strokeStyle = trunk(1);
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, w * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - lean * 0.2, y - h * 0.55, tx, ty);
    ctx.stroke();
    if (fancy) {
        ctx.strokeStyle = trunk(0.65);
        ctx.lineWidth = Math.max(0.6, w * 0.012);
        for (let k = 1; k < 8; k++) {
            const t = k / 8;
            const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * (x - lean * 0.2) + t * t * tx;
            const py = y - h * t;
            ctx.beginPath();
            ctx.moveTo(px - w * 0.035, py);
            ctx.lineTo(px + w * 0.035, py - w * 0.01);
            ctx.stroke();
        }
    }
    ctx.lineCap = "butt";
    // folhas
    const leaves = [[-1, 0.15], [-0.6, -0.25], [0, -0.4], [0.6, -0.25], [1, 0.15], [-0.85, 0.45], [0.85, 0.45]];
    const green = pal.snowAmount > 0.5 ? [80, 120, 100] : [50, 140, 60];
    leaves.forEach(([dx, dy], k) => {
        const ex = tx + dx * w * 0.62, ey = ty + dy * w * 0.5 + w * 0.12;
        const cx = tx + dx * w * 0.3, cy = ty + dy * w * 0.5 - w * 0.22;
        const lit = dx <= 0;
        ctx.fillStyle = rgb(green.map((c) => c * shade * (lit ? 1.12 : 0.78) * (k > 4 ? 0.85 : 1)));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(cx, cy - w * 0.08, ex, ey);
        ctx.quadraticCurveTo(cx, cy + w * 0.06, tx, ty + w * 0.04);
        ctx.closePath();
        ctx.fill();
    });
    if (fancy) {
        ctx.fillStyle = rgb([110, 70, 35].map((c) => c * shade));
        [[-0.05, 0.06], [0.05, 0.07], [0, 0.11]].forEach(([dx, dy]) => {
            ctx.beginPath();
            ctx.arc(tx + dx * w, ty + dy * w, w * 0.045, 0, Math.PI * 2);
            ctx.fill();
        });
    }
    ctx.globalAlpha = 1;
};

// Guarda-sol listrado com a sombra na areia
const UMBRELLA_COLORS = [[230, 60, 60], [40, 120, 220], [250, 190, 40], [40, 170, 120]];
const drawUmbrella = (x, y, w, color, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 1.1;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + 0.2 * pal.light})`;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.15, y, w * 0.5, w * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgb([235, 235, 230].map((c) => c * shade));
    ctx.fillRect(x - w * 0.02, y - h, Math.max(1, w * 0.04), h);
    const c3 = UMBRELLA_COLORS[color % UMBRELLA_COLORS.length];
    const top = y - h - w * 0.18;
    for (let k = 0; k < 6; k++) {
        const a = x - w * 0.55 + (k / 6) * w * 1.1, b = x - w * 0.55 + ((k + 1) / 6) * w * 1.1;
        ctx.fillStyle = rgb((k % 2 ? [250, 250, 245] : c3).map((c) => c * shade * (k < 3 ? 1.05 : 0.85)));
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(a, y - h + w * 0.08);
        ctx.quadraticCurveTo((a + b) / 2, y - h + w * 0.02, b, y - h + w * 0.08);
        ctx.closePath();
        ctx.fill();
    }
    ctx.globalAlpha = 1;
};

// Mandacaru (cacto da caatinga): tronco e braços com degradê (lado da luz mais claro) e frisos verticais
const drawCactus = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 1.6;
    const fancy = w >= 12;
    const green = [70, 128, 96]; // verde-azulado do mandacaru
    ctx.globalAlpha = alpha;
    if (fancy) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + 0.2 * pal.light})`;
        ctx.beginPath();
        ctx.ellipse(x + w * 0.2, y, w * 0.4, w * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    const part = (px, py, pw, ph) => {
        if (fancy) {
            const g = ctx.createLinearGradient(px, 0, px + pw, 0);
            g.addColorStop(0, rgb(green.map((c) => c * shade * 1.25)));
            g.addColorStop(0.5, rgb(green.map((c) => c * shade)));
            g.addColorStop(1, rgb(green.map((c) => c * shade * 0.6)));
            ctx.fillStyle = g;
        } else {
            ctx.fillStyle = rgb(green.map((c) => c * shade));
        }
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, pw / 2);
        else ctx.rect(px, py, pw, ph);
        ctx.fill();
    };
    const tw = w * 0.22;
    part(x - tw / 2, y - h, tw, h);
    // braços: um mais alto à esquerda, outro mais baixo à direita
    part(x - w * 0.42, y - h * 0.72, tw * 0.75, h * 0.34);
    part(x - w * 0.42, y - h * 0.42, w * 0.34, tw * 0.75);
    part(x + w * 0.25, y - h * 0.62, tw * 0.75, h * 0.28);
    part(x + w * 0.08, y - h * 0.38, w * 0.33, tw * 0.75);
    if (fancy) {
        ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
        ctx.lineWidth = Math.max(0.5, w * 0.012);
        [-0.04, 0.04].forEach((dx) => {
            ctx.beginPath();
            ctx.moveTo(x + dx * w, y - h * 0.95);
            ctx.lineTo(x + dx * w, y - h * 0.05);
            ctx.stroke();
        });
    }
    if (pal.snowAmount > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * pal.snowAmount})`;
        ctx.fillRect(x - tw / 2, y - h, tw, w * 0.06);
    }
    ctx.globalAlpha = 1;
};

// Pedra da caatinga: lado iluminado e lado na sombra
const drawRock = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 0.55;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgb([170, 110, 70].map((c) => c * shade));
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y);
    ctx.lineTo(x - w * 0.35, y - h * 0.7);
    ctx.lineTo(x - w * 0.05, y - h);
    ctx.lineTo(x + w * 0.3, y - h * 0.8);
    ctx.lineTo(x + w * 0.5, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgb([120, 72, 45].map((c) => c * shade));
    ctx.beginPath();
    ctx.moveTo(x - w * 0.05, y - h);
    ctx.lineTo(x + w * 0.3, y - h * 0.8);
    ctx.lineTo(x + w * 0.5, y);
    ctx.lineTo(x + w * 0.05, y);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
};

// Arranha-céu: lateral em perspectiva, fachada de vidro em degradê com o reflexo do céu, faixas de janelas
// (acesas à noite), coroa no topo e luz vermelha piscando lá em cima
const TOWER_COLORS = [[120, 150, 180], [170, 175, 185], [90, 120, 140], [190, 170, 140]];
const drawTower = (x, y, w, floors, color, pal, alpha) => {
    const shade = darken(pal.light);
    const fh = w * 0.22;
    const h = fh * floors + w * 0.1;
    const base = TOWER_COLORS[color % TOWER_COLORS.length];
    const fancy = w >= 20 && detailed();
    const lit = pal.light < 0.5;
    ctx.globalAlpha = alpha;
    if (fancy) {
        groundShadow(x, y, w, pal.light);
        sideWall(x, y, w, h, rgb(base.map((c) => c * shade * 0.6)));
        const g = ctx.createLinearGradient(x - w / 2, y - h, x + w / 2, y);
        g.addColorStop(0, rgb(mixRgb(base, pal.skyBot, 0.35).map((c) => c * shade * 1.1)));
        g.addColorStop(0.5, rgb(base.map((c) => c * shade)));
        g.addColorStop(1, rgb(base.map((c) => c * shade * 0.7)));
        ctx.fillStyle = g;
    } else {
        ctx.fillStyle = rgb(base.map((c) => c * shade));
    }
    ctx.fillRect(x - w / 2, y - h, w, h);
    // faixas de janelas (andares)
    if (w >= 8) {
        for (let f = 0; f < floors; f++) {
            const wy = y - fh * (f + 1) + fh * 0.25;
            for (let c = 0; c < 5; c++) {
                const on = lit && (f * 5 + c * 3 + color) % 3 !== 0;
                ctx.fillStyle = on ? "#ffd66b" : rgb([40, 60, 85].map((v) => v * shade));
                ctx.fillRect(x - w * 0.44 + c * w * 0.18, wy, w * 0.14, fh * 0.5);
            }
        }
    }
    if (fancy) {
        // reflexo inclinado na fachada
        ctx.fillStyle = `rgba(255, 255, 255, ${0.12 * pal.light})`;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5, y - h * 0.55);
        ctx.lineTo(x - w * 0.5, y - h * 0.75);
        ctx.lineTo(x + w * 0.5, y - h);
        ctx.lineTo(x + w * 0.5, y - h * 0.8);
        ctx.closePath();
        ctx.fill();
    }
    // coroa e antena
    ctx.fillStyle = rgb([80, 85, 95].map((c) => c * shade));
    ctx.fillRect(x - w * 0.52, y - h - w * 0.05, w * 1.04, w * 0.07);
    ctx.fillRect(x - Math.max(0.5, w * 0.012), y - h - w * 0.4, Math.max(1, w * 0.024), w * 0.36);
    if (Math.floor(state.time * 1.5) % 2 === 0) {
        ctx.fillStyle = "#ff3b30";
        ctx.beginPath();
        ctx.arc(x, y - h - w * 0.4, Math.max(1, w * 0.03), 0, Math.PI * 2);
        ctx.fill();
    }
    if (lit) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255, 200, 90, 0.08)";
        ctx.fillRect(x - w * 0.55, y - h, w * 1.1, h);
        ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
};

// Placa verde de distância (como nas estradas): dois postes, borda branca e duas linhas de texto
const drawDistSign = (x, y, w, label, dist, pal, alpha) => {
    const shade = darken(Math.max(pal.light, 0.45));
    const bw = w, bh = w * 0.5, by = y - w * 0.95 - bh;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgb([140, 145, 150].map((c) => c * shade));
    ctx.fillRect(x - bw * 0.35, by + bh, Math.max(1, w * 0.04), y - by - bh);
    ctx.fillRect(x + bw * 0.31, by + bh, Math.max(1, w * 0.04), y - by - bh);
    ctx.fillStyle = rgb([245, 245, 245].map((c) => c * shade));
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - bw / 2, by, bw, bh, w * 0.05);
    else ctx.rect(x - bw / 2, by, bw, bh);
    ctx.fill();
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, rgb([30, 140, 80].map((c) => c * shade)));
    g.addColorStop(1, rgb([15, 100, 55].map((c) => c * shade)));
    ctx.fillStyle = g;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - bw / 2 + w * 0.03, by + w * 0.03, bw - w * 0.06, bh - w * 0.06, w * 0.035);
    else ctx.rect(x - bw / 2 + w * 0.03, by + w * 0.03, bw - w * 0.06, bh - w * 0.06);
    ctx.fill();
    const size = bh * 0.3;
    if (size >= 4) {
        ctx.fillStyle = "#ffffff";
        ctx.font = `800 ${size}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, by + bh * 0.34, bw * 0.86);
        ctx.font = `600 ${size * 0.9}px system-ui, sans-serif`;
        ctx.fillText(dist, x, by + bh * 0.7, bw * 0.86);
    }
    ctx.globalAlpha = 1;
};

// ---------- Cerrado e caatinga ----------

// Árvore do cerrado: tronco torto com galhos e a copa baixa e larga, em tufos (lado da luz mais claro)
const drawCerradoTree = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 1.25;
    const fancy = w >= 14;
    const flip = Math.sin(x * 0.021) > 0 ? 1 : -1;
    ctx.globalAlpha = alpha;
    if (fancy) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + 0.18 * pal.light})`;
        ctx.beginPath();
        ctx.ellipse(x + w * 0.1, y, w * 0.55, w * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.strokeStyle = rgb([95, 65, 40].map((c) => c * shade));
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, w * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + flip * w * 0.15, y - h * 0.3, x - flip * w * 0.12, y - h * 0.45, x + flip * w * 0.05, y - h * 0.62);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, w * 0.035);
    ctx.beginPath();
    ctx.moveTo(x - flip * w * 0.02, y - h * 0.42);
    ctx.quadraticCurveTo(x - flip * w * 0.25, y - h * 0.5, x - flip * w * 0.32, y - h * 0.68);
    ctx.moveTo(x + flip * w * 0.04, y - h * 0.55);
    ctx.quadraticCurveTo(x + flip * w * 0.3, y - h * 0.58, x + flip * w * 0.36, y - h * 0.72);
    ctx.stroke();
    ctx.lineCap = "butt";
    const green = pal.snowAmount > 0.5 ? [100, 120, 100] : [95, 125, 55];
    [[-0.32, -0.74, 0.24], [0.05, -0.8, 0.3], [0.36, -0.76, 0.22], [-0.12, -0.9, 0.2], [0.2, -0.92, 0.18]].forEach(([dx, dy, r], k) => {
        const cx = x + flip * dx * w, cy = y + dy * h, rr = r * w;
        if (fancy) {
            const g = ctx.createRadialGradient(cx - rr * 0.35, cy - rr * 0.35, rr * 0.1, cx, cy, rr);
            g.addColorStop(0, rgb(green.map((c) => c * shade * 1.3)));
            g.addColorStop(1, rgb(green.map((c) => c * shade * 0.7)));
            ctx.fillStyle = g;
        } else {
            ctx.fillStyle = rgb(green.map((c) => c * shade * (0.85 + k * 0.05)));
        }
        ctx.beginPath();
        ctx.ellipse(cx, cy, rr, rr * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
};

// Cupinzeiro: montinho de terra avermelhada, com volume e calombos
const drawTermite = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    const s = w * 0.45;
    ctx.globalAlpha = alpha;
    const g = ctx.createLinearGradient(x - s * 0.5, 0, x + s * 0.5, 0);
    g.addColorStop(0, rgb([190, 120, 75].map((c) => c * shade)));
    g.addColorStop(1, rgb([120, 70, 40].map((c) => c * shade)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.55, y);
    ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.9, x - s * 0.1, y - s * 1.3);
    ctx.quadraticCurveTo(x + s * 0.05, y - s * 1.5, x + s * 0.18, y - s * 1.1);
    ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.7, x + s * 0.6, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgb([160, 95, 55].map((c) => c * shade));
    ctx.beginPath();
    ctx.ellipse(x + s * 0.3, y - s * 0.5, s * 0.16, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
};

// Capim do cerrado: tufo de folhas finas, dourado
const drawGrass = (x, y, w, pal, alpha) => {
    if (w < 3) return;
    const shade = darken(pal.light);
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(0.6, w * 0.035);
    for (let k = 0; k < 9; k++) {
        const t = k / 8 - 0.5;
        ctx.strokeStyle = rgb((k % 2 ? [205, 180, 90] : [170, 150, 70]).map((c) => c * shade));
        ctx.beginPath();
        ctx.moveTo(x + t * w * 0.3, y);
        ctx.quadraticCurveTo(x + t * w * 0.5, y - w * 0.4, x + t * w * 1.1 + Math.sin(state.time * 2 + k) * w * 0.03, y - w * (0.6 + 0.25 * Math.cos(k)));
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
};

// Arbusto seco da caatinga: galhos cinzentos sem folhas, espalhados (com um verdinho às vezes)
const drawDryBush = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 0.9;
    ctx.globalAlpha = alpha;
    if (w >= 12) {
        ctx.fillStyle = `rgba(0, 0, 0, ${0.08 + 0.15 * pal.light})`;
        ctx.beginPath();
        ctx.ellipse(x + w * 0.1, y, w * 0.5, w * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.strokeStyle = rgb([125, 115, 105].map((c) => c * shade));
    ctx.lineCap = "round";
    const branch = (bx, by, ang, len, depth) => {
        const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
        ctx.lineWidth = Math.max(0.5, w * 0.012 * (depth + 1));
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        if (depth > 0) {
            branch(ex, ey, ang - 0.45, len * 0.65, depth - 1);
            branch(ex, ey, ang + 0.4, len * 0.6, depth - 1);
        }
    };
    const seed = Math.abs(Math.sin(x * 0.07));
    [-1.95, -1.6, -1.25].forEach((a, k) => branch(x + (k - 1) * w * 0.08, y, a + seed * 0.2, h * 0.42, w >= 20 ? 2 : 1));
    ctx.lineCap = "butt";
    if (seed > 0.6 && w >= 14) {
        ctx.fillStyle = rgb([120, 140, 70].map((c) => c * shade));
        ctx.beginPath();
        ctx.ellipse(x - w * 0.15, y - h * 0.62, w * 0.1, w * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
};

// Xique-xique: touceira baixa de cactos (colunas curtas inclinadas)
const drawXique = (x, y, w, pal, alpha) => {
    const shade = darken(pal.light);
    ctx.globalAlpha = alpha;
    [[-0.25, -0.3, 0.55], [0, 0, 0.75], [0.25, 0.3, 0.6], [0.12, 0.15, 0.4]].forEach(([dx, tilt, hh]) => {
        const cw = w * 0.14, ch = w * hh;
        ctx.save();
        ctx.translate(x + dx * w, y);
        ctx.rotate(tilt * 0.6);
        const g = ctx.createLinearGradient(-cw / 2, 0, cw / 2, 0);
        g.addColorStop(0, rgb([110, 150, 90].map((c) => c * shade)));
        g.addColorStop(1, rgb([55, 95, 55].map((c) => c * shade)));
        ctx.fillStyle = g;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-cw / 2, -ch, cw, ch, cw / 2);
        else ctx.rect(-cw / 2, -ch, cw, ch);
        ctx.fill();
        ctx.restore();
    });
    ctx.globalAlpha = 1;
};

// Placas da cidade e dos vilarejos (nomes fictícios): "Bem-vindo a ..." na entrada e "Limite de ... · Volte sempre!" na saída
const drawCitySign = (x, y, w, welcome, name, pal, alpha) => {
    const shade = darken(Math.max(pal.light, 0.45));
    const bw = w, bh = w * 0.48, by = y - w * 0.75 - bh;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgb([120, 125, 130].map((c) => c * shade));
    ctx.fillRect(x - bw * 0.36, by + bh, Math.max(1, w * 0.035), y - by - bh);
    ctx.fillRect(x + bw * 0.32, by + bh, Math.max(1, w * 0.035), y - by - bh);
    ctx.fillStyle = rgb([250, 250, 250].map((c) => c * shade));
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - bw / 2, by, bw, bh, w * 0.04);
    else ctx.rect(x - bw / 2, by, bw, bh);
    ctx.fill();
    const top = welcome ? [40, 110, 210] : [30, 140, 80];
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, rgb(top.map((c) => c * shade * 1.1)));
    g.addColorStop(1, rgb(top.map((c) => c * shade * 0.75)));
    ctx.fillStyle = g;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - bw / 2 + w * 0.025, by + w * 0.025, bw - w * 0.05, bh - w * 0.05, w * 0.03);
    else ctx.rect(x - bw / 2 + w * 0.025, by + w * 0.025, bw - w * 0.05, bh - w * 0.05);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.25 * pal.light})`;
    ctx.fillRect(x - bw / 2 + w * 0.04, by + w * 0.035, bw - w * 0.08, bh * 0.06);
    const size = bh * 0.22;
    if (size >= 4) {
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `600 ${size * 0.85}px system-ui, sans-serif`;
        ctx.fillText(welcome ? "Bem-vindo a" : "Limite de", x, by + bh * 0.25, bw * 0.88);
        ctx.font = `900 ${size * 1.35}px system-ui, sans-serif`;
        ctx.fillText(name.toUpperCase(), x, by + bh * 0.52, bw * 0.88);
        ctx.font = `600 ${size * 0.8}px system-ui, sans-serif`;
        ctx.fillText(welcome ? "🦖 Dirija com cuidado" : "Volte sempre!", x, by + bh * 0.8, bw * 0.88);
    }
    ctx.globalAlpha = 1;
};

// Ícone de chave de boca (placa e fachada da oficina)
const drawWrench = (cx, cy, s, color, bg) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = color;
    ctx.fillRect(-s * 0.09, -s * 0.38, s * 0.18, s * 0.76);
    ctx.beginPath();
    ctx.arc(0, -s * 0.4, s * 0.2, 0, Math.PI * 2);
    ctx.arc(0, s * 0.4, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg; // abertura da boca nas duas pontas
    ctx.fillRect(-s * 0.07, -s * 0.66, s * 0.14, s * 0.3);
    ctx.fillRect(-s * 0.07, s * 0.36, s * 0.14, s * 0.3);
    ctx.restore();
};

// Placa azul avisando que a oficina vem logo à frente
const drawPitSign = (x, y, w, pal, alpha) => {
    const h = w * 1.5;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#555";
    ctx.fillRect(x - w * 0.05, y - h, w * 0.1, h);
    const dim = pal.light > 0.35 ? 1 : 0.7;
    ctx.fillStyle = rgb([30 * dim, 90 * dim, 200 * dim]);
    ctx.fillRect(x - w * 0.5, y - h - w * 0.75, w, w * 0.8);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - w * 0.44, y - h - w * 0.69, w * 0.88, w * 0.68);
    const blue = rgb([30 * dim, 90 * dim, 200 * dim]);
    ctx.fillStyle = blue;
    ctx.fillRect(x - w * 0.4, y - h - w * 0.65, w * 0.8, w * 0.6);
    drawWrench(x, y - h - w * 0.35, w * 0.5, "#ffffff", blue);
    ctx.globalAlpha = 1;
};

// Oficina: galpão com a porta aberta e o letreiro aceso à noite
const drawGarage = (x, y, w, pal, alpha) => {
    const h = w * 0.5;
    const shade = darken(pal.light);
    ctx.globalAlpha = alpha;
    if (w >= 24) {
        groundShadow(x, y, w, pal.light);
        sideWall(x, y, w, h, rgb([225, 225, 215].map((c) => c * shade * 0.7)));
        facade(x - w / 2, y - h, w, h, [225, 225, 215], shade);
    } else {
        ctx.fillStyle = rgb([225, 225, 215].map((c) => c * shade));
        ctx.fillRect(x - w / 2, y - h, w, h);
    }
    // faixa azul e telhado
    ctx.fillStyle = rgb([40, 90, 190].map((c) => c * shade));
    ctx.fillRect(x - w / 2, y - h * 0.62, w, h * 0.06);
    ctx.fillStyle = rgb([110, 110, 118].map((c) => c * shade));
    ctx.fillRect(x - w * 0.53, y - h - w * 0.04, w * 1.06, w * 0.06);
    if (pal.snowAmount > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * pal.snowAmount})`;
        ctx.fillRect(x - w * 0.53, y - h - w * 0.06, w * 1.06, w * 0.03);
    }
    // duas portas abertas (boxes), iluminadas por dentro
    const lit = pal.light < 0.5;
    [-0.22, 0.22].forEach((bx) => {
        ctx.fillStyle = lit ? "#6b5a3a" : rgb([45, 45, 52].map((c) => c * shade));
        ctx.fillRect(x + bx * w - w * 0.17, y - h * 0.54, w * 0.34, h * 0.54);
        ctx.fillStyle = rgb([200, 200, 200].map((c) => c * shade));
        for (let k = 0; k < 3; k++) ctx.fillRect(x + bx * w - w * 0.17, y - h * 0.54 + k * h * 0.04, w * 0.34, h * 0.015); // porta de enrolar
    });
    // letreiro
    const sw = w * 0.7, sh = h * 0.3, sy = y - h - w * 0.04 - sh;
    ctx.fillStyle = "#555";
    ctx.fillRect(x - sw * 0.3, sy + sh, w * 0.02, w * 0.04);
    ctx.fillRect(x + sw * 0.3, sy + sh, w * 0.02, w * 0.04);
    const board = lit ? "#ffd23f" : rgb([245, 200, 40].map((c) => c * shade));
    ctx.fillStyle = board;
    ctx.fillRect(x - sw / 2, sy, sw, sh);
    drawWrench(x - sw * 0.36, sy + sh / 2, sh * 0.8, "#1f2a44", board);
    ctx.fillStyle = "#1f2a44";
    ctx.save();
    ctx.font = `900 ${sh * 0.62}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OFICINA", x + sw * 0.08, sy + sh * 0.54, sw * 0.7);
    ctx.restore();
    if (lit) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(255, 210, 90, 0.2)";
        ctx.fillRect(x - sw * 0.6, sy - sh * 0.3, sw * 1.2, sh * 1.6);
        ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
};

// Poste de luz: o braço aponta para a pista; à noite a lâmpada acende.
const drawLamp = (x, y, w, side, pal, alpha) => {
    const h = w * 7;
    const arm = -side * w * 1.6;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pal.light > 0.35 ? "#5b6470" : "#2f343c";
    ctx.fillRect(x - w * 0.12, y - h, w * 0.24, h);
    ctx.fillRect(Math.min(x, x + arm), y - h, Math.abs(arm), w * 0.18);
    const on = pal.light < 0.55;
    ctx.fillStyle = on ? "#fff3c4" : "#cfd6de";
    ctx.fillRect(x + arm - w * 0.3 * Math.sign(arm || 1), y - h + w * 0.1, w * 0.6, w * 0.2);
    if (on) {
        ctx.globalCompositeOperation = "lighter";
        const lx = x + arm, ly = y - h + w * 0.2;
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, w * 3.2);
        g.addColorStop(0, "rgba(255, 230, 150, 0.55)");
        g.addColorStop(1, "rgba(255, 230, 150, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(lx - w * 3.2, ly - w * 3.2, w * 6.4, w * 6.4);
        ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
};

// Caminhão (baú) e ônibus vistos de trás, com o mesmo acabamento dos carros: degradês e laterais mais
// escuras (volume), brilho no alto, pneus com sulcos, vidro com reflexos e lanternas com brilho.
// Longe (pequenos na tela) ficam no desenho simples, sem degradês.
const drawHeavy = (x, y, w, kind, color, pal, { alpha = 1, tilt = 0, braking = false, signal = 0 } = {}) => {
    const h = w * (kind === "bus" ? 0.92 : 1.0);
    const light = pal.light;
    const shade = darken(light);
    const fancy = w >= 24;
    const tone = (c3, k = 1) => rgb(c3.map((c) => clamp(c * shade * k + (k > 1 ? (k - 1) * 70 * shade : 0), 0, 255)));
    const rr = (x0, y0, ww, hh, r) => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x0, y0, ww, hh, r);
        else ctx.rect(x0, y0, ww, hh);
    };
    // degradê vertical (claro no alto, escuro embaixo) e sombra nas laterais, para dar volume
    const volume = (c3, top, bottom, draw) => {
        const g = ctx.createLinearGradient(0, top, 0, bottom);
        g.addColorStop(0, tone(c3, 1.25));
        g.addColorStop(0.2, tone(c3, 1.03));
        g.addColorStop(0.7, tone(c3, 0.92));
        g.addColorStop(1, tone(c3, 0.66));
        ctx.fillStyle = g;
        draw();
        ctx.fill();
        const s = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
        s.addColorStop(0, "rgba(0, 0, 0, 0.36)");
        s.addColorStop(0.12, "rgba(0, 0, 0, 0)");
        s.addColorStop(0.88, "rgba(0, 0, 0, 0)");
        s.addColorStop(1, "rgba(0, 0, 0, 0.36)");
        ctx.fillStyle = s;
        draw();
        ctx.fill();
    };
    const tire = (tx, tw) => {
        if (!fancy) {
            ctx.fillStyle = "#111";
            ctx.fillRect(tx, -h * 0.13, tw, h * 0.13);
            return;
        }
        const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0);
        tg.addColorStop(0, "#08080a");
        tg.addColorStop(0.5, "#2e2e34");
        tg.addColorStop(1, "#08080a");
        ctx.fillStyle = tg;
        rr(tx, -h * 0.135, tw, h * 0.135, tw * 0.18);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        for (let i = 1; i < 3; i++) ctx.fillRect(tx + tw * 0.12, -h * 0.135 + i * h * 0.04, tw * 0.76, h * 0.012);
    };
    const bumper = (top, height) => {
        if (fancy) {
            const bg = ctx.createLinearGradient(0, top, 0, top + height);
            bg.addColorStop(0, "#4a4a52");
            bg.addColorStop(1, "#18181c");
            ctx.fillStyle = bg;
        } else {
            ctx.fillStyle = "#333";
        }
        rr(-w * 0.5, top, w, height, height * 0.3);
        ctx.fill();
        if (fancy) {
            ctx.fillStyle = `rgba(255, 255, 255, ${0.16 * light})`;
            ctx.fillRect(-w * 0.48, top + height * 0.1, w * 0.96, height * 0.18);
        }
    };

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.transform(1, 0, tilt, 1, 0, 0);

    // sombra no chão
    if (fancy) {
        const sg = ctx.createRadialGradient(0, 0, w * 0.15, 0, 0, w * 0.62);
        sg.addColorStop(0, "rgba(0, 0, 0, 0.5)");
        sg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = sg;
    } else {
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    }
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.01, w * 0.6, h * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();

    // rodas (duplas no caminhão, com um friso entre os pneus)
    if (kind === "truck") {
        [-0.47, 0.27].forEach((tx) => {
            tire(tx * w, w * 0.095);
            tire((tx + 0.105) * w, w * 0.095);
        });
    } else {
        tire(-w * 0.47, w * 0.14);
        tire(w * 0.33, w * 0.14);
    }

    if (kind === "truck") {
        // baú: chapa clara com volume, nervuras verticais, duas portas, dobradiças e travas
        const boxTop = -h, boxH = h * 0.84;
        volume([225, 228, 232], boxTop, boxTop + boxH, () => rr(-w * 0.5, boxTop, w, boxH, w * 0.02));
        ctx.strokeStyle = tone([150, 155, 160]);
        ctx.lineWidth = Math.max(1, w * 0.012);
        ctx.strokeRect(-w * 0.47, -h * 0.97, w * 0.94, h * 0.78);
        ctx.beginPath();
        ctx.moveTo(0, -h * 0.97);
        ctx.lineTo(0, -h * 0.19);
        ctx.stroke();
        if (fancy) {
            ctx.strokeStyle = "rgba(0, 0, 0, 0.08)";
            ctx.lineWidth = Math.max(0.6, w * 0.006);
            [-0.35, -0.23, -0.11, 0.11, 0.23, 0.35].forEach((rx) => {
                ctx.beginPath();
                ctx.moveTo(rx * w, -h * 0.95);
                ctx.lineTo(rx * w, -h * 0.21);
                ctx.stroke();
            });
            // dobradiças nas pontas e as travas compridas no meio das portas
            ctx.fillStyle = tone([90, 94, 100]);
            [-0.88, -0.62, -0.36].forEach((hy) => {
                ctx.fillRect(-w * 0.475, hy * h, w * 0.04, h * 0.025);
                ctx.fillRect(w * 0.435, hy * h, w * 0.04, h * 0.025);
            });
            ctx.fillStyle = tone([120, 124, 130], 1.1);
            [-0.08, 0.06].forEach((lx) => ctx.fillRect(lx * w, -h * 0.9, w * 0.02, h * 0.64));
            // brilho na quina de cima do baú
            ctx.fillStyle = `rgba(255, 255, 255, ${0.3 * light})`;
            rr(-w * 0.48, -h * 0.99, w * 0.96, h * 0.02, h * 0.01);
            ctx.fill();
        }
        // faixa com a cor do caminhão (com brilho) e para-choque
        if (fancy) {
            const fg = ctx.createLinearGradient(0, -h * 0.6, 0, -h * 0.53);
            fg.addColorStop(0, tone(color, 1.25));
            fg.addColorStop(1, tone(color, 0.8));
            ctx.fillStyle = fg;
        } else {
            ctx.fillStyle = tone(color);
        }
        ctx.fillRect(-w * 0.5, -h * 0.6, w, h * 0.07);
        bumper(-h * 0.17, h * 0.05);
        // para-barros atrás das rodas
        if (fancy) {
            ctx.fillStyle = "#151518";
            ctx.fillRect(-w * 0.48, -h * 0.12, w * 0.2, h * 0.07);
            ctx.fillRect(w * 0.28, -h * 0.12, w * 0.2, h * 0.07);
        }
    } else {
        // ônibus: carroceria com volume, vidro traseiro com reflexos, letreiro e grade do motor
        volume(color, -h, -h * 0.12, () => rr(-w * 0.5, -h, w, h * 0.88, w * 0.06));
        if (fancy) {
            // retrovisores saindo pelos lados, lá na frente
            [-1, 1].forEach((sx) => {
                ctx.fillStyle = "rgba(15, 15, 18, 0.85)";
                ctx.fillRect(sx < 0 ? -w * 0.56 : w * 0.5, -h * 0.8, w * 0.06, h * 0.02);
                ctx.fillStyle = tone(color, 0.8);
                rr(sx < 0 ? -w * 0.6 : w * 0.54, -h * 0.86, w * 0.06, h * 0.1, w * 0.02);
                ctx.fill();
            });
        }
        ctx.save();
        rr(-w * 0.42, -h * 0.9, w * 0.84, h * 0.32, w * 0.02);
        if (fancy) {
            const gg = ctx.createLinearGradient(0, -h * 0.9, 0, -h * 0.58);
            gg.addColorStop(0, "rgba(58, 78, 108, 0.92)");
            gg.addColorStop(1, "rgba(12, 18, 30, 0.92)");
            ctx.fillStyle = gg;
        } else {
            ctx.fillStyle = "rgba(20, 30, 50, 0.85)";
        }
        ctx.fill();
        if (fancy) {
            ctx.clip();
            ctx.fillStyle = `rgba(255, 255, 255, ${0.08 + 0.14 * light})`;
            ctx.beginPath();
            ctx.moveTo(-w * 0.1, -h * 0.9);
            ctx.lineTo(w * 0.06, -h * 0.9);
            ctx.lineTo(-w * 0.18, -h * 0.58);
            ctx.lineTo(-w * 0.34, -h * 0.58);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(w * 0.12, -h * 0.9);
            ctx.lineTo(w * 0.18, -h * 0.9);
            ctx.lineTo(-w * 0.04, -h * 0.58);
            ctx.lineTo(-w * 0.1, -h * 0.58);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = light < 0.5 ? "#ffb347" : "#ffd36b";
        rr(-w * 0.25, -h * 0.97, w * 0.5, h * 0.06, h * 0.015);
        ctx.fill();
        if (fancy) {
            // brilho na carroceria abaixo do vidro
            const sh = ctx.createLinearGradient(-w * 0.46, 0, w * 0.46, 0);
            sh.addColorStop(0, "rgba(255, 255, 255, 0)");
            sh.addColorStop(0.3, `rgba(255, 255, 255, ${0.26 * light})`);
            sh.addColorStop(0.7, `rgba(255, 255, 255, ${0.16 * light})`);
            sh.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = sh;
            rr(-w * 0.46, -h * 0.555, w * 0.92, h * 0.025, h * 0.012);
            ctx.fill();
        }
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        for (let i = 0; i < 4; i++) ctx.fillRect(-w * 0.2, -h * (0.5 - i * 0.05), w * 0.4, h * 0.02);
        bumper(-h * 0.15, h * 0.04);
    }

    // lanternas (vermelha embaixo, seta laranja em cima), com degradê e um ponto de brilho
    const lampOn = light < 0.5 || braking;
    const lamp = (lx, ly, lh, top, mid, bottom) => {
        if (fancy) {
            const lg = ctx.createLinearGradient(0, ly, 0, ly + lh);
            lg.addColorStop(0, top);
            lg.addColorStop(0.45, mid);
            lg.addColorStop(1, bottom);
            ctx.fillStyle = lg;
            rr(lx, ly, w * 0.1, lh, lh * 0.2);
            ctx.fill();
            ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + 0.3 * light})`;
            ctx.fillRect(lx + w * 0.015, ly + lh * 0.15, w * 0.035, lh * 0.18);
        } else {
            ctx.fillStyle = mid;
            ctx.fillRect(lx, ly, w * 0.1, lh);
        }
    };
    [-w * 0.48, w * 0.38].forEach((lx) => {
        lamp(lx, -h * 0.3, h * 0.1, lampOn ? "#ff9a8c" : "#e0544a", lampOn ? "#ff3b30" : "#a3241d", lampOn ? "#b3140c" : "#5e100c");
        // seta (em cima): acesa quando pisca para o lado da manobra
        const on = signal === 2 || signal === (lx < 0 ? -1 : 1);
        lamp(lx, -h * 0.36, h * 0.05, on ? "#fff0b0" : "#c9925a", on ? "#ffc23a" : "#a8701c", on ? "#e08a10" : "#6e4410");
    });
    if (signal) {
        ctx.globalCompositeOperation = "lighter";
        (signal === 2 ? [-1, 1] : [signal]).forEach((sd) => {
            const gx = sd * w * 0.43;
            const g = ctx.createRadialGradient(gx, -h * 0.34, 0, gx, -h * 0.34, w * 0.25);
            g.addColorStop(0, "rgba(255, 180, 40, 0.75)");
            g.addColorStop(1, "rgba(255, 180, 40, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(gx - w * 0.25, -h * 0.34 - w * 0.25, w * 0.5, w * 0.5);
        });
        ctx.globalCompositeOperation = "source-over";
    }
    if (lampOn) {
        ctx.globalCompositeOperation = "lighter";
        [-0.43, 0.43].forEach((gx) => {
            const g = ctx.createRadialGradient(gx * w, -h * 0.25, 0, gx * w, -h * 0.25, w * 0.22);
            g.addColorStop(0, `rgba(255, 60, 40, ${braking ? 0.7 : 0.45})`);
            g.addColorStop(1, "rgba(255, 60, 40, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(gx * w - w * 0.22, -h * 0.25 - w * 0.22, w * 0.44, w * 0.44);
        });
    }
    ctx.restore();
};

// Cerimônia do pódio: os 3 primeiros em cima dos degraus, com confete
const drawPodium = (cont) => {
    ctx.fillStyle = "rgba(4, 6, 16, 0.88)";
    ctx.fillRect(0, 0, view.w, view.h);
    const t = state.podiumT;
    const hudBottom = view.w >= 760 ? 74 : 146;
    const size = Math.min(52, view.w / 9);
    text("PÓDIO", view.w / 2, hudBottom + size * 0.8, size, "#ffd36b", "center", "900");
    const unit = Math.min(view.w / 3.4, (view.h - hudBottom) / 2.6, 230);
    const baseY = Math.min(view.h - 70, hudBottom + size * 1.6 + unit * 2.1);
    const steps = [{ place: 2, dx: -1, hgt: 0.55, color: "#b9c3cf" }, { place: 1, dx: 0, hgt: 0.8, color: "#f5c542" }, { place: 3, dx: 1, hgt: 0.4, color: "#d08a4f" }];
    steps.forEach(({ place, dx, hgt, color }) => {
        const who = state.podium && state.podium[place - 1];
        const cx = view.w / 2 + dx * unit * 1.02;
        const top = baseY - unit * hgt;
        // os carros sobem nos degraus um de cada vez: 3º, 2º e, por último, o 1º
        const appear = clamp((t - (3 - place) * 0.7) / 0.6, 0, 1);
        ctx.fillStyle = color;
        ctx.fillRect(cx - unit / 2, top, unit, baseY - top);
        ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
        ctx.fillRect(cx - unit / 2, top, unit, unit * 0.06);
        text(`${place}º`, cx, top + (baseY - top) / 2 + 4, Math.min(40, unit * 0.28), "#1b1b1b", "center", "900");
        if (!who || appear <= 0) return;
        ctx.save();
        ctx.globalAlpha = appear;
        const carW = unit * 0.78;
        const lift = (1 - appear) * unit * 0.5;
        drawCar(cx, top - lift, carW, who.rgb, { light: 1 }, { player: who.player, number: who.number, alpha: appear });
        ctx.restore();
        text(`${MEDALS[place].icon} ${who.player ? "VOCÊ" : `nº ${who.number}`}`, cx, top - carW * 0.62 - lift, Math.min(18, unit * 0.12), who.player ? "#7dffb0" : "#ffffff", "center", "bold");
    });
    if (t > 2.4) text(cont, view.w / 2, Math.min(view.h - 24, baseY + 34), 15, "#d6e6f5", "center", "normal");
    overlayBottom = baseY;
};

const drawSprites = (visible, pal) => {
    // Lista de tudo que aparece na pista, desenhado de trás para frente
    const items = [];
    visible.forEach((seg) => {
        if (!seg.view || seg.view.frame !== frameId || seg.view.p1.scale <= 0) return;
        seg.sprites.forEach((s) => { if (!hiddenSprite(s)) items.push({ seg, offset: s.offset, sprite: s, percent: 0 }); });
    });

    const baseIdx = Math.floor(state.position / SEG_LEN) % TRACK_SEGS;
    state.cars.forEach((car) => {
        const segIdx = Math.floor(car.z / SEG_LEN) % TRACK_SEGS;
        const n = (segIdx - baseIdx + TRACK_SEGS) % TRACK_SEGS;
        if (n >= DRAW_DIST - 1) return;
        const seg = segments[segIdx];
        if (!seg.view || seg.view.frame !== frameId) return;
        items.push({ seg, offset: car.offset, car, percent: (car.z % SEG_LEN) / SEG_LEN });
    });

    // Pórticos de largada e chegada (só quando estão logo à frente)
    if (state.mode === "race") {
        state.lines.forEach((line) => {
            const ahead = line.z - state.dist;
            if (ahead <= 0 || ahead >= (DRAW_DIST - 2) * SEG_LEN) return;
            const seg = segments[Math.floor(wrapZ(line.z) / SEG_LEN) % TRACK_SEGS];
            if (!seg.view || seg.view.frame !== frameId) return;
            items.push({ seg, offset: 0, gantry: line, percent: 0 });
        });
    }

    // De trás para frente: segmento mais distante primeiro e, dentro do mesmo segmento, o mais longe antes.
    // (Antes o mais longe era pintado por cima do mais perto e o carro parecia trocar de cor.)
    items.sort((a, b) => b.seg.view.n - a.seg.view.n || b.percent - a.percent);

    // Túnel: o que está depois da boca (vista de fora) ou depois da saída só aparece pela abertura
    const mouths = [];
    const inside = findSegment(state.position).tunnel;
    [TUNNEL.from, TUNNEL.to].forEach((idx) => {
        const seg = segments[idx % TRACK_SEGS];
        if (!tunnelOn()) return;
        if (!seg.view || seg.view.frame !== frameId || seg.view.n < 1) return;
        // a boca da entrada vale mesmo com a pista dela escondida por uma lombada (a montanha aparece)
        if (!seg.view.drawn && !(idx === TUNNEL.from && seg.view.p1.scale > 0)) return;
        if (idx === TUNNEL.from && inside) return;
        mouths.push({ n: seg.view.n, rect: tunnelMouth(seg) });
    });
    // Dentro do túnel a luz é das lâmpadas: os carros lá dentro andam com as lanternas acesas
    const tunnelPal = { ...pal, light: Math.min(pal.light, 0.42), rainAmount: 0 };
    const wet = (pal.rainAmount || 0);

    items.forEach((item) => {
        const { p1, p2, clip, fog, n } = item.seg.view;
        if (n < 1) return;
        const t = item.percent;
        const scale = lerp(p1.scale, p2.scale, t);
        const roadX = lerp(p1.x, p2.x, t);
        const y = lerp(p1.y, p2.y, t);
        const x = roadX + scale * item.offset * ROAD_W * view.sx;
        if (y > clip + 2 && !item.car && !settings.hills) return; // escondido atrás de uma curva
        const alpha = clamp(fog * 1.15, 0, 1);
        const sp = item.seg.tunnel ? tunnelPal : pal;

        // Atrás de um morro (ou além da boca do túnel): recorta o que fica escondido
        const hide = settings.hills && y > clip + 1;
        const cut = mouths.filter((m) => n >= m.n);
        if (hide && clip <= 0) return;
        if (hide || cut.length) {
            ctx.save();
            if (hide) {
                ctx.beginPath();
                ctx.rect(-50, -view.h, view.w + 100, clip + view.h);
                ctx.clip();
            }
            cut.forEach((m) => {
                ctx.beginPath();
                ctx.rect(m.rect.x, m.rect.y, m.rect.w, m.rect.h);
                ctx.clip();
            });
        }

        if (item.car) {
            const car = item.car;
            const w = CAR_W * scale * view.sx * (car.wide || 1);
            const tilt = car.bump > 0 ? Math.sin(state.time * 40) * 0.1 * (car.bump / 0.6) : 0;
            // ofuscado pelo farol alto: pisca o freio e o pisca-alerta (as duas setas)
            const annoyed = car.annoyT > 0;
            const braking = car.brakeT > 0 || (annoyed && Math.floor(car.annoyT * 5) % 2 === 0);
            const signal = !blinkOn() ? 0 : annoyed ? 2 : car.signal || 0;
            if (wet > 0.05 && !item.seg.tunnel) drawReflection(x, y, w, car.rgb, sp, alpha * wet, braking, !!car.kind);
            if (car.kind) drawHeavy(x, y, w, car.kind, car.rgb, sp, { alpha, tilt, braking, signal, blinking: !!car.signal });
            else drawCar(x, y, w, car.rgb, sp, { alpha, tilt, number: car.number, braking, signal, blinking: !!car.signal });
        } else if (item.gantry) {
            drawGantry(roadX, y, scale, item.gantry, pal, alpha);
        } else {
            const s = item.sprite;
            if (s.type === "tree") drawTree(x, y, 700 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "post") drawPost(x, y, 90 * scale * view.sx, pal, alpha);
            else if (s.type === "sign") drawSign(x, y, 260 * scale * view.sx, s.dir, pal, alpha);
            else if (s.type === "house") drawHouse(x, y, 1100 * (s.scale || 1) * scale * view.sx, s.color, s.roof, pal, alpha);
            else if (s.type === "building") drawBuilding(x, y, 1300 * (s.scale || 1) * scale * view.sx, s.floors, s.color, pal, alpha);
            else if (s.type === "garage") drawGarage(x, y, 1500 * scale * view.sx, pal, alpha);
            else if (s.type === "pitSign") drawPitSign(x, y, 300 * scale * view.sx, pal, alpha);
            else if (s.type === "lamp") drawLamp(x, y, 110 * scale * view.sx, Math.sign(s.offset), pal, alpha);
            else if (s.type === "rail") drawRail(item.seg, Math.sign(s.offset), pal, alpha);
            else if (s.type === "boat") drawBoat(x, y, 900 * (s.scale || 1) * scale * view.sx, s.color, pal, alpha);
            else if (s.type === "palm") drawPalm(x, y, 800 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "umbrella") drawUmbrella(x, y, 420 * scale * view.sx, s.color, pal, alpha);
            else if (s.type === "cactus") drawCactus(x, y, 520 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "cerradoTree") drawCerradoTree(x, y, 700 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "termite") drawTermite(x, y, 520 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "grass") drawGrass(x, y, 260 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "dryBush") drawDryBush(x, y, 560 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "xique") drawXique(x, y, 320 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "citySign") drawCitySign(x, y, (s.small ? 700 : 900) * scale * view.sx, s.welcome, s.name, pal, alpha);
            else if (s.type === "rock") drawRock(x, y, 380 * (s.scale || 1) * scale * view.sx, pal, alpha);
            else if (s.type === "tower") drawTower(x, y, 1400 * (s.scale || 1) * scale * view.sx, s.floors, s.color, pal, alpha);
            else if (s.type === "distSign") drawDistSign(x, y, 560 * scale * view.sx, s.label, s.dist, pal, alpha);
        }
        if (hide || cut.length) ctx.restore();
    });
};

// Seta piscando (liga e desliga umas 3 vezes por segundo)
const blinkOn = () => Math.floor(state.time * 3.2) % 2 === 0;

/**
 * Reflexo na pista molhada: a cor do carro "escorrendo" para baixo e as lanternas viram riscos
 * vermelhos compridos (mais fortes freando ou à noite).
 */
const drawReflection = (x, y, w, color, pal, k, braking, heavy) => {
    if (w < 4 || k < 0.02) return;
    const h = w * 0.5;
    ctx.save();
    const g = ctx.createLinearGradient(0, y, 0, y + h * 0.9);
    g.addColorStop(0, rgb(color.map((c) => c * darken(pal.light)), 0.32 * k));
    g.addColorStop(1, rgb(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.42, y);
    ctx.lineTo(x + w * 0.42, y);
    ctx.lineTo(x + w * 0.3, y + h * 0.9);
    ctx.lineTo(x - w * 0.3, y + h * 0.9);
    ctx.closePath();
    ctx.fill();
    const lit = braking || pal.light < 0.5;
    if (lit) {
        ctx.globalCompositeOperation = "lighter";
        [-0.38, 0.38].forEach((lx) => {
            const rg = ctx.createLinearGradient(0, y, 0, y + h * 1.3);
            rg.addColorStop(0, `rgba(255, 50, 30, ${(braking ? 0.55 : 0.35) * k})`);
            rg.addColorStop(1, "rgba(255, 50, 30, 0)");
            ctx.fillStyle = rg;
            ctx.fillRect(x + lx * w * (heavy ? 1.1 : 1) - w * 0.05, y, w * 0.1, h * 1.3);
        });
    }
    ctx.restore();
};

// Guarda-corpo da ponte: mureta de concreto com corrimão de metal e as colunas a cada segmento
const drawRail = (seg, side, pal, alpha) => {
    const { p1, p2 } = seg.view;
    if (p1.scale <= 0) return;
    const e1 = p1.x + side * p1.w * 1.17, e2 = p2.x + side * p2.w * 1.17;
    const h1 = p1.scale * 380 * view.sy, h2 = p2.scale * 380 * view.sy;
    const shade = darken(pal.light);
    ctx.globalAlpha = alpha;
    // mureta (concreto, mais escura do lado de dentro)
    poly(e1, p1.y, e1, p1.y - h1 * 0.45, e2, p2.y - h2 * 0.45, e2, p2.y, rgb([170, 170, 164].map((c) => c * shade)));
    poly(e1, p1.y - h1 * 0.45, e1, p1.y - h1 * 0.52, e2, p2.y - h2 * 0.52, e2, p2.y - h2 * 0.45, rgb([215, 215, 208].map((c) => c * shade)));
    // corrimão
    const bar = Math.max(0.8, h1 * 0.08);
    poly(e1, p1.y - h1, e1, p1.y - h1 - bar, e2, p2.y - h2 - bar * (h2 / h1), e2, p2.y - h2, rgb([120, 130, 140].map((c) => c * shade * 1.2)));
    // coluna no começo do segmento
    if (seg.index % 2 === 0) {
        ctx.fillStyle = rgb([95, 104, 114].map((c) => c * shade));
        ctx.fillRect(e1 - Math.max(0.6, p1.w * 0.015), p1.y - h1, Math.max(1.2, p1.w * 0.03), h1 * 0.55);
    }
    ctx.globalAlpha = 1;
};

// Barco na água (casco com volume, cabine e uma vela em alguns)
const drawBoat = (x, y, w, color, pal, alpha) => {
    const shade = darken(pal.light);
    const h = w * 0.22;
    ctx.save();
    ctx.globalAlpha = alpha;
    // reflexo/sombra na água
    ctx.fillStyle = "rgba(0, 20, 40, 0.25)";
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.55, h * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    const bob = Math.sin(state.time * 2 + x * 0.01) * h * 0.08;
    ctx.translate(x, y + bob);
    // casco
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, rgb([245, 245, 240].map((c) => c * shade)));
    g.addColorStop(1, rgb([150, 155, 165].map((c) => c * shade)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -h);
    ctx.lineTo(w * 0.5, -h);
    ctx.lineTo(w * 0.38, 0);
    ctx.lineTo(-w * 0.4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgb(HOUSE_COLORS[color].map((c) => c * shade * 0.8));
    ctx.fillRect(-w * 0.47, -h * 0.55, w * 0.92, h * 0.16);
    // cabine
    ctx.fillStyle = rgb([235, 235, 230].map((c) => c * shade));
    ctx.fillRect(-w * 0.2, -h * 1.7, w * 0.36, h * 0.7);
    ctx.fillStyle = pal.light < 0.5 ? "#ffd66b" : rgb([60, 90, 120].map((c) => c * shade));
    ctx.fillRect(-w * 0.15, -h * 1.55, w * 0.26, h * 0.3);
    // vela
    if (color % 2 === 0) {
        ctx.fillStyle = rgb([90, 80, 70].map((c) => c * shade));
        ctx.fillRect(w * 0.2, -h * 4.2, Math.max(1, w * 0.015), h * 3.2);
        const sg = ctx.createLinearGradient(w * 0.2, 0, w * 0.45, 0);
        sg.addColorStop(0, rgb([255, 255, 250].map((c) => c * shade)));
        sg.addColorStop(1, rgb([205, 210, 220].map((c) => c * shade)));
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(w * 0.22, -h * 4.1);
        ctx.quadraticCurveTo(w * 0.5, -h * 2.4, w * 0.46, -h * 1.15);
        ctx.lineTo(w * 0.22, -h * 1.15);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
};

// Faróis do jogador iluminando a pista à noite/neblina
const drawHeadlights = (pal) => {
    const dark = darkness(pal);
    if (dark <= 0) return;
    const p = playerScreen();
    const high = state.highBeam;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    // farol alto: o facho vai até o horizonte, mais forte e mais aberto
    const top = high ? view.horizon + 2 : view.horizon + view.h * 0.06;
    const spread = high ? 0.42 : 0.32;
    const grad = ctx.createLinearGradient(0, p.y - p.h, 0, top);
    grad.addColorStop(0, `rgba(255, 236, 180, ${(high ? 0.42 : 0.32) * dark})`);
    grad.addColorStop(1, "rgba(255, 236, 180, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(p.x - p.w * 0.38, p.y - p.h * 0.6);
    ctx.lineTo(p.x + p.w * 0.38, p.y - p.h * 0.6);
    ctx.lineTo(p.x + view.w * spread - state.steer * 40, top);
    ctx.lineTo(p.x - view.w * spread - state.steer * 40, top);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
};

// Chamas azuis e laranja saindo do escapamento durante o nitro
const drawNitroFlames = (p) => {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    [-EXHAUST_X, EXHAUST_X].forEach((side) => {
        const fx = p.x + p.w * side;
        const fy = p.y - p.h * 0.15;
        const len = p.h * (0.35 + Math.random() * 0.25);
        const g = ctx.createLinearGradient(fx, fy, fx, fy + len);
        g.addColorStop(0, "rgba(160, 220, 255, 0.95)");
        g.addColorStop(0.4, "rgba(80, 140, 255, 0.8)");
        g.addColorStop(1, "rgba(255, 140, 40, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(fx - p.w * 0.05, fy);
        ctx.lineTo(fx + p.w * 0.05, fy);
        ctx.lineTo(fx + rand(-3, 3), fy + len);
        ctx.closePath();
        ctx.fill();
    });
    ctx.restore();
};

const drawParticles = () => {
    state.particles.forEach((p) => {
        const a = clamp(p.life * 2, 0, 1);
        if (p.kind === "confetti") {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.spin + p.life * 4);
            ctx.fillStyle = rgb(p.color, Math.min(1, p.life));
            ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
            ctx.restore();
        } else if (p.kind === "spark") {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = rgb(p.color, a);
            ctx.fillRect(p.x, p.y, p.size, p.size);
            ctx.restore();
        } else if (p.kind === "rain") {
            ctx.strokeStyle = rgb(p.color, 0.38);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 0.012, p.y + p.size);
            ctx.stroke();
        } else {
            ctx.fillStyle = rgb(p.color, p.kind === "snow" ? 0.85 : p.kind === "spray" ? a * 0.32 : a * 0.45);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
    });
};

// Gotas de chuva na tela (como na lente de uma câmera): bolinha transparente com a borda escura embaixo,
// um brilho em cima e um rastro quando escorre
const drawDrops = () => {
    state.drops.forEach((d) => {
        const a = clamp(Math.min(d.life, d.max - d.life) * 2, 0, 1);
        if (a <= 0) return;
        const sliding = d.life < d.slideAt;
        if (sliding) {
            ctx.strokeStyle = `rgba(220, 235, 255, ${0.14 * a})`;
            ctx.lineWidth = d.r * 0.7;
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(d.x, d.y - d.r * 4);
            ctx.stroke();
        }
        const g = ctx.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.1, d.x, d.y, d.r);
        g.addColorStop(0, `rgba(255, 255, 255, ${0.35 * a})`);
        g.addColorStop(0.5, `rgba(200, 220, 240, ${0.1 * a})`);
        g.addColorStop(1, `rgba(20, 30, 50, ${0.3 * a})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r * 0.9, d.r, 0, 0, Math.PI * 2);
        ctx.fill();
    });
};

// Linhas de velocidade nas bordas da tela
const drawSpeedLines = () => {
    const ratio = state.speed / MAX_SPEED;
    if (ratio < 0.65 || state.phase !== "playing") return;
    const k = Math.min(1.8, (ratio - 0.65) / 0.35 + (state.nitroOn ? 0.6 : 0));
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 * k})`;
    ctx.lineWidth = 1.5;
    const cx = view.w / 2, cy = view.horizon;
    for (let i = 0; i < 14; i++) {
        const ang = rand(0, Math.PI * 2);
        const r1 = rand(view.w * 0.38, view.w * 0.55);
        const r2 = r1 + rand(30, 90) * k;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 * 0.7);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2 * 0.7);
        ctx.stroke();
    }
    ctx.restore();
};

// ---------- HUD ----------

const panel = (x, y, w, h) => {
    ctx.fillStyle = "rgba(6, 10, 24, 0.6)";
    ctx.strokeStyle = "rgba(120, 220, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 10);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
};

const text = (value, x, y, size, color = "#fff", align = "left", weight = "bold") => {
    ctx.font = `${weight} ${size}px ui-monospace, Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
};

// Velocímetro de ponteiro (0 a 240 km/h, faixa vermelha a partir de 200)
const drawGauge = (cx, cy, r) => {
    const start = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const ang = (v) => start + (clamp(v, 0, KMH_AT_MAX) / KMH_AT_MAX) * sweep;
    ctx.save();
    ctx.fillStyle = "rgba(6, 10, 24, 0.72)";
    ctx.strokeStyle = "rgba(120, 220, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 70, 50, 0.85)";
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.84, ang(200), ang(KMH_AT_MAX));
    ctx.stroke();

    ctx.lineCap = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${Math.max(6, r * 0.2)}px ui-monospace, Consolas, monospace`;
    for (let v = 0; v <= KMH_AT_MAX; v += 10) {
        const major = v % 40 === 0;
        const a = ang(v);
        const r1 = r * (major ? 0.7 : v % 20 === 0 ? 0.77 : 0.82);
        ctx.strokeStyle = v >= 200 ? "#ff8a7a" : "#cfe6ff";
        ctx.lineWidth = major ? 1.6 : 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
        ctx.stroke();
        if (major) {
            ctx.fillStyle = v >= 200 ? "#ff8a7a" : "#d6e6f5";
            ctx.fillText(String(v), cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52);
        }
    }
    ctx.fillStyle = "#8fb3cc";
    ctx.font = `normal ${Math.max(6, r * 0.18)}px ui-monospace, Consolas, monospace`;
    ctx.fillText("km/h", cx, cy + r * 0.62);

    // ponteiro (treme um pouco perto da velocidade máxima)
    const jitter = state.speed > MAX_SPEED * 0.92 ? Math.sin(state.time * 45) * 0.8 : 0;
    const a = ang(state.needle + jitter);
    ctx.strokeStyle = "#ff4d3a";
    ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * r * 0.14, cy - Math.sin(a) * r * 0.14);
    ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.stroke();
    ctx.fillStyle = "#e8eef5";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

// Marcha (opção do menu): a mesma conta das 5 marchas do som do motor, com as luzes de troca
// acendendo conforme a rotação sobe (verde, amarelo e vermelho na hora de trocar).
const drawGear = (x, y, w) => {
    const ratio = Math.abs(state.speed) / MAX_SPEED;
    const g = Math.min(GEARS - 1, Math.floor(ratio * GEARS));
    const rev = state.speed < -1;
    const rpm = Math.abs(state.speed) < 1 ? 0 : rev ? ratio / 0.12 * 0.8 : clamp(ratio * GEARS - g, 0, 1);
    const label = rev ? "R" : state.speed < 1 ? "N" : String(g + 1);
    const h = 40;
    panel(x, y, w, h);
    text("MARCHA", x + w / 2, y + 4, 8, "#8fb3cc", "center", "normal");
    const top = g === GEARS - 1 && rpm > 0.9;
    text(label, x + w / 2 - 6, y + 13, 18, top ? "#ff8a7a" : "#ffffff", "center");
    text(`/${GEARS}`, x + w / 2 + 6, y + 19, 10, "#8fb3cc", "left", "normal");
    // luzes de troca
    const n = 6, gap = 2, lw = (w - 12 - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
        const lit = rpm >= (i + 1) / (n + 1);
        const col = i < 3 ? "#38e07a" : i < 5 ? "#ffd23f" : "#ff4d3a";
        ctx.fillStyle = lit ? col : "rgba(255, 255, 255, 0.12)";
        ctx.fillRect(x + 6 + i * (lw + gap), y + h - 7, lw, 3);
    }
};

// Retrovisor (opção do menu): mostra quem vem atrás, de frente, com os faróis (acesos no escuro).
// Como num espelho de verdade, quem vem pela sua esquerda aparece do lado esquerdo.
const drawMirror = (cx, y, w, pal) => {
    const h = Math.round(w * 0.27);
    const x = cx - w / 2;
    const r = h * 0.35;
    const light = clamp(pal.light, 0, 1) * (1 - 0.7 * state.inTunnel);
    const shape = () => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
        else ctx.rect(x, y, w, h);
    };
    ctx.save();
    // moldura
    ctx.fillStyle = "#121318";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - 3, y - 3, w + 6, h + 6, r + 3);
    else ctx.rect(x - 3, y - 3, w + 6, h + 6);
    ctx.fill();
    shape();
    ctx.clip();
    const hy = y + h * 0.42; // horizonte do espelho
    if (state.inTunnel > 0.5) {
        ctx.fillStyle = "#2c2a28";
        ctx.fillRect(x, y, w, h);
    } else {
        const sg = ctx.createLinearGradient(0, y, 0, hy);
        sg.addColorStop(0, rgb(pal.skyTop));
        sg.addColorStop(1, rgb(pal.skyBot));
        ctx.fillStyle = sg;
        ctx.fillRect(x, y, w, hy - y);
        ctx.fillStyle = rgb(mixRgb(pal.fog, pal.grass1, 0.6));
        ctx.fillRect(x, hy, w, y + h - hy);
    }
    // pista atrás (reta), com a faixa tracejada andando
    const off = -state.playerX * w * 0.5;
    ctx.fillStyle = rgb(state.inTunnel > 0.5 ? TUNNEL_ROAD[0] : pal.road1);
    ctx.beginPath();
    ctx.moveTo(cx + off - w * 0.62, y + h);
    ctx.lineTo(cx + off + w * 0.62, y + h);
    ctx.lineTo(cx, hy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgb(pal.lane, 0.7);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    ctx.lineDashOffset = -(state.position / 60);
    [-1 / 3, 1 / 3].forEach((ln) => {
        ctx.beginPath();
        ctx.moveTo(cx + off + ln * w * 1.24, y + h);
        ctx.lineTo(cx, hy);
        ctx.stroke();
    });
    ctx.setLineDash([]);
    // carros atrás, de frente (os mais longe primeiro)
    const playerZ = state.position + PLAYER_Z;
    const behind = state.cars
        .map((car) => ({ car, d: -relZ(car.z - playerZ) }))
        .filter((o) => o.d > -CAR_LEN * 0.3 && o.d < SEG_LEN * 60)
        .sort((a, b) => b.d - a.d);
    const dark = light < 0.45;
    behind.forEach(({ car, d }) => {
        const k = 1 / (1 + Math.max(CAR_LEN * 0.6, d) / (SEG_LEN * 2.5));
        const cw = w * 0.4 * k * (car.wide || 1);
        const ch = cw * (car.kind ? 0.85 : 0.5);
        const bx = cx + (car.offset - state.playerX) * w * 0.62 * k;
        const by = hy + (y + h - hy) * k;
        const tone = (kk) => rgb(car.rgb.map((c) => c * (0.3 + 0.7 * light) * kk));
        const g = ctx.createLinearGradient(0, by - ch, 0, by);
        g.addColorStop(0, tone(1.15));
        g.addColorStop(1, tone(0.7));
        ctx.fillStyle = g;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx - cw / 2, by - ch * 0.62, cw, ch * 0.62, ch * 0.15);
        else ctx.rect(bx - cw / 2, by - ch * 0.62, cw, ch * 0.62);
        ctx.fill();
        // cabine e para-brisa
        ctx.fillStyle = tone(0.9);
        ctx.fillRect(bx - cw * 0.34, by - ch, cw * 0.68, ch * 0.4);
        ctx.fillStyle = "rgba(20, 30, 48, 0.9)";
        ctx.fillRect(bx - cw * 0.3, by - ch * 0.96, cw * 0.6, ch * 0.33);
        // faróis
        ctx.fillStyle = dark ? "#fff6cf" : "#e8e8e0";
        ctx.fillRect(bx - cw * 0.44, by - ch * 0.42, cw * 0.18, ch * 0.12);
        ctx.fillRect(bx + cw * 0.26, by - ch * 0.42, cw * 0.18, ch * 0.12);
        if (dark) {
            ctx.globalCompositeOperation = "lighter";
            [-0.35, 0.35].forEach((lx) => {
                const gg = ctx.createRadialGradient(bx + lx * cw, by - ch * 0.36, 0, bx + lx * cw, by - ch * 0.36, cw * 0.45);
                gg.addColorStop(0, "rgba(255, 240, 200, 0.6)");
                gg.addColorStop(1, "rgba(255, 240, 200, 0)");
                ctx.fillStyle = gg;
                ctx.fillRect(bx + lx * cw - cw * 0.45, by - ch * 0.36 - cw * 0.45, cw * 0.9, cw * 0.9);
            });
            ctx.globalCompositeOperation = "source-over";
        }
    });
    // reflexo do vidro
    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.1, y);
    ctx.lineTo(x + w * 0.3, y);
    ctx.lineTo(x + w * 0.15, y + h);
    ctx.lineTo(x - w * 0.05, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
};

// Luzes do painel dentro do velocímetro: setas verdes piscando e o farol alto azul
const drawTellTales = (cx, cy, r) => {
    if (state.signal && blinkOn()) {
        ctx.fillStyle = "#38e07a";
        const ax = cx + state.signal * r * 0.42, ay = cy - r * 0.3, s = r * 0.16;
        ctx.beginPath();
        ctx.moveTo(ax + state.signal * s, ay);
        ctx.lineTo(ax - state.signal * s * 0.4, ay - s * 0.9);
        ctx.lineTo(ax - state.signal * s * 0.4, ay + s * 0.9);
        ctx.closePath();
        ctx.fill();
    }
    if (state.highBeam) {
        const bx = cx - r * 0.06, by = cy - r * 0.36, s = r * 0.13;
        ctx.strokeStyle = "#4aa8ff";
        ctx.fillStyle = "#4aa8ff";
        ctx.lineWidth = Math.max(1, r * 0.04);
        ctx.beginPath();
        ctx.arc(bx + s * 0.3, by, s, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.fill();
        for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(bx - s * 0.3, by + i * s * 0.6);
            ctx.lineTo(bx - s * 1.2, by + i * s * 0.6);
            ctx.stroke();
        }
    }
};

// Barra das fases do dia (resistência)
const drawDayBar = (bx, by, barW, pal) => {
    panel(bx - 8, by, barW + 16, 34);
    PHASES.forEach((_, i) => {
        const pal2 = phasePalette(i, state.day);
        ctx.fillStyle = rgb(mixRgb(pal2.skyTop, pal2.skyBot, 0.5));
        ctx.fillRect(bx + (i / PHASES.length) * barW, by + 8, barW / PHASES.length - 1, 8);
    });
    const mark = bx + Math.min(1, state.dayTime / DAY_LEN) * barW;
    ctx.fillStyle = "#fff";
    ctx.fillRect(mark - 1, by + 5, 3, 14);
    text(pal.name || "", bx + barW / 2, by + 19, 10, "#cfe6ff", "center", "normal");
};

// Barra de progresso da corrida: largada -> chegada, rivais como pontinhos
const drawRaceBar = (bx, by, barW) => {
    panel(bx - 8, by, barW + 16, state.lapsTotal ? 64 : 36);
    if (state.lapsTotal) {
        text(`Volta ${state.lap} de ${state.lapsTotal}`, bx + barW / 2, by + 36, 11, "#ffd36b", "center");
        const now = state.phase === "podium" || state.phase === "finished" ? state.lapTimes[state.lapTimes.length - 1] || 0 : state.raceTime - state.lapStart;
        text(`⏱ ${fmtTime(now)} · melhor ${bestLap ? fmtTime(bestLap) : "—"}`, bx + barW / 2, by + 50, 10, "#cfe6ff", "center", "normal");
    }
    const t = clamp(raceProgress() / state.raceUnits, 0, 1);
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.fillRect(bx, by + 9, barW, 6);
    ctx.fillStyle = "#34cca3";
    ctx.fillRect(bx, by + 9, barW * t, 6);
    // bandeirinha quadriculada no fim
    for (let c = 0; c < 2; c++) {
        for (let r = 0; r < 3; r++) {
            ctx.fillStyle = (c + r) % 2 ? "#16161a" : "#f5f5f5";
            ctx.fillRect(bx + barW - 6 + c * 3, by + 6 + r * 4, 3, 4);
        }
    }
    state.cars.forEach((car) => {
        const ct = clamp((car.dist - state.startZ) / state.raceUnits, 0, 1);
        ctx.fillStyle = rgb(car.rgb);
        ctx.fillRect(bx + barW * ct - 1.5, by + 10, 3, 4);
    });
    ctx.fillStyle = "#ffd36b";
    ctx.beginPath();
    ctx.moveTo(bx + barW * t, by + 16);
    ctx.lineTo(bx + barW * t - 5, by + 22);
    ctx.lineTo(bx + barW * t + 5, by + 22);
    ctx.closePath();
    ctx.fill();
    const done = clamp(raceProgress(), 0, state.raceUnits) * KM_PER_UNIT;
    const left = Math.max(0, state.raceKm - done);
    text(`${done.toFixed(1)} km · faltam ${left.toFixed(1)} km`, bx + barW / 2, by + 23, 10, "#cfe6ff", "center", "normal");
};

// Farol grande da largada no centro da tela
const drawStartLight = () => {
    const counting = state.phase === "countdown" || (state.phase === "paused" && state.resumePhase === "countdown");
    if (!counting && !(state.mode === "race" && state.phase === "playing" && state.raceTime < 1.2)) return;
    const lr = Math.min(22, view.w / 22);
    const bw = lr * 7.4, bh = lr * 2.8;
    const bx = view.w / 2 - bw / 2, by = view.h * 0.2;
    ctx.fillStyle = "rgba(7, 9, 15, 0.9)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, lr * 0.6);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
        const lx = bx + lr * 1.5 + i * lr * 2.2, ly = by + bh / 2;
        ctx.fillStyle = counting ? "#ff2d2d" : "#38ff6a";
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(lx, ly, lr * 0.85, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.shadowBlur = 0;
    if (counting) {
        const n = String(Math.max(1, Math.ceil(state.countdown)));
        ctx.font = `900 ${lr * 2.4}px ui-monospace, Consolas, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
        ctx.strokeText(n, view.w / 2, by + bh + 8);
        ctx.fillStyle = "#ff6b5a";
        ctx.fillText(n, view.w / 2, by + bh + 8);
    }
};

// Minimapa: o trecho da pista que vem pela frente, sempre com o carro apontando para cima
const MAP_K = 0.0025; // quanto cada unidade de curva gira o desenho
const MAP_AHEAD = 640; // segmentos à frente (~0,7 km)
const MAP_BEHIND = 40;
const drawMinimap = (x0, y0, size) => {
    panel(x0, y0, size, size);
    const playerZ = state.position + PLAYER_Z;
    const bi = Math.floor(playerZ / SEG_LEN);
    const ahead = [{ x: 0, y: 0 }];
    let h = 0, x = 0, y = 0;
    for (let i = 1; i <= MAP_AHEAD; i++) {
        h += segments[(bi + i) % TRACK_SEGS].curve * MAP_K;
        x += Math.sin(h);
        y -= Math.cos(h);
        ahead.push({ x, y });
    }
    const behind = [{ x: 0, y: 0 }];
    h = 0; x = 0; y = 0;
    for (let i = 1; i <= MAP_BEHIND; i++) {
        x -= Math.sin(h);
        y += Math.cos(h);
        h -= segments[(((bi - i) % TRACK_SEGS) + TRACK_SEGS) % TRACK_SEGS].curve * MAP_K;
        behind.push({ x, y });
    }
    const sc = (size * 0.7) / MAP_AHEAD;
    const ox = x0 + size / 2, oy = y0 + size * 0.84;
    const at = (pt) => [ox + pt.x * sc, oy + pt.y * sc];
    const pointAt = (segs) => (segs >= 0 ? ahead[Math.min(MAP_AHEAD, Math.round(segs))] : behind[Math.min(MAP_BEHIND, Math.round(-segs))]);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 2, y0 + 2, size - 4, size - 4);
    ctx.clip();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = MAP_BEHIND; i >= 0; i--) ctx.lineTo(...at(behind[i]));
    for (let i = 1; i <= MAP_AHEAD; i += 2) ctx.lineTo(...at(ahead[i]));
    ctx.strokeStyle = "rgba(20, 30, 50, 0.9)";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = "rgba(200, 215, 235, 0.9)";
    ctx.lineWidth = 4;
    ctx.stroke();
    // ponte (azul) e túnel (escuro, com a borda clara)
    [...BRIDGES.map((b) => [b, "#4aa8ff"]), ...(tunnelOn() ? [[TUNNEL, "#3a3530"]] : [])].forEach(([{ from, to }, color]) => {
        ctx.beginPath();
        let any = false;
        for (let k = from; k <= to; k += 2) {
            const segs = (((k - bi) % TRACK_SEGS) + TRACK_SEGS) % TRACK_SEGS;
            const rel = segs > TRACK_SEGS / 2 ? segs - TRACK_SEGS : segs;
            if (rel < -MAP_BEHIND || rel > MAP_AHEAD) continue;
            ctx.lineTo(...at(pointAt(rel)));
            any = true;
        }
        if (!any) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.stroke();
    });

    // oficinas (chave azul no começo do pátio)
    if (segments[PITS[0].at].pit) {
        PITS.forEach((pit) => {
            const segs = (((pit.at - bi) % TRACK_SEGS) + TRACK_SEGS) % TRACK_SEGS;
            if (segs > MAP_AHEAD) return;
            const [px, py] = at(pointAt(segs));
            ctx.fillStyle = "#1e5ac8";
            ctx.beginPath();
            ctx.arc(px, py, Math.max(4, size * 0.05), 0, Math.PI * 2);
            ctx.fill();
            drawWrench(px, py, Math.max(5, size * 0.06), "#ffffff", "#1e5ac8");
        });
    }

    // linhas da corrida (largada, voltas, chegada)
    if (state.mode === "race") {
        state.lines.forEach((line) => {
            const segs = (line.z - (state.dist + PLAYER_Z)) / SEG_LEN;
            if (segs < -MAP_BEHIND || segs > MAP_AHEAD) return;
            const [lx, ly] = at(pointAt(segs));
            for (let c = 0; c < 3; c++) {
                for (let r = 0; r < 2; r++) {
                    ctx.fillStyle = (c + r) % 2 ? "#16161a" : "#f5f5f5";
                    ctx.fillRect(lx - 4.5 + c * 3, ly - 3 + r * 3, 3, 3);
                }
            }
        });
    }
    // outros carros
    state.cars.forEach((car) => {
        const segs = relZ(car.z - playerZ) / SEG_LEN;
        if (segs < -MAP_BEHIND || segs > MAP_AHEAD) return;
        const [cx, cy] = at(pointAt(segs));
        ctx.fillStyle = rgb(car.rgb);
        ctx.beginPath();
        ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
        ctx.fill();
    });
    // jogador
    ctx.fillStyle = rgb(playerCar().rgb);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ox, oy - 6);
    ctx.lineTo(ox - 4.5, oy + 4);
    ctx.lineTo(ox + 4.5, oy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
};

// Barra do nitro (no painel do velocímetro digital)
const drawNitroBar = (x, y, w) => {
    ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
    ctx.fillRect(x, y, w, 7);
    const ready = state.nitro >= NITRO_MIN;
    const flash = state.nitroOn && Math.sin(state.time * 30) > 0;
    ctx.fillStyle = state.nitroOn ? (flash ? "#8fe3ff" : "#4aa8ff") : ready ? "#ff9a2e" : "#8a5a2a";
    ctx.fillRect(x, y, w * state.nitro, 7);
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillRect(x + w * NITRO_MIN, y - 1, 1, 9);
    const label = isTouch ? "NITRO" : "NITRO (N)";
    text(label, x, y + 10, 9, ready || state.nitroOn ? "#ffc27a" : "#8fb3cc", "left", "normal");
};

const drawHud = (pal) => {
    const narrow = view.w < 560;
    const race = state.mode === "race";
    const kmh = Math.round((Math.abs(state.speed) / MAX_SPEED) * KMH_AT_MAX);
    const pw = narrow ? Math.min(170, (view.w - 30) / 2) : 170;
    const wide = view.w >= 760;
    const big = narrow ? 15 : 18;
    const small = narrow ? 13 : 15;

    // Painel esquerdo: dia e carros que faltam (resistência) ou corrida e posição
    panel(10, 10, pw, 64);
    if (race) {
        text(`CORRIDA ${state.level}`, 22, 18, big, "#ffd36b");
        const pos = state.phase === "finished" || state.phase === "podium" ? state.finishPos : racePosition();
        text(`🏆 ${pos}º de ${N_RIVALS + 1}`, 22, 44, small, "#ffffff");
    } else {
        text(`DIA ${dayOf(state.day)}`, 22, 18, big, "#ffd36b");
        if (state.goalReached) {
            const extra = state.passed - state.quota;
            text(extra > 0 ? `🏁 META OK +${extra}` : "🏁 META OK", 22, 44, small, "#7dffb0");
        } else {
            text(`🚗 ${Math.max(0, state.quota - state.passed)} carros`, 22, 44, small, "#ffffff");
        }
    }

    // Batidas até quebrar: barra de estrago no pé do painel esquerdo (verde → vermelho)
    if (settings.damage) {
        const d = damageRatio();
        const bw = pw - 24, bx0 = 22, by0 = 10 + 64 - 9;
        ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
        ctx.fillRect(bx0, by0, bw, 4);
        for (let k = 0; k < settings.damage; k++) {
            const seg = bw / settings.damage;
            if (k < state.hits) {
                ctx.fillStyle = d >= 0.75 ? "#ff4d3d" : d >= 0.5 ? "#ffb347" : "#ffd36b";
                ctx.fillRect(bx0 + k * seg + 0.5, by0, seg - 1, 4);
            }
        }
    }

    // Painel direito: velocímetro digital e odômetro
    const rw = pw;
    panel(view.w - rw - 10, 10, rw, 64);
    text(`${kmh}`, view.w - 22, 14, narrow ? 24 : 28, state.nitroOn ? "#8fe3ff" : "#ffffff", "right");
    text("km/h", view.w - 22, 46, 11, "#8fb3cc", "right", "normal");
    text(`${state.km.toFixed(1)} km`, view.w - rw + 2, 48, 13, "#8fe3ff", "left");
    drawNitroBar(view.w - rw + 2, 17, Math.max(30, rw - 92));

    // Velocímetro de ponteiro: ao lado do digital (tela larga) ou logo abaixo dele (tela estreita)
    const gr = wide ? 34 : 32;
    const gx = wide ? view.w - rw - 10 - 8 - gr : view.w - 10 - gr;
    const gy = wide ? 10 + 32 : 10 + 64 + 8 + gr;
    drawGauge(gx, gy, gr);
    drawTellTales(gx, gy, gr);
    if (settings.gear) drawGear(gx - gr, gy + gr + 6, gr * 2);

    // Barra central (fases do dia ou progresso da corrida)
    let bx, by, barW;
    if (wide) {
        const side = 10 + rw + 8 + gr * 2 + 12;
        barW = Math.min(340, view.w - side * 2 - 16);
        bx = view.w / 2 - barW / 2;
        by = 10;
    } else {
        bx = 18;
        by = 10 + 64 + 8;
        barW = gx - gr - 10 - 8 - bx;
    }
    if (race) drawRaceBar(bx, by, barW);
    else drawDayBar(bx, by, barW, pal);
    // Retrovisor (opção): logo abaixo da barra do meio
    if (settings.mirror && (state.phase === "playing" || state.phase === "countdown" || state.phase === "paused")) {
        const barH = race ? (state.lapsTotal ? 64 : 36) : 34;
        const mw = Math.min(wide ? 230 : 170, view.w - 240, barW * (wide ? 0.75 : 1));
        if (mw > 80) drawMirror(view.w / 2, by + barH + 8, mw, pal);
    }

    // Minimapa (opção do menu): abaixo do painel esquerdo
    if (settings.minimap && !MENU_PHASES.has(state.phase)) {
        if (wide) drawMinimap(10, 84, 120);
        else drawMinimap(10, 154, 96);
    }

    drawStartLight();
};

const drawPopups = () => {
    state.popups.forEach((p, i) => {
        const a = p.t < 1.4 ? 1 : 1 - (p.t - 1.4) / 0.6;
        ctx.globalAlpha = clamp(a, 0, 1);
        const size = Math.min(44, view.w / 12);
        ctx.font = `900 ${size}px ui-monospace, Consolas, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
        const y = view.h * 0.3 + i * (size + 10) - p.t * 10;
        ctx.strokeText(p.text, view.w / 2, y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, view.w / 2, y);
        ctx.globalAlpha = 1;
    });
};

const isTouch = window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

let overlayBottom = 0; // onde o texto da tela termina (para o menu ficar logo abaixo)
const drawOverlay = (title, lines, color, top = 0.36) => {
    const compact = MENU_PHASES.has(state.phase); // com o menu aberto o texto fica menor
    ctx.fillStyle = "rgba(4, 6, 16, 0.62)";
    ctx.fillRect(0, 0, view.w, view.h);
    const size = Math.min(compact ? 48 : 64, view.w / 8, (view.w - 24) / (title.length * 0.62));
    ctx.font = `900 ${size}px ui-monospace, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = color;
    ctx.shadowBlur = 24;
    ctx.fillStyle = color;
    // O título fica abaixo do HUD (que em tela estreita tem duas fileiras)
    const hudBottom = view.w >= 760 ? 74 : 146;
    const ty = Math.max(view.h * top, hudBottom + size * 0.6);
    ctx.fillText(title, view.w / 2, ty);
    ctx.shadowBlur = 0;
    // Linhas compridas quebram em várias para caber em telas estreitas
    let fs = view.w < 560 || compact ? 14 : 16;
    const lineH = compact ? 1.45 : 1.55;
    const maxW = view.w - 24;
    const wrap = () => {
        ctx.font = `normal ${fs}px ui-monospace, Consolas, monospace`;
        const out = [];
        lines.forEach((line) => {
            let cur = "";
            line.split(" ").forEach((word) => {
                const next = cur ? `${cur} ${word}` : word;
                if (cur && ctx.measureText(next).width > maxW) {
                    out.push(cur);
                    cur = word === "·" ? "" : word;
                } else cur = next;
            });
            if (cur) out.push(cur);
        });
        return out;
    };
    let wrapped = wrap();
    // Celular: o menu fica embaixo; se o texto não couber acima dele, a letra diminui até caber.
    const menuEl = document.getElementById("menu");
    if (compact && menuEl && !menuEl.hidden && !menuEl.style.top && canvas.clientHeight) {
        const limit = (menuEl.offsetTop / canvas.clientHeight) * view.h - 6;
        while (fs > 10 && ty + size * 0.75 + wrapped.length * fs * lineH > limit) {
            fs--;
            wrapped = wrap();
        }
    }
    wrapped.forEach((line, i) => text(line.replace(/ ·$/, ""), view.w / 2, ty + size * 0.75 + i * fs * lineH, fs, "#d6e6f5", "center", "normal"));
    overlayBottom = ty + size * 0.75 + wrapped.length * fs * lineH;
};

// Conquistas novas desta partida, numa linha da tela final
const achLine = () => (state.newAch.length ? `🏅 Conquista nova: ${state.newAch.map((a) => a.name).join(", ")}` : "");
const lapsLine = () => {
    if (!state.lapTimes.length) return "";
    const mine = Math.min(...state.lapTimes);
    return `Voltas: ${state.lapTimes.map(fmtTime).join(" · ")} · melhor ${fmtTime(mine)}${state.newLapRecord ? " (recorde!)" : ` · recorde ${fmtTime(bestLap)}`}`;
};

const fmtTime = (t) => {
    const m = Math.floor(t / 60);
    const sec = t - m * 60;
    return `${m}:${sec < 10 ? "0" : ""}${sec.toFixed(1)}`;
};

const render = () => {
    const pal = state.palette;
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.save();
    if (state.shake > 0) ctx.translate(rand(-1, 1) * state.shake, rand(-1, 1) * state.shake);

    drawSky(pal);
    drawRidge(RIDGE_FAR, pal.mountFar, view.h * 0.16, 0.3, pal.snowAmount + 0.15, pal);
    drawRidge(RIDGE_NEAR, pal.mountNear, view.h * 0.09, 0.6, pal.snowAmount, pal);
    const visible = drawRoad(pal);
    drawTunnel(visible, pal);
    drawHeadlights(pal);
    drawSprites(visible, pal);

    // Carro do jogador
    const p = playerScreen();
    const tilt = -state.steer * 0.08 * (state.speed / MAX_SPEED);
    const wobble = state.crashTimer > 0 ? Math.sin(state.time * 50) * 0.12 : 0;
    const me = playerCar();
    const dmg = damageRatio();
    // Muito amassado: a carroceria fica torta para o lado que mais apanhou.
    const lean = state.dents.reduce((sum, d) => sum + Math.sign(d.x), 0) * 0.012 * dmg;
    const myBrake = braking() && (state.phase === "playing" || state.phase === "countdown");
    const wet = (pal.rainAmount || 0) * (1 - state.inTunnel);
    if (wet > 0.05) drawReflection(p.x, p.y, p.w, me.rgb, pal, wet * 0.6, myBrake, false);
    // Luz de freio acesa enquanto o pé estiver no freio (mesmo depois de o carro parar)
    drawCar(p.x, p.y, p.w, me.rgb, pal, {
        player: true, tilt: tilt + wobble + lean,
        braking: myBrake, number: me.number,
        signal: state.signal && blinkOn() && !MENU_PHASES.has(state.phase) ? state.signal : 0,
        dents: state.dents, damage: dmg,
        reversing: state.speed < -1 || (state.revHold >= REVERSE_HOLD && state.phase === "playing"),
        scratches: state.scratches,
    });
    if (state.nitroOn) drawNitroFlames(p);

    drawParticles();
    drawSpeedLines();
    ctx.restore();

    drawDrops();
    // Relâmpago: um clarão rápido na tela toda
    if (state.flash > 0) {
        ctx.fillStyle = `rgba(235, 240, 255, ${0.55 * state.flash * state.flash})`;
        ctx.fillRect(0, 0, view.w, view.h);
    }

    // Neblina leve sobre a cena + vinheta
    if (pal.fogDensity > 3) {
        ctx.fillStyle = rgb(pal.fog, clamp((pal.fogDensity - 3) / 8, 0, 0.3));
        ctx.fillRect(0, 0, view.w, view.h);
    }
    const vr = Math.min(view.w, view.h);
    const vignette = ctx.createRadialGradient(view.w / 2, view.h * 0.55, vr * 0.35, view.w / 2, view.h * 0.55, Math.max(view.w, view.h) * 0.8);
    vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    vignette.addColorStop(1, "rgba(0, 0, 0, 0.45)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, view.w, view.h);

    drawHud(pal);
    if (state.phase === "playing" || state.phase === "countdown") drawPopups();

    const oy = MENU_PHASES.has(state.phase) ? 0.2 : 0.36;
    const cont = isTouch ? "Toque para continuar" : "Enter para continuar";
    if (state.phase === "start") {
        const race = settings.mode === "race";
        drawOverlay("DINO RALLY", [
            race ? "Corrida: largue no verde e cruze a chegada em 1º lugar."
                : settings.days ? `Resistência: bata a meta de carros de cada dia, por ${settings.days} ${settings.days > 1 ? "dias" : "dia"}.`
                    : "Resistência sem fim: bata a meta de cada dia e vá o mais longe que puder.",
            isTouch ? "Arraste o dedo sobre o carro para dirigir · 🔥 nitro · 📯 buzina · ⇦ ⇨ setas · 💡 farol alto · ⇄ troca o lado dos botões" : "←→ dirigir · ↑ acelerar · ↓ frear · N nitro · H buzina · Q/E setas · F farol alto · P pausa · M som",
            isTouch ? "" : "Mouse: mova para dirigir · botão esquerdo acelera · direito freia",
            settings.damage ? "🔧 Oficina na beira da pista: entre devagar no pátio para consertar o carro." : "",
            race ? (best.race > 0 ? `Recorde: corrida ${best.race} concluída` : "")
                : (best.km > 0 ? `Recorde: ${best.km.toFixed(1)} km · dia ${best.day}` : ""),
        ].filter(Boolean), "#34cca3", oy);
    } else if (state.phase === "paused") {
        drawOverlay("PAUSA", [isTouch ? "Toque para continuar" : "P ou Enter para continuar", "M liga/desliga o som"], "#8fe3ff", oy);
    } else if (state.phase === "dayDone") {
        const r = state.dayResult;
        const next = r.day + 1;
        drawOverlay(`DIA ${r.day} COMPLETO!`, [
            `Você ultrapassou ${r.passed} carros (meta: ${r.quota}).`,
            `Próximo: ${dayOfLong(next)} · meta de ${quotaFor(next)} carros.`,
            isSnowDay(next) ? "Atenção: neve no meio-dia, a pista fica escorregadia."
                : isRainDay(next) ? "Atenção: chuva à tarde, a pista fica molhada e escorrega um pouco."
                    : "Os outros carros ficam um pouco mais rápidos.",
            !Number.isFinite(totalDays()) ? `Recorde: dia ${Math.max(best.day, r.day)} · ${best.km.toFixed(1)} km.`
                : next === totalDays() ? "É o último dia: complete e vença o Dino Rally!" : `Faltam ${totalDays() - r.day} dias para terminar.`,
            achLine(),
            cont,
        ].filter(Boolean), "#7dffb0", oy);
    } else if (state.phase === "victory") {
        drawOverlay("CAMPEÃO!", [
            `Você completou ${state.day > 1 ? `os ${state.day} dias` : "o dia"} e percorreu ${state.km.toFixed(1)} km.`,
            `Recorde: ${best.km.toFixed(1)} km`,
            achLine(),
        ].filter(Boolean), "#ffd36b", oy);
    } else if (state.phase === "over" && state.overReason === "wreck") {
        drawOverlay("CARRO QUEBRADO", [
            `Foram ${state.hits} batidas: o motor não aguentou.`,
            state.mode === "race" ? `Corrida ${state.level}: você percorreu ${state.km.toFixed(1)} km.`
                : `${dayOfLong(state.day).replace("dia", "Dia")} · você percorreu ${state.km.toFixed(1)} km.`,
            "Dica: freie antes de chegar nos carros e ultrapasse pelos lados.",
            achLine(),
        ].filter(Boolean), "#ff6b5a", oy);
    } else if (state.phase === "over") {
        drawOverlay("FIM DA CORRIDA", [
            `Faltaram ${Math.max(0, state.quota - state.passed)} carros no ${dayOfLong(state.day)}.`,
            `Você percorreu ${state.km.toFixed(1)} km.`,
            `Recorde: ${best.km.toFixed(1)} km · dia ${best.day}`,
            achLine(),
        ].filter(Boolean), "#ff6b5a", oy);
    } else if (state.phase === "podium") {
        drawPodium(cont);
    } else if (state.phase === "finished") {
        const pos = state.finishPos;
        const medal = MEDALS[pos];
        const laps = state.lapsTotal;
        drawOverlay(pos === 1 ? "VITÓRIA! 1º LUGAR" : `${pos}º LUGAR`, [
            `Corrida ${state.level}: ${laps ? `${laps} ${laps > 1 ? "voltas" : "volta"} · ` : ""}${state.raceKm} km em ${fmtTime(state.raceTime)}.`,
            medal ? `${medal.icon} Medalha de ${medal.name}!${state.newMedal ? " (nova)" : ""}` : "Sem medalha: chegue entre os 3 primeiros.",
            lapsLine(),
            `Próxima: corrida ${state.level + 1} · ${laps ? `${laps} ${laps > 1 ? "voltas" : "volta"}` : `${raceKmFor(state.level + 1)} km`} · rivais mais rápidos.`,
            achLine(),
        ].filter(Boolean), pos <= 3 ? "#ffd36b" : "#8fe3ff", oy);
    }
};

// =====================================================================
// Entrada
// =====================================================================

const KEYS = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowUp: "gas", KeyW: "gas", Space: "gas",
    ArrowDown: "brake", KeyS: "brake",
};

// ---------- Menu (modo, voltas, carro e minimapa) ----------
const MENU_PHASES = new Set(["start", "over", "victory", "finished"]);
const menu = document.getElementById("menu");
const modeSel = document.getElementById("mode");
const lapsSel = document.getElementById("laps");
const carSel = document.getElementById("car");
const minimapSel = document.getElementById("minimap");
const steerSel = document.getElementById("steer");
const damageSel = document.getElementById("damage");
const btnStart = document.getElementById("btn-start");
const btnRetry = document.getElementById("btn-retry");
const settings = {
    mode: storage.get(MODE_KEY) === "race" ? "race" : "endurance",
    laps: clamp(Number(storage.get(LAPS_KEY)) || 0, 0, 3),
    car: PLAYER_CARS.some((c) => c.id === storage.get(CAR_KEY)) ? storage.get(CAR_KEY) : PLAYER_CARS[0].id,
    minimap: storage.get(MINIMAP_KEY) !== "0",
    damage: DAMAGE_LEVELS.includes(Number(storage.get(DAMAGE_KEY))) ? Number(storage.get(DAMAGE_KEY)) : 0,
    days: storage.get(DAYS_KEY) !== null && DAYS_OPTIONS.includes(Number(storage.get(DAYS_KEY))) ? Number(storage.get(DAYS_KEY)) : MAX_DAYS,
    quota: QUOTA_FACTORS[storage.get(QUOTA_KEY)] ? storage.get(QUOTA_KEY) : "normal",
    traffic: storage.get(TRAFFIC_KEY) === "misto" ? "misto" : "carros",
    hills: storage.get(HILLS_KEY) !== "0", // padrão: com morros
    gear: storage.get(GEAR_KEY) !== "0", // padrão: marcha no painel
    vibrate: storage.get(VIBRATE_KEY) !== "0",
    mirror: storage.get(MIRROR_KEY) === "1", // padrão: sem retrovisor
    buildings: ["full", "simple", "off"].includes(storage.get(BUILDINGS_KEY)) ? storage.get(BUILDINGS_KEY) : "full",
};
const buildingsSel = document.getElementById("buildings");
buildingsSel.value = settings.buildings;
buildingsSel.addEventListener("change", () => {
    settings.buildings = ["full", "simple", "off"].includes(buildingsSel.value) ? buildingsSel.value : "full";
    storage.set(BUILDINGS_KEY, settings.buildings);
    applyTunnel();
});
// Opções Liga/desliga simples (Relevo, Marcha no painel, Vibração)
[["hills", HILLS_KEY], ["gear", GEAR_KEY], ["vibrate", VIBRATE_KEY], ["mirror", MIRROR_KEY]].forEach(([name, key]) => {
    const sel = document.getElementById(name);
    sel.value = settings[name] ? "1" : "0";
    sel.addEventListener("change", () => {
        settings[name] = sel.value !== "0";
        storage.set(key, settings[name] ? "1" : "0");
        if (name === "vibrate" && settings.vibrate) vibrate(60);
    });
});
// Vibração só onde o aparelho vibra (celular)
if (!navigator.vibrate || !isTouch) document.getElementById("vibrate").closest(".field").hidden = true;
const trafficSel = document.getElementById("traffic");
trafficSel.value = settings.traffic;
trafficSel.addEventListener("change", () => {
    settings.traffic = trafficSel.value === "misto" ? "misto" : "carros";
    storage.set(TRAFFIC_KEY, settings.traffic);
});
const daysSel = document.getElementById("days");
const quotaSel = document.getElementById("quota");
daysSel.value = String(settings.days);
state.quotaLvl = settings.quota;
state.quota = quotaFor(1);
quotaSel.value = settings.quota;
daysSel.addEventListener("change", () => {
    settings.days = DAYS_OPTIONS.includes(Number(daysSel.value)) ? Number(daysSel.value) : MAX_DAYS;
    storage.set(DAYS_KEY, String(settings.days));
    if (state.phase === "start") state.maxDays = settings.days || Infinity;
});
quotaSel.addEventListener("change", () => {
    settings.quota = QUOTA_FACTORS[quotaSel.value] ? quotaSel.value : "normal";
    storage.set(QUOTA_KEY, settings.quota);
    if (state.phase === "start") { state.quotaLvl = settings.quota; state.quota = quotaFor(1); }
});
function playerCar() {
    return PLAYER_CARS.find((c) => c.id === settings.car) || PLAYER_CARS[0];
}
PLAYER_CARS.forEach((c) => carSel.add(new Option(`${c.name} · nº ${c.number}`, c.id)));
modeSel.value = settings.mode;
lapsSel.value = String(settings.laps);
carSel.value = settings.car;
minimapSel.value = settings.minimap ? "1" : "0";
lapsSel.addEventListener("change", () => {
    settings.laps = clamp(Number(lapsSel.value) || 0, 0, 3);
    storage.set(LAPS_KEY, String(settings.laps));
});
carSel.addEventListener("change", () => {
    settings.car = carSel.value;
    storage.set(CAR_KEY, settings.car);
    // renumera os outros carros para nenhum ficar com o mesmo número do jogador
    state.cars.forEach((car, i) => (car.number = rivalNumber(i)));
});
{
    const saved = Number(storage.get(STEER_KEY));
    steerSens = STEER_LEVELS.includes(saved) ? saved : 1.6;
    steerSel.value = String(steerSens);
    steerSel.addEventListener("change", () => {
        steerSens = STEER_LEVELS.includes(Number(steerSel.value)) ? Number(steerSel.value) : 1.6;
        storage.set(STEER_KEY, String(steerSens));
    });
}
{
    const cameraSel = document.getElementById("camera");
    const saved = storage.get(CAMERA_KEY);
    cameraMode = CAMERAS[saved] ? saved : "perto";
    cameraSel.value = cameraMode;
    cameraSel.addEventListener("change", () => {
        cameraMode = CAMERAS[cameraSel.value] ? cameraSel.value : "perto";
        storage.set(CAMERA_KEY, cameraMode);
        fitCanvas();
        menuTop = "__"; // o carro mudou de tamanho: reposiciona o menu
    });
}
damageSel.value = String(settings.damage);
damageSel.addEventListener("change", () => {
    settings.damage = DAMAGE_LEVELS.includes(Number(damageSel.value)) ? Number(damageSel.value) : 0;
    storage.set(DAMAGE_KEY, String(settings.damage));
});
minimapSel.addEventListener("change", () => {
    settings.minimap = minimapSel.value !== "0";
    storage.set(MINIMAP_KEY, settings.minimap ? "1" : "0");
});

// (medalhas aparecem só na tela de chegada)
modeSel.addEventListener("change", () => {
    settings.mode = modeSel.value === "race" ? "race" : "endurance";
    storage.set(MODE_KEY, settings.mode);
});

// Depois de terminar uma corrida, o botão principal leva para a próxima (mais difícil)
const nextIsHarder = () => state.phase === "finished" && settings.mode === "race";
const primaryAction = () => {
    // Carro quebrado na corrida: tenta a mesma corrida de novo.
    if (settings.mode === "race") startRace(nextIsHarder() ? state.level + 1 : state.overReason === "wreck" ? state.level : 1);
    else resetGame();
    canvas.focus();
};
// Pausa: continuar, ou voltar à tela inicial do jogo (menu com as opções) sem sair do Dino Rally
const pauseActions = document.getElementById("pause-actions");
const deskPause = document.getElementById("btn-pause");
const goHome = () => {
    resetGame(true);
    state.phase = "start";
    menuTop = "__";
    canvas.focus();
};
document.getElementById("btn-resume").addEventListener("click", () => {
    if (state.phase === "paused") state.phase = state.resumePhase;
    canvas.focus();
});
document.getElementById("btn-home").addEventListener("click", goHome);
deskPause.addEventListener("click", () => {
    if (state.phase === "playing" || state.phase === "countdown") pause();
    canvas.focus();
});
btnStart.addEventListener("click", () => {
    sound.ensure();
    primaryAction();
});
btnRetry.addEventListener("click", () => {
    sound.ensure();
    startRace(state.level);
    canvas.focus();
});

let menuKey = "";
const syncMenu = () => {
    const key = `${state.phase}|${settings.mode}|${state.level}`;
    if (key === menuKey) return;
    menuKey = key;
    pauseActions.hidden = state.phase !== "paused";
    deskPause.hidden = isTouch || (state.phase !== "playing" && state.phase !== "countdown");
    const open = MENU_PHASES.has(state.phase);
    menu.hidden = !open;
    const race = settings.mode === "race";
    lapsSel.closest(".field").hidden = !race;
    daysSel.closest(".field").hidden = race;
    quotaSel.closest(".field").hidden = race;
    trafficSel.closest(".field").hidden = race;
    touch.classList.toggle("menu-open", open);
    btnStart.textContent = nextIsHarder() ? `Próxima corrida (${state.level + 1}) ▶`
        : state.phase === "start" ? "Correr ▶" : "Correr de novo ▶";
    btnRetry.hidden = !nextIsHarder();
};

// No PC o menu sobe para ficar entre o texto e o carro; no celular fica embaixo (CSS)
const desktopMenu = window.matchMedia("(pointer: fine)");
// "Mais opções": sempre aberto no PC (o resumo fica escondido); no celular começa fechado
const moreOpts = document.getElementById("more-opts");
const syncMoreOpts = () => { if (desktopMenu.matches && window.innerWidth >= 761) moreOpts.open = true; };
syncMoreOpts();
window.addEventListener("resize", syncMoreOpts);
moreOpts.addEventListener("toggle", () => { menuTop = "__"; });
let menuTop = "";
const positionMenu = () => {
    let top = "";
    if (!menu.hidden && desktopMenu.matches && canvas.clientWidth >= 760) {
        const k = canvas.clientHeight / view.h; // unidades do jogo -> pixels da página
        const p = playerScreen();
        const carTop = (p.y - p.h * 1.12) * k;
        const textBottom = overlayBottom * k + 8;
        // pouco espaço: menu compacto (menos respiro nos campos e no botão)
        if (!menu.classList.contains("tight") && carTop - menu.offsetHeight - 14 < textBottom) menu.classList.add("tight");
        const wanted = carTop - menu.offsetHeight - 14;
        top = `${Math.round(Math.max(textBottom, wanted))}px`;
    } else {
        menu.classList.remove("tight");
    }
    if (top === menuTop) return;
    menuTop = top;
    menu.style.top = top;
    menu.style.bottom = top ? "auto" : "";
};

const confirm = () => {
    sound.ensure();
    if (MENU_PHASES.has(state.phase)) primaryAction();
    else if (state.phase === "paused") state.phase = state.resumePhase;
    else if (state.phase === "dayDone") nextDay();
    else if (state.phase === "podium") state.phase = "finished";
};

const pause = () => {
    state.resumePhase = state.phase;
    state.phase = "paused";
};
const togglePause = () => {
    if (state.phase === "playing" || state.phase === "countdown") pause();
    else if (state.phase === "paused") state.phase = state.resumePhase;
};

window.addEventListener("keydown", (event) => {
    sound.ensure();
    // No menu, as teclas ficam com o seletor/botão que está em foco
    if (menu.contains(event.target)) return;
    const action = KEYS[event.code];
    if (action) {
        event.preventDefault();
        input[action] = true;
        if (action === "left" || action === "right") releasePointerSteer();
        return;
    }
    if (event.code === "Enter" || event.code === "NumpadEnter") confirm();
    else if (event.code === "KeyP" || event.code === "Escape") togglePause();
    else if (event.code === "KeyM") sound.toggle();
    else if (event.code === "KeyN" || event.code === "ShiftLeft" || event.code === "ShiftRight") activateNitro();
    else if (event.code === "KeyH" && !event.repeat) hornDown();
    else if (event.code === "KeyQ" && !event.repeat) toggleSignal(-1);
    else if (event.code === "KeyE" && !event.repeat) toggleSignal(1);
    else if (event.code === "KeyF" && !event.repeat) toggleHighBeam();
});

window.addEventListener("keyup", (event) => {
    if (event.code === "KeyH") hornUp();
    const action = KEYS[event.code];
    if (action) input[action] = false;
});

const autoPause = () => {
    hornUp();
    Object.keys(input).forEach((k) => (input[k] = false));
    pointer.gas = pointer.brake = false;
    if (state.phase === "playing" || state.phase === "countdown") pause();
};
window.addEventListener("blur", autoPause);
document.addEventListener("visibilitychange", () => document.hidden && autoPause());

const capture = (el, event) => {
    try { el.setPointerCapture?.(event.pointerId); } catch { /* ponteiro já liberado */ }
};

// ---------- Mouse / dedo ----------
// Mouse: a posição horizontal do ponteiro vira a posição desejada do carro na pista.
// Dedo: arrastar para a direita/esquerda (de preferência em cima do carro) leva o carro junto,
// a partir de onde ele está (movimento relativo, como se o dedo empurrasse o carro).
const DRAG_GAIN = 3; // arrastar a largura inteira da tela = 3 unidades de pista (a pista vai de -1 a 1)
let drag = null; // { id, startX, startCar } enquanto um dedo dirige

const aimPointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1) * 1.25;
    canvas.classList.add("pointer-steer");
};
const dragTo = (event) => {
    const rect = canvas.getBoundingClientRect();
    const dx = (event.clientX - drag.startX) / rect.width;
    pointer.x = clamp(drag.startCar + dx * DRAG_GAIN * steerK(), -1.25, 1.25);
};
const releasePointerSteer = () => {
    pointer.x = null;
    drag = null;
    canvas.classList.remove("pointer-steer");
};
const readButtons = (event) => {
    if (event.pointerType !== "mouse") return;
    pointer.gas = (event.buttons & 1) !== 0;
    pointer.brake = (event.buttons & 2) !== 0;
};

canvas.addEventListener("pointerdown", (event) => {
    canvas.focus();
    sound.ensure();
    if (MENU_PHASES.has(state.phase)) return; // no menu, usa os botões
    if (state.phase !== "playing" && state.phase !== "countdown") {
        confirm();
        return;
    }
    capture(canvas, event);
    if (event.pointerType === "mouse") {
        aimPointer(event);
        readButtons(event);
    } else if (!drag) {
        drag = { id: event.pointerId, startX: event.clientX, startCar: state.playerX };
        pointer.x = state.playerX;
    }
});
canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse") {
        aimPointer(event);
        readButtons(event);
    } else if (drag && event.pointerId === drag.id) {
        dragTo(event);
    }
});
const endDrag = (event) => {
    if (event.pointerType === "mouse") readButtons(event);
    else if (drag && event.pointerId === drag.id) releasePointerSteer();
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", (event) => {
    pointer.gas = pointer.brake = false;
    endDrag(event);
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

// ---------- Botões de toque ----------
// Por padrão os botões ficam invertidos: acelerar/frear à esquerda e direção à direita.
// O botão ⇄ troca os lados e a escolha fica salva.
const SWAP_KEY = "dinogames-rally-swap";
const touch = document.querySelector(".touch");
const swapBtn = touch.querySelector(".touch-swap");
const applySwap = (swapped) => {
    touch.classList.toggle("swapped", swapped);
    swapBtn.setAttribute("aria-pressed", String(swapped));
    swapBtn.title = swapped
        ? "Botões invertidos: acelerar/frear à esquerda (toque para trocar)"
        : "Botões normais: direção à esquerda (toque para trocar)";
};
applySwap(storage.get(SWAP_KEY) !== "0");
swapBtn.addEventListener("click", () => {
    const swapped = !touch.classList.contains("swapped");
    storage.set(SWAP_KEY, swapped ? "1" : "0");
    applySwap(swapped);
});

if (isTouch) touch.classList.add("show");
touch.querySelectorAll("button[data-key]").forEach((btn) => {
    const key = btn.dataset.key;
    const down = (event) => {
        event.preventDefault();
        sound.ensure();
        capture(btn, event);
        btn.classList.add("active");
        if (key === "pause") {
            if (state.phase === "playing" || state.phase === "countdown") togglePause();
            else confirm();
        } else if (key === "nitro") {
            activateNitro();
        } else if (key === "horn") {
            hornDown();
        } else if (key === "sigL" || key === "sigR") {
            toggleSignal(key === "sigL" ? -1 : 1);
        } else if (key === "beam") {
            toggleHighBeam();
        } else {
            if (state.phase !== "playing") confirm();
            input[key] = true;
            if (key === "left" || key === "right") releasePointerSteer();
        }
    };
    const up = () => {
        btn.classList.remove("active");
        if (key === "horn") hornUp();
        else if (!["pause", "nitro", "sigL", "sigR", "beam"].includes(key)) input[key] = false;
    };
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", up);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
});

// O botão de pausa mostra ▶ (continuar) quando pausado e ❚❚ (pausar) durante o jogo.
const pauseBtn = touch.querySelector(".touch-pause");
let pauseBtnPhase = "";
const syncPauseButton = () => {
    if (pauseBtnPhase === state.phase) return;
    pauseBtnPhase = state.phase;
    const playing = state.phase === "playing" || state.phase === "countdown";
    pauseBtn.textContent = playing ? "❚❚" : "▶";
    pauseBtn.setAttribute("aria-label", playing ? "Pausar" : "Continuar");
    pauseBtn.classList.toggle("is-play", !playing);
};

// O botão 🔥 mostra a carga do nitro e acende quando dá para usar
const nitroBtn = touch.querySelector(".touch-nitro");
let nitroShown = "";
const syncNitroButton = () => {
    const pct = Math.round(state.nitro * 20) * 5;
    const key = `${pct}|${state.nitroOn}|${state.nitro >= NITRO_MIN}`;
    if (key === nitroShown) return;
    nitroShown = key;
    nitroBtn.style.setProperty("--fill", `${pct}%`);
    nitroBtn.classList.toggle("ready", state.nitro >= NITRO_MIN && !state.nitroOn);
    nitroBtn.classList.toggle("on", state.nitroOn);
};

// Botões de seta (piscam junto com a seta) e do farol alto (aceso quando ligado)
const sigBtns = { "-1": touch.querySelector('[data-key="sigL"]'), "1": touch.querySelector('[data-key="sigR"]') };
const beamBtn = touch.querySelector('[data-key="beam"]');
let toggleShown = "";
const syncToggleButtons = () => {
    const on = state.signal && blinkOn() ? state.signal : 0;
    const key = `${on}|${state.highBeam}`;
    if (key === toggleShown) return;
    toggleShown = key;
    sigBtns["-1"].classList.toggle("on", on === -1);
    sigBtns["1"].classList.toggle("on", on === 1);
    beamBtn.classList.toggle("beam-on", state.highBeam);
};

window.addEventListener("resize", fitCanvas);

// =====================================================================
// Laço principal
// =====================================================================

let last = performance.now();
const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    syncPauseButton();
    syncNitroButton();
    syncToggleButtons();
    syncMenu();
    positionMenu();
    requestAnimationFrame(loop);
};

buildTrack();
createCars();
renderAchievements();
fitCanvas();
canvas.focus();
requestAnimationFrame(loop);
