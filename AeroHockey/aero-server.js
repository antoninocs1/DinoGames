"use strict";

// =====================================================================
// AeroHockey — servidor online (WebSocket em /aero-ws, sem dependências).
// Usa a mesma conexão WebSocket do Labirinto do Ratinho (Maze/maze-server.js).
// O servidor é a autoridade do disco: roda a física (aero-core.js, a mesma da
// tela) a 60 quadros por segundo, conta os gols e decide o vencedor. Cada
// jogador move o próprio rebatedor na tela dele e manda a posição; aqui o
// rebatedor persegue essa posição com a mesma velocidade da mão (HAND_SPEED).
//
// Jogador 0 = vermelho (esquerda, quem cria), jogador 1 = azul (direita).
// Cliente -> servidor (JSON):
//   { type: "create", goal: 7, speed: 1, paddle: 40 }  cria uma sala (opções de quem cria)
//   { type: "join", code: "ABCD" }                     entra numa sala (lugar livre)
//   { type: "pad", x, y, boost }                       posição desejada do seu rebatedor
//   { type: "rematch" }                                pede revanche (as duas pessoas)
// Servidor -> cliente:
//   { type: "welcome", code, index, cfg, ips, port }
//   { type: "state", phase, timer, score, puck, pads, players, goalBy, sink, round, winner, rematch, ev }
//   { type: "error", message }
// =====================================================================

const crypto = require("crypto");
const A = require("./aero-core.js");
const { Connection, localAddresses } = require("../Maze/maze-server");

const { C } = A;
const PATH = "/aero-ws";
const SIM_HZ = 60;
const NET_EVERY = 2;                  // envia o estado a cada 2 quadros (30 por segundo)
const START_TIME = 3;                 // contagem antes de começar (s)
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
const pick = (v, list, def) => (list.includes(Number(v)) ? Number(v) : def);
const r1 = (n) => Math.round(n * 10) / 10;

const createRoom = (msg) => {
    const room = {
        code: newCode(),
        cfg: { goal: pick(msg.goal, [0, 5, 7, 10], 7), speed: pick(msg.speed, [0.8, 1, 1.2], 1), paddle: pick(msg.paddle, [40, 50, 62], 40) },
        players: [null, null], input: [null, null],
        puck: A.newPuck(), pads: [A.newPad(true), A.newPad(false)],
        score: [0, 0], phase: "wait", timer: 0, goalBy: -1, sinkOn: false, sinkT: 0, round: 0, winner: -1,
        rematch: new Set(), events: [], tick: 0, started: false,
    };
    A.serve(room.puck, room.pads, room.cfg.paddle);
    rooms.set(room.code, room);
    return room;
};

/** Começa (ou recomeça) com a contagem; newMatch zera o placar. */
const kickoff = (room, newMatch) => {
    if (newMatch) { room.score = [0, 0]; room.winner = -1; room.rematch.clear(); }
    A.serve(room.puck, room.pads, room.cfg.paddle, newMatch ? crypto.randomInt(2) : -1);
    room.input = [null, null];
    room.sinkOn = false;
    room.phase = "start";
    room.timer = START_TIME;
    room.round++;
    room.started = true;
};

const scored = (room, i) => {
    A.goalKick(room.puck, i);
    room.sinkOn = true; room.sinkT = 0;
    room.score[i]++;
    room.goalBy = i;
    room.events.push({ goal: i });
    if (room.cfg.goal && room.score[i] >= room.cfg.goal) {
        room.sinkOn = false;
        room.phase = "over";
        room.winner = i;
        console.log(`[AeroHockey ${room.code}] Fim: ${room.score[0]} × ${room.score[1]}`);
        return;
    }
    room.phase = "goal";
    room.timer = 1.1 + C.GOAL_ANIM;
};

