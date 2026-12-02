// Draft texts for every other business (consulting, health, services, shops, associations…).
// Built around the trade the client typed in the configurator; the agent sharpens it with the brief.
import { fiche } from './util.mjs';

export default function generique(ctx) {
  const { company, trade, tradeLower, at, city, near, booking } = ctx;
  const meet = booking ? { label: 'Prendre rendez-vous', href: 'booking' } : { label: 'Nous contacter', href: 'page:contact' };

  return {
    tagline: trade.length <= 30 ? trade : 'Services',
    seo: {
      title: `${company} · ${trade}${at}`,
      description: `${trade}${at} : un premier échange pour comprendre votre besoin, une proposition claire, puis un suivi jusqu'au résultat.`,
    },
    hero: {
      kicker: city ? `${trade} · ${city}` : trade,
      title: 'Nous prenons le temps de comprendre, puis nous avançons avec vous.',
      text: `${company} vous accompagne avec une méthode simple : écouter votre besoin, vous proposer une solution claire, puis la mener jusqu'au bout. Vous savez à chaque étape où vous en êtes.`,
      image_alt: `${company}, l'accueil`,
      cta: meet,
      cta2: { label: 'Découvrir nos services', href: 'page:services' },
    },
    promises: [
      { title: 'Une vraie écoute', text: 'Le premier échange sert à comprendre votre situation, pas à vous vendre quelque chose.' },
      { title: 'Des réponses claires', text: 'Vous recevez une proposition écrite, avec ce qui est compris, le délai et le prix.' },
      { title: 'Un suivi après coup', text: 'Une fois le travail terminé, nous restons joignables pour vos questions.' },
    ],
    offer: {
      kind: 'services',
      title: 'Nos services',
      intro: 'Chaque collaboration commence par un échange. Voici comment nous travaillons, étape par étape.',
      groups: [
        { name: 'Pour commencer', items: [
          fiche('premier-rendez-vous', 'Premier rendez-vous', 'Un échange pour faire le point sur votre situation et vos attentes.', [
            'Le premier rendez-vous se fait sur place, chez vous ou en visioconférence, comme vous préférez. Nous vous posons des questions sur votre situation, ce que vous avez déjà essayé et ce que vous attendez.',
            'À la fin de l\'échange, nous vous disons franchement si nous pouvons vous aider et comment. Si ce n\'est pas le cas, nous vous orientons vers quelqu\'un de mieux placé.',
          ], ['Sur place, chez vous ou à distance', 'Sans engagement', 'Un avis franc sur ce qui est possible', 'Une orientation si nous ne sommes pas les mieux placés']),
          { name: 'Proposition écrite', desc: 'Ce qui est compris, le délai et le prix, noir sur blanc' },
        ] },
        { name: 'Notre accompagnement', items: [
          fiche('accompagnement', 'Accompagnement sur mesure', `Une prestation ${tradeLower === 'entreprise locale' ? 'adaptée' : `de ${tradeLower}`} construite autour de votre besoin.`, [
            'Nous construisons l\'accompagnement à partir de ce que vous nous avez dit : les étapes, le rythme, ce que vous recevez à chaque fois. Rien n\'est imposé d\'avance.',
            'À chaque étape, nous faisons le point avec vous. Si votre situation change en cours de route, nous adaptons la suite et nous vous disons ce que cela change pour le délai et le prix.',
          ], ['Étapes définies ensemble', 'Point régulier avec vous', 'Ajustements possibles en cours de route', 'Prix fixé à l\'avance pour chaque étape']),
          fiche('suivi', 'Suivi dans la durée', 'Rester disponible une fois le travail terminé.', [
            'Une fois la prestation terminée, nous restons joignables. Une question, un doute, un besoin qui évolue : vous savez à qui vous adresser.',
            'Pour celles et ceux qui le souhaitent, nous proposons aussi un suivi régulier, à un rythme convenu ensemble. Vous le gardez tant qu\'il vous est utile.',
          ], ['Joignable après la prestation', 'Suivi régulier sur demande', 'Rythme convenu ensemble', 'Sans engagement de durée']),
        ] },
      ],
    },
    about: {
      title: `${company}, ${tradeLower}${at}`,
      text: [
        `Nous avons créé ${company} avec une idée simple : vous offrir un service sérieux, expliqué clairement, par des personnes que vous pouvez joindre facilement.`,
        'Nous prenons le temps d\'écouter avant de proposer quoi que ce soit. Chaque proposition est écrite, chaque prix est annoncé, et nous vous tenons au courant à chaque étape.',
        `Nous travaillons ${near}, avec des particuliers comme avec des professionnels. Si vous avez une question, écrivez-nous : nous vous répondons personnellement.`,
      ],
      image_alt: `L'équipe de ${company}`,
    },
    gallery: {
      title: 'En images',
      alts: [`Les locaux de ${company}`, 'Un rendez-vous en cours', 'Le travail au quotidien', 'Détail de notre activité', 'L\'équipe', 'L\'accueil'],
    },
    faq: [
      { q: 'Comment se passe le premier rendez-vous ?', a: 'Nous faisons le point sur votre situation et vos attentes, sur place ou à distance. Vous repartez avec un avis clair sur ce que nous pouvons faire pour vous.' },
      { q: 'Combien cela coûte-t-il ?', a: 'Cela dépend de votre besoin. Après le premier échange, vous recevez une proposition écrite avec un prix ferme : vous décidez ensuite, sans pression.' },
      { q: 'Dans quelle zone intervenez-vous ?', a: `Nous travaillons ${near}, et à distance quand c'est possible.` },
      { q: 'Quels sont vos délais ?', a: 'Nous vous donnons un délai précis dans la proposition, selon votre demande et notre agenda du moment.' },
      { q: 'Travaillez-vous avec les professionnels ?', a: 'Oui, avec les particuliers comme avec les entreprises et les indépendants. La facture est établie à votre nom ou à celui de votre société.' },
      { q: 'Comment vous joindre rapidement ?', a: 'Par téléphone aux heures d\'ouverture, ou par le formulaire de contact : nous répondons à chaque message.' },
    ],
    prices: {
      intro: 'Nos repères de prix. Le montant exact figure toujours dans une proposition écrite.',
      items: [
        { name: 'Premier rendez-vous', unit: 'la séance', text: 'Pour faire le point et vous donner un avis franc.', features: ['Sur place ou à distance', 'Sans engagement'] },
        { name: 'Accompagnement', unit: 'selon le besoin', text: 'Les étapes et le prix sont fixés avec vous.', features: ['Proposition écrite', 'Point régulier'] },
        { name: 'Suivi', unit: 'par mois', text: 'Pour garder un contact régulier.', features: ['Rythme au choix', 'Sans engagement de durée'] },
      ],
      note: 'Prix TVA comprise, sauf mention contraire.',
    },
    team: { role: 'Fondation et direction', text: 'Vous reçoit au premier rendez-vous et reste votre interlocuteur jusqu\'au bout.' },
    news: [
      { title: 'Notre nouveau site est en ligne', text: 'Vous y trouverez nos services, la façon dont nous travaillons et tout ce qu\'il faut pour nous joindre.' },
      { title: 'Préparer votre premier rendez-vous', text: 'Notez avant de venir ce qui vous amène, ce que vous avez déjà essayé et ce que vous attendez. Ces quelques lignes nous font gagner un temps précieux, à vous comme à nous.' },
    ],
    ticker: [trade, 'Premier échange', 'Proposition écrite', 'Prix annoncé', 'Suivi', city || company],
    shop: { intro: 'Quelques prestations et bons cadeaux à commander en ligne.', note: 'Vous recevez la confirmation par e-mail dans la foulée.' },
    hoursNote: booking ? 'Sur rendez-vous, en ligne ou par téléphone.' : 'Sur rendez-vous, par téléphone ou par le formulaire de contact.',
    contact: { text: 'Expliquez-nous en quelques lignes ce qui vous amène. Nous vous répondons rapidement pour fixer un premier échange.' },
    shotList: { hero: 'vos locaux ou votre activité en situation', about: 'l\'équipe ou la personne qui reçoit les clients' },
    areas: city ? [city] : [],
    tradeWord: tradeLower,
  };
}
