/* =====================================================================
   Siga o Dino — "Executar música (notas)": leitura do código de notas
   ---------------------------------------------------------------------
   Formato (do material "Teoria Musical"):
     E[n1/4];          nota Mi, semínima
     4C[n1];           Dó central (oitava 4, como no piano), semibreve
     5C[n1/2];         Dó de cima (oitava 5); 3G[n1/4] = Sol abaixo do Dó central
     F#[n1/8];  Bb[n1/2];   sustenido (# ou ♯) e bemol (b ou ♭)
     Dó[n1/4]; Sol[n1/2];   também com os nomes em português
     [p1/4]; p[1/4];   pausa (aqui de semínima)
     [s1/4];           espera em silêncio, sem desenhar a pausa (a 2ª voz esperando)
     C[n1], E[n1], G[n1];   separadas por vírgula = acorde (tocam juntas)
     E[n1/4.];         ponto de aumento (vale 1 vez e meia)
     E[n1/4]@3;        dedilhado: o dedo (1 = polegar … 5 = mindinho), desenhado na pauta
     E[n1/4..];        ponto duplo (vale 1 vez e três quartos)
     F[n1/2.]~ F[n1/4];   ligadura (~ depois da nota ou do acorde): a nota seguinte de
                       mesma altura não é tocada de novo, só continua soando
                       (serve para a nota passar da barra de compasso)
     {3 C[n1/8]; D[n1/8]; E[n1/8];}   quiáltera: 3 notas no tempo de 2 (tercina)
     {2 C[n1/8]; D[n1/8];}            duína: 2 colcheias no tempo de 3
     {5:4 …}           n:m = n notas no tempo de m da mesma figura
   Separadas por ponto e vírgula (ou em linhas diferentes) = uma depois da outra.
   Oitava (o número na frente da letra, como no piano): 4 = do Dó central (4C) ao Si
   (4B); 5 = a de cima; 3, 2, 1 = mais graves (mão esquerda, clave de Fá); 6, 7 = mais
   agudas. Sem número vale 4. O número fica na frente (4C, não C4) para não se misturar
   com a figura e os acordes: 4C[n1/4], 4E[n1/4], 4G[n1/4];
   Textos da numeração antiga (Dó central = C ou 1C) viram a nova com migrateOctaves.
   Figuras: [n2] breve, [n1] semibreve, [n1/2] mínima, [n1/4] semínima,
   [n1/8] colcheia, [n1/16] semicolcheia, [n1/32] fusa, [n1/64] semifusa,
   [n1/128] quartifusa.
   Fórmula de compasso: "Compasso: x1/x2" (com dois-pontos), ex. 4/4, 3/4, 2/2, 6/8.
     x1 = quantos tempos cabem no compasso; x2 = a figura que vale um tempo
     (1 semibreve, 2 mínima, 4 semínima, 8 colcheia, 16 semicolcheia).
     Cada compasso aceita x1/x2 de semibreve: 4/4 = 1 semibreve, 3/4 = mínima pontuada,
     2/2 = 1 semibreve, 6/8 = mínima pontuada. "Compasso: C" = 4/4 (tempo comum) e
     "Compasso: ¢" = 2/2 (tempo cortado, alla breve) — aparecem com o símbolo.
     Com a fórmula, as barras de compasso saem da duração das notas (as linhas do
     texto só organizam a leitura) e a nota que não cabe no que sobra do compasso
     fica marcada no pentagrama e gera um aviso.
     Troca de compasso: outra linha "Compasso: 3/4" no meio do texto vale do compasso
     seguinte em diante (o pentagrama desenha a nova fórmula; o evento ganha meterChange).
   Sem a fórmula: nota que começa uma linha nova, ou vem depois de "Compasso"
   ou de "|", ganha a barra antes dela no pentagrama.
   Texto que não é nota (títulos, "Compasso 1:", |) é ignorado; "//" começa um
   comentário até o fim da linha. "Andamento: semínima = 160" define a velocidade
   (vale também "mínima = 80", "colcheia = 200", "semínima. = 60"); só o número
   ("Andamento: 120") conta tempos da figura da fórmula de compasso (x2).
   Mudança de andamento: outra linha "Andamento: semínima = 100" (ou "colcheia = 200",
   "semínima. = 60"…) no meio do texto vale dali em diante; "Andamento: a tempo" volta ao
   do começo. Cada evento ganha tempo (semínimas por minuto) e tmark (índice em tempos).
   "Música: Nome da música" dá o título, mostrado em cima do pentagrama.
   ":Fim" (ou uma linha só com "Fim") põe a barra dupla de fim depois da última nota;
   "Observação: fim…" não conta (os dois-pontos têm que estar colados no Fim).
   "Compasso 12:" (marcador, maiúsculo ou minúsculo) dá o número do compasso que começa ali
   (ev.number); sem fórmula de compasso, só os marcadores e "|" fazem a barra.
   Duas mãos (piano): "MD:" (mão direita) e "ME:" (mão esquerda) — vale também
   "Mão direita:" / "Mão esquerda:". O que vem depois do marcador é daquela mão até
   o próximo marcador; sem marcador, tudo é mão direita. Cada mão tem a sua linha do
   tempo (compassos, ligaduras e quiálteras contam separados) e as duas tocam juntas:
     Compasso 1:
     MD: E[n1/4]; F[n1/4]; G[n1/2];
     ME: C[n1/2], 0G[n1/2]; 0B[n1/2];
   Segunda voz da mesma mão: "MD2:" e "ME2:" (ex.: a melodia em colcheias por cima de
   uma nota longa). Cada voz tem a sua linha do tempo; no pentagrama a voz 1 fica com
   a haste para cima e a voz 2 para baixo.
   Cada evento ganha hand ("md", "md2", "me", "me2") e at (início, em unidades UNIT de
   semibreve); a lista volta em ordem de tempo (no mesmo instante: md, md2, me, me2).
   Armadura: "Tom: Ré♭ maior" (ou "Tom: Db", "Tom: Lá menor") ou "Armadura: 5b" / "3#".
   Outra linha "Tom:" no meio do texto troca a armadura dali em diante (cada evento
   ganha key = armadura valendo; o pentagrama desenha a nova depois de uma barra dupla).
   As notas sem acidente seguem a armadura (com 5 bemóis, B vira Si♭); "♮" ou "="
   depois da letra é o bequadro (A♮[n1/4] ou A=[n1/4]: Lá natural). O pentagrama
   desenha a armadura depois da clave e só mostra o acidente que foge dela.
   ===================================================================== */
