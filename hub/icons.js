// Ícones SVG embutidos (estilo Lucide) usados no hub.
(() => {
    const svg = (body, { fill = "none" } = {}) =>
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill}" stroke="${fill === "none" ? "currentColor" : "none"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

    window.DINO_ICONS = {
        // Ícones dos jogos
        tetris: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2.5" y="4" width="6" height="6" rx="1.2"/><rect x="9" y="4" width="6" height="6" rx="1.2"/><rect x="15.5" y="4" width="6" height="6" rx="1.2"/><rect x="9" y="10.5" width="6" height="6" rx="1.2"/><rect x="2.5" y="14" width="6" height="6" rx="1.2" opacity=".55"/><rect x="15.5" y="14" width="6" height="6" rx="1.2" opacity=".55"/></svg>',
        invader: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.5 -2 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="0" width="1.02" height="1.02"/><rect x="8" y="0" width="1.02" height="1.02"/><rect x="3" y="1" width="1.02" height="1.02"/><rect x="7" y="1" width="1.02" height="1.02"/><rect x="2" y="2" width="1.02" height="1.02"/><rect x="3" y="2" width="1.02" height="1.02"/><rect x="4" y="2" width="1.02" height="1.02"/><rect x="5" y="2" width="1.02" height="1.02"/><rect x="6" y="2" width="1.02" height="1.02"/><rect x="7" y="2" width="1.02" height="1.02"/><rect x="8" y="2" width="1.02" height="1.02"/><rect x="1" y="3" width="1.02" height="1.02"/><rect x="2" y="3" width="1.02" height="1.02"/><rect x="4" y="3" width="1.02" height="1.02"/><rect x="5" y="3" width="1.02" height="1.02"/><rect x="6" y="3" width="1.02" height="1.02"/><rect x="8" y="3" width="1.02" height="1.02"/><rect x="9" y="3" width="1.02" height="1.02"/><rect x="0" y="4" width="1.02" height="1.02"/><rect x="1" y="4" width="1.02" height="1.02"/><rect x="2" y="4" width="1.02" height="1.02"/><rect x="3" y="4" width="1.02" height="1.02"/><rect x="4" y="4" width="1.02" height="1.02"/><rect x="5" y="4" width="1.02" height="1.02"/><rect x="6" y="4" width="1.02" height="1.02"/><rect x="7" y="4" width="1.02" height="1.02"/><rect x="8" y="4" width="1.02" height="1.02"/><rect x="9" y="4" width="1.02" height="1.02"/><rect x="10" y="4" width="1.02" height="1.02"/><rect x="0" y="5" width="1.02" height="1.02"/><rect x="2" y="5" width="1.02" height="1.02"/><rect x="3" y="5" width="1.02" height="1.02"/><rect x="4" y="5" width="1.02" height="1.02"/><rect x="5" y="5" width="1.02" height="1.02"/><rect x="6" y="5" width="1.02" height="1.02"/><rect x="7" y="5" width="1.02" height="1.02"/><rect x="8" y="5" width="1.02" height="1.02"/><rect x="10" y="5" width="1.02" height="1.02"/><rect x="0" y="6" width="1.02" height="1.02"/><rect x="2" y="6" width="1.02" height="1.02"/><rect x="8" y="6" width="1.02" height="1.02"/><rect x="10" y="6" width="1.02" height="1.02"/><rect x="3" y="7" width="1.02" height="1.02"/><rect x="4" y="7" width="1.02" height="1.02"/><rect x="6" y="7" width="1.02" height="1.02"/><rect x="7" y="7" width="1.02" height="1.02"/></svg>',

        ship: svg('<path d="M12 10.189V14"/><path d="M12 2v3"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-8.188-3.639a2 2 0 0 0-1.624 0L3 14a11.6 11.6 0 0 0 2.81 7.76"/><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>'),
        maze: svg('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v8h4"/><path d="M15 7h-4"/><path d="M17 11v6h-6"/><path d="M7 15v6"/><path d="M11 11v2"/>'),
        checkers: svg('<circle cx="12" cy="13" r="8"/><circle cx="12" cy="13" r="4.5"/><path d="M8.5 7.5 9.5 4l2.5 2 2.5-2 1 3.5"/>'),
        car: svg('<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>'),

        domino: svg('<rect width="10" height="18" x="3" y="3" rx="2" transform="rotate(-12 8 12)"/><path d="M4.4 12.9 12 11.3"/><circle cx="7.4" cy="8" r=".9" fill="currentColor"/><circle cx="9.6" cy="15.6" r=".9" fill="currentColor"/><path d="M15 6.5h4a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2"/><circle cx="17" cy="10" r=".9" fill="currentColor"/>'),
        brain: svg('<rect x="3" y="5" width="8" height="11" rx="1.6"/><rect x="13" y="8" width="8" height="11" rx="1.6"/><path d="M7 9.2v3.6M5.2 11h3.6"/><circle cx="17" cy="13.5" r="1.6"/>'),
        letters: svg('<rect x="2.5" y="7" width="5.5" height="10" rx="1.2"/><rect x="9.25" y="7" width="5.5" height="10" rx="1.2"/><rect x="16" y="7" width="5.5" height="10" rx="1.2"/><path d="M4 14l1.25-4 1.25 4M10.8 10h2.4l-2.4 4h2.4"/>'),
        chess: svg('<path d="M12 3v3M10.5 4.5h3"/><path d="M12 7.5a2 2 0 0 0-1.2 3.6C8.4 11.5 6 13 6 15.8c0 1.6 1 2.8 2 3.7h8c1-.9 2-2.1 2-3.7 0-2.8-2.4-4.3-4.8-4.7A2 2 0 0 0 12 7.5z"/><path d="M6 21h12"/>'),
        cards: svg('<rect width="11" height="15" x="2.5" y="5" rx="1.6" transform="rotate(-12 8 12.5)"/><rect width="11" height="15" x="10.5" y="4" rx="1.6"/><path d="M16 9.2c-.8-1-2.4-.5-2.1.9.2 1 2.1 2.4 2.1 2.4s1.9-1.4 2.1-2.4c.3-1.4-1.3-1.9-2.1-.9z" fill="currentColor"/>'),
        poker: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>'),
        simon: svg('<circle cx="12" cy="12" r="10"/><path d="M12 2v6"/><path d="M12 16v6"/><path d="M2 12h6"/><path d="M16 12h6"/><circle cx="12" cy="12" r="3"/>'),
        dotsboxes: svg('<path d="M4 4h8v8H4z"/><path d="M12 4h8"/><path d="M20 12v8"/><circle cx="4" cy="20" r=".6" fill="currentColor"/><circle cx="12" cy="20" r=".6" fill="currentColor"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>'),
        chomp: svg('<path d="M20 7.5A9 9 0 1 0 20 16.5L12 12Z"/><path d="M7 5.5 8 3l1.6 2.2"/><circle cx="10" cy="8" r=".9" fill="currentColor"/><circle cx="21" cy="12" r=".6" fill="currentColor"/>'),
        snake: svg('<path d="M3 20c2.6 0 3.6-1.6 6-1.6s3.4 1.6 6 1.6 4.2-1.5 4.2-3.5-1.8-3.3-4.2-3.3H9.2C7 13.2 5.4 11.8 5.4 9.8s1.6-3.3 3.8-3.3H11" stroke-width="2.8"/><path d="M10.8 6.5a3.8 2.7 0 1 0 7.6 0a3.8 2.7 0 1 0-7.6 0ZM15.8 4.75a.85.85 0 1 0 0 1.7a.85.85 0 1 0 0-1.7Z" fill="currentColor" fill-rule="evenodd" stroke="none"/><path d="M18.3 6.5h2.4m0 0 1.1-1.1m-1.1 1.1 1.1 1.1" stroke-width="1.3"/>'),
        hockey: svg('<ellipse cx="12" cy="16" rx="8" ry="3"/><path d="M4 16v1.5c0 1.7 3.6 3 8 3s8-1.3 8-3V16"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="7" cy="7" r=".8" fill="currentColor"/><circle cx="17" cy="7" r=".8" fill="currentColor"/>'),
        mine: svg('<circle cx="12" cy="13" r="7"/><path d="M12 2v3"/><path d="M12 21v1"/><path d="M3 13H2"/><path d="M22 13h-1"/><path d="m5.6 6.6-1.4-1.4"/><path d="m19.8 5.2-1.4 1.4"/><circle cx="9.5" cy="10.5" r="1.2" fill="currentColor"/>'),
        balloon: svg('<path d="M9 15c-3.3 0-6-3.6-6-7a6 6 0 0 1 12 0c0 3.4-2.7 7-6 7z"/><path d="m9 15-1 1.8h2z"/><path d="M9 16.8c0 2-1.5 2.7-.5 5.2"/><path d="M6 7.5A3 3 0 0 1 8.2 5"/><circle cx="18" cy="16" r="3.6"/>'),
        triangles: svg('<path d="M12 3 2.5 20h19z"/><path d="M7.25 11.5h9.5L12 20z"/>'),
        pingo: svg('<path d="M12 2s-2.6 2.9-2.6 4.8a2.6 2.6 0 0 0 5.2 0C14.6 4.9 12 2 12 2z"/><path d="M4 12h16l-1.8 8.3a1.5 1.5 0 0 1-1.5 1.2H7.3a1.5 1.5 0 0 1-1.5-1.2z"/><path d="M4 12c1-1.2 4.2-1.8 8-1.8s7 .6 8 1.8"/>'),
        dicerace: svg('<rect x="2.5" y="9" width="12.5" height="12.5" rx="2.6"/><circle cx="6" cy="12.5" r=".9" fill="currentColor"/><circle cx="8.75" cy="15.25" r=".9" fill="currentColor"/><circle cx="11.5" cy="18" r=".9" fill="currentColor"/><path d="M13 6V2.5h8.5V9H18M17.25 2.5V9M15 5.75h6.5"/>'),
        cannon: svg('<path d="m9.5 13.5 9.8-6.6a1.5 1.5 0 0 1 2 .4l.3.5a1.5 1.5 0 0 1-.4 2l-9.6 6.4"/><circle cx="8" cy="17" r="4"/><circle cx="8" cy="17" r="1" fill="currentColor"/><path d="M2 21h20"/>'),
        pcf: svg('<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>'),
        external: svg('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
        eye: svg('<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>'),
        download: svg('<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'),
        sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'),
        moon: svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'),
        flashlight: svg('<path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z"/><line x1="6" x2="18" y1="6" y2="6"/><line x1="12" x2="12" y1="12" y2="12"/>'),
        refresh: svg('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>'),
        home: svg('<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>'),
        music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
        arrow: svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
        info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
        heart: svg('<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'),
        globe: svg('<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>'),
        mail: svg('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'),
        copy: svg('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'),
        github: svg('<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>'),
        instagram: svg('<path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5zm8.93 1.35a1.07 1.07 0 1 1 0 2.14 1.07 1.07 0 0 1 0-2.14zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8z"/>', { fill: "currentColor" }),
    };

    // Dinossauro do DinoGames com o contorno controlado por CSS (--dino-line),
    // para se adaptar ao tema claro/escuro. Mesmo desenho de assets/dino.svg.
    window.DINO_LOGO = `<svg class="dino-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" aria-hidden="true">
  <g class="dino-line" stroke-width="44" stroke-linejoin="round" stroke-linecap="round">
    <g fill="#F5B021">
      <path d="M160 840 Q65 840 68 755 Q135 735 235 760 Z"/>
      <path d="M248 712 Q148 702 150 605 Q222 585 305 615 Z"/>
      <path d="M308 572 Q212 552 222 450 Q292 430 355 460 Z"/>
      <path d="M358 408 Q268 372 284 265 Q352 245 415 290 Z"/>
      <path d="M440 210 Q425 120 470 62 Q545 78 580 148 Z"/>
      <path d="M628 140 Q668 58 732 34 Q795 80 798 172 Z"/>
    </g>
    <path fill="#34CCA3" d="M40 880 C120 850 220 790 280 640 C330 520 350 380 400 280 C450 170 560 120 690 125 C830 130 930 220 935 330 C940 420 870 470 790 468 L745 490 C770 570 790 650 800 745 C825 695 880 685 930 712 C975 740 985 860 950 920 C920 955 820 950 700 948 L120 935 C60 932 20 912 40 880 Z"/>
    <g fill="none">
      <path d="M738 440 Q770 478 835 462"/>
      <path d="M600 510 C660 560 705 610 668 652 C628 690 565 655 515 600"/>
      <path d="M700 762 L800 762"/>
    </g>
  </g>
  <circle cx="655" cy="255" r="32" fill="#0B0B24"/>
</svg>`;
})();
