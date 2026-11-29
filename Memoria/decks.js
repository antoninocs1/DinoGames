/* =====================================================================
   Jogo da Memória — temas (baralhos)
   ---------------------------------------------------------------------
   O par são duas cartas iguais: cada item é { a: emoji, label: nome }.
   ===================================================================== */
(() => {
    "use strict";
    const emojiDeck = (list) => list.map(([emoji, name]) => ({ a: emoji, label: name }));

    const DECKS = {
        bichos: {
            title: "Bichos", icon: "🐶", kind: "igual",
            items: emojiDeck([["🐶", "Cachorro"], ["🐱", "Gato"], ["🐰", "Coelho"], ["🦊", "Raposa"], ["🐻", "Urso"], ["🐼", "Panda"],
                ["🐨", "Coala"], ["🐯", "Tigre"], ["🦁", "Leão"], ["🐮", "Vaca"], ["🐷", "Porco"], ["🐸", "Sapo"], ["🐵", "Macaco"],
                ["🐔", "Galinha"], ["🐧", "Pinguim"], ["🐢", "Tartaruga"], ["🐙", "Polvo"], ["🦋", "Borboleta"], ["🐝", "Abelha"],
                ["🐬", "Golfinho"], ["🦒", "Girafa"], ["🐘", "Elefante"], ["🦓", "Zebra"], ["🦉", "Coruja"]]),
        },
        frutas: {
            title: "Frutas e legumes", icon: "🍓", kind: "igual",
            items: emojiDeck([["🍎", "Maçã"], ["🍌", "Banana"], ["🍇", "Uva"], ["🍓", "Morango"], ["🍉", "Melancia"], ["🍍", "Abacaxi"],
                ["🥭", "Manga"], ["🍒", "Cereja"], ["🍑", "Pêssego"], ["🍐", "Pera"], ["🍋", "Limão"], ["🥝", "Kiwi"], ["🥥", "Coco"],
                ["🍊", "Laranja"], ["🍅", "Tomate"], ["🥑", "Abacate"], ["🥕", "Cenoura"], ["🌽", "Milho"], ["🥦", "Brócolis"],
                ["🍆", "Berinjela"], ["🥔", "Batata"], ["🌶️", "Pimenta"], ["🍄", "Cogumelo"], ["🥒", "Pepino"]]),
        },
        natureza: {
            title: "Dinos e natureza", icon: "🦖", kind: "igual",
            items: emojiDeck([["🦖", "Tiranossauro"], ["🦕", "Pescoçudo"], ["🌋", "Vulcão"], ["🥚", "Ovo"], ["🌴", "Palmeira"], ["🌵", "Cacto"],
                ["🌻", "Girassol"], ["🌙", "Lua"], ["⭐", "Estrela"], ["☀️", "Sol"], ["🌈", "Arco-íris"], ["⚡", "Raio"], ["❄️", "Neve"],
                ["🔥", "Fogo"], ["🌊", "Onda"], ["🍀", "Trevo"], ["🌍", "Terra"], ["☁️", "Nuvem"], ["🍁", "Folha"], ["🌷", "Tulipa"],
                ["🐚", "Concha"], ["💧", "Gota"], ["🌲", "Pinheiro"], ["🌺", "Hibisco"]]),
        },
        musica: {
            title: "Música", icon: "🎹", kind: "igual",
            items: emojiDeck([["🎹", "Piano"], ["🎸", "Guitarra"], ["🎺", "Trompete"], ["🥁", "Tambor"], ["🎻", "Violino"], ["🎷", "Saxofone"],
                ["🪕", "Banjo"], ["🪗", "Sanfona"], ["🎤", "Microfone"], ["🎧", "Fone"], ["🔔", "Sino"], ["🎵", "Nota"], ["📯", "Corneta"],
                ["🪘", "Atabaque"], ["🎼", "Partitura"], ["📻", "Rádio"]]),
        },
    };

    window.MEMORIA_DECKS = DECKS;
})();
