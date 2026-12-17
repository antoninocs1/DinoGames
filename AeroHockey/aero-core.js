/* =====================================================================
   AeroHockey — física da mesa (compartilhada pela tela e pelo servidor)
   ---------------------------------------------------------------------
   Medidas e física do original (AeroHockeyGame.java):
     mundo 1280 × 720, quadra com margem de 60, gol de 200 no meio de cada
     lateral, disco de raio 16, rebatedor a 720/s, disco até 1500/s,
     atrito 0,55 por segundo, choque elástico (1,0), velocidade mínima de
     saída 90 e "bater forte" × 1,9.
   Funciona no navegador (window.AeroCore) e no Node.js (require), usado
   pelo aero-server.js nas partidas online.
   ===================================================================== */
(function (root) {
    "use strict";

    const WORLD_W = 1280, WORLD_H = 720;
    const C = {
        WORLD_W, WORLD_H,
        FIELD_LEFT: 60, FIELD_RIGHT: WORLD_W - 60, FIELD_TOP: 60, FIELD_BOTTOM: WORLD_H - 60, // y para baixo
        GOAL_HALF: 100, GOAL_TOP: WORLD_H / 2 - 100, GOAL_BOTTOM: WORLD_H / 2 + 100,
        PUCK_RADIUS: 16,
        PADDLE_SPEED: 720, PUCK_MAX_SPEED: 1500, PUCK_FRICTION: 0.55, RESTITUTION: 1.0,
        MIN_EXIT_SPEED: 90, BOOST_FACTOR: 1.9,
        HAND_SPEED: 2600,  // mouse/dedo: o rebatedor persegue a mão até esta velocidade (não atravessa o disco)
        SUBSTEPS: 4,       // passos de física por quadro (disco rápido não atravessa o rebatedor)
        GOAL_ANIM: 0.45,   // segundos até o disco sumir no gol
    };

    const v2 = (x = 0, y = 0) => ({ x, y });
    const newPuck = () => ({ p: v2(), v: v2(), trail: [] });
    const newPad = (left) => ({ p: v2(), v: v2(), boost: false, left, target: v2() });

    /** Disco no centro (ou, depois de um gol, no lado de quem sofreu); rebatedores na frente do gol. */
    function serve(puck, pads, r, serveTo = -1) {
        puck.p.x = serveTo === 0 ? WORLD_W / 2 - 160 : serveTo === 1 ? WORLD_W / 2 + 160 : WORLD_W / 2;
        puck.p.y = WORLD_H / 2;
        puck.v.x = puck.v.y = 0;
        puck.trail.length = 0;
        pads[0].p.x = C.FIELD_LEFT + r + 80; pads[0].p.y = WORLD_H / 2;
        pads[1].p.x = C.FIELD_RIGHT - r - 80; pads[1].p.y = WORLD_H / 2;
        pads.forEach((pd) => { pd.v.x = pd.v.y = 0; pd.target.x = pd.p.x; pd.target.y = pd.p.y; });
    }

    /** O rebatedor fica na sua metade da mesa. */
    function clampPad(pd, r) {
        const minX = pd.left ? C.FIELD_LEFT + r : WORLD_W / 2 + r;
        const maxX = pd.left ? WORLD_W / 2 - r : C.FIELD_RIGHT - r;
        pd.p.x = Math.min(maxX, Math.max(minX, pd.p.x));
        pd.p.y = Math.min(C.FIELD_BOTTOM - r, Math.max(C.FIELD_TOP + r, pd.p.y));
    }

    /** Vai até o alvo com velocidade máxima maxSpeed; guarda a velocidade (usada no choque). */
    function chase(pd, tx, ty, maxSpeed, dt, r) {
        const dx = tx - pd.p.x, dy = ty - pd.p.y, d = Math.hypot(dx, dy);
        const step = Math.min(d, maxSpeed * dt);
        const ox = pd.p.x, oy = pd.p.y;
        if (d > 0.01) { pd.p.x += (dx / d) * step; pd.p.y += (dy / d) * step; }
        clampPad(pd, r);
        pd.v.x = (pd.p.x - ox) / dt; pd.v.y = (pd.p.y - oy) / dt;
    }

    /** Choque disco × rebatedor. Devolve a força da batida (0 se não bateu). */
    function collidePaddle(puck, pd, r, maxV) {
        let nx = puck.p.x - pd.p.x, ny = puck.p.y - pd.p.y;
        let dist = Math.hypot(nx, ny);
        const minDist = r + C.PUCK_RADIUS;
        if (dist >= minDist) return 0;
        if (dist < 0.0001) { nx = 1; ny = 0; dist = 1; }
        nx /= dist; ny /= dist;                     // normal do rebatedor para o disco
        puck.p.x = pd.p.x + nx * minDist;           // separa (sem "afundar")
        puck.p.y = pd.p.y + ny * minDist;
        let impulse = 0;
        const vn = (puck.v.x - pd.v.x) * nx + (puck.v.y - pd.v.y) * ny;
        if (vn < 0) {                                // disco se aproximando
            impulse = -(1 + C.RESTITUTION) * vn;
            if (pd.boost) impulse *= C.BOOST_FACTOR;
            puck.v.x += nx * impulse; puck.v.y += ny * impulse;
            const exit = puck.v.x * nx + puck.v.y * ny;
            if (exit < C.MIN_EXIT_SPEED) { puck.v.x += nx * (C.MIN_EXIT_SPEED - exit); puck.v.y += ny * (C.MIN_EXIT_SPEED - exit); }
        }
        const sp = Math.hypot(puck.v.x, puck.v.y);
        if (sp > maxV) { puck.v.x *= maxV / sp; puck.v.y *= maxV / sp; }
        return impulse;
    }

    /** Paredes (sempre rebatem) e gols (só na abertura do meio da lateral). */
    function wallsAndGoals(puck) {
        const R = C.PUCK_RADIUS;
        let bounced = false;
        if (puck.p.y - R < C.FIELD_TOP) { puck.p.y = C.FIELD_TOP + R; puck.v.y = -puck.v.y * C.RESTITUTION; bounced = true; }
        if (puck.p.y + R > C.FIELD_BOTTOM) { puck.p.y = C.FIELD_BOTTOM - R; puck.v.y = -puck.v.y * C.RESTITUTION; bounced = true; }
        if (puck.p.y > C.GOAL_TOP && puck.p.y < C.GOAL_BOTTOM) {
            if (puck.p.x < C.FIELD_LEFT) return { scorer: 1, bounced };   // gol do Jogador 2
            if (puck.p.x > C.FIELD_RIGHT) return { scorer: 0, bounced };  // gol do Jogador 1
        } else {
            if (puck.p.x - R < C.FIELD_LEFT) { puck.p.x = C.FIELD_LEFT + R; puck.v.x = -puck.v.x * C.RESTITUTION; bounced = true; }
            if (puck.p.x + R > C.FIELD_RIGHT) { puck.p.x = C.FIELD_RIGHT - R; puck.v.x = -puck.v.x * C.RESTITUTION; bounced = true; }
        }
        return { scorer: -1, bounced };
    }

    /**
     * Avança o disco dt segundos (em passos menores). pads pode ser [] (só paredes).
     * Devolve { scorer: jogador que marcou ou −1, hit: maior força de batida, wall: bateu forte na parede }.
     */
    function stepPuck(puck, pads, r, maxV, dt) {
        const h = dt / C.SUBSTEPS;
        const ev = { scorer: -1, hit: 0, wall: false };
        for (let s = 0; s < C.SUBSTEPS; s++) {
            puck.p.x += puck.v.x * h; puck.p.y += puck.v.y * h;
            // Atrito (decaimento suave, como no original)
            const sp = Math.hypot(puck.v.x, puck.v.y);
            if (sp > 0) {
                const ns = Math.max(0, sp - C.PUCK_FRICTION * sp * h);
                if (ns > 0) { puck.v.x *= ns / sp; puck.v.y *= ns / sp; } else { puck.v.x = puck.v.y = 0; }
            }
            for (const pd of pads) ev.hit = Math.max(ev.hit, collidePaddle(puck, pd, r, maxV));
            const w = wallsAndGoals(puck);
            if (w.bounced && Math.hypot(puck.v.x, puck.v.y) > 120) ev.wall = true;
            if (w.scorer >= 0) { ev.scorer = w.scorer; return ev; }
        }
        return ev;
    }

    /** Gol: o disco continua até o fundo do gol, pelo menos numa velocidade que dá para ver. */
    function goalKick(puck, scorer) {
        const dir = scorer === 0 ? 1 : -1;
        puck.v.x = dir * Math.min(900, Math.max(380, Math.abs(puck.v.x)));
        puck.v.y *= 0.4;
    }

    /** Disco entrando no gol: vai até o fundo da abertura, sem sair da faixa do gol. */
    function sinkStep(puck, scorer, dt) {
        const back = scorer === 0 ? C.FIELD_RIGHT + 24 : C.FIELD_LEFT - 24;
        puck.p.x += puck.v.x * dt;
        if (scorer === 0 ? puck.p.x > back : puck.p.x < back) puck.p.x = back;
        puck.p.y = Math.min(C.GOAL_BOTTOM - C.PUCK_RADIUS, Math.max(C.GOAL_TOP + C.PUCK_RADIUS, puck.p.y + puck.v.y * dt));
        puck.trail.length = 0;
    }

    const api = { C, newPuck, newPad, serve, clampPad, chase, collidePaddle, wallsAndGoals, stepPuck, goalKick, sinkStep };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.AeroCore = api;
})(typeof self !== "undefined" ? self : this);
