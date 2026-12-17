/* ========================================================
   DinoGames — online.js
   Endereço do servidor online (server.js) usado pelos jogos
   com modo Online: Xadrez, Damas, AeroHockey e Labirinto.

   - Rodando com "npm start" (http://localhost:8080 ou o IP da
     rede), os jogos usam o próprio endereço da página.
   - Hospedado só com arquivos (GitHub Pages, Vercel...), não há
     servidor junto. Ponha em SERVER o endereço onde o server.js
     está rodando (ex.: "https://dinogames.onrender.com") para o
     online funcionar também por lá. Vazio = online desligado.

   DinoOnline.connect() cuida da conexão: no plano grátis do
   Render o servidor "dorme" sem uso e leva até ~1 minuto para
   acordar; enquanto isso tenta de novo e mostra um aviso. Se a
   conexão cair no meio da partida, reconecta e volta para a
   mesma sala sozinho.
   ======================================================== */
(() => {
    "use strict";
    const SERVER = "https://dinogames.onrender.com";

    const staticHost = () => location.protocol === "file:" || /(^|\.)github\.io$|\.vercel\.app$|\.netlify\.app$|\.pages\.dev$/.test(location.hostname);
    const remote = () => !!SERVER && staticHost();
    // O server.js atende o WebSocket em qualquer pasta que termine no nome do jogo (ex.: /Xadrez/xadrez-ws).
    // SERVER só vale fora do servidor (GitHub Pages etc.); com "npm start" ou no próprio Render usa o endereço da página.
    const base = () => (remote() ? `${SERVER.replace(/\/+$/, "")}/` : `${location.origin}${location.pathname.replace(/[^/]*$/, "")}`);
    const url = (name) => `${base().replace(/^http/, "ws")}${name}`;

    const WAKE_MS = 90000;     // quanto tempo esperar o servidor acordar
    const ATTEMPT_MS = 15000;  // uma tentativa que não abre nesse tempo é refeita
    const RETRY_MS = 2500;     // pausa entre tentativas
    const NOTICE_MS = 2000;    // só mostra o aviso se demorar mais que isso
    const PING_MS = 25000;     // mantém a conexão viva (proxies derrubam conexões paradas)

    // Identifica esta página aberta: ao reconectar, o servidor devolve o mesmo lugar na sala.
    // (Só na memória: uma aba duplicada não pode herdar o lugar da outra.)
    const cid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);

    // ---------- Aviso na tela (o mesmo nos quatro jogos) ----------
    let bar = null;
    function ensureBar() {
        if (bar) return bar;
        const style = document.createElement("style");
        style.textContent = `
.dino-online-bar{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9999;
  width:max-content;max-width:calc(100vw - 20px);box-sizing:border-box;display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;
  padding:10px 14px;border-radius:14px;background:rgba(18,24,38,.94);color:#f2f5fa;font:14px/1.35 system-ui,sans-serif;
  box-shadow:0 6px 24px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);text-align:center}
.dino-online-bar[hidden]{display:none}
.dino-online-bar .dob-text{flex:1 1 220px}
.dino-online-bar .dob-sub{display:block;font-size:12px;opacity:.75}
.dino-online-bar button{font:inherit;font-weight:600;padding:6px 12px;border-radius:10px;border:0;cursor:pointer;background:#4f8cff;color:#fff}
.dino-online-bar button.dob-x{background:rgba(255,255,255,.14)}
.dino-online-bar .dob-spin{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;animation:dob-spin .8s linear infinite;flex:none}
@keyframes dob-spin{to{transform:rotate(360deg)}}`;
        document.head.appendChild(style);
        bar = document.createElement("div");
        bar.className = "dino-online-bar";
        bar.setAttribute("role", "status");
        bar.hidden = true;
        document.body.appendChild(bar);
        return bar;
    }
    let barOwner = null;
    function showBar(owner, { spin, text, sub, buttons = [] }) {
        const el = ensureBar();
        barOwner = owner;
        el.innerHTML = "";
        if (spin) { const s = document.createElement("span"); s.className = "dob-spin"; el.appendChild(s); }
        const t = document.createElement("span");
        t.className = "dob-text";
        t.textContent = text;
        if (sub) { const small = document.createElement("span"); small.className = "dob-sub"; small.textContent = sub; t.appendChild(small); }
        el.appendChild(t);
        buttons.forEach(([label, fn, cls]) => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = label;
            if (cls) b.className = cls;
            b.addEventListener("click", fn);
            el.appendChild(b);
        });
        el.hidden = false;
    }
    function hideBar(owner) { if (bar && barOwner === owner) { bar.hidden = true; barOwner = null; } }

    /**
     * Abre a conexão online de um jogo.
     *   name       "xadrez-ws", "damas-ws", "aero-ws" ou "maze-ws"
     *   hello      mensagem enviada ao conectar (create/join)
     *   h.rejoin() mensagem para voltar à sala se a conexão cair (null = não reconecta)
     *   h.onMessage(msg), h.onOpen() (opcional)
     *   h.onStatus(text) (opcional) texto curto para o status do jogo enquanto espera
     *   h.onDown(message) a conexão acabou de vez (desistiu, ou o servidor recusou a volta)
     * Devolve { send(obj), close(), get open() }.
     */
    function connect(name, hello, h) {
        let ws = null, closed = false, welcomed = false, timer = 0, ping = 0, tick = 0;
        let pending = null; // mensagem a enviar ao abrir (hello ou rejoin)
        let rejoining = false, deadline = 0, startedAt = 0;
        const stamp = (m) => (m && typeof m === "object" ? { ...m, cid } : m);

        const clearTimers = () => { clearTimeout(timer); clearInterval(ping); clearInterval(tick); timer = ping = tick = 0; };
        const status = (text) => { try { h.onStatus?.(text); } catch { /* ignora */ } };

        function waitingNotice() {
            const secs = Math.round((Date.now() - startedAt) / 1000);
            showBar(api, {
                spin: true,
                text: rejoining ? `A conexão caiu. Reconectando… ${secs}s` : `Acordando o servidor online… ${secs}s`,
                sub: rejoining ? "Você volta para a mesma partida." : "O servidor gratuito dorme quando ninguém joga e pode levar até 1 minuto para acordar.",
                buttons: [["Cancelar", () => giveUp(rejoining ? "A conexão caiu." : "Conexão cancelada."), "dob-x"]],
            });
        }

        function begin(msg, isRejoin) {
            pending = msg;
            rejoining = isRejoin;
            startedAt = Date.now();
            deadline = startedAt + WAKE_MS;
            status(isRejoin ? "Reconectando…" : "Conectando…");
            clearInterval(tick);
            tick = setInterval(() => { if (Date.now() - startedAt >= NOTICE_MS) waitingNotice(); }, 1000);
            if (remote()) fetch(base(), { mode: "no-cors", cache: "no-store" }).catch(() => {}); // acorda o Render
            attempt();
        }

        function attempt() {
            if (closed) return;
            let sock;
            try { sock = new WebSocket(url(name)); } catch { retry(); return; }
            ws = sock;
            let opened = false;
            const slow = setTimeout(() => { if (!opened && ws === sock) { try { sock.close(); } catch { /* já fechado */ } } }, ATTEMPT_MS);
            sock.onopen = () => {
                if (ws !== sock) return;
                opened = true;
                clearTimeout(slow);
                clearInterval(tick); tick = 0;
                hideBar(api);
                sock.send(JSON.stringify(stamp(pending)));
                clearInterval(ping);
                ping = setInterval(() => { if (sock.readyState === 1) sock.send('{"type":"ping"}'); }, PING_MS);
                try { h.onOpen?.(); } catch { /* ignora */ }
            };
            let first = true;
            sock.onmessage = (e) => {
                if (ws !== sock) return;
                let msg;
                try { msg = JSON.parse(e.data); } catch { return; }
                if (first && rejoining && msg.type === "error") {
                    // A sala não existe mais (servidor reiniciou) ou o lugar foi ocupado.
                    giveUp(`Não deu para voltar à partida: ${msg.message}`);
                    return;
                }
                first = false;
                if (msg.type === "welcome") welcomed = true;
                h.onMessage(msg);
            };
            sock.onclose = () => {
                if (ws !== sock) return;
                clearTimeout(slow);
                clearInterval(ping); ping = 0;
                ws = null;
                if (closed) return;
                if (opened) {
                    // Caiu depois de conectado: volta para a sala, se o jogo quiser.
                    const back = welcomed ? h.rejoin?.() : null;
                    if (back) { begin(back, true); return; }
                    if (!welcomed) { retry(); return; }
                    giveUp("A conexão com o servidor caiu.");
                    return;
                }
                retry();
            };
        }

        function retry() {
            if (closed) return;
            if (Date.now() >= deadline) { failed(); return; }
            clearTimeout(timer);
            timer = setTimeout(attempt, RETRY_MS);
        }

        // Esgotou o tempo: deixa o jogador tentar de novo ou desistir.
        function failed() {
            clearTimers();
            status(rejoining ? "Sem conexão com o servidor." : "Não foi possível conectar ao servidor online.");
            showBar(api, {
                text: rejoining ? "Sem conexão com a partida." : "Não foi possível conectar ao servidor online.",
                sub: "Verifique a internet e tente de novo.",
                buttons: [
                    ["↻ Tentar de novo", () => begin(pending, rejoining)],
                    ["✕", () => giveUp(rejoining ? "A conexão caiu." : "Não foi possível conectar ao servidor online."), "dob-x"],
                ],
            });
        }

        function giveUp(message) {
            if (closed) return;
            closed = true;
            clearTimers();
            hideBar(api);
            const sock = ws; ws = null;
            if (sock) try { sock.close(); } catch { /* já fechado */ }
            h.onDown?.(message);
        }

        const api = {
            send(obj) { if (ws?.readyState === 1) ws.send(JSON.stringify(obj)); },
            /** Fecha sem avisar o jogo (ex.: o jogador saiu da sala). */
            close() {
                closed = true;
                clearTimers();
                hideBar(api);
                const sock = ws; ws = null;
                if (sock) try { sock.close(); } catch { /* já fechado */ }
            },
            get open() { return ws?.readyState === 1; },
        };
        queueMicrotask(() => { if (!closed) begin(hello, false); }); // depois de o jogo guardar a conexão
        return api;
    }

    window.DinoOnline = {
        /** Há um servidor online para conectar? (falso no GitHub Pages sem SERVER). */
        available: () => !!SERVER || !staticHost(),
        /** Endereço WebSocket do jogo, ex.: url("xadrez-ws"). */
        url,
        connect,
        /** Mensagem para quando não há servidor. */
        missing: "O online precisa do servidor do DinoGames: rode \"npm start\" ou configure o endereço do servidor em assets/online.js.",
    };
})();
