// Draft texts for hair salons, barbers, beauty institutes and well-being (massage, spa).
// Prices, durations and reviews stay with the client: the check asks for them before delivery.
import { fiche } from './util.mjs';

export const match = /coiff|barbi|cheveu|beaut|esth[ée]ti|ongle|manucur|p[ée]dicur|spa\b|massage|masseu|bien-[êe]tre|maquill|cils|sourcil|institut|soins?\b|onglerie|[ée]pilation|hammam|sauna|r[ée]flexo|yoga|sophro/i;

export default function beaute(ctx) {
  const { company, trade, at, city, booking } = ctx;
  const hair = /coiff|barbi|cheveu/i.test(trade);
  const book = booking ? { label: 'Prendre rendez-vous', href: 'booking' } : { label: hair ? 'Appeler le salon' : 'Nous appeler', href: 'tel' };
  const ours = hair ? 'notre salon' : 'notre institut';

  const offer = hair ? {
    kind: 'services',
    title: 'Prestations',
    intro: 'Les prix comprennent le shampoing et le coiffage. Pour les cheveux longs ou épais, un supplément peut s\'appliquer : nous vous l\'annonçons toujours avant de commencer.',
    groups: [
      { name: 'Coupes', items: [
        fiche('coupe', 'Coupe et brushing', 'Une coupe adaptée à votre visage, à vos cheveux et à votre quotidien.', [
          'Nous commençons par regarder vos cheveux au naturel : leur sens, leur épaisseur, la façon dont ils tombent. Puis nous parlons de vos habitudes : le temps que vous y passez le matin, si vous les attachez, si vous les séchez à l\'air libre.',
          'La coupe suit ce que nous avons décidé ensemble, et le brushing vous montre comment la coiffer chez vous. Si un détail vous gêne dans les jours qui suivent, dites-le-nous : nous trouvons une solution ensemble.',
        ], ['Diagnostic avant chaque coupe', 'Shampoing et soin adaptés', 'Brushing et conseils de coiffage', 'Produits recommandés seulement si vous en avez besoin']),
        { name: 'Coupe homme', desc: 'Ciseaux ou tondeuse, finitions à la nuque' },
        { name: 'Coupe enfant', desc: 'Pour les moins de 12 ans' },
        { name: 'Brushing seul', desc: 'Lisse, wavy ou volume' },
      ] },
      { name: 'Couleur', items: [
        fiche('couleur', 'Couleur', 'Couvrir les cheveux blancs, raviver une teinte ou changer franchement.', [
          'Avant toute couleur, nous faisons le point sur l\'histoire de vos cheveux : anciennes colorations, henné, décolorations. C\'est ce qui permet d\'annoncer un résultat réaliste, puis de l\'obtenir.',
          'Nous choisissons la teinte à la lumière du jour et nous vous expliquons comment la faire durer : fréquence des retouches, shampoings à privilégier, gestes à éviter.',
        ], ['Diagnostic de l\'historique de vos cheveux', 'Teinte choisie à la lumière naturelle', 'Test de tolérance sur demande', 'Conseils d\'entretien entre deux rendez-vous']),
        fiche('balayage', 'Balayage et reflets', 'Des reflets posés à la main, pour un éclaircissement naturel qui repousse en douceur.', [
          'Le balayage éclaircit certaines mèches à main levée, là où la lumière toucherait naturellement vos cheveux. Le résultat est plus doux qu\'une coloration complète, et la repousse se voit beaucoup moins.',
          'Comptez un rendez-vous plus long : la pose, le temps de pause, puis la patine qui ajuste le reflet. Nous vous indiquons la durée et le prix exacts lors du diagnostic.',
        ], ['Éclaircissement sur mesure', 'Patine comprise pour ajuster le reflet', 'Repousse discrète, entretien espacé', 'Durée et prix annoncés avant de commencer']),
        { name: 'Patine ou gloss', desc: 'Pour raviver le reflet entre deux couleurs' },
      ] },
      { name: 'Soins et occasions', items: [
        { name: 'Soin profond', desc: 'Masque adapté et massage du cuir chevelu' },
        { name: 'Coiffure de cérémonie', desc: 'Chignon ou attache, essai conseillé avant le jour J' },
      ] },
    ],
  } : {
    kind: 'services',
    title: 'Soins',
    intro: 'Chaque soin commence par quelques questions, pour l\'adapter à votre peau et à vos envies du jour. Les durées indiquées comprennent l\'installation.',
    groups: [
      { name: 'Visage', items: [
        fiche('soin-visage', 'Soin du visage', 'Nettoyer, apaiser, hydrater : un soin choisi selon l\'état de votre peau le jour même.', [
          'Nous observons d\'abord votre peau à la loupe et en lumière naturelle, puis nous choisissons le soin : nettoyage en profondeur, hydratation, éclat ou apaisement des rougeurs.',
          'Le soin se termine par un massage du visage et des conseils simples pour la maison. Nous ne vous proposons un produit que s\'il répond vraiment à ce que nous avons vu.',
        ], ['Diagnostic de peau avant chaque soin', 'Massage du visage inclus', 'Produits adaptés aux peaux sensibles', 'Conseils pour la routine à la maison']),
        { name: 'Nettoyage de peau', desc: 'Pour retrouver un grain de peau net' },
      ] },
      { name: 'Corps', items: [
        fiche('massage', 'Massage relaxant', 'Un massage du corps à l\'huile chaude, pour relâcher les tensions.', [
          'Avant de commencer, nous vous demandons où se logent vos tensions et la pression que vous aimez. Le massage s\'adapte à ce que vous nous dites, et vous pouvez nous arrêter à tout moment.',
          'La cabine est chauffée, la musique douce, le téléphone reste dehors. Prévoyez quelques minutes après le soin pour boire une infusion avant de repartir.',
        ], ['Pression adaptée à vos envies', 'Huiles neutres ou parfumées au choix', 'Cabine chauffée et calme', 'Infusion offerte après le soin']),
        { name: 'Gommage du corps', desc: 'Pour une peau douce, idéal avant l\'été' },
      ] },
      { name: 'Mains, pieds et regard', items: [
        fiche('mains-et-pieds', 'Beauté des mains et des pieds', 'Limage, cuticules, soin et pose de vernis classique ou semi-permanent.', [
          'Nous prenons soin de la forme et de la santé des ongles avant tout : limage, travail des cuticules, puis un soin hydratant des mains ou des pieds.',
          'Vous choisissez ensuite la finition, du vernis classique au semi-permanent. Nous vous indiquons combien de temps elle tiendra et comment l\'entretenir.',
        ], ['Matériel désinfecté entre chaque cliente et chaque client', 'Soin hydratant inclus', 'Vernis classique ou semi-permanent', 'Dépose soigneuse, sans abîmer l\'ongle']),
        { name: 'Rehaussement de cils', desc: 'Un regard ouvert pendant plusieurs semaines' },
        { name: 'Épilation des sourcils', desc: 'Forme dessinée avec vous' },
      ] },
    ],
  };

  return {
    tagline: trade.length <= 30 ? trade : hair ? 'Coiffure et couleur' : 'Soins et bien-être',
    seo: {
      title: `${company} · ${trade}${at}`,
      description: hair
        ? `${trade}${at} : coupes sur mesure, couleur, balayage et soins, avec un vrai diagnostic avant chaque prestation.`
        : `${trade}${at} : soins du visage, massages, beauté des mains et du regard, dans un lieu calme et à votre écoute.`,
    },
    hero: {
      kicker: city ? `${trade} · ${city}` : trade,
      title: hair ? 'Une coupe pensée pour vous, et facile à vivre.' : 'Un moment pour vous, sans vous presser.',
      text: hair
        ? `Chez ${company}, chaque rendez-vous commence par un vrai échange : ce que vous aimez, ce que vos cheveux supportent, le temps que vous voulez y passer le matin. Ensuite seulement, nous coupons.`
        : `${company} vous accueille dans un lieu calme, pour des soins faits avec attention. Chaque rendez-vous commence par quelques questions, pour que le soin réponde vraiment à ce dont vous avez besoin.`,
      image_alt: hair ? 'Intérieur lumineux du salon, fauteuil et miroir' : 'Cabine de soin baignée de lumière douce',
      cta: book,
      cta2: { label: hair ? 'Voir les prestations' : 'Voir les soins', href: 'page:services' },
    },
    promises: hair ? [
      { title: 'Un vrai diagnostic', text: 'Avant chaque prestation, nous prenons le temps de regarder vos cheveux et de vous écouter.' },
      { title: 'Le prix annoncé', text: 'Vous connaissez le prix avant que nous commencions. Pas de supplément découvert à la caisse.' },
      { title: 'Des conseils pour la maison', text: 'Nous vous montrons comment coiffer votre coupe chez vous, avec ce que vous avez déjà.' },
    ] : [
      { title: 'À votre écoute', text: 'Chaque soin commence par quelques questions : votre peau, vos envies, ce que vous voulez éviter.' },
      { title: 'Des produits choisis', text: 'Nous travaillons avec des gammes que nous connaissons bien, adaptées aux peaux sensibles.' },
      { title: 'Le temps qu\'il faut', text: 'Les rendez-vous sont espacés : vous ne croisez personne qui attend, et rien n\'est fait à la hâte.' },
    ],
    offer,
    about: {
      title: hair ? `${company}, un salon à taille humaine` : `${company}, une parenthèse de calme`,
      text: hair ? [
        `Chez ${company}, nous préférons prendre moins de rendez-vous et bien les faire. Vous êtes accueilli à l'heure, et la personne qui vous coiffe s'occupe de vous du shampoing au coiffage.`,
        'Nous aimons expliquer ce que nous faisons : pourquoi cette longueur, pourquoi ce reflet, comment garder la coupe belle jusqu\'au prochain rendez-vous.',
        `Que vous veniez pour un simple rafraîchissement ou pour changer de tête, nous serons heureux de vous recevoir dans ${ours}${at}.`,
      ] : [
        `Nous avons pensé ${company} comme un lieu où l'on ralentit. Les cabines sont calmes, la lumière douce, et chaque soin prend le temps qu'il faut.`,
        'Nous vous expliquons ce que nous faisons et pourquoi. Vous repartez avec une peau bien traitée et quelques gestes simples à reproduire chez vous.',
        `Que vous veniez pour un soin ponctuel ou pour un suivi régulier, nous serons heureux de vous accueillir dans ${ours}${at}.`,
      ],
      image_alt: hair ? 'Coiffeuse au travail dans le salon' : 'Esthéticienne préparant un soin',
    },
    gallery: {
      title: hair ? 'Quelques réalisations' : 'L\'institut en images',
      alts: hair
        ? ['Coupe courte structurée', 'Balayage blond naturel', 'Boucles travaillées au fer', 'Le bac à shampoing', 'Couleur cuivrée', 'Le salon']
        : ['La cabine de soin', 'Soin du visage en cours', 'Beauté des mains', 'Produits de soin utilisés', 'L\'accueil de l\'institut', 'Massage relaxant'],
    },
    faq: [
      { q: 'Faut-il prendre rendez-vous ?', a: booking ? 'Oui, c\'est le plus simple : réservez en ligne en une minute, ou appelez-nous.' : 'Oui, de préférence. Appelez-nous ou écrivez-nous : nous vous proposons un créneau qui vous convient.' },
      hair
        ? { q: 'La couleur couvre-t-elle les cheveux blancs ?', a: 'Oui. Lors du diagnostic, nous vous disons à l\'avance quel résultat attendre selon la proportion de cheveux blancs et votre teinte de départ.' }
        : { q: 'Les soins conviennent-ils aux peaux sensibles ?', a: 'Oui. Signalez-nous toute réaction passée : nous adaptons le soin et les produits, et nous faisons un test au préalable si besoin.' },
      { q: 'Et si je dois annuler ?', a: 'Prévenez-nous au moins 24 h à l\'avance : c\'est gratuit, et la place profite à quelqu\'un d\'autre.' },
      { q: 'Combien de temps dure un rendez-vous ?', a: hair ? 'Une coupe prend en général moins d\'une heure ; une couleur ou un balayage, davantage. Nous vous donnons la durée exacte en prenant rendez-vous.' : 'Cela dépend du soin. La durée est indiquée pour chaque prestation, et nous vous la confirmons en prenant rendez-vous.' },
      { q: 'Proposez-vous des bons cadeaux ?', a: `Oui, pour le montant ou la prestation de votre choix. Demandez-le à l'accueil ou écrivez-nous, nous le préparons pour vous.` },
      { q: 'Quels moyens de paiement acceptez-vous ?', a: 'Bancontact, les cartes de crédit, le paiement sans contact et les espèces.' },
    ],
    prices: {
      intro: hair ? 'Les tarifs de nos prestations les plus demandées. Le prix exact vous est toujours annoncé avant de commencer.' : 'Les tarifs de nos soins les plus demandés. Les forfaits se règlent en une fois et restent valables un an.',
      items: hair ? [
        { name: 'Coupe et brushing', unit: 'cheveux courts à mi-longs', text: 'Diagnostic, shampoing, coupe et coiffage.', features: ['Diagnostic compris', 'Conseils de coiffage'] },
        { name: 'Couleur', unit: 'à partir de', text: 'Racines ou coloration complète.', features: ['Diagnostic de l\'historique', 'Patine si nécessaire'] },
        { name: 'Balayage', unit: 'à partir de', text: 'Éclaircissement posé à la main.', features: ['Patine comprise', 'Durée annoncée à l\'avance'] },
      ] : [
        { name: 'Soin du visage', unit: 'la séance', text: 'Diagnostic, soin et massage du visage.', features: ['Adapté à votre peau', 'Conseils pour la maison'] },
        { name: 'Massage relaxant', unit: 'la séance', text: 'Massage du corps à l\'huile chaude.', features: ['Pression adaptée', 'Infusion offerte'] },
        { name: 'Forfait cinq séances', unit: 'le forfait', text: 'Pour un suivi régulier, à utiliser dans l\'année.', features: ['Rendez-vous planifiés avec vous', 'Valable un an'] },
      ],
      note: 'Prix TVA comprise. Le tarif exact vous est annoncé avant chaque prestation.',
    },
    team: { role: hair ? 'Coiffure et couleur' : 'Soins et accueil', text: 'Vous reçoit, vous écoute et vous conseille à chaque rendez-vous.' },
    news: [
      { title: 'Notre nouveau site est en ligne', text: `Vous y trouverez nos ${hair ? 'prestations' : 'soins'}, nos horaires et la façon la plus simple de prendre rendez-vous. Dites-nous ce que vous en pensez lors de votre prochaine visite.` },
      hair
        ? { title: 'Préparer ses cheveux pour l\'été', text: 'Soleil, chlore et sel dessèchent les longueurs. Un soin profond avant les vacances et un spray protecteur font déjà une grande différence : demandez-nous conseil lors de votre prochain rendez-vous.' }
        : { title: 'Prendre soin de sa peau en hiver', text: 'Le froid et le chauffage assèchent la peau. Une crème plus riche le soir et un soin hydratant en début de saison suffisent souvent : nous vous conseillons volontiers en cabine.' },
    ],
    ticker: hair ? ['Coupe sur mesure', 'Couleur', 'Balayage', 'Diagnostic offert', 'Conseils de coiffage', city || company] : ['Soins du visage', 'Massages', 'Mains et regard', 'Peaux sensibles', 'Bons cadeaux', city || company],
    shop: { intro: `Les produits que nous utilisons ${hair ? 'au salon' : 'à l\'institut'}, à commander en ligne et à retirer sur place.`, note: 'Retrait pendant nos heures d\'ouverture. Nous vous conseillons volontiers sur place.' },
    hoursNote: booking ? 'Uniquement sur rendez-vous, en ligne ou par téléphone.' : 'Uniquement sur rendez-vous, par téléphone ou par le formulaire de contact.',
    contact: { text: `Une question sur une prestation, un premier rendez-vous, un bon cadeau ? Écrivez-nous : nous vous répondons au plus vite.` },
    shotList: { hero: hair ? 'le salon, lumineux' : 'une cabine de soin', about: hair ? 'une coiffeuse ou un coiffeur au travail' : 'un soin en cours' },
  };
}
