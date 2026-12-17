"use strict";

// =====================================================================
// Damas — servidor online (WebSocket em /damas-ws, sem dependências).
// Usa a mesma conexão WebSocket do Labirinto do Ratinho (Maze/maze-server.js),
// como o Xadrez. O servidor é a autoridade: confere cada lance com as regras
// (engine.js), aplica as regras de empate e decide o resultado.
//
// Cores: 1 = brancas (começam), -1 = pretas.
// Cliente -> servidor (JSON):
//   { type: "create", color: 1|-1|0 }     cria uma sala e entra nela (0 = sortear)
//   { type: "join", code: "ABCD" }        entra numa sala (lugar livre)
//   { type: "move", from, path: [...] }   faz um lance (casa de origem e casas percorridas)
//   { type: "resign" } · { type: "draw" } (propõe/aceita) · { type: "rematch" }
// Servidor -> cliente:
//   { type: "welcome", code, color, ips, port }
//   { type: "state", color, moves: [{ from, path }], players, result, drawOffer }
//   { type: "error", message }
// =====================================================================

const crypto = require("crypto");
const E = require("./engine.js").DamasEngine;
const { Connection, localAddresses } = require("../Maze/maze-server");

const PATH = "/damas-ws";
const KEEP_EMPTY_MS = 10 * 60 * 1000; // sala vazia fica 10 min (para quem caiu voltar)
const COLOR_NAME = { 1: "brancas", [-1]: "pretas" };
const rooms = new Map();

const newCode = () => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    for (;;) {
        let code = "";
        for (let i = 0; i < 4; i++) code += letters[crypto.randomInt(letters.length)];
        if (!rooms.has(code)) return code;
    }
};

const positionKey = (room) => `${room.turn}:${room.board.join("")}`;

const resetGame = (room) => {
    room.board = E.initialBoard();
    room.turn = E.WHITE;
    room.kingPlies = 0;
    room.endPlies = 0;
    room.moves = [];
    room.posHistory = [positionKey(room)];
    room.result = null;
    room.drawOffer = 0;
    room.rematch = new Set();
};

const broadcast = (room) => {
    const players = { 1: !!room.players[1], [-1]: !!room.players[-1] };
    for (const color of [E.WHITE, E.BLACK]) {
        room.players[color]?.send({ type: "state", color, moves: room.moves, players, result: room.result, drawOffer: room.drawOffer });
    }
};

const finish = (room, winner, reason) => {
    if (room.result) return;
    room.result = { winner, reason };
    console.log(`[Damas ${room.code}] Fim: ${winner ? `vitória das ${COLOR_NAME[winner]}` : "empate"} (${reason})`);
};

// As mesmas regras de fim de partida da tela (Damas/game.js).
const checkEnd = (room) => {
    const legal = E.generateMoves(room.board, room.turn);
    if (!legal.length) {
        const n = E.count(room.board);
        const left = room.turn === E.WHITE ? n.wm + n.wk : n.bm + n.bk;
        return finish(room, -room.turn, left ? `As ${COLOR_NAME[room.turn]} ficaram imobilizadas.` : `Todas as ${COLOR_NAME[room.turn]} foram capturadas.`);
    }
    if (room.kingPlies >= 40) {
        return finish(room, 0, "20 lances seguidos só com damas de cada jogador, sem captura nem movimento de pedra.");
    }
    const key = room.posHistory[room.posHistory.length - 1];
    if (room.posHistory.filter((k) => k === key).length >= 3) {
        return finish(room, 0, "A mesma posição apareceu pela 3ª vez com o mesmo jogador na vez.");
    }
    if (room.endPlies >= 10) {
        return finish(room, 0, E.endgameRule(room.board) === "art100"
            ? "Três peças contra uma dama na grande diagonal: empate após 5 lances de cada jogador."
            : "Final de damas: empate após 5 lances de cada jogador.");
    }
};

const playMove = (room, color, from, path) => {
    if (room.result || !room.players[1] || !room.players[-1]) return "A partida não está em andamento.";
    if (room.turn !== color) return "Não é a sua vez.";
    if (!Array.isArray(path)) return "Lance inválido.";
    const key = path.map(Number).join();
    const m = E.generateMoves(room.board, room.turn).find((x) => x.from === Number(from) && x.path.join() === key);
    if (!m) return "Lance inválido.";
    const wasKing = E.isKing(m.piece);
    E.makeMove(room.board, m);
    room.moves.push({ from: m.from, path: m.path });
    room.kingPlies = wasKing && !m.captures.length ? room.kingPlies + 1 : 0;
    room.turn = -room.turn;
    room.posHistory.push(positionKey(room));
    room.endPlies = E.endgameRule(room.board) ? room.endPlies + 1 : 0;
    room.drawOffer = 0;
    checkEnd(room);
    return null;
};

