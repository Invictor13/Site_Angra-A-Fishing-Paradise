// Registro de observação da Enciclopédia: toda a fauna de cenário do
// ecossistema do Bonfim — os encontros submarinos (encounters.js) e a
// vida da praia (beach-fauna.js). O jogador desbloqueia um verbete ao
// OBSERVAR o animal de perto; o diário guarda os ids já vistos em
// records.observed (ver journal.js e a migração em progression.js).
// radius = distância de observação (m) que destrava o registro.
export const FAUNA_REGISTRY=[
  {id:'maria-farinha',name:'Maria-farinha',radius:6,
    note:'Caranguejo-fantasma da areia seca. Sai da toca para pastar e, ao menor susto, corre de lado, veloz, de volta ao buraco.'},
  {id:'tatuira',name:'Tatuíra',radius:5,
    note:'Crustáceo miúdo da zona da espuma. Enterra-se com a onda e espia com as anteninhas enquanto a água recua.'},
  {id:'preguari',name:'Preguiari',radius:5,
    note:'Caramujo de concha laranja e pesada do fundo arenoso. Anda aos pulos, empurrando-se com o opérculo em foice.'},
  {id:'siri',name:'Siri-azul',radius:6,
    note:'Siri de águas rasas e do mangue. Nada de lado; apertado, encara com as pinças erguidas e se enterra deixando só os olhos de fora.'},
  {id:'crab',name:'Caranguejo',radius:6,
    note:'Caranguejo avermelhado do fundo, sempre apressado entre pedras e corais, com as pinças a postos.'},
  {id:'goia',name:'Goiá',radius:6,
    note:'Caranguejo das pedras: casco escuro e pinças douradas, dono das frestas onde a onda quebra.'},
  {id:'ermitao',name:'Caranguejo-ermitão',radius:6,
    note:'Mora de aluguel na concha vazia do preguiari. Quando o perigo encosta, ele fecha a porta — ele mesmo.'},
  {id:'linguado',name:'Linguado',radius:6,
    note:'Peixe achatado do fundo mole. Some na areia com os dois olhos de fora e foge ondulando se algo quase pisa nele.'},
  {id:'puffer',name:'Baiacu',radius:6,
    note:'Peixinho de fundo que, apertado, infla como um balão de espinhos para parecer bem maior.'},
  {id:'papagaio',name:'Peixe-papagaio',radius:6,
    note:'Raspa a alga das rochas com o bico de dentes fundidos, bicada após bicada, sem pressa.'},
  {id:'star',name:'Estrela-do-mar',radius:5,
    note:'Cinco braços pacientes sobre a areia e as rochas, à caça lenta do que a maré trouxer.'},
  {id:'urchin',name:'Ouriço-do-mar',radius:5,
    note:'Bola de espinhos entre as pedras. Defesa perfeita: todo o recife aprende a respeitar.'},
  {id:'anemone',name:'Anêmona',radius:5,
    note:'Flor que não é flor: tentáculos dançantes ancorados na rocha, pescando o que passar por perto.'},
  {id:'shoal',name:'Cardume',radius:9,
    note:'Nuvem viva de peixinhos que vira, brilha e foge como um só corpo.'},
  {id:'dolphin',name:'Golfinho',radius:10,
    note:'Visitante de mar aberto: salta, gira e acompanha quem navega pelas águas de Angra.'},
  {id:'shark',name:'Tubarão',radius:12,
    note:'Silhueta de mar aberto. Patrulha longe da costa, sem pressa e sem medo.'},
  {id:'whaleShark',name:'Tubarão-baleia',radius:14,
    note:'O gigante manso: maior peixe do mundo, filtrando plâncton nas passagens fundas do arquipélago.'},
];

export const faunaEntry=id=>FAUNA_REGISTRY.find(f=>f.id===id);

// Distância (m) a que observar o animal destrava o verbete dele.
export const faunaRadius=id=>faunaEntry(id)?.radius??6;
