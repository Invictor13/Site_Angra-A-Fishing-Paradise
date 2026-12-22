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
    'Partilhe a mesa de Dona Zefa',
    'Ajude os moradores da Ilha Velha'
  ],
  falas: {
    despertar:[['victor','Areia até dentro do bolso. E nada mais.'],['victor','Ué… aquela é a igrejinha do meu bairro. Mas cadê a rua? Cadê as casas?']],
    porta:[['victor','É o Bonfim mesmo. Só que essa fechadura… nunca vi uma tão antiga.'],['victor','Trancada. Tem um senhor lá fora. Talvez ele saiba.']],
    fechada:[['victor','Ainda trancada. A chave deve ter uma história também.']],
    mestre:[['mestre','Acordou. O mar devolve todo mundo uma hora ou outra.'],['victor','Senhor, onde é que eu tô? Isso aqui parece o Bonfim, mas…'],['mestre','Parece, né?'],['mestre','Minha vara reserva ficou perto da canoa. Vai buscar que eu te ensino o resto.']],
    vara:[['victor','Achei a vara! Levo até você, mestre?'],['mestre','Não. Essa aí é sua. Mira na água aberta e lança. Quando a boia afundar, fisga.'],['mestre','Recolhe devagar. Se a linha esticar demais, dá folga. Quero ver se você tira um peixe daí. Qualquer um serve.']],
    dica:[['mestre','Mira na água aberta, longe da pedra. Quando a boia afundar de vez, fisga.']],
    dicas:[
      'Mestre: “Boia quieta demais? Recolhe e lança de novo, um pouco mais longe.”',
      'Mestre: “Põe uma isca da mochila. Peixe sem isca é só conversa.”',
      'Mestre: “Espera a boia afundar de verdade antes de fisgar. Paciência também pesca.”'
    ],
    peixe:[['victor','Peguei! O senhor sempre pesca aqui?'],['mestre','Eu moro aqui. É diferente.'],['mestre','Leva este jornal. O que a água não guarda, a gente escreve. A canoa vai te levar até a Ilha Velha.']],
    chegada:[['marina','Olha a roupa dele! De onde você veio?'],['victor','De Angra. Angra dos Reis.'],['firmino','Angra... é nome de barco?'],['lourdes','Não tenho esse lugar nos meus mapas.'],['zefa','Come primeiro, delira depois. Vem, a mesa já está posta.']],
    mesa:[['zefa','Senta, meu filho. Tem caldo, farinha e banana da terra.'],['victor','E esse outro prato? Falta alguém?'],['zefa','Meu marido. Já vem.'],['marina','Ela põe esse prato todo dia.'],['zefa','Agora que comeu, vê se dá uma mão ao pessoal da vila.']],
    espera:[['zefa','Dona Zefa já pôs a mesa. Vai lá antes que esfrie!']],
    viagem:[['mestre','A maré está boa. A canoa espera por você no fim do cais.']]
  },
  tarefas: {
    zefa:['A pitada que falta','Busque o sal no cais e leve a Zefa.','Um punhadinho de sal do cais já me salva o almoço.','Agora sim. Prova o caldo.','Saquinho de sal',437.2,89],
    firmino:['O som da madeira','Traga a tábua seca da rua do estaleiro.','Rapaz, traz aquela tábua seca? Eu não ponho nem o tornozelo na água.','Toc, toc. Ouviu? Madeira boa responde.','Tábua seca',420,124],
    lourdes:['A chamada','Recolha o giz perto do caminho da escola.','Perdi o giz. E se a turma chegar hoje?','Obrigada. Já posso escrever a data no quadro.','Caixa de giz',449,137],
    marina:['Recado da maré','Ache a concha junto ao trapiche.','Você pega a concha que a maré deixou no trapiche?','Escuta. Tem um mar inteiro aqui dentro.','Concha',438.85,90.6]
  }
};
