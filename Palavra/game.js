/* =====================================================================
   Palavra do Dino — adivinhe a palavra em 6 tentativas
   Palavra do dia (a mesma para todos) ou treino; 4, 5 ou 6 letras;
   modo difícil, dica, estatísticas e compartilhar o resultado.
   ===================================================================== */
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);
    const TRIES = 6;
    const KEYS = { prefs: "dinogames-palavra-prefs", stats: "dinogames-palavra-stats", save: "dinogames-palavra-jogo", sound: "dinogames-palavra-sound" };
    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
    };
    const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
    const LISTS = {};
    const VALID = {};
    for (const len of [4, 5, 6]) {
        LISTS[len] = (window.PALAVRAS[len] || []).filter((w) => norm(w).length === len);
        // Tentativas aceitas: o dicionário (validas.js) e as próprias respostas.
        const extra = ((window.PALAVRAS_VALIDAS || {})[len] || "").split(" ").filter(Boolean).map(norm);
        VALID[len] = new Set([...LISTS[len].map(norm), ...extra]);
    }

    // =================================================================
    // Som
    // =================================================================
    const audio = {
        ctx: null,
        enabled: storage.get(KEYS.sound) !== false,
        ensure() {
            if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; this.ctx = new AC(); }
            if (this.ctx.state === "suspended") this.ctx.resume();
            return this.ctx;
        },
        tone(freq, duration, { type = "sine", gain = 0.06, slide = 0, delay = 0 } = {}) {
            const ctx = this.ensure();
            if (!ctx || !this.enabled) return;
            const t = ctx.currentTime + delay;
            const osc = ctx.createOscillator(), g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            if (slide) osc.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), t + duration);
            g.gain.setValueAtTime(gain, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
            osc.connect(g).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + duration + 0.02);
        },
        type() { this.tone(660, 0.04, { type: "triangle", gain: 0.03 }); },
        reveal(states) { states.forEach((s, k) => this.tone(s === "certo" ? 880 : s === "lugar" ? 660 : 330, 0.12, { type: "triangle", gain: 0.05, delay: k * 0.18 + 0.12 })); },
        bad() { this.tone(180, 0.18, { type: "square", gain: 0.03, slide: -40 }); },
        win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.26, { type: "triangle", gain: 0.08, delay: 1 + i * 0.1 })); },
        lose() { [392, 349, 311, 262].forEach((f, i) => this.tone(f, 0.3, { type: "sawtooth", gain: 0.03, delay: 1 + i * 0.15 })); },
        hint() { this.tone(1046, 0.16, { gain: 0.05 }); this.tone(1568, 0.22, { gain: 0.04, delay: 0.08 }); },
    };

    // =================================================================
    // Palavra do dia: a mesma para todos (sorteio com semente fixa)
    // =================================================================
    const dayIndex = () => {
        const d = new Date();
        return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 86400000);
    };
    const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const dailyWord = (len, day) => {
        const list = LISTS[len].slice();
        const rnd = seeded(len * 7919 + 2026);
        for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        return list[((day % list.length) + list.length) % list.length];
    };

    // =================================================================
    // Estado
    // =================================================================
    const ui = {
        grid: $("grid"), keyboard: $("keyboard"), message: $("message"), status: $("status"),
        mode: $("mode"), len: $("len"), hard: $("hard"), aceitas: $("aceitas"), cores: $("cores"),
        newBtn: $("btn-new"), hint: $("btn-hint"), hintLeft: $("hint-left"), share: $("btn-share"), sound: $("btn-sound"),
        stats: $("stats"), dist: $("dist"), statsTitle: $("stats-title"),
    };
    const prefs = Object.assign({ mode: "dia", len: "5", hard: "0", aceitas: "existentes", cores: "normal" }, storage.get(KEYS.prefs) || {});
    const stats = storage.get(KEYS.stats) || {};
    const saves = storage.get(KEYS.save) || {};
    let g = null;
    const saveKey = () => `${prefs.mode}:${prefs.len}`;
    const statKey = saveKey;

    function startGame(fresh = false) {
        const len = Number(prefs.len);
        const day = dayIndex();
        const saved = saves[saveKey()];
        if (!fresh && saved && saved.len === len && (prefs.mode !== "dia" || saved.day === day)) {
            g = { ...saved, cur: Array(len).fill(""), pos: 0 };
        } else {
            const answer = prefs.mode === "dia" ? dailyWord(len, day) : LISTS[len][Math.floor(Math.random() * LISTS[len].length)];
            g = { len, day, answer, key: norm(answer), guesses: [], done: false, won: false, hints: [], cur: Array(len).fill(""), pos: 0 };
        }
        buildGrid();
        buildKeyboard();
        paintAll(true);
        setMessage("");
        renderPanel();
        if (g.done) showEnd(false);
        save();
    }
    function save() {
        const { cur, pos, ...rest } = g;
        saves[saveKey()] = rest;
        storage.set(KEYS.save, saves);
    }

    // =================================================================
    // Avaliação (letras repetidas contam certo)
    // =================================================================
    function evaluate(guess, key) {
        const res = Array(guess.length).fill("nao");
        const left = {};
        for (let i = 0; i < key.length; i++) if (guess[i] === key[i]) res[i] = "certo"; else left[key[i]] = (left[key[i]] || 0) + 1;
        for (let i = 0; i < guess.length; i++) {
            if (res[i] === "certo") continue;
            if (left[guess[i]]) { res[i] = "lugar"; left[guess[i]]--; }
        }
        return res;
    }
    /** Modo difícil: as letras já descobertas têm de ser usadas. */
    function hardProblem(guess) {
        for (const prev of g.guesses) {
            const r = evaluate(prev, g.key);
            for (let i = 0; i < r.length; i++) if (r[i] === "certo" && guess[i] !== prev[i]) return `A ${i + 1}ª letra tem de ser ${prev[i]}.`;
            const need = {};
            r.forEach((s, i) => { if (s !== "nao") need[prev[i]] = (need[prev[i]] || 0) + 1; });
            for (const [ch, n] of Object.entries(need)) if ([...guess].filter((c) => c === ch).length < n) return `A palavra precisa ter a letra ${ch}.`;
        }
        return null;
    }

    // =================================================================
    // Desenho
    // =================================================================
    function buildGrid() {
        ui.grid.style.setProperty("--len", g.len);
        ui.grid.innerHTML = Array.from({ length: TRIES }, (_, r) =>
            `<div class="row" data-r="${r}">${Array.from({ length: g.len }, (_, k) => `<div class="tile" data-k="${k}" style="--k:${k}"></div>`).join("")}</div>`).join("");
    }
    const rowEl = (r) => ui.grid.querySelector(`.row[data-r="${r}"]`);
    function paintAll(instant = false) {
        g.guesses.forEach((guess, r) => paintRow(r, guess, evaluate(guess, g.key), instant));
        paintCurrent();
        paintKeys();
    }
    function paintRow(r, guess, res, instant) {
        const tiles = rowEl(r).querySelectorAll(".tile");
        // No fim, mostra a palavra com acento na linha certa.
        const shown = res.every((s) => s === "certo") ? [...g.answer.toUpperCase()].filter((c) => /\p{L}/u.test(c)) : [...guess];
        tiles.forEach((t, k) => {
            t.textContent = shown[k] || guess[k];
            t.className = `tile ${res[k]}${instant ? " sem-anima" : ""}`;
        });
    }
    function paintCurrent() {
        ui.grid.querySelectorAll(".row").forEach((r) => r.classList.remove("ativa"));
        if (g.done) return;
        const row = rowEl(g.guesses.length);
        if (!row) return;
        row.classList.add("ativa");
        row.querySelectorAll(".tile").forEach((t, k) => {
            t.textContent = g.cur[k];
            t.className = `tile${g.cur[k] ? " cheia" : ""}${k === g.pos ? " cursor" : ""}${g.hints.includes(k) && g.cur[k] === g.key[k] ? " dica-letra" : ""}`;
        });
    }
    const KB = ["QWERTYUIOP", "ASDFGHJKL", "↵ZXCVBNM⌫"];
    function buildKeyboard() {
        ui.keyboard.innerHTML = KB.map((row) => `<div class="krow">${[...row].map((ch) => {
            if (ch === "↵") return '<button class="key wide" type="button" data-k="ENTER">ENTER</button>';
            if (ch === "⌫") return '<button class="key wide" type="button" data-k="BACK" aria-label="Apagar">⌫</button>';
            return `<button class="key" type="button" data-k="${ch}">${ch}</button>`;
        }).join("")}</div>`).join("");
    }
    function paintKeys() {
        const best = {};
        const rank = { nao: 1, lugar: 2, certo: 3 };
        g.guesses.forEach((guess) => evaluate(guess, g.key).forEach((s, i) => { const c = guess[i]; if (!best[c] || rank[s] > rank[best[c]]) best[c] = s; }));
        ui.keyboard.querySelectorAll(".key[data-k]").forEach((el) => {
            el.classList.remove("certo", "lugar", "nao");
            if (best[el.dataset.k]) el.classList.add(best[el.dataset.k]);
        });
    }
    function setMessage(html, erro = false) { ui.message.innerHTML = html; ui.message.classList.toggle("erro", erro); }
    const setStatus = (text, tone = "") => { ui.status.textContent = text; ui.status.dataset.tone = tone; };

    // =================================================================
    // Digitação
    // =================================================================
    function typeLetter(ch) {
        if (g.done || busy) return;
        g.cur[g.pos] = ch;
        audio.type();
        // Vai para a próxima casa vazia à direita (ou a seguinte).
        let next = g.cur.findIndex((c, k) => k > g.pos && !c);
        if (next < 0) next = Math.min(g.len - 1, g.pos + 1);
        g.pos = next;
        setMessage("");
        paintCurrent();
    }
    function backspace() {
        if (g.done || busy) return;
        if (g.cur[g.pos]) g.cur[g.pos] = "";
        else if (g.pos > 0) { g.pos--; g.cur[g.pos] = ""; }
        paintCurrent();
    }
    let busy = false;
    function submit() {
        if (g.done || busy) return;
        const guess = g.cur.join("");
        const bad = (msg) => { setMessage(msg, true); audio.bad(); const row = rowEl(g.guesses.length); row.classList.remove("tremer"); void row.offsetWidth; row.classList.add("tremer"); };
        if (guess.length < g.len || g.cur.some((c) => !c)) return bad(`Faltam letras: a palavra tem ${g.len}.`);
        if (prefs.aceitas !== "qualquer" && !VALID[g.len].has(guess)) return bad("Essa palavra não está no dicionário do jogo.");
        if (prefs.hard === "1") { const p = hardProblem(guess); if (p) return bad(`Modo difícil: ${p}`); }
        const res = evaluate(guess, g.key);
        const r = g.guesses.length;
        g.guesses.push(guess);
        busy = true;
        const row = rowEl(r);
        row.classList.remove("ativa");
        paintRow(r, guess, res, false);
        audio.reveal(res);
        const won = guess === g.key;
        if (won || g.guesses.length >= TRIES) { g.done = true; g.won = won; recordStats(); }
        save();
        setTimeout(() => {
            busy = false;
            paintKeys();
            if (g.done) { showEnd(true); renderPanel(); return; }
            g.cur = Array(g.len).fill("");
            // Letras já certas no lugar ficam preenchidas para ajudar? Não: o jogador digita tudo.
            g.pos = 0;
            paintCurrent();
            renderPanel();
        }, g.len * 180 + 350);
    }

    function useHint() {
        if (prefs.mode !== "treino" || g.done || busy || g.hints.length >= 2) return;
        const known = new Set();
        g.guesses.forEach((guess) => evaluate(guess, g.key).forEach((s, i) => { if (s === "certo") known.add(i); }));
        const options = [...Array(g.len).keys()].filter((i) => !known.has(i) && !g.hints.includes(i));
        if (!options.length) { setMessage("Você já achou todas as letras no lugar certo!"); return; }
        const i = options[Math.floor(Math.random() * options.length)];
        g.hints.push(i);
        g.cur[i] = g.key[i];
        audio.hint();
        setMessage(`💡 A ${i + 1}ª letra é <strong>${g.key[i]}</strong>.`);
        paintCurrent();
        renderPanel();
        save();
    }

    // =================================================================
    // Fim, estatísticas e compartilhar
    // =================================================================
    const PRAISE = ["Genial! 🤯", "Incrível! 🌟", "Muito bem! 🎉", "Boa! 👏", "Ufa, conseguiu! 😅", "No limite! 😮‍💨"];
    function showEnd(fresh) {
        const n = g.guesses.length;
        if (g.won) {
            setMessage(`${PRAISE[n - 1]} <span class="resp">${g.answer}</span>`);
            setStatus(`Acertou em ${n} de ${TRIES} tentativa${n > 1 ? "s" : ""}!`, "ok");
            if (fresh) { audio.win(); setTimeout(confetti, 900); const row = rowEl(n - 1); row?.classList.add("venceu"); }
        } else {
            setMessage(`A palavra era <span class="resp">${g.answer}</span>`);
            setStatus("Não foi dessa vez. Tente outra!", "fim");
            if (fresh) audio.lose();
        }
    }
    function recordStats() {
        const s = (stats[statKey()] ||= { played: 0, won: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0], lastDay: null });
        s.played++;
        window.DinoRanking?.result("palavra", `${prefs.mode === "dia" ? "Palavra do dia" : "Treino"} · ${prefs.len} letras`, g.won ? "v" : "d");
        if (g.won) {
            s.won++;
            // Palavra do dia: a sequência só continua com o dia seguinte.
            if (prefs.mode === "dia" && s.lastDay !== null && s.lastDay !== g.day - 1 && s.lastDay !== g.day) s.streak = 0;
            s.streak++;
            s.best = Math.max(s.best, s.streak);
            s.dist[g.guesses.length - 1]++;
        } else s.streak = 0;
        s.lastDay = g.day;
        storage.set(KEYS.stats, stats);
    }
    function renderPanel() {
        const s = stats[statKey()] || { played: 0, won: 0, streak: 0, best: 0, dist: [0, 0, 0, 0, 0, 0] };
        ui.statsTitle.textContent = `· ${prefs.mode === "dia" ? "palavra do dia" : "treino"}, ${prefs.len} letras`;
        const pct = s.played ? Math.round((s.won / s.played) * 100) : 0;
        const cell = (v, l) => `<div><strong>${v}</strong><span>${l}</span></div>`;
        ui.stats.innerHTML = cell(s.played, "jogos") + cell(`${pct}%`, "vitórias") + cell(s.streak, "seguidas") + cell(s.best, "melhor sequência");
        const max = Math.max(1, ...s.dist);
        ui.dist.innerHTML = s.dist.map((v, i) => `<div class="bar-row"><span>${i + 1}</span><span class="bar${g.done && g.won && g.guesses.length === i + 1 ? " hoje" : ""}" style="width:${Math.max(8, (v / max) * 100)}%">${v}</span></div>`).join("")
            + (prefs.mode === "dia" && g.done ? '<p class="next">Próxima palavra do dia em <strong id="next-in"></strong></p>' : "");
        const daily = prefs.mode === "dia";
        ui.newBtn.textContent = daily ? "🎯 Ir para o Treino" : "Nova palavra";
        ui.hint.hidden = daily;
        ui.hintLeft.textContent = `(${2 - g.hints.length})`;
        ui.hint.disabled = g.done || g.hints.length >= 2;
        ui.share.disabled = !g.done;
        if (!g.done) setStatus(`Tentativa ${Math.min(g.guesses.length + 1, TRIES)} de ${TRIES} · ${g.len} letras${prefs.hard === "1" ? " · modo difícil" : ""}.`);
        tickNext();
    }
    function tickNext() {
        const el = document.getElementById("next-in");
        if (!el) return;
        const d = new Date(), t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
        const h = Math.floor(t / 3600000), m = Math.floor((t % 3600000) / 60000), sec = Math.floor((t % 60000) / 1000);
        el.textContent = `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    }
    setInterval(tickNext, 1000);

    async function share() {
        if (!g.done) return;
        const contrast = prefs.cores === "contraste";
        const sq = { certo: contrast ? "🟧" : "🟩", lugar: contrast ? "🟦" : "🟨", nao: "⬛" };
        const grid = g.guesses.map((guess) => evaluate(guess, g.key).map((s) => sq[s]).join("")).join("\n");
        const title = `Palavra do Dino ${prefs.mode === "dia" ? `#${g.day + 1}` : "(treino)"} · ${g.len} letras · ${g.won ? g.guesses.length : "X"}/${TRIES}${prefs.hard === "1" ? "*" : ""}`;
        const url = new URL("../", location.href).href;
        const text = `${title}\n${grid}\n`;
        if (navigator.share) { try { await navigator.share({ text, url }); return; } catch { /* cancelado */ } }
        try { await navigator.clipboard.writeText(`${text}${url}`); toast("Resultado copiado! Cole no WhatsApp ou onde quiser."); }
        catch { toast("Não consegui copiar."); }
    }

    const toastEl = document.createElement("div");
    toastEl.className = "toast";
    document.body.append(toastEl);
    let toastTimer = 0;
    function toast(text) { toastEl.textContent = text; toastEl.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600); }
    function confetti() {
        const box = $("confetti");
        const colors = ["#34d399", "#e8913a", "#a7f3d0", "#f6c453", "#60a5fa", "#fff"];
        box.innerHTML = Array.from({ length: 90 }, () => `<span style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};
            --drift:${(Math.random() - 0.5) * 200}px;--spin:${Math.random() * 900}deg;animation-duration:${2.2 + Math.random() * 1.8}s;animation-delay:${Math.random() * 0.6}s"></span>`).join("");
        setTimeout(() => (box.innerHTML = ""), 4800);
    }

    // =================================================================
    // Entrada
    // =================================================================
    ui.keyboard.addEventListener("click", (e) => {
        const k = e.target.closest(".key")?.dataset.k;
        if (!k) return;
        audio.ensure();
        if (k === "ENTER") submit(); else if (k === "BACK") backspace(); else typeLetter(k);
    });
    ui.grid.addEventListener("click", (e) => {
        const t = e.target.closest(".row.ativa .tile");
        if (!t || g.done) return;
        g.pos = Number(t.dataset.k);
        paintCurrent();
    });
    window.addEventListener("keydown", (e) => {
        if (e.target.closest?.("select, input") || e.ctrlKey || e.metaKey || e.altKey) return;
        audio.ensure();
        if (e.key === "Enter") { e.preventDefault(); submit(); }
        else if (e.key === "Backspace") { e.preventDefault(); backspace(); }
        else if (e.key === "ArrowLeft") { g.pos = Math.max(0, g.pos - 1); paintCurrent(); }
        else if (e.key === "ArrowRight") { g.pos = Math.min(g.len - 1, g.pos + 1); paintCurrent(); }
        else if (e.key === "Delete") { g.cur[g.pos] = ""; paintCurrent(); }
        else {
            const ch = norm(e.key);
            if (ch.length === 1) typeLetter(ch);
        }
    });
    ui.newBtn.addEventListener("click", () => {
        if (prefs.mode === "dia") { prefs.mode = "treino"; ui.mode.value = "treino"; storage.set(KEYS.prefs, prefs); startGame(); return; }
        startGame(true);
    });
    ui.hint.addEventListener("click", useHint);
    ui.share.addEventListener("click", share);
    const updateSound = () => { ui.sound.textContent = audio.enabled ? "🔊" : "🔇"; };
    ui.sound.addEventListener("click", () => { audio.enabled = !audio.enabled; storage.set(KEYS.sound, audio.enabled); updateSound(); });

    const bind = (el, key, then) => {
        el.value = prefs[key];
        el.addEventListener("change", () => { prefs[key] = el.value; storage.set(KEYS.prefs, prefs); then(); el.blur(); });
    };
    bind(ui.mode, "mode", () => startGame());
    bind(ui.len, "len", () => startGame());
    bind(ui.hard, "hard", () => renderPanel());
    bind(ui.aceitas, "aceitas", () => {});
    bind(ui.cores, "cores", () => { document.body.dataset.cores = prefs.cores; });
    document.body.dataset.cores = prefs.cores;
    updateSound();
    startGame();
})();
