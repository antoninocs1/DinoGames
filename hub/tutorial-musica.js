/* =====================================================================
   DinoGames — Tutorial de Música: desenha os exemplos (pauta e teclado)
   e toca cada um, acendendo as notas (Web Audio, sem arquivos).
   ---------------------------------------------------------------------
   Exemplo de pauta no HTML:
     <figure class="mus-ex" data-notas="4C/4 4E/4 | 4G/2 ||" data-compasso="4/4"></figure>
   Notas separadas por espaço:
     4C/4    oitava + letra + figura (1 semibreve, 2 mínima, 4 semínima, 8 colcheia, 16 semicolcheia)
     4F#/8   sustenido (#), bemol (b), bequadro (=) depois da letra
     4E/4.   ponto de aumento ("." ou "..")       4G/2~  ligadura com a nota seguinte
     4C+4E+4G/1  acorde (a figura vem na última)   r/4  pausa      |  barra     ||  barra final
   Atributos: data-clave (sol | fa | piano), data-me (mão esquerda, com clave piano),
     data-compasso ("3/4"), data-tom (nº de ♯, negativo = ♭), data-bpm, data-cor (cabeças coloridas),
     data-nomes (nome embaixo de cada nota), data-rotulos (texto embaixo de cada nota, "_" = nada),
     data-dedos (número em cima de cada nota, "_" = nada), data-legenda.
   Teclado: <figure class="mus-teclado" data-faixa="3C-5B" data-marcar="4C 4E 4G"></figure>
   ===================================================================== */
