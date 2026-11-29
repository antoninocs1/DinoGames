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
                ["🪘", "Atabaque"], ["🎼", "Partitura"], ["📻", "Rádio"], ["🎶", "Notas"], ["🎙️", "Microfone de rádio"], ["💿", "Disco"],
                ["🎚️", "Volume"], ["📢", "Megafone"], ["🪩", "Globo de luz"], ["🎭", "Teatro"], ["🎟️", "Ingresso"]]),
        },
        mar: {
            title: "Fundo do mar", icon: "🐠", kind: "igual",
            items: emojiDeck([["🐠", "Peixe tropical"], ["🐟", "Peixe"], ["🐡", "Baiacu"], ["🦈", "Tubarão"], ["🐳", "Baleia"], ["🐋", "Baleia azul"],
                ["🐬", "Golfinho"], ["🦭", "Foca"], ["🐙", "Polvo"], ["🦑", "Lula"], ["🦀", "Caranguejo"], ["🦞", "Lagosta"], ["🦐", "Camarão"],
                ["🐚", "Concha"], ["🪸", "Coral"], ["🐢", "Tartaruga"], ["🦦", "Lontra"], ["🐧", "Pinguim"], ["⚓", "Âncora"], ["⛵", "Veleiro"],
                ["🏝️", "Ilha"], ["🌊", "Onda"], ["🧜", "Sereia"], ["🤿", "Mergulho"]]),
        },
        transportes: {
            title: "Transportes", icon: "🚗", kind: "igual",
            items: emojiDeck([["🚗", "Carro"], ["🚕", "Táxi"], ["🚌", "Ônibus"], ["🚑", "Ambulância"], ["🚒", "Bombeiros"], ["🚓", "Polícia"],
                ["🚚", "Caminhão"], ["🚜", "Trator"], ["🏎️", "Carro de corrida"], ["🏍️", "Moto"], ["🚲", "Bicicleta"], ["🛴", "Patinete"],
                ["🚂", "Trem"], ["🚇", "Metrô"], ["🚁", "Helicóptero"], ["✈️", "Avião"], ["🚀", "Foguete"], ["🛸", "Disco voador"],
                ["🚢", "Navio"], ["⛵", "Veleiro"], ["🛶", "Canoa"], ["🎈", "Balão"], ["🚡", "Teleférico"], ["🛹", "Skate"]]),
        },
        esportes: {
            title: "Esportes", icon: "⚽", kind: "igual",
            items: emojiDeck([["⚽", "Futebol"], ["🏀", "Basquete"], ["🏐", "Vôlei"], ["🏈", "Futebol americano"], ["⚾", "Beisebol"], ["🎾", "Tênis"],
                ["🏓", "Pingue-pongue"], ["🏸", "Badminton"], ["🏒", "Hóquei"], ["🥊", "Boxe"], ["🥋", "Judô"], ["⛳", "Golfe"], ["🏹", "Arco e flecha"],
                ["🎳", "Boliche"], ["⛸️", "Patinação"], ["🎿", "Esqui"], ["🏄", "Surfe"], ["🏊", "Natação"], ["🚴", "Ciclismo"], ["🤸", "Ginástica"],
                ["🏆", "Troféu"], ["🥇", "Medalha"], ["🎯", "Dardos"], ["♟️", "Xadrez"]]),
        },
        comidas: {
            title: "Comidas e doces", icon: "🍕", kind: "igual",
            items: emojiDeck([["🍕", "Pizza"], ["🍔", "Hambúrguer"], ["🌭", "Cachorro-quente"], ["🍟", "Batata frita"], ["🌮", "Taco"], ["🍝", "Macarrão"],
                ["🍣", "Sushi"], ["🍳", "Ovo frito"], ["🥞", "Panqueca"], ["🧀", "Queijo"], ["🥐", "Croissant"], ["🍞", "Pão"], ["🍿", "Pipoca"],
                ["🍦", "Sorvete"], ["🍩", "Rosquinha"], ["🍪", "Biscoito"], ["🎂", "Bolo"], ["🧁", "Cupcake"], ["🍫", "Chocolate"], ["🍬", "Bala"],
                ["🍭", "Pirulito"], ["🍯", "Mel"], ["🥛", "Leite"], ["🧃", "Suco"]]),
        },
        casa: {
            title: "Coisas de casa", icon: "🏠", kind: "igual",
            items: emojiDeck([["🏠", "Casa"], ["🛏️", "Cama"], ["🛋️", "Sofá"], ["🪑", "Cadeira"], ["🚪", "Porta"], ["🪟", "Janela"],
                ["🛁", "Banheira"], ["🚿", "Chuveiro"], ["🧸", "Ursinho"], ["🪴", "Planta"], ["🕰️", "Relógio"], ["💡", "Lâmpada"], ["📺", "Televisão"],
                ["☎️", "Telefone"], ["📚", "Livros"], ["✏️", "Lápis"], ["✂️", "Tesoura"], ["🔑", "Chave"], ["☂️", "Guarda-chuva"], ["🧹", "Vassoura"],
                ["🧺", "Cesto"], ["🍽️", "Prato"], ["☕", "Xícara"], ["🎁", "Presente"]]),
        },
    };

    window.MEMORIA_DECKS = DECKS;
})();
