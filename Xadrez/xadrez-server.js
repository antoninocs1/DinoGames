"use strict";

// =====================================================================
// Xadrez — servidor online (WebSocket em /xadrez-ws, sem dependências).
// Usa a mesma conexão WebSocket do Labirinto do Ratinho (Maze/maze-server.js).
// O servidor é a autoridade: confere cada lance com as regras (engine.js),
// conta o relógio e decide o resultado. Os clientes só mostram o estado.
//
// Cliente -> servidor (JSON):
//   { type: "create", color: "w"|"b"|"r", clock: "5+0" }   cria uma sala e entra nela
//   { type: "join", code: "ABCD" }                          entra numa sala (lugar livre)
//   { type: "move", uci: "e2e4" }                           faz um lance
//   { type: "resign" } · { type: "draw" } (propõe/aceita) · { type: "rematch" }
// Servidor -> cliente:
//   { type: "welcome", code, color, ips, port }
//   { type: "state", color, start, moves, clock, players, result, drawOffer }
//   { type: "error", message }
// =====================================================================

const crypto = require("crypto");
const E = require("./engine.js");
const { Connection, localAddresses } = require("../Maze/maze-server");

const PATH = "/xadrez-ws";
const KEEP_EMPTY_MS = 10 * 60 * 1000; // sala vazia fica 10 min (para quem caiu voltar)
const rooms = new Map();

const newCode = () => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    for (;;) {
        let code = "";
        for (let i = 0; i < 4; i++) code += letters[crypto.randomInt(letters.length)];
        if (!rooms.has(code)) return code;
    }
};
const parseClock = (v) => {
    const m = /^(\d+)\+(\d+)$/.exec(String(v || ""));
    return m && Number(m[1]) ? { base: Number(m[1]) * 60000, inc: Number(m[2]) * 1000 } : null;
};

const resetGame = (room) => {
    room.st = E.parseFen(E.START);
    room.moves = [];
    room.keys = [E.posKey(room.st)];
    room.result = null;
    room.drawOffer = null;
    room.rematch = new Set();
    room.times = [];            // ms gastos em cada lance
    room.turnSince = Date.now(); // começo da vez atual
    room.clock = room.clockSetting ? { w: room.clockSetting.base, b: room.clockSetting.base, inc: room.clockSetting.inc, running: null, since: 0 } : null;
};

const clockNow = (room) => {
    const c = room.clock;
    if (!c) return null;
    const out = { w: c.w, b: c.b, inc: c.inc, running: room.result ? null : c.running };
    if (c.running && !room.result) out[c.running] = Math.max(0, c[c.running] - (Date.now() - c.since));
    return out;
};

const broadcast = (room) => {
    const players = { w: !!room.players.w, b: !!room.players.b };
    for (const color of ["w", "b"]) {
        const conn = room.players[color];
        if (!conn) continue;
        conn.send({ type: "state", color, start: E.START, moves: room.moves, times: room.times, turnElapsed: Date.now() - room.turnSince,
            clock: clockNow(room), players, result: room.result, drawOffer: room.drawOffer });
    }
};

const finish = (room, result, reason) => {
    if (room.result) return;
    if (room.clock && room.clock.running) {
        const c = room.clock;
        c[c.running] = Math.max(0, c[c.running] - (Date.now() - c.since));
        c.running = null;
    }
    room.result = { result, reason };
    console.log(`[Xadrez ${room.code}] Fim: ${result} (${reason})`);
};

const playMove = (room, color, uci) => {
    if (room.result || !room.players.w || !room.players.b) return "A partida não está em andamento.";
    if (room.st.turn !== color) return "Não é a sua vez.";
    const m = E.parseMove(room.st, uci);
    if (!m) return "Lance inválido.";
    const c = room.clock;
    if (c) {
        if (c.running === color) c[color] = Math.max(0, c[color] - (Date.now() - c.since));
        if (room.moves.length) c[color] += c.inc;
        c.running = E.other(color);
        c.since = Date.now();
    }
    room.st = E.makeMove(room.st, m);
    room.moves.push(E.uciOf(m));
    room.times.push(Date.now() - room.turnSince);
    room.turnSince = Date.now();
    room.keys.push(E.posKey(room.st));
    room.drawOffer = null;
    const s = E.status(room.st, room.keys);
    if (s.over) finish(room, s.result, s.reason);
    return null;
};