(() => {
    "use strict";

    const LETTERS = "CDEFGAB";
    const NAMES = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"];
    const SEMI = [0, 2, 4, 5, 7, 9, 11];
    const COLORS = ["#e53935", "#fb8c00", "#fdd835", "#43a047", "#29b6f6", "#3949ab", "#8e24aa"];
    const SHARPS = [3, 0, 4, 1, 5, 2, 6];   // Fá Dó Sol Ré Lá Mi Si (índice da letra)
    const FLATS = [6, 2, 5, 1, 4, 0, 3];    // Si Mi Lá Ré Sol Dó Fá
    const INK = "currentColor";

    const SP = 10;               // distância entre as linhas
    const K = SP / 12;           // escala dos desenhos copiados do pentagrama do Siga o Dino (feitos com 12)
    const f = (n) => +n.toFixed(2);

    // ---------------------------------------------------------------
    // Leitura da notação
    // ---------------------------------------------------------------
    const NOTE_RE = /^(\d)?([A-G])(##|bb|#|b|=)?$/;
    const parseVoice = (text) => {
        const events = [], bars = [];
        let t = 0, final = false;
        (text || "").trim().split(/\s+/).filter(Boolean).forEach((tok) => {
            if (tok === "|") { bars.push(t); return; }
            if (tok === "||") { bars.push(t); final = true; return; }
            const m = tok.match(/^(.*)\/(\d+)(\.{0,2})(~?)$/);
            if (!m) return;
            const [, body, durS, dots, tie] = m;
            let dur = 4 / Number(durS);               // em semínimas
            if (dots === ".") dur *= 1.5;
            if (dots === "..") dur *= 1.75;
            const ev = { t, dur, fig: Number(durS), dots: dots.length, tie: !!tie, notes: [], rest: body === "r" };
            if (!ev.rest) {
                body.split("+").forEach((part) => {
                    const n = part.match(NOTE_RE);
                    if (!n) return;
                    const oct = n[1] ? Number(n[1]) : 4;
                    const li = LETTERS.indexOf(n[2]);
                    ev.notes.push({ oct, li, d: oct * 7 + li, acc: n[3] || "" });
                });
            }
            events.push(ev);
            t += dur;
        });
        return { events, bars, end: t, final };
    };

    /** Altura (MIDI) da nota, seguindo a armadura e os acidentes já escritos no compasso. */
    const midiOf = (note, key, barAcc) => {
        let acc = 0;
        const id = `${note.oct}${note.li}`;
        if (note.acc) {
            acc = { "#": 1, "##": 2, b: -1, bb: -2, "=": 0 }[note.acc];
            barAcc[id] = acc;
        } else if (id in barAcc) acc = barAcc[id];
        else if (key > 0 && SHARPS.slice(0, key).includes(note.li)) acc = 1;
        else if (key < 0 && FLATS.slice(0, -key).includes(note.li)) acc = -1;
        return 12 * (note.oct + 1) + SEMI[note.li] + acc;
    };

    // ---------------------------------------------------------------
    // Desenhos (claves e acidentes iguais aos do Siga o Dino)
    // ---------------------------------------------------------------
    const sharpSvg = (x, y) => {
        const bar = (cy) => `M-5 ${cy + 1.4}L5 ${cy - 1.4}L5 ${cy + 1.4}L-5 ${cy + 4.2}Z`;
        return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(0.78 * K)})"><path d="M-2.3 -10.5V13M2.3 -13V10.5" fill="none" stroke="${INK}" stroke-width="1.3"/><path d="${bar(-6.2)}${bar(3.4)}" fill="${INK}"/></g>`;
    };
    const flatSvg = (x, y) => `<g transform="translate(${f(x)} ${f(y)}) scale(${f(0.78 * K)})"><path d="M-4 -19V5.2" fill="none" stroke="${INK}" stroke-width="1.3"/><path d="M-4.6 5.4C1 2.6 4.6 -0.4 4.2 -3.4C3.8 -6.4 -0.4 -6.6 -4 -3.2V-1.2C-1 -4.2 1.9 -4.4 2 -2.6C2.1 -0.6 -0.6 1.8 -4 3.6Z" fill="${INK}"/></g>`;
    const naturalSvg = (x, y) => `<g transform="translate(${f(x)} ${f(y)}) scale(${f(0.78 * K)})"><path d="M-3 -12V5M3 -5V12" fill="none" stroke="${INK}" stroke-width="1.3"/><path d="M-3 -3.2L3 -5.8V-3L-3 -0.4ZM-3 4.4L3 1.8V4.6L-3 7.2Z" fill="${INK}"/></g>`;
    const accSvg = (acc, x, y) => {
        if (acc === "#") return sharpSvg(x, y);
        if (acc === "##") return `<text x="${f(x)}" y="${f(y + 4)}" class="mus-dsharp">𝄪</text>`;
        if (acc === "b") return flatSvg(x, y);
        if (acc === "bb") return flatSvg(x - 4, y) + flatSvg(x + 2, y);
        if (acc === "=") return naturalSvg(x, y);
        return "";
    };
    const trebleClef = (x, top) => `<g class="mus-clef" transform="translate(${f(x)} ${f(top)}) scale(${f(K)})">
        <path d="M22 38 C17.5 38 16.6 32.4 21.2 31.6 C26.4 30.8 29.6 36 27.4 40.6 C24.6 46.4 12.6 46 10.8 38.4 C9.2 31 15 24.6 21.4 18.4 C27.6 12.4 30.4 3.4 28.2 -6.4 C26.9 -12.6 21.6 -12.4 20.6 -5.6 C19.4 3 21.4 31 24.4 52.6 C25.6 61.4 20.2 64.6 15.6 61.6"/>
        <circle cx="16.8" cy="58.4" r="3.6"/></g>`;
    const bassClef = (x, top) => `<g class="mus-clef" transform="translate(${f(x + 5 * K)} ${f(top)}) scale(${f(0.88 * K)})">
        <path d="M9.6 12.4C8.4 5.2 13 1 18.6 1C25.6 1 29.4 6.4 29.4 13.4C29.4 25.4 20 34.6 6 41.6"/>
        <circle cx="9.8" cy="12" r="3.8"/><circle cx="35" cy="6.6" r="1.9"/><circle cx="35" cy="17.4" r="1.9"/></g>`;

    const flagsSvg = (sx, tip, n, up) => {
        const d = up ? 1 : -1;
        let p = "";
        for (let k = 0; k < n; k++) {
            const y = tip + d * k * 5.5;
            p += `M${f(sx)} ${f(y)}C${f(sx + 1)} ${f(y + d * 5)} ${f(sx + 8)} ${f(y + d * 6.6)} ${f(sx + 6.3)} ${f(y + d * 14)}` +
                `C${f(sx + 6.4)} ${f(y + d * 9.2)} ${f(sx + 3.4)} ${f(y + d * 7.2)} ${f(sx)} ${f(y + d * 6.2)}Z`;
        }
        return `<path d="${p}" fill="${INK}"/>`;
    };

    /** Pausa (desenho do Siga o Dino), com a 5ª linha da pauta em top. */
    const restSvg = (x, top, fig) => {
        const rect = (y, h, w = 12) => `<rect x="${f(-w / 2)}" y="${y}" width="${w}" height="${h}" fill="${INK}"/>`;
        let body;
        if (fig === 1) body = rect(12, 6);
        else if (fig === 2) body = rect(18, 6);
        else if (fig === 4) body = `<path d="M-3 9L3.5 17L-1.5 23.5L4 31.5C-2 28.5 -5 32 -0.5 38.5" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
        else {
            const n = fig >= 16 ? 2 : 1;
            const t0 = 18 - (n - 1) * 6, b0 = 36;
            const sxAt = (y) => 3 - (y - t0) * 0.28;
            body = `<line x1="${f(sxAt(t0))}" y1="${t0}" x2="${f(sxAt(b0))}" y2="${b0}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`;
            for (let k = 0; k < n; k++) {
                const y = t0 + k * 6, sx = sxAt(y);
                body += `<circle cx="${f(sx - 6)}" cy="${f(y + 1.6)}" r="2.3" fill="${INK}"/><path d="M${f(sx - 7.5)} ${f(y + 2.6)}Q${f(sx - 3)} ${f(y + 4.4)} ${f(sx)} ${f(y)}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
            }
        }
        return `<g transform="translate(${f(x)} ${f(top)}) scale(${f(K)})">${body}</g>`;
    };

    // ---------------------------------------------------------------
    // Pauta
    // ---------------------------------------------------------------
    // Geometria das claves: d = oitava*7 + letra. 1ª linha: Mi4 (d 30) na de Sol, Sol2 (d 18) na de Fá.
    const staffOf = (clef, top) => {
        const low = clef === "fa" ? 18 : 30;
        return { clef, top, low, high: low + 8, mid: low + 4, y: (d) => top + 4 * SP - (d - low) * (SP / 2) };
    };

    const tintOf = (hex) => "#" + [1, 3, 5].map((i) => {
        const c = parseInt(hex.substr(i, 2), 16);
        return Math.round(c + (255 - c) * 0.55).toString(16).padStart(2, "0");
    }).join("");

    function renderStaff(fig) {
        const ds = fig.dataset;
        const piano = ds.clave === "piano";
        const key = Number(ds.tom || 0);
        const meter = ds.compasso || "";
        const voices = [{ v: parseVoice(ds.notas), clef: piano ? "sol" : (ds.clave || "sol"), hand: "md" }];
        if (piano) voices.push({ v: parseVoice(ds.me || ""), clef: "fa", hand: "me" });
        const labels = ds.rotulos ? ds.rotulos.split(/\s+/) : null;
        const fingers = ds.dedos ? ds.dedos.split(/\s+/) : null;
        const color = ds.cor === "1";

        // Colunas: cada instante em que alguma voz começa uma nota (ou pausa).
        const times = new Set();
        const barTimes = new Set();
        voices.forEach(({ v }) => { v.events.forEach((e) => times.add(e.t)); v.bars.forEach((b) => barTimes.add(b)); });
        const cols = [...times].sort((a, b) => a - b);
        const minDurAt = (t) => Math.min(...voices.flatMap(({ v }) => v.events.filter((e) => e.t === t).map((e) => e.dur)));
        const hasAcc = (t) => voices.some(({ v }) => v.events.some((e) => e.t === t && e.notes.some((n) => n.acc)));

        // Espaço extra para notas com linhas suplementares acima ou abaixo da pauta.
        const ds_ = (vc) => vc.v.events.flatMap((e) => e.notes.map((n) => n.d));
        const above = (vc) => { const l = staffOf(vc.clef, 0).low; return Math.max(0, (Math.max(l, ...ds_(vc)) - l - 10) * SP / 2); };
        const below = (vc) => { const l = staffOf(vc.clef, 0).low; return Math.max(0, (l - 2 - Math.min(l, ...ds_(vc))) * SP / 2); };
        const top1 = 30 + above(voices[0]);
        const staves = voices.map((vc, i) => staffOf(vc.clef, i === 0 ? top1 : top1 + 4 * SP + 58 + below(voices[0]) + above(vc)));
        const keyW = Math.abs(key) * 7 + (key ? 6 : 0);
        const meterW = meter ? 22 : 0;
        let x = 40 + keyW + meterW;
        const colX = new Map();
        const barX = [];
        cols.forEach((t) => {
            if (barTimes.has(t) && t > 0) { barX.push(x - 2); x += 12; }
            if (hasAcc(t)) x += 8;
            colX.set(t, x + 8);
            x += 22 + 14 * Math.sqrt(minDurAt(t));
        });
        const endT = Math.max(...voices.map(({ v }) => v.end));
        const final = voices.some(({ v }) => v.final);
        if (barTimes.has(endT) || final) barX.push(x);
        const width = x + (final ? 6 : 2);
        const lastStaff = staves[staves.length - 1];
        const bottom = lastStaff.top + 4 * SP + 40 + below(voices[voices.length - 1]) + (labels || ds.nomes ? 16 : 0);

        let svg = "";
        // Linhas e claves
        staves.forEach((st) => {
            for (let k = 0; k < 5; k++) svg += `<line x1="0" x2="${f(width)}" y1="${st.top + k * SP}" y2="${st.top + k * SP}" class="mus-line"/>`;
            svg += st.clef === "fa" ? bassClef(4, st.top) : trebleClef(3, st.top);
            // Armadura
            const steps = key > 0 ? [10, 7, 11, 8, 5, 9, 6] : [6, 9, 5, 8, 4, 7, 3];
            const shift = st.clef === "fa" ? 14 : 0;
            for (let i = 0; i < Math.abs(key); i++) {
                const y = st.y(28 + steps[i] - shift);
                svg += (key > 0 ? sharpSvg : flatSvg)(40 + 4 + i * 7, y);
            }
            if (meter) {
                const [a, b] = meter.split("/");
                const mx = 40 + keyW + 9;
                if (b) svg += `<text class="mus-meter" x="${mx}" y="${st.top + 2 * SP - 1}">${a}</text><text class="mus-meter" x="${mx}" y="${st.top + 4 * SP - 1}">${b}</text>`;
                else svg += `<text class="mus-meter" x="${mx}" y="${st.top + 3 * SP - 1}">${a}</text>`;
            }
        });
        if (staves.length > 1) {
            svg += `<line x1="0.6" x2="0.6" y1="${staves[0].top}" y2="${lastStaff.top + 4 * SP}" class="mus-bar"/>`;
            svg += `<path d="M-6 ${staves[0].top}C-10 ${staves[0].top + 30} -1 ${staves[0].top + 40} -8 ${(staves[0].top + lastStaff.top + 4 * SP) / 2}C-1 ${lastStaff.top} -10 ${lastStaff.top + 14} -6 ${lastStaff.top + 4 * SP}" fill="none" stroke="currentColor" stroke-width="2"/>`;
        }
        // Barras de compasso
        barX.forEach((bx, i) => {
            const y1 = staves[0].top, y2 = lastStaff.top + 4 * SP;
            const isFinal = final && i === barX.length - 1;
            svg += isFinal
                ? `<line x1="${f(bx - 4)}" x2="${f(bx - 4)}" y1="${y1}" y2="${y2}" class="mus-bar"/><rect x="${f(bx - 1)}" y="${y1}" width="3.5" height="${y2 - y1}" fill="currentColor"/>`
                : `<line x1="${f(bx)}" x2="${f(bx)}" y1="${y1}" y2="${y2}" class="mus-bar"/>`;
        });

        // Notas
        const play = [];
        voices.forEach(({ v, hand }, vi) => {
            const st = staves[vi];
            let barAcc = {};
            let barIdx = 0;
            const sortedBars = v.bars.slice().sort((a, b) => a - b);
            let ei = 0;
            v.events.forEach((e, idx) => {
                while (barIdx < sortedBars.length && sortedBars[barIdx] <= e.t) { barAcc = {}; barIdx++; }
                const cx = colX.get(e.t);
                const id = `${vi}-${idx}`;
                if (e.rest) {
                    svg += `<g class="mus-n" data-k="${id}">${restSvg(cx, st.top, e.fig)}${e.dots ? `<circle cx="${f(cx + 9)}" cy="${st.top + 1.5 * SP}" r="1.7" fill="currentColor"/>` : ""}</g>`;
                    play.push({ t: e.t, dur: e.dur, midis: [], id, hand });
                    return;
                }
                const hollow = e.fig <= 2;
                const rx = e.fig === 1 ? 6.8 : 6, ry = e.fig === 1 ? 4.9 : 4.4, tilt = e.fig === 1 ? 0 : -20;
                const ds_ = e.notes.map((n) => n.d);
                const lo = Math.min(...ds_), hi = Math.max(...ds_);
                const up = (lo + hi) / 2 < st.mid;
                let g = "";
                // Linhas suplementares
                const ledgers = new Set();
                e.notes.forEach((n) => {
                    for (let d = st.low - 2; d >= n.d; d -= 2) ledgers.add(d);
                    for (let d = st.high + 2; d <= n.d; d += 2) ledgers.add(d);
                });
                ledgers.forEach((d) => { g += `<line x1="${f(cx - 10)}" x2="${f(cx + 10)}" y1="${f(st.y(d))}" y2="${f(st.y(d))}" class="mus-line"/>`; });
                const midis = [];
                e.notes.slice().sort((a, b) => a.d - b.d).forEach((n, k, arr) => {
                    // Segunda no acorde: a nota vizinha vai para o lado.
                    const shove = k > 0 && n.d - arr[k - 1].d === 1 && !arr[k - 1].shoved ? (n.shoved = true, up ? 12 : -12) : 0;
                    const nx = cx + shove, ny = st.y(n.d);
                    const c = color ? COLORS[n.li] : null;
                    const fill = hollow ? (c ? tintOf(c) : "var(--mus-paper)") : (c || "currentColor");
                    g += `<ellipse cx="${f(nx)}" cy="${f(ny)}" rx="${rx}" ry="${ry}" transform="rotate(${tilt} ${f(nx)} ${f(ny)})" fill="${fill}" stroke="${c && !hollow ? "currentColor" : c || "currentColor"}" stroke-width="${hollow ? 1.8 : c ? 0.8 : 0}" class="mus-head"/>`;
                    if (n.acc) g += accSvg(n.acc, nx - 15, ny);
                    if (e.dots) {
                        const dy = (n.d - st.low) % 2 === 0 ? -SP / 2 : 0; // nota na linha: o ponto sobe para o espaço
                        for (let k2 = 0; k2 < e.dots; k2++) g += `<circle cx="${f(nx + 10 + k2 * 5)}" cy="${f(ny + dy)}" r="1.7" fill="currentColor"/>`;
                    }
                    midis.push(midiOf(n, key, barAcc));
                });
                if (e.fig >= 2) {
                    const sx = up ? cx + rx - 0.6 : cx - rx + 0.6;
                    const yA = st.y(up ? lo : hi), tip = up ? st.y(hi) - 3.4 * SP : st.y(lo) + 3.4 * SP;
                    g += `<line x1="${f(sx)}" x2="${f(sx)}" y1="${f(yA)}" y2="${f(tip)}" stroke="currentColor" stroke-width="1.3"/>`;
                    if (e.fig >= 8) g += flagsSvg(sx, tip, e.fig >= 16 ? 2 : 1, up);
                }
                // Ligadura até a próxima nota da mesma voz
                if (e.tie && v.events[idx + 1]) {
                    const nx2 = colX.get(v.events[idx + 1].t);
                    const yy = st.y(lo) + (up ? 8 : -8) * (up ? 1 : 1);
                    const dir = up ? 1 : -1;
                    g += `<path d="M${f(cx + 6)} ${f(yy)}Q${f((cx + nx2) / 2)} ${f(yy + dir * 9)} ${f(nx2 - 6)} ${f(yy)}Q${f((cx + nx2) / 2)} ${f(yy + dir * 6.5)} ${f(cx + 6)} ${f(yy)}Z" fill="currentColor"/>`;
                }
                // Dedos (em cima) e nomes/rótulos (embaixo), só da 1ª voz
                if (vi === 0) {
                    const finger = fingers && fingers[ei];
                    if (finger && finger !== "_") g += `<text class="mus-finger" x="${f(cx)}" y="${f(Math.min(st.top - 8, st.y(hi) - (up ? 3.6 * SP + 6 : 12)))}">${finger}</text>`;
                    const lab = labels ? labels[ei] : ds.nomes ? NAMES[e.notes[0].li] : null;
                    if (lab && lab !== "_") g += `<text class="mus-label" x="${f(cx)}" y="${f(bottom - 6)}">${lab.replace(/_/g, " ")}</text>`;
                }
                ei++;
                svg += `<g class="mus-n" data-k="${id}">${g}</g>`;
                play.push({ t: e.t, dur: e.dur, midis, id, hand, tieNext: e.tie });
            });
            // Pausas na 1ª voz não contam nos rótulos? Contam: o índice ei só anda nas notas.
        });

        const vb = `-12 0 ${f(width + 16)} ${f(bottom)}`;
        const legend = ds.legenda ? `<figcaption>${ds.legenda}</figcaption>` : "";
        fig.innerHTML = `<div class="mus-scroll"><svg class="mus-svg" viewBox="${vb}" width="${f(width + 16)}" height="${f(bottom)}" role="img" aria-label="${(ds.legenda || "Exemplo em partitura").replace(/<[^>]+>/g, "")}">${svg}</svg></div>
            <div class="mus-bar-actions"><button type="button" class="mus-play">▶ Ouvir</button>${legend}</div>`;
        const bpm = Number(ds.bpm || 96);
        const btn = fig.querySelector(".mus-play");
        btn.addEventListener("click", () => playEvents(fig, play, bpm, btn));
    }

    // ---------------------------------------------------------------
    // Som
    // ---------------------------------------------------------------
    let ctx = null;
    let out = null;      // entrada da saída comum (filtro → compressor → limitador)
    let current = null;  // { fig, stop() }
    const phone = window.matchMedia?.("(pointer: coarse)").matches;
    const audio = () => {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            // No celular, buffers de áudio maiores: com os pequenos, quando o aparelho se
            // ocupava (a página rolando, as notas acendendo) faltavam amostras = estalo.
            try { ctx = new AC(phone ? { latencyHint: "playback" } : undefined); } catch { ctx = new AC(); }
            // Saída comum: arredonda os agudos, comprime e limita. Sem isso, acordes com as
            // duas mãos passavam do volume máximo e o som "arranhava".
            const soften = ctx.createBiquadFilter();
            soften.type = "lowpass";
            soften.frequency.value = 3200;
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -18;
            comp.ratio.value = 4;
            const master = ctx.createGain();
            master.gain.value = 0.8;
            const limit = ctx.createDynamicsCompressor();
            limit.threshold.value = -4;
            limit.knee.value = 0;
            limit.ratio.value = 20;
            limit.attack.value = 0.002;
            limit.release.value = 0.12;
            soften.connect(comp).connect(master).connect(limit).connect(ctx.destination);
            out = soften;
        }
        return ctx;
    };
    /** Liga o áudio e espera ele de fato andar (o 1º som logo após ligar saía com estalo). */
    async function wakeUp(ac) {
        if (ac.state !== "running") { try { await ac.resume(); } catch { /* sem som */ } }
        if (wakeUp.warm) return;
        wakeUp.warm = true;
        // Som grave e baixíssimo (inaudível, mas não zero): acorda a saída de som do aparelho.
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = 40;
        g.gain.value = 0.0006;
        o.connect(g).connect(out);
        o.start();
        o.stop(ac.currentTime + 0.5);
        const t0 = ac.currentTime;
        for (let k = 0; k < 10 && ac.currentTime - t0 < 0.2; k++) await new Promise((r) => setTimeout(r, 40));
    }
    /** Toque avulso (tecla, acorde, flauta): toca assim que o áudio estiver pronto. */
    const soon = (play) => {
        const ac = audio();
        if (!ac) return;
        if (ac.state === "running" && wakeUp.warm) play(ac, ac.currentTime + (phone ? 0.05 : 0.02));
        else wakeUp(ac).then(() => play(ac, ac.currentTime + 0.03));
    };
    const freqOf = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
    /**
     * Nota com som de piano simples: ataque rápido e queda suave. O envelope só usa curvas
     * que partem do volume do momento (setTargetAtTime): misturar rampas com curvas dava
     * pulos de volume nas notas curtas = estalo.
     */
    const tone = (ac, midi, at, len, gain = 0.14, bus = out) => {
        const fr = freqOf(midi);
        const g = ac.createGain();
        const rel = at + Math.max(0.1, len);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain, at + 0.012);
        g.gain.setTargetAtTime(gain * 0.45, at + 0.012, 0.12);
        g.gain.setTargetAtTime(0, rel, 0.06);
        const nodes = [];
        [[fr, "triangle", 1], [fr * 2, "sine", 0.28], [fr * 3, "sine", 0.08]].forEach(([fq, type, lvl]) => {
            if (fq > 6000) return;
            const o = ac.createOscillator();
            const og = ac.createGain();
            o.type = type;
            o.frequency.value = fq;
            og.gain.value = lvl;
            o.connect(og).connect(g);
            o.start(at);
            o.stop(rel + 0.5); // ~8 constantes de tempo: já em silêncio
            nodes.push(o);
        });
        g.connect(bus);
        return nodes;
    };

    function stopCurrent() {
        if (current) { current.stop(); current = null; }
    }

    async function playEvents(fig, events, bpm, btn) {
        const ac = audio();
        if (!ac) return;
        const wasMine = current && current.fig === fig;
        stopCurrent();
        if (wasMine) return; // tocar de novo no mesmo botão para
        const me = { fig, stop: () => { me.stopped = true; } };
        current = me;
        btn.textContent = "⏹ Parar";
        await wakeUp(ac);
        if (me.stopped) { btn.textContent = "▶ Ouvir"; return; }
        const beat = 60 / bpm;
        // Volume da música toda: só para apagá-la no fim ou no Parar (em curva, sem corte seco).
        const master = ac.createGain();
        master.gain.value = 1;
        master.connect(out);
        const LEAD = phone ? 0.12 : 0.08;
        const t0 = ac.currentTime + LEAD;
        const lagMs = (LEAD + (ac.baseLatency || 0) + (ac.outputLatency || 0)) * 1000;
        const timers = [];
        const live = new Set();
        let end = 0;
        // Notas ligadas: a 2ª não toca de novo, só alonga a 1ª.
        const notes = [];
        const skip = new Set();
        events.forEach((e, i) => {
            end = Math.max(end, e.t + e.dur);
            if (!e.midis.length || skip.has(i)) return;
            let len = e.dur;
            let j = i;
            while (events[j]?.tieNext) {
                const nx = events.findIndex((x, k) => k > j && x.hand === events[j].hand);
                if (nx < 0) break;
                skip.add(nx);
                len += events[nx].dur;
                j = nx;
            }
            notes.push({ at: e.t * beat, len: len * beat * 0.95, midis: e.midis, gain: e.hand === "me" ? 0.09 : 0.13 });
        });
        notes.sort((x, y) => x.at - y.at);
        // Agenda aos poucos (o próximo meio segundo de música): criar todas as notas de uma
        // vez pesava no celular nas músicas longas.
        let next = 0;
        const feed = () => {
            const until = ac.currentTime - t0 + 0.6;
            while (next < notes.length && notes[next].at <= until) {
                const n = notes[next++];
                const at = Math.max(t0 + n.at, ac.currentTime + 0.02);
                n.midis.forEach((m) => tone(ac, m, at, n.len, n.gain, master).forEach((o) => {
                    live.add(o);
                    o.onended = () => live.delete(o);
                }));
            }
            if (next < notes.length) timers.push(setTimeout(feed, 150));
        };
        feed();
        events.forEach((e) => {
            const el = fig.querySelector(`[data-k="${e.id}"]`);
            if (!el) return;
            timers.push(setTimeout(() => el.classList.add("toca"), lagMs + e.t * beat * 1000));
            timers.push(setTimeout(() => el.classList.remove("toca"), lagMs + (e.t + e.dur) * beat * 1000));
        });
        fig.classList.add("tocando");
        const finish = () => {
            timers.forEach(clearTimeout);
            fig.querySelectorAll(".toca").forEach((el) => el.classList.remove("toca"));
            fig.classList.remove("tocando");
            btn.textContent = "▶ Ouvir";
            const now = ac.currentTime;
            master.gain.cancelScheduledValues(now);
            master.gain.setTargetAtTime(0, now, 0.025);
            live.forEach((o) => { try { o.stop(now + 0.25); } catch { /* já parou */ } });
            setTimeout(() => master.disconnect(), 400);
        };
        timers.push(setTimeout(() => { if (current === me) { current = null; finish(); } }, lagMs + 600 + end * beat * 1000));
        me.stop = finish;
    }

    // ---------------------------------------------------------------
    // Teclado
    // ---------------------------------------------------------------
    const parseNote = (s) => { const m = s.match(/^(\d)([A-G])(#|b)?$/); return m ? { oct: +m[1], li: LETTERS.indexOf(m[2]), acc: m[3] || "" } : null; };
    function renderKeyboard(fig) {
        const [a, b] = (fig.dataset.faixa || "4C-5B").split("-").map(parseNote);
        const marks = new Set((fig.dataset.marcar || "").split(/\s+/).filter(Boolean).map((s) => {
            const n = parseNote(s);
            return n ? 12 * (n.oct + 1) + SEMI[n.li] + (n.acc === "#" ? 1 : n.acc === "b" ? -1 : 0) : -1;
        }));
        const W = 26, H = 96, BW = 16, BH = 60;
        let whites = "", blacks = "", x = 0;
        for (let d = a.oct * 7 + a.li; d <= b.oct * 7 + b.li; d++) {
            const oct = Math.floor(d / 7), li = d % 7;
            const midi = 12 * (oct + 1) + SEMI[li];
            const mark = marks.has(midi) ? " marcada" : "";
            const central = midi === 60 ? `<circle cx="${x + W / 2}" cy="${H - 30}" r="3" class="central"/>` : "";
            whites += `<g class="tecla branca${mark}" data-midi="${midi}"><rect x="${x}" y="0" width="${W}" height="${H}" rx="3"/>
                <rect x="${x + 3}" y="${H - 20}" width="${W - 6}" height="15" rx="3" fill="${COLORS[li]}" class="faixa"/>
                <text x="${x + W / 2}" y="${H - 9}">${NAMES[li]}</text>${central}
                ${li === 0 ? `<text class="oitava" x="${x + W / 2}" y="${H + 13}">${oct}C</text>` : ""}</g>`;
            if (li !== 2 && li !== 6 && d < b.oct * 7 + b.li) {
                const bm = midi + 1;
                blacks += `<g class="tecla preta${marks.has(bm) ? " marcada" : ""}" data-midi="${bm}"><rect x="${x + W - BW / 2}" y="0" width="${BW}" height="${BH}" rx="2"/></g>`;
            }
            x += W;
        }
        fig.innerHTML = `<div class="mus-scroll"><svg class="mus-kb" viewBox="-1 -1 ${x + 2} ${H + 18}" width="${x + 2}" height="${H + 18}" role="img" aria-label="Teclado do piano">${whites}${blacks}</svg></div>
            ${fig.dataset.legenda ? `<figcaption>${fig.dataset.legenda}</figcaption>` : ""}`;
        fig.querySelectorAll(".tecla").forEach((k) => {
            const hit = (ev) => {
                ev.preventDefault();
                soon((ac, t) => tone(ac, Number(k.dataset.midi), t, 0.7));
                k.classList.add("toca");
                setTimeout(() => k.classList.remove("toca"), 260);
            };
            k.addEventListener("pointerdown", hit);
        });
    }

    // ---------------------------------------------------------------
    // Violão: diagrama do acorde (cifra). Toque para ouvir o acorde.
    //   <span class="mus-acorde" data-nome="C" data-casas="x32010" data-dedos="x32-1-"></span>
    //   casas: da 6ª corda (Mi grave) à 1ª; x = não toca, 0 = solta. data-pestana = casa da pestana.
    // ---------------------------------------------------------------
    const OPEN = [40, 45, 50, 55, 59, 64]; // Mi Lá Ré Sol Si Mi
    //   casas com vírgulas ("x,4,6,6,6,4") para casas acima da 9ª; dedos: P = polegar.
    //   Acordes que passam da 4ª casa mostram a casa inicial ao lado (4ª). A pestana sai
    //   sozinha: o dedo 1 na mesma casa em duas ou mais cordas (ou data-pestana).
    function renderChord(el) {
        const casas = el.dataset.casas.includes(",") ? el.dataset.casas.split(",") : el.dataset.casas.split("");
        const dedos = (el.dataset.dedos || "").split("");
        const frets = casas.filter((c) => /^\d+$/.test(c) && c !== "0").map(Number);
        const top = frets.length ? Math.max(...frets) : 0;
        const base = top > 4 ? Math.min(...frets) : 1;     // casa da 1ª linha do desenho
        const rows = Math.max(4, top - base + 1);
        // Pestana: casa onde o dedo 1 aperta 2 ou mais cordas; vai da 1ª à última delas.
        const ones = casas.map((c, i) => (dedos[i] === "1" ? Number(c) : 0));
        const pest = Number(el.dataset.pestana || 0) || ones.find((f, i) => f && ones.indexOf(f) !== i && ones.indexOf(f) < i) || 0;
        const span = pest ? ones.map((f, i) => (f === pest ? i : -1)).filter((i) => i >= 0) : [];
        const W = 84, X0 = 16, DX = 12, Y0 = 36, DY = 16;
        const nome = el.dataset.nome.replace(/b(?=5|\))/g, "♭");
        let s = `<text class="ac-nome" x="${X0 + 2.5 * DX}" y="11">${nome}</text>`;
        if (base === 1) s += `<rect x="${X0}" y="${Y0 - 3}" width="${5 * DX}" height="3" class="ac-pestana-topo"/>`;
        else s += `<text class="ac-casa" x="${X0 - 5}" y="${Y0 + 0.5 * DY + 3}">${base}ª</text>`;
        for (let i = 0; i < 6; i++) s += `<line x1="${X0 + i * DX}" x2="${X0 + i * DX}" y1="${Y0}" y2="${Y0 + rows * DY}" class="ac-corda"/>`;
        for (let k = 0; k <= rows; k++) s += `<line x1="${X0}" x2="${X0 + 5 * DX}" y1="${Y0 + k * DY}" y2="${Y0 + k * DY}" class="ac-traste"/>`;
        if (span.length) {
            const a = el.dataset.pestana ? 0 : Math.min(...span), b = el.dataset.pestana ? 5 : Math.max(...span);
            s += `<rect x="${X0 + a * DX - 5}" y="${Y0 + (pest - base + 0.5) * DY - 4}" width="${(b - a) * DX + 10}" height="8" rx="4" class="ac-barra"/>`;
        }
        casas.forEach((c, i) => {
            const x = X0 + i * DX;
            if (c === "x") s += `<text class="ac-x" x="${x}" y="${Y0 - 7}">×</text>`;
            else if (c === "0") s += `<circle cx="${x}" cy="${Y0 - 10}" r="3.4" class="ac-solta"/>`;
            else if (!(pest && Number(c) === pest && dedos[i] === "1")) {
                const y = Y0 + (Number(c) - base + 0.5) * DY;
                s += `<circle cx="${x}" cy="${y}" r="5.6" class="ac-dedo"/>`;
                if (dedos[i] && /[1-4P]/.test(dedos[i])) s += `<text class="ac-num" x="${x}" y="${y + 3.4}">${dedos[i]}</text>`;
            }
        });
        const H = Y0 + rows * DY + 6;
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Acorde ${nome} no violão">${s}</svg>`
            + (el.dataset.outro ? `<small>${el.dataset.outro}</small>` : "");
        el.title = `Tocar ${nome}${el.dataset.outro ? ` (${el.dataset.outro})` : ""}`;
        el.addEventListener("click", () => {
            soon((ac, t) => {
                let k = 0;
                casas.forEach((c, i) => { if (c !== "x") tone(ac, OPEN[i] + Number(c), t + 0.045 * k++, 1.6, 0.09); });
            });
            el.classList.add("toca");
            setTimeout(() => el.classList.remove("toca"), 400);
        });
    }

    // ---------------------------------------------------------------
    // Flauta doce (sistema germânico): furos tapados de cada nota.
    //   <span class="mus-flauta" data-nome="Dó" data-furos="01234567" data-midi="72"></span>
    //   0 = furo de trás (polegar); 1–7 = furos da frente, de cima para baixo.
    // ---------------------------------------------------------------
    function renderFlute(el) {
        const closed = new Set(el.dataset.furos.split(""));
        let s = `<rect x="14" y="4" width="16" height="22" rx="7" class="fl-corpo"/><rect x="12" y="24" width="20" height="128" rx="6" class="fl-corpo"/>
            <rect x="18" y="12" width="8" height="4" rx="1" class="fl-boca"/><path d="M12 150h20l4 14H8z" class="fl-corpo"/>`;
        s += `<circle cx="5" cy="40" r="4" class="fl-furo${closed.has("0") ? " tapado" : ""}"/>`;
        for (let k = 1; k <= 7; k++) {
            const y = 40 + (k - 1) * 15 + (k > 3 ? 6 : 0);
            s += `<circle cx="22" cy="${y}" r="${k === 7 ? 3.6 : 4.4}" class="fl-furo${closed.has(String(k)) ? " tapado" : ""}"/>`;
        }
        el.innerHTML = `<svg viewBox="0 0 40 168" width="40" height="168" role="img" aria-label="Flauta doce: ${el.dataset.nome}">${s}</svg><b>${el.dataset.nome}</b>`;
        el.addEventListener("click", () => {
            soon((ac, t) => tone(ac, Number(el.dataset.midi), t, 0.8, 0.12));
            el.classList.add("toca");
            setTimeout(() => el.classList.remove("toca"), 400);
        });
    }

    // ---------------------------------------------------------------
    // Início: desenha quando a página do tutorial aparece pela 1ª vez
    // ---------------------------------------------------------------
    // ---------------------------------------------------------------
    // Dicionário de acordes (hub/acordes-violao.js): um grupo por tipo, com busca pelo nome.
    // ---------------------------------------------------------------
    const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    // Para a busca: ♯ = #, ♭ = b, ° = º, "dim" = º; a 1ª letra (a nota) em maiúscula.
    const norm = (t) => t.trim().replace(/♯/g, "#").replace(/♭/g, "b").replace(/°|dim/gi, "º").replace(/\s+/g, "")
        .replace(/^[a-g]/, (c) => c.toUpperCase());
    function renderDictionary(box) {
        const groups = window.DINO_ACORDES || [];
        box.innerHTML = `<label class="dic-busca">Procurar acorde <input type="search" placeholder="ex.: F#m, B♭7, D/F#" autocomplete="off" spellcheck="false"></label>
            <p class="dic-vazio" hidden>Nenhum acorde com esse nome. Tente só a nota (ex.: F#) para ver todos os dela.</p>`
            + groups.map((g) => `<details class="dic-grupo"><summary>${esc(g.titulo)} <span>${g.acordes.length}</span></summary>
                <p>${esc(g.nota)}</p><div class="mus-acordes">${g.acordes.map(([nome, casas, dedos, outro]) =>
                    `<span class="mus-acorde" data-nome="${esc(nome)}" data-casas="${casas}" data-dedos="${dedos}"${outro ? ` data-outro="${esc(outro)}"` : ""}></span>`).join("")}</div></details>`).join("");
        box.querySelectorAll(".mus-acorde").forEach(renderChord);
        const input = box.querySelector("input");
        input.addEventListener("input", () => {
            const q = norm(input.value);
            let any = false;
            box.querySelectorAll(".dic-grupo").forEach((det) => {
                let n = 0;
                det.querySelectorAll(".mus-acorde").forEach((el) => {
                    const names = [el.dataset.nome, el.dataset.outro || ""].map(norm);
                    // "C" acha C, Cm, C7… mas não C#; "C#" acha C#, C#m…
                    const ok = !q || names.some((nm) => nm.startsWith(q) && !(/^[A-G]$/.test(q) && /[#b]/.test(nm[1] || "")));
                    el.hidden = !ok;
                    if (ok) n++;
                });
                det.hidden = n === 0;
                det.open = !!q && n > 0;
                any ||= n > 0;
            });
            box.querySelector(".dic-vazio").hidden = any;
        });
    }

    let ready = false;
    function build() {
        if (ready) return;
        ready = true;
        document.querySelectorAll(".mus-dicionario").forEach(renderDictionary);
        document.querySelectorAll("figure.mus-ex").forEach(renderStaff);
        document.querySelectorAll("figure.mus-teclado").forEach(renderKeyboard);
        document.querySelectorAll(".mus-acorde").forEach(renderChord);
        document.querySelectorAll(".mus-flauta").forEach(renderFlute);
    }
    window.DinoTutorialMusica = { build, stop: stopCurrent };
})();