(() => {
    "use strict";

    const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
    const NATURAL_SEMI = [0, 2, 4, 5, 7, 9, 11];
    const NAMES = { do: 0, re: 1, mi: 2, fa: 3, sol: 4, la: 5, si: 6 };

    /** Nome da figura pela fração da semibreve (2 = breve … 1/128 = quartifusa). */
    const FIGURE_BY_FRAC = [
        [2, "breve"], [1, "semibreve"], [1 / 2, "minima"], [1 / 4, "seminima"], [1 / 8, "colcheia"],
        [1 / 16, "semicolcheia"], [1 / 32, "fusa"], [1 / 64, "semifusa"], [1 / 128, "quartifusa"],
    ];
    const figureOf = (frac) => (FIGURE_BY_FRAC.find(([v]) => Math.abs(v - frac) < 1e-9) || [])[1];

    const plain = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    // Nota: [oitava colada, ex. 2C] letra/nome [acidente] [n num / den .]   — pausa: [p1/4] ou p[1/4]
    const NOTE_RE = String.raw`(?<![\p{L}\d-])(\d)?(D[óo]|R[ée]|Mi|F[áa]|Sol|L[áa]|Si|[A-G])\s*(##|#|♯|bb|b|♭|♮|=)?\s*\[\s*n\s*(\d+)(?:\s*\/\s*(\d+))?\s*(\.{0,2})\s*\]`;
    const REST_RE = String.raw`(?<!\p{L})(?:p\s*\[\s*(\d+)(?:\s*\/\s*(\d+))?\s*(\.{0,2})\s*\]|\[\s*p\s*(\d+)(?:\s*\/\s*(\d+))?\s*(\.{0,2})\s*\])`;
    const TOKEN = new RegExp(`${NOTE_RE}|${REST_RE}`, "giu");
    const CODE_LIKE = /\[\s*[np][^\]]*\]/giu; // parece código, mas não foi entendido
    // Quiáltera: "{3 …}" ou "{n:m …}" (o m colado nos dois-pontos e seguido de espaço, para
    // "{3: 2C[n1/8]…" continuar sendo o Dó de cima).
    const TUPLET = /\{\s*(\d{1,2})(?::(\d{1,2})(?=\s))?[^{}]*\}/g;
    // Marcador de mão: "MD:" / "ME:" ou "Mão direita:" / "Mão esquerda:".
    const HAND = /(?<![\p{L}\d])(MD2|ME2|MD|ME|m[ãa]o\s+direita|m[ãa]o\s+esquerda)\s*:/giu;
    const HAND_SPLIT = /(?<![\p{L}\d])(?:MD2|ME2|MD|ME|m[ãa]o\s+direita|m[ãa]o\s+esquerda)\s*:/iu;
    /** Vozes na ordem do desenho e do som: mão direita (1 e 2), mão esquerda (1 e 2). */
    const VOICES = ["md", "md2", "me", "me2"];
    const VOICE_NAME = { md: "mão direita", md2: "mão direita, voz 2", me: "mão esquerda", me2: "mão esquerda, voz 2" };
    const handKey = (word) => {
        const w = plain(word).replace(/\s+/g, " ");
        return w === "mao direita" ? "md" : w === "mao esquerda" ? "me" : w;
    };
    /** Tempo padrão de cada quiáltera: 3 no tempo de 2, 2 no tempo de 3… */
    const TUPLET_DEFAULT = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 9: 8 };

    /**
     * Lê o texto e devolve { events, tempo, warnings }.
     * events: { kind: "note", notes: [{ semi, step, acc, label }], frac, figure, dotted, from, to }
     *       | { kind: "rest", frac, figure, dotted, from, to }
     * semi = semitons a partir do Dó central; step = posição na pauta (0 = Dó central, 1 = Ré…).
     */
    const parse = (raw) => {
        // Comentários viram espaços (as posições continuam valendo para o editor).
        const spacers = new Set(); // "[s1/4]": pausa invisível (a 2ª voz esperando), vira "[p1/4]" escondida
        const text = raw.replace(/\/\/[^\n]*/g, (m) => " ".repeat(m.length))
            .replace(/\[(\s*)s(?=\s*\d)/g, (m, sp, at) => { spacers.add(at); return `[${sp}p`; });
        const warnings = [];
        const used = [];
        let m;
        // Mãos: cada uma com a sua lista de eventos e o fim do último código lido.
        const marks = [];
        HAND.lastIndex = 0;
        while ((m = HAND.exec(text))) marks.push({ at: m.index, hand: handKey(m[1]) });
        const handAt = (pos) => { let h = "md"; for (const mk of marks) { if (mk.at > pos) break; h = mk.hand; } return h; };
        const lists = { md: [], md2: [], me: [], me2: [] };
        const lastEndOf = { md: -1, md2: -1, me: -1, me2: -1 };
        // Armadura: acidente de cada letra (−1 bemol, +1 sustenido). Uma linha "Tom:" no meio do
        // texto troca a armadura dali em diante; antes da 1ª linha vale a 1ª.
        const keys = readKeys(text);
        const keyAt = (pos) => { let k = keys[0] || NO_KEY; for (const x of keys) { if (x.pos > pos) break; k = x; } return k; };
        // Andamento valendo em cada nota (índice em tempos; −1 = antes da 1ª marca).
        const tempos = readTempos(text, readMeter(text));
        // Fórmula de compasso: outra linha "Compasso: 3/4" no meio do texto vale dali em diante.
        const meters = readMeters(text);
        const meterAt = (pos) => { let k = meters[0]?.info || null; for (const x of meters) { if (x.pos > pos) break; k = x.info; } return k; };
        const tempoAt = (pos) => { let k = tempos.length ? 0 : -1; tempos.forEach((t, i) => { if (t.pos <= pos) k = i; }); return k; };
        let events = lists.md, lastEnd = -1;
        // Marcadores "Compasso 12:" (maiúsculo ou minúsculo): o número do compasso que vem depois.
        const barMarks = [...text.matchAll(/^[ \t]*compasso[ \t]+(\d{1,4})(?!\d)/gim)].map((x) => ({ pos: x.index, n: Number(x[1]) }));
        // Quiálteras: "{3 …}", "{2 …}" ou "{n:m …}" (n notas no tempo de m).
        const groups = [];
        let g;
        TUPLET.lastIndex = 0;
        while ((g = TUPLET.exec(text))) {
            const n = Number(g[1]);
            const mm = Number(g[2] || TUPLET_DEFAULT[n] || 0);
            if (!n || !mm) { warnings.push(`quiáltera “{${g[1]}” sem o tempo: escreva {${g[1]}:m …}`); continue; }
            groups.push({ from: g.index, to: g.index + g[0].length, n, m: mm, id: groups.length });
        }
        TOKEN.lastIndex = 0;
        while ((m = TOKEN.exec(text))) {
            const from = m.index;
            let to = from + m[0].length;
            // Dedilhado: "@1" … "@5" logo depois da nota (1 = polegar … 5 = mindinho).
            const fing = m[2] !== undefined ? /^\s*@\s*([1-5])(?!\d)/.exec(text.slice(to, to + 8)) : null;
            if (fing) to += fing[0].length;
            used.push([from, to]);
            const hand = handAt(from);
            events = lists[hand];
            lastEnd = lastEndOf[hand];
            const isNote = m[2] !== undefined;
            const num = Number(isNote ? m[4] : m[7] ?? m[10]);
            const den = Number((isNote ? m[5] : m[8] ?? m[11]) || 1);
            const dots = ((isNote ? m[6] : m[9] ?? m[12]) || "").length; // 0, 1 (ponto) ou 2 (ponto duplo)
            const dotted = dots > 0;
            const base = num / den;
            const figure = figureOf(base);
            if (!figure || !num) { warnings.push(`figura desconhecida em “${m[0].trim()}”`); lastEndOf[hand] = to; continue; }
            const group = groups.find((gr) => from > gr.from && to < gr.to);
            const frac = base * (dots === 2 ? 1.75 : dots ? 1.5 : 1) * (group ? group.m / group.n : 1);
            const tuplet = group ? { id: group.id, n: group.n, m: group.m } : null;
            const gap = lastEnd >= 0 ? text.slice(lastEnd, from) : "";
            lastEndOf[hand] = to;
            // "~" logo depois da nota anterior = ligadura para a próxima (resolvida no fim).
            if (/^\s*~/.test(gap) && events.length) events[events.length - 1].tieNext = true;
            // Linha nova, "Compasso" ou "|" antes desta nota = começa outro compasso.
            // Com marcadores "Compasso N:" no texto, só eles (e "|") marcam o compasso; a linha nova não.
            const bar = events.length > 0 && (barMarks.length ? /compasso|\|/i : /\n|compasso|\|/i).test(gap);
            const key = keyAt(from);
            const tmark = tempoAt(from);
            const tempo = tmark >= 0 ? tempos[tmark].bpm : 0;
            const mInfo = meterAt(from);
            if (!isNote) { events.push({ kind: "rest", hand, frac, figure, dotted, dots, tuplet, bar, from, to, hidden: spacers.has(from), key: key.count, tempo, tmark, mInfo }); continue; }

            const word = plain(m[2]);
            const letter = word.length === 1 ? LETTERS.indexOf(word.toUpperCase()) : NAMES[word];
            const octave = m[1] ? Number(m[1]) : 4; // como no piano: 4 = a do Dó central (sem número vale 4)
            const accText = m[3] || "";
            const natural = accText === "♮" || accText === "=";
            const inKey = key.acc[letter];
            // Sem acidente escrito vale a armadura; ♮/= é o bequadro (natural).
            const acc = natural ? 0 : !accText ? inKey
                : /^(#|♯)$/.test(accText) ? 1 : accText === "##" ? 2 : /^(b|♭)$/.test(accText) ? -1 : accText === "bb" ? -2 : 0;
            const sign = (a) => (a > 0 ? "♯".repeat(a) : a < 0 ? "♭".repeat(-a) : "");
            const note = {
                semi: (octave - 4) * 12 + NATURAL_SEMI[letter] + acc,
                step: (octave - 4) * 7 + letter,
                // No pentagrama: só o acidente que foge da armadura (♮ quando volta ao natural).
                acc: acc === inKey ? "" : acc === 0 ? "♮" : sign(acc),
                alter: acc, inKey,
                finger: fing ? Number(fing[1]) : 0,
                label: `${octave}${LETTERS[letter]}${sign(acc)}`,
            };
            const prev = events[events.length - 1];
            // Vírgula entre duas notas = acorde (soam juntas; vale a figura mais longa).
            if (prev && prev.kind === "note" && /^\s*~?\s*,\s*$/.test(gap)) {
                prev.notes.push(note);
                prev.to = to;
                if (frac > prev.frac) Object.assign(prev, { frac, figure, dotted, dots });
                continue;
            }
            events.push({ kind: "note", hand, notes: [note], frac, figure, dotted, dots, tuplet, bar, from, to, key: key.count, tempo, tmark, mInfo });
        }
        const voicesUsed = VOICES.filter((v) => lists[v].length);
        const two = voicesUsed.length > 1;
        const meterInfo = readMeter(text);
        const ends = {};
        for (const hand of VOICES) {
            const list = lists[hand];
            if (!list.length) continue;
            // "~" depois da última nota da mão também vale (ligadura que não leva a nada: avisa).
            const tail = text.slice(lastEndOf[hand]).split(HAND_SPLIT)[0];
            if (/^\s*~/.test(tail)) list[list.length - 1].tieNext = true;
            const who = two ? ` (${VOICE_NAME[hand]})` : "";
            resolveTies(list, warnings, who);
            if (meterInfo) measureBars(list, meterInfo, warnings, who);
            numberMeasures(list, barMarks, warnings, who, !!meterInfo && hand === voicesUsed[0]);
            measureAccidentals(list);
            // Início de cada evento na linha do tempo da mão (unidades inteiras).
            let at = 0;
            list.forEach((ev) => { ev.at = at; at += unitsOf(ev.frac); });
            ends[hand] = at;
        }
        if (two && new Set(voicesUsed.map((v) => ends[v])).size > 1) {
            warnings.push(`as vozes não terminam juntas: ${voicesUsed.map((v) => `${VOICE_NAME[v]} ${fracText(ends[v])}`).join(", ")} de semibreve`);
        }
        // Ordem de tempo; no mesmo instante: md, md2, me, me2 (sort é estável).
        events = VOICES.flatMap((v) => lists[v]).sort((a, b) => a.at - b.at || VOICES.indexOf(a.hand) - VOICES.indexOf(b.hand));
        // Códigos com colchetes que não viraram nota nem pausa (letra errada, etc.).
        let c;
        CODE_LIKE.lastIndex = 0;
        while ((c = CODE_LIKE.exec(text))) {
            const at = c.index;
            if (used.some(([a, b]) => at >= a && at < b)) continue;
            // Linhas de explicação como "[n1/4] = semínima" não são aviso.
            const lineEnd = text.indexOf("\n", at);
            const rest = text.slice(at + c[0].length, lineEnd < 0 ? undefined : lineEnd);
            if (/^\s*=/.test(rest)) continue;
            const lineStart = text.lastIndexOf("\n", at) + 1;
            const word = text.slice(lineStart, at).match(/(\S*)\s*$/)[1];
            warnings.push(`não entendi “${(word + c[0]).trim()}”`);
        }
        const titleMatch = text.match(/^[ \t]*m[úu]sica[ \t]*:[ \t]*(.+?)[ \t]*$/im);
        const title = titleMatch ? titleMatch[1] : "";
        const meter = meterInfo ? meterInfo.text : "";
        const tempo = tempos.find((t) => t.bpm)?.bpm || 0; // andamento do começo (o ♩ = do jogo)
        // Fim: ":Fim" (maiúsculo ou minúsculo, os dois-pontos colados) ou uma linha só com "Fim".
        // "Observação: fim da introdução" não conta.
        const end = /(?<![\p{L}\d]):fim(?![\p{L}\d])/iu.test(text) || /^[ \t]*fim[ \t]*[.!]?[ \t]*$/im.test(text);
        const hands = lists.me.length || lists.me2.length ? 2 : 1;
        // "Clave da mão esquerda: Sol" (ou "Sol 8", com o 8 embaixo: soa uma oitava abaixo do
        // escrito): a pauta de baixo na clave de Sol, como nas partituras para iniciantes.
        const lowLine = text.match(/^[ 	]*clave[ 	]+da[ 	]+m[ãa]o[ 	]+esquerda[ 	]*:[ 	]*(.+?)[ 	]*$/im);
        const lowClef = !lowLine ? "" : /f[áa]/i.test(lowLine[1]) ? "fa" : /sol/i.test(lowLine[1]) ? (/8/.test(lowLine[1]) ? "sol8" : "sol2") : "";
        return { events, tempo, tempos, warnings, title, meter, end, hands, lowClef, key: (keys[0] || NO_KEY).count, voices: VOICES.filter((v) => lists[v].length) };
    };

    /**
     * Número do compasso de cada evento (ev.number, o que a pauta mostra): o calculado pela
     * fórmula de compasso (ev.measure) ou, sem ela, contando as barras; um marcador
     * "Compasso N:" no texto acerta a contagem dali em diante (anacruse, trecho que começa no
     * meio da peça). Com a fórmula, marcador no meio de um compasso vira aviso (check).
     */
    const numberMeasures = (list, marks, warnings, who, check) => {
        let count = 1, offset = 0, prevTo = -1;
        list.forEach((ev, k) => {
            if (ev.measure == null && k > 0 && ev.bar) count++;
            const base = ev.measure ?? count;
            const mk = marks.filter((m) => m.pos > prevTo && m.pos < ev.from).pop();
            if (mk) {
                if (k > 0 && !ev.bar && ev.measure != null) {
                    if (check) warnings.push(`“Compasso ${mk.n}” está no meio do compasso${who}: confira as figuras antes dele`);
                } else offset = mk.n - base;
            }
            ev.number = base + offset;
            prevTo = ev.to;
        });
    };

    /**
     * Ligaduras: a nota da próxima posição com a mesma altura (semi) vira continuação
     * (tied = true, não toca de novo). A nota que começa a ligadura ganha hold = duração
     * somada de toda a cadeia (fração da semibreve), usada para o som durar até o fim.
     */
    const resolveTies = (events, warnings, who = "") => {
        events.forEach((ev, k) => {
            if (!ev.tieNext) return;
            const next = events[k + 1];
            const what = ev.kind === "rest" ? "pausa" : ev.notes.map((n) => n.label).join("+");
            if (ev.kind !== "note" || !next || next.kind !== "note") {
                warnings.push(`ligadura em ${what}${who} sem nota igual logo depois`);
                ev.tieNext = false;
                return;
            }
            let any = false;
            next.notes.forEach((n) => {
                if (ev.notes.some((p) => p.semi === n.semi)) { n.tied = true; any = true; }
            });
            if (!any) { warnings.push(`ligadura em ${what}${who}: a nota seguinte não é a mesma`); ev.tieNext = false; }
        });
        for (let k = events.length - 1; k >= 0; k--) {
            const ev = events[k];
            if (ev.kind !== "note") continue;
            const next = events[k + 1];
            ev.notes.forEach((n) => {
                const cont = ev.tieNext && next.notes.find((q) => q.tied && q.semi === n.semi);
                n.hold = ev.frac + (cont ? cont.hold : 0);
            });
        }
    };

    // Armaduras: quantos sustenidos (+) ou bemóis (−) cada tom maior tem.
    const MAJOR = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
    const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // Fá, Dó, Sol, Ré, Lá, Mi, Si (índices de LETTERS)
    const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];  // Si, Mi, Lá, Ré, Sol, Dó, Fá
    /**
     * "Tom: Ré♭ maior" / "Tom: Db" / "Tom: Lá menor" / "Tom: Am" ou "Armadura: 5b" / "3#" / "0".
     * Devolve { count, acc }: count > 0 sustenidos, < 0 bemóis; acc[letra] = −1, 0 ou +1.
     */
    const readKey = (text) => {
        let count = 0;
        const arm = text.match(/^[ \t]*armadura[ \t]*:[ \t]*(\d)[ \t]*(b|♭|#|♯)?/im);
        const tom = text.match(/^[ \t]*(?:tom|tonalidade)[ \t]*:[ \t]*(D[óo]|R[ée]|Mi|F[áa]|Sol|L[áa]|Si|[A-G])[ \t]*(#|♯|b|♭)?[ \t]*(maior|menor|m(?![\p{L}]))?/imu);
        if (arm) count = Math.min(7, Number(arm[1])) * (/b|♭/.test(arm[2] || "") ? -1 : 1);
        else if (tom) {
            const word = plain(tom[1]);
            const letter = LETTERS[word.length === 1 ? LETTERS.indexOf(word.toUpperCase()) : NAMES[word]];
            const name = letter + (/#|♯/.test(tom[2] || "") ? "#" : /b|♭/.test(tom[2] || "") ? "b" : "");
            const minor = /^m(enor)?$/i.test(tom[3] || "");
            const base = minor ? { "G#": 8, "D#": 9, "A#": 10 }[name] ?? MAJOR[name] : MAJOR[name];
            if (base != null) count = Math.max(-7, Math.min(7, base - (minor ? 3 : 0)));
        }
        const acc = [0, 0, 0, 0, 0, 0, 0];
        (count > 0 ? SHARP_ORDER : FLAT_ORDER).slice(0, Math.abs(count)).forEach((l) => (acc[l] = count > 0 ? 1 : -1));
        return { count, acc };
    };

    const NO_KEY = { count: 0, acc: [0, 0, 0, 0, 0, 0, 0], pos: 0 };
    /** Todas as linhas "Tom:"/"Armadura:" do texto, na ordem: [{ pos, count, acc }]. */
    const readKeys = (text) => {
        const list = [];
        const re = /^[ \t]*(?:armadura|tom|tonalidade)[ \t]*:[^\n]*/gimu;
        let m;
        while ((m = re.exec(text))) list.push({ pos: m.index, ...readKey(m[0]) });
        return list;
    };

    /** Todas as linhas "Compasso: …" com a posição no texto (a 1ª vale do começo). */
    const readMeters = (text) => {
        const list = [];
        const re = /^[ \t]*compasso[ \t]*:[^\n]*/gimu;
        let m;
        while ((m = re.exec(text))) { const info = readMeter(m[0] + "\n"); if (info) list.push({ pos: m.index, info }); }
        return list;
    };

    /**
     * "Compasso: 3/4", "Compasso: C" (= 4/4) ou "Compasso: ¢" (= 2/2).
     * Devolve { text, beats, unit } — text é o que o pentagrama desenha ("3/4", "C" ou "¢").
     */
    const readMeter = (text) => {
        const num = text.match(/compasso[ \t]*:[ \t]*(\d{1,2})[ \t]*\/[ \t]*(\d{1,2})/i);
        if (num) {
            const beats = Number(num[1]), unit = Number(num[2]);
            // x2 tem que ser uma figura: 1, 2, 4, 8, 16, 32, 64 (potência de 2).
            if (beats > 0 && unit > 0 && unit <= 64 && (unit & (unit - 1)) === 0) return { text: `${beats}/${unit}`, beats, unit };
            return null;
        }
        const sym = text.match(/compasso[ \t]*:[ \t]*(¢|₵|C[ \t]*\||C[ \t]+cortado|C)[ \t]*(?:$|\/\/|[(;,.-])/im);
        if (!sym) return null;
        return /^C$/i.test(sym[1]) ? { text: "C", beats: 4, unit: 4 } : { text: "¢", beats: 2, unit: 2 };
    };

    // Durações em unidades inteiras, para somar sem erro de arredondamento: 1 semibreve =
    // 512 × 2520 (a quartifusa com ponto duplo e as quiálteras de 2 a 9 dão número inteiro).
    const UNIT = 512 * 2520;
    const unitsOf = (frac) => Math.round(frac * UNIT);
    /** 384 → "3/4" (fração da semibreve), para os avisos. */
    const fracText = (u) => {
        const g = (x, y) => (y ? g(y, x % y) : x);
        const d = g(u, UNIT);
        return UNIT / d === 1 ? String(u / d) : `${u / d}/${UNIT / d}`;
    };

    /**
     * Regra da partitura: o acidente escrito vale até o fim do compasso para a mesma nota
     * (mesma linha/espaço e oitava). Então, no mesmo compasso, Fá♯ seguido de Fá natural
     * precisa do ♮ e o 2º Fá♯ não repete o ♯. A barra de compasso cancela tudo (volta a
     * armadura). Nota ligada que passa da barra não repete o acidente, mas também não
     * "acende" a memória do compasso novo.
     */
    const measureAccidentals = (events) => {
        const mem = new Map();
        const sign = (a) => (a > 0 ? "♯".repeat(a) : a < 0 ? "♭".repeat(-a) : "♮");
        events.forEach((ev) => {
            if (ev.bar) mem.clear();
            if (ev.kind !== "note") return;
            ev.notes.forEach((n) => {
                if (n.alter == null) return;
                if (n.tied) { n.acc = ""; return; }
                const expected = mem.has(n.step) ? mem.get(n.step) : n.inKey;
                n.acc = n.alter === expected ? "" : sign(n.alter);
                mem.set(n.step, n.alter);
            });
        });
    };

    /**
     * Com fórmula de compasso: soma a duração das notas e põe a barra quando o compasso
     * enche (x1 tempos da figura 1/x2). As quebras de linha do texto deixam de valer como barra.
     * Nota que passa do que sobra no compasso: marca over = true e avisa; o compasso
     * seguinte começa depois dela. Cada evento ganha measure (número do compasso, de 1).
     */
    const measureBars = (events, first, warnings, who = "") => {
        let { beats, unit, text } = first;
        let cap = unitsOf(beats / unit);
        let used = 0, measure = 1;
        events.forEach((ev, k) => {
            // Troca de compasso ("Compasso: 3/4" no meio do texto): vale do próximo compasso em diante.
            if (used === 0 && ev.mInfo && ev.mInfo.text !== text) {
                ({ beats, unit, text } = ev.mInfo);
                cap = unitsOf(beats / unit);
                if (k > 0) ev.meterChange = text;
            }
            ev.bar = k > 0 && used === 0;
            ev.measure = measure;
            const len = unitsOf(ev.frac);
            if (used + len > cap) {
                ev.over = true;
                const what = ev.kind === "rest" ? "a pausa" : `a nota ${ev.notes.map((n) => n.label).join("+")}`;
                warnings.push(len > cap
                    ? `compasso ${measure}${who}: ${what} (${fracText(len)}) é maior que o compasso ${text} (${fracText(cap)})`
                    : `compasso ${measure}${who}: ${what} (${fracText(len)}) não cabe, só sobra ${fracText(cap - used)} no ${text}`);
                used = 0;
                measure++;
                return;
            }
            used += len;
            if (used === cap) { used = 0; measure++; }
        });
        if (used > 0) warnings.push(`último compasso (${measure})${who} incompleto: tem ${fracText(used)} de ${fracText(cap)}`);
    };

    /**
     * Andamento em semínimas por minuto (o ♩ = do jogo).
     * "semínima = 160", "mínima = 80", "colcheia pontuada = 60", "semínima. = 60"
     * dizem a figura; só o número ("Andamento: 120") conta o tempo da fórmula (x2).
     */
    const BEAT_FIG = { semibreve: 1, minima: 1 / 2, seminima: 1 / 4, colcheia: 1 / 8, semicolcheia: 1 / 16 };
    const FIG_SIGN = { semibreve: "semibreve", minima: "mínima", seminima: "♩", colcheia: "♪", semicolcheia: "semicolcheia" };
    /** Andamento de um trecho de texto: { bpm (semínimas por minuto), label ("♩. = 52") } ou null. */
    const tempoOf = (text, meterInfo) => {
        const byFig = text.match(/(?<!\p{L})(semibreve|semicolcheia|sem[ií]nima|m[ií]nima|colcheia)(\s*(?:\.|pontuada))?\s*=\s*(\d{1,3})/iu);
        let fig, n, label;
        if (byFig) {
            const name = plain(byFig[1]);
            fig = BEAT_FIG[name] * (byFig[2] ? 1.5 : 1);
            n = Number(byFig[3]);
            label = `${FIG_SIGN[name]}${byFig[2] ? "." : ""} = ${n}`;
        } else {
            const bare = text.match(/(?:andamento|bpm|tempo)\s*[:=]?\s*(\d{2,3})/i);
            if (!bare) return null;
            n = Number(bare[1]);
            fig = meterInfo ? 1 / meterInfo.unit : 1 / 4;
            label = `Andamento ${n}`;
        }
        return { bpm: Math.min(240, Math.max(30, Math.round(n * fig * 4))), label }; // figura do tempo → semínimas por minuto
    };
    const readTempo = (text, meterInfo) => tempoOf(text, meterInfo)?.bpm || 0;
    /**
     * Todas as marcas de andamento do texto, na ordem: [{ pos, bpm, label }]. A 1ª é o
     * andamento da música; cada outra linha "Andamento: …" muda dali em diante, e
     * "Andamento: a tempo" volta ao 1º.
     */
    const readTempos = (text, meterInfo) => {
        const list = [];
        let pos = 0;
        for (const line of text.split("\n")) {
            const t = tempoOf(line, meterInfo);
            const back = /^\s*andamento\s*:\s*(a\s+tempo|tempo\s+inicial|inicial)\b/i.test(line);
            if (t || back) list.push({ pos, bpm: t ? t.bpm : 0, label: t ? t.label : "a tempo", back: !t && back });
            pos += line.length + 1;
        }
        const first = list.find((t) => t.bpm)?.bpm || 0;
        list.forEach((t) => { if (t.back) t.bpm = first; });
        return list;
    };

    /**
     * Numeração antiga das oitavas (Dó central = "C"/"1C", 2C = o de cima, 0C e −1C graves)
     * → a do piano (Dó central = 4C): o número de cada nota passa a ser o antigo + 3.
     */
    const OLD_NOTE = new RegExp(String.raw`(?<![\p{L}\d-])(-[12]|\d)?(D[óo]|R[ée]|Mi|F[áa]|Sol|L[áa]|Si|[A-G])(?=\s*(?:##|#|♯|bb|b|♭|♮|=)?\s*\[\s*n)`, "gu");
    const migrateOctaves = (text) => String(text || "").replace(OLD_NOTE, (m, oct, name) => `${(oct ? Number(oct) : 1) + 3}${name}`);

    // Nome em português do tom maior e do menor com a armadura count (−7 … 7).
    const MAJOR_PT = ["Dó♭", "Sol♭", "Ré♭", "Lá♭", "Mi♭", "Si♭", "Fá", "Dó", "Sol", "Ré", "Lá", "Mi", "Si", "Fá♯", "Dó♯"];
    const MINOR_PT = ["Lá♭", "Mi♭", "Si♭", "Fá", "Dó", "Sol", "Ré", "Lá", "Mi", "Si", "Fá♯", "Dó♯", "Sol♯", "Ré♯", "Lá♯"];
    const PT_NAMES = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"];
    const mod = (a, n) => ((a % n) + n) % n;
    /** Letra da tônica do tom maior com a armadura count (0 = Dó, 4 = Sol…): anda uma quinta por acidente. */
    const tonicLetter = (count) => mod(4 * count, 7);
    /**
     * Armadura meio tom acima (dir = 1) ou abaixo (−1): soma ou tira 7 quintas (= meio tom)
     * e fica com a grafia de menos acidentes (Dó + ½ = Ré♭, não Dó♯).
     */
    const shiftKey = (count, dir) => {
        const opts = (dir > 0 ? [count + 7, count - 5] : [count - 7, count + 5]).filter((c) => Math.abs(c) <= 7);
        opts.sort((a, b) => Math.abs(a) - Math.abs(b) || (dir > 0 ? b - a : a - b));
        return opts[0];
    };
    const keyAccOf = (count) => {
        const acc = [0, 0, 0, 0, 0, 0, 0];
        (count > 0 ? SHARP_ORDER : FLAT_ORDER).slice(0, Math.abs(count)).forEach((l) => (acc[l] = count > 0 ? 1 : -1));
        return acc;
    };

    /**
     * Transpõe o texto meio tom acima (dir = 1) ou abaixo (dir = −1): troca a armadura das
     * linhas "Tom:"/"Armadura:" e reescreve cada nota no tom novo (só com o acidente que foge
     * da armadura nova). Sem linha de tom e saindo de Dó maior, acrescenta "Tom: …".
     * Pausas, figuras, comentários e o resto do texto ficam como estão.
     * Devolve { text, key } (key = armadura nova do começo) ou { error }.
     */
    const transpose = (raw, dir) => {
        dir = dir > 0 ? 1 : -1;
        const text = raw.replace(/\/\/[^\n]*/g, (m) => " ".repeat(m.length)); // comentários não mudam
        const keys = readKeys(text).map((k) => ({ ...k, next: shiftKey(k.count, dir) }));
        const start = keys[0] || { ...NO_KEY, next: shiftKey(0, dir) };
        const keyAt = (pos) => { let k = start; for (const x of keys) { if (x.pos > pos) break; k = x; } return k; };
        const edits = []; // [de, até, texto novo]
        // Linhas de tom: a armadura nova, no mesmo jeito de escrever (Tom: … maior/menor ou Armadura: 3#).
        const KEY_LINE = /^([ \t]*)(armadura|tom|tonalidade)([ \t]*:)[^\n]*/gimu;
        let m;
        while ((m = KEY_LINE.exec(text))) {
            const k = keys.find((x) => x.pos === m.index);
            if (!k) continue;
            const line = m[0].replace(/\s+$/, "");
            const minor = /(?:menor|[A-Ga-g][#♯b♭]?m)(?![\p{L}])/iu.test(line.slice(line.indexOf(":") + 1));
            const body = /^armadura$/i.test(m[2])
                ? `${Math.abs(k.next)}${k.next > 0 ? "#" : k.next < 0 ? "b" : ""}`
                : `${(minor ? MINOR_PT : MAJOR_PT)[k.next + 7]} ${minor ? "menor" : "maior"}`;
            edits.push([m.index, m.index + line.length, `${m[1]}${m[2]}${m[3]} ${body}`]);
        }
        const NOTE = new RegExp(NOTE_RE, "giu");
        let bad = "";
        while ((m = NOTE.exec(text))) {
            const k = keyAt(m.index);
            const word = plain(m[2]);
            const pt = word.length > 1;
            const letter = pt ? NAMES[word] : LETTERS.indexOf(word.toUpperCase());
            const octave = m[1] ? Number(m[1]) : 4;
            const accText = m[3] || "";
            const alter = accText === "♮" || accText === "=" ? 0 : !accText ? k.acc[letter]
                : /^(#|♯)$/.test(accText) ? 1 : accText === "##" ? 2 : /^(b|♭)$/.test(accText) ? -1 : accText === "bb" ? -2 : 0;
            const semi = (octave - 4) * 12 + NATURAL_SEMI[letter] + alter + dir;
            const step = (octave - 4) * 7 + letter;
            // A letra anda junto com a tônica (Dó→Ré♭: +1 letra; Dó→Dó♯: a mesma).
            const dl = dir > 0 ? mod(tonicLetter(k.next) - tonicLetter(k.count), 7) : -mod(tonicLetter(k.count) - tonicLetter(k.next), 7);
            const newAcc = keyAccOf(k.next);
            // Grafia com no máximo 2 acidentes (a do tom primeiro; senão a vizinha).
            let out = null;
            for (const st of [step + dl, step + dl - dir, step + dl + dir]) {
                const l = mod(st, 7), oct = 4 + Math.floor(st / 7);
                const a = semi - ((oct - 4) * 12 + NATURAL_SEMI[l]);
                if (Math.abs(a) <= 2) { out = { l, oct, a }; break; }
            }
            if (!out || out.oct < 0 || out.oct > 9) { bad = m[0].trim(); break; }
            // Só o acidente que foge da armadura nova; o ♯/♭ que já vinha escrito continua escrito.
            const keep = out.a !== newAcc[out.l] || (accText && out.a !== 0);
            const acc = !keep ? "" : out.a === 0 ? "♮" : out.a > 0 ? "#".repeat(out.a) : "b".repeat(-out.a);
            const oct = m[1] || out.oct !== 4 ? String(out.oct) : "";
            const head = `${oct}${pt ? PT_NAMES[out.l] : LETTERS[out.l]}${acc}`;
            edits.push([m.index, m.index + m[0].indexOf("["), head]);
        }
        if (bad) return { error: `a nota “${bad}” sairia do piano` };
        edits.sort((a, b) => b[0] - a[0]);
        let res = raw;
        for (const [a, b, t] of edits) res = res.slice(0, a) + t + res.slice(b);
        // Sem linha de tom: põe "Tom: …" depois da linha "Música:" (ou no começo do texto).
        if (!keys.length && start.next !== 0) {
            const title = /^[ \t]*m[úu]sica[ \t]*:[^\n]*\n?/im.exec(res);
            const firstNote = new RegExp(NOTE_RE, "iu").exec(res.replace(/\/\/[^\n]*/g, (x) => " ".repeat(x.length)));
            const at = title && (!firstNote || title.index < firstNote.index) ? title.index + title[0].length : 0;
            const line = `Tom: ${MAJOR_PT[start.next + 7]} maior\n`;
            res = res.slice(0, at) + (at && !res.slice(0, at).endsWith("\n") ? "\n" : "") + line + res.slice(at);
        }
        return { text: res, key: start.next };
    };

    /**
     * Arquivo MIDI (formato 1) do texto lido por parse: uma faixa de andamento e uma por mão
     * (MD no canal 1, ME no canal 2), com fórmula de compasso, armadura, andamentos e o
     * instrumento (programa General MIDI) de cada mão. Ligaduras viram uma nota só.
     * opts: { bpm (semínimas por minuto do jogo), programs: { md, me }, title }.
     */
    const toMidi = (parsed, { bpm = 0, programs = {}, title = "" } = {}) => {
        const PPQ = 480, WHOLE = PPQ * 4;
        const tick = (u) => Math.round((u / UNIT) * WHOLE);
        const vlq = (n) => { const out = [n & 0x7f]; while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80); return out; };
        const text = (str) => [...new TextEncoder().encode(str)];
        const track = (events) => {
            events.sort((a, b) => a.t - b.t || a.o - b.o);
            const bytes = [];
            let last = 0;
            events.forEach((e) => { bytes.push(...vlq(e.t - last), ...e.d); last = e.t; });
            bytes.push(0, 0xff, 0x2f, 0); // fim da faixa
            return [0x4d, 0x54, 0x72, 0x6b, ...[24, 16, 8, 0].map((s) => (bytes.length >> s) & 0xff), ...bytes];
        };
        const first = parsed.tempo || bpm || 120;
        const base = bpm || first;
        const usPerQ = (q) => Math.round(60000000 / Math.max(20, q));
        const tempoEv = (t, q) => { const us = usPerQ(q); return { t, o: 0, d: [0xff, 0x51, 3, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff] }; };
        // Faixa 0: nome, compasso, armadura e andamentos (as mudanças no meio da música também).
        const head = [{ t: 0, o: 0, d: [0xff, 0x03, ...vlq(text(title || parsed.title || "Siga o Dino").length), ...text(title || parsed.title || "Siga o Dino")] }];
        const meter = parsed.meter === "C" ? "4/4" : parsed.meter === "¢" ? "2/2" : parsed.meter;
        const mt = /^(\d+)\/(\d+)$/.exec(meter || "");
        if (mt) head.push({ t: 0, o: 0, d: [0xff, 0x58, 4, Number(mt[1]), Math.round(Math.log2(Number(mt[2]))), 24, 8] });
        head.push({ t: 0, o: 0, d: [0xff, 0x59, 2, parsed.key & 0xff, 0] });
        head.push(tempoEv(0, base));
        let curT = null;
        parsed.events.forEach((ev) => {
            if (!ev.tempo || ev.tempo === curT) return;
            if (curT !== null) head.push(tempoEv(tick(ev.at), base * (ev.tempo / first)));
            curT = ev.tempo;
        });
        // Uma faixa por mão.
        const VEL = { md: 96, md2: 80, me: 74, me2: 64 };
        const tracks = [["md", 0, "Mão direita"], ["me", 1, "Mão esquerda"]].map(([hand, ch, name]) => {
            const list = parsed.events.filter((ev) => ev.kind === "note" && (ev.hand || "md").startsWith(hand));
            if (!list.length) return null;
            const evs = [{ t: 0, o: 0, d: [0xff, 0x03, ...vlq(text(name).length), ...text(name)] },
                { t: 0, o: 0, d: [0xc0 | ch, (programs[hand] ?? 0) & 0x7f] }];
            list.forEach((ev) => ev.notes.forEach((n) => {
                if (n.tied) return; // continua a nota anterior
                const key = Math.max(0, Math.min(127, 60 + n.semi));
                const t0 = tick(ev.at), t1 = Math.max(t0 + 1, t0 + Math.round((n.hold || ev.frac) * WHOLE));
                evs.push({ t: t0, o: 2, d: [0x90 | ch, key, VEL[ev.hand || "md"] ?? 90] });
                evs.push({ t: t1, o: 1, d: [0x80 | ch, key, 64] }); // no mesmo instante, solta antes de bater de novo
            }));
            return track(evs);
        }).filter(Boolean);
        const all = [track(head), ...tracks];
        const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, all.length, (PPQ >> 8) & 0xff, PPQ & 0xff];
        return new Uint8Array([...header, ...all.flat()]);
    };

    window.SigaDinoMusic = {
        toMidi,
        parse,
        transpose,
        /** Nome do tom maior pela armadura (−5 → "Ré♭"). */
        majorName: (count) => MAJOR_PT[count + 7],
        migrateOctaves,
        UNIT,
        figureOf,
        // Músicas guardadas no jogo (musicas/lista.js), numeradas na ordem da lista.
        EXAMPLES: (window.SIGA_DINO_MUSICAS || []).map((e, i) => ({ ...e, title: `${i + 1} - ${e.title}` })),
        /** Texto de uma música da lista: baixa o .txt na 1ª vez (offline, vem do cache do app). */
        async load(ex) {
            if (typeof ex.text !== "string") {
                ex.pending ??= fetch(`musicas/${ex.file}`, { cache: "no-cache" })
                    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
                    .finally(() => { ex.pending = null; });
                ex.text = (await ex.pending).replace(/\r\n/g, "\n");
            }
            return ex.text;
        },
    };
})();