// Relógio: confere quem deixou o tempo acabar.
setInterval(() => {
    rooms.forEach((room) => {
        const c = room.clock;
        if (!c || !c.running || room.result) return;
        if (c[c.running] - (Date.now() - c.since) > 0) return;
        const loser = c.running, winner = E.other(loser);
        const pieces = room.st.board.filter((p) => p && E.colorOf(p) === winner && p.toLowerCase() !== "k");
        const cantMate = !pieces.length || (pieces.length === 1 && "bnBN".includes(pieces[0]));
        c[loser] = 0;
        if (cantMate) finish(room, "1/2-1/2", "tempo esgotado sem material para mate");
        else finish(room, winner === "w" ? "1-0" : "0-1", `tempo esgotado das ${loser === "w" ? "brancas" : "pretas"}`);
        broadcast(room);
    });
}, 250).unref?.();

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
    if (!room.moves.length && room.players.w && room.players.b) room.turnSince = Date.now(); // a 1ª vez conta quando os dois chegam
    conn.send({ type: "welcome", code: room.code, color, ips: localAddresses(), port });
    console.log(`[Xadrez ${room.code}] ${color === "w" ? "Brancas" : "Pretas"} conectadas: ${conn.address}`);
    broadcast(room);
};

const leave = (conn) => {
    const room = conn.room;
    if (!room || room.players[conn.color] !== conn) return;
    room.players[conn.color] = null;
    console.log(`[Xadrez ${room.code}] ${conn.color === "w" ? "Brancas" : "Pretas"} desconectadas.`);
    if (!room.players.w && !room.players.b) {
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
                const r = { code: newCode(), players: { w: null, b: null }, clockSetting: parseClock(msg.clock) };
                resetGame(r);
                rooms.set(r.code, r);
                const color = msg.color === "b" ? "b" : msg.color === "w" ? "w" : (crypto.randomInt(2) ? "w" : "b");
                seat(conn, r, color, port);
            } else if (msg.type === "join" && !room) {
                const code = String(msg.code || "").trim().toUpperCase();
                const r = rooms.get(code);
                if (!r) { conn.send({ type: "error", message: `Não existe partida com o código ${code || "(vazio)"}.` }); return; }
                const color = reclaim(r, ["w", "b"], conn.cid) || (!r.players.w ? "w" : !r.players.b ? "b" : null);
                if (!color) { conn.send({ type: "error", message: "Essa partida já tem os dois jogadores." }); return; }
                seat(conn, r, color, port);
            } else if (!room) {
                // sem sala: ignora
            } else if (msg.type === "move") {
                const err = playMove(room, conn.color, String(msg.uci || ""));
                if (err) conn.send({ type: "error", message: err });
                broadcast(room);
            } else if (msg.type === "resign" && !room.result && room.moves.length >= 0) {
                finish(room, conn.color === "w" ? "0-1" : "1-0", `desistência das ${conn.color === "w" ? "brancas" : "pretas"}`);
                broadcast(room);
            } else if (msg.type === "draw" && !room.result) {
                if (room.drawOffer && room.drawOffer !== conn.color) finish(room, "1/2-1/2", "acordo entre os jogadores");
                else room.drawOffer = conn.color;
                broadcast(room);
            } else if (msg.type === "rematch" && room.result) {
                room.rematch.add(conn.color);
                if (room.rematch.size === 2) {
                    // Revanche: cores trocadas.
                    const { w, b } = room.players;
                    room.players = { w: b, b: w };
                    if (room.players.w) room.players.w.color = "w";
                    if (room.players.b) room.players.b.color = "b";
                    resetGame(room);
                    ["w", "b"].forEach((c) => room.players[c]?.send({ type: "welcome", code: room.code, color: c, ips: localAddresses(), port }));
                }
                broadcast(room);
            }
        }, leave);
    });
};
