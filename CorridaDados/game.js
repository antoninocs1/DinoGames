/* =====================================================================
   Corrida dos Dados — tela, dados, animação dos carros e sons
   As regras ficam em engine.js e o desenho da pista em track.js.
   ===================================================================== */
(() => {
    "use strict";

    const E = window.CorridaEngine;
    const { build, CELL_INFO } = window.CorridaTrack;
    const $ = (id) => document.getElementById(id);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
    };
    const PREFS_KEY = "corrida-dados-prefs";
    const SCORE_KEY = "corrida-dados-score";
    const CPU_NAMES = ["", "Dino", "Cat", "Dog"]; // o carrinho 1 é sempre de uma pessoa

    // =================================================================
    // Sons (Web Audio, sintetizados)
    // =================================================================
    const audio = {
        ctx: null,
        enabled: true,
        ensure() {
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                this.ctx = new AC();
            }
            if (this.ctx.state === "suspended") this.ctx.resume();
            return this.ctx;
        },
        tone(freq, seconds, { to = freq, gain = 0.07, delay = 0, wave = "sine" } = {}) {
            if (!this.enabled) return;
            const ctx = this.ensure();
            if (!ctx) return;
            const t = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = wave;
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
            osc.connect(g).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + seconds + 0.05);
        },
        notes(list, gap, options) { list.forEach((f, i) => this.tone(f, 0.26, { ...options, delay: i * gap })); },
        dice() { for (let i = 0; i < 7; i++) this.tone(240 + Math.random() * 220, 0.05, { gain: 0.06, wave: "triangle", delay: i * i * 0.014 }); },
        step(k) { this.tone(196 + Math.min(k, 18) * 9, 0.07, { gain: 0.045, wave: "triangle" }); },
        turbo() { this.tone(180, 0.55, { to: 720, gain: 0.06, wave: "sawtooth" }); },
        oleo() { this.tone(620, 0.6, { to: 170, gain: 0.06, wave: "triangle" }); },
        bandeira() { this.notes([392, 330, 262], 0.16, { wave: "triangle" }); },
        box() { this.notes([294, 440, 294, 440], 0.09, { gain: 0.04, wave: "square" }); },
        estrela() { this.notes([659, 784, 988], 0.08); },
        surpresa() { this.notes([440, 554, 440, 659], 0.08, { gain: 0.05 }); },
        volta() { this.notes([523, 784], 0.1); },
        win() { this.notes([523, 659, 784, 1047, 784, 1047], 0.13); },
        end() { this.notes([392, 494, 587, 784], 0.13, { gain: 0.06 }); },
    };

    // =================================================================
    // Preferências, nomes e vitórias guardadas
    // =================================================================
    const DEFAULTS = {
        humans: "1", dice: "2", cars: "4", laps: "3", shape: "oval", cells: "classica",
        nitro: "sim", theme: "dia", speed: "normal", names: [], sound: true,
    };
    const prefs = Object.assign({}, DEFAULTS, storage.get(PREFS_KEY) || {});
    if (!Array.isArray(prefs.names)) prefs.names = [];
    audio.enabled = prefs.sound !== false;
    const savePrefs = () => storage.set(PREFS_KEY, prefs);
    const saved = storage.get(SCORE_KEY) || {};
    const wins = saved.wins || {};
    const records = saved.records || {};

    const carCount = () => Number(prefs.cars);
    const humanCount = () => Number(prefs.humans);
    const isHuman = (i) => i < humanCount();
    /** Com uma pessoa só, as mensagens falam com "você". */
    const isYou = (i) => i === 0 && humanCount() === 1 && !(prefs.names[0] || "").trim();
    const nameOf = (i) => (isHuman(i)
        ? (prefs.names[i] || "").trim() || (humanCount() === 1 ? "Você" : `Jogador ${i + 1}`)
        : CPU_NAMES[i]);
    const escapeHtml = (s) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    // =================================================================
    // Estado
    // =================================================================
    let race = null;
    let scene = null;
    let shown = [];         // posição de cada carro na tela (anda durante a animação)
    let turn = 0;           // de quem é a vez na tela
    let parked = [];        // carros no box, na tela
    let busy = false;
    let armed = false;      // nitro ligado para a próxima jogada
    let token = 0;          // muda a cada corrida: cancela animações e o computador
    let portrait = false;
    let sumText = "";       // soma da jogada, no lugar da "Volta" enquanto o carro anda

    const pace = () => (prefs.speed === "rapido" ? 0.45 : 1);
    const sleep = (ms) => new Promise((done) => setTimeout(done, ms * pace()));

    const newRace = () => {
        const my = ++token;
        const first = Math.floor(Math.random() * carCount());
        race = E.createRace({
            cars: carCount(), laps: Number(prefs.laps), dice: Number(prefs.dice),
            cells: E.makeCells(prefs.cells), nitro: prefs.nitro === "sim", first,
        });
        shown = race.pos.slice();
        parked = race.pos.map(() => false);
        turn = first;
        busy = false;
        armed = false;
        $("overlay").hidden = true;
        $("log").replaceChildren();
        sumText = "";
        drawScene();
        buildDice();
        renderLegend();
        render();
        fitCenter(); // agora com os dados e os botões na tela
        log(first, isYou(first) ? "No sorteio, você larga primeiro!" : `No sorteio, <b>${escapeHtml(nameOf(first))}</b> larga primeiro!`);
        startTurn(my);
    };

    const drawScene = () => {
        portrait = $("frame").clientWidth < 560;
        scene = build($("board"), { shape: prefs.shape, portrait, cells: race.cells, cars: race.cars });
        const [x, y] = scene.track.center;
        $("center").style.left = `${x * 100}%`;
        $("center").style.top = `${y * 100}%`;
        shown.forEach((p, i) => scene.setCar(i, p));
        fitCenter();
    };

    /**
     * Ajusta o miolo ao espaço entre os números das casas: procura o maior dado que cabe (até 60 px),
     * encolhendo antes os textos e botões (--k) e subindo ou descendo um pouco o conjunto.
     */
    const fitCenter = () => {
        const center = $("center"), lap = $("lap"), row = $("dice-row");
        const actions = center.querySelector(".center-actions");
        const box = $("frame").getBoundingClientRect();
        if (!box.width || !dice.length) return;
        const [cx, cy] = scene.track.center;
        const x = box.left + cx * box.width;
        center.style.top = `${cy * 100}%`;
        const numbers = [...$("board").querySelectorAll(".cell-number")].map((el) => el.getBoundingClientRect());
        const GAP = 2;
        const shifts = [0, -0.02, 0.02, -0.04, 0.04, -0.06, 0.06, -0.08, 0.08, 0.1, 0.12, 0.14].map((v) => v * box.height);
        const biggest = Math.round(Math.min(60, Math.max(46, box.width * 0.08))); // nem miúdo, nem tomando a pista
        for (let die = biggest; die >= 30; die -= 2) {
            for (const k of [1, 0.85, 0.7, 0.55]) {
                center.style.setProperty("--die", `${die}px`);
                center.style.setProperty("--k", k);
                // Cada linha com a sua largura; a do texto conta com a maior soma ("6 + 6 + 6 = 18").
                const lines = [[lap, parseFloat(getComputedStyle(lap).fontSize) * 7.6],
                    [row, die * (dice.length * 1.26 - 0.26) * 1.1], [actions, actions.offsetWidth]]
                    .map(([el, width]) => ({ r: el.getBoundingClientRect(), half: width / 2 + GAP }));
                const dy = shifts.find((d) => !numbers.some((n) => lines.some(({ r, half }) =>
                    x - half < n.right && x + half > n.left && r.top + d - GAP < n.bottom && r.bottom + d + GAP > n.top)));
                if (dy === undefined) continue;
                center.style.top = `calc(${cy * 100}% + ${dy.toFixed(1)}px)`;
                return;
            }
        }
    };

    // =================================================================
    // Dados em 3D
    // =================================================================
    const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
    const FACES = { 1: "", 6: "rotateY(180deg)", 3: "rotateY(90deg)", 4: "rotateY(-90deg)", 5: "rotateX(90deg)", 2: "rotateX(-90deg)" };
    const SHOW = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
    let dice = [];

    const makeDie = (nitro) => {
        const el = document.createElement("div");
        el.className = `die${nitro ? " nitro" : ""}`;
        el.innerHTML = `<div class="tilt"><div class="cube">${Object.entries(FACES).map(([v, turnTo]) =>
            `<div class="face" style="transform:${turnTo} translateZ(calc(var(--die) / 2))">${PIPS[v].map((n) =>
                `<i style="grid-area:${Math.ceil(n / 3)}/${(n - 1) % 3 + 1}"></i>`).join("")}</div>`).join("")}</div></div>`;
        return { el, cube: el.querySelector(".cube"), turns: 0 };
    };
    const setDie = (die, value) => {
        const [x, y] = SHOW[value];
        die.cube.style.transform = `rotateX(${x + die.turns * 360}deg) rotateY(${y + die.turns * 360}deg)`;
    };
    /** Dados na mesa: os da corrida e, com o nitro ligado, um laranja a mais. */
    const buildDice = () => {
        const want = race.dice + (armed ? 1 : 0);
        if (want < dice.length || !dice.length || dice.length < race.dice) {
            dice = [];
            $("dice-row").replaceChildren();
        }
        while (dice.length < want) {
            const die = makeDie(dice.length >= race.dice);
            dice.push(die);
            setDie(die, 1 + Math.floor(Math.random() * 6));
            $("dice-row").append(die.el);
        }
        fitCenter();
    };

    const dropNitroDie = () => {
        if (dice.length <= race.dice) return;
        dice.pop().el.remove();
        fitCenter();
    };

    // =================================================================
    // Tela
    // =================================================================
    const color = (i) => `var(--c${i})`;

    const render = () => {
        renderPlayers();
        renderCenter();
        renderStatus();
        scene.carEls.forEach((el, i) => el.classList.toggle("ativo", !E.isOver(race) && i === turn));
        $("btn-sound").textContent = audio.enabled ? "🔊" : "🔇";
        $("btn-sound").setAttribute("aria-pressed", String(!audio.enabled));
    };

    const renderPlayers = () => {
        const places = E.places(shown.map(Math.round));
        const box = $("players");
        box.classList.toggle("dois", race.cars === 2);
        box.innerHTML = shown.map((exact, i) => {
            const p = Math.round(exact);
            const info = parked[i] ? "🔧 no box" : p >= race.goal ? "🏁 chegou!" : `<span class="lap-info">Volta </span>${E.lapOf(race, p)}/${race.laps} · casa ${p % E.CELLS}`;
            const active = !E.isOver(race) && i === turn;
            return `<div class="player c${i}${active ? " ativo" : ""}">
                <span class="badge">${i + 1}</span>
                <span class="who"><strong>${escapeHtml(nameOf(i))}${isHuman(i) ? "" : " 💻"}</strong><small>${info}${race.nitro[i] ? ` · ${"🔥".repeat(race.nitro[i])}` : ""}</small></span>
                <span class="place">${places[i]}º</span>
                <span class="progress"><i style="width:${p / race.goal * 100}%"></i></span>
            </div>`;
        }).join("");
    };

    const canPlay = () => !busy && !E.isOver(race) && isHuman(turn);

    const renderCenter = () => {
        const lead = Math.round(Math.max(...shown));
        $("lap").textContent = E.isOver(race) ? "🏁 Chegada!" : sumText || `Volta ${E.lapOf(race, lead)} de ${race.laps}`;
        const rollBtn = $("btn-roll"), nitroBtn = $("btn-nitro");
        rollBtn.style.setProperty("--pc", color(turn));
        rollBtn.disabled = !canPlay();
        rollBtn.textContent = canPlay() ? "🎲 Jogar" : E.isOver(race) ? "Fim" : "Aguarde…";
        const left = race.nitro[turn];
        nitroBtn.hidden = prefs.nitro !== "sim";
        nitroBtn.disabled = !canPlay() || !left;
        nitroBtn.textContent = `🔥 ${isHuman(turn) ? left : 0}`;
        nitroBtn.setAttribute("aria-label", `Nitro: um dado a mais nesta jogada (restam ${left})`);
        nitroBtn.setAttribute("aria-pressed", String(armed));
    };

    const say = (text, car = turn) => {
        $("status").style.setProperty("--pc", color(car));
        $("status").textContent = text;
    };
    const renderStatus = () => {
        if (E.isOver(race) || busy) return;
        if (!isHuman(turn)) say(`Vez de ${nameOf(turn)}…`);
        else if (armed) say("Nitro ligado: um dado a mais nesta jogada!");
        else say(isYou(turn) ? "Sua vez! Jogue os dados." : `Vez de ${nameOf(turn)}. Jogue os dados!`);
    };

    /** Histórico: o mais novo em cima. html já vem com os nomes escapados. */
    const log = (car, html) => {
        const li = document.createElement("li");
        li.className = `c${car}`;
        li.innerHTML = html;
        $("log").prepend(li);
        $("log").scrollTop = 0;
        while ($("log").children.length > 60) $("log").lastChild.remove();
    };

    const renderLegend = () => {
        const types = Object.keys(CELL_INFO).filter((t) => race.cells.includes(t));
        $("legend-card").hidden = !types.length;
        $("legend").innerHTML = types.map((t) => {
            const c = CELL_INFO[t];
            return `<li><i style="--cell:${c.color}">${c.icon}</i><span><b>${c.name}:</b> ${c.text}</span></li>`;
        }).join("");
    };

    // =================================================================
    // Jogada
    // =================================================================
    const startTurn = async (my) => {
        if (my !== token || E.isOver(race) || isHuman(turn)) return;
        await sleep(700);
        if (my !== token) return;
        play(E.cpuUsesNitro(race));
    };

    /** Leva o carro de from a to; conta as casas com som e pode girar (óleo). */
    const drive = (my, car, from, to, { perCell = 150, spins = 0, ticks = true } = {}) => new Promise((done) => {
        const total = calm.matches ? 1 : Math.max(320, Math.abs(to - from) * perCell) * pace();
        const begin = performance.now();
        let last = from;
        const frame = (now) => {
            if (my !== token) { done(false); return; }
            const t = Math.min(1, Math.max(0, (now - begin) / total));
            const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
            shown[car] = from + (to - from) * ease;
            scene.setCar(car, shown[car], spins * 360 * ease);
            const cell = Math.round(shown[car]);
            if (cell !== last) {
                if (ticks) audio.step(Math.abs(cell - from));
                if (to > from && Math.floor(cell / E.CELLS) > Math.floor(last / E.CELLS) && cell < race.goal) audio.volta();
                last = cell;
                renderPlayers();
            }
            if (t < 1) requestAnimationFrame(frame);
            else { shown[car] = to; scene.setCar(car, to); renderPlayers(); done(true); }
        };
        requestAnimationFrame(frame);
    });

    const flashCell = (pos) => {
        const el = scene.cellEls[pos % E.CELLS];
        el.classList.remove("agora");
        void el.getBoundingClientRect(); // recomeça a animação
        el.classList.add("agora");
    };

    /** Mostra um acontecimento da jogada. Devolve false se a corrida mudou no meio. */
    const showEvent = async (my, ev) => {
        const { car } = ev;
        const you = isYou(car);
        const who = you ? "Você" : nameOf(car);
        const bold = `<b>${escapeHtml(who)}</b>`;
        const tell = (rest) => { say(`${who} ${rest}`, car); log(car, `${bold} ${rest}`); };
        const el = scene.carEls[car];
        switch (ev.type) {
            case "andar":
                await drive(my, car, ev.from, ev.to);
                break;
            case "turbo":
                flashCell(ev.from);
                audio.turbo();
                tell("🚀 pegou o turbo: mais 2 casas!");
                el.classList.add("turbo");
                await sleep(350);
                await drive(my, car, ev.from, ev.to, { perCell: 190, ticks: false });
                el.classList.remove("turbo");
                break;
            case "oleo":
                flashCell(ev.from);
                audio.oleo();
                tell("🛢️ derrapou no óleo e voltou 2 casas.");
                await sleep(200);
                await drive(my, car, ev.from, ev.to, { perCell: 420, spins: -2, ticks: false });
                break;
            case "bandeira":
                flashCell(ev.from);
                audio.bandeira();
                tell("🚩 pegou a bandeira e retornou para o início da volta.");
                await sleep(500);
                await drive(my, car, ev.from, ev.to, { perCell: 75, ticks: false });
                break;
            case "box":
                flashCell(race.pos[car]);
                audio.box();
                parked[car] = true;
                tell("🔧 parou no box: fica uma vez sem jogar.");
                await sleep(900);
                break;
            case "estrela":
                flashCell(race.pos[car]);
                audio.estrela();
                tell("⭐ parou na estrela!");
                await sleep(600);
                break;
            case "surpresa":
                flashCell(race.pos[car]);
                audio.surpresa();
                tell(`❓ parou na surpresa: ${CELL_INFO[ev.result].name.toLowerCase()}!`);
                await sleep(900);
                break;
            case "de-novo": {
                const why = ev.dice ? (race.dice === 2 ? "dados iguais" : "tirou 6") : "estrela";
                say(`${who} joga de novo (${why})!`, car);
                log(car, `${bold} joga de novo (${why})!`);
                await sleep(500);
                break;
            }
            case "parado":
                parked[car] = false;
                say(`${who} saiu do box e volta na próxima vez.`, car);
                log(car, `🔧 ${bold} ficou esta vez no box.`);
                await sleep(800);
                break;
        }
        return my === token;
    };

    const play = async (useNitro) => {
        if (busy || E.isOver(race)) return;
        const my = token;
        const car = turn;
        busy = true;
        armed = useNitro && race.nitro[car] > 0;
        buildDice();
        const withNitro = armed;
        const rolled = E.roll(race, withNitro);
        sumText = "";
        render();
        say(`${isYou(car) ? "Você" : nameOf(car)} ${withNitro ? "ligou o nitro 🔥" : "jogou…"}`, car);

        audio.dice();
        const values = rolled.nitro ? [...rolled.values, rolled.nitro] : rolled.values;
        // Lê o estado atual para o dado do nitro, recém-criado, também girar.
        void $("dice-row").offsetWidth;
        dice.forEach((die, i) => {
            die.cube.style.transitionDuration = `${(0.8 + i * 0.12) * pace()}s`;
            die.turns += 2;
            setDie(die, values[i]);
        });
        await sleep(1000);
        if (my !== token) return;

        const sum = values.length > 1 ? `${values.join(" + ")} = ${rolled.total}` : String(rolled.total);
        const houses = plural(rolled.total, "casa", "casas");
        sumText = values.length > 1 ? sum : houses;
        $("lap").textContent = sumText;
        say(`${isYou(car) ? "Você tirou" : `${nameOf(car)} tirou`} ${rolled.total}.`, car);
        log(car, `<b>${escapeHtml(nameOf(car))}</b> tirou ${values.join(" + ")}${withNitro ? " 🔥" : ""} e andou ${houses}.`);
        const goal = Math.min(race.goal, race.pos[car] + rolled.total);
        scene.setTarget(goal % E.CELLS, color(car));
        if (withNitro) scene.carEls[car].classList.add("turbo");

        const events = E.resolve(race, rolled);
        for (const ev of events) {
            const same = await showEvent(my, ev);
            if (!same) return;
            if (ev.type === "andar") {
                scene.setTarget(null);
                scene.carEls[car].classList.remove("turbo");
            }
        }
        armed = false;
        busy = false;
        sumText = "";
        turn = race.turn;
        if (E.isOver(race)) { finish(my); return; }
        await sleep(250);
        if (my !== token) return;
        dropNitroDie();
        render();
        startTurn(my);
    };

    const humanPlay = () => {
        audio.ensure();
        if (canPlay()) play(armed);
    };
    const toggleNitro = () => {
        if (!canPlay() || !race.nitro[turn]) return;
        armed = !armed;
        if (armed) buildDice(); else dropNitroDie();
        audio.tone(armed ? 330 : 440, 0.16, { to: armed ? 660 : 260, gain: 0.05 });
        render();
    };

    // =================================================================
    // Chegada e vitórias
    // =================================================================
    const scoreKey = () => `${prefs.humans}p-${prefs.cars}c`;
    const recordKey = () => [prefs.dice, prefs.laps, prefs.cells, prefs.nitro].join("-");

    const finish = (my) => {
        const w = race.winner;
        const key = scoreKey();
        wins[key] = wins[key] || [0, 0, 0, 0];
        wins[key][w]++;
        // Ranking: contra o computador vale para quem está jogando; entre pessoas, só quem escreveu o nome.
        for (let i = 0; i < humanCount(); i++) {
            const name = (prefs.names[i] || "").trim();
            if (name || humanCount() === 1) window.DinoRanking?.result("corrida-dados", humanCount() === 1 ? "Contra o computador" : "Entre jogadores", i === w ? "v" : "d", { name });
        }
        const rolls = race.rolls[w];
        const old = records[recordKey()];
        const record = isHuman(w) && (!old || rolls < old);
        if (record) records[recordKey()] = rolls;
        storage.set(SCORE_KEY, { wins, records });
        render();
        renderScore();

        const you = isYou(w);
        const title = you ? "Você venceu!" : `${nameOf(w)} venceu!`;
        const inPlays = `em ${plural(rolls, "jogada", "jogadas")}`;
        say(`🏁 ${title}`, w);
        log(w, `🏁 <b>${escapeHtml(you ? "Você" : nameOf(w))}</b> venceu ${inPlays}!`);
        if (isHuman(w)) { audio.win(); confetti(); } else audio.end();

        $("overlay-icon").textContent = isHuman(w) ? "🏆" : "🏁";
        $("overlay-title").textContent = title;
        $("overlay-text").textContent = isHuman(w)
            ? `Cruzou a chegada ${inPlays}.${record && old ? " Novo recorde!" : ""}`
            : "Boa corrida! Que tal a revanche?";
        const places = E.places(race.pos);
        $("podium").innerHTML = race.pos.map((p, i) => ({ p, i })).sort((a, b) => b.p - a.p).map(({ p, i }) =>
            `<li class="c${i}"><b>${places[i]}º</b><span>${escapeHtml(nameOf(i))}</span><small>${p >= race.goal ? "chegou" : `faltou ${plural(race.goal - p, "casa", "casas")}`}</small></li>`).join("");
        setTimeout(() => {
            if (my !== token) return;
            $("overlay").hidden = false;
            $("overlay-new").focus({ preventScroll: true });
        }, 1000);
    };

    const renderScore = () => {
        const list = wins[scoreKey()] || [0, 0, 0, 0];
        $("score").innerHTML = Array.from({ length: carCount() }, (_, i) =>
            `<div class="c${i}"><strong>${list[i]}</strong><span>${escapeHtml(nameOf(i))}</span></div>`).join("");
        const best = records[recordKey()];
        $("score-info").textContent = best
            ? `Recorde nesta corrida: vitória em ${plural(best, "jogada", "jogadas")}`
            : "Vença para marcar o primeiro recorde desta corrida.";
    };

    const confetti = () => {
        if (calm.matches) return;
        const colors = ["#e5383b", "#3b82f6", "#facc15", "#22c55e", "#ffffff"];
        for (let i = 0; i < 70; i++) {
            const s = document.createElement("span");
            s.style.left = `${Math.random() * 100}%`;
            s.style.background = colors[i % colors.length];
            s.style.setProperty("--drift", `${(Math.random() - 0.5) * 200}px`);
            s.style.setProperty("--spin", `${Math.random() * 900}deg`);
            s.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
            s.style.animationDelay = `${Math.random() * 0.4}s`;
            $("confetti").append(s);
            setTimeout(() => s.remove(), 4200);
        }
    };

    // =================================================================
    // Botões, teclado e opções
    // =================================================================
    const toggleSound = () => {
        audio.enabled = !audio.enabled;
        prefs.sound = audio.enabled;
        savePrefs();
        render();
    };
    $("btn-roll").addEventListener("click", humanPlay);
    $("btn-nitro").addEventListener("click", toggleNitro);
    $("btn-new").addEventListener("click", newRace);
    $("overlay-new").addEventListener("click", newRace);
    $("overlay-close").addEventListener("click", () => { $("overlay").hidden = true; });
    $("btn-sound").addEventListener("click", toggleSound);

    document.addEventListener("keydown", (event) => {
        if (event.target.closest?.("input, select") || event.altKey || event.metaKey || event.ctrlKey || event.repeat) return;
        const k = event.key.toLowerCase();
        if (k === " " || k === "enter") {
            // Num botão ou no "Como jogar", a tecla é do próprio controle.
            if (event.target.closest?.("button, summary")) return;
            event.preventDefault();
            humanPlay();
        } else if (k === "t") toggleNitro();
        else if (k === "n") newRace();
        else if (k === "m") toggleSound();
        else if (k === "escape") $("overlay").hidden = true;
    });

    /** "Jogadores" depende de quantos carrinhos há; os que sobram são do computador. */
    const fillHumans = () => {
        const cars = carCount();
        const label = (n) => {
            if (n === 1) return "1 (contra o computador)";
            return cars > n ? `${n} pessoas + ${cars - n} do computador` : `${n} pessoas`;
        };
        if (humanCount() > cars) prefs.humans = String(cars);
        $("humans").innerHTML = Array.from({ length: cars }, (_, i) => `<option value="${i + 1}">${label(i + 1)}</option>`).join("");
        $("humans").value = prefs.humans;
    };

    const renderNames = () => {
        $("names").innerHTML = Array.from({ length: humanCount() }, (_, i) =>
            `<label class="name-field c${i}"><span class="swatch"></span><input data-car="${i}" maxlength="14" autocomplete="off" spellcheck="false"
                aria-label="Nome do jogador ${i + 1}" placeholder="${humanCount() === 1 ? "Você" : `Jogador ${i + 1}`}" value="${escapeHtml(prefs.names[i] || "")}"></label>`).join("");
    };
    $("names").addEventListener("input", (event) => {
        prefs.names[Number(event.target.dataset.car)] = event.target.value;
        savePrefs();
        renderScore();
        render();
    });
    $("names").addEventListener("keydown", (event) => { if (event.key === "Enter") event.target.blur(); });

    const bind = (key, onChange) => {
        const el = $(key);
        el.value = prefs[key];
        if (el.selectedIndex < 0) el.value = prefs[key] = DEFAULTS[key];
        el.addEventListener("change", () => {
            prefs[key] = el.value;
            onChange();
            savePrefs();
        });
    };
    const restart = () => { fillHumans(); renderNames(); renderScore(); newRace(); };
    const applyTheme = () => { document.body.dataset.theme = prefs.theme; };
    ["cars", "dice", "laps", "cells", "nitro"].forEach((key) => bind(key, restart));
    fillHumans();
    bind("humans", restart);
    bind("shape", () => drawKeeping()); // mudar o desenho não atrapalha a corrida
    bind("theme", applyTheme);
    bind("speed", () => {});

    const drawKeeping = () => { drawScene(); render(); };
    // Girou o celular ou mudou a janela: troca entre a pista deitada e em pé.
    window.addEventListener("resize", () => {
        if (!race) return;
        if (($("frame").clientWidth < 560) !== portrait) drawKeeping();
        else fitCenter();
    });

    applyTheme();
    restart();
})();
