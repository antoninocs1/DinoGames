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
   ======================================================== */
(() => {
    "use strict";
    const SERVER = "";

    const staticHost = () => location.protocol === "file:" || /(^|\.)github\.io$|\.vercel\.app$|\.netlify\.app$|\.pages\.dev$/.test(location.hostname);
    // O server.js atende o WebSocket em qualquer pasta que termine no nome do jogo (ex.: /Xadrez/xadrez-ws).
    const base = () => (SERVER ? `${SERVER.replace(/\/+$/, "")}/` : `${location.origin}${location.pathname.replace(/[^/]*$/, "")}`);

    window.DinoOnline = {
        /** Há um servidor online para conectar? (falso no GitHub Pages sem SERVER). */
        available: () => !!SERVER || !staticHost(),
        /** Endereço WebSocket do jogo, ex.: url("xadrez-ws"). */
        url: (name) => `${base().replace(/^http/, "ws")}${name}`,
        /** Mensagem para quando não há servidor. */
        missing: "O online precisa do servidor do DinoGames: rode \"npm start\" ou configure o endereço do servidor em assets/online.js.",
    };
})();