// Quem volta depois de cair (mesmo cid, de assets/online.js) recupera o próprio lugar, mesmo que o
// servidor ainda não tenha percebido a queda da conexão antiga (celular sem sinal, por exemplo).
const reclaim = (room, keys, cid) => {
    if (!cid) return null;
    const key = keys.find((k) => room.players[k]?.cid === cid);
    if (key === undefined) return null;
    const old = room.players[key];
    room.players[key] = null;
    old.room = null; // a saída da conexão antiga não mexe mais na sala
    old.finish();
    return key;
};
const cidOf = (msg) => (typeof msg.cid === "string" ? msg.cid.slice(0, 32) : "");

const seat = (conn, room, color, port) => {
    conn.room = room;
    conn.color = color;
    room.players[color] = conn;
    clearTimeout(room.emptyTimer);
    conn.send({ type: "welcome", code: room.code, color, ips: localAddresses(), port });
    console.log(`[Damas ${room.code}] ${color === 1 ? "Brancas" : "Pretas"} conectadas: ${conn.address}`);
    broadcast(room);
};

const leave = (conn) => {
    const room = conn.room;
    if (!room || room.players[conn.color] !== conn) return;
    room.players[conn.color] = null;
    console.log(`[Damas ${room.code}] ${conn.color === 1 ? "Brancas" : "Pretas"} desconectadas.`);
    if (!room.players[1] && !room.players[-1]) {
        room.emptyTimer = setTimeout(() => rooms.delete(room.code), KEEP_EMPTY_MS);
    } else broadcast(room);
};

exports.attach = (server) => {
    server.on("upgrade", (req, socket) => {
        let pathname;
        try { pathname = new URL(req.url, "http://localhost").pathname; } catch { pathname = ""; }
        if (!pathname.endsWith(PATH)) return;
        socket.dinoHandled = true;
        const key = req.headers["sec-websocket-key"];
        if (!key) { socket.destroy(); return; }
        const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
        socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
            `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
        const address = (req.socket.remoteAddress || "").replace(/^::ffff:/, "").replace(/^::1$/, "127.0.0.1");
        const port = server.address()?.port;

        new Connection(socket, address, (conn, msg) => {
            const room = conn.room;
            if ((msg.type === "create" || msg.type === "join") && !room) conn.cid = cidOf(msg);
            if (msg.type === "create" && !room) {
                const r = { code: newCode(), players: { 1: null, [-1]: null } };
                resetGame(r);
                rooms.set(r.code, r);
                const c = Number(msg.color);
                seat(conn, r, c === 1 || c === -1 ? c : (crypto.randomInt(2) ? 1 : -1), port);
            } else if (msg.type === "join" && !room) {
                const code = String(msg.code || "").trim().toUpperCase();
                const r = rooms.get(code);
                if (!r) { conn.send({ type: "error", message: `Não existe partida com o código ${code || "(vazio)"}.` }); return; }
                const color = reclaim(r, [1, -1], conn.cid) || (!r.players[1] ? 1 : !r.players[-1] ? -1 : 0);
                if (!color) { conn.send({ type: "error", message: "Essa partida já tem os dois jogadores." }); return; }
                seat(conn, r, color, port);
            } else if (!room) {
                // sem sala: ignora
            } else if (msg.type === "move") {
                const err = playMove(room, conn.color, msg.from, msg.path);
                if (err) conn.send({ type: "error", message: err });
                broadcast(room);
            } else if (msg.type === "resign" && !room.result) {
                finish(room, -conn.color, `As ${COLOR_NAME[conn.color]} desistiram.`);
                broadcast(room);
            } else if (msg.type === "draw" && !room.result) {
                if (room.drawOffer && room.drawOffer !== conn.color) finish(room, 0, "Empate por acordo entre os jogadores.");
                else room.drawOffer = conn.color;
                broadcast(room);
            } else if (msg.type === "rematch" && room.result) {
                room.rematch.add(conn.color);
                if (room.rematch.size === 2) {
                    // Revanche: cores trocadas.
                    const { 1: w, [-1]: b } = room.players;
                    room.players = { 1: b, [-1]: w };
                    if (room.players[1]) room.players[1].color = 1;
                    if (room.players[-1]) room.players[-1].color = -1;
                    resetGame(room);
                    [1, -1].forEach((c) => room.players[c]?.send({ type: "welcome", code: room.code, color: c, ips: localAddresses(), port }));
                }
                broadcast(room);
            }
        }, leave);
    });
};
