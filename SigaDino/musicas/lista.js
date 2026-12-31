// Músicas guardadas no Siga o Dino, na ordem da lista 🎼 Músicas (o número vem da posição).
// O texto de cada uma fica só no seu .txt desta pasta (o jogo baixa ao escolher).
// Para incluir uma música: ponha o .txt aqui e uma linha nesta lista. O menu, a Ajuda e o
// modo offline (sw.js) leem daqui.
// id: nome curto (o ?demo=id usa); title: o que aparece na lista; file: o .txt.
self.SIGA_DINO_MUSICAS = [
    { id: "ode", title: "⭐ Ode à Alegria — Beethoven (fácil)", file: "Ode_a_Alegria_notas.txt" },
    { id: "brilha", title: "⭐ Brilha, brilha, estrelinha (muito fácil)", file: "Brilha_brilha_estrelinha_notas.txt" },
    { id: "irmao", title: "⭐ Irmão João — cânone (fácil)", file: "Irmao_Joao_notas.txt" },
    { id: "alecrim", title: "⭐ Alecrim — cantiga tradicional (muito fácil)", file: "Alecrim_notas.txt" },
    { id: "parabens", title: "⭐ Parabéns a você (fácil)", file: "Parabens_a_voce_notas.txt" },
    { id: "jingle", title: "⭐ Jingle Bell — arranjo de Olgany Devay (fácil)", file: "Jingle_Bell_notas.txt" },
    { id: "valsa3", title: "⭐ Exercício 3 – Valsa — arranjo de Olgany (fácil)", file: "Exercicio_3_Valsa_notas.txt" },
    { id: "asa-branca", title: "⭐ Asa Branca — Luiz Gonzaga, arranjo de Olgany (fácil)", file: "Asa_Branca_notas.txt" },
    { id: "bolero", title: "⭐ Bolero — Ravel, só a melodia (muito fácil)", file: "Bolero_notas.txt" },
    { id: "bolero-ostinato", title: "⭐ Bolero — Ravel, tema com ostinato, transcrição de Alberto Betancourt (fácil)", file: "Bolero_ostinato_notas.txt" },
    { id: "greensleeves", title: "⭐⭐ Greensleeves — tradicional inglesa (médio)", file: "Greensleeves_notas.txt" },
    { id: "minueto", title: "⭐⭐ Minueto em Sol — Bach/Petzold (médio)", file: "Minueto_em_Sol_notas.txt" },
    { id: "elise", title: "⭐⭐ Pour Elise — Beethoven (médio)", file: "Pour_Elise_notas.txt" },
    { id: "canon", title: "⭐⭐ Cânone em Ré — Pachelbel (médio)", file: "Canone_em_Re_notas.txt" },
    { id: "ave-orgao", title: "⭐⭐ Ave Maria — Schubert, órgão em Sol maior (médio)", file: "Ave_Maria_orgao_notas.txt" },
    { id: "cygne-melodia", title: "⭐⭐ Le Cygne (O Cisne) — Saint-Saëns, melodia e baixo (médio)", file: "Le_Cygne_melodia_notas.txt" },
    { id: "gymnopedie", title: "⭐⭐ Gymnopédie nº 1 — Satie (médio)", file: "Gymnopedie_1_notas.txt" },
    { id: "preludio-chopin", title: "⭐⭐ Prelúdio op. 28 nº 4 — Chopin (médio)", file: "Preludio_op28_n4_notas.txt" },
    { id: "traumerei", title: "⭐⭐ Träumerei (Sonhando) — Schumann (médio)", file: "Traumerei_notas.txt" },
    { id: "cygne", title: "⭐⭐⭐ Le Cygne (O Cisne) — Saint-Saëns, piano solo (difícil)", file: "Le_Cygne_notas.txt" },
    { id: "ave", title: "⭐⭐⭐ Ave Maria — Schubert, piano em Si♭ maior (difícil)", file: "Ave_Maria_notas.txt" },
    { id: "ave-gounod", title: "⭐⭐⭐ Ave Maria — Bach/Gounod (difícil)", file: "Ave_Maria_Bach_Gounod_notas.txt" },
    { id: "clair", title: "⭐⭐⭐ Clair de Lune — Debussy (difícil)", file: "Clair_de_Lune_notas.txt" },
    { id: "luar", title: "⭐⭐⭐ Sonata ao Luar, 1º movimento — Beethoven (difícil)", file: "Sonata_ao_Luar_notas.txt" },
    { id: "noturno", title: "⭐⭐⭐ Noturno op. 9 nº 2 — Chopin (difícil)", file: "Noturno_op9_n2_notas.txt" },
    { id: "badinerie", title: "⭐⭐⭐ Badinerie — Bach, transcrição de Luis Félix Parodi Ortega (difícil)", file: "Badinerie_notas.txt" },
    { id: "jesus-alegria", title: "⭐⭐⭐ Jesus, Alegria dos Homens — Bach, Cantata 147 (difícil)", file: "Jesus_Alegria_dos_Homens_notas.txt" },
];
