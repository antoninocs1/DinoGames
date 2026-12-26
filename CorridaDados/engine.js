/* =====================================================================
   Corrida dos Dados — regras e computador (sem tela e sem som)
   ---------------------------------------------------------------------
   A pista tem 24 casas por volta (a casa 0 é a largada/chegada). A posição
   de cada carro é o total de casas andadas: volta = pos / 24, casa = pos % 24.
   Casas especiais só valem onde os dados pararam: depois de avançar ou voltar
   por causa de uma casa, a casa nova não faz nada (não há corrente sem fim).
   ===================================================================== */
(() => {
    "use strict";

    const CELLS = 24;
    const NITROS = 2;       // nitros de cada carro por corrida
    const MAX_EXTRAS = 2;   // jogadas extras seguidas

    const LAYOUTS = {
        classica: { 3: "turbo", 6: "oleo", 9: "box", 12: "estrela", 15: "bandeira", 18: "turbo", 21: "oleo" },
        cheia: {
            2: "turbo", 4: "oleo", 6: "surpresa", 8: "box", 10: "turbo", 11: "oleo", 13: "estrela",
            15: "bandeira", 17: "surpresa", 19: "oleo", 20: "turbo", 22: "box",
        },
    };
    const RANDOM_TYPES = ["bandeira", "turbo", "turbo", "oleo", "oleo", "box", "estrela", "surpresa"];
    const SURPRISES = ["turbo", "oleo", "box", "estrela"];

    /** Casas da volta: lista de 24 com o tipo da casa especial (ou null). */
    const makeCells = (kind, rnd = Math.random) => {
        const cells = new Array(CELLS).fill(null);
        if (LAYOUTS[kind]) {
            for (const [i, type] of Object.entries(LAYOUTS[kind])) cells[i] = type;
            return cells;
        }
        if (kind !== "sorteada") return cells; // "nenhuma"
        // Sorteada: nunca duas especiais vizinhas; a bandeira não fica no fim da volta.
        for (const type of RANDOM_TYPES) {
            const free = [];
            for (let i = 2; i <= (type === "bandeira" ? 16 : CELLS - 1); i++) {
                if (!cells[i] && !cells[i - 1] && !cells[i + 1]) free.push(i);
            }
            if (free.length) cells[free[Math.floor(rnd() * free.length)]] = type;
        }
        return cells;
    };

    const createRace = ({ cars = 4, laps = 3, dice = 2, cells = makeCells("classica"), nitro = true, first = 0 } = {}) => ({
        cars, laps, dice, cells,
        goal: laps * CELLS,
        pos: new Array(cars).fill(0),
        skip: new Array(cars).fill(0),          // vezes que o carro ainda fica parado no box
        nitro: new Array(cars).fill(nitro ? NITROS : 0),
        rolls: new Array(cars).fill(0),
        turn: first,
        extras: 0,
        winner: -1,
    });

    const isOver = (race) => race.winner >= 0;
    const lapOf = (race, pos) => Math.min(race.laps, Math.floor(pos / CELLS) + 1);

    /** Lugar de cada carro (1 = líder; empatados dividem o lugar). */
    const places = (pos) => pos.map((p) => 1 + pos.filter((q) => q > p).length);

    const d6 = (rnd) => 1 + Math.floor(rnd() * 6);

    /** Joga os dados do carro da vez. O nitro põe um dado a mais. */
    const roll = (race, useNitro = false, rnd = Math.random) => {
        const values = Array.from({ length: race.dice }, () => d6(rnd));
        let nitro = 0;
        if (useNitro && race.nitro[race.turn] > 0) {
            race.nitro[race.turn]--;
            nitro = d6(rnd);
        }
        race.rolls[race.turn]++;
        return {
            values, nitro,
            total: values.reduce((a, b) => a + b, 0) + nitro,
            // Joga de novo: dois dados iguais, ou 6 quando se joga com um dado só.
            again: race.dice === 2 ? values[0] === values[1] : values[0] === 6,
        };
    };

    /** Anda com o carro da vez, aplica a casa e passa a vez. Devolve o que aconteceu, em ordem. */
    const resolve = (race, rolled, rnd = Math.random) => {
        const car = race.turn;
        const events = [];
        const go = (type, to) => {
            const from = race.pos[car];
            race.pos[car] = Math.min(race.goal, to);
            events.push({ type, car, from, to: race.pos[car] });
        };
        const won = () => {
            if (race.pos[car] < race.goal) return false;
            race.winner = car;
            events.push({ type: "vitoria", car });
            return true;
        };

        go("andar", race.pos[car] + rolled.total);
        if (won()) return events;

        let again = rolled.again;
        let parked = false;
        let type = race.cells[race.pos[car] % CELLS];
        if (type === "surpresa") {
            type = SURPRISES[Math.floor(rnd() * SURPRISES.length)];
            events.push({ type: "surpresa", car, result: type });
        }
        if (type === "turbo") go("turbo", race.pos[car] + 2);
        else if (type === "oleo") go("oleo", Math.max(0, race.pos[car] - 2));
        else if (type === "bandeira") go("bandeira", race.pos[car] - race.pos[car] % CELLS);
        else if (type === "box") { race.skip[car] = 1; parked = true; events.push({ type: "box", car }); }
        else if (type === "estrela") { again = true; events.push({ type: "estrela", car }); }
        if (won()) return events;

        if (again && !parked && race.extras < MAX_EXTRAS) {
            race.extras++;
            events.push({ type: "de-novo", car, dice: rolled.again });
            return events;
        }
        race.extras = 0;
        for (;;) {
            race.turn = (race.turn + 1) % race.cars;
            if (!race.skip[race.turn]) break;
            race.skip[race.turn]--;
            events.push({ type: "parado", car: race.turn });
        }
        return events;
    };

    // -----------------------------------------------------------------
    // Computador: usa o nitro quando o dado a mais ajuda de verdade
    // -----------------------------------------------------------------
    /** Chance de cada soma com n dados: [soma] = chance. */
    const chances = (n) => {
        let dist = [1];
        for (let k = 0; k < n; k++) {
            const next = new Array(dist.length + 6).fill(0);
            dist.forEach((p, sum) => { for (let f = 1; f <= 6; f++) next[sum + f] += p / 6; });
            dist = next;
        }
        return dist;
    };

    /** Avanço médio (contando as casas especiais) e chance de vencer já, com n dados. */
    const outlook = (race, n) => {
        const pos = race.pos[race.turn];
        const mean = race.dice * 3.5;
        let gain = 0, win = 0;
        chances(n).forEach((p, sum) => {
            if (!p) return;
            const cell = race.cells[(pos + sum) % CELLS];
            const extra = pos + sum >= race.goal ? 0
                : { turbo: 2, oleo: -2, box: -mean, estrela: mean, bandeira: -((pos + sum) % CELLS) }[cell] || 0;
            gain += p * (sum + extra);
            if (pos + sum + (cell === "turbo" ? 2 : 0) >= race.goal) win += p;
        });
        return { gain, win };
    };

    const cpuUsesNitro = (race) => {
        if (!race.nitro[race.turn]) return false;
        const plain = outlook(race, race.dice);
        const boosted = outlook(race, race.dice + 1);
        if (plain.win > 0.9) return false;
        if (boosted.win - plain.win > 0.25) return true;
        const extra = boosted.gain - plain.gain;
        const last = race.goal - race.pos[race.turn] <= CELLS;
        return extra > (last ? 3 : 4.8);
    };

    const api = { CELLS, NITROS, makeCells, createRace, isOver, lapOf, places, roll, resolve, cpuUsesNitro };
    if (typeof module === "object" && module.exports) module.exports = api;
    else window.CorridaEngine = api;
})();