const update = (room, dt) => {
    const r = room.cfg.paddle;
    if (room.phase === "start") {
        room.timer -= dt;
        if (room.timer <= 0) room.phase = "play";
    } else if (room.phase === "play") {
        room.pads.forEach((pd, i) => {
            const inp = room.input[i];
            if (inp) { A.chase(pd, inp.x, inp.y, C.HAND_SPEED, dt, r); pd.boost = inp.boost; } else { pd.v.x = pd.v.y = 0; pd.boost = false; }
        });
        const ev = A.stepPuck(room.puck, room.pads, r, C.PUCK_MAX_SPEED * room.cfg.speed, dt * room.cfg.speed);
        if (ev.hit > 0) room.events.push({ hit: r1(ev.hit) });
        else if (ev.wall) room.events.push({ wall: 1 });
        if (ev.scorer >= 0) scored(room, ev.scorer);
    } else if (room.phase === "goal") {
        room.timer -= dt;
        if (room.timer <= 0) {
            room.sinkOn = false;
            A.serve(room.puck, room.pads, r, room.goalBy === 0 ? 1 : 0);
            room.input = [null, null];
            room.round++;
            room.phase = "play";
        }
    }
    if (room.sinkOn && room.sinkT < C.GOAL_ANIM) {
        room.sinkT += dt;
        A.sinkStep(room.puck, room.goalBy, dt);
    }
};

const broadcast = (room) => {
    const { puck, pads } = room;
    const msg = {
        type: "state", phase: room.phase, timer: r1(room.timer), score: room.score,
        puck: { x: r1(puck.p.x), y: r1(puck.p.y), vx: r1(puck.v.x), vy: r1(puck.v.y) },
        pads: pads.map((pd) => ({ x: r1(pd.p.x), y: r1(pd.p.y), b: pd.boost ? 1 : 0 })),
        players: room.players.map(Boolean), goalBy: room.goalBy, sink: room.sinkOn ? r1(room.sinkT * 100) / 100 : -1,
        round: room.round, winner: room.winner, rematch: [...room.rematch], ev: room.events,
    };
    room.events = [];
    room.players.forEach((c) => c?.send(msg));
};

// Um relógio só para todas as salas.
let last = Date.now();
setInterval(() => {
    const now = Date.now();
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    rooms.forEach((room) => {
        if (!room.players[0] && !room.players[1]) return;
        update(room, dt);
        if (++room.tick % NET_EVERY === 0) broadcast(room);
    });
}, 1000 / SIM_HZ).unref?.();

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

const seat = (conn, room, index, port) => {
    conn.room = room;
    conn.index = index;
    room.players[index] = conn;
    clearTimeout(room.emptyTimer);
    conn.send({ type: "welcome", code: room.code, index, cfg: room.cfg, ips: localAddresses(), port });
    console.log(`[AeroHockey ${room.code}] Jogador ${index + 1} conectado: ${conn.address}`);
    if (room.players[0] && room.players[1] && room.phase === "wait") kickoff(room, !room.started);
};

const leave = (conn) => {
    const room = conn.room;
    if (!room || room.players[conn.index] !== conn) return;
    room.players[conn.index] = null;
    room.input[conn.index] = null;
    console.log(`[AeroHockey ${room.code}] Jogador ${conn.index + 1} desconectado.`);
    if (room.phase !== "over") room.phase = "wait"; // pausa até alguém voltar com o código
    room.rematch.delete(conn.index);
    if (!room.players[0] && !room.players[1]) {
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
                seat(conn, createRoom(msg), 0, port);
            } else if (msg.type === "join" && !room) {
                const code = String(msg.code || "").trim().toUpperCase();
                const r = rooms.get(code);
                if (!r) { conn.send({ type: "error", message: `Não existe partida com o código ${code || "(vazio)"}.` }); return; }
                const mine = reclaim(r, [0, 1], conn.cid);
                const index = mine !== null ? mine : !r.players[0] ? 0 : !r.players[1] ? 1 : -1;
                if (index < 0) { conn.send({ type: "error", message: "Essa partida já tem os dois jogadores." }); return; }
                seat(conn, r, index, port);
            } else if (!room) {
                // sem sala: ignora
            } else if (msg.type === "pad") {
                const x = Number(msg.x), y = Number(msg.y);
                if (Number.isFinite(x) && Number.isFinite(y)) room.input[conn.index] = { x, y, boost: !!msg.boost };
            } else if (msg.type === "rematch" && room.phase === "over") {
                room.rematch.add(conn.index);
                if (room.rematch.size === 2) kickoff(room, true);
                broadcast(room);
            }
        }, leave);
    });
};
