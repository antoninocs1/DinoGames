// Confere o dicionário de acordes de violão (hub/acordes-violao.js): as notas tocadas de
// cada diagrama formam o acorde do nome, o baixo é a fundamental (ou a nota depois da
// barra) e os dedos batem com as cordas. Uso: node scripts/check-acordes.js
"use strict";
const path = require("path");
global.window = {};
require(path.join(__dirname, "..", "hub", "acordes-violao.js"));

const OPEN = [40, 45, 50, 55, 59, 64];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SUFFIX = {
    "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], "º": [0, 3, 6, 9],
    "m7(b5)": [0, 3, 6, 10], sus4: [0, 5, 7], 9: [0, 2, 4, 7],
};
const note = (s) => (PC[s[0]] + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0) + 12) % 12;
let errors = 0;
for (const group of window.DINO_ACORDES) {
    for (const [name, casas, dedos] of group.acordes) {
        const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(name);
        const root = note(m[1]);
        const want = new Set(SUFFIX[m[2]].map((i) => (root + i) % 12));
        const frets = casas.split(",");
        const bad = (msg) => { errors++; console.log(`✗ ${name} (${casas}): ${msg}`); };
        if (frets.length !== 6 || dedos.length !== 6) { bad("precisa de 6 cordas"); continue; }
        const played = frets.map((c, i) => (c === "x" ? null : OPEN[i] + Number(c)));
        const pcs = new Set(played.filter((n) => n != null).map((n) => n % 12));
        [...pcs].filter((p) => !want.has(p)).forEach((p) => bad(`nota fora do acorde (${p})`));
        [...want].filter((p) => !pcs.has(p) && p !== (root + 7) % 12).forEach((p) => bad(`falta a nota ${p}`));
        const bass = played.find((n) => n != null) % 12;
        const wantBass = m[3] ? note(m[3]) : root;
        if (bass !== wantBass) bad(`baixo ${bass}, devia ser ${wantBass}`);
        frets.forEach((c, i) => {
            const d = dedos[i];
            if (c === "x" && d !== "x") bad(`corda ${6 - i}: x sem x nos dedos`);
            if (c === "0" && d !== "-") bad(`corda ${6 - i}: solta com dedo`);
            if (/^[1-9]\d*$/.test(c) && !/[1-4P]/.test(d)) bad(`corda ${6 - i}: casa sem dedo`);
        });
    }
}
console.log(errors ? `${errors} problema(s)` : "Todos os acordes conferem.");
process.exit(errors ? 1 : 0);
