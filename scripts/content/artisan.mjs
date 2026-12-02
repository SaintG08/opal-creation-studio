// Draft texts for craftsmen and building trades (joiner, plumber, electrician, painter, roofer, gardener…).
// The trade word comes from the configurator ("Menuisier à Forest"); prices and references stay with the client.
import { fiche } from './util.mjs';

export const match = /menuis|[ée]b[ée]nist|plomb|[ée]lectric|chauff|sanitaire|ma[çc]on|peint|couvr|toitur|carrel|charpent|r[ée]nov|b[âa]timent|construct|jardin|paysag|[ée]lagu|serrur|vitri|parquet|cuisinist|isolat|d[ée]m[ée]nag|ferronn|soudeur|plafonn|fa[çc]ad|artisan|terrass|chape|enduit|ramon|store|ch[âa]ssis|volet|domoti|piscin/i;

export default function artisan(ctx) {
  const { company, trade, tradeLower, at, city, near } = ctx;
  const garden = /jardin|paysag|[ée]lagu|terrass|piscin/i.test(trade);

  return {
    tagline: trade.length <= 30 ? trade : 'Artisan',
    seo: {
      title: `${company} · ${trade}${at}`,
      description: `${trade}${at} : travaux neufs, rénovation et dépannage. Visite et devis gratuits, un seul interlocuteur du premier rendez-vous à la fin du chantier.`,
    },
    hero: {
      kicker: city ? `${trade} · ${city}` : trade,
      title: 'Des travaux bien faits, au prix annoncé.',
      text: `Chez ${company}, nous suivons votre chantier du premier rendez-vous à la dernière finition. Vous savez à l'avance ce qui sera fait, quand, et pour quel prix.`,
      image_alt: garden ? 'Jardin terminé, allées et plantations' : 'Chantier terminé, vue d\'ensemble de la pièce',
      cta: { label: 'Demander un devis gratuit', href: 'page:contact' },
      cta2: { label: 'Voir nos services', href: 'page:services' },
    },
    promises: [
      { title: 'Visite et devis gratuits', text: 'Nous venons voir sur place, puis nous vous remettons un devis écrit qui détaille chaque poste.' },
      { title: 'Un seul interlocuteur', text: 'La même personne suit votre dossier du premier appel à la réception des travaux.' },
      { title: 'Un chantier propre', text: garden ? 'Déchets verts évacués, allées balayées : nous partons quand tout est net.' : 'Protections posées avant de commencer, lieux rangés chaque soir, nettoyage à la fin.' },
    ],
    offer: {
      kind: 'services',
      title: 'Nos services',
      intro: `Nous intervenons chez les particuliers comme chez les professionnels, ${near}. Chaque chantier commence par une visite et un devis écrit.`,
      groups: [
        { name: 'Travaux neufs', items: [
          fiche('travaux-neufs', garden ? 'Création de jardin' : 'Travaux neufs', garden ? 'Un jardin dessiné pour votre terrain, planté et prêt à vivre.' : 'Une installation pensée pour votre lieu, posée dans les règles de l\'art.', [
            garden
              ? 'Nous commençons par une visite : exposition, nature du sol, usage du jardin, temps que vous voulez y consacrer. À partir de là, nous vous proposons un plan et une liste de plantations adaptées.'
              : `Nous commençons par une visite pour comprendre votre besoin et relever les mesures. Vous recevez ensuite un devis détaillé, avec les matériaux proposés et le planning des travaux.`,
            garden
              ? 'Les travaux suivent le plan validé ensemble, à la bonne saison pour les plantations. Nous vous laissons un mode d\'emploi simple pour l\'arrosage et l\'entretien des premiers mois.'
              : `Une fois le devis signé, nous réservons les dates et nous commandons le matériel. Le jour venu, nous protégeons les lieux, nous réalisons les travaux, puis nous faisons le tour du chantier avec vous avant de partir.`,
          ], garden
            ? ['Plan et liste de plantations', 'Plantes adaptées à votre sol', 'Travaux à la bonne saison', 'Conseils d\'entretien écrits']
            : ['Visite et relevé de mesures', 'Choix des matériaux expliqué', 'Planning fixé avant de commencer', 'Réception des travaux avec vous']),
          { name: 'Conseil et choix des matériaux', desc: 'Nous vous montrons les options et leurs différences, prix compris' },
        ] },
        { name: 'Rénovation', items: [
          fiche('renovation', garden ? 'Rénovation de jardin' : 'Rénovation', garden ? 'Redonner vie à un jardin fatigué, sans tout recommencer.' : 'Remettre à neuf ce qui a vieilli, en gardant ce qui peut l\'être.', [
            garden
              ? 'Pelouse clairsemée, haies trop hautes, massifs envahis : nous faisons le point sur ce qui peut être sauvé et ce qui gagnerait à être remplacé.'
              : `Une rénovation commence par un état des lieux honnête : ce qui doit être remplacé, ce qui peut être réparé, et ce que cela changera pour vous. Nous vous donnons les deux options quand elles existent.`,
            garden
              ? 'Vous recevez un devis par étapes : vous pouvez tout faire d\'un coup ou étaler les travaux sur plusieurs saisons.'
              : 'Les travaux sont organisés pour limiter la gêne au quotidien. Si vous habitez sur place, nous convenons ensemble des horaires et des pièces à libérer.',
          ], garden
            ? ['Diagnostic du jardin existant', 'Devis par étapes', 'Taille et remise en forme', 'Évacuation des déchets verts']
            : ['État des lieux avant devis', 'Réparer quand c\'est possible', 'Gêne limitée si vous habitez sur place', 'Nettoyage en fin de chantier']),
          { name: 'Remise en état', desc: 'Après un dégât des eaux, un déménagement ou une location' },
        ] },
        { name: garden ? 'Entretien' : 'Dépannage et entretien', items: [
          fiche('depannage', garden ? 'Entretien régulier' : 'Dépannage et entretien', garden ? 'Tonte, taille et soins de saison, à la fréquence qui vous convient.' : 'Une réparation rapide, un entretien qui évite la prochaine panne.', [
            garden
              ? 'Nous passons à la fréquence convenue pour tondre, tailler, désherber et préparer le jardin à chaque saison. Vous n\'avez rien à prévoir, même en votre absence.'
              : `Pour un problème urgent, appelez-nous : nous vous disons tout de suite quand nous pouvons passer et ce que coûte le déplacement.`,
            garden
              ? 'Un petit rapport après chaque passage vous dit ce qui a été fait et ce qui est prévu la fois suivante.'
              : 'Pour éviter les mauvaises surprises, nous proposons aussi un entretien régulier. Nous vous rappelons quand il est temps, et nous signalons ce qui mérite d\'être surveillé.',
          ], garden
            ? ['Fréquence au choix', 'Passages même en votre absence', 'Compte rendu après chaque visite', 'Déchets verts évacués']
            : ['Prix du déplacement annoncé au téléphone', 'Pièces courantes dans le véhicule', 'Entretien régulier sur demande', 'Facture détaillée sur place']),
          { name: 'Petites réparations', desc: garden ? 'Clôture, arrosage, bordures' : 'Ce qui coince, ce qui fuit, ce qui ne ferme plus' },
        ] },
      ],
    },
    about: {
      title: `${company}, ${garden ? 'des jardins' : 'des chantiers'} suivis de près`,
      text: [
        'Avant des travaux, on craint souvent la même chose : un prix qui grimpe, un chantier qui traîne, un artisan qu\'on n\'arrive plus à joindre. Notre façon de travailler répond à chacune de ces craintes.',
        'Le devis détaille chaque poste. Le planning est fixé avant de commencer, et nous vous prévenons si quelque chose change. Pendant le chantier, vous avez un seul numéro à appeler, et quelqu\'un répond.',
        `Nous travaillons ${near}, où beaucoup de nos clients viennent par le bouche-à-oreille. C'est la meilleure raison de bien faire chaque chantier, et de laisser les lieux propres.`,
      ],
      image_alt: garden ? 'L\'équipe au travail dans un jardin' : `L'équipe de ${company} au travail`,
    },
    gallery: {
      title: 'Réalisations',
      alts: garden
        ? ['Jardin terminé, vue d\'ensemble', 'Massif fleuri au printemps', 'Allée en pierre naturelle', 'Haie taillée', 'Terrasse et plantations', 'Avant et après une rénovation']
        : ['Chantier terminé, vue d\'ensemble', 'Détail d\'une finition', 'Pièce avant les travaux', 'La même pièce après les travaux', 'L\'équipe au travail', 'Matériaux utilisés'],
    },
    faq: [
      { q: 'La visite et le devis sont-ils payants ?', a: 'Non, la visite et le devis sont gratuits et sans engagement. Le devis est écrit et détaille chaque poste.' },
      { q: 'Quels sont vos délais ?', a: 'Ils dépendent de la saison et de la taille du chantier. Nous vous donnons une date de début et une durée dans le devis, et nous nous y tenons.' },
      { q: 'Dans quelle zone intervenez-vous ?', a: `Nous travaillons ${near}. Pour un chantier plus éloigné, demandez-nous : c'est souvent possible.` },
      { q: 'Fournissez-vous les matériaux ?', a: 'Oui, nous commandons les matériaux et nous les livrons sur le chantier. Si vous préférez fournir certains éléments vous-même, nous l\'indiquons dans le devis.' },
      { q: 'Faut-il être présent pendant les travaux ?', a: 'Pas forcément. Nous convenons ensemble de la remise des clés et d\'un point régulier par téléphone ou par photo.' },
      { q: 'Comment se passe le paiement ?', a: 'Un acompte à la signature du devis, puis le solde à la fin du chantier, après la réception des travaux avec vous. Tout est écrit dans le devis.' },
    ],
    prices: {
      intro: 'Chaque chantier est différent : le prix définitif figure toujours dans un devis écrit. Voici nos repères.',
      items: [
        { name: 'Visite et devis', price: 'Gratuit', unit: 'sans engagement', text: 'Nous venons voir, puis nous vous envoyons un devis détaillé.', features: ['Relevé sur place', 'Devis écrit poste par poste'] },
        { name: garden ? 'Entretien' : 'Dépannage', unit: garden ? 'le passage' : 'déplacement et première heure', text: garden ? 'Tonte, taille et désherbage.' : 'Pour les petites interventions.', features: garden ? ['Fréquence au choix', 'Déchets évacués'] : ['Prix annoncé au téléphone', 'Facture détaillée'] },
        { name: 'Travaux neufs et rénovation', price: 'Sur devis', unit: 'selon le chantier', text: 'Le prix dépend des mesures et des matériaux choisis.', features: ['Planning fixé à l\'avance', 'Réception des travaux avec vous'] },
      ],
      note: 'Prix TVA comprise. Pour les habitations de plus de dix ans, un taux de TVA réduit peut s\'appliquer : nous vérifions avec vous.',
    },
    team: { role: garden ? 'Responsable des chantiers' : 'Responsable de l\'atelier et des chantiers', text: 'Vous reçoit pour la visite, établit le devis et suit votre chantier jusqu\'au bout.' },
    news: [
      { title: 'Notre nouveau site est en ligne', text: 'Vous y trouverez nos services, des exemples de chantiers et un formulaire pour demander votre devis en quelques minutes.' },
      garden
        ? { title: 'Préparer son jardin pour l\'hiver', text: 'Fin d\'automne, c\'est le moment de pailler les massifs, de protéger les plantes fragiles et de vider les arrivées d\'eau extérieures. Un passage suffit souvent pour tout faire.' }
        : { title: 'Quand faut-il prévoir ses travaux ?', text: 'Les agendas se remplissent vite au printemps. Pour des travaux à la belle saison, demandez votre devis dès l\'hiver : vous aurez le choix des dates.' },
    ],
    ticker: [trade, 'Devis gratuit', garden ? 'Création' : 'Travaux neufs', 'Rénovation', garden ? 'Entretien' : 'Dépannage', city || 'Un seul interlocuteur'],
    shop: { intro: 'Quelques produits et bons cadeaux à commander en ligne.', note: 'Retrait sur rendez-vous ou remise lors d\'un passage sur chantier.' },
    hoursNote: 'Visites chez vous sur rendez-vous, aussi en dehors de ces heures si besoin.',
    contact: { text: 'Décrivez votre projet en quelques lignes, avec des mesures approximatives si vous les avez. Nous vous répondons rapidement pour fixer une visite.' },
    shotList: { hero: 'un chantier terminé, bien éclairé', about: 'l\'équipe au travail' },
    areas: city ? [city] : [],
    tradeWord: tradeLower,
  };
}
