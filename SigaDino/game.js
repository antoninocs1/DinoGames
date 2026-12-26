/* =====================================================================
   Siga o Dino — aparelho, som e andamento da partida
   ---------------------------------------------------------------------
   Organização:
     sound     toca os botões (sons gerados ou arquivos, ver sounds.js)
               e os efeitos (início, erro, vitória)
     LOOKS     desenho do aparelho ("anel"); recebe a lista de botões e
               devolve as formas — funciona para qualquer quantidade de
               botões (4 cores, 7 notas, 12 notas…)
     partida   playback da sequência, toques do jogador e resultado
   Para um novo modelo de aparelho, acrescente uma função em LOOKS (e um
   seletor para escolhê-lo); para novos botões, veja modes.js; para
   novos sons, veja sounds.js.
   Pensado para crianças: sons sempre suaves, sem distorção.
   ===================================================================== */
(() => {
    "use strict";
    const E = window.SigaDinoEngine;
    const MODES = window.SIGA_DINO_MODES;
    const $ = (id) => document.getElementById(id);

    const PREFS_KEY = "dinogames-sigadino-prefs";
    const RECORDS_KEY = "dinogames-sigadino-records";
    const SOUND_KEY = "dinogames-sigadino-sound";

    // Modo demonstração (endereço com ?demo): toca sozinho para gravar vídeo e não guarda nada.
    const DEMO = new URLSearchParams(location.search).has("demo");
    const storage = {
        get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
        set(key, value) { if (DEMO) return; try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* indisponível */ } },
    };

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // =================================================================
    // Som (Web Audio)
    // =================================================================
    /** Opções do seletor "Som" (sons gerados e arquivos), definidas em sounds.js. */
    const SOUNDS = window.SIGA_DINO_SOUNDS;

    const sound = {
        ctx: null,
        out: null,
        timbre: "suave",
        buffers: {},   // arquivo -> AudioBuffer já decodificado (ou a Promise do carregamento)
        enabled: storage.get(SOUND_KEY) !== false,
        ensure() {
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                // No celular, os maiores buffers de áudio ("playback"): com buffers menores, quando
                // o aparelho se ocupava (a música começando, a tela desenhando, notas com pedal e
                // eco) faltavam amostras e saía um estalo. A luz das músicas compensa o atraso (lagMs).
                const phone = window.matchMedia?.("(pointer: coarse)").matches;
                this.phone = phone;
                try { this.ctx = new AC(phone ? { latencyHint: "playback" } : undefined); } catch { this.ctx = new AC(); }
                if (phone) this.MAX_VOICES = 84;
                // Folga maior que um bloco de áudio do aparelho (no celular o áudio é calculado
                // em blocos de 20 a 80 ms, adiantado): o que for agendado já cai no futuro.
                this.LEAD = Math.max(phone ? 0.06 : 0.03, 0.03 + Math.min(0.08, this.ctx.baseLatency || 0));
                // Saída comum: filtro que arredonda os agudos + compressor que evita picos +
                // limitador no fim. Sem o limitador, muitas notas soando juntas (acordes,
                // arpejos com pedal, troca de instrumento no meio da música) passavam do
                // máximo e o som saía distorcido, "arranhando".
                const ctx = this.ctx;
                const soften = ctx.createBiquadFilter();
                soften.type = "lowpass";
                soften.frequency.value = 2600;
                const comp = ctx.createDynamicsCompressor();
                comp.threshold.value = -18;
                comp.ratio.value = 4;
                const master = ctx.createGain();
                master.gain.value = 0.7;
                const limit = ctx.createDynamicsCompressor();
                limit.threshold.value = -4;
                limit.knee.value = 0;
                limit.ratio.value = 20;
                limit.attack.value = 0.002;
                limit.release.value = 0.12;
                soften.connect(comp).connect(master);
                master.connect(limit).connect(ctx.destination);
                this.out = soften;
                this.rawOut = master; // sons "raw": sem o filtro, mas ainda pelo limitador
                this.master = master;
                if (phone) {
                    // Sinal contínuo grave e baixíssimo (inaudível): no silêncio o celular desliga
                    // o amplificador do alto-falante e, ao religar na música, dava um estalo.
                    const hum = ctx.createOscillator();
                    const hg = ctx.createGain();
                    hum.frequency.value = 30;
                    hg.gain.value = 0.0008;
                    hum.connect(hg).connect(master);
                    hum.start();
                }
                ctx.onstatechange = () => this.stateChanged();
            }
            // "interrupted" = o iPhone parou o áudio (ligação, alarme, outro app tocando).
            if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") this.ctx.resume().catch(() => {});
            if (this.muted) {
                // Calado para sair (ver mute) mas a página continuou: o som volta.
                this.muted = false;
                this.masterTo(0.7, this.LEAD);
            }
            return this.ctx;
        },
        /**
         * O sistema parou ou religou o áudio (ligação chegando ou atendida, alarme, outro app
         * tocando, fone Bluetooth trocando, tela apagando). Parado, o relógio do áudio congela:
         * as notas seguintes se amontoavam e saíam todas juntas na volta (um estouro), e as
         * que soavam voltavam do meio (estalo). Agora: ao parar, a música pausa, as notas são
         * apagadas e a saída fica em zero; ao voltar, a saída sobe devagar.
         */
        held: false,
        onInterrupt: null,
        stateChanged() {
            const ctx = this.ctx;
            const g = this.master.gain;
            const now = ctx.currentTime;
            if (ctx.state === "running") {
                if (!this.held) return;
                this.held = false;
                if (this.muted) return;
                g.cancelScheduledValues(now);
                g.setValueAtTime(0, now);
                this.masterTo(0.7, this.LEAD + 0.06, 0.05); // espera as notas antigas sumirem
            } else if (ctx.state !== "closed" && !this.held) {
                this.held = true;
                this.warm = false; // na volta, a saída de som "acorda" de novo antes da música
                this.silence(0.03);
                g.cancelScheduledValues(now);
                g.setValueAtTime(0, now); // parado: não há o que suavizar; na volta sobe em rampa
                this.onInterrupt?.();
            }
        },
        // Folga (s) ao agendar cada nota: agendar exatamente em "agora" pode cair no passado
        // e cortar o começo da nota (principalmente a 1ª, com o áudio acabando de ligar).
        LEAD: 0.03,
        /**
         * Quanto (ms) o som demora para sair do alto-falante depois de agendado: a folga
         * LEAD + a latência do aparelho (no celular e no Bluetooth passa de 100 ms). A luz
         * das músicas espera esse tempo para acender junto com a nota.
         */
        lagMs() {
            const ctx = this.ctx;
            if (!ctx || !this.enabled) return 0;
            const out = ctx.outputLatency || 0;
            const base = ctx.baseLatency || 0;
            return Math.min(400, Math.round((this.LEAD + base + out) * 1000));
        },
        /**
         * Opção "Luz × som" (ms): "auto" usa lagMs; um número positivo atrasa a luz, um
         * negativo atrasa o som (para quando o som sai antes da luz).
         */
        sync: "auto",
        syncMs() {
            if (!this.enabled) return 0;
            return this.sync === "auto" ? this.lagMs() : Number(this.sync) || 0;
        },
        /**
         * Espera o áudio estar pronto antes de uma música: liga o AudioContext (resume é
         * assíncrono), espera o arquivo do som gravado carregar e, na 1ª vez, deixa a
         * saída de som "acordar" (alguns aparelhos perdem os primeiros milissegundos).
         */
        async ready() {
            const ctx = this.ensure();
            if (!ctx) return;
            const waking = ctx.state !== "running" || !this.warm;
            if (ctx.state !== "running") { try { await ctx.resume(); } catch { /* sem som */ } }
            const opt = SOUNDS[this.timbre];
            if (opt?.reverb) this.reverbIn(); // eco pronto antes da 1ª nota
            if (opt?.type === "sample") {
                this.load(this.timbre);
                try { await this.buffers[opt.file]; } catch { /* usa o som suave */ }
            }
            if (waking) {
                // Saída de som acordando: um som grave e baixíssimo (inaudível, mas não zero:
                // alguns celulares desligam o amplificador no silêncio total e ligá-lo dava um
                // estalo na 1ª, 2ª nota). Espera o relógio do áudio andar de forma estável.
                this.warm = true;
                if (!this.phone) this.tone(40, 0.5, { gain: 0.0006, attack: 0.1, release: 0.1, raw: true }); // no celular há o sinal contínuo
                const t0 = ctx.currentTime;
                for (let k = 0; k < 20 && ctx.currentTime - t0 < 0.35; k++) await new Promise((r) => setTimeout(r, 40));
            }
        },
        /** Uma nota com envelope macio (sem estalos). */
        /**
         * Eco de igreja: um "convolver" com uma resposta gerada (ruído que vai
         * sumindo, ~2,8 s). Criado só quando algum som pede reverb.
         */
        reverbIn() {
            if (this.verb) return this.verb;
            const ctx = this.ctx;
            // No celular, eco mais curto: o eco longo é a parte mais pesada do som.
            // E mono: o eco estéreo faz o dobro de contas, e somado ao Piano com pedal o
            // celular engasgava (chiados leves no Le Cygne).
            const len = Math.round(ctx.sampleRate * (this.phone ? 1.5 : 2.8));
            const chans = this.phone ? 1 : 2;
            const ir = ctx.createBuffer(chans, len, ctx.sampleRate);
            for (let ch = 0; ch < chans; ch++) {
                const d = ir.getChannelData(ch);
                for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
            }
            const conv = ctx.createConvolver();
            conv.buffer = ir;
            conv.connect(this.out);
            this.verb = conv;
            return conv;
        },
        /**
         * Uma nota com envelope macio (sem estalos).
         * ring    com decay: segundos até sumir (piano soa mais que um sininho)
         * release sem decay: segundos para apagar depois que a luz apaga
         * reverb  quanto do som vai para o eco (0 a 1)
         */
        tone(freq, seconds, { wave = "sine", gain = 0.12, delay = 0, attack = 0.03, decay = false, raw = false, ring = 0, release = 0.06, reverb = 0, damp = 0, key = 0, bus = null, periodic = null } = {}) {
            const ctx = this.ensure();
            if (!ctx || !this.enabled) return null;
            const t = ctx.currentTime + delay + this.LEAD;
            const end = t + Math.max(0.12, seconds);
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            if (periodic) osc.setPeriodicWave(periodic); else osc.type = wave;
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + attack);
            let stopAt;
            if (decay) {
                stopAt = ring ? t + ring : end + 0.25;
                g.gain.exponentialRampToValueAtTime(0.0001, stopAt);
            } else {
                g.gain.setValueAtTime(gain, Math.max(t + attack, end - 0.08));
                g.gain.exponentialRampToValueAtTime(0.0001, end + release);
                stopAt = end + release;
            }
            // Abafador (pedal levantado): a nota que ainda soa some em ~0,15 s. No harmônico
            // de uma nota (bus) o abafador é o da nota inteira (ver synth).
            const env = damp && !bus ? this.damper(g, t + damp) : g;
            if (damp) stopAt = Math.min(stopAt, t + damp + 0.4);
            osc.connect(g);
            osc.start(t);
            osc.stop(stopAt + 0.3);
            // Harmônico de uma nota (ver synth): sai pelo fader da nota, que é quem conta como voz.
            if (bus) { env.connect(bus); return { osc, end: stopAt + 0.3, t }; }
            const tail = env.connect(ctx.createGain()); // fader (ver fade)
            if (reverb && !raw) {
                const send = ctx.createGain();
                send.gain.value = reverb;
                tail.connect(send).connect(this.reverbIn());
            }
            tail.connect(raw ? this.rawOut : this.out);
            this.track([osc], tail, key, t);
            return { osc, end: stopAt + 0.3, t };
        },
        /**
         * Abafador do piano: depois do envelope da nota, um volume que fica em 1 e, no
         * instante `at` (pedal levantado ou tecla solta), cai rápido para zero.
         */
        damper(g, at) {
            const d = this.ctx.createGain();
            d.gain.setValueAtTime(1, this.ctx.currentTime);
            d.gain.setTargetAtTime(0.0001, at, 0.04);
            g.connect(d);
            return d;
        },
        // Notas soando agora (para a pausa da música calar tudo na hora). Em ordem de
        // início: a primeira é a mais antiga.
        live: new Set(),
        // Máximo de osciladores ou amostras soando juntos: passando disso, a nota mais antiga
        // some num corte macio. Evita som estourado e o celular engasgando. Conta-se o peso
        // (o Piano gerado tem 6 harmônicos por nota) mas apaga-se a nota inteira: antes cada
        // harmônico era uma voz e, com pedal (Clair de Lune), o som principal de uma nota
        // ainda forte era cortado em 50 ms no meio da música — um quase estalo.
        MAX_VOICES: 192,
        weight: 0,
        // g = o "fader" da nota: um volume só para apagá-la (fica em 1; o envelope da nota é
        // outro). Apagar mexendo no envelope em andamento dava pulos de volume.
        // nodes = os osciladores (ou a amostra) da nota; last = o que termina por último.
        track(nodes, g, key = 0, start = 0, last = nodes[0]) {
            const item = { nodes, g, key, start };
            this.live.add(item);
            this.weight += nodes.length;
            last.onended = () => this.drop(item);
            while (this.weight > this.MAX_VOICES && this.live.size > 1) {
                const oldest = this.live.values().next().value;
                this.fade(oldest, 0.15);
            }
        },
        drop(item) {
            if (this.live.delete(item)) this.weight -= item.nodes.length;
        },
        /**
         * Leva um volume a `to`, daqui a `delay` segundos, numa curva que sempre parte do
         * volume em que ele está de fato (setTargetAtTime): mesmo que o áudio do celular já
         * tenha passado do instante pedido, não há pulo. As rampas retas (e o
         * cancelAndHoldAtTime, medido no Chrome) pulavam de volume = estalo.
         * Devolve o instante em que o volume já chegou (quase 100%) ao destino.
         */
        glide(param, to, delay = 0, secs = 0.04) {
            const at = this.ctx.currentTime + delay;
            param.cancelScheduledValues(at); // só tira o que ainda não começou
            param.setTargetAtTime(to, at, secs / 5);
            return at + secs * 1.4;
        },
        masterTo(to, delay = 0, secs = 0.04) { return this.glide(this.master.gain, to, delay, secs); },
        /** Apaga uma voz em `secs` segundos (sem estalo). */
        fade(item, secs) {
            const now = this.ctx.currentTime;
            const { nodes, g } = item;
            this.drop(item);
            // Nota agendada que ainda não começou: é cancelada antes de tocar. Descer o volume
            // dela daria um estouro (antes do envelope o volume do oscilador ainda é 1).
            const at = item.start > now + this.LEAD + 0.005 ? now : this.glide(g.gain, 0, 0, Math.max(0.03, secs)) + 0.02;
            nodes.forEach((node) => { try { node.stop(at); } catch { /* já parou */ } });
        },
        /** Tecla solta (teclado MIDI): a nota dessa frequência para, como o abafador do piano. */
        release(key, secs = 0.15) {
            if (!this.ctx) return;
            [...this.live].forEach((item) => { if (item.key === key) this.fade(item, secs); });
        },
        /** Tique do metrônomo (accent = 1º tempo do compasso), daqui a `delay` segundos. */
        tick(accent, delay = 0) {
            this.tone(accent ? 1568 : 1046.5, 0.03, { gain: accent ? 0.16 : 0.1, attack: 0.002, decay: true, ring: 0.07, raw: true, delay });
        },
        /** Cala as notas que estão soando (e as já agendadas), com um corte macio. */
        silence(secs = 0.06) {
            if (!this.ctx) return;
            [...this.live].forEach((item) => this.fade(item, secs));
        },
        /**
         * Saindo do jogo (volta ao início ou troca de jogo): baixa a saída inteira a zero em
         * 50 ms, antes de a página ser fechada (o corte seco do áudio dava um estalo).
         */
        mute() {
            const ctx = this.ctx;
            if (!ctx || !this.master) return;
            this.muted = true;
            this.masterTo(0, 0, 0.04);
            this.silence(0.04);
        },
        /**
         * Tela apagou / aba escondida: apaga o som suavemente e só então desliga o áudio.
         * Se o sistema cortar o áudio com notas soando, sai um estalo.
         */
        sleep() {
            const ctx = this.ctx;
            if (!ctx || ctx.state !== "running") return;
            // A saída inteira desce a zero (também o eco do Piano e do Órgão, que continuava
            // soando e era cortado seco) e só depois o áudio desliga.
            // Começa já (sem a folga LEAD): o sistema pode cortar o áudio logo depois.
            this.silence(0.03);
            const end = this.masterTo(0, 0, 0.03);
            const ms = (end - ctx.currentTime) * 1000 + 30;
            clearTimeout(this.sleepTimer);
            this.sleepTimer = setTimeout(() => {
                if (document.hidden && ctx.state === "running") ctx.suspend().catch(() => {});
                else if (!this.muted && !this.held) this.masterTo(0.7, this.LEAD); // voltou antes de desligar
            }, ms);
        },
        /** Baixa e decodifica o arquivo de uma opção de som (uma vez só). */
        load(name) {
            const opt = SOUNDS[name];
            const ctx = this.ensure();
            if (!ctx || opt?.type !== "sample" || this.buffers[opt.file]) return;
            this.buffers[opt.file] = fetch(opt.file)
                .then((r) => r.arrayBuffer())
                .then((data) => new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail)))
                .then((buffer) => (this.buffers[opt.file] = buffer))
                .catch(() => delete this.buffers[opt.file]); // tenta de novo na próxima vez
        },
        // Volume de cada nota gravada (os arquivos têm pico 0,8; as cordas soam por segundos
        // e se somam nos acordes).
        SAMPLE_GAIN: 0.32,
        /** Toca um arquivo na frequência pedida (muda a velocidade de reprodução). */
        sample(opt, freq, seconds, delay = 0, expr = null) {
            const ctx = this.ensure();
            const buffer = this.buffers[opt.file];
            if (!ctx || !this.enabled || !(buffer instanceof AudioBuffer)) return false;
            const t = ctx.currentTime + this.LEAD + delay;
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            const rate = freq * Math.pow(2, opt.octave || 0) / opt.base;
            src.playbackRate.value = rate;
            if (opt.loop) {
                // Sopro contínuo: repete o trecho firme da nota enquanto ela durar.
                src.loop = true;
                [src.loopStart, src.loopEnd] = opt.loop;
            }
            const g = ctx.createGain();
            const vol = this.SAMPLE_GAIN * (opt.gain ?? 1) * (expr?.vel ?? 1);
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(vol, t + 0.003);
            src.connect(g);
            // Pedal (instrumentos de toque): a nota soa até o pedal levantar.
            const damp = opt.ring && expr?.pedal;
            const fader = (damp ? this.damper(g, t + expr.pedal) : g).connect(ctx.createGain()); // ver fade
            fader.connect(this.out);
            src.start(t);
            if (damp) src.stop(Math.min(t + buffer.duration / rate, t + expr.pedal + 0.4));
            this.track([src], fader, freq, t);
            // Som sem loop que acaba antes da nota (Eletrônico, notas longas): apaga antes do
            // fim do arquivo, que parava seco no meio da onda (estalo).
            const fileEnd = t + buffer.duration / rate;
            const end = opt.loop || opt.ring ? t + Math.max(0.12, seconds) : Math.min(t + Math.max(0.12, seconds), fileEnd - 0.06);
            const stopAt = opt.ring ? fileEnd : end + 0.06;
            if (opt.vib) {
                // Vibrato ao vivo, na mesma velocidade em qualquer nota; entra devagar.
                const { cents, rate: hz, delay = 0.3, grow = 0.5 } = opt.vib;
                const lfo = ctx.createOscillator();
                const depth = ctx.createGain();
                lfo.frequency.value = hz;
                const amount = rate * (Math.pow(2, cents / 1200) - 1);
                depth.gain.setValueAtTime(0, t);
                depth.gain.setValueAtTime(0, t + delay);
                depth.gain.linearRampToValueAtTime(amount, t + delay + grow);
                lfo.connect(depth).connect(src.playbackRate);
                lfo.start(t);
                lfo.stop(stopAt + 0.05);
            }
            if (!opt.ring) {
                // Tom contínuo: corta suavemente quando a luz apaga.
                g.gain.setValueAtTime(vol, end - 0.05);
                g.gain.exponentialRampToValueAtTime(0.0001, end + 0.04);
                src.stop(stopAt);
            }
            return true;
        },
        /** Som de um botão na opção escolhida. */
        /**
         * Som de um botão na opção escolhida. expr (músicas com Expressão: Pedal e
         * dinâmica): { vel: força da nota (1 = normal), pedal: segundos até o pedal levantar }.
         */
        pad(freq, seconds, delay = 0, expr = null, timbre = this.timbre) {
            const opt = SOUNDS[timbre] || SOUNDS[this.timbre] || SOUNDS.suave;
            // A mesma tecla batida de novo com o pedal: a nota anterior dela é abafada
            // (como no piano, o martelo para a corda antes de bater outra vez).
            if (expr?.pedal && this.ctx) [...this.live].forEach((item) => { if (item.key === freq) this.fade(item, 0.1); });
            if (opt.type === "sample") {
                if (this.sample(opt, freq, seconds, delay, expr)) return;
                this.load(timbre);
                return this.synth(SOUNDS.suave, freq, seconds, delay, expr); // enquanto o arquivo carrega
            }
            this.synth(opt, freq, seconds, delay, expr);
        },
        synth(tb, freq, seconds, delay = 0, expr = null) {
            const vel = expr?.vel ?? 1;
            // Com pedal, a corda soa mais tempo (as graves bem mais, como no piano de verdade)
            // e o abafador corta quando o pedal levanta.
            const long = expr && tb.decay ? 1.8 * Math.min(2, Math.max(0.6, Math.sqrt(261.63 / freq))) : 1;
            const damp = expr && tb.decay ? expr.pedal : 0;
            const ctx = this.ensure();
            if (!ctx || !this.enabled) return;
            // Um fader (e um envio para o eco) para a nota toda: os harmônicos são uma voz só.
            const bus = ctx.createGain();
            // Abafador da nota inteira: um só para todos os harmônicos (antes, um por harmônico).
            const outNode = damp ? this.damper(bus, ctx.currentTime + delay + this.LEAD + damp) : bus;
            outNode.connect(tb.raw ? this.rawOut : this.out);
            if (tb.reverb && !tb.raw) {
                const send = ctx.createGain();
                send.gain.value = tb.reverb;
                outNode.connect(send).connect(this.reverbIn());
            }
            // Harmônicos acima de 6 kHz quase não passam do filtro que arredonda os agudos:
            // não são gerados (menos trabalho para o aparelho nos trechos cheios).
            const parts = tb.partials.filter(([mult], i) => i === 0 || freq * mult < 6000);
            // Nota mais suave = também menos brilho (harmônicos agudos mais baixos).
            const bright = (mult) => (mult >= 3 ? Math.sqrt(vel) : 1);
            // Cada voz: [múltiplo, volume, onda, divisor do tempo de soar, PeriodicWave].
            let voices = parts.map(([mult, vol, wave = tb.wave]) => [mult, vol * bright(mult), wave, Math.sqrt(mult), null]);
            const rest = voices.slice(1);
            if (this.phone && tb.decay && rest.length > 1 && rest.every(([m]) => Number.isInteger(m))) {
                // Celular: os harmônicos (do 2º em diante) saem de um oscilador só, com a onda
                // já somada — 2 osciladores por nota em vez de 6. Com o pedal preso o compasso
                // inteiro (Le Cygne, Clair de Lune) eram dezenas de osciladores soando sempre;
                // o aparelho não dava conta e saíam chiados leves ao longo da música.
                const key = rest.map(([m, v]) => `${m}:${v.toFixed(3)}`).join(",");
                this.waves ||= new Map();
                let pw = this.waves.get(key);
                if (!pw) {
                    const n = Math.max(...rest.map(([m]) => m)) + 1;
                    const real = new Float32Array(n), imag = new Float32Array(n);
                    rest.forEach(([m, v]) => { imag[m] = v; });
                    pw = ctx.createPeriodicWave(real, imag, { disableNormalization: true });
                    this.waves.set(key, pw);
                }
                // Soa pelo tempo médio dos harmônicos (pesado pelo volume: quase o do 2º).
                const w = rest.reduce((a, [, v]) => a + v, 0);
                const div = rest.reduce((a, [m, v]) => a + Math.sqrt(m) * v, 0) / w;
                voices = [voices[0], [1, 1, tb.wave, div, pw]];
            }
            const base = 0.13 * (tb.gain ?? 1) * vel;
            const made = voices.map(([mult, vol, wave, div, periodic]) =>
                this.tone(freq * mult, seconds, {
                    wave, periodic, delay, gain: base * vol,
                    attack: tb.attack, decay: tb.decay, raw: tb.raw,
                    // Harmônicos agudos somem antes (como numa corda de piano).
                    ring: tb.ring ? (tb.ring * long) / div : 0,
                    release: tb.release, damp, key: freq, bus,
                })).filter(Boolean);
            if (!made.length) return;
            const last = made.reduce((a, b) => (b.end > a.end ? b : a));
            this.track(made.map((m) => m.osc), bus, freq, made[0].t, last.osc);
        },
        /** Notas em sequência no som escolhido (o mesmo dos botões). */
        melody(freqs, stepMs, noteSeconds) {
            freqs.forEach((freq, i) => setTimeout(() => this.pad(freq, noteSeconds), i * stepMs));
        },
        /** Errou: duas notas subindo, no som dos botões — "vamos de novo!", sem susto. */
        error() { this.melody([392, 523.25], 150, 0.16); },
        timeout() { this.error(); },
        /** Fim de partida: arpejo alegre subindo, como quem diz "boa tentativa!". */
        gameOver() { this.melody([261.63, 329.63, 392, 523.25], 140, 0.18); },
        start() { [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 0.14, { gain: 0.06, delay: i * 0.09, attack: 0.02 })); },
        win(freqs) {
            const seq = [...freqs, ...freqs.slice().reverse(), freqs[0] * 2];
            seq.forEach((f, i) => this.tone(f, 0.2, { gain: 0.07, delay: i * 0.11, attack: 0.01, decay: true }));
        },
    };

    // =================================================================
    // Cores e geometria
    // =================================================================
    const hexToRgb = (hex) => {
        const n = parseInt(hex.slice(1), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    /** Mistura a cor com preto (amount < 0) ou branco (amount > 0). */
    const shade = (hex, amount) => {
        const target = amount < 0 ? 0 : 255;
        const k = Math.abs(amount);
        const rgb = hexToRgb(hex).map((c) => Math.round(c + (target - c) * k));
        return `rgb(${rgb.join(",")})`;
    };
    /** Texto escuro sobre cores claras (amarelo), claro sobre as demais. */
    const inkFor = (hex) => {
        const [r, g, b] = hexToRgb(hex);
        return (r * 299 + g * 587 + b * 114) / 1000 > 165 ? "#1b1820" : "#fff";
    };

    const rad = (deg) => (deg * Math.PI) / 180;
    const polar = (r, deg) => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];
    const f = (n) => +n.toFixed(2);

    /**
     * Setor de anel com cantos arredondados (estilo "gota"), de a0 a a1 graus
     * entre os raios r1 e r2, com uma fresta de largura constante (gap) entre
     * os botões. rOut = arredondamento dos cantos de fora; rIn = dos cantos
     * de dentro (perto do cubo).
     */
    const roundedSectorPath = (r1, r2, a0, a1, gap, rOut, rIn) => {
        const deg = 180 / Math.PI;
        const half = gap / 2;
        const o0 = a0 + (half / r2) * deg, o1 = a1 - (half / r2) * deg;
        const i0 = a0 + (half / r1) * deg, i1 = a1 - (half / r1) * deg;
        // Não deixa o arredondamento passar da metade de cada lado.
        rOut = Math.min(rOut, (r2 - r1) * 0.45, (rad(o1 - o0) * r2) * 0.45);
        rIn = Math.min(rIn, (r2 - r1) * 0.45, (rad(i1 - i0) * r1) * 0.45);
        const P = (r, d) => polar(r, d);
        const toward = ([x0, y0], [x1, y1], dist) => {
            const len = Math.hypot(x1 - x0, y1 - y0);
            return [x0 + ((x1 - x0) * dist) / len, y0 + ((y1 - y0) * dist) / len];
        };
        const O0 = P(r2, o0), O1 = P(r2, o1), I1 = P(r1, i1), I0 = P(r1, i0);
        const pt = ([x, y]) => `${f(x)} ${f(y)}`;
        const largeOut = o1 - o0 - 2 * (rOut / r2) * deg > 180 ? 1 : 0;
        const largeIn = i1 - i0 - 2 * (rIn / r1) * deg > 180 ? 1 : 0;
        return [
            `M${pt(toward(O0, I0, rOut))}`,
            `Q${pt(O0)} ${pt(P(r2, o0 + (rOut / r2) * deg))}`,
            `A${r2} ${r2} 0 ${largeOut} 1 ${pt(P(r2, o1 - (rOut / r2) * deg))}`,
            `Q${pt(O1)} ${pt(toward(O1, I1, rOut))}`,
            `L${pt(toward(I1, O1, rIn))}`,
            `Q${pt(I1)} ${pt(P(r1, i1 - (rIn / r1) * deg))}`,
            `A${r1} ${r1} 0 ${largeIn} 0 ${pt(P(r1, i0 + (rIn / r1) * deg))}`,
            `Q${pt(I0)} ${pt(toward(I0, O0, rIn))}`,
            "Z",
        ].join("");
    };

    /** Ângulo (graus) do centro de cada botão, em sentido horário. */
    const padAngles = (mode) => {
        const n = mode.pads.length;
        const span = 360 / n;
        const first = mode.rotate ?? -90 - span / 2;
        return mode.pads.map((_, i) => first + i * span);
    };

    /** Nome mostrado do botão: nome (Dó) ou letra (C), com bemol (Ré♭/D♭) ou sustenido (Dó♯/C♯), conforme a escolha. */
    const noteName = (pad) => {
        const flat = prefs.accidental === "bemol";
        if (prefs.names === "letra" && pad.letter) return (flat && pad.flatLetter) || pad.letter;
        return (flat && pad.flat) || pad.short || pad.name;
    };

    /**
     * Cores das teclas (opção "Teclas"): coloridas, ou preto e branco como um piano de
     * verdade (para quem já avançou). No preto e branco a tecla acende num azul claro.
     */
    const pianoKeys = () => mode.look === "teclado" && prefs.keys !== "cor";
    const keyColor = (pad) => (!pianoKeys() ? pad.color : pad.sharp ? "#202027" : "#f4f1e8");
    const litColor = (pad) => (!pianoKeys() ? pad.color : "#4aa8ff");
    /** Nome escrito na tecla: some no "preto e branco sem nomes". */
    const labelsOn = (m) => m.labels && !(m.look === "teclado" && prefs.keys === "pbsem");

    const label = (pad, x, y, size) => {
        const ink = pad.sharp ? "#fff" : inkFor(keyColor(pad)); // tecla preta: letra branca
        return `<text class="pad-label" x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${ink}">${noteName(pad)}</text>`;
    };

    /**
     * Retângulo com cantos de cima (rTop) e de baixo (rBottom) arredondados
     * separadamente — formato das teclas.
     */
    const keyPath = (x, y, w, h, rTop, rBottom) => [
        `M${f(x + rTop)} ${f(y)}`,
        `H${f(x + w - rTop)}`, `Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + rTop)}`,
        `V${f(y + h - rBottom)}`, `Q${f(x + w)} ${f(y + h)} ${f(x + w - rBottom)} ${f(y + h)}`,
        `H${f(x + rBottom)}`, `Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - rBottom)}`,
        `V${f(y + rTop)}`, `Q${f(x)} ${f(y)} ${f(x + rTop)} ${f(y)}`, "Z",
    ].join("");

    // =================================================================
    // Modelos do aparelho (o modo escolhe pelo campo "look" de modes.js).
    // Cada um devolve:
    //   viewBox  área do desenho
    //   body     SVG do corpo (por baixo dos botões)
    //   over     SVG decorativo por cima dos botões (opcional, sem clique)
    //   hub      { x, y, r } do cubo com o visor e o JOGAR
    //   pads[i]  { shape, label }: shape é o elemento SVG sem fechar (ex.:
    //            'path d="…"'), usado tanto para a cor quanto para o vidro.
    // =================================================================
    let usedFill = null, rebuilding = false; // proporção usada no desenho do teclado deitado
    const LOOKS = {
        // Disco preto com botões em forma de gota (fatias de cantos redondos) e cubo central.
        anel(mode) {
            const n = mode.pads.length;
            const span = 360 / n;
            const hubR = n > 7 ? 30 : 27;
            const r1 = hubR + 5;
            const gap = n > 7 ? 4 : 8;
            const pads = padAngles(mode).map((mid, i) => {
                const pad = mode.pads[i];
                const r2 = pad.sharp ? 72 : 88;
                const round = n > 7 ? [7, 4] : [20, 9]; // cantos de fora / de dentro
                const shape = `path d="${roundedSectorPath(r1, r2, mid - span / 2, mid + span / 2, gap, ...round)}"`;
                const [lx, ly] = polar((r1 + r2) / 2 + 2, mid);
                return { shape, label: labelsOn(mode) ? label(pad, lx, ly, n > 7 ? 7.5 : 10) : "" };
            });
            const R = 97;
            return {
                viewBox: "-100 -100 200 200",
                body: `<circle class="body" r="${R}"/><circle class="body-well" r="${R - 6}"/>`,
                hub: { x: 0, y: 0, r: hubR },
                pads,
            };
        },

        // Teclado colorido: uma tecla por nota, pontas arredondadas e relevo
        // como os botões do disco. Notas "sharp" viram teclas pretas que tocam
        // (e acendem na cor da mistura das vizinhas). Sem elas, as teclas
        // pretas são só enfeite (o toque passa para a tecla colorida de baixo).
        teclado(mode) {
            const whites = mode.pads.filter((p) => !p.sharp).length;
            const hasSharps = whites < mode.pads.length;
            // Até 7 brancas: teclas de 27; com 2 oitavas (14 brancas) ficam mais finas e o corpo alarga.
            // Piano (3 oitavas ou mais): teclas ainda mais finas.
            let keyW = whites > 28 ? 18 : whites > 14 ? 20 : whites > 7 ? 23 : 27;
            // Celular deitado: teclas mais largas para o teclado ter a proporção da área livre
            // (largura toda da tela, altura que sobra embaixo da pauta).
            const fill = fillAr();
            usedFill = fill;
            if (fill) keyW = Math.max(keyW, Math.min(64, (fill * 140 - 40) / whites));
            const gap = keyW * 0.096, bw = keyW * 0.56, bh = 47;
            const keysW = whites * keyW;
            const W = Math.max(210, keysW + 32);
            const k = Math.min(1.35, keyW / 27); // escala dos rótulos
            const x0 = -keysW / 2;
            const top = -20, keyH = 80;
            let white = 0;
            const pads = mode.pads.map((pad) => {
                if (pad.sharp) {
                    const cx = x0 + white * keyW; // entre a tecla anterior e a próxima
                    const shape = `path d="${keyPath(cx - bw / 2, top - 1, bw, bh, 1.5, 4)}"`;
                    return { shape, label: labelsOn(mode) ? label(pad, cx, top + bh - 7, (noteName(pad).length > 3 ? 4.6 : 5.4) * k) : "" };
                }
                const x = x0 + white++ * keyW + gap / 2;
                const w = keyW - gap;
                const shape = `path d="${keyPath(x, top, w, keyH, 2.5, 8)}"`;
                // Dó central: uma bolinha no pé da tecla, para achar o meio do piano.
                const mark = pad.center ? `<circle class="center-mark" cx="${f(x + w / 2)}" cy="${top + keyH - 4.5}" r="${f(1.8 * k)}"/>` : "";
                return { shape, label: (labelsOn(mode) ? label(pad, x + w / 2, top + keyH - 11, 8.5 * k) : "") + mark };
            });
            // Teclas pretas de enfeite entre dó-ré, ré-mi, fá-sol, sol-lá e lá-si (como no piano).
            const blacks = hasSharps ? "" : [0, 1, 3, 4, 5].filter((i) => i < whites - 1).map((i) => {
                const cx = x0 + (i + 1) * keyW;
                return `<path class="black-key" d="${keyPath(cx - bw / 2, top - 1, bw, bh, 1.5, 4)}"/>` +
                    `<path class="black-key-shine" d="${keyPath(cx - bw / 2 + 2.4, top + 1, bw - 4.8, bh - 9, 1, 3)}"/>`;
            }).join("");
            const bodyTop = -64, bodyH = 132;
            // Furinhos de alto-falante dos dois lados do visor.
            const grill = (cx) => [0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((c) =>
                `<circle class="grill" cx="${cx - 12 + c * 6}" cy="${-49 + r * 6}" r="1.4"/>`).join("")).join("");
            return {
                viewBox: `${-W / 2 - 4} ${bodyTop - 4} ${W + 8} ${bodyH + 8}`,
                body: `<rect class="body" x="${-W / 2}" y="${bodyTop}" width="${W}" height="${bodyH}" rx="16"/>` +
                    `<rect class="body-well" x="${x0 - 4}" y="${top - 4}" width="${keysW + 8}" height="${keyH + 8}" rx="9"/>` +
                    grill(-W / 2 + 43) + grill(W / 2 - 43),
                over: blacks,
                hub: { x: 0, y: -45, r: 18 },
                pads,
            };
        },
    };

    /** Gradientes do aparelho: corpo preto brilhante, botões de vidro colorido. */
    const defsSvg = () => {
        const padGrads = mode.pads.map((pad, i) => pad.sharp ? `
            <linearGradient id="pb${i}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#34343d"/>
                <stop offset=".8" stop-color="#16161c"/>
                <stop offset="1" stop-color="#060608"/>
            </linearGradient>
            <radialGradient id="pl${i}" cx=".5" cy=".55" r=".8">
                <stop offset="0" stop-color="${shade(litColor(pad), 0.7)}"/>
                <stop offset=".5" stop-color="${shade(litColor(pad), 0.2)}"/>
                <stop offset="1" stop-color="${shade(litColor(pad), -0.25)}"/>
            </radialGradient>` : `
            <radialGradient id="pb${i}" cx=".5" cy=".42" r=".75">
                <stop offset="0" stop-color="${shade(keyColor(pad), 0.1)}"/>
                <stop offset=".7" stop-color="${shade(keyColor(pad), -0.08)}"/>
                <stop offset="1" stop-color="${shade(keyColor(pad), pianoKeys() ? -0.2 : -0.42)}"/>
            </radialGradient>
            <radialGradient id="pl${i}" cx=".5" cy=".45" r=".75">
                <stop offset="0" stop-color="${shade(litColor(pad), 0.8)}"/>
                <stop offset=".45" stop-color="${shade(litColor(pad), 0.35)}"/>
                <stop offset="1" stop-color="${shade(litColor(pad), -0.05)}"/>
            </radialGradient>`).join("");
        return `<defs>
            <radialGradient id="g-body" cx=".4" cy=".3" r=".85">
                <stop offset="0" stop-color="#4b4b58"/>
                <stop offset=".45" stop-color="#1d1d26"/>
                <stop offset="1" stop-color="#050508"/>
            </radialGradient>
            <linearGradient id="g-rim" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#b9bccc"/>
                <stop offset=".35" stop-color="#3d3f4c"/>
                <stop offset="1" stop-color="#0a0a0f"/>
            </linearGradient>
            <radialGradient id="g-well" cx=".5" cy=".5" r=".5">
                <stop offset=".8" stop-color="#050507"/>
                <stop offset="1" stop-color="#16161d"/>
            </radialGradient>
            <radialGradient id="g-gloss" cx=".38" cy=".22" r=".62">
                <stop offset="0" stop-color="#fff" stop-opacity=".62"/>
                <stop offset=".5" stop-color="#fff" stop-opacity=".14"/>
                <stop offset="1" stop-color="#fff" stop-opacity="0"/>
            </radialGradient>
            <!-- Relevo dos botões: claro em cima, sombra embaixo (luz vindo de cima). -->
            <linearGradient id="g-shade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".16"/>
                <stop offset=".45" stop-color="#fff" stop-opacity="0"/>
                <stop offset=".7" stop-color="#000" stop-opacity="0"/>
                <stop offset="1" stop-color="#000" stop-opacity=".38"/>
            </linearGradient>
            <!-- Borda chanfrada: aresta clara em cima, escura embaixo. -->
            <linearGradient id="g-bevel" x1="0" y1="0" x2=".25" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity=".85"/>
                <stop offset=".4" stop-color="#fff" stop-opacity=".18"/>
                <stop offset=".6" stop-color="#000" stop-opacity=".08"/>
                <stop offset="1" stop-color="#000" stop-opacity=".55"/>
            </linearGradient>
            <linearGradient id="g-black" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#2b2b33"/>
                <stop offset=".85" stop-color="#121217"/>
                <stop offset="1" stop-color="#050507"/>
            </linearGradient>
            <linearGradient id="g-screen" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#2a0f12"/>
                <stop offset="1" stop-color="#0c0405"/>
            </linearGradient>
            ${padGrads}
        </defs>`;
    };

    // =================================================================
    // Estado e interface
    // =================================================================
    const ui = {
        mode: $("mode"), fieldMode: $("field-mode"), play: $("play"), accidental: $("accidental"), fieldAccidental: $("field-accidental"), names: $("names"), fieldNames: $("field-names"), legend: $("legend"), legendRows: $("legend-rows"), timbre: $("timbre"), level: $("level"), strict: $("strict"), goal: $("goal"),
        device: $("device"), status: $("status"), progress: $("progress"),
        btnStart: $("btn-start"), btnReplay: $("btn-replay"), btnPause: $("btn-pause"), btnSound: $("btn-sound"),
        scoreNow: $("score-now"), scoreBest: $("score-best"), recordInfo: $("record-info"),
        keys: $("keys"), confetti: $("confetti"),
        staffOpt: $("staff-opt"), fieldStaff: $("field-staff"), beamsOpt: $("beams-opt"), fieldBeams: $("field-beams"), measuresOpt: $("measures-opt"), fieldMeasures: $("field-measures"), scrollOpt: $("scroll-opt"), fieldScroll: $("field-scroll"), staffScroll: $("staff-scroll"), keysOpt: $("keys-opt"), fieldKeys: $("field-keys"), meterOpt: $("meter-opt"), fieldMeter: $("field-meter"), pautaOpt: $("pauta-opt"), fieldPauta: $("field-pauta"), tecladoOpt: $("teclado-opt"), fieldTeclado: $("field-teclado"), fieldExpr: $("field-expr"), fieldCascade: $("field-cascade"), cascadeOpt: $("cascade-opt"), midiOpt: $("midi-opt"), staffBox: $("staff-box"), staffFigure: $("staff-figure"), btnStaffClear: $("btn-staff-clear"), btnStaffUndo: $("btn-staff-undo"),
    };
    const staff = window.SigaDinoStaff.createStaff($("staff"));
    const kb = { scroll: $("kb-scroll"), nav: $("kb-nav"), pan: $("kb-pan"), range: $("kb-range"), left: $("kb-left"), right: $("kb-right"),
        minus: $("kb-minus"), plus: $("kb-plus"), keyPx: 0, fitPx: 0 };

    const enabledModes = Object.entries(MODES).filter(([, m]) => m.enabled);
    ui.fieldMode.hidden = enabledModes.length < 2; // só aparece quando houver mais de um conjunto

    const DEFAULTS = { v: 4, mode: "cores4", play: "memoria", accidental: "sustenido", timbre: "suave", level: "normal", strict: "0", goal: "20", staff: "1", pauta: "auto", teclado: "auto", names: "nome", legend: true, kbKey: 0, beams: "0", scroll: "auto", measures: "1", keys: "cor", meter: "", practiceHand: "ambas", practiceHint: "1", speed: "1", expr: "1", sync: "auto", metro: "0", cascade: "0", midi: "0", timbreMe: "" };
    const saved = storage.get(PREFS_KEY) || {};
    // Versão 2: "Ouvir de novo" passou a ser o padrão (ajuda as crianças) e o modelo flor saiu.
    if ((saved.v || 0) < 2) delete saved.strict;
    // Versão 3: colcheias separadas (sem barra) passaram a ser o padrão.
    if ((saved.v || 0) < 3) delete saved.beams;
    // Versão 4: Notas caindo passou a vir escondida (o teclado e a pauta ficam mais limpos).
    if ((saved.v || 0) < 4) delete saved.cascade;
    delete saved.look; // o desenho agora vem do modo (campo "look" em modes.js)
    const prefs = Object.assign({}, DEFAULTS, saved, { v: 4 });
    // Link compartilhado (botão Compartilhar do Executar música): o jogo abre no Executar
    // música com as opções de quem compartilhou. O link só traz as que não são o padrão;
    // as que ele não traz voltam ao padrão, para ficar igual ao de quem mandou.
    const SHARE_KEYS = ["mode", "timbre", "timbreMe", "keys", "names", "accidental", "staff", "pauta", "teclado", "beams",
        "measures", "scroll", "cascade", "expr", "speed", "metro", "sync", "practiceHand", "practiceHint"];
    const shareIn = (() => {
        const q = new URLSearchParams(location.search);
        if (DEMO || !(q.has("musica") || q.has("notas"))) return null;
        SHARE_KEYS.forEach((k) => { prefs[k] = q.get(k) ?? DEFAULTS[k]; });
        if (!SOUNDS[prefs.timbre]) prefs.timbre = DEFAULTS.timbre;
        if (prefs.timbreMe && !SOUNDS[prefs.timbreMe]) prefs.timbreMe = "";
        prefs.play = "musica";
        return { musica: q.get("musica"), notas: q.get("notas"), nome: q.get("nome"), bpm: Number(q.get("bpm")) || 0 };
    })();
    if (!MODES[prefs.mode]?.enabled) prefs.mode = enabledModes[0][0];
    if (shareIn) storage.set(PREFS_KEY, prefs);
    /**
     * Modelo valendo agora: o piano (freeOnly) só existe no Tocar livre e no Executar
     * música; no jogo de memória vira o teclado de 24 notas (a escolha fica guardada).
     */
    const modeId = () => (MODES[prefs.mode].freeOnly && prefs.play === "memoria" ? "teclado24" : prefs.mode);
    /** Lista do Modelo conforme o jogo (o piano some no "Siga a sequência"). */
    const renderModeOptions = () => {
        const list = enabledModes.filter(([, m]) => !m.freeOnly || prefs.play !== "memoria");
        // Ícone (desenho SVG de select-icons.js) do lado esquerdo do combobox.
        const MODE_ICON = { cores4: "simon", teclado7: "piano", teclado12: "piano", teclado24: "piano", piano36: "piano", piano60: "piano", notas7: "simon", cromatica12: "simon" };
        ui.mode.innerHTML = list.map(([id, m]) => `<option value="${id}" data-icon="${MODE_ICON[id] || "piano"}">${m.title}</option>`).join("");
        ui.mode.value = modeId();
    };
    renderModeOptions();
    const records = storage.get(RECORDS_KEY) || {};

    // Oitavas que a música do editor usa (0 = a do Dó central, 1 = a de cima, −1 = a de baixo…).
    let songOctaves = [0, 1];
    /**
     * Teclado do Executar música: 2 oitavas, piano de 5 oitavas ou (automático) as 2
     * oitavas do meio aumentadas para baixo e para cima até caber a música (de −3 a 3).
     */
    const musicMode = () => {
        if (prefs.teclado === "24") return MODES.teclado24;
        if (prefs.teclado === "60") return MODES.piano60;
        if (prefs.teclado === "36") return MODES.piano36;
        // Automático: parte do Modelo (2 oitavas, ou 5 com o Piano) e cresce até caber a música.
        const [lo0, hi0] = MODES[prefs.mode].freeOnly ? MODES[prefs.mode].octaves : [0, 1];
        const lo = Math.max(-3, Math.min(lo0, songOctaves[0])), hi = Math.min(3, Math.max(hi0, songOctaves[1]));
        if (lo === -2 && hi === 2) return MODES.piano60;
        if (lo === -1 && hi === 1) return MODES.piano36;
        return lo === 0 && hi === 1 ? MODES.teclado24 : window.SIGA_DINO_PIANO(lo, hi);
    };
    /** Modo desenhado: no "Tocar livre" o teclado de 7 notas ganha as teclas pretas (freeMode). */
    const pickMode = () => {
        const chosen = MODES[modeId()];
        if (prefs.play === "musica") return musicMode(); // a música precisa das oitavas dela e das pretas
        return (prefs.play === "livre" && MODES[chosen.freeMode]) || chosen;
    };
    let mode = pickMode();
    let padEls = [];       // <g> de cada botão
    let hub = null;        // elementos do cubo central
    let game = null;       // partida (engine)
    let phase = "idle";    // idle | show | input | wait | paused | over | free (tocar livre)
    let run = 0;           // muda a cada nova partida/parada para cancelar o playback em andamento
    let answerTimer = 0;
    let lastFreeAt = 0;    // hora do último toque no tocar livre (define a figura da nota)
    let lastChordAt = 0;   // hora do início do último acorde (ou nota sozinha)
    let chordStart = 0;
    let freeFigure = "semibreve";
    const CHORD_MS = 40;   // só toques quase no mesmo instante contam como simultâneos
    const held = new Set(); // dedos/teclas apertados agora ("p" + pointerId, "k" + tecla)
    let lastSource = "";    // quem fez o último toque no tocar livre
    // Toque vindo do teclado MIDI (lido e apagado pelo light): { freq, vel }.
    let midiTouch = null;
    const MIDI_HOLD_MS = 8000; // a nota do MIDI soa até a tecla ser solta (no máximo isso)

    /** "Tocar livre": sem sequência nem placar, só tocar. */
    const isFree = () => prefs.play !== "memoria";
    /** "Executar música (notas)": toca o código de notas do editor (é um tocar livre com partitura). */
    const isMusic = () => prefs.play === "musica";
    const recordKey = () => `${modeId()}:${prefs.level}`;
    const levelName = () => ui.level.options[ui.level.selectedIndex]?.text || "";

    // ---------- Desenho ----------
    /** keepStaff: só o teclado muda (virou o celular) — a partitura fica como está. */
    const build = ({ keepStaff = false } = {}) => {
        const lookName = LOOKS[mode.look] ? mode.look : "anel";
        const look = LOOKS[lookName](mode);
        const pads = look.pads.map(({ shape, label: text }, i) => {
            const pad = mode.pads[i];
            const style = `--base:url(#pb${i});--lit:url(#pl${i});--glow:${litColor(pad)}`;
            return `<g class="pad${pad.sharp ? " sharp" : ""}" data-i="${i}" style="${style}" role="button" tabindex="-1" aria-label="${noteName(pad)}">
                <clipPath id="cp${i}"><${shape}/></clipPath>
                <${shape} class="face"/>
                <${shape} class="shade"/>
                <${shape} class="bevel" clip-path="url(#cp${i})"/>
                <${shape} class="gloss"/>${text}</g>`;
        });
        // Teclas pretas (sharp) por último, para ficarem por cima das coloridas.
        const drawn = [...pads.filter((_, i) => !mode.pads[i].sharp), ...pads.filter((_, i) => mode.pads[i].sharp)].join("");
        const r = look.hub.r;
        ui.device.dataset.look = lookName;
        ui.device.setAttribute("viewBox", look.viewBox);
        const [, , vw, vh] = look.viewBox.split(" ").map(Number);
        document.body.style.setProperty("--ar", String(vw / vh)); // proporção do aparelho (o CSS usa para caber na tela)
        ui.device.innerHTML = `
            ${defsSvg()}
            ${look.body}
            <g class="pads">${drawn}</g>
            ${look.over ? `<g class="over" aria-hidden="true">${look.over}</g>` : ""}
            <g class="hub" id="hub" role="button" tabindex="0" aria-label="Jogar" transform="translate(${look.hub.x} ${look.hub.y})">
                <circle class="hub-disc" r="${r}"/>
                <ellipse class="hub-shine" cy="${-r * 0.74}" rx="${r * 0.42}" ry="${r * 0.13}"/>
                <rect class="hub-screen" x="${-r * 0.62}" y="${-r * 0.5}" width="${r * 1.24}" height="${r * 0.62}" rx="4"/>
                <text class="hub-count" id="hub-count" y="${-r * 0.19 + 0.5}" font-size="${r * 0.48}">--</text>
                <text class="hub-text" id="hub-text" y="${r * 0.52}" font-size="${r * 0.24}">JOGAR</text>
            </g>`;
        padEls = [];
        ui.device.querySelectorAll(".pad").forEach((el) => { padEls[Number(el.dataset.i)] = el; });
        hub = { el: $("hub"), count: $("hub-count"), text: $("hub-text"), size: r * 0.48 };
        ui.legend.hidden = mode.look !== "teclado";
        ui.device.classList.toggle("piano-keys", pianoKeys());
        if (!keepStaff) setupStaff();
        hub.el.addEventListener("click", hubAction);
        hub.el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hubAction(); } });
        if (phase === "paused") setHubText("PAUSA");
        if (game) setCount(game.won ? "★★" : phase === "over" ? two(game.score) : two(game.length));
        renderKeys();
        renderScore();
        setInputEnabled(phase === "input" || phase === "free");
        if (phase === "free") { setCount("♪"); setHubText(isMusic() ? "MÚSICA" : "LIVRE"); }
        fitKeyboard(true);
        staff.refit(); // a pauta enche a caixa (mais notas à vista)
        renderOptsSummary();
        window.DinoSelectIcons?.refresh(); // ícone da opção escolhida em cada combobox
        // Celular deitado: a pauta só aparece depois do 1º desenho; com a altura certa dela,
        // o teclado é desenhado de novo na proporção da área que sobra.
        const fill = mode.look === "teclado" ? fillAr() : null;
        if (fill && !rebuilding && Math.abs(fill - (usedFill || 0)) > 0.05) { rebuilding = true; build({ keepStaff: true }); rebuilding = false; }
    };

    /**
     * Celular deitado: proporção (largura/altura) da área livre para o teclado — a largura
     * toda e a altura que sobra embaixo da pauta. null fora do celular deitado.
     */
    const fillAr = () => {
        const landscape = window.matchMedia("(orientation: landscape) and (max-height: 520px)").matches;
        // Computador: o teclado também ocupa a largura toda (altura de 170 a 320 px, sobrando
        // espaço para as opções e a pauta em cima).
        const desktop = !landscape && !window.matchMedia("(max-width: 860px), (pointer: coarse)").matches;
        document.body.classList.toggle("kb-fill", desktop);
        if (!landscape && !desktop) return null;
        const w = ui.device.parentElement?.clientWidth || window.innerWidth - 20;
        const staffH = document.body.classList.contains("with-staff") && !ui.staffBox.hidden ? ui.staffBox.offsetHeight + 8 : 0;
        document.body.style.setProperty("--staff-h", `${staffH}px`);
        let h = window.innerHeight - staffH - 30;
        if (desktop) h = Math.min(320, Math.max(170, h - 150));
        return h > 60 && w > 0 ? w / h : null;
    };

    // ---------- Celular: largura das teclas (− / +) e teclado rolando para os lados ----------
    const MIN_KEY = 34; // tecla branca do tamanho do dedo (px): o máximo do "+"
    const KEY_STEP = 4; // quanto cada toque no − / + muda a tecla (px)
    const phoneScreen = window.matchMedia("(max-width: 860px), (pointer: coarse)");
    // Celular deitado: falta altura, não largura — o piano inteiro continua cabendo na largura.
    const shortLandscape = window.matchMedia("(orientation: landscape) and (max-height: 520px)");
    /**
     * Teclado no celular em pé. Padrão: todas as teclas cabem na tela (visão geral; no
     * Executar música é sempre assim). No Tocar livre, o + alarga as teclas até o tamanho do
     * dedo (o teclado passa a rolar para os lados) e o − volta até caber na tela.
     */
    const fitKeyboard = (center = false) => {
        const was = document.body.classList.contains("kb-wide");
        const oldW = kb.scroll.scrollWidth, oldMid = kb.scroll.scrollLeft + kb.scroll.clientWidth / 2;
        let wide = false, need = 0, zoomable = false, fitPx = 0, target = 0;
        if (mode.look === "teclado" && phoneScreen.matches && !shortLandscape.matches) {
            const whites = mode.pads.filter((p) => !p.sharp).length;
            const keyW = whites > 28 ? 18 : whites > 14 ? 20 : whites > 7 ? 23 : 27; // o mesmo de LOOKS.teclado
            const vw = Number(ui.device.getAttribute("viewBox").split(" ")[2]);
            const avail = kb.scroll.clientWidth;
            fitPx = avail > 0 ? (avail * keyW) / vw : 0; // largura da tecla com o teclado inteiro na tela
            zoomable = isFree() && !isMusic() && fitPx > 0 && fitPx < MIN_KEY - 1;
            target = zoomable ? Math.min(MIN_KEY, Math.max(fitPx, Number(prefs.kbKey) || 0)) : fitPx;
            need = Math.ceil((vw * target) / keyW);
            wide = zoomable && need > avail + 2;
        }
        kb.keyPx = wide ? target : fitPx;
        kb.fitPx = fitPx;
        document.body.classList.toggle("kb-wide", wide);
        kb.nav.hidden = !zoomable;
        kb.pan.hidden = !wide;
        kb.minus.disabled = !wide;
        kb.plus.disabled = target >= MIN_KEY - 0.5;
        if (!wide) return;
        document.body.style.setProperty("--kbw", `${need}px`);
        if (center || !was) {
            // Começa mostrando o Dó central (a bolinha) no meio.
            const i = Math.max(0, mode.pads.findIndex((p) => p.center || (!p.octave && p.letter === "C")));
            keepKeyVisible(i, true);
        } else if (oldW && kb.scroll.scrollWidth !== oldW) {
            // − / +: continua mostrando o mesmo trecho do teclado no meio.
            kb.scroll.scrollLeft = (oldMid / oldW) * kb.scroll.scrollWidth - kb.scroll.clientWidth / 2;
        }
        syncKbRange();
    };
    /** − / +: muda a largura das teclas (de caber na tela até o tamanho do dedo). */
    const zoomKeys = (dir) => {
        const cur = kb.keyPx || MIN_KEY;
        let next = cur + dir * KEY_STEP;
        if (next >= MIN_KEY - 1) next = MIN_KEY;
        prefs.kbKey = dir < 0 && next <= kb.fitPx + 1 ? 0 : next; // 0 = caber na tela (o padrão)
        storage.set(PREFS_KEY, prefs);
        fitKeyboard(false);
    };
    kb.minus.addEventListener("click", () => zoomKeys(-1));
    kb.plus.addEventListener("click", () => zoomKeys(1));
    const syncKbRange = () => {
        const max = Math.max(0, kb.scroll.scrollWidth - kb.scroll.clientWidth);
        kb.range.max = String(max);
        kb.range.value = String(kb.scroll.scrollLeft);
    };
    /** Rola o teclado para a tecla i ficar à vista (center: no meio). */
    const keepKeyVisible = (i, center = false) => {
        if (!document.body.classList.contains("kb-wide") || !padEls[i]) return;
        const r = padEls[i].getBoundingClientRect(), s = kb.scroll.getBoundingClientRect();
        const margin = 40;
        if (!center && r.left >= s.left + margin && r.right <= s.right - margin) return;
        const left = kb.scroll.scrollLeft + (r.left + r.width / 2) - (s.left + s.width / 2);
        kb.scroll.scrollTo({ left, behavior: center ? "auto" : "smooth" });
    };
    kb.scroll.addEventListener("scroll", () => { kb.range.value = String(kb.scroll.scrollLeft); }, { passive: true });
    kb.range.addEventListener("input", () => { kb.scroll.scrollLeft = Number(kb.range.value); });
    const octavePx = () => kb.keyPx * 7 || 200;
    kb.left.addEventListener("click", () => kb.scroll.scrollBy({ left: -octavePx(), behavior: "smooth" }));
    kb.right.addEventListener("click", () => kb.scroll.scrollBy({ left: octavePx(), behavior: "smooth" }));
    let fitTimer = 0;
    let lastFill = null;
    window.addEventListener("resize", () => {
        clearTimeout(fitTimer);
        fitTimer = setTimeout(() => {
            staff.refit();
            const fill = fillAr();
            // Deitado (ou acabou de deitar/levantar): o teclado é redesenhado na nova proporção.
            if (mode.look === "teclado" && (fill || lastFill) && Math.abs((fill || 0) - (lastFill || 0)) > 0.05) { lastFill = fill; build({ keepStaff: true }); }
            else fitKeyboard(false);
        }, 150);
    });

    // ---------- Celular em pé: opções recolhidas em "⚙ Opções" ----------
    const optsBtn = $("btn-opts");
    const renderOptsSummary = () => {
        const sel = (el) => (el && !el.closest("[hidden]") ? el.options[el.selectedIndex]?.text : "");
        $("opts-sum").textContent = [sel(ui.play), sel(ui.mode)].filter(Boolean).join(" · ");
    };
    optsBtn.addEventListener("click", () => {
        const open = !document.body.classList.contains("opts-open");
        document.body.classList.toggle("opts-open", open);
        optsBtn.setAttribute("aria-expanded", String(open));
        if (!open) setTimeout(() => fitKeyboard(false), 50);
    });

    // ---------- Pentagrama (só nos modelos de teclado) ----------
    const staffOn = () => mode.look === "teclado" && prefs.staff !== "0"; // "1" cor com nome, "3" só cor, "2" só preto
    const STAFF_LOOKS = { 1: "nome", 2: "preto", 3: "cor" };

    // ---------- Notas caindo (Executar música, modelos de teclado) ----------
    // Cada nota é uma barra na cor da tecla que desce até ela: chega na linha de baixo
    // quando a nota toca, e o comprimento é a duração. A posição segue a música em ms
    // (flow vai de `from` a `to` entre t0 e t0 + dur); no Praticar fica parada esperando você.
    const fall = {
        el: $("cascade"),
        notes: [],     // { t0, t1, i, mine, left } em ms desde o começo do trecho
        flow: { from: 0, to: 0, t0: 0, dur: 0 },
        raf: 0,
        faces: null, facesOf: null, // .face de cada tecla (para achar o x na tela)
        px: 0.12,      // pixels por ms (com a Velocidade: a mesma distância por tempo)
    };
    const fallOn = () => isMusic() && mode.look === "teclado" && prefs.cascade !== "0";
    const fallPos = () => {
        const f = fall.flow;
        const k = f.dur > 0 ? Math.min(1, Math.max(0, (performance.now() - f.t0) / f.dur)) : 1;
        return f.from + (f.to - f.from) * k;
    };
    /** A posição vai de from a to em dur ms, começando daqui a delay ms. */
    const fallSet = (from, to, dur, delay = 0) => {
        fall.flow = { from, to, t0: performance.now() + delay, dur };
        fallKick();
    };
    /** Desliza da posição atual até `to` (Praticar: a próxima nota chega na linha). */
    const fallGlide = (to, dur = 220) => fallSet(fallPos(), to, dur);
    const fallFreeze = () => { const p = fallPos(); fall.flow = { from: p, to: p, t0: 0, dur: 0 }; fallKick(); };
    const fallShow = () => {
        const on = fallOn();
        if (fall.el.hidden === !on) { fallKick(); return; }
        fall.el.hidden = !on;
        document.body.classList.toggle("with-fall", on);
        fallKick();
    };
    const fallKick = () => { if (!fall.raf && !fall.el.hidden) fall.raf = requestAnimationFrame(fallDraw); };
    const roundRect = (g, x, y, w, h, r) => {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
    };
    function fallDraw() {
        fall.raf = 0;
        const cv = fall.el;
        if (cv.hidden) return;
        const w = cv.clientWidth, h = cv.clientHeight;
        if (!w || !h) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
            cv.width = Math.round(w * dpr);
            cv.height = Math.round(h * dpr);
        }
        const g = cv.getContext("2d");
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        if (fall.facesOf !== padEls) { fall.faces = padEls.map((el) => el?.querySelector(".face")); fall.facesOf = padEls; }
        const box = cv.getBoundingClientRect();
        const xs = fall.faces.map((face) => {
            if (!face) return null;
            const r = face.getBoundingClientRect();
            return [r.left - box.left, r.width];
        });
        // Linhas-guia em cada Dó (ajudam a ver em que oitava a nota cai).
        g.lineWidth = 1;
        g.strokeStyle = "rgba(255,255,255,.07)";
        mode.pads.forEach((p, i) => {
            if (p.sharp || p.letter !== "C" || !xs[i]) return;
            const x = Math.round(xs[i][0]) + 0.5;
            g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
        });
        const pos = fallPos();
        const px = fall.px;
        const glows = [];
        for (const n of fall.notes) {
            const bottom = h - (n.t0 - pos) * px;
            const top = h - (n.t1 - pos) * px;
            if (bottom < 0 || top > h || !xs[n.i]) continue;
            const [x, kw] = xs[n.i];
            const pad = mode.pads[n.i];
            const active = n.t0 <= pos + 1 && pos < n.t1;
            const color = n.left ? shade(pad.color, -0.22) : pad.color;
            const bx = x + 1.5, bw = Math.max(3, kw - 3);
            const y0 = Math.max(-6, top + 1), y1 = Math.min(h, bottom - 1);
            if (y1 - y0 < 1) continue;
            g.globalAlpha = n.mine ? 1 : 0.38;
            g.shadowBlur = active ? 16 : 0;
            g.shadowColor = pad.color;
            roundRect(g, bx, y0, bw, y1 - y0, Math.min(6, bw / 3));
            g.fillStyle = color;
            g.fill();
            g.shadowBlur = 0;
            g.strokeStyle = active ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.28)";
            g.lineWidth = active ? 1.6 : 1;
            g.stroke();
            // Brilho em cima (como as teclas).
            g.globalAlpha *= 0.5;
            roundRect(g, bx + 2, y0 + 2, Math.max(1, bw * 0.3), Math.max(1, Math.min(y1 - y0 - 4, 18)), 3);
            g.fillStyle = "rgba(255,255,255,.55)";
            g.fill();
            if (active && n.mine) glows.push([x + kw / 2, kw, pad.color]);
        }
        g.globalAlpha = 1;
        // Linha de chegada e o brilho das notas tocando agora.
        const line = g.createLinearGradient(0, h - 3, 0, h);
        line.addColorStop(0, "rgba(255,255,255,0)");
        line.addColorStop(1, "rgba(255,255,255,.35)");
        g.fillStyle = line;
        g.fillRect(0, h - 3, w, 3);
        const now = performance.now();
        glows.forEach(([cx, kw, color]) => {
            const r = kw * (1.1 + 0.15 * Math.sin(now / 90 + cx));
            const glow = g.createRadialGradient(cx, h, 0, cx, h, r);
            glow.addColorStop(0, "rgba(255,255,255,.85)");
            glow.addColorStop(0.35, color);
            glow.addColorStop(1, "rgba(0,0,0,0)");
            g.globalAlpha = 0.75;
            g.fillStyle = glow;
            g.fillRect(cx - r, h - r, 2 * r, r);
        });
        g.globalAlpha = 1;
        const moving = fall.flow.dur > 0 && now < fall.flow.t0 + fall.flow.dur;
        if (moving || glows.length || songPlaying() || practice) fall.raf = requestAnimationFrame(fallDraw);
    }
    /**
     * Prepara as notas caindo do trecho k0..k1: o tempo (ms) de cada instante, no mesmo
     * cálculo do ▶ Tocar (Andamento, Velocidade, mudanças de andamento). Devolve T(at).
     */
    const fallLoad = (events, k0, k1, quarter, firstTempo, mine) => {
        const U = MUSIC.UNIT;
        const T = new Map();
        let t = 0, prevAt = null, prevEv = null;
        for (let k = k0; k < k1; k++) {
            const ev = events[k];
            if (T.has(ev.at)) continue;
            if (prevAt != null) t += ((ev.at - prevAt) / U) * 4 * quarterAt(prevEv, quarter, firstTempo);
            T.set(ev.at, t);
            prevAt = ev.at;
            prevEv = ev;
        }
        const startAt = events[k0].at;
        fall.notes = [];
        for (let k = k0; k < k1; k++) {
            const ev = events[k];
            if (ev.kind !== "note") continue;
            const q = quarterAt(ev, quarter, firstTempo);
            ev.notes.forEach((n) => {
                const i = padForSemi(n.semi);
                if (i < 0 || (n.tied && ev.at > startAt)) return;
                const t0 = T.get(ev.at);
                fall.notes.push({ t0, t1: t0 + Math.max(60, (n.hold || ev.frac) * 4 * q * 0.94), i, mine: mine(ev), left: (ev.hand || "md").startsWith("me") });
            });
        }
        fall.px = 0.12 * (Number(prefs.speed) || 1);
        fallSet(0, 0, 0);
        return (at) => T.get(at) ?? t;
    };
    window.addEventListener("resize", () => fallKick());

    // ---------- Brilho e faíscas ao acertar (Praticar) ----------
    const sparkle = (i) => {
        const el = padEls[i];
        if (!el) return;
        el.classList.remove("hit");
        void el.getBoundingClientRect(); // recomeça a animação
        el.classList.add("hit");
        clearTimeout(el._hit);
        el._hit = setTimeout(() => el.classList.remove("hit"), 500);
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const r = (el.querySelector(".face") || el).getBoundingClientRect();
        const color = mode.pads[i].color;
        const cx = r.left + r.width / 2, cy = r.top + Math.min(r.height * 0.25, 30);
        for (let k = 0; k < 12; k++) {
            const s = document.createElement("span");
            s.className = "spark";
            const ang = Math.PI * (1.05 + Math.random() * 0.9); // para cima, em leque
            const dist = 26 + Math.random() * 46;
            s.style.left = `${cx}px`;
            s.style.top = `${cy}px`;
            s.style.setProperty("--c", k % 3 ? color : "#fff");
            s.style.setProperty("--dx", `${Math.cos(ang) * dist}px`);
            s.style.setProperty("--dy", `${Math.sin(ang) * dist}px`);
            s.style.animationDuration = `${0.45 + Math.random() * 0.35}s`;
            ui.confetti.append(s);
            setTimeout(() => s.remove(), 900);
        }
    };

    const setFigure = (name, dots = 0) => {
        const fig = window.SigaDinoStaff.FIGURES[name];
        const title = `${fig.title}${dots === 2 ? " com ponto duplo" : dots ? " pontuada" : ""}`;
        if (isMusic()) { ui.staffFigure.textContent = `Figura: ${title}`; return; }
        ui.staffFigure.textContent = isFree()
            ? `Figura: ${title} — ${prefs.meter ? `cabe no compasso ${prefs.meter}` : "toque mais rápido para mudar"}`
            : `Figura: ${fig.title}${name === "semibreve" ? " (devagar)" : name === "seminima" ? " (rápido)" : ""}`;
    };

    /** Prepara o pentagrama e redesenha a sequência atual (troca de ♯/♭ no meio da partida). */
    const setupStaff = () => {
        const on = staffOn();
        syncFields(); // campos das opções que valem agora (tabela OPTIONS)
        fallShow();
        staff.setManual(prefs.scroll === "barra");
        ui.staffBox.hidden = !on;
        document.body.classList.toggle("with-staff", on);
        document.body.classList.toggle("free-keys", isFree() && !isMusic() && mode.pads.some((p) => p.letter));
        staff.setMode(mode, noteName, prefs.accidental === "bemol", STAFF_LOOKS[prefs.staff] || "nome",
            { lead: isMusic(), deep: isMusic(), grand: isMusic() ? wantGrand(MUSIC.parse(mu.text.value)) : freeGrand() });
        if (isMusic()) { setFigure("seminima"); renderSong(); return; }
        staff.setLowClef(prefs.pauta === "dupla-sol" ? "sol8" : "fa"); // Tocar livre: mão esquerda grave
        freeFill = 0;
        freeBar = false;
        if (isFree()) staff.setMeter(prefs.meter); // "3/4" depois da clave
        const fig = staff.figureFor(E.timing(prefs.level, game?.length || 1).on);
        setFigure(isFree() ? "semibreve" : fig);
        if (!game || phase === "show" || phase === "wait") return;
        game.sequence.forEach((p) => staff.push(p, fig));
        if (game.won) staff.allDone();
        else if (phase === "input") for (let k = 0; k < game.step; k++) staff.done(k);
    };

    const renderKeys = () => {
        const list = mode.pads.filter((p) => p.keys.length).map((p) => `${p.keys[0].toUpperCase()} ${noteName(p)}`).join(" · ");
        ui.keys.textContent = isFree()
            ? `Toque à vontade ou use o teclado: ${list} · M som`
            : `Toque nos botões ou use o teclado: ${list} · Enter joga · P pausa · R repete · Esc para · M som`;
    };

    const setInputEnabled = (on) => {
        ui.device.classList.toggle("can-play", on);
        ui.btnReplay.disabled = !on;
        updatePauseButton();
    };

    /** Pode pausar enquanto a partida está em andamento (mostrando, esperando ou na vez do jogador). */
    const canPause = () => ["show", "input", "wait"].includes(phase);

    const updatePauseButton = () => {
        const paused = phase === "paused";
        ui.btnPause.disabled = !paused && !canPause();
        ui.btnPause.textContent = paused ? "▶" : "⏸";
        ui.btnPause.title = paused ? "Continuar (P)" : "Pausar (P)";
        ui.btnPause.setAttribute("aria-label", paused ? "Continuar" : "Pausar");
        ui.btnPause.classList.toggle("is-play", paused);
        document.body.classList.toggle("paused", paused);
    };

    /** Texto do visor; scale < 1 diminui a letra (nomes de 4 letras, como SOL♯). */
    const setCount = (text, scale = 1) => {
        if (!hub) return;
        hub.count.textContent = text;
        hub.count.setAttribute("font-size", f(hub.size * scale));
    };
    const setHubText = (text) => { if (hub) hub.text.textContent = text; };
    const two = (n) => String(n).padStart(2, "0");

    const setStatus = (text, kind = "") => {
        ui.status.textContent = text;
        ui.status.className = `status ${kind}`.trim();
    };

    const renderProgress = () => {
        if (!game || !game.length) { ui.progress.innerHTML = ""; return; }
        const seq = game.sequence;
        ui.progress.innerHTML = seq.map((p, i) => {
            const done = game.won || (phase === "input" && i < game.step);
            return `<span class="${done ? "done" : ""}" style="--c:${mode.pads[p].color}"></span>`;
        }).join("");
    };

    const renderScore = () => {
        const best = records[recordKey()] || 0;
        ui.scoreNow.textContent = game ? String(currentScore()) : "0";
        ui.scoreBest.textContent = String(best);
        ui.recordInfo.textContent = `${mode.title} · ${levelName()}`;
    };

    /** Passos completados: a sequência atual ainda não conta, a não ser na vitória. */
    const currentScore = () => (game.won ? game.length : game.score);

    // ---------- Acender botões ----------
    /** Frequência do botão i: a do modo, ou a própria da opção de som (tones4). */
    const padFreq = (i) => {
        const tones = SOUNDS[prefs.timbre]?.tones4;
        return tones && mode.pads.length === 4 ? tones[i] : mode.pads[i].freq;
    };

    /**
     * Acende o botão i por ms e toca a nota. Com sync (músicas e sequências tocadas pelo
     * jogo), luz e som saem juntos pela opção "Luz × som" (a luz espera o som sair do
     * alto-falante, ou o som espera a luz); no toque do jogador a luz é na hora, debaixo do dedo.
     */
    const light = (i, ms, freq = padFreq(i), sync = false, expr = null, timbre = undefined) => {
        const el = padEls[i];
        if (!el) return;
        // Tecla de um teclado MIDI: a nota real (mesmo fora do teclado da tela), na força
        // tocada, e soando até a tecla ser solta (midiOff).
        const t = midiTouch;
        midiTouch = null;
        if (t && !sync) {
            if (mode.look === "teclado") freq = t.freq;
            expr = { vel: t.vel };
            ms = MIDI_HOLD_MS;
            t.freqUsed = freq;
        }
        const off = sync ? sound.syncMs() : 0;
        sound.pad(freq, ms / 1000, Math.max(0, -off) / 1000, expr, timbre);
        // Brilho pela força da nota (Expressão e teclado MIDI): a melodia acende mais forte.
        const glow = expr?.vel ? Math.max(0.45, Math.min(1.35, 0.25 + 0.85 * expr.vel)).toFixed(2) : "";
        const on = () => {
            if (songPlaying()) keepKeyVisible(i);
            if (glow) el.style.setProperty("--vel", glow); else el.style.removeProperty("--vel");
            el.classList.add("lit");
            clearTimeout(el._off);
            el._off = setTimeout(() => el.classList.remove("lit"), ms);
        };
        const lag = Math.max(0, off);
        clearTimeout(el._on);
        if (lag > 5) el._on = setTimeout(on, lag); else on();
    };
    /** Pentagrama no mesmo atraso do som (ver light). */
    const staffLight = (slot, ms, done = false, vel = 0) => {
        const id = songRun; // parou ou pausou antes de acender: não acende na pauta nova
        const go = () => { if (id === songRun) { staff.light(slot, ms, vel); if (done) staff.done(slot); } };
        const lag = Math.max(0, sound.syncMs());
        if (lag > 5) setTimeout(go, lag); else go();
    };

    /** Onda de luz pelas teclas (da esquerda para a direita; back = de volta), sem som. */
    const keyWave = async (back = false) => {
        if (mode.look !== "teclado" || !padEls.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const order = padEls.map((_, i) => i);
        if (back) order.reverse();
        const step = Math.min(22, 560 / order.length);
        order.forEach((i, k) => setTimeout(() => {
            padEls[i]?.querySelector(".face")?.animate(
                [{ fill: "var(--lit)", filter: "drop-shadow(0 0 7px var(--glow))" }, { filter: "none" }],
                { duration: 420, easing: "ease-out" });
        }, k * step));
        await sleep(order.length * step + 60);
    };

    const flashAll = async (times, ms, id) => {
        for (let t = 0; t < times; t++) {
            if (id !== run) return;
            padEls.forEach((el) => el.classList.add("lit"));
            await sleep(ms);
            padEls.forEach((el) => el.classList.remove("lit"));
            await sleep(ms * 0.8);
        }
    };

    // ---------- Partida ----------
    const clearAnswerTimer = () => clearTimeout(answerTimer);

    const armAnswerTimer = () => {
        clearAnswerTimer();
        const { wait } = E.timing(prefs.level, game.length);
        const id = run;
        answerTimer = setTimeout(() => { if (id === run && phase === "input") miss(true); }, wait);
    };

    const startGame = () => {
        if (isFree()) return;
        sound.ensure();
        sound.load(prefs.timbre);
        stop();
        const id = run;
        game = E.createGame({ padCount: mode.pads.length, goal: Number(prefs.goal), strict: prefs.strict === "1" });
        ui.btnStart.textContent = "Recomeçar";
        hub.el.setAttribute("aria-label", "Recomeçar");
        setStatus("Preste atenção…");
        sound.start();
        nextRound(id, 650);
    };

    /** Pausa: cancela a sequência e o tempo de resposta; ao continuar, a sequência toca de novo. */
    const pause = () => {
        if (!canPause()) return;
        run++;
        clearAnswerTimer();
        phase = "paused";
        padEls.forEach((el) => el.classList.remove("lit"));
        setInputEnabled(false);
        setHubText("PAUSA");
        hub?.el.setAttribute("aria-label", "Continuar");
        setStatus("Jogo pausado. Toque em ▶ (ou no centro do aparelho) para continuar.", "soft");
    };

    const resume = async () => {
        if (phase !== "paused") return;
        sound.ensure();
        const id = run;
        phase = "wait";
        setHubText("PASSO");
        hub?.el.setAttribute("aria-label", "Recomeçar");
        setInputEnabled(false);
        setStatus("Continuando… preste atenção!");
        await sleep(600);
        if (id !== run) return;
        playback(id);
    };

    const togglePause = () => (phase === "paused" ? resume() : pause());

    /** Centro do aparelho: continua se estiver pausado; senão, joga/recomeça. */
    const hubAction = () => (phase === "paused" ? resume() : startGame());

    /** Interrompe tudo (troca de opção, Esc ou nova partida). */
    const stop = () => {
        run++;
        clearAnswerTimer();
        phase = "idle";
        padEls.forEach((el) => el.classList.remove("lit"));
        setInputEnabled(false);
    };

    const nextRound = async (id, delay) => {
        game.addStep();
        phase = "wait";
        updatePauseButton();
        setCount(two(game.length));
        setHubText("PASSO");
        renderScore();
        renderProgress();
        await sleep(delay);
        if (id !== run) return;
        playback(id);
    };

    const playback = async (id) => {
        phase = "show";
        setInputEnabled(false);
        game.resetStep();
        renderProgress();
        setStatus(game.length === 1 ? "Observe o botão que acender." : `Observe a sequência de ${game.length} passos.`);
        const { on, gap } = E.timing(prefs.level, game.length);
        const figure = staff.figureFor(on);
        staff.clear();
        setFigure(figure);
        for (const i of game.sequence) {
            if (id !== run) return;
            light(i, on, padFreq(i), true);
            staffLight(staff.push(i, figure, 0), on);
            await sleep(on + gap);
        }
        if (id !== run) return;
        phase = "input";
        setInputEnabled(true);
        setStatus("Sua vez! Repita a sequência.", "turn");
        renderProgress();
        armAnswerTimer();
    };

    /** Botão "Ouvir de novo": repete a sequência (ajuda, sem perder nada). */
    const replay = () => {
        if (phase !== "input") return;
        clearAnswerTimer();
        playback(run);
    };

    const press = (i, source = "") => {
        sound.ensure();
        if (phase === "free") { playFree(i, source); return; }
        if (phase !== "input") return;
        const { on } = E.timing(prefs.level, game.length);
        const expected = game.expected();
        const at = game.step;
        const result = game.press(i);
        if (result === "retry" || result === "over") { miss(false, i, expected, at); return; }

        light(i, Math.min(on, 260));
        staff.light(at, Math.min(on, 260));
        staff.done(at);
        renderProgress();
        if (result === "ok") { armAnswerTimer(); return; }

        clearAnswerTimer();
        setInputEnabled(false);
        if (result === "win") { win(); return; }
        setStatus(pick(["Isso!", "Boa!", "Mandou bem!", "Certinho!"]), "good");
        nextRound(run, 800);
    };

    const pick = (list) => list[Math.floor(Math.random() * list.length)];

    /** Erro ou tempo esgotado. */
    const miss = async (timedOut, pressed = -1, expected = game.expected(), at = game.step) => {
        const id = run;
        clearAnswerTimer();
        setInputEnabled(false);
        phase = "wait";
        if (timedOut) {
            game.press(-1); // registra o erro na partida
            if (game.strict) sound.gameOver(); else sound.timeout();
        } else {
            if (game.strict) sound.gameOver(); else sound.error();
            if (padEls[pressed]) padEls[pressed].classList.add("wrong");
            setTimeout(() => padEls[pressed]?.classList.remove("wrong"), 600);
        }
        if (!game.strict) {
            setStatus(timedOut
                ? "Sem pressa! Vamos ouvir de novo. 🎵"
                : pick(["Quase! Vamos ouvir de novo. 🎵", "Foi por pouco! Ouça mais uma vez.", "Tudo bem, acontece! Ouça de novo."]), "soft");
            await sleep(1100);
            if (id !== run) return;
            playback(id);
            return;
        }

        // Fim de jogo: mostra qual era o botão certo.
        phase = "over";
        updatePauseButton();
        const score = game.score;
        const best = saveRecord(score);
        const name = mode.pads[expected] ? noteName(mode.pads[expected]) : "";
        const opening = timedOut ? "O tempo acabou — boa tentativa!" : "Boa tentativa!";
        const result = score
            ? ` Você acertou ${score} ${score === 1 ? "passo" : "passos"}${best ? " — novo recorde! 🏆" : "."}`
            : "";
        setCount(two(score));
        setStatus(`${opening}${result} O próximo era ${name}. Vamos jogar de novo? 💪`, "soft");
        setHubText("JOGAR");
        hub.el.setAttribute("aria-label", "Jogar de novo");
        ui.btnStart.textContent = "Jogar de novo";
        renderScore();
        await sleep(700);
        for (let t = 0; t < 3 && id === run; t++) {
            padEls[expected]?.classList.add("lit");
            staff.light(at, 260);
            await sleep(260);
            padEls[expected]?.classList.remove("lit");
            await sleep(200);
        }
    };

    const win = async () => {
        const id = run;
        phase = "over";
        updatePauseButton();
        game.won = true;
        const best = saveRecord(game.length);
        setCount("★★");
        setHubText("VENCEU");
        setStatus(`Você venceu! Repetiu os ${game.length} passos${best ? " — novo recorde! 🏆" : "!"}`, "good");
        ui.btnStart.textContent = "Jogar de novo";
        hub.el.setAttribute("aria-label", "Jogar de novo");
        renderScore();
        renderProgress();
        staff.allDone();
        sound.win(mode.pads.map((p, i) => padFreq(i)));
        confetti();
        await sleep(400);
        await flashAll(3, 180, id);
    };

    /** Guarda o recorde do modo + velocidade. Devolve true se for novo recorde. */
    const saveRecord = (score) => {
        const key = recordKey();
        window.DinoRanking?.score("siga-o-dino", `${MODES[modeId()].title} · ${levelName()}`, score, { unit: "passos" });
        if (score <= (records[key] || 0)) return false;
        records[key] = score;
        storage.set(RECORDS_KEY, records);
        return true;
    };

    const confetti = (count = 70) => {
        const colors = mode.pads.map((p) => p.color);
        for (let i = 0; i < count; i++) {
            const s = document.createElement("span");
            s.style.left = `${Math.random() * 100}%`;
            s.style.background = colors[i % colors.length];
            s.style.setProperty("--drift", `${(Math.random() - 0.5) * 200}px`);
            s.style.setProperty("--spin", `${Math.random() * 900}deg`);
            s.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
            s.style.animationDelay = `${Math.random() * 0.4}s`;
            ui.confetti.append(s);
            setTimeout(() => s.remove(), 4200);
        }
    };

    let freeAt = 0;        // coluna do pentagrama no Tocar livre (acorde = mesma coluna)
    let freeFill = 0;      // com compasso: quanto do compasso (em semínimas) as notas já ocupam
    let freeMeasure = 0;   // número do compasso que está sendo tocado (Tocar livre com compasso)
    let freeBar = false;   // o compasso encheu: a próxima nota começa outro (barra antes dela)
    let freeFit = { figure: "semibreve", dots: 0, q: 4 }; // figura da última nota (o acorde usa a mesma)
    let songMeterText = ""; // fórmula de compasso da música do editor ("9/8")
    /** Semínimas que cabem no compasso ("3/4" = 3, "6/8" = 3, "C" = 4); 0 = sem compasso. */
    const meterQuarters = (text) => {
        const t = text === "C" ? "4/4" : text === "¢" ? "2/2" : String(text || "");
        const m = /^(\d{1,2})\/(\d{1,2})$/.exec(t);
        return m ? (Number(m[1]) * 4) / Number(m[2]) : 0;
    };
    /** Compasso valendo para as teclas tocadas: o do Tocar livre ou o da música do editor. */
    const freeMeterText = () => (isMusic() ? songMeterText : isFree() ? prefs.meter : "");
    // Figuras possíveis (nome, pontos, semínimas), da maior para a menor.
    const FIT_FIGS = [["breve", 0, 8], ["semibreve", 1, 6], ["semibreve", 0, 4], ["minima", 1, 3], ["minima", 0, 2],
        ["seminima", 1, 1.5], ["seminima", 0, 1], ["colcheia", 1, 0.75], ["colcheia", 0, 0.5], ["semicolcheia", 0, 0.25]];
    const QUARTERS = { breve: 8, semibreve: 4, minima: 2, seminima: 1 };
    /**
     * Com compasso, a figura pedida pelo ritmo tem que caber no que sobra do compasso:
     * no 3/4 a semibreve (4 tempos) vira mínima pontuada; no fim do compasso, a maior que couber.
     */
    const fitFigure = (name, cap) => {
        const q = QUARTERS[name] || 1;
        if (!cap) return { figure: name, dots: 0, q };
        const want = Math.min(q, cap - freeFill);
        const [figure, dots, v] = FIT_FIGS.find(([, , val]) => val <= want + 1e-9) || FIT_FIGS[FIT_FIGS.length - 1];
        return { figure, dots, q: v };
    };
    /** Pauta dupla no Tocar livre: só quando escolhida na opção Pauta ("Sol e Fá"). */
    const freeGrand = () => isFree() && !isMusic() && prefs.pauta.startsWith("dupla");
    /**
     * Notas do Tocar livre desenhadas no pentagrama, na ordem: o ⟵ apaga a última (nota ou
     * acorde) sem mexer nas outras. Se o pentagrama foi limpo ou redesenhado por outro
     * motivo (trocou o compasso, a pauta…), a lista antiga não vale mais e recomeça.
     */
    let freeLog = [];
    const logFree = (entry) => {
        const last = freeLog[freeLog.length - 1];
        if (last && entry.slot !== last.slot && entry.slot !== last.slot + 1) freeLog = [];
        freeLog.push(entry);
        // Guarda só as últimas notas (o bastante para ir apagando uma a uma).
        if (freeLog.length > 800) {
            let k = freeLog.length - 600;
            while (k < freeLog.length && freeLog[k].at === freeLog[k - 1].at) k++;
            freeLog = freeLog.slice(k);
        }
        renderUndo();
    };
    const renderUndo = () => {
        ui.btnStaffUndo.disabled = !freeLog.length && !/;\s*$/.test(tr.text.value);
    };
    const undoFree = () => {
        if (!isFree() || isMusic() || practice) return;
        let undone = false;
        const last = freeLog[freeLog.length - 1];
        if (last && staff.length === last.slot + 1) {
            // Tira a última coluna (a nota, ou o acorde inteiro) e volta o compasso para antes dela.
            let k = freeLog.length - 1;
            while (k > 0 && freeLog[k - 1].at === last.at) k--;
            ({ freeAt, freeFill, freeMeasure, freeBar, freeFit } = freeLog[k].snap);
            freeLog = freeLog.slice(0, k);
            lastFreeAt = lastChordAt = 0;
            staff.pop(); // só a última coluna some; as outras notas ficam como estão
            undone = true;
        } else freeLog = [];
        // No código: tira a última nota (ou acorde), do ";" anterior até o último ";".
        const text = tr.text.value.replace(/\s+$/, "");
        if (text.endsWith(";")) {
            const cut = text.slice(0, -1).lastIndexOf(";");
            replaceText(tr.text, cut < 0 ? "" : text.slice(0, cut + 1));
            tr.text.scrollTop = tr.text.scrollHeight;
            renderFree();
            undone = true;
        }
        renderUndo();
        if (undone) setStatus("Última nota apagada. ⟵", "turn");
    };
    /** Tocar livre: acende e toca; no visor aparece a nota (se o nome for curto). */
    const playFree = (i, source = "") => {
        if (practice) { practicePress(i); return; } // praticando: a tecla é a resposta
        light(i, 420);
        if (songPlaying()) return; // a música do editor está tocando: só acende e toca
        // A figura segue o ritmo de quem toca: devagar = semibreve, rápido = semínima.
        // Acorde só quando outra tecla/dedo bate quase junto com a anterior, que ainda está
        // apertada. Escala rápida ou glissando (o mesmo dedo arrastando) seguem nota a nota.
        const now = performance.now();
        const snap = { freeAt, freeFill, freeMeasure, freeBar, freeFit }; // para o ⟵ (apagar a última nota)
        const gapMs = lastFreeAt ? now - lastFreeAt : 2000;
        const chord = gapMs < CHORD_MS && now - chordStart < 120
            && source && lastSource && source !== lastSource && held.has(lastSource);
        lastSource = source;
        const sinceChord = lastChordAt ? now - lastChordAt : 99999;
        let newBar = false;
        if (!chord) {
            chordStart = now;
            // A figura sai do intervalo entre um toque (ou acorde) e o próximo.
            freeFigure = sinceChord > 900 ? "semibreve" : sinceChord > 450 ? "minima" : "seminima";
            // Com compasso: a figura se ajusta ao que sobra e o compasso cheio ganha a barra.
            const cap = meterQuarters(freeMeterText());
            freeFit = fitFigure(freeFigure, cap);
            newBar = freeBar;
            freeBar = false;
            if (cap) {
                freeFill += freeFit.q;
                if (freeFill >= cap - 1e-9) { freeFill = 0; freeBar = true; }
            } else freeFill = 0;
            lastChordAt = now;
            if (staffOn()) setFigure(freeFit.figure, freeFit.dots);
        }
        lastFreeAt = now;
        if (!chord) freeAt++;
        // Piano no Tocar livre (pauta dupla): abaixo do Dó central vai para a clave de Fá;
        // o acorde com notas dos dois lados fica na mesma vertical (mesma coluna, freeAt).
        const hand = staff.grand && mode.pads[i].octave < 0 ? "me" : "md";
        if (staffOn()) {
            const slot = staff.push(i, freeFit.figure, 420, chord, { hand, at: freeAt, dotted: freeFit.dots, bar: newBar });
            staff.done(slot);
            // Com compasso: o número de cada compasso no pé da pauta.
            let measure = 0;
            if (!chord && freeMeterText() && !isMusic() && prefs.measures !== "0" && (newBar || staff.length === 1)) {
                freeMeasure = newBar ? freeMeasure + 1 : 1;
                staff.measureNumber(slot, freeMeasure);
                measure = freeMeasure;
            }
            if (!isMusic()) logFree({ i, figure: freeFit.figure, dots: freeFit.dots, chord, hand, at: freeAt, bar: newBar, slot, measure, snap });
        }
        if (!isMusic()) transcribe(i, freeFit, chord, sinceChord, newBar);
        const pad = mode.pads[i];
        const text = noteName(pad);
        setCount(text.length <= 4 ? text.toUpperCase() : "♪", text.length > 3 ? 0.78 : 1);
    };

    // =================================================================
    // Executar música (notas): editor + leitura do código + tocar
    // =================================================================
    const MUSIC = window.SigaDinoMusic;

    /**
     * Troca todo o texto de uma caixa como se fosse digitado: assim o Ctrl+Z desfaz
     * (abrir arquivo, carregar exemplo, limpar…). Se o navegador não deixar, troca direto.
     */
    const replaceText = (area, text) => {
        if (area.value === text) return;
        const visible = area.offsetParent !== null;
        if (visible) {
            const before = document.activeElement;
            area.focus({ preventScroll: true });
            area.select();
            const ok = text ? document.execCommand("insertText", false, text) : document.execCommand("delete");
            const done = ok && area.value === text;
            if (done) { area.setSelectionRange(0, 0); area.scrollTop = 0; }
            // Devolve o foco (senão as teclas do computador escreveriam no texto em vez de tocar).
            if (before !== area) { area.blur(); before?.focus?.({ preventScroll: true }); }
            if (done) return;
        }
        area.value = text;
    };
    /** Ctrl+P também cola (além do Ctrl+V), nas caixas de texto das músicas. */
    const pasteShortcut = (area) => area.addEventListener("keydown", async (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "p") return;
        e.preventDefault(); // não abre a impressão
        try {
            const text = await navigator.clipboard.readText();
            if (text && !document.execCommand("insertText", false, text)) area.setRangeText(text, area.selectionStart, area.selectionEnd, "end");
            area.dispatchEvent(new Event("input"));
        } catch {
            setStatus("O navegador não deixou colar com Ctrl+P. Use Ctrl+V.", "soft");
        }
    });
    const SONG_KEY = "dinogames-sigadino-song";
    const mu = {
        text: $("song-text"), name: $("song-name"), tempo: $("song-tempo"), example: $("song-example"),
        open: $("btn-song-open"), save: $("btn-song-save"), saveAs: $("btn-song-saveas"),
        play: $("btn-song-play"), stop: $("btn-song-stop"),
        nav: $("practice-nav"), prev: $("btn-practice-prev"), next: $("btn-practice-next"), playHere: $("btn-song-here"), practice: $("btn-song-practice"),
        practiceHand: $("practice-hand"), practiceHint: $("practice-hint"), speed: $("song-speed"), metro: $("song-metro"), expr: $("song-expr"), sync: $("song-sync"), clear: $("btn-song-clear"), file: $("song-file"), info: $("song-info"),
        pdf: $("btn-song-pdf"), midi: $("btn-song-midi"), transpDown: $("btn-transp-down"), transpUp: $("btn-transp-up"), transp: $("song-transp"), timbre: $("song-timbre"), timbreMe: $("song-timbre-me"),
    };
    /**
     * Opções (os seletores das ⚙ Opções e da barra da música), num lugar só:
     *   key     nome em prefs (o valor fica salvo)
     *   el      o <select>
     *   field   o campo em volta (label) que some quando a opção não vale; show diz quando aparece
     *   change  o que refazer quando muda
     * O Modelo (lista que muda com o jogo), o Som e o Teclado MIDI têm código próprio.
     */
    const letters = () => mode.pads.some((p) => p.letter);
    const piano = () => mode.look === "teclado";
    const OPTIONS = [
        { key: "play", el: ui.play, change: () => { renderModeOptions(); mode = pickMode(); resetIdle(); build(); } },
        { key: "accidental", el: ui.accidental, field: ui.fieldAccidental, show: () => mode.pads.some((p) => p.flat), change: () => build() },
        { key: "names", el: ui.names, field: ui.fieldNames, show: letters, change: () => build() },
        { key: "staff", el: ui.staffOpt, field: ui.fieldStaff, show: piano, change: () => build() },
        { key: "pauta", el: ui.pautaOpt, field: ui.fieldPauta, show: () => staffOn() && isFree(), change: () => (isMusic() ? renderSong() : build()) },
        { key: "teclado", el: ui.tecladoOpt, field: ui.fieldTeclado, show: isMusic, change: () => { stopSong(); mode = pickMode(); build(); } },
        { key: "keys", el: ui.keysOpt, field: ui.fieldKeys, show: piano, change: () => build() },
        { key: "beams", el: ui.beamsOpt, field: ui.fieldBeams, show: () => isMusic() && staffOn(), change: () => renderSong() },
        { key: "measures", el: ui.measuresOpt, field: ui.fieldMeasures, show: () => isFree() && staffOn(), change: () => (isMusic() ? renderSong() : build()) },
        { key: "scroll", el: ui.scrollOpt, field: ui.fieldScroll, show: () => isFree() && staffOn(), change: () => { staff.setManual(prefs.scroll === "barra"); staff.syncScroll(); } },
        { key: "meter", el: ui.meterOpt, field: ui.fieldMeter, show: () => isFree() && !isMusic() && letters(), change: () => {
            build();
            setStatus(prefs.meter
                ? `Compasso ${prefs.meter}: as figuras das notas se ajustam ao que cabe em cada compasso. 🎼`
                : "Sem compasso: a figura segue só o ritmo de quem toca.", "turn");
        } },
        // Expressão e Notas caindo: lidas a cada instante (valem na hora, mesmo tocando).
        { key: "expr", el: mu.expr, field: ui.fieldExpr, show: isMusic, change: () => {} },
        { key: "cascade", el: ui.cascadeOpt, field: ui.fieldCascade, show: () => isMusic() && piano(), change: () => fallShow() },
        { key: "level", el: ui.level, change: () => restartIfPlaying("Velocidade alterada. Toque em Jogar para começar.") },
        { key: "strict", el: ui.strict, change: () => restartIfPlaying("Opção alterada. Toque em Jogar para começar.") },
        { key: "goal", el: ui.goal, change: () => restartIfPlaying("Objetivo alterado. Toque em Jogar para começar.") },
        // Barra da música. Praticando, a nova mão ou dica recomeça a prática; no ▶ Tocar vale na hora.
        { key: "practiceHand", el: mu.practiceHand, change: () => { if (practice) practiceSong(); } },
        { key: "practiceHint", el: mu.practiceHint, change: () => { if (practice) practiceSong(); } },
        { key: "speed", el: mu.speed, change: () => { if (songPlaying()) setStatus("A nova Velocidade vale na próxima vez que tocar ou praticar.", "soft"); } },
        { key: "metro", el: mu.metro, change: () => { if (songPlaying() && !practice) setStatus("A contagem muda na próxima vez que tocar; o tique muda já.", "soft"); } },
        { key: "sync", el: mu.sync, change: () => { sound.sync = prefs.sync; } },
        { key: "timbreMe", el: mu.timbreMe, change: () => {
            sound.load(prefs.timbreMe || prefs.timbre);
            if (!songPlaying()) sound.pad(freqOfSemi(-12), 0.35, 0, null, handTimbre("me")); // amostra do som da mão esquerda
        } },
    ];
    /** Esconde os campos das opções que não valem no jogo e no modelo de agora. */
    const syncFields = () => OPTIONS.forEach((o) => { if (o.field) o.field.hidden = !o.show(); });
    /** Som de cada mão: a mão esquerda pode ter o seu (opção Som da ME); "" = o mesmo do Som. */
    const handTimbre = (hand) => (String(hand || "").startsWith("me") && prefs.timbreMe) || prefs.timbre;
    const savedSong = storage.get(SONG_KEY);
    // Texto guardado na numeração antiga das oitavas (Dó central = C/1C): passa para 4C uma vez.
    if (savedSong?.text && savedSong.oct !== 4) { savedSong.text = MUSIC.migrateOctaves(savedSong.text); savedSong.oct = 4; storage.set(SONG_KEY, savedSong); }
    const song = {
        name: savedSong?.name || MUSIC.EXAMPLES[0].file,
        handle: null,          // arquivo aberto (quando o navegador deixa salvar por cima)
        dirty: false,          // mudou desde que abriu/salvou
        textTempo: 0,          // andamento escrito no texto (para saber se o usuário mudou)
        transp: 0,             // semitons transpostos (−½ / +½) desde que a música foi carregada
        edited: !!savedSong?.edited, // o texto mudou desde que foi carregado (da lista ou de um arquivo)
    };
    let songEvents = [];       // eventos lidos (para redesenhar o pentagrama)
    let songRun = 0;           // muda para cancelar a música tocando
    let songAt = -1;           // evento tocando agora (-1 = parada)
    const songPlaying = () => songAt >= 0;
    // Música pausada: { at, stopAt, part } — o ▶ Continuar segue do instante at (em unidades
    // de MUSIC.UNIT, para valer mesmo que o texto mude) até stopAt (fim do trecho; null = fim).
    let songPause = null;
    let songCur = null;        // instante tocando agora (para a pausa saber onde parou)
    /** A mão que o ▶ Tocar toca (opção Mão): as duas, só a direita (MD, MD2) ou só a esquerda. */
    const hears = (ev, hands) => hands === "ambas" || (ev.hand || "md").startsWith(hands);
    /** Opção Mão valendo para a música: só ME numa música sem mão esquerda toca tudo. */
    const songHands = (parsed) => (prefs.practiceHand === "me" && parsed.hands < 2 ? "ambas" : prefs.practiceHand);

    /** Semitons a partir do Dó central de cada tecla (pela frequência). */
    const semiOf = (pad) => Math.round(12 * Math.log2(pad.freq / 261.63));
    /** Tecla que toca a nota; fora do teclado, a mesma nota na oitava mais perto. */
    const padForSemi = (semi) => {
        let best = -1, dist = Infinity;
        mode.pads.forEach((p, i) => {
            const s = semiOf(p);
            if (s === semi) { best = i; dist = -1; }
            else if (dist >= 0 && (((s - semi) % 12) + 12) % 12 === 0 && Math.abs(s - semi) < dist) { best = i; dist = Math.abs(s - semi); }
        });
        return best;
    };
    const freqOfSemi = (semi) => +(261.63 * Math.pow(2, semi / 12)).toFixed(2);
    const countText = (n) => `${n} ${n === 1 ? "nota/pausa lida" : "notas/pausas lidas"}.`;
    /** Contagem + avisos da leitura (nota que não cabe no compasso, código não entendido…). */
    const infoText = ({ events, warnings }) => [
        countText(events.length),
        warnings.length ? `Aviso: ${warnings.slice(0, 3).join("; ")}${warnings.length > 3 ? ` (e mais ${warnings.length - 3})` : ""}.` : "",
    ].filter(Boolean).join(" ");

    /**
     * Guarda as oitavas da música e, no teclado automático, troca o teclado quando
     * a música passa a precisar de mais (ou de menos) oitavas. Devolve true se redesenhou.
     */
    const syncKeyboard = (info) => {
        const semis = info.events.flatMap((ev) => (ev.kind === "note" ? ev.notes.map((n) => n.semi) : []));
        songOctaves = semis.length ? [Math.floor(Math.min(...semis) / 12), Math.floor(Math.max(...semis) / 12)] : [0, 1];
        if (!isMusic()) return false;
        const next = pickMode();
        if (next === mode) return false;
        mode = next;
        build();
        return true;
    };

    /** Pauta dupla (clave de Sol + Fá): escolhida, ou automática quando o texto tem a mão esquerda. */
    const wantGrand = (info) => prefs.pauta.startsWith("dupla") || (prefs.pauta !== "sol" && (info.hands === 2 || lowStep(info) <= GRAND_STEP));
    /**
     * Clave da pauta de baixo: Fá (piano) ou Sol, para quem ainda não aprendeu a de Fá
     * (Pauta "Sol e Sol" ou a linha "Clave da mão esquerda: Sol" da música, na Automática).
     * Na clave de Sol, mão esquerda grave (abaixo do Sol de baixo) vai para a "Sol 8":
     * escrita uma oitava acima de como soa, com o 8 embaixo da clave.
     */
    const lowClefFor = (info) => {
        if (prefs.pauta === "dupla") return "fa";
        if (prefs.pauta === "dupla-sol") {
            if (info.lowClef === "sol2" || info.lowClef === "sol8") return info.lowClef;
            const me = info.events.flatMap((ev) => (ev.kind === "note" && String(ev.hand || "").startsWith("me") ? ev.notes.map((n) => n.step) : []));
            return Math.min(Infinity, ...me) >= -4 ? "sol2" : "sol8";
        }
        return info.lowClef || "fa";
    };
    /** Nota mais grave da música (step: 0 = Dó central, −1 = Si de baixo…). */
    const lowStep = (info) => Math.min(Infinity, ...info.events.flatMap((ev) => (ev.kind === "note" ? ev.notes.map((n) => n.step) : [])));
    // Abaixo do Fá de baixo (Mi, step −5: 3 linhas suplementares na clave de Sol) vale a pauta dupla.
    const GRAND_STEP = -5;
    let songSlots = [];        // posições no pentagrama de cada evento (uma por pauta)
    const FIGS = window.SigaDinoStaff.FIGURES;
    /**
     * Tempo do compasso (fração da semibreve) para agrupar as colcheias: composto (6/8, 9/8,
     * 12/8) = 3 colcheias; 2/2 e ¢ = mínima; os outros (e sem fórmula) = semínima.
     */
    const beatOf = (meter) => {
        const m = /^(\d{1,2})\/(\d{1,2})$/.exec(meter === "C" ? "4/4" : meter === "¢" ? "2/2" : String(meter || ""));
        if (!m) return 1 / 4;
        const beats = Number(m[1]), unit = Number(m[2]);
        if (unit >= 8 && beats % 3 === 0) return 3 / unit; // 3/8, 6/8, 9/8, 12/8
        if (unit >= 8) return 2 / unit;                    // 5/8, 7/8…: de 2 em 2
        return unit <= 2 ? 1 / 2 : 1 / 4;
    };

    /** Texto e opções da última pauta desenhada (ver refreshSong). */
    let rendered = null;
    // Opções que só mudam o som ou o treino (não o desenho da pauta).
    const SOUND_ONLY = new Set(["timbre", "timbreMe", "speed", "expr", "sync", "practiceHand", "practiceHint", "legend", "kbKey", "metro", "cascade", "midi"]);
    const renderKey = () => [mu.text.value, JSON.stringify(prefs, (k, v) => (SOUND_ONLY.has(k) ? undefined : v)), window.innerWidth].join("|");
    /**
     * Antes de tocar ou praticar: se a pauta já é desta música (mesmo texto, mesmas opções e
     * nada tocado depois), só acerta as notas já tocadas (as antes de songAt). Redesenhar
     * tudo fazia a partitura "recarregar" ao pausar e continuar.
     */
    const refreshSong = () => {
        if (!rendered || rendered.key !== renderKey() || rendered.len !== staff.length) return renderSong();
        staff.unmarkAll();
        songSlots.forEach((slots, k) => (slots || []).forEach((slot) => staff.done(slot, k < songAt)));
    };
    /** Desenha a música inteira na pauta (as já tocadas ficam fortes). */
    const renderSong = () => {
        if (!isMusic()) return;
        rendered = null;
        const info = MUSIC.parse(mu.text.value);
        staff.setLowClef(lowClefFor(info));
        staff.setGrand(wantGrand(info)); // ME: no texto → clave de Fá embaixo (na opção Automática)
        staff.setTitle(info.title); // linha "Música: …" do texto
        staff.setKey(info.key);     // "Tom: Ré♭ maior" → armadura depois da clave
        // Notas da música com linhas suplementares: o desenho cresce para caberem inteiras.
        const steps = info.events.flatMap((ev) => (ev.kind === "note" ? ev.notes.map((n) => n.step) : []));
        if (steps.length) staff.setRange(Math.min(...steps), Math.max(...steps));
        staff.setMeter(info.meter); // "Compasso: 4/4" → fórmula de compasso depois da clave
        staff.clear();
        const slots = [];          // posição no pentagrama de cada nota/pausa do texto
        const prevOf = {};         // último evento desenhado de cada mão: { k, slot }
        const groups = {};         // quiáltera aberta de cada mão: { id, n, a, b }
        const tuplets = [];        // colchetes das quiálteras (desenhados depois das barras de colcheia)
        const closeGroup = (hand) => {
            const g = groups[hand];
            if (g && g.a >= 0) tuplets.push([g.a, g.b, g.n]);
            groups[hand] = null;
        };
        // Barras de colcheia: colcheias (e menores) seguidas da mesma voz, no mesmo tempo do
        // compasso (3 colcheias no 6/8 e no 9/8, uma semínima no 4/4) ou na mesma quiáltera.
        const beatU = Math.round(beatOf(info.meter) * MUSIC.UNIT);
        const runs = {};           // grupo aberto de cada voz: { key, slots }
        const beams = [];
        const flush = (hand) => {
            if (runs[hand]?.slots.length > 1) beams.push(runs[hand].slots);
            runs[hand] = null;
        };
        let curKey = info.key;     // armadura valendo (troca com uma linha "Tom:" no meio do texto)
        let curMeter = info.meter; // compasso valendo (troca com outra linha "Compasso:" no meio do texto)
        let curTempo = songEvents[0]?.tmark ?? -1; // marca de andamento valendo (muda com outra linha "Andamento:")
        // Número do compasso no pé da pauta: o da fórmula de compasso (measure) ou, sem ela,
        // contando as barras da 1ª voz.
        const firstVoice = songEvents[0]?.hand || "md";
        let barCount = 1, shownMeasure = 0;
        const numbers = [];
        const grand = staff.grand;
        songEvents.forEach((ev, k) => {
            if (ev.key != null && ev.key !== curKey) { staff.keyChange(ev.key); curKey = ev.key; }
            if (ev.meterChange && ev.meterChange !== curMeter) { staff.meterChange(ev.meterChange); curMeter = ev.meterChange; }
            // Pauta de cada nota: com MD:/ME: vale a mão; numa mão só (pauta dupla pela
            // altura), abaixo do Dó central vai para a clave de Fá, como no piano.
            const voice2 = (ev.hand || "").endsWith("2") ? "2" : "";
            const handOf = (n) => (info.hands === 2 ? ev.hand || "md" : (grand && n.step < 0 ? "me" : "md") + voice2);
            // Duas vozes na mesma pauta: a 1ª com a haste para cima, a 2ª para baixo.
            const stemOf = (hand) => (hand.endsWith("2") ? "down" : info.voices.includes(`${hand}2`) ? "up" : "");
            // at: notas do mesmo instante (das duas pautas) ficam na mesma vertical.
            const base = { scroll: false, dotted: ev.dots, bar: ev.bar, over: ev.over, at: ev.at };
            const parts = {};
            if (ev.kind === "rest") { if (!ev.hidden) parts[ev.hand || "md"] = null; } // [s…]: espera sem desenho
            else ev.notes.forEach((n) => (parts[handOf(n)] = parts[handOf(n)] || []).push(n));
            const got = [];
            for (const [hand, list] of Object.entries(parts)) {
                const opts = { ...base, hand, stem: stemOf(hand) };
                let slot = -1;
                if (!list) slot = staff.pushRest(ev.figure, opts);
                else list.forEach((n) => {
                    const index = padForSemi(n.semi);
                    // A nota ligada não repete o ♯/♭ (vale o da nota onde a ligadura começa).
                    if (index >= 0) slot = staff.push({ index, step: n.step, acc: n.tied ? "" : n.acc, finger: n.tied ? 0 : n.finger }, ev.figure, 0, slot >= 0, opts);
                });
                if (slot < 0) continue;
                got.push(slot);
                if (k < songAt) staff.done(slot);
                // Ligadura: arco da nota anterior da mesma pauta até esta, para cada nota ligada.
                const prev = prevOf[hand];
                if (list && prev) {
                    const tied = list.filter((n) => n.tied);
                    const top = Math.max(...tied.map((n) => n.step));
                    // Uma nota: o lado pela altura. Acorde: a de cima por cima, as outras por baixo.
                    tied.forEach((n) => staff.tie(prev.slot, slot, n.step, tied.length > 1 ? n.step === top : null));
                }
                prevOf[hand] = { k, slot };
                const len = Math.round(ev.frac * MUSIC.UNIT);
                const beat = ev.tuplet ? `t${ev.tuplet.id}` : `b${Math.floor(ev.at / beatU)}`;
                const lastBeat = ev.tuplet ? beat : `b${Math.floor((ev.at + len - 1) / beatU)}`;
                if (list && FIGS[ev.figure]?.flags && beat === lastBeat) {
                    if (runs[hand]?.key === beat) runs[hand].slots.push(slot);
                    else { flush(hand); runs[hand] = { key: beat, slots: [slot] }; }
                } else flush(hand);
                // Quiáltera: colchete com o número em cima das notas do mesmo grupo { … }.
                if (groups[hand] && ev.tuplet?.id !== groups[hand].id) closeGroup(hand);
                if (ev.tuplet) {
                    if (!groups[hand]) groups[hand] = { id: ev.tuplet.id, n: ev.tuplet.n, a: slot, b: slot };
                    groups[hand].b = slot;
                }
            }
            slots[k] = got;
            // Mudança de andamento: "♩. = 60" em cima da 1ª nota do trecho novo.
            if (ev.hand === firstVoice && ev.bar && ev.measure == null) barCount++;
            const measure = ev.number ?? ev.measure ?? barCount; // o número escrito em "Compasso N:" vale
            if (prefs.measures !== "0" && got.length && measure !== shownMeasure) {
                shownMeasure = measure;
                numbers.push([got[0], measure]); // desenhados no fim: a barra só fica no lugar certo depois das duas mãos
            }
            if (ev.tmark != null && ev.tmark !== curTempo && got.length) {
                curTempo = ev.tmark;
                const t = info.tempos[ev.tmark];
                if (t) staff.annotate(got[0], t.label);
            }
        });
        numbers.forEach(([slot, n]) => staff.measureNumber(slot, n));
        Object.keys(groups).forEach(closeGroup);
        Object.keys(runs).forEach(flush);
        if (prefs.beams !== "0") beams.forEach((list) => staff.beam(list)); // opção Colcheias: com barra ou separadas
        tuplets.forEach(([a, b, n]) => staff.tuplet(a, b, n));
        songSlots = slots;
        if (songEvents.length && info.end) staff.finish(); // "Fim" no texto → barra dupla do fim
        staff.syncScroll(); // a barra de rolagem da partitura passa a ir até o fim da música
        rendered = { key: renderKey(), len: staff.length };
        // Teclas tocadas depois da música seguem o compasso dela, a partir de onde ela terminou.
        songMeterText = info.meter;
        const cap = meterQuarters(info.meter);
        const voice = songEvents[0]?.hand || "md";
        const end = Math.max(0, ...songEvents.filter((ev) => ev.hand === voice).map((ev) => ev.at + Math.round(ev.frac * MUSIC.UNIT)));
        freeFill = cap ? Math.round((((end / MUSIC.UNIT) * 4) % cap) * 8) / 8 : 0;
        freeBar = false;
    };

    const updatePlayButton = () => {
        const playing = songPlaying() && !practice;
        mu.play.textContent = playing ? "⏸ Pausar" : songPause ? "▶ Continuar" : "▶ Tocar";
        mu.playHere.disabled = playing;
        mu.play.classList.toggle("primary", !playing);
        mu.play.title = playing ? "Pausar a música (P)" : songPause ? "Continuar de onde parou (P)" : "Tocar a música do editor";
        mu.stop.hidden = !(playing || songPause);
        mu.practice.textContent = practice ? "⏹ Parar a prática" : "🎹 Praticar";
        mu.practice.classList.toggle("primary", !!practice);
        mu.nav.hidden = !practice;
        if (practice) {
            const { stops = [], pos = -1 } = practice;
            mu.prev.disabled = !stops.length || pos <= stops[0];
            mu.next.disabled = !stops.length || pos >= stops[stops.length - 1];
        }
    };

    /**
     * Tela acesa enquanto a música toca (Wake Lock): no celular a tela apagava sozinha no
     * meio da música e o som parava com um estalo. O sistema solta a trava quando a aba
     * some; ao voltar, pede de novo se a música ainda estiver tocando.
     */
    let wakeLock = null;
    const keepAwake = async (on) => {
        try {
            if (on && !wakeLock && navigator.wakeLock && !document.hidden) {
                const lock = await navigator.wakeLock.request("screen");
                if (!songPlaying() && !practice) { lock.release(); return; }
                wakeLock = lock;
                lock.addEventListener("release", () => { if (wakeLock === lock) wakeLock = null; });
            } else if (!on && wakeLock) {
                const lock = wakeLock;
                wakeLock = null;
                await lock.release();
            }
        } catch { /* sem permissão ou sem suporte: a tela segue a regra do aparelho */ }
    };

    const stopSong = () => {
        songRun++;
        fallFreeze();
        keepAwake(false);
        if (songAt >= 0 || songPause) {
            padEls.forEach((el) => { clearTimeout(el._on); el.classList.remove("lit"); });
            sound.silence();
        }
        if (songPause) staff.unmarkAll();
        songAt = -1;
        songPause = null;
        songCur = null;
        if (practice) {
            const done = practice.resolve;
            practice = null;
            done?.(false);
            clearHints();
            staff.unmarkAll();
        }
        updatePlayButton();
    };

    /**
     * Pausa o ▶ Tocar: cala o som e guarda o instante onde parou (a nota cortada toca de novo
     * no ▶ Continuar; se ela já tinha quase acabado, segue da próxima). A nota fica marcada.
     */
    const pauseSong = () => {
        if (!songPlaying() || practice || !songCur) return;
        const cur = songCur;
        const late = performance.now() - cur.t0 > cur.wait * 0.6 && cur.nextAt != null;
        const at = late ? cur.nextAt : cur.at;
        stopSong();
        songPause = { at, stopAt: cur.stopAt, part: cur.part };
        songEvents.forEach((ev, k) => { if (ev.at === at) (songSlots[k] || []).forEach((slot) => staff.mark(slot, true)); });
        updatePlayButton();
        setStatus("⏸ Música pausada. Toque em ▶ Continuar (ou P) para seguir de onde parou; ⏹ Parar volta ao começo.", "soft");
    };

    const describe = (ev) => {
        const fig = window.SigaDinoStaff.FIGURES[ev.figure]?.title.toLowerCase() || "";
        const dot = ev.dots === 2 ? " com ponto duplo" : ev.dots ? " pontuada" : "";
        const where = ev.number || ev.measure ? `, compasso ${ev.number ?? ev.measure}` : "";
        const who = { md2: "MD2 ", me: "ME ", me2: "ME2 " }[ev.hand] || "";
        if (ev.kind === "rest") return `${who}pausa de ${fig}${dot}${where}`;
        return `${who}${ev.notes.map((n) => n.label).join(" + ")} (${fig}${dot}${where})`;
    };

    // ---------- Metrônomo ----------
    /** Tempo (fração da semibreve) e tempos por compasso do evento (sem fórmula: 4 semínimas). */
    const beatsOf = (ev) => {
        const m = ev?.mInfo;
        const beat = beatOf(m?.text || "");
        const bar = m ? m.beats / m.unit : 1;
        return { beat, bar, per: Math.max(1, Math.round(bar / beat)) };
    };
    /**
     * Contagem antes da música: um compasso de tiques (o 1º mais forte) e o número no visor.
     * As notas caindo descem durante a contagem. Devolve false se a música parou no meio.
     */
    const countIn = async (ev, quarter, firstTempo, id) => {
        const { beat, per } = beatsOf(ev);
        const beatMs = beat * 4 * quarterAt(ev, quarter, firstTempo);
        const off = sound.syncMs();
        const soundLag = Math.max(0, -off), lightLag = Math.max(0, off);
        for (let j = 0; j < per; j++) {
            sound.tick(j === 0, (j * beatMs + soundLag) / 1000);
            setTimeout(() => { if (id === songRun) { setCount(String(j + 1)); setStatus(`🥁 Contagem: ${j + 1} de ${per}… a música começa no próximo 1.`, "turn"); } }, j * beatMs + lightLag);
        }
        fallSet(-per * beatMs, 0, per * beatMs, lightLag);
        await sleep(per * beatMs);
        return id === songRun;
    };
    /**
     * Tiques do metrônomo entre os instantes at e to (unidades de MUSIC.UNIT), no relógio
     * do áudio (sem atraso do setTimeout). O 1º tempo de cada compasso é mais forte; com
     * anacruse, o compasso conta a partir do fim (o começo do compasso seguinte).
     */
    const beatsIn = (ev, at, to, q, barAt) => {
        const U = MUSIC.UNIT;
        const { beat, bar, per } = beatsOf(ev);
        const beatU = beat * U, barLen = bar * U;
        let bs = 0;
        if (ev.mInfo && ev.measure) {
            const next = barAt.get(ev.measure + 1);
            bs = next != null ? next - barLen : barAt.get(ev.measure) ?? 0;
        }
        const list = [];
        for (let b = bs + Math.ceil((at - bs) / beatU - 1e-6) * beatU; b < to - 1; b += beatU) {
            while (b >= bs + barLen - 1) bs += barLen;
            list.push({ ms: ((b - at) / U) * 4 * q, accent: Math.round((b - bs) / beatU) % per === 0 });
        }
        return list;
    };
    /**
     * Cada tempo do compasso entre at e to: o tique do metrônomo (opção Contagem e tique) e
     * a nota acesa no pentagrama pulsando (mais forte no 1º tempo), juntos com a luz.
     */
    const beatsAt = (ev, at, to, q, barAt, id) => {
        const off = sound.syncMs();
        const soundLag = Math.max(0, -off), lightLag = Math.max(0, off);
        beatsIn(ev, at, to, q, barAt).forEach(({ ms, accent }) => {
            if (prefs.metro === "1") sound.tick(accent, (ms + soundLag) / 1000);
            setTimeout(() => { if (id === songRun) staff.pulse(accent); }, ms + lightLag);
        });
    };

    /** Lê o editor, desenha a pauta e toca nota por nota (teclas e pentagrama acendem). */
    /**
     * Toca a música do editor. fromCursor: só o trecho marcado ou, sem marcação, do cursor
     * até o fim (as notas antes ficam fortes no pentagrama, como já tocadas).
     */
    const playSong = async (fromCursor = false, resume = null) => {
        stopSong();
        sound.ensure();
        sound.load(prefs.timbre);
        if (prefs.timbreMe) sound.load(prefs.timbreMe);
        const parsed = MUSIC.parse(mu.text.value);
        const { events, tempo } = parsed;
        if (tempo && tempo !== song.textTempo) { mu.tempo.value = tempo; song.textTempo = tempo; }
        songEvents = events;
        syncKeyboard(parsed); // teclado automático: as oitavas que a música usa
        if (!events.length) {
            renderSong();
            setStatus("Não achei notas no editor. Exemplo: E[n1/4]; F[n1/4]; G[n1/2]; — veja a Ajuda.", "soft");
            return;
        }
        let range;
        if (resume) {
            // Continuar: do instante onde pausou até o fim do trecho que estava tocando.
            const k0 = events.findIndex((ev) => ev.at >= resume.at);
            let k1 = resume.stopAt == null ? events.length : events.findIndex((ev) => ev.at >= resume.stopAt);
            if (k1 < 0) k1 = events.length;
            range = k0 < 0 || k0 >= k1 ? { error: "A música já tinha acabado. Toque em ▶ Tocar para ouvir de novo." } : { k0, k1, part: resume.part };
        } else range = songRange(events, fromCursor);
        if (range.error) { renderSong(); setStatus(range.error, "soft"); return; }
        const { k0, k1, part } = range;
        const stopAt = k1 < events.length ? events[k1].at : null;
        const U = MUSIC.UNIT;
        const endOf = (ev) => ev.at + Math.round(ev.frac * U);
        const id = songRun;
        // Expressão: o pedal troca no começo de cada compasso (as notas do compasso soam
        // juntas até lá). Sem fórmula de compasso, a nota soa até a tecla ser solta.
        const barAt = new Map();
        events.forEach((ev) => { if (ev.measure && !(barAt.get(ev.measure) <= ev.at)) barAt.set(ev.measure, ev.at); });
        const songEnd = Math.max(...events.map(endOf));
        songAt = k0;
        updatePlayButton();
        refreshSong();
        const quarter = quarterMs();
        const outside = events.some((ev) => ev.kind === "note" && ev.notes.some((n) => {
            const p = mode.pads[padForSemi(n.semi)];
            return p && semiOf(p) !== n.semi;
        }));
        mu.info.textContent = [
            infoText(parsed),
            outside ? "Notas fora do teclado acendem a mesma nota em outra oitava (escolha Teclado: Automático ou Piano)." : "",
        ].filter(Boolean).join(" ");
        // Espera o som ficar pronto (áudio ligado, arquivo carregado): sem isso a 1ª nota
        // às vezes saía muda.
        const T = fallLoad(events, k0, k1, quarter, parsed.tempo, (ev) => hears(ev, songHands(parsed)));
        sound.timbre = prefs.timbre;
        await sound.ready();
        if (id !== songRun) return;
        keepAwake(true);
        // A música inteira: uma onda de luz passa pelo teclado antes de começar.
        if (!resume && !fromCursor) await keyWave(); else await sleep(120);
        if (id !== songRun) return;
        // ⏸ durante a contagem: pausa no começo do trecho (o Continuar conta de novo).
        songCur = { at: events[k0].at, nextAt: null, stopAt, part, wait: Infinity, t0: performance.now() };
        if (prefs.metro !== "0" && !(await countIn(events[k0], quarter, parsed.tempo, id))) return;
        const startAt = events[k0].at;
        // Instantes: todos os eventos que começam juntos (as duas mãos) tocam de uma vez;
        // espera até o próximo instante.
        for (let k = k0; k < k1;) {
            if (id !== songRun) return;
            songAt = k;
            const at = events[k].at;
            let kEnd = k;
            while (kEnd < k1 && events[kEnd].at === at) kEnd++;
            const nextAt = kEnd < k1 ? events[kEnd].at : Math.max(...events.slice(k, kEnd).map(endOf));
            const wait = (nextAt - at) / U * 4 * quarterAt(events[k], quarter, parsed.tempo); // semibreve = 4 semínimas
            songCur = { at, nextAt: kEnd < k1 ? nextAt : null, stopAt, part, wait, t0: performance.now() };
            fallSet(T(at), T(at) + wait, wait, Math.max(0, sound.syncMs())); // as notas caindo chegam junto com a luz
            beatsAt(events[k], at, nextAt, quarterAt(events[k], quarter, parsed.tempo), barAt, id);
            // Opção Mão (lida a cada instante: dá para trocar com a música tocando).
            const hands = songHands(parsed);
            const moment = events.slice(k, kEnd).filter((ev) => hears(ev, hands));
            const struck = new Set(); // a mesma tecla em duas vozes no mesmo instante toca uma vez só
            const expressive = prefs.expr !== "0";
            moment.forEach((ev) => {
                const q = quarterAt(ev, quarter, parsed.tempo);
                const ms = ev.frac * 4 * q;
                const on = Math.max(60, ms * 0.9);      // um respiro entre as notas
                const top = ev.kind === "note" ? Math.max(...ev.notes.map((n) => n.semi)) : 0;
                if (ev.kind === "note") ev.notes.forEach((n) => {
                    const i = padForSemi(n.semi);
                    // Nota ligada à anterior: não toca de novo (continua soando). Começando
                    // por ela (do cursor), toca o que sobra da ligadura.
                    if (i < 0 || (n.tied && at > startAt) || struck.has(i)) return;
                    struck.add(i);
                    const holdMs = (n.hold || ev.frac) * 4 * q;
                    let expr = null;
                    if (expressive) {
                        // Dinâmica: a melodia (mão direita, nota de cima do acorde) canta;
                        // a 2ª voz e a mão esquerda acompanham mais baixo.
                        const hand = ev.hand || "md";
                        const vel = { md: 1, md2: 0.72, me: 0.6, me2: 0.52 }[hand] ?? 1;
                        const inner = ev.notes.length > 1 && n.semi < top ? 0.8 : 1;
                        // Pedal: até o começo do próximo compasso (um tiquinho depois, como o
                        // pianista que troca o pedal logo após a nova nota soar).
                        const up = ev.measure ? barAt.get(ev.measure + 1) ?? songEnd : null;
                        const pedalMs = up != null ? (up - at) / U * 4 * q + 60 : holdMs + 150;
                        expr = { vel: vel * inner, pedal: Math.max(pedalMs, holdMs) / 1000 };
                    }
                    light(i, Math.max(60, holdMs - (ms - on)), freqOfSemi(n.semi), true, expr, handTimbre(ev.hand));
                });
                const vel = expressive ? ({ md: 1, md2: 0.72, me: 0.6, me2: 0.52 }[ev.hand || "md"] ?? 1) : 0;
                (songSlots[events.indexOf(ev)] || []).forEach((slot) => staffLight(slot, on, true, vel));
            });
            const main = moment.find((ev) => ev.hand !== "me") || moment[0];
            if (main) {
                setFigure(main.figure);
                const extra = [part, hands === "md" ? "só a mão direita" : hands === "me" ? "só a mão esquerda"
                    : prefs.practiceHand === "me" ? "a música não tem mão esquerda" : ""].filter(Boolean).join(", ");
                setStatus(`🎵 Tocando ${k + 1} de ${events.length}${extra ? ` (${extra})` : ""}: ${moment.map(describe).join(" · ")}`, "turn");
                const label = main.kind === "rest" ? "--" : main.notes[0].label;
                setCount(label.length <= 4 ? label : "♪", label.length > 3 ? 0.78 : 1);
            }
            k = kEnd;
            await sleep(wait);
        }
        if (id !== songRun) return;
        songAt = -1;
        songCur = null;
        keepAwake(false);
        updatePlayButton();
        setCount("♪");
        if (!part) keyWave(true); // fim da música: a onda volta pelo teclado
        setStatus(part === "trecho marcado"
            ? "Fim do trecho marcado. 🎵 Toque em ⏯ Do cursor para ouvir de novo."
            : "Fim da música! 🎉 Toque em ▶ Tocar para ouvir de novo.", "good");
    };

    /**
     * Trecho a tocar: com fromCursor, as notas da seleção ou, sem seleção, da 1ª nota que
     * termina depois do cursor até o fim. Com as duas mãos, o trecho vale pelo tempo: começa
     * no instante da 1ª nota escolhida e vai até o fim da última (a outra mão toca junto).
     * Devolve { k0, k1, part, marked } ou { error }.
     */
    const songRange = (events, fromCursor) => {
        if (!fromCursor) return { k0: 0, k1: events.length, part: "", marked: false };
        const a = mu.text.selectionStart, b = mu.text.selectionEnd;
        const endOf = (ev) => ev.at + Math.round(ev.frac * MUSIC.UNIT);
        const picked = events.filter((ev) => ev.to > a && (b > a ? ev.from < b : true));
        const first = picked.reduce((m, ev) => (!m || ev.from < m.from ? ev : m), null);
        let k0 = -1, k1 = events.length;
        if (first) {
            k0 = events.findIndex((ev) => ev.at >= first.at);
            if (b > a) {
                const stop = Math.max(...picked.map(endOf));
                k1 = events.findIndex((ev) => ev.at >= stop);
                if (k1 < 0) k1 = events.length;
            }
        }
        if (k0 < 0 || k0 >= k1) {
            return { error: b > a ? "Não há notas no trecho marcado." : "Não há notas depois do cursor. Coloque o cursor antes de uma nota." };
        }
        return { k0, k1, part: b > a ? "trecho marcado" : "do cursor em diante", marked: b > a };
    };
    /** Duração da semínima (ms): o ♩ = do editor e a Velocidade (100%, 75%, 50%…). */
    const quarterMs = () => {
        const bpm = Math.min(240, Math.max(30, Number(mu.tempo.value) || 160));
        return 60000 / bpm / (Number(prefs.speed) || 1);
    };
    /**
     * Semínima (ms) no trecho do evento: com "Andamento:" no meio do texto, o andamento muda
     * na mesma proporção em relação ao do começo (o ♩ = e a Velocidade continuam valendo).
     */
    const quarterAt = (ev, base, first) => (first && ev?.tempo ? base * (first / ev.tempo) : base);

    // =================================================================
    // Praticar: a música espera você tocar a tecla certa antes de seguir
    // =================================================================
    // practice = { need, got, hold, resolve, hits, misses, wrongHere } enquanto pratica.
    let practice = null;
    const HAND_WORD = { ambas: "as duas mãos", md: "a mão direita", me: "a mão esquerda" };
    /** Nome da nota como está escrita na música (Lá♭, não Sol♯, com a armadura de Ré♭). */
    const spelledName = (n) => {
        const li = ((n.step % 7) + 7) % 7;
        const nat = mode.pads.filter((p) => !p.sharp)[li];
        const d = n.semi - (Math.floor(n.step / 7) * 12 + [0, 2, 4, 5, 7, 9, 11][li]);
        return (nat ? noteName(nat) : "") + (d > 0 ? "♯".repeat(d) : "♭".repeat(-d));
    };
    const clearHints = () => padEls.forEach((el) => el?.classList.remove("hint"));
    const showHints = (list) => {
        list.forEach((i) => padEls[i]?.classList.add("hint"));
        if (list.length) keepKeyVisible(list[0]);
    };
    /** Espera as teclas do momento (acorde: todas, em qualquer ordem). true = acertou, false = parou, { jump } = seta. */
    const waitKeys = (need, hold) => new Promise((resolve) => Object.assign(practice, { need, hold, got: new Set(), resolve, wrongHere: 0 }));

    /** Tecla apertada durante a prática: certa (some a dica), repetida ou errada. */
    /** Setas ◀ ▶ do Praticar: volta para a nota anterior ou pula para a próxima. */
    const practiceJump = (dir) => {
        const p = practice;
        if (!p?.stops?.length) return;
        if (p.resolve && p.need) {
            const done = p.resolve;
            p.need = null;
            p.resolve = null;
            done({ jump: dir });
        } else p.jump = dir; // a outra mão está tocando: pula quando ela terminar o instante
    };

    const practicePress = (i) => {
        const p = practice;
        // Praticando só a mão esquerda, as teclas soam no Som da ME.
        const mine = prefs.practiceHand === "me" ? handTimbre("me") : undefined;
        if (!p.need) { light(i, 300, padFreq(i), false, null, mine); return; } // a outra mão está tocando: só soa
        if (!p.need.has(i) || p.got.has(i)) {
            light(i, 300, padFreq(i), false, null, mine);
            if (p.got.has(i)) return;
            p.misses++;
            p.wrongHere++;
            p.streak = 0;
            padEls[i]?.classList.add("wrong");
            setTimeout(() => padEls[i]?.classList.remove("wrong"), 600);
            const left = [...p.need].filter((k) => !p.got.has(k));
            // Sem dica: depois de 2 erros na mesma nota, a tecla certa acende para ajudar.
            if (prefs.practiceHint === "0" && p.wrongHere >= 2) showHints(left);
            setStatus(`Ops! Essa é ${noteName(mode.pads[i])}. ${prefs.practiceHint !== "0" || p.wrongHere >= 2
                ? `Toque ${left.map((k) => p.names?.get(k) || noteName(mode.pads[k])).join(" + ")} (a tecla que pisca).`
                : "Olhe a nota marcada no pentagrama e tente de novo."} · ✔ ${p.hits} · ✖ ${p.misses}`, "soft");
            return;
        }
        p.got.add(i);
        light(i, p.hold.get(i) || 420, padFreq(i), false, null, mine);
        sparkle(i);
        padEls[i]?.classList.remove("hint");
        if (p.got.size < p.need.size) return; // acorde: faltam teclas
        const done = p.resolve;
        p.need = null;
        p.resolve = null;
        done(true);
    };

    /**
     * Praticar: toca a música esperando você. Em cada instante, as teclas da mão escolhida
     * acendem (dica) e a nota fica marcada no pentagrama; a música só segue quando você toca
     * todas. A outra mão (e as pausas) tocam sozinhas, no ritmo da Velocidade escolhida.
     * Com um trecho marcado no texto, ele se repete até você parar.
     */
    const practiceSong = async () => {
        stopSong();
        sound.ensure();
        sound.load(prefs.timbre);
        if (prefs.timbreMe) sound.load(prefs.timbreMe);
        const parsed = MUSIC.parse(mu.text.value);
        const { events, tempo } = parsed;
        if (tempo && tempo !== song.textTempo) { mu.tempo.value = tempo; song.textTempo = tempo; }
        songEvents = events;
        syncKeyboard(parsed);
        if (!events.length) {
            renderSong();
            setStatus("Não achei notas no editor para praticar. Escolha uma música na lista Música ou escreva as notas.", "soft");
            return;
        }
        // Trecho marcado: repete. Sem marcação: do cursor (ou do começo, se o cursor está depois da última nota).
        let range = songRange(events, true);
        if (range.error && !(mu.text.selectionEnd > mu.text.selectionStart)) range = songRange(events, false);
        if (range.error) { renderSong(); setStatus(range.error, "soft"); return; }
        const { k0, k1, marked } = range;
        let hand = prefs.practiceHand;
        let note = "";
        if (hand === "me" && parsed.hands < 2) { hand = "ambas"; note = " (esta música não tem mão esquerda)"; }
        const mine = (ev) => hand === "ambas" || (ev.hand || "md").startsWith(hand);
        const id = songRun;
        practice = { need: null, got: new Set(), hold: new Map(), resolve: null, hits: 0, misses: 0, wrongHere: 0 };
        songAt = k0;
        updatePlayButton();
        refreshSong();
        mu.info.textContent = infoText(parsed);
        sound.timbre = prefs.timbre;
        await sound.ready();
        if (id !== songRun) return;
        const U = MUSIC.UNIT;
        const quarter = quarterMs();
        const startAt = events[k0].at;
        const T = fallLoad(events, k0, k1, quarter, parsed.tempo, mine);
        const slotsOf = (list) => list.flatMap((ev) => songSlots[events.indexOf(ev)] || []);
        // Instantes do trecho (todos os eventos que começam juntos). Em cada um, as teclas da
        // mão praticada esperam você (need); as outras tocam sozinhas (others).
        const moments = [];
        for (let k = k0; k < k1;) {
            const at = events[k].at;
            let kEnd = k;
            while (kEnd < k1 && events[kEnd].at === at) kEnd++;
            const evs = events.slice(k, kEnd);
            const need = new Set(), hold = new Map(), others = [], names = new Map();
            evs.forEach((ev) => {
                if (ev.kind !== "note") return;
                ev.notes.forEach((n) => {
                    const i = padForSemi(n.semi);
                    if (i < 0 || (n.tied && at > startAt)) return; // ligada: continua soando
                    const ms = Math.max(60, (n.hold || ev.frac) * 4 * quarterAt(ev, quarter, parsed.tempo) * 0.95);
                    if (mine(ev)) { need.add(i); hold.set(i, Math.max(hold.get(i) || 0, ms)); names.set(i, spelledName(n)); }
                    else others.push({ i, ms, freq: freqOfSemi(n.semi), ev });
                });
            });
            moments.push({ k, at, evs, need, hold, others, names });
            k = kEnd;
        }
        // Instantes com notas para você tocar: as setas ◀ ▶ andam só entre eles.
        practice.stops = moments.map((m, mi) => (m.need.size ? mi : -1)).filter((mi) => mi >= 0);
        practice.pos = -1;         // instante (índice em moments) esperando você, ou o último que esperou
        practice.jump = 0;         // seta apertada enquanto a outra mão tocava sozinha
        updatePlayButton();
        /** Instante para onde a seta leva (-1 = anterior, +1 = próxima). */
        const jumpTarget = (dir, waiting) => {
            const { stops, pos } = practice;
            if (dir < 0) {
                // Esperando: a nota anterior. Com a outra mão tocando: a que você acabou de tocar.
                const before = stops.filter((mi) => (waiting ? mi < pos : mi <= pos));
                return before.length ? before[before.length - 1] : stops[0];
            }
            return stops.find((mi) => mi > pos) ?? pos;
        };
        setStatus(`🎹 Praticando ${HAND_WORD[hand]}${note}${marked ? " no trecho marcado (ele se repete)" : ""}: toque as teclas que piscam. A música espera você. ◀ ▶ voltam ou pulam uma nota.`, "turn");
        for (let round = 0; ; round++) {
            let prevAt = null, jumped = false;
            practice.pos = -1;
            for (let mi = 0; mi < moments.length;) {
                if (id !== songRun) return;
                const m = moments[mi];
                songAt = m.k;
                const { at, evs, need, hold, names } = m;
                let go = null; // seta: instante para onde pular
                if (need.size) {
                    fallGlide(T(at)); // as notas que você toca param na linha, esperando
                    practice.pos = mi;
                    updatePlayButton();
                    const marks = slotsOf(evs.filter(mine));
                    marks.forEach((slot) => staff.mark(slot, true));
                    if (prefs.practiceHint !== "0") showHints([...need]);
                    const list = [...need].map((i) => names.get(i));
                    practice.names = names;
                    setCount(list.length === 1 && list[0].length <= 4 ? list[0].toUpperCase() : "♪", list[0]?.length > 3 ? 0.78 : 1);
                    if (round || mi > 0 || practice.hits || jumped) {
                        setStatus(`${prefs.practiceHint !== "0" ? `Toque ${list.join(" + ")}` : "Toque a nota marcada no pentagrama"} · compasso ${evs[0].measure || "—"} · ✔ ${practice.hits} · ✖ ${practice.misses}${practice.streak >= 5 ? ` · 🔥 ${practice.streak} seguidas` : ""}`, "turn");
                    }
                    const ok = await waitKeys(need, hold);
                    if (!ok || id !== songRun) return;
                    clearHints();
                    marks.forEach((slot) => staff.mark(slot, false));
                    if (ok.jump) go = jumpTarget(ok.jump, true);
                    else {
                        practice.hits++;
                        practice.streak = (practice.streak || 0) + 1;
                        if (practice.streak % 10 === 0) confetti(28); // a cada 10 seguidas sem errar
                    }
                } else if (prevAt != null) {
                    // Só a outra mão (ou pausa): espera o ritmo desde o último instante.
                    const gap = ((at - prevAt) / U) * 4 * quarterAt(evs[0], quarter, parsed.tempo);
                    fallSet(T(prevAt), T(at), gap);
                    await sleep(gap);
                    if (id !== songRun) return;
                }
                if (go == null && practice.jump) { go = jumpTarget(practice.jump, false); practice.jump = 0; }
                if (go != null) {
                    // Seta: vai direto ao instante escolhido (o pentagrama volta a mostrar
                    // como tocadas só as notas antes dele).
                    mi = go;
                    prevAt = null;
                    jumped = true;
                    songAt = moments[mi].k;
                    // Só troca o "já tocada" de cada nota (redesenhar a pauta inteira piscava).
                    songSlots.forEach((slots, k) => (slots || []).forEach((slot) => staff.done(slot, k < songAt)));
                    continue;
                }
                m.others.forEach(({ i, ms, freq, ev }) => { if (!need.has(i)) light(i, ms, freq, true, null, handTimbre(ev.hand)); });
                slotsOf(evs).forEach((slot) => staffLight(slot, 260, true));
                prevAt = at;
                mi++;
            }
            if (!marked || id !== songRun) break;
            setStatus(`🔁 Muito bem! De novo, desde o começo do trecho… · ✔ ${practice.hits} · ✖ ${practice.misses}`, "good");
            await sleep(1400);
            if (id !== songRun) return;
            songAt = k0;
            renderSong();
        }
        if (id !== songRun) return;
        const { hits, misses } = practice;
        stopSong();
        setCount("♪");
        const stars = misses === 0 ? "⭐⭐⭐" : misses <= Math.max(1, hits * 0.1) ? "⭐⭐" : "⭐";
        if (stars.length === 3 && hits) { confetti(); flashAll(2, 160, run); } // 3 estrelas: festa!
        setStatus(`Fim da prática! ${hits} ${hits === 1 ? "acerto" : "acertos"} e ${misses} ${misses === 1 ? "erro" : "erros"} ${stars} ` +
            "Marque um trecho no texto para repetir só ele, ou diminua a Velocidade.", "good");
    };

    // ---------- Arquivo: abrir, salvar, salvar como ----------
    const rememberSong = () => storage.set(SONG_KEY, { text: mu.text.value, name: song.name, oct: 4, edited: song.edited });
    const showName = () => {
        mu.name.textContent = `${song.name}${song.dirty ? " •" : ""}`;
        // A lista Música mostra a música do editor (a escolhida dela), ou "Escolha…" se for outra.
        const pick = $("song-pick");
        // Texto mudado no editor: fica "Escolha…", para escolher a música de novo trazer a do arquivo.
        if (pick) pick.value = (!song.edited && MUSIC.EXAMPLES.find((e) => e.file === song.name)?.id) || "";
        mu.transp.textContent = song.transp ? `${song.transp > 0 ? "+" : "−"}${Math.abs(song.transp)}` : "Tom";
    };
    const setSongText = (text, name, handle = null) => {
        stopSong();
        replaceText(mu.text, text);
        song.name = name;
        song.handle = handle;
        song.dirty = false;
        song.edited = false;
        song.transp = 0;
        const parsed = MUSIC.parse(text);
        if (parsed.tempo) { mu.tempo.value = parsed.tempo; song.textTempo = parsed.tempo; }
        songEvents = parsed.events;
        if (!syncKeyboard(parsed)) renderSong();
        mu.info.textContent = infoText(parsed);
        showName();
        rememberSong();
    };
    /** Confirma antes de trocar um texto que mudou e não foi salvo. */
    const okToReplace = () => !song.dirty || window.confirm("O texto foi alterado e não foi salvo. Continuar mesmo assim?");

    const TXT = { description: "Texto com notas", accept: { "text/plain": [".txt"] } };
    const openSong = async () => {
        if (!okToReplace()) return;
        if (window.showOpenFilePicker) {
            try {
                const [handle] = await window.showOpenFilePicker({ types: [TXT] });
                const file = await handle.getFile();
                setSongText(await file.text(), file.name, handle);
                setStatus(`Arquivo “${file.name}” aberto. Toque em ▶ Tocar. 🎼`, "turn");
            } catch { /* cancelado */ }
            return;
        }
        mu.file.value = "";
        mu.file.click();
    };
    mu.file.addEventListener("change", async () => {
        const file = mu.file.files[0];
        if (!file) return;
        setSongText(await file.text(), file.name);
        setStatus(`Arquivo “${file.name}” aberto. Toque em ▶ Tocar. 🎼`, "turn");
    });

    const writeTo = async (handle) => {
        const w = await handle.createWritable();
        await w.write(mu.text.value);
        await w.close();
    };
    const savedOk = () => {
        song.dirty = false;
        showName();
        rememberSong();
        setStatus(`Música salva em “${song.name}”. 💾`, "good");
    };
    /**
     * Salva um texto num arquivo .txt escolhido pelo usuário. Devolve { name, handle }
     * (handle só quando o navegador deixa gravar de novo no mesmo arquivo) ou null se cancelou.
     */
    const saveTextFile = async (text, suggestedName) => {
        if (window.showSaveFilePicker) {
            try {
                const handle = await window.showSaveFilePicker({ suggestedName, types: [TXT] });
                const w = await handle.createWritable();
                await w.write(text);
                await w.close();
                return { name: handle.name, handle };
            } catch { return null; } // cancelado
        }
        // Sem acesso a arquivos (celular): baixa o .txt com o nome escolhido.
        let name = window.prompt("Nome do arquivo:", suggestedName);
        if (!name) return null;
        if (!/\.txt$/i.test(name)) name += ".txt";
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        const a = Object.assign(document.createElement("a"), { href: url, download: name });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return { name, handle: null };
    };
    const saveSongAs = async () => {
        const saved = await saveTextFile(mu.text.value, song.name);
        if (!saved) return;
        song.name = saved.name;
        song.handle = saved.handle;
        savedOk();
    };
    const saveSong = async () => {
        if (!song.handle?.createWritable) return saveSongAs();
        try { await writeTo(song.handle); savedOk(); }
        catch { saveSongAs(); }
    };

    // Lista das músicas guardadas no jogo (musicas/lista.js): escolher carrega no editor.
    mu.example.innerHTML = `<label class="mini-field song-pick-field"><span>Música</span><select id="song-pick" aria-label="Música: carregar uma música guardada no jogo" title="Carregar uma música guardada no jogo">
        <option value="">🎼 Escolha…</option>
        ${MUSIC.EXAMPLES.map((e) => `<option value="${e.id}">${e.title}</option>`).join("")}
    </select></label>`;
    const helpSongs = $("help-songs");
    if (helpSongs) helpSongs.innerHTML = window.SIGA_DINO_MUSICAS.map((e) => `<li>${e.title}</li>`).join("");
    /** Põe no editor uma música da lista (o .txt é baixado na 1ª vez). */
    const loadExample = async (ex) => {
        try {
            setSongText(await MUSIC.load(ex), ex.file);
            return true;
        } catch {
            setStatus(`Não consegui abrir “${ex.title}”. Confira a internet e tente de novo.`, "soft");
            return false;
        }
    };
    const songPick = $("song-pick");
    songPick.addEventListener("change", async () => {
        const ex = MUSIC.EXAMPLES.find((e) => e.id === songPick.value);
        if (ex && okToReplace() && (await loadExample(ex))) {
            setStatus(`Música “${ex.title}” carregada. Toque em ▶ Tocar. 🎼`, "turn");
        }
        showName(); // fica a escolhida (ou volta a que estava, se não trocou)
    });
    showName();

    // −½ / +½: transpõe o texto (armadura e notas) meio tom; Ctrl+Z desfaz.
    // 🎹 MIDI: as notas viram um arquivo .mid (abre em qualquer programa de música, como
    // MuseScore, GarageBand ou um teclado). Cada mão numa faixa, com o instrumento do Som.
    const GM = { piano: 0, orgao: 19, violao: 24, harpa: 46, violino: 40, violoncelo: 42, flautaOrq: 73, guzheng: 107, guqin: 107,
        flauta: 73, xilofone: 13, caixinha: 10, sininho: 9, suave: 88, classico: 80, inicial: 80, eletronico: 81 };
    const downloadMidi = (text, name, bpm) => {
        const parsed = MUSIC.parse(text);
        if (!parsed.events.some((ev) => ev.kind === "note")) { setStatus("Não achei notas para pôr no arquivo MIDI.", "soft"); return; }
        const data = MUSIC.toMidi(parsed, { bpm, programs: { md: GM[prefs.timbre] ?? 0, me: GM[handTimbre("me")] ?? 0 } });
        const url = URL.createObjectURL(new Blob([data], { type: "audio/midi" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${(parsed.title || name || "musica").replace(/\.txt$/i, "").replace(/[\\/:*?"<>|]+/g, "-").trim() || "musica"}.mid`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setStatus(`Arquivo “${a.download}” baixado: abre no MuseScore, GarageBand ou outro programa de música. 🎹`, "good");
    };
    mu.midi.addEventListener("click", () => downloadMidi(mu.text.value, song.name, Number(mu.tempo.value) || 0));

    const transposeSong = (dir) => {
        if (!mu.text.value.trim()) { setStatus("Escolha uma música (ou escreva as notas) para transpor.", "soft"); return; }
        const res = MUSIC.transpose(mu.text.value, dir);
        if (res.error) { setStatus(`Não deu para ${dir > 0 ? "subir" : "descer"}: ${res.error}.`, "soft"); return; }
        const playing = songPlaying() || !!practice;
        stopSong();
        replaceText(mu.text, res.text);
        song.dirty = song.edited = true;
        song.transp += dir;
        const parsed = MUSIC.parse(res.text);
        songEvents = parsed.events;
        if (!syncKeyboard(parsed)) renderSong();
        mu.info.textContent = infoText(parsed);
        showName();
        rememberSong();
        const n = Math.abs(song.transp);
        setStatus(`${dir > 0 ? "Subiu" : "Desceu"} meio tom: armadura de ${MUSIC.majorName(parsed.key)} maior` +
            ` (${n ? `${song.transp > 0 ? "+" : "−"}${n} ${n === 1 ? "semitom" : "semitons"}` : "o tom original"}).${playing ? " Toque em ▶ Tocar de novo." : ""} 🎼`, "turn");
    };
    mu.transpDown.addEventListener("click", () => transposeSong(-1));
    mu.transpUp.addEventListener("click", () => transposeSong(1));

    // 📄 PDF: a partitura inteira em linhas, na janela de impressão (Salvar como PDF).
    const PRINT_W = 1000; // largura de uma linha da partitura (na escala do desenho)
    const printScore = $("print-score");
    const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    mu.pdf.addEventListener("click", () => {
        const parsed = MUSIC.parse(mu.text.value);
        if (!parsed.events.length) { setStatus("Não achei notas no editor para pôr no PDF.", "soft"); return; }
        if (!songPlaying() && !practice) renderSong(); // a pauta inteira, sem nada aceso
        const systems = staff.printSystems(PRINT_W);
        if (!systems.length) return;
        const title = parsed.title || song.name.replace(/\.txt$/i, "").replace(/_notas$/i, "").replace(/_/g, " ");
        const bpm = Number(mu.tempo.value) || parsed.tempo;
        const meta = [parsed.meter && `Compasso ${parsed.meter}`, bpm && `♩ = ${bpm}`, song.transp && `transposta ${song.transp > 0 ? "+" : "−"}${Math.abs(song.transp)} semitom(ns)`].filter(Boolean).join(" · ");
        printScore.innerHTML = `<h1>${escapeHtml(title)}</h1>${meta ? `<p class="print-meta">${escapeHtml(meta)}</p>` : ""}` +
            systems.map((sy) => `<div class="print-system" style="width:${((sy.width / PRINT_W) * 100).toFixed(2)}%">${sy.svg}</div>`).join("") +
            `<p class="print-foot">Siga o Dino · DinoGames</p>`;
        const oldTitle = document.title;
        document.title = title; // nome sugerido para o arquivo PDF
        const done = () => { document.title = oldTitle; printScore.innerHTML = ""; window.removeEventListener("afterprint", done); };
        window.addEventListener("afterprint", done);
        setStatus("Na janela de impressão, escolha “Salvar como PDF” em Destino. 📄", "turn");
        setTimeout(() => window.print(), 50);
    });

    let typing = 0;
    mu.text.addEventListener("input", () => {
        song.dirty = song.edited = true;
        showName();
        clearTimeout(typing);
        // Enquanto escreve, a pauta acompanha (sem tocar).
        typing = setTimeout(() => {
            rememberSong();
            if (songPlaying()) return;
            const parsed = MUSIC.parse(mu.text.value);
            songEvents = parsed.events;
            if (!syncKeyboard(parsed)) renderSong();
            mu.info.textContent = infoText(parsed);
        }, 400);
    });
    pasteShortcut(mu.text);
    mu.open.addEventListener("click", openSong);
    mu.save.addEventListener("click", saveSong);
    mu.saveAs.addEventListener("click", saveSongAs);
    // O botão não tira a marcação do texto (o editor guarda a seleção mesmo sem foco).
    mu.playHere.addEventListener("mousedown", (e) => e.preventDefault());
    mu.playHere.addEventListener("click", () => playSong(true));
    /**
     * Tocar numa nota da partitura põe o cursor do texto nela (sem abrir o teclado do celular):
     * o ⏯ Do cursor toca dali em diante. Tocando a música, ela segue a partir da nota tocada.
     */
    staff.onPick((slot) => {
        if (!isMusic() || practice || !songEvents.length) return;
        const k = songSlots.findIndex((slots) => (slots || []).includes(slot));
        const ev = songEvents[k];
        if (!ev || ev.from == null) return;
        const playing = songPlaying();
        if (playing || songPause) stopSong();
        const ta = mu.text;
        ta.setSelectionRange(ev.from, ev.from);
        // Rola o texto até a linha da nota (o editor sem foco não rola sozinho).
        const line = ta.value.slice(0, ev.from).split("\n").length - 1;
        const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20;
        ta.scrollTop = Math.max(0, line * lh - ta.clientHeight / 3);
        staff.unmarkAll();
        songEvents.forEach((e, j) => { if (e.at === ev.at) (songSlots[j] || []).forEach((sl) => staff.mark(sl, true)); });
        if (playing) { playSong(true); return; }
        setStatus(`📍 Cursor em ${describe(ev)}. Toque em ⏯ Do cursor (ou Ctrl+Enter) para tocar daqui.`, "soft");
    });
    // ▶ Tocar → ⏸ Pausar → ▶ Continuar (de onde parou); ⏹ Parar volta ao começo.
    const togglePlay = () => {
        if (practice) playSong();
        else if (songPause) playSong(false, songPause);
        else if (songPlaying()) pauseSong();
        else playSong();
    };
    mu.play.addEventListener("click", togglePlay);
    mu.stop.addEventListener("click", () => {
        stopSong();
        renderSong();
        setCount("♪");
        setStatus("Música parada. Toque em ▶ Tocar para começar do início.", "soft");
    });
    mu.prev.addEventListener("click", () => practiceJump(-1));
    mu.next.addEventListener("click", () => practiceJump(1));
    mu.practice.addEventListener("mousedown", (e) => e.preventDefault()); // não tira a marcação do texto
    mu.practice.addEventListener("click", () => {
        if (!practice) { practiceSong(); return; }
        const { hits, misses } = practice;
        stopSong();
        setCount("♪");
        setStatus(`Prática parada (✔ ${hits} · ✖ ${misses}). Toque em 🎹 Praticar para começar de novo.`, "soft");
    });
    mu.clear.addEventListener("click", () => {
        if (mu.text.value.trim() && !window.confirm("Apagar todo o texto do editor?")) return;
        setSongText("", "nova-musica.txt");
        setStatus("Editor limpo. Escreva as notas, por exemplo: C[n1/4]; D[n1/4]; E[n1/2];", "turn");
    });
    // Ctrl+S salva; Ctrl+Shift+S salva como; Ctrl+Enter toca do cursor (ou o trecho marcado).
    mu.text.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            if (songPlaying()) stopSong(); else playSong(true);
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            if (e.shiftKey) saveSongAs(); else saveSong();
        }
    });

    // =================================================================
    // Tocar livre: as notas tocadas viram código (o mesmo do Executar música)
    // =================================================================
    const tr = {
        box: $("free-notes"), text: $("free-text"), save: $("btn-free-save"),
        clear: $("btn-free-clear"), send: $("btn-free-send"), midi: $("btn-free-midi"),
    };
    const FREE_KEY = "dinogames-sigadino-free-notes";
    const FRAC_CODE = { breve: "2", semibreve: "1", minima: "1/2", seminima: "1/4", colcheia: "1/8", semicolcheia: "1/16" };
    /** Cabeçalho do texto levado ao Executar música (com a fórmula de compasso escolhida). */
    const freeHeader = () => `Música: Minha música\nAndamento: semínima = 160\n${prefs.meter ? `Compasso: ${prefs.meter}\n` : ""}\n`;
    // A caixinha é texto comum (dá para editar, desfazer, copiar e colar); as notas tocadas
    // entram no fim. Versão antiga guardava a lista de notas: vira texto uma vez.
    const freeSaved = storage.get(FREE_KEY) || {};
    if (freeSaved.text && freeSaved.oct !== 4) freeSaved.text = MUSIC.migrateOctaves(freeSaved.text); // numeração antiga → 4C
    const oldEvents = freeSaved.events || [];
    tr.text.value = freeSaved.text ?? oldEvents.map((ev, k) =>
        `${k && ev.br ? "\n" : k ? " " : ""}${ev.notes.map((n) => `${n}[n${FRAC_CODE[ev.fig] || "1/4"}]`).join(", ")};`).join("");

    /** Código da tecla: letra com # ou b (conforme ♯/♭ escolhido) e o número da oitava (2 = a de cima). */
    const codeOf = (pad) => {
        if (!pad.letter) return "";
        const flat = prefs.accidental === "bemol" && pad.flatLetter;
        const letter = (flat ? pad.flatLetter : pad.letter).replace("♯", "#").replace("♭", "b");
        return `${(pad.octave || 0) + 4}${letter}`; // como no piano: Dó central = "4C", o de cima = "5C"…
    };
    const renderFree = () => {
        const empty = !tr.text.value.trim();
        tr.save.disabled = tr.clear.disabled = tr.send.disabled = tr.midi.disabled = empty;
        storage.set(FREE_KEY, { text: tr.text.value, oct: 4 });
        renderUndo();
    };
    tr.text.addEventListener("input", renderFree);
    tr.midi.addEventListener("click", () => downloadMidi(freeHeader() + tr.text.value, "minha-musica", 0));
    /**
     * Acrescenta a nota tocada (ou junta no acorde). Com compasso, cada compasso numa linha;
     * sem compasso, pausa longa ou 8 notas na linha = linha nova.
     */
    function transcribe(i, fit, chord, sinceMs, newBar = false) {
        const code = codeOf(mode.pads[i]);
        if (!code) return;
        const token = `${code}[n${FRAC_CODE[fit.figure] || "1/4"}${".".repeat(fit.dots || 0)}]`;
        const text = tr.text.value.replace(/\s+$/, "");
        let next;
        if (chord && text.endsWith(";")) {
            next = `${text.slice(0, -1)}, ${token};`; // vírgula = acorde
        } else {
            const line = text.slice(text.lastIndexOf("\n") + 1);
            const onLine = (line.match(/;/g) || []).length;
            const breakLine = prefs.meter ? newBar : sinceMs > 2500 || onLine >= 8;
            next = `${text}${!text ? "" : breakLine ? "\n" : " "}${token};`;
        }
        tr.text.value = next;
        tr.text.scrollTop = tr.text.scrollHeight;
        renderFree();
    }
    // Limpar (da caixinha ou do pentagrama) apaga os dois: as notas e o código delas.
    tr.clear.addEventListener("click", () => clearFree());
    tr.save.addEventListener("click", async () => {
        const text = `${freeHeader()}${tr.text.value}\n`;
        const saved = await saveTextFile(text, "minha-musica.txt");
        if (saved) setStatus(`Notas salvas em “${saved.name}”. 💾 Abra no Executar música para tocar.`, "good");
    });
    tr.send.addEventListener("click", () => {
        if (!okToReplace()) return;
        const text = `${freeHeader()}${tr.text.value}\n`;
        prefs.play = "musica";
        ui.play.value = "musica";
        storage.set(PREFS_KEY, prefs);
        mode = pickMode();
        resetIdle();
        build();
        setSongText(text, "minha-musica.txt");
        song.dirty = true;
        showName();
        setStatus("As notas foram para o editor. Toque em ▶ Tocar para ouvir (e edite à vontade).", "turn");
    });
    pasteShortcut(tr.text);
    renderFree();

    // Texto inicial: o último que estava no editor, ou a 1ª música da lista (baixada já).
    mu.text.value = savedSong?.text ?? "";
    if (savedSong?.text == null) {
        const first = MUSIC.EXAMPLES[0];
        MUSIC.load(first).then((text) => { if (!mu.text.value && !song.dirty) setSongText(text, first.file); }).catch(() => {});
    } else {
        // Música da lista que não foi editada: abre a versão atual do arquivo (o texto guardado
        // pode ser de uma versão antiga do jogo). Texto guardado antes desta marcação (edited
        // indefinido): só troca se a diferença for a linha do Fim.
        const ex = MUSIC.EXAMPLES.find((e) => e.file === savedSong.name);
        const bare = (t) => t.replace(/^[ \t]*:?fim[ \t]*[.!]?[ \t]*$/gim, "").replace(/[ \t]+$/gm, "").replace(/\n+/g, "\n").trim();
        if (ex && savedSong.edited !== true) MUSIC.load(ex).then((fresh) => {
            if (mu.text.value !== savedSong.text || song.dirty || fresh === savedSong.text) return; // mexeram enquanto baixava
            if (savedSong.edited === false || bare(fresh) === bare(savedSong.text)) setSongText(fresh, ex.file);
        }).catch(() => {});
    }
    {
        const parsed = MUSIC.parse(mu.text.value);
        songEvents = parsed.events;
        if (parsed.tempo) { mu.tempo.value = parsed.tempo; song.textTempo = parsed.tempo; }
        mu.info.textContent = infoText(parsed);
        const semis = parsed.events.flatMap((ev) => (ev.kind === "note" ? ev.notes.map((n) => n.semi) : []));
        if (semis.length) songOctaves = [Math.floor(Math.min(...semis) / 12), Math.floor(Math.max(...semis) / 12)];
        mode = pickMode(); // o desenho (build) vem no fim do arquivo
    }
    showName();
    updatePlayButton();

    const resetIdle = (message) => {
        stop();
        stopSong();
        document.body.classList.toggle("music-play", isMusic());
        game = null;
        lastFreeAt = 0;
        lastChordAt = 0;
        setupStaff();
        document.body.classList.toggle("free-play", isFree());
        renderKeys();
        if (isFree()) {
            phase = "free";
            setInputEnabled(true);
            setCount("♪");
            setHubText(isMusic() ? "MÚSICA" : "LIVRE");
            renderProgress();
            const what = mode.look === "teclado" ? "as teclas" : "os botões";
            if (isMusic()) setStatus(message || "Executar música: escreva as notas (ou abra um arquivo) e toque em ▶ Tocar. 🎼", "turn");
            else setStatus(`Tocar livre: toque ${what} e invente a sua música! 🎶`, "turn");
            return;
        }
        setCount("--");
        setHubText("JOGAR");
        ui.btnStart.textContent = "Jogar";
        renderProgress();
        renderScore();
        setStatus(message || "Toque em Jogar (ou no centro do aparelho) para começar.");
    };

    // =================================================================
    // Eventos
    // =================================================================
    // Arrastar o dedo (ou o mouse apertado) sobre as teclas toca cada uma por onde passa,
    // como uma escala (glissando). Guarda a última tecla de cada dedo.
    const sliding = new Map(); // pointerId → índice da última tecla
    const padAt = (x, y) => document.elementFromPoint(x, y)?.closest?.(".pad");
    ui.device.addEventListener("pointerdown", (event) => {
        const el = event.target.closest(".pad");
        if (!el) return;
        event.preventDefault();
        // No toque o navegador prende o dedo na 1ª tecla; solta para saber onde ele passa.
        if (ui.device.hasPointerCapture?.(event.pointerId)) ui.device.releasePointerCapture(event.pointerId);
        event.target.releasePointerCapture?.(event.pointerId);
        const i = Number(el.dataset.i);
        if (mode.look === "teclado") sliding.set(event.pointerId, i); // glissando só no teclado
        held.add("p" + event.pointerId);
        press(i, "p" + event.pointerId);
    });
    window.addEventListener("pointermove", (event) => {
        if (!sliding.has(event.pointerId)) return;
        const el = padAt(event.clientX, event.clientY);
        if (!el || !ui.device.contains(el)) { sliding.set(event.pointerId, -1); return; }
        const i = Number(el.dataset.i);
        if (i === sliding.get(event.pointerId)) return;
        sliding.set(event.pointerId, i);
        press(i, "g" + event.pointerId); // glissando: nunca forma acorde
    });
    ["pointerup", "pointercancel"].forEach((type) =>
        window.addEventListener(type, (event) => {
            sliding.delete(event.pointerId);
            held.delete("p" + event.pointerId);
        }));
    window.addEventListener("keyup", (event) => held.delete("k" + event.key.toLowerCase()));
    window.addEventListener("blur", () => held.clear());

    ui.btnStart.addEventListener("click", startGame);
    /** Limpa o pentagrama e a caixinha de código do Tocar livre (os dois juntos). */
    const clearFree = () => {
        stopSong();
        songEvents = [];
        staff.clear();
        lastFreeAt = 0;
        lastChordAt = 0;
        freeFill = 0;
        freeBar = false;
        freeLog = [];
        if (tr.text.value) replaceText(tr.text, "");
        renderFree();
        setStatus("Pentagrama e notas em código limpos. Toque as teclas para escrever de novo. 🎶", "turn");
    };
    ui.btnStaffClear.addEventListener("click", clearFree);
    ui.btnStaffUndo.addEventListener("click", undoFree);
    ui.btnPause.addEventListener("click", togglePause);

    const updateSoundButton = () => {
        ui.btnSound.textContent = sound.enabled ? "🔊" : "🔇";
        ui.btnSound.setAttribute("aria-pressed", String(!sound.enabled));
    };
    const toggleSound = () => {
        sound.enabled = !sound.enabled;
        storage.set(SOUND_KEY, sound.enabled);
        updateSoundButton();
    };
    ui.btnSound.addEventListener("click", toggleSound);

    // Opções: valores salvos e mudanças.
    const bindSelect = (el, key, onChange) => {
        el.value = prefs[key];
        if (el.value !== prefs[key]) prefs[key] = el.value; // valor salvo que não existe mais
        el.addEventListener("change", () => {
            prefs[key] = el.value;
            storage.set(PREFS_KEY, prefs);
            onChange();
        });
    };
    const restartIfPlaying = (message) => {
        if (game) resetIdle(message);
        else renderScore();
    };
    // Modelo: a lista muda com o jogo, então não usa bindSelect (que trocaria o piano
    // guardado pelo 1º da lista no jogo de memória).
    ui.mode.addEventListener("change", () => {
        prefs.mode = ui.mode.value;
        storage.set(PREFS_KEY, prefs);
        mode = pickMode(); resetIdle(); build();
    });
    // Som da mão esquerda: "o mesmo" ou um dos sons (lista igual à do Som).
    mu.timbreMe.innerHTML = `<option value="" data-icon="hands">Igual ao Som</option>` +
        Object.entries(SOUNDS).map(([id, o]) => `<option value="${id}"${o.icon ? ` data-icon="${o.icon}"` : ""}>${o.title}</option>`).join("");
    OPTIONS.forEach((o) => bindSelect(o.el, o.key, o.change));
    sound.sync = prefs.sync;
    // Barra de rolagem da partitura (a clave, a armadura e o compasso ficam parados).
    staff.onScroll((pos, max) => {
        ui.staffScroll.hidden = max < 1 || prefs.scroll !== "barra";
        ui.staffScroll.max = String(max);
        ui.staffScroll.value = String(pos);
    });
    ui.staffScroll.addEventListener("input", () => staff.setShift(Number(ui.staffScroll.value)));

    // Legenda: Nota - Letra - Cor (aberta ou fechada fica salva).
    ui.legendRows.innerHTML = (window.SIGA_DINO_LEGEND || []).map((p) =>
        `<tr><td>${p.name}</td><td>${p.letter}</td><td><span class="swatch" style="--c:${p.color}"></span>${p.colorName}</td></tr>`).join("");
    ui.legend.open = prefs.legend !== false;
    ui.legend.addEventListener("toggle", () => { prefs.legend = ui.legend.open; storage.set(PREFS_KEY, prefs); });
    // Ícone do instrumento (desenho SVG de select-icons.js) do lado esquerdo do combobox.
    ui.timbre.innerHTML = Object.entries(SOUNDS).map(([id, o]) => `<option value="${id}"${o.icon ? ` data-icon="${o.icon}"` : ""}>${o.title}</option>`).join("");
    // O mesmo Som também na barra do Executar música (os dois ficam iguais).
    mu.timbre.innerHTML = ui.timbre.innerHTML;
    mu.timbre.value = prefs.timbre;
    mu.timbre.addEventListener("change", () => {
        ui.timbre.value = mu.timbre.value;
        ui.timbre.dispatchEvent(new Event("change"));
    });
    bindSelect(ui.timbre, "timbre", async () => {
        mu.timbre.value = prefs.timbre;
        window.DinoSelectIcons?.refresh();
        const playing = songPlaying();
        // Música tocando: as notas do instrumento anterior somem rápido (sem somar com o
        // novo) e não toca a nota de amostra no meio da música.
        if (playing) sound.silence(0.15);
        sound.timbre = prefs.timbre;
        sound.load(prefs.timbre);
        if (SOUNDS[prefs.timbre]?.reverb && sound.ctx) sound.reverbIn(); // prepara o eco já
        await sound.buffers[SOUNDS[prefs.timbre].file]; // espera o arquivo para tocar a amostra já certa
        if (!playing && !songPlaying()) sound.pad(padFreq(0), 0.35); // amostra do som escolhido
    });
    sound.timbre = prefs.timbre;
    // Arquivos de som só carregam depois do primeiro toque (regra dos navegadores para áudio).
    window.addEventListener("pointerdown", () => sound.load(prefs.timbre), { once: true });
    window.addEventListener("keydown", () => sound.load(prefs.timbre), { once: true });
    ui.btnReplay.addEventListener("click", replay);

    // Teclado: as teclas de cada botão vêm de modes.js.
    window.addEventListener("keydown", (event) => {
        if (event.target.closest?.("select, textarea, input") || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
        const k = event.key.toLowerCase();
        const padIndex = mode.pads.findIndex((p) => p.keys.includes(k));
        if (padIndex >= 0) {
            event.preventDefault();
            held.add("k" + k);
            press(padIndex, "k" + k);
            return;
        }
        if (k === "enter" || k === "n") {
            if (event.target.closest?.("button, [role=button]")) return; // o próprio botão já trata
            event.preventDefault();
            if (phase === "paused") resume(); else startGame();
        } else if (k === "escape") {
            if (game) resetIdle("Partida interrompida. Toque em Jogar para começar.");
        } else if (k === "r") replay();
        else if (k === "m") toggleSound();
        else if (k === "p" && isMusic()) { if ((songPlaying() && !practice) || songPause) togglePlay(); }
        else if (k === "p") togglePause();
        else if ((k === "arrowleft" || k === "arrowright") && practice) {
            event.preventDefault();
            practiceJump(k === "arrowleft" ? -1 : 1);
        }
    });

    // Ao trocar de aba ou minimizar, a partida pausa (evita perder por tempo).
    // A música também pausa (dá para continuar de onde parou) e o som apaga suavemente
    // antes de o sistema desligar o áudio (sem estalo).
    // O menu do DinoGames avisa antes de fechar o jogo (voltar ao início, outro jogo):
    // para a música e apaga o som suavemente. Fechando a aba, apaga o que der.
    // =================================================================
    // Teclado MIDI (Web MIDI: Chrome e Edge no computador e no Android)
    // =================================================================
    // Cada tecla do teclado musical age como um toque na tecla da tela (Tocar livre,
    // Praticar, Siga a sequência), na força tocada e soando até ser solta. O pedal de
    // sustentação (CC 64) segura as notas soltas até ele subir.
    const midi = {
        access: null,
        on: new Map(),       // nota MIDI apertada → { i, freq }
        pending: new Map(),  // nota solta com o pedal abaixado → freq (para soltar quando ele subir)
        sustain: false,
        ports: new Map(),    // id da entrada → estado (para avisar só quando conecta/desconecta)
    };
    const midiLightOff = (i) => {
        if ([...midi.on.values()].some((o) => o.i === i)) return; // outra nota na mesma tecla
        const el = padEls[i];
        if (el) { clearTimeout(el._off); el.classList.remove("lit"); }
    };
    const midiOff = (note) => {
        held.delete("m" + note);
        const cur = midi.on.get(note);
        if (!cur) return;
        midi.on.delete(note);
        midiLightOff(cur.i);
        if (cur.freq == null) return;
        if (midi.sustain) midi.pending.set(note, cur.freq);
        else sound.release(cur.freq);
    };
    const midiOn = (note, velocity) => {
        const semi = note - 60; // 60 = Dó central (4C)
        const i = padForSemi(semi);
        if (i < 0) return;
        if (midi.on.has(note)) midiOff(note);
        if (midi.pending.has(note)) { sound.release(midi.pending.get(note), 0.08); midi.pending.delete(note); }
        if (sound.ctx && sound.ctx.state !== "running" && !midi.warned) {
            midi.warned = true;
            setStatus("🎹 Toque uma vez na tela para ligar o som (o navegador só libera o áudio depois de um toque).", "soft");
        }
        const touch = { freq: freqOfSemi(semi), vel: Math.min(1.25, 0.3 + 0.95 * (velocity / 127)) };
        midiTouch = touch;
        held.add("m" + note);
        press(i, "m" + note);
        midiTouch = null;
        midi.on.set(note, { i, freq: touch.freqUsed ?? null });
    };
    const midiAllOff = () => {
        [...midi.on.keys()].forEach((note) => midiOff(note));
        midi.pending.forEach((freq) => sound.release(freq));
        midi.pending.clear();
        midi.sustain = false;
    };
    const midiMessage = (e) => {
        const [status, a, b = 0] = e.data;
        const cmd = status & 0xf0;
        if (cmd === 0x90 && b > 0) midiOn(a, b);
        else if (cmd === 0x80 || cmd === 0x90) midiOff(a);
        else if (cmd === 0xb0 && a === 64) {
            const down = b >= 64;
            if (midi.sustain && !down) {
                midi.pending.forEach((freq) => sound.release(freq));
                midi.pending.clear();
            }
            midi.sustain = down;
        } else if (cmd === 0xb0 && (a === 120 || a === 123)) midiAllOff(); // "todas as notas desligadas"
    };
    const midiNames = () => [...(midi.access?.inputs.values() || [])].filter((p) => p.state === "connected").map((p) => p.name || "teclado");
    const midiAttach = () => midi.access?.inputs.forEach((input) => { input.onmidimessage = midiMessage; });
    const midiStart = async (asked) => {
        if (!navigator.requestMIDIAccess) {
            if (asked) setStatus("Este navegador não tem MIDI. Use o Chrome ou o Edge (no computador ou no Android); o iPhone não tem.", "soft");
            return;
        }
        try {
            const access = await navigator.requestMIDIAccess();
            if (prefs.midi !== "1") return; // desligou enquanto pedia
            midi.access = access;
            midiAttach();
            access.inputs.forEach((p) => midi.ports.set(p.id, p.state));
            access.onstatechange = (e) => {
                midiAttach();
                const port = e.port;
                if (port.type !== "input" || midi.ports.get(port.id) === port.state) return;
                midi.ports.set(port.id, port.state);
                if (port.state === "disconnected") midiAllOff();
                setStatus(port.state === "connected" ? `🎹 Teclado MIDI conectado: ${port.name || "teclado"}. Pode tocar!` : `Teclado MIDI desconectado: ${port.name || "teclado"}.`, "soft");
            };
            if (asked) {
                const names = midiNames();
                setStatus(names.length ? `🎹 Teclado MIDI conectado: ${names.join(", ")}. Pode tocar!`
                    : "🎹 MIDI ligado. Conecte o teclado musical pelo cabo USB (no celular, com um adaptador OTG): as teclas dele tocam aqui.", "turn");
            }
        } catch {
            if (asked) setStatus("O navegador não deixou usar o MIDI. Permita “dispositivos MIDI” nas permissões do site e escolha Ligado de novo.", "soft");
        }
    };
    const midiStop = () => {
        midiAllOff();
        midi.access?.inputs.forEach((input) => { input.onmidimessage = null; });
        if (midi.access) midi.access.onstatechange = null;
        midi.access = null;
        midi.ports.clear();
    };
    bindSelect(ui.midiOpt, "midi", () => {
        if (prefs.midi === "1") { sound.ensure(); midiStart(true); } // a escolha é um toque: já libera o som
        else { midiStop(); setStatus("Teclado MIDI desligado.", "soft"); }
    });
    if (prefs.midi === "1") midiStart(false); // já foi permitido antes: liga sem perguntar

    window.addEventListener("message", (e) => {
        if (e.data?.type !== "dinogames-sair") return;
        if (songPlaying() || songPause || practice) stopSong();
        sound.mute();
    });
    window.addEventListener("pagehide", () => sound.mute());
    // O sistema parou o áudio com a página aberta (ligação, alarme, outro app tocando):
    // a partida e a música pausam, como ao trocar de aba; ▶ Continuar segue de onde parou.
    sound.onInterrupt = () => {
        pause();
        if (songPlaying() && !practice) pauseSong();
    };
    const away = () => {
        pause();
        if (songPlaying() && !practice) pauseSong();
        sound.sleep();
    };
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) away();
        else if (songPlaying() || practice) keepAwake(true);
    });
    document.addEventListener("freeze", away);
    // Celular: ao minimizar ou fechar, a página perde o foco antes de ficar escondida (a
    // tela de apps recentes aparece) e o sistema pode cortar o áudio logo em seguida. O
    // som já desce a zero aí, e a música pausa (▶ Continuar segue de onde parou).
    if (window.matchMedia?.("(pointer: coarse)").matches) {
        // Só quando o app inteiro perdeu o foco (o foco passando do menu para o jogo, ou do
        // jogo para o menu, não conta).
        const appFocused = () => { try { return window.top.document.hasFocus(); } catch { return document.hasFocus(); } };
        const lost = () => setTimeout(() => {
            if (appFocused()) return;
            if (songPlaying() && !practice) away(); else sound.sleep();
        }, 0);
        window.addEventListener("blur", lost);
        try {
            if (window.top !== window) {
                window.top.addEventListener("blur", lost);
                window.addEventListener("pagehide", () => window.top.removeEventListener("blur", lost));
            }
        } catch { /* outro site */ }
    }

    updateSoundButton();
    build();
    if (isFree()) resetIdle();

    // =================================================================
    // Compartilhar a música (Executar música): um link que abre o Dino Games no Siga
    // o Dino, nesta música e com estas opções (piano, pauta, som, cores…).
    //   #siga-o-dino?musica=elise&keys=pb…   música da lista, sem mudanças
    //   #siga-o-dino?notas=z…&nome=…         texto do editor (compactado, em base64url)
    // =================================================================
    const b64url = {
        from(bytes) {
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        },
        to(text) {
            const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
            return Uint8Array.from(bin, (c) => c.charCodeAt(0));
        },
    };
    const pipeBytes = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
    /** Texto → "z" + deflate em base64url (ou "t" + texto em base64url, se o navegador não compacta). */
    const packNotes = async (text) => {
        const raw = new TextEncoder().encode(text);
        if (typeof CompressionStream === "function") {
            try { return "z" + b64url.from(await pipeBytes(raw, new CompressionStream("deflate-raw"))); } catch { /* sem deflate-raw */ }
        }
        return "t" + b64url.from(raw);
    };
    const unpackNotes = async (code) => {
        const bytes = b64url.to(code.slice(1));
        const raw = code[0] === "z" ? await pipeBytes(bytes, new DecompressionStream("deflate-raw")) : bytes;
        return new TextDecoder().decode(raw);
    };
    /** Nome da música para mostrar: o título escrito no texto, o da lista ou o do arquivo. */
    const songTitle = (text, name) => MUSIC.parse(text).title ||
        MUSIC.EXAMPLES.find((e) => e.file === name)?.title.replace(/^[\d\s.–-]*⭐*\s*/, "").replace(/\s*\((muito )?(fácil|médio|difícil)\)$/, "") ||
        name.replace(/\.txt$/i, "").replace(/_/g, " ");
    /** Endereço do link: o menu do Dino Games (pasta de cima), aberto direto no Siga o Dino. */
    const shareLink = async () => {
        const q = new URLSearchParams();
        const ex = !song.edited && MUSIC.EXAMPLES.find((e) => e.file === song.name);
        if (ex) q.set("musica", ex.id);
        else {
            q.set("notas", await packNotes(mu.text.value));
            q.set("nome", song.name.replace(/\.txt$/i, ""));
        }
        const bpm = Number(mu.tempo.value) || 0;
        if (bpm && bpm !== song.textTempo) q.set("bpm", String(bpm));
        SHARE_KEYS.forEach((k) => { if (prefs[k] !== DEFAULTS[k]) q.set(k, prefs[k]); });
        const base = new URL("../", location.href);
        return { url: `${base.origin}${base.pathname}#siga-o-dino?${q}`, title: songTitle(mu.text.value, song.name) };
    };
    const copyLink = async (url) => {
        try { await navigator.clipboard.writeText(url); return true; } catch { /* sem permissão */ }
        window.prompt("Copie o link da música:", url);
        return false;
    };
    $("btn-song-share").addEventListener("click", async () => {
        if (!MUSIC.parse(mu.text.value).events.some((ev) => ev.kind === "note")) {
            setStatus("Escolha uma música (ou escreva as notas) para compartilhar.", "soft");
            return;
        }
        const { url, title } = await shareLink();
        if (url.length > 30000) setStatus("A música é muito grande: o link ficou comprido e alguns apps podem cortá-lo.", "soft");
        // No celular abre a lista de apps do aparelho (WhatsApp, e-mail…); no computador copia.
        if (navigator.share && window.matchMedia?.("(pointer: coarse)").matches) {
            try {
                await navigator.share({ title: `${title} · Siga o Dino`, text: `🎹 Ouça “${title}” no Piano Mágico do Dino Games:`, url });
                return;
            } catch (err) {
                if (err?.name === "AbortError") return; // desistiu de compartilhar
            }
        }
        if (await copyLink(url)) setStatus(`Link de “${title}” copiado! 🔗 Cole no WhatsApp, e-mail… Quem abrir ouve a música com as suas opções.`, "good");
    });

    // Abriu por um link compartilhado: carrega a música e mostra o cartão ▶ Tocar (o
    // navegador só deixa tocar som depois de um toque na página).
    if (shareIn) openShared();
    async function openShared() {
        // Celular ou tablet: as opções vêm recolhidas em "⚙ Opções" (a pauta e o piano aparecem logo).
        if (window.matchMedia?.("(pointer: coarse)").matches) document.body.classList.add("opts-fold");
        let text, name;
        try {
            const ex = shareIn.musica && MUSIC.EXAMPLES.find((e) => e.id === shareIn.musica);
            if (ex) { text = await MUSIC.load(ex); name = ex.file; }
            else if (shareIn.notas) { text = await unpackNotes(shareIn.notas); name = `${(shareIn.nome || "musica-compartilhada").replace(/[\\/:*?"<>|]+/g, "-")}.txt`; }
        } catch { /* link cortado ou sem internet */ }
        if (!text) { setStatus("Não consegui abrir a música do link (ele pode ter sido cortado). Confira a internet e tente de novo.", "soft"); return; }
        // Texto próprio no editor (mudado e não da lista): pergunta antes de trocar.
        if (savedSong?.edited && savedSong.text?.trim() && savedSong.text !== text &&
            !window.confirm("Abrir a música compartilhada? O texto que está no editor será trocado por ela.")) return;
        setSongText(text, name);
        if (shareIn.bpm >= 30 && shareIn.bpm <= 240) mu.tempo.value = shareIn.bpm;
        showName();
        const title = songTitle(text, name);
        setStatus(`Música compartilhada: “${title}”. Toque em ▶ Tocar. 🎼`, "turn");

        const card = document.createElement("div");
        card.className = "share-card";
        card.innerHTML = `<div class="share-box" role="dialog" aria-label="Música compartilhada">
            <div class="share-kicker">🎹 Piano Mágico · Siga o Dino</div>
            <div class="share-title"></div>
            <button class="btn primary share-play" type="button">▶ Tocar</button>
            <button class="share-skip" type="button">Só abrir</button></div>`;
        card.querySelector(".share-title").textContent = title;
        document.body.append(card);
        card.querySelector(".share-play").focus();
        const close = () => {
            card.remove();
            // A pauta no alto da tela (no celular a página rola até ela).
            const top = ui.staffBox.hidden ? $("kb-scroll") : ui.staffBox;
            if (top.getBoundingClientRect().top > window.innerHeight * 0.3) top.scrollIntoView({ block: "start", behavior: "smooth" });
        };
        card.addEventListener("click", (e) => {
            if (e.target.closest(".share-play")) { sound.ensure(); close(); playSong(); }
            else if (e.target.closest(".share-skip") || e.target === card) close();
        });
    }

    // =================================================================
    // Modo demonstração (?demo): cartão de abertura, Tocar livre sozinho,
    // um trecho de música e o cartão final com o endereço e o Apoie.
    // As opções e textos do jogador não são alterados (nada é guardado).
    // =================================================================
    if (DEMO) runDemo();
    function runDemo() {
        const SITE = "antoninocs1.github.io/<wbr>DinoGames";
        const layer = document.createElement("div");
        layer.className = "demo-card";
        const caption = document.createElement("div");
        caption.className = "demo-caption";
        caption.hidden = true;
        document.body.append(layer, caption);
        document.body.classList.add("demo");
        const card = (html) => { layer.innerHTML = html; layer.hidden = false; };
        const say = (text) => { caption.textContent = text; caption.hidden = !text; };
        let token = 0;

        /** Troca o jogo (livre / música) como se fosse escolhido nas Opções. */
        const setPlay = (play) => {
            prefs.play = play;
            ui.play.value = play;
            renderModeOptions();
            mode = pickMode();
            resetIdle();
            build();
            window.DinoSelectIcons?.refresh();
        };
        const padOf = (letter, octave = 0) => mode.pads.findIndex((p) => p.letter === letter && !p.sharp && (p.octave || 0) === octave);

        const start = async () => {
            const my = ++token;
            layer.classList.remove("demo-end");
            const alive = () => my === token;
            // Qualquer toque na tela libera o som (regra dos navegadores).
            layer.onclick = () => sound.ensure();
            sound.ensure();
            sound.enabled = true; // som ligado na demonstração (não é guardado)
            updateSoundButton();
            // Opções da demonstração: teclado de 7 notas, pentagrama colorido, som de piano, colcheias com barra.
            Object.assign(prefs, { beams: "1", mode: "teclado7", staff: "1", pauta: "auto", teclado: "auto", names: "nome", keys: "cor", meter: "4/4", measures: "1", accidental: "sustenido", timbre: "piano", speed: "1" });
            OPTIONS.forEach((o) => (o.el.value = prefs[o.key]));
            ui.timbre.value = mu.timbre.value = prefs.timbre;
            sound.timbre = prefs.timbre;
            setPlay("livre");
            clearFree();

            // 1. Abertura
            card(`<div class="demo-kicker">No</div><div class="demo-logo">Dino Games</div><div class="demo-kicker">temos…</div>
                <div class="demo-title">🎹 Piano Mágico</div><div class="demo-sub">Siga o Dino</div>`);
            await sleep(3200); if (!alive()) return;
            // O navegador ainda não deixou tocar som (ninguém tocou na página): espera um toque.
            if (sound.ctx?.state !== "running") {
                layer.insertAdjacentHTML("beforeend", `<div class="demo-tap">🔊 Toque na tela para ligar o som</div>`);
                await new Promise((resolve) => {
                    layer.onclick = () => { layer.onclick = null; sound.ensure(); resolve(); };
                });
                if (!alive()) return;
                await sleep(300);
            }
            layer.onclick = null;
            layer.hidden = true;

            // 2. Tocar livre: "Brilha, brilha, estrelinha" tocada sozinha; as notas aparecem no pentagrama.
            say("Toque livre e veja as notas na partitura 🎶");
            setStatus("Tocar livre: toque as teclas e invente a sua música! 🎶", "turn");
            await sleep(700);
            const tune = [["C", 430], ["C", 430], ["G", 430], ["G", 430], ["A", 430], ["A", 430], ["G", 430],
                ["F", 1000], ["F", 430], ["E", 430], ["E", 430], ["D", 430], ["D", 430], ["C", 430]];
            for (const [letter, gap] of tune) {
                await sleep(gap); if (!alive()) return;
                const i = padOf(letter);
                if (i >= 0) press(i, "demo");
            }
            await sleep(1600); if (!alive()) return;

            // 3. Executar música: o comecinho da Pour Elise.
            say("Ou escolha uma música e veja o piano tocar 🎼");
            setPlay("musica");
            // ?demo=ode, ?demo=canon… escolhe a música (padrão: Pour Elise).
            const want = new URLSearchParams(location.search).get("demo") || "elise";
            const ex = MUSIC.EXAMPLES.find((e) => e.id === want) || MUSIC.EXAMPLES.find((e) => e.id === "elise") || MUSIC.EXAMPLES[0];
            await loadExample(ex); if (!alive()) return;
            await sleep(1200); if (!alive()) return;
            playSong();
            await sleep(14000); if (!alive()) return;
            stopSong();
            say("");

            // 4. Final: endereço e Apoie.
            card(`<div class="demo-title">É grátis! 🎉</div>
                <div class="demo-sub">Sem instalar nada · no celular ou no computador</div>
                <a class="demo-url" href="../" target="_top">${SITE}</a>
                <a class="demo-support" href="../#apoie" target="_top">💚 Apoie o Dino Games</a>
                <button class="demo-again" type="button">↻ Ver de novo</button>`);
            layer.classList.add("demo-end");
            layer.onclick = (e) => { if (e.target.closest(".demo-again")) start(); };
        };

        // Já começa sozinha (o som entra assim que o navegador deixar).
        start();
    }
})();
