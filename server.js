// Servidor estático mínimo (sem dependências) para rodar o DinoGames localmente.
// Também hospeda as partidas online (WebSocket): Labirinto do Ratinho (/maze-ws), Xadrez (/xadrez-ws),
// Damas (/damas-ws) e AeroHockey (/aero-ws).
// Uso: node server.js [porta]   ->   http://localhost:8080
// Para jogar online com o site no GitHub Pages, rode este servidor num serviço com Node.js
// (Render, Fly.io, Railway...: a porta vem de PORT) e ponha o endereço dele em assets/online.js.
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = Number(process.argv[2] || process.env.PORT) || 8080;

const TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
};

const server = http.createServer((req, res) => {
    let urlPath;
    try {
        urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
        res.writeHead(400).end("Bad request");
        return;
    }

    let filePath = path.normalize(path.join(ROOT, urlPath));
    // Nada fora da pasta do app nem em pastas ocultas (.git, .github…).
    const relative = path.relative(ROOT, filePath);
    if (path.isAbsolute(relative) || relative.split(path.sep).some((part) => part.startsWith("."))) {
        res.writeHead(403).end("Forbidden");
        return;
    }

    fs.stat(filePath, (err, stat) => {
        if (!err && stat.isDirectory()) filePath = path.join(filePath, "index.html");

        fs.readFile(filePath, (readErr, data) => {
            if (readErr) {
                res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Não encontrado");
                return;
            }
            res.writeHead(200, {
                "Content-Type": TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream",
                "Cache-Control": "no-cache",
            });
            res.end(data);
        });
    });
});

require("./Maze/maze-server").attach(server);
require("./Xadrez/xadrez-server").attach(server);
require("./Damas/damas-server").attach(server);
require("./AeroHockey/aero-server").attach(server);
// Conexão WebSocket que nenhum jogo atendeu: fecha.
server.on("upgrade", (req, socket) => { if (!socket.dinoHandled) socket.destroy(); });

// Nos testes (tests/servidor.test.js) o servidor é importado e escolhe a própria porta.
if (require.main === module) {
    server.listen(PORT, () => console.log(`DinoGames rodando em http://localhost:${PORT}`));
}

module.exports = server;
