/* =====================================================================
   Xadrez — Desafios de mate (do mais fácil ao mais difícil)
   Cada posição foi conferida com o motor (engine.js): há mate forçado
   no número de lances indicado e não existe mate mais curto.
   Qualquer lance que dê mate (ou mantenha o mate forçado) vale.
   ===================================================================== */
window.XadrezDesafios = [
    // ---------- Mate em 1 ----------
    { n: 1, title: "Mate do corredor", fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", tip: "Os próprios peões prendem o rei preto na última fileira." },
    { n: 1, title: "Dama e rei", fen: "7k/8/6K1/8/8/8/8/1Q6 w - - 0 1", tip: "O seu rei já toma as casas g7 e h7. Falta a dama fechar a 8ª fileira." },
    { n: 1, title: "Beijo da dama", fen: "6k1/8/6K1/8/8/8/1Q6/8 w - - 0 1", tip: "A dama pode encostar no rei se estiver protegida pelo seu rei." },
    { n: 1, title: "Mate do pastor", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", tip: "A casa f7 só é defendida pelo rei — e o bispo mira nela." },
    { n: 1, title: "Mate do louco", fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2", tip: "As brancas abriram a diagonal do rei. A dama preta chega lá num lance." },
    { n: 1, title: "Ataque ao roque", fen: "r1bq1rk1/pppp1ppp/2n5/2b1p3/8/3B3Q/PPPP1PPP/RNB2RK1 w - - 0 1", tip: "Dama e bispo miram a mesma casa perto do rei: h7." },
    { n: 1, title: "Mate árabe", fen: "7k/8/5N2/8/8/8/8/6RK w - - 0 1", tip: "Torre e cavalo juntos: o cavalo protege a torre e toma h7." },
    { n: 1, title: "Mate sufocado", fen: "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", tip: "O rei preto está cercado pelas próprias peças. Só o cavalo pula essa muralha." },
    { n: 1, title: "Corredor das pretas", fen: "2r3k1/5ppp/8/8/8/8/1r3PPP/6K1 b - - 0 1", tip: "Agora é você de pretas: o rei branco não tem para onde fugir na 1ª fileira." },
    // ---------- Mate em 2 ----------
    { n: 2, title: "Escada de torres", fen: "7k/8/8/8/8/8/R7/1R4K1 w - - 0 1", tip: "Uma torre fecha a 7ª fileira; a outra dá o mate na 8ª." },
    { n: 2, title: "Escada das pretas", fen: "1r4k1/r7/8/8/8/8/8/7K b - - 0 1", tip: "As duas torres pretas empurram o rei branco para a beira." },
    { n: 2, title: "Torre e rei", fen: "k7/8/2K5/8/8/8/8/7R w - - 0 1", tip: "Primeiro aproxime o rei (sem afogar!). Depois a torre dá o mate." },
    { n: 2, title: "Torres dobradas", fen: "1r4k1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1", tip: "Entregue uma torre: quando a torre preta tomar, a segunda dá o mate." },
    { n: 2, title: "Sacrifício de dama", fen: "3rr1k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1", tip: "Às vezes vale entregar a dama para abrir caminho à torre." },
    { n: 2, title: "Sacrifício das pretas", fen: "4r1k1/4qppp/8/8/8/8/5PPP/3RR1K1 b - - 0 1", tip: "A mesma ideia com as pretas: dama na frente, torre atrás." },
    { n: 2, title: "Mate de Philidor", fen: "4r2k/6pp/7N/3Q4/8/8/8/6K1 w - - 0 1", tip: "Entregue a dama numa casa que o rei não pode tomar… e o cavalo faz o resto." },
    { n: 2, title: "Philidor das pretas", fen: "6k1/8/8/8/3q4/7n/6PP/4R2K b - - 0 1", tip: "O famoso mate sufocado, agora com as pretas." },
];
