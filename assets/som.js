/* ========================================================
   DinoGames — som.js
   Cuidados com o som de todos os jogos, os mesmos do Siga o
   Dino. Deve ser carregado antes do script do jogo: troca o
   AudioContext do navegador por um igual, mas com:

   - saída comum: filtro que arredonda os agudos e tira um
     pouco da faixa que mais incomoda o ouvido (sons "de apito"
     ficam menos estridentes) + compressor contra picos +
     limitador no fim (muitos sons juntos não distorcem);
   - som parado no meio (stop) sai em 12 ms, não num corte
     seco (o corte no meio da onda é o estalo/ruído);
   - aba escondida, tela apagando, saindo do jogo ou o sistema
     interrompendo o áudio (ligação, alarme, outro app): a
     saída desce a zero antes e sobe devagar na volta;
   - suspend()/close() do jogo esperam a saída chegar a zero;
   - no celular: buffers de áudio maiores (menos falhas quando
     o aparelho se ocupa) e um sinal grave baixíssimo, que não
     se ouve, para o alto-falante não desligar no silêncio e
     estalar ao religar.
   ======================================================== */
(() => {
    "use strict";
    const Native = window.AudioContext || window.webkitAudioContext;
    if (!Native || Native.__dinoSafe) return;

    const phone = !!window.matchMedia?.("(pointer: coarse)").matches;
    const FADE = 0.012; // s: rampa ao parar um som no meio
    const LEVEL = 0.9;  // volume da saída comum
    const contexts = new Set();
    const nativeConnect = AudioNode.prototype.connect;
    const nativeDisconnect = AudioNode.prototype.disconnect;
    const Scheduled = window.AudioScheduledSourceNode;

    class SafeAudioContext extends Native {
        constructor(options) {
            super(options ?? (phone ? { latencyHint: "playback" } : undefined));
            const real = super.destination;
            // Saída comum: entrada → corte suave da faixa estridente → agudos arredondados
            // → compressor → volume → limitador → alto-falante
            const input = this.createGain();
            const presence = this.createBiquadFilter();
            presence.type = "peaking";
            presence.frequency.value = 3000;
            presence.Q.value = 0.9;
            presence.gain.value = -4;
            const soften = this.createBiquadFilter();
            soften.type = "lowpass";
            soften.frequency.value = 5200;
            soften.Q.value = 0.6;
            const comp = this.createDynamicsCompressor();
            comp.threshold.value = -16;
            comp.ratio.value = 3.5;
            comp.attack.value = 0.005;
            comp.release.value = 0.2;
            const master = this.createGain();
            master.gain.value = LEVEL;
            const limit = this.createDynamicsCompressor();
            limit.threshold.value = -3;
            limit.knee.value = 0;
            limit.ratio.value = 20;
            limit.attack.value = 0.002;
            limit.release.value = 0.12;
            [input, presence, soften, comp, master].reduce((a, b) => nativeConnect.call(a, b));
            nativeConnect.call(master, limit);
            nativeConnect.call(limit, real);
            this.__in = input;
            this.__master = master;
            this.__held = false;
            if (phone) {
                const hum = this.createOscillator();
                const hg = this.createGain();
                hum.frequency.value = 30;
                hg.gain.value = 0.0008;
                nativeConnect.call(hum, hg);
                nativeConnect.call(hg, master);
                hum.start();
            }
            this.addEventListener("statechange", () => this.__stateChanged());
            contexts.add(this);
        }
        get destination() {
            return this.__in || super.destination;
        }
        /** Leva a saída comum a `to` em ~`secs` segundos; devolve quando termina (tempo do áudio). */
        __masterTo(to, secs = 0.03) {
            const g = this.__master.gain;
            const now = this.currentTime;
            g.cancelScheduledValues(now);
            g.setTargetAtTime(to, now, Math.max(0.002, secs / 5));
            return now + secs;
        }
        __stateChanged() {
            const g = this.__master.gain;
            const now = this.currentTime;
            if (this.state === "running") {
                if (!this.__held) return;
                this.__held = false;
                g.cancelScheduledValues(now);
                g.setValueAtTime(0, now);
                g.setTargetAtTime(document.hidden ? 0 : LEVEL, now + 0.06, 0.02); // os sons antigos somem antes
            } else if (this.state !== "closed" && !this.__held) {
                this.__held = true;
                g.cancelScheduledValues(now);
                g.setValueAtTime(0, now); // parado: na volta sobe em rampa
            }
        }
        // O jogo desliga o áudio: primeiro a saída desce a zero, depois desliga de fato
        suspend() {
            if (this.state !== "running") return super.suspend();
            const end = this.__masterTo(0, 0.03);
            return new Promise((r) => setTimeout(r, (end - this.currentTime) * 1000 + 25)).then(() => {
                this.__held = true;
                return super.suspend();
            });
        }
        resume() {
            return super.resume().then((v) => {
                if (!document.hidden) {
                    this.__held = false;
                    this.__masterTo(LEVEL, 0.06);
                }
                return v;
            });
        }
        close() {
            contexts.delete(this);
            if (this.state !== "running") return super.close();
            this.__masterTo(0, 0.03);
            return new Promise((r) => setTimeout(r, 55)).then(() => super.close());
        }
    }
    SafeAudioContext.__dinoSafe = true;
    window.AudioContext = SafeAudioContext;
    if (window.webkitAudioContext) window.webkitAudioContext = SafeAudioContext;

    // ----- Som parado no meio: sai numa rampa curta em vez de um corte seco -----
    // Cada oscilador / som gravado ganha um "fader" próprio entre ele e o destino.
    if (Scheduled) {
        const faderOf = (src) => {
            if (!src.__fader) {
                const f = src.context.createGain();
                nativeConnect.call(src, f);
                src.__fader = f;
            }
            return src.__fader;
        };
        AudioNode.prototype.connect = function (dest, ...rest) {
            if (this instanceof Scheduled && dest instanceof AudioNode && this.context instanceof SafeAudioContext) {
                nativeConnect.call(faderOf(this), dest, ...rest);
                return dest;
            }
            return nativeConnect.call(this, dest, ...rest);
        };
        AudioNode.prototype.disconnect = function (...args) {
            if (this.__fader && (args.length === 0 || args[0] instanceof AudioNode)) {
                try { return nativeDisconnect.apply(this.__fader, args); } catch { /* não estava ligado */ }
                if (args.length === 0) return nativeDisconnect.call(this);
                return undefined;
            }
            return nativeDisconnect.apply(this, args);
        };
        const nativeStop = Scheduled.prototype.stop;
        Scheduled.prototype.stop = function (when = 0) {
            const f = this.__fader;
            if (!f) return nativeStop.call(this, when);
            const ctx = this.context;
            const t = Math.max(when || 0, ctx.currentTime);
            nativeStop.call(this, t + FADE + 0.004); // dá erro (como antes) se ainda não começou
            const g = f.gain;
            g.cancelScheduledValues(t);
            g.setValueAtTime(1, t);
            g.linearRampToValueAtTime(0, t + FADE);
            return undefined;
        };
    }

    // ----- Aba escondida / saindo do jogo: a saída desce a zero; na volta sobe devagar -----
    const all = (fn) => contexts.forEach((c) => { if (c.state !== "closed") fn(c); });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) all((c) => c.__masterTo(0, 0.03));
        else all((c) => { if (c.state === "running" && !c.__held) c.__masterTo(LEVEL, 0.08); });
    });
    window.addEventListener("pagehide", () => all((c) => c.__masterTo(0, 0.02)));
    window.addEventListener("pageshow", (e) => { if (e.persisted) all((c) => c.__masterTo(LEVEL, 0.08)); });
    // Clicou para sair (link para o início ou outro jogo): já começa a baixar
    document.addEventListener("click", (e) => {
        const a = e.target.closest?.("a[href]");
        if (a && !a.target && !e.defaultPrevented && a.origin === location.origin && a.pathname !== location.pathname) all((c) => c.__masterTo(0, 0.03));
    }, true);

    // ----- Sons gravados (arquivos .wav/.mp3) pela mesma saída comum -----
    // Antes iam por <audio>: sem os filtros, e repetir o som com currentTime = 0 cortava o
    // anterior no meio da onda (estalo). Aqui cada vez é uma voz nova; a mais antiga do mesmo
    // som sai numa rampa curta quando passa do limite.
    let shared = null;
    const buffers = new Map();
    const voices = new Map();
    const sharedCtx = () => {
        if (!shared) {
            try { shared = new SafeAudioContext(); } catch { return null; }
        }
        if (shared.state === "suspended" && !document.hidden) shared.resume().catch(() => {});
        return shared;
    };
    const load = (url) => {
        if (!buffers.has(url)) {
            const ctx = sharedCtx();
            if (!ctx) return Promise.reject(new Error("sem áudio"));
            const p = fetch(url).then((r) => r.arrayBuffer()).then((data) => new Promise((ok, bad) => ctx.decodeAudioData(data, ok, bad)));
            p.catch(() => buffers.delete(url));
            buffers.set(url, p);
        }
        return buffers.get(url);
    };
    const play = (url, { volume = 1, rate = 1, max = 4 } = {}) => {
        const ctx = sharedCtx();
        if (!ctx) {
            const a = new Audio(url);
            a.volume = Math.min(1, volume);
            a.play().catch(() => {});
            return;
        }
        load(url).then((buf) => {
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = rate;
            const g = ctx.createGain();
            g.gain.value = volume;
            src.connect(g).connect(ctx.destination);
            const list = voices.get(url) || [];
            while (list.length >= max) { try { list.shift().stop(); } catch { /* já acabou */ } }
            list.push(src);
            voices.set(url, list);
            src.onended = () => { const i = list.indexOf(src); if (i >= 0) list.splice(i, 1); };
            src.start(ctx.currentTime + 0.005);
        }).catch(() => {});
    };
    // O navegador só libera o áudio depois de um toque ou tecla
    const unlock = () => { if (shared && shared.state === "suspended" && !document.hidden) shared.resume().catch(() => {}); };
    ["pointerdown", "keydown", "touchend"].forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));

    window.DinoSom = { play, load, context: sharedCtx };
})();
