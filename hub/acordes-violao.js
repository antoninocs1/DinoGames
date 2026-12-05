/* =====================================================================
   Tutorial de Música — Dicionário de acordes de violão (para consulta)
   ---------------------------------------------------------------------
   Cada acorde: [nome, casas, dedos, outro nome (opcional)]
     casas  da 6ª corda (Mi grave) à 1ª, separadas por vírgula; x = não toca, 0 = solta
     dedos  um caractere por corda: 1–4 = dedo da mão esquerda, P = polegar, - = nenhum
   A pestana é desenhada sozinha: o dedo 1 na mesma casa em duas ou mais cordas. Acordes
   acima da 4ª casa mostram a casa inicial ao lado (ex.: 4ª).
   Notas de cada acorde conferidas por scripts/check-acordes.js.
   Grupos baseados na apostila "Acordes" (Só Cifras Gospel), com digitações usuais.
   ===================================================================== */
(() => {
    "use strict";
    window.DINO_ACORDES = [
        {
            titulo: "Maiores",
            nota: "Três notas: a fundamental, a terça maior e a quinta (C = Dó, Mi, Sol).",
            acordes: [
                ["C", "x,3,2,0,1,0", "x32-1-"],
                ["C#", "x,4,6,6,6,4", "x12341", "D♭"],
                ["D", "x,x,0,2,3,2", "xx-132"],
                ["D#", "x,x,1,3,4,3", "xx1243", "E♭"],
                ["E", "0,2,2,1,0,0", "-231--"],
                ["F", "1,3,3,2,1,1", "134211"],
                ["F#", "2,4,4,3,2,2", "134211", "G♭"],
                ["G", "3,2,0,0,0,3", "21---3"],
                ["G#", "4,6,6,5,4,4", "134211", "A♭"],
                ["A", "x,0,2,2,2,0", "x-123-"],
                ["A#", "x,1,3,3,3,1", "x12341", "B♭"],
                ["B", "x,2,4,4,4,2", "x12341"],
            ],
        },
        {
            titulo: "Menores (m)",
            nota: "A terça fica meio tom mais baixa: som mais triste (Cm = Dó, Mi♭, Sol).",
            acordes: [
                ["Cm", "x,3,5,5,4,3", "x13421"],
                ["C#m", "x,4,6,6,5,4", "x13421", "D♭m"],
                ["Dm", "x,x,0,2,3,1", "xx-231"],
                ["D#m", "x,x,1,3,4,2", "xx1342", "E♭m"],
                ["Em", "0,2,2,0,0,0", "-23---"],
                ["Fm", "1,3,3,1,1,1", "134111"],
                ["F#m", "2,4,4,2,2,2", "134111", "G♭m"],
                ["Gm", "3,5,5,3,3,3", "134111"],
                ["G#m", "4,6,6,4,4,4", "134111", "A♭m"],
                ["Am", "x,0,2,2,1,0", "x-231-"],
                ["A#m", "x,1,3,3,2,1", "x13421", "B♭m"],
                ["Bm", "x,2,4,4,3,2", "x13421"],
            ],
        },
        {
            titulo: "Com sétima (7)",
            nota: "O acorde maior com a sétima menor: pede para ir ao próximo acorde (G7 → C).",
            acordes: [
                ["C7", "x,3,2,3,1,0", "x3241-"],
                ["C#7", "x,4,6,4,6,4", "x13141", "D♭7"],
                ["D7", "x,x,0,2,1,2", "xx-213"],
                ["D#7", "x,x,1,3,2,3", "xx1324", "E♭7"],
                ["E7", "0,2,0,1,0,0", "-2-1--"],
                ["F7", "1,3,1,2,1,1", "131211"],
                ["F#7", "2,4,2,3,2,2", "131211", "G♭7"],
                ["G7", "3,2,0,0,0,1", "32---1"],
                ["G#7", "4,6,4,5,4,4", "131211", "A♭7"],
                ["A7", "x,0,2,0,2,0", "x-2-3-"],
                ["A#7", "x,1,3,1,3,1", "x13141", "B♭7"],
                ["B7", "x,2,1,2,0,2", "x213-4"],
            ],
        },
        {
            titulo: "Menores com sétima (m7)",
            nota: "O acorde menor com a sétima menor: suave, muito usado na MPB e na bossa nova.",
            acordes: [
                ["Cm7", "x,3,5,3,4,3", "x13121"],
                ["C#m7", "x,4,6,4,5,4", "x13121", "D♭m7"],
                ["Dm7", "x,x,0,2,1,1", "xx-211"],
                ["D#m7", "x,6,8,6,7,6", "x13121", "E♭m7"],
                ["Em7", "0,2,0,0,0,0", "-2----"],
                ["Fm7", "1,3,1,1,1,1", "131111"],
                ["F#m7", "2,4,2,2,2,2", "131111", "G♭m7"],
                ["Gm7", "3,5,3,3,3,3", "131111"],
                ["G#m7", "4,6,4,4,4,4", "131111", "A♭m7"],
                ["Am7", "x,0,2,0,1,0", "x-2-1-"],
                ["A#m7", "x,1,3,1,2,1", "x13121", "B♭m7"],
                ["Bm7", "x,2,4,2,3,2", "x13121"],
            ],
        },
        {
            titulo: "Diminutos (º)",
            nota: "Notas separadas de 3 em 3 semitons (Cº = Dó, Mi♭, Sol♭, Lá). A mesma forma serve para 4 acordes: Cº = D#º = F#º = Aº.",
            acordes: [
                ["Cº", "x,3,4,2,4,x", "x2314x"],
                ["C#º", "x,4,5,3,5,x", "x2314x", "D♭º"],
                ["Dº", "x,x,0,1,0,1", "xx-1-2"],
                ["D#º", "x,x,1,2,1,2", "xx1324", "E♭º"],
                ["Eº", "x,x,2,3,2,3", "xx1324"],
                ["Fº", "x,x,3,4,3,4", "xx1324"],
                ["F#º", "2,x,1,2,1,x", "2x131x", "G♭º"],
                ["Gº", "3,x,2,3,2,x", "2x131x"],
                ["G#º", "4,x,3,4,3,x", "2x131x", "A♭º"],
                ["Aº", "5,x,4,5,4,x", "2x131x"],
                ["A#º", "x,1,2,0,2,x", "x12-3x", "B♭º"],
                ["Bº", "x,2,3,1,3,x", "x2314x"],
            ],
        },
        {
            titulo: "Meio-diminutos (m7(♭5))",
            nota: "Menor com a quinta diminuta e a sétima menor (Bm7(♭5) = Si, Ré, Fá, Lá). Também escrito ø.",
            acordes: [
                ["Cm7(b5)", "x,3,4,3,4,x", "x1324x"],
                ["C#m7(b5)", "x,4,5,4,5,x", "x1324x", "D♭m7(♭5)"],
                ["Dm7(b5)", "x,x,0,1,1,1", "xx-111"],
                ["D#m7(b5)", "x,x,1,2,2,2", "xx1234", "E♭m7(♭5)"],
                ["Em7(b5)", "0,1,2,0,3,0", "-12-3-"],
                ["Fm7(b5)", "1,x,1,1,0,x", "1x23-x"],
                ["F#m7(b5)", "2,x,2,2,1,x", "2x341x", "G♭m7(♭5)"],
                ["Gm7(b5)", "3,x,3,3,2,x", "2x341x"],
                ["G#m7(b5)", "4,x,4,4,3,x", "2x341x", "A♭m7(♭5)"],
                ["Am7(b5)", "x,0,1,0,1,x", "x-1-2x"],
                ["A#m7(b5)", "x,1,2,1,2,x", "x1324x", "B♭m7(♭5)"],
                ["Bm7(b5)", "x,2,3,2,3,x", "x1324x"],
            ],
        },
        {
            titulo: "Com quarta (sus4)",
            nota: "A quarta no lugar da terça: som “suspenso”, que costuma voltar ao acorde maior (Dsus4 → D). Também escrito D4.",
            acordes: [
                ["Csus4", "x,3,3,0,1,1", "x34-11"],
                ["Dsus4", "x,x,0,2,3,3", "xx-134"],
                ["Esus4", "0,2,2,2,0,0", "-234--"],
                ["Fsus4", "1,3,3,3,1,1", "123411"],
                ["Gsus4", "3,x,0,0,1,3", "2x--14"],
                ["Asus4", "x,0,2,2,3,0", "x-123-"],
                ["Bsus4", "x,2,4,4,5,2", "x12341"],
            ],
        },
        {
            titulo: "Com nona (9)",
            nota: "O acorde maior com a nona (a 2ª nota da escala, uma oitava acima): som aberto e brilhante. Também escrito add9.",
            acordes: [
                ["C9", "x,3,2,0,3,0", "x21-3-"],
                ["D9", "x,5,4,2,3,0", "x4312-"],
                ["E9", "0,2,2,1,0,2", "-231-4"],
                ["F9", "x,x,3,2,1,3", "xx3214"],
                ["G9", "3,x,0,2,0,3", "2x-1-3"],
                ["A9", "x,0,2,4,2,0", "x-142-"],
                ["B9", "x,x,9,8,7,9", "xx3214"],
            ],
        },
        {
            titulo: "Invertidos (com baixo)",
            nota: "A nota depois da barra é a do baixo (a mais grave): D/F# = Ré maior com Fá♯ no baixo. Faz o baixo andar de uma nota para a vizinha.",
            acordes: [
                ["A/C#", "x,4,2,2,2,0", "x4123-"],
                ["B/D#", "x,x,1,4,4,2", "xx1342"],
                ["C/E", "0,3,2,0,1,0", "-32-1-"],
                ["D/F#", "2,x,0,2,3,2", "Px-132"],
                ["E/G#", "4,x,2,1,0,0", "4x21--"],
                ["F/A", "x,0,3,2,1,1", "x-3211"],
                ["G/B", "x,2,0,0,0,3", "x2---3"],
            ],
        },
    ];
})();
