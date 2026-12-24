// Dados carregados diretamente pelo HTML, inclusive em file://.
// Cada fala é um par [personagem, texto].
window.angraRoteiro = {
  nomes: {victor:'Victor', mestre:'Mestre Pescador', zefa:'Dona Zefa', firmino:'Seu Firmino', lourdes:'Dona Lourdes', marina:'Marina'},
  objetivos: [
    'Acorde na areia do Bonfim',
    'Examine a fechadura da igrejinha',
    'Fale com o pescador no caminho do cais',
    'Pegue a vara reserva junto à canoa',
    'Pesque um peixe no cais do Bonfim',
    'Abra o jornal de bordo',
    'Faça a travessia até a Ilha Velha',
    'Partilhe o luau de Dona Zefa na praia',
    'Ajude os moradores da Ilha Velha'
  ],
  falas: {
    despertar:[
      ['victor','Argh... areia até dentro do bolso! E o gosto de sal na boca não quer sair.'],
      ['victor','Espera... aquela é a igrejinha do Bonfim! Mas onde foram parar a avenida, os postes, as casas?!'],
      ['victor','Essa neblina cheira a lenha velha e maresia antiga... Melhor dar uma olhada na porta da igreja.']
    ],
    porta:[
      ['victor','É a fachada do Bonfim mesmo, cada pedra! Só que essa fechadura de ferro... nunca vi nada tão antigo.'],
      ['victor','Trancada por dentro, nem sinal de vida. Tem um pescador lá na ponta do caminho do cais — talvez ele saiba que lugar é esse!']
    ],
    fechada:[
      ['victor','Continua trancada a sete chaves. Quem sabe a resposta não está lá na ilha...']
    ],
    mestre:[
      ['mestre','Hmph... acordou, finalmente! O mar é teimoso, rapaz: devolve todo mundo na areia uma hora ou outra.'],
      ['victor','Com licença, senhor! Onde é que eu vim parar? Isso parece o Bonfim, só que... tudo mudou!'],
      ['mestre','Parece, né? Talvez o tempo aqui ande no compasso da maré, e não do relógio da cidade.'],
      ['mestre','Escuta: minha vara reserva tá encostada lá perto da canoa. Traz pra cá que a água gosta de ensinar a quem sabe escutar!']
    ],
    vara:[
      ['victor','Achei a vara! Que madeira leve... levo até o senhor, mestre?'],
      ['mestre','Não, garoto. Essa agora é sua! A baía e o mar nunca negam um primeiro peixe pra quem tem paciência.'],
      ['mestre','Mira na água aberta, bem longe da pedra, e lança. Quando a boia afundar de vez — puxa! Se a linha cantar demais, dá folga. Quero ver o que você tira daí!']
    ],
    dica:[
      ['mestre','Olho vivo na boia, rapaz! Mira na água funda e calma; quando afundar de verdade, fisga sem medo!']
    ],
    dicas:[
      'Mestre: “Boia quieta demais? Recolhe devagar e joga um pouco mais longe, lá onde o azul escurece!”',
      'Mestre: “Abre a mochila e põe uma isca! Peixe curioso não perde tempo com anzol vazio.”',
      'Mestre: “Paciência também pesca, garoto. Espera o mergulho firme da boia antes de fisgar!”'
    ],
    peixe:[
      ['victor','Peguei! Nossa, nunca senti o braço tremer tanto! O senhor sempre pesca aqui sozinho?'],
      ['mestre','Sozinho nunca — quem conhece o vento nunca fica só. Eu moro nesse tempo, rapaz. É diferente.'],
      ['mestre','Leva este jornal de bordo. O que a água apaga da memória, a tinta guarda. E vai: a canoa espera no fim do cais pra te levar até a Ilha Velha!']
    ],
    chegada:[
      ['marina','Ih, gente! Olha só a roupa diferente desse moço! Você caiu do céu ou veio nadando?!'],
      ['victor','Oi! Eu vim de Angra... Angra dos Reis. Alguém conhece esse nome?'],
      ['firmino','Angra? Rapaz, isso soa mais como nome de baleeira velha do que de terra firme!'],
      ['lourdes','Que curioso... eu guardo cada carta náutica desde menininha e não tenho esse ponto no mapa.'],
      ['zefa','Parem de atazanar o menino com pergunta! Come primeiro, conta história depois — preparei um luau quentinho lá na praia perto da fogueira!']
    ],
    mesa:[
      ['zefa','Senta aqui nesse banquinho, meu filho! Tem moqueca fumegando, farofa dourada, peixe na brasa, banana-da-terra e coco gelado.'],
      ['victor','Que cheiro maravilhoso, Dona Zefa! Mas... e aquele prato vazio na ponta? Falta mais alguém pra chegar?'],
      ['zefa','É do meu marido, Antônio. Ele saiu pro mar grande antes da tempestade... mas já vem.'],
      ['marina','A gente não diz nada, mas ela arruma esse prato e enche o copo dele todo santo dia!'],
      ['zefa','Deixa de conversa, Marina! Agora que tá de barriga cheia, dá um passeio pelas casas da vila — todo mundo tá precisando de uma mãozinha!']
    ],
    espera:[
      ['zefa','A moqueca tá esfriando lá no luau da praia, rapaz! Corre pra mesa perto da fogueira antes que os siris cheguem primeiro!']
    ],
    viagem:[
      ['mestre','A maré virou a nosso favor. A canoa tá pronta no fim do cais — boa travessia pra Ilha Velha, rapaz!']
    ],
    final:[
      ['zefa','Gente, olhem só pra isso... a vila inteira tá rindo de novo desde que você chegou!'],
      ['firmino','As tábuas tão firmes, o sal acertou o caldo e as histórias voltaram a correr pela rua.'],
      ['lourdes','Escrevi o seu nome no caderno da escola, Victor — pra ninguém esquecer quem ligou dois tempos com uma linha de pesca.'],
      ['marina','E sabe o que é mais legal? Quando você subir até o topo da cachoeira, dá pra ver o mar inteiro onde o Antônio deve estar navegando...'],
      ['zefa','Obrigada, meu filho. Vila Velha sempre vai ter um lugar aceso pra você no luau da praia!']
    ]
  },
  tarefas: {
    zefa:['A pitada que falta','Busque o sal no cais e leve até Dona Zefa.','Ai, menino, esqueci meu saquinho de sal grosso lá na ponta do cais! Traz pra mim antes que o caldo perca a alma?','Agora sim, tá um primor! Chega mais perto e prova esse caldo — segredo de três gerações!','Saquinho de sal',437.2,89],
    firmino:['O som da madeira','Traga a tábua seca perto do estaleiro.','Ó, rapaz! Me ajuda aqui: deixei uma tábua seca de cedro encostada lá no estaleiro, no fim da rua leste! Meus joelhos já não gostam mais de caminhar tanto!','Toc, toc! Escutou esse som oco e bonito? Madeira seca canta quando é boa de verdade. Valeu, parceiro!','Tábua seca',535.2,139.2],
    lourdes:['A chamada','Recolha a caixa de giz na porta da escolinha.','Ah, você pode me fazer uma gentileza? Deixei cair minha caixa de giz bem no caminho da minha casa-escola. E se as crianças aparecerem hoje sem data no quadro?','Que alívio! Muito obrigada, meu bem. Agora posso escrever o dia direitinho — até parece que o tempo voltou a andar!','Caixa de giz',465.0,138.6],
    marina:['Recado da maré','Ache a concha brilhante junto ao trapiche.','Ei! Você é rápido, né? Vi uma concha rosa brilhando bem na beirada do trapiche! Traz pra mim antes que a onda leve embora?','Uau, olha só esse brilho! Encosta no ouvido... tá ouvindo? Tem um oceano inteiro sussurrando aqui dentro!','Concha',438.85,90.6]
  }
};
