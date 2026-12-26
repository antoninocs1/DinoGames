/* =====================================================================
   Corrida dos Dados — desenho da pista, das casas e dos carrinhos (SVG)
   ---------------------------------------------------------------------
   Cada pista é um polígono de cantos arredondados. A linha do meio vira uma
   lista de pontos medida pelo comprimento, então "casa 7,5" é um lugar exato
   e os carros andam por ela em qualquer formato, deitado ou em pé (celular).
   ===================================================================== */
(() => {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const CELLS = window.CorridaEngine.CELLS;
    const HALF = 46;        // meia largura do asfalto
    const MARGIN = 80;      // da borda do desenho até a linha do meio

    const SIZES = { deitada: [1000, 560], empe: [640, 760] };
    // Cantos de 0 a 1 dentro da margem, no sentido da corrida; center = onde ficam os dados.
    const SHAPES = {
        oval: {
            radius: 999,
            deitada: { points: [[0, 1], [1, 1], [1, 0], [0, 0]], center: [0.5, 0.5] },
            empe: { points: [[0, 1], [1, 1], [1, 0], [0, 0]], center: [0.5, 0.5] },
        },
        cotovelo: {
            radius: 105,
            deitada: { points: [[0, 1], [1, 1], [1, 0.4], [0.58, 0.4], [0.58, 0], [0, 0]], center: [0.29, 0.5] },
            empe: { points: [[0, 1], [1, 1], [1, 0.33], [0.56, 0.33], [0.56, 0], [0, 0]], center: [0.5, 0.67] },
        },
        vulcao: {
            radius: 125,
            deitada: { points: [[0, 1], [1, 1], [0.76, 0], [0.24, 0]], center: [0.5, 0.53] },
            empe: { points: [[0, 1], [1, 1], [0.86, 0], [0.14, 0]], center: [0.5, 0.54] },
        },
    };

    const CELL_INFO = {
        turbo: { icon: "🚀", color: "#22c55e", name: "Turbo", text: "avança 2 casas" },
        oleo: { icon: "🛢️", color: "#a16207", name: "Óleo", text: "derrapa e volta 2 casas" },
        box: { icon: "🔧", color: "#8b5cf6", name: "Box", text: "fica uma vez sem jogar" },
        bandeira: { icon: "🚩", color: "#ef4444", name: "Bandeira", text: "retorna para o início da volta" },
        estrela: { icon: "⭐", color: "#eab308", name: "Estrela", text: "joga de novo" },
        surpresa: { icon: "❓", color: "#0ea5e9", name: "Surpresa", text: "turbo, óleo, box ou estrela, no sorteio" },
    };

    const make = (tag, attrs = {}, text) => {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        if (text !== undefined) el.textContent = text;
        return el;
    };

    /** Linha do meio: polígono com os cantos trocados por arcos, em passos curtos. */
    const centerLine = (corners, radius) => {
        const n = corners.length;
        const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
        const out = [];
        for (let i = 0; i < n; i++) {
            const p = corners[i], prev = corners[(i + n - 1) % n], next = corners[(i + 1) % n];
            const la = len(prev, p), lb = len(p, next);
            const u = [(p[0] - prev[0]) / la, (p[1] - prev[1]) / la];
            const v = [(next[0] - p[0]) / lb, (next[1] - p[1]) / lb];
            const cross = u[0] * v[1] - u[1] * v[0];
            const turn = Math.atan2(cross, u[0] * v[0] + u[1] * v[1]);
            const k = Math.tan(Math.abs(turn) / 2);
            const cut = Math.min(radius * k, la / 2, lb / 2);
            const r = cut / k, side = Math.sign(turn);
            const start = [p[0] - u[0] * cut, p[1] - u[1] * cut];
            const c = [start[0] - u[1] * r * side, start[1] + u[0] * r * side];
            const a0 = Math.atan2(start[1] - c[1], start[0] - c[0]);
            const steps = Math.max(6, Math.ceil(Math.abs(turn) * r / 5));
            for (let s = 0; s <= steps; s++) {
                const a = a0 + turn * s / steps;
                out.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
            }
        }
        return out;
    };

    /** Pista pronta para medir: at(casa, lado) dá o ponto e o ângulo. */
    const makeTrack = (shapeName, portrait) => {
        const view = portrait ? "empe" : "deitada";
        const [W, H] = SIZES[view];
        const shape = SHAPES[shapeName] || SHAPES.oval;
        const place = ([x, y]) => [MARGIN + x * (W - MARGIN * 2), MARGIN + y * (H - MARGIN * 2)];
        const pts = centerLine(shape[view].points.map(place), shape.radius);
        const sums = [0];
        for (let i = 1; i <= pts.length; i++) {
            const a = pts[i - 1], b = pts[i % pts.length];
            sums.push(sums[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
        }
        const total = sums[pts.length];
        const raw = (s) => {
            s = ((s % total) + total) % total;
            let lo = 0, hi = pts.length;
            while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sums[m] <= s) lo = m; else hi = m; }
            const a = pts[lo], b = pts[(lo + 1) % pts.length];
            const t = (s - sums[lo]) / (sums[lo + 1] - sums[lo] || 1);
            return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        };
        // A largada fica no meio da reta de baixo.
        const [sx, sy] = place([0.5, 1]);
        let origin = 0, best = Infinity;
        for (let s = 0; s < total; s += 2) {
            const [x, y] = raw(s);
            const d = Math.hypot(x - sx, y - sy);
            if (d < best) { best = d; origin = s; }
        }
        const step = total / CELLS;
        /** cell pode ter fração; side > 0 é para dentro da pista. */
        const at = (cell, side = 0) => {
            const s = origin + cell * step;
            const [x, y] = raw(s), a = raw(s - 7), b = raw(s + 7);
            const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
            return { x: x + Math.sin(angle) * side, y: y - Math.cos(angle) * side, angle: angle * 180 / Math.PI };
        };
        const distance = (x, y) => Math.min(...pts.map((p) => Math.hypot(p[0] - x, p[1] - y)));
        return { W, H, pts, at, distance, center: place(shape[view].center).map((v, i) => v / (i ? H : W)) };
    };

    const LANES = { 2: [-19, 19], 4: [-33, -11, 11, 33] };

    /** Carrinho de corrida visto de cima, com um dino no volante; a frente aponta para a direita. */
    const makeCar = (index) => {
        const g = make("g", { class: `car c${index}` });
        const spin = make("g", { class: "car-body" });
        spin.innerHTML = `
            <ellipse class="glow" rx="36" ry="21"/>
            <g class="flame"><path d="M-27 -5 L-46 0 L-27 5 Z" fill="#fb923c"/><path d="M-27 -2.5 L-37 0 L-27 2.5 Z" fill="#fef08a"/></g>
            <g fill="#111827" stroke="#ffffffb0" stroke-width=".8">
                <rect x="-22" y="-12" width="12" height="6" rx="2"/><rect x="-22" y="6" width="12" height="6" rx="2"/>
                <rect x="9" y="-11.5" width="10" height="5" rx="2"/><rect x="9" y="6.5" width="10" height="5" rx="2"/>
            </g>
            <rect class="paint" x="-28" y="-10" width="6" height="20" rx="1.5"/>
            <rect class="paint" x="22" y="-10" width="5" height="20" rx="1.5"/>
            <path class="paint" d="M-24 -4 L-14 -8 L4 -7.5 L12 -4 L26 -2.5 L26 2.5 L12 4 L4 7.5 L-14 8 L-24 4 Z"/>
            <path d="M8 -2 L25 -1 L25 1 L8 2 Z" fill="#ffffff90"/>
            <ellipse cx="0" rx="7.5" ry="5.2" fill="#111827"/>
            <circle cx="-1" r="4.6" fill="#34cca3"/><rect x="1" y="-2.8" width="5.5" height="5.6" rx="2.4" fill="#34cca3"/>
            <circle cx="0.8" cy="-2.6" r="1.1" fill="#0b0b24"/><circle cx="0.8" cy="2.6" r="1.1" fill="#0b0b24"/>
            <path d="M-6 0 L-3 -1.8 L-3 1.8 Z" fill="#f5b021"/>
            <text class="car-number" x="-14" y=".5">${index + 1}</text>`;
        g.append(spin);
        return g;
    };

    /** Monta o SVG. Devolve o que o jogo precisa para mexer nos carros e marcar casas. */
    const build = (svg, { shape, portrait, cells, cars }) => {
        const track = makeTrack(shape, portrait);
        const { W, H, at } = track;
        svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
        svg.replaceChildren();

        // Gramado (ou areia) em faixas
        svg.append(make("rect", { class: "ground", width: W, height: H }));
        for (let y = 0; y < H; y += 80) svg.append(make("rect", { class: "stripe", y, width: W, height: 40 }));

        // Árvores/cactos onde sobra espaço, sempre nos mesmos lugares
        const [cx, cy] = [track.center[0] * W, track.center[1] * H];
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const scenery = make("g", { class: "scenery" });
        for (let y = 26; y < H; y += 46) {
            for (let x = 26; x < W; x += 46) {
                const px = x + rnd() * 16 - 8, py = y + rnd() * 16 - 8, keep = rnd() < 0.62, size = 11 + rnd() * 7;
                if (!keep || px < 16 || py < 16 || px > W - 16 || py > H - 16 || track.distance(px, py) < HALF + 56) continue;
                if (Math.abs(px - cx) < 205 && Math.abs(py - cy) < 165) continue;
                scenery.append(make("circle", { class: "shade", cx: px + 4, cy: py + 5, r: size }),
                    make("circle", { class: "tree", cx: px, cy: py, r: size }),
                    make("circle", { class: "tree-top", cx: px - size * 0.25, cy: py - size * 0.3, r: size * 0.55 }));
            }
        }
        svg.append(scenery);

        // Zebra vermelha e branca + asfalto
        const d = `M${track.pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}Z`;
        svg.append(make("path", { class: "curb", d, "stroke-width": HALF * 2 + 16 }),
            make("path", { class: "curb red", d, "stroke-width": HALF * 2 + 16 }),
            make("path", { class: "asphalt", d, "stroke-width": HALF * 2 }));

        /** Contorno de uma casa, acompanhando a curva. */
        const cellPath = (i, w = HALF) => {
            const out = [], back = [];
            for (let k = 0; k <= 8; k++) {
                const c = i - 0.5 + k / 8;
                const a = at(c, w), b = at(c, -w);
                out.push(`${a.x.toFixed(1)} ${a.y.toFixed(1)}`);
                back.unshift(`${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
            }
            return `M${out.concat(back).join("L")}Z`;
        };

        // Largada quadriculada
        const COLS = 4, ROWS = 6;
        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r < ROWS; r++) {
                const corner = (dc, dr) => { const p = at((c + dc) / COLS - 0.5, ((r + dr) / ROWS * 2 - 1) * HALF); return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`; };
                svg.append(make("path", {
                    class: (c + r) % 2 ? "check dark" : "check",
                    d: `M${corner(0, 0)}L${corner(1, 0)}L${corner(1, 1)}L${corner(0, 1)}Z`,
                }));
            }
        }

        const cellEls = [];
        for (let i = 0; i < CELLS; i++) {
            const info = CELL_INFO[cells[i]];
            const g = make("g", { class: `cell${info ? " special" : ""}` });
            const area = make("path", { class: "cell-area", d: cellPath(i) });
            if (info) area.style.fill = info.color;
            g.append(area);
            if (info) {
                // Selo do lado de fora: em cima da pista, o desenho se misturava com os carrinhos.
                const p = at(i, -(HALF + 15));
                g.append(make("title", {}, `Casa ${i} — ${info.name}: ${info.text}`));
                const badge = make("circle", { class: "cell-badge", cx: p.x, cy: p.y, r: 18 });
                badge.style.stroke = info.color;
                g.append(badge, make("text", { class: "cell-icon", x: p.x, y: p.y + 1.5 }, info.icon));
            }
            const n = at(i, HALF + 23);
            g.append(make("text", { class: "cell-number", x: n.x, y: n.y }, i === 0 ? "🏁" : i));
            const a = at(i + 0.5, HALF), b = at(i + 0.5, -HALF);
            g.append(make("line", { class: "divider", x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
            svg.append(g);
            cellEls.push(g);
        }
        const target = make("path", { class: "target", d: "" });
        svg.append(target);

        const lanes = LANES[cars];
        const carEls = lanes.map((_, i) => makeCar(i));
        svg.append(...carEls);

        return {
            track, cellEls, carEls,
            /** Põe o carro numa posição (com fração); spin = giro da derrapagem, em graus. */
            setCar(i, pos, spin = 0) {
                const p = at(pos, lanes[i]);
                carEls[i].setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${(p.angle + spin).toFixed(2)}) scale(.9)`);
            },
            setTarget(cell, color) {
                target.setAttribute("d", cell === null ? "" : cellPath(cell, HALF - 3));
                if (color) target.style.stroke = color;
            },
        };
    };

    window.CorridaTrack = { build, CELL_INFO };
})();
