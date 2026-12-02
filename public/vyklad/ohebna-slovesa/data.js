// Sady slov pro Kostky s ohebnými slovesy (ruština).
// Levá kostka = zájmena (vždy stejná), pravá kostka = infinitivy ze sady.
// Novou sadu přidáš dalším objektem v SETS: id (slug), verb (co žáci doplňují),
// meaning (česky), forms (tvary k nahlédnutí), answers (tvar pro každé zájmeno),
// infinitives (max. 6 – jeden na každou stěnu kostky).

export const PRONOUNS = ['я', 'ты', 'он', 'она', 'мы', 'они'];

export const SETS = [
  {
    id: 'dolzhen',
    verb: 'должен',
    meaning: 'muset, mít povinnost',
    forms: ['должен', 'должна', 'должно', 'должны'],
    answers: {
      я: 'должен / должна',
      ты: 'должен / должна',
      он: 'должен',
      она: 'должна',
      мы: 'должны',
      они: 'должны'
    },
    infinitives: ['читать', 'писать', 'учиться', 'работать', 'спать', 'отдыхать']
  },
  {
    id: 'hotet',
    verb: 'хотеть',
    meaning: 'chtít',
    forms: ['хочу', 'хочешь', 'хочет', 'хотим', 'хотите', 'хотят'],
    answers: { я: 'хочу', ты: 'хочешь', он: 'хочет', она: 'хочет', мы: 'хотим', они: 'хотят' },
    infinitives: ['читать', 'писать', 'учиться', 'работать', 'спать', 'отдыхать']
  },
  {
    id: 'moch',
    verb: 'мочь',
    meaning: 'moci, umět',
    forms: ['могу', 'можешь', 'может', 'можем', 'можете', 'могут'],
    answers: { я: 'могу', ты: 'можешь', он: 'может', она: 'может', мы: 'можем', они: 'могут' },
    infinitives: ['читать', 'писать', 'учиться', 'работать', 'спать', 'отдыхать']
  }
];
