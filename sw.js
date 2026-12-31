// Service worker do DinoGames: deixa os jogos disponíveis offline e permite instalar como app.
// Ao alterar arquivos do projeto, aumente CACHE_VERSION para que os usuários recebam a atualização.
const CACHE_VERSION = "dinogames-v1.185";

// As músicas do Siga o Dino (os .txt) vêm da lista dele: incluir uma música não mexe aqui.
importScripts("SigaDino/musicas/lista.js");

const APP_FILES = [
    "./",
    "index.html",
    "manifest.webmanifest",
    "hub/hub.css",
    "hub/hub.js",
    "hub/icons.js",
    "hub/carregador.js",
    "hub/tutorial-musica.js",
    "hub/acordes-violao.js",
    "tutoriais/musica.html",
    "assets/tutorial/passaro-amarelo.png",
    "assets/tutorial/passaro-lilas.png",
    "hub/games.js",
    "hub/busca.js",
    "assets/dino.svg",
    "assets/combobox.js",
    "assets/combobox.css",
    "assets/opcoes.js",
    "assets/online.js",
    "assets/som.js",
    "assets/ranking.js",
    "assets/online-help.js",
    "assets/online-help.css",
    "assets/opcoes.css",
    "assets/icons/icon-192.png",
    "assets/icons/icon-512.png",
    "assets/icons/icon-maskable-512.png",
    "assets/icons/apple-touch-icon.png",
    "assets/logo-pcf.png",
    "assets/ssena.svg",
    "assets/mathacs.svg",
    "assets/evanglar.svg",

    "Tetris/index.html",
    "Tetris/tetris.css",
    "Tetris/tetris.js",
    "Tetris/fx.js",

    "SpaceInvaders/index.html",
    "SpaceInvaders/src/style.css",
    "SpaceInvaders/src/index.js",
    "SpaceInvaders/src/utils/constants.js",
    "SpaceInvaders/src/classes/AudioEngine.js",
    "SpaceInvaders/src/classes/Enemy.js",
    "SpaceInvaders/src/classes/Grid.js",
    "SpaceInvaders/src/classes/Planet.js",
    "SpaceInvaders/src/classes/Invader.js",
    "SpaceInvaders/src/classes/Obstacle.js",
    "SpaceInvaders/src/classes/Particle.js",
    "SpaceInvaders/src/classes/Player.js",
    "SpaceInvaders/src/classes/Projectile.js",
    "SpaceInvaders/src/classes/SoundEffects.js",
    "SpaceInvaders/src/classes/Star.js",
    "SpaceInvaders/src/assets/images/engine.png",
    "SpaceInvaders/src/assets/images/engine_sprites.png",
    "SpaceInvaders/src/assets/images/invader.png",
    "SpaceInvaders/src/assets/images/spaceship.png",
    "SpaceInvaders/src/assets/audios/explosion.mp3",
    "SpaceInvaders/src/assets/audios/hit.mp3",
    "SpaceInvaders/src/assets/audios/next_level.mp3",
    "SpaceInvaders/src/assets/audios/shoot.mp3",

    "BatalhaNaval/index.html",
    "BatalhaNaval/style.css",
    "BatalhaNaval/game.js",

    "DinoRally/index.html",
    "DinoRally/style.css",
    "DinoRally/rally.js",

    "Damas/index.html",
    "Damas/style.css",
    "Damas/engine.js",
    "Damas/game.js",

    "Domino/index.html",
    "Domino/style.css",
    "Domino/engine.js",
    "Domino/game.js",

    "Memoria/index.html",
    "Memoria/style.css",
    "Memoria/decks.js",
    "Memoria/game.js",

    "Palavra/index.html",
    "Palavra/style.css",
    "Palavra/palavras.js",
    "Palavra/validas.js",
    "Palavra/game.js",

    "Xadrez/index.html",
    "Xadrez/style.css",
    "Xadrez/engine.js",
    "Xadrez/pieces.js",
    "Xadrez/game.js",
    "Xadrez/desafios.js",

    "Paciencia/index.html",
    "Paciencia/style.css",
    "Paciencia/engine.js",
    "Paciencia/game.js",

    "Poker/index.html",
    "Poker/style.css",
    "Poker/engine.js",
    "Poker/game.js",

    "SigaDino/index.html",
    "SigaDino/style.css",
    "SigaDino/sounds.js",
    "SigaDino/sounds/eletronico.wav",
    "SigaDino/sounds/harpa.wav",
    "SigaDino/sounds/xilofone.wav",
    "SigaDino/sounds/caixinha.wav",
    "SigaDino/sounds/guzheng.wav",
    "SigaDino/sounds/guqin.wav",
    "SigaDino/sounds/flauta.wav",
    "SigaDino/sounds/flauta-orquestra.wav",
    "SigaDino/sounds/violao.wav",
    "SigaDino/sounds/violino.wav",
    "SigaDino/sounds/violoncelo.wav",
    "SigaDino/modes.js",
    "SigaDino/engine.js",
    "SigaDino/staff.js",
    "SigaDino/music.js",
    "SigaDino/musicas/lista.js",
    "SigaDino/select-icons.js",
    "SigaDino/game.js",

    "PontosQuadrados/index.html",
    "PontosQuadrados/style.css",
    "PontosQuadrados/engine.js",
    "PontosQuadrados/game.js",

    "CorridaDados/index.html",
    "CorridaDados/style.css",
    "CorridaDados/engine.js",
    "CorridaDados/track.js",
    "CorridaDados/game.js",

    "DinoComeCome/index.html",
    "DinoComeCome/style.css",
    "DinoComeCome/mazes.js",
    "DinoComeCome/sound.js",
    "DinoComeCome/game.js",

    "AeroHockey/index.html",
    "AeroHockey/style.css",
    "AeroHockey/aero-core.js",
    "AeroHockey/game.js",

    "Canhao/index.html",
    "Canhao/style.css",
    "Canhao/game.js",

    "Pingo/index.html",
    "Pingo/style.css",
    "Pingo/game.js",

    "EstouraBaloes/index.html",
    "EstouraBaloes/style.css",
    "EstouraBaloes/game.js",

    "Triangulos/index.html",
    "Triangulos/style.css",
    "Triangulos/engine.js",
    "Triangulos/game.js",
    "Triangulos/genio.svg",

    "CampoMinado/index.html",
    "CampoMinado/style.css",
    "CampoMinado/game.js",

    "Cobrinha/index.html",
    "Cobrinha/style.css",
    "Cobrinha/game.js",

    "Maze/index.html",
    "Maze/style.css",
    "Maze/maze-core.js",
    "Maze/game.js",
    "Maze/sounds/caught.wav",
    "Maze/sounds/countdown.wav",
    "Maze/sounds/eat.wav",
    "Maze/sounds/error.wav",
    "Maze/sounds/finish.wav",
    "Maze/sounds/gameover.wav",
    "Maze/sounds/go.wav",
    "Maze/sounds/hiss.wav",
    "Maze/sounds/join.wav",
    "Maze/sounds/leave.wav",
    "Maze/sounds/lose.wav",
    "Maze/sounds/menu_move.wav",
    "Maze/sounds/menu_select.wav",
    "Maze/sounds/meow.wav",
    "Maze/sounds/plop.wav",
    "Maze/sounds/snap.wav",
    "Maze/sounds/step.wav",
    "Maze/sounds/wall_change.wav",
    "Maze/sounds/win.wav",
    ...self.SIGA_DINO_MUSICAS.map((m) => `SigaDino/musicas/${m.file}`),
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            // cache "reload": baixa do servidor, nunca a cópia antiga guardada pelo navegador
            // (o GitHub Pages deixa cada arquivo 10 minutos no cache do navegador).
            .then((cache) => cache.addAll(APP_FILES.map((url) => new Request(url, { cache: "reload" }))))
            .then(() => self.skipWaiting())
    );
});

// Apaga só as versões antigas do DinoGames: os outros apps do mesmo endereço dividem este armazenamento.
self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key.startsWith("dinogames-") && key !== CACHE_VERSION).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

// Rede primeiro (sempre a versão mais nova quando online); sem conexão, usa o cache.
self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

    event.respondWith(
        caches.open(CACHE_VERSION).then(async (cache) => {
            try {
                // "no-cache": confere com o servidor (rápido quando não mudou), sem usar a cópia
                // velha do navegador — senão uma música alterada demorava até 10 minutos para chegar.
                // (A navegação não aceita outras opções: vai como veio.)
                const response = await fetch(request, request.mode === "navigate" ? undefined : { cache: "no-cache" });
                // Link compartilhado com as notas no endereço: não guarda uma cópia para cada um.
                if (response.ok && !new URL(request.url).searchParams.has("notas")) cache.put(request, response.clone());
                return response;
            } catch {
                const cached = await cache.match(request, { ignoreSearch: true });
                if (cached) return cached;
                if (request.mode === "navigate") return cache.match("index.html");
                throw new Error("offline");
            }
        })
    );
});
