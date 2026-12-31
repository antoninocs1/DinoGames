// Desafio dos Triângulos (Triangulos/engine.js): todas as figuras têm solução com as peças dadas.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "Triangulos/engine.js"), "utf8"), { window });
const E = window.TriEngine;
const chaves = (casas) => [...casas].map(E.key).sort();
const ligada = (casas) => {
    const falta = new Set(chaves(casas)), pilha = [casas[0]];
    falta.delete(E.key(casas[0]));
    while (pilha.length) for (const n of E.neighbors(pilha.pop())) if (falta.delete(E.key(n))) pilha.push(n);
    return falta.size === 0;
};

test("triângulos: girar seis vezes volta ao começo e não muda o tamanho", () => {
    const peca = E.normalize([{ q: 0, r: 0, d: 0 }, { q: 0, r: 0, d: 1 }, { q: 1, r: 0, d: 0 }, { q: 0, r: 1, d: 0 }]);
    for (let n = 1; n < 6; n++) assert.ok(ligada(E.rotate(peca, n)), `giro ${n}`);
    let p = peca;
    for (let n = 0; n < 6; n++) p = E.rotate(p, 1);
    assert.deepEqual(chaves(p), chaves(peca));
});

test("triângulos: cada figura é uma só e as peças a preenchem sem sobra nem sobreposição", () => {
    E.FIGURES.forEach((f, i) => {
        assert.ok(ligada(f.cells), `${f.name} está partida`);
        assert.equal(new Set(chaves(f.cells)).size, f.cells.length, f.name);
        for (const [nome, nivel] of Object.entries(E.LEVELS)) for (const semente of [0, 1, 2]) {
            const { pieces } = E.build(i, nome, semente), onde = `${f.name} ${nome} ${semente}`;
            const cobertas = [...pieces].flatMap((p) => [...E.move(E.rotate(p.cells, p.home.rot), p.home.q, p.home.r)]);
            assert.deepEqual(chaves(cobertas), chaves(f.cells), onde);
            pieces.forEach((p) => {
                assert.ok(ligada(p.cells), `${onde}: peça partida`);
                assert.ok(p.cells.length >= nivel.min && p.cells.length <= nivel.max, onde);
            });
        }
    });
});

test("triângulos: o solucionador da dica acha solução e percebe quando não há", () => {
    for (const i of [0, 5, 11]) {
        const { cells, pieces, turn } = E.build(i, "normal", 0);
        const achada = E.solve(cells, pieces.map((p) => p.cells), turn);
        assert.ok(achada, E.FIGURES[i].name);
        const cobertas = [...achada].flatMap((s) => [...E.move(E.rotate(pieces[s.i].cells, s.rot), s.q, s.r)]);
        assert.deepEqual(chaves(cobertas), chaves(cells));
        assert.equal(E.solve(cells.slice(1), pieces.map((p) => p.cells), turn), null);
    }
});
