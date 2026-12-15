/* =====================================================================
   Xadrez — desenho das peças (SVG próprio do DinoGames, 45×45)
   ===================================================================== */
(() => {
    "use strict";
    // Silhuetas (o contorno usa a cor da peça; os detalhes, a cor contrária).
    const BASE = '<path d="M10.5 35.5h24a1.6 1.6 0 0 1 1.6 1.6v1.8a1 1 0 0 1-1 1h-25.2a1 1 0 0 1-1-1v-1.8a1.6 1.6 0 0 1 1.6-1.6z"/>';
    const SHAPES = {
        p: `<path d="M22.5 9.5a4.2 4.2 0 0 0-3.3 6.8 6.2 6.2 0 0 0-2.9 5.3 6.2 6.2 0 0 0 2.3 4.8c-3.6 1.6-7 5.2-7.4 9.1h22.6c-.4-3.9-3.8-7.5-7.4-9.1a6.2 6.2 0 0 0 2.3-4.8 6.2 6.2 0 0 0-2.9-5.3 4.2 4.2 0 0 0-3.3-6.8z"/>${BASE}`,
        r: `<path d="M12 9.5h4.4v3.6h3.7V9.5h4.8v3.6h3.7V9.5H33v6.6l-3 2.6H15l-3-2.6z"/><path d="M15.4 18.7h14.2l1.4 13.6H14z"/><path d="M12.6 32.3h19.8l1.4 3.2H11.2z"/>${BASE}`,
        n: `<path d="M24.4 8.6 22.8 5.4l-2.3 3.8c-5.8 1.6-9.7 6.6-10.4 12.3l-2.6 4.6 2.3 3 4.2-1.6 3.9-1.6c.9 2.7-.9 5.6-4.3 8.5h20.7c.4-9.3-1-15.3-3.4-20-1.6-3.2-3.8-5.5-6.5-5.8z"/>${BASE}`,
        b: `<circle cx="22.5" cy="8.6" r="2.6"/><path d="M22.5 11.4c-5.2 3.6-7.9 8.1-7.9 12.3 0 3.1 2 5.3 4.3 6.4h7.2c2.3-1.1 4.3-3.3 4.3-6.4 0-4.2-2.7-8.7-7.9-12.3z"/><path d="M16.8 30.1h11.4l1.2 2.9H15.6z"/><path d="M11.2 35.5c3.9-1.6 7.6-1.4 11.3-3.2 3.7 1.8 7.4 1.6 11.3 3.2"/>${BASE}`,
        q: `<circle cx="9.5" cy="14" r="2.4"/><circle cx="16" cy="10.6" r="2.4"/><circle cx="22.5" cy="9.4" r="2.4"/><circle cx="29" cy="10.6" r="2.4"/><circle cx="35.5" cy="14" r="2.4"/><path d="M10.2 15.6 13.5 30.5h18l3.3-14.9-6 7.7-.6-11.2-5.7 10.3-5.7-10.3-.6 11.2z"/><path d="M13.2 30.5h18.6l1.2 5H12z"/>${BASE}`,
        k: `<path d="M21.2 4.2h2.6v2.6h2.6v2.6h-2.6v3.2h-2.6V9.4h-2.6V6.8h2.6z"/><path d="M22.5 13.2c-2.1 0-3.7 1.6-3.7 3.7 0 1.3.6 2.4 1.5 3.1-4.6-.5-9.9 1.9-9.9 7.2 0 3.1 2 5.4 4.1 7h16c2.1-1.6 4.1-3.9 4.1-7 0-5.3-5.3-7.7-9.9-7.2.9-.7 1.5-1.8 1.5-3.1 0-2.1-1.6-3.7-3.7-3.7z"/>${BASE}`,
    };
    // Detalhes (linhas finas) para dar volume.
    const DETAIL = {
        p: '<path d="M17 25.8h11"/>',
        r: '<path d="M15 18.7h15M14 32.3h17"/>',
        n: '<circle cx="16.3" cy="16.4" r="1.3" class="dot"/><path d="M10.6 24.4l1.6-.4M24.3 8.6c2.9 4.4 4.4 9.6 4.6 16.6"/>',
        b: '<path d="M20.4 17.3l5 5M22.5 14.4v0M17 30.1h11"/>',
        q: '<path d="M13.6 30.5h17.8"/>',
        k: '<path d="M14.7 30.4h15.6M22.5 20v7"/>',
    };
    // Peças 3D (opção "Peças"): degradês compartilhados por todas as peças da página.
    // Corpo torneado (claro no meio, escuro nas bordas), brilho no alto e sombra embaixo.
    const DEFS = `<svg class="pc-defs" width="0" height="0" aria-hidden="true" focusable="false"
        style="position:absolute;width:0;height:0;overflow:hidden"><defs>
        <linearGradient id="pc3d-w" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#b98d52"/><stop offset=".28" stop-color="#fff7e2"/>
            <stop offset=".5" stop-color="#f4dfb0"/><stop offset="1" stop-color="#9c7440"/></linearGradient>
        <linearGradient id="pc3d-b" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#121318"/><stop offset=".28" stop-color="#666e7e"/>
            <stop offset=".5" stop-color="#3a404c"/><stop offset="1" stop-color="#0a0b0e"/></linearGradient>
        <radialGradient id="pc3d-shine" cx=".34" cy=".22" r=".62">
            <stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".38" stop-color="#fff" stop-opacity=".16"/>
            <stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <linearGradient id="pc3d-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
    </defs></svg>`;
    let defsReady = false;
    const ensureDefs = () => {
        if (defsReady || !document.body) return;
        document.body.insertAdjacentHTML("afterbegin", DEFS);
        defsReady = true;
    };
    const svgFor = (piece) => {
        ensureDefs();
        const t = piece.toLowerCase();
        const white = piece !== t;
        return `<svg viewBox="0 0 45 45" class="pc-svg ${white ? "w" : "b"}" aria-hidden="true">
            <g class="body">${SHAPES[t]}</g><g class="shade">${SHAPES[t]}</g><g class="shine">${SHAPES[t]}</g>` +
            `<g class="detail">${DETAIL[t]}</g></svg>`;
    };
    const NAMES = { p: "peão", n: "cavalo", b: "bispo", r: "torre", q: "dama", k: "rei" };
    window.XadrezPieces = { svgFor, NAMES };
})();
