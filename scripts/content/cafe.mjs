// Draft texts for cafés, restaurants and bakeries. Written for the visitor, in "nous" and "vous".
// Prices, hours and reviews are left to the client: the check asks for them before delivery.
import { fiche } from './util.mjs';

export const match = /caf[ée]|restaurant|resto\b|brunch|boulang|p[âa]tiss|bistro|brasserie|bar\b|bar à|traiteur|pizz|trattoria|cantine|salon de th[ée]|glacier|chocolat|snack|friterie|food|cuisine|tea ?room|coffee/i;

export default function cafe(ctx) {
  const { company, trade, tradeLower, at, city, booking, diamant } = ctx;
  const kind = /boulang|p[âa]tiss|chocolat/i.test(trade) ? 'boulangerie' : /restaurant|resto\b|bistro|brasserie|pizz|trattoria|cantine|cuisine|traiteur/i.test(trade) ? 'restaurant' : 'cafe';

  const hero = {
    cafe: { title: 'Le bon café, et tout ce qui va avec.', text: `Chez ${company}, nous préparons sur place ce que nous servons : viennoiseries du matin, assiettes du midi et cafés soignés. Installez-vous, nous nous occupons du reste.` },
    restaurant: { title: 'Une cuisine de saison, faite ici chaque jour.', text: `Chez ${company}, la carte suit le marché et tout est préparé dans notre cuisine. Une table pour un lunch rapide, un dîner entre amis ou une fête de famille : nous vous attendons.` },
    boulangerie: { title: 'Du pain qui a pris son temps.', text: `Chez ${company}, la pâte lève lentement et le four tourne dès l'aube. Pains, viennoiseries et pâtisseries sont faits ici, avec des farines que nous avons choisies.` },
  }[kind];

  const groups = {
    cafe: [
      { name: 'Cafés et boissons chaudes', items: [
        { name: 'Espresso', desc: 'Court et intense' },
        { name: 'Cappuccino', desc: 'Lait entier ou boisson végétale' },
        { name: 'Flat white', desc: 'Double ristretto, lait velouté' },
        { name: 'Chocolat chaud', desc: 'Préparé avec du vrai chocolat' },
        { name: 'Thés et infusions', desc: 'Une sélection en vrac, servie en théière' },
      ] },
      { name: 'Assiettes', items: [
        { name: 'Tartine du moment', desc: 'Pain au levain et garniture de saison' },
        { name: 'Œufs comme vous les aimez', desc: 'Brouillés, au plat ou pochés, avec du pain grillé' },
        { name: 'Granola maison', desc: 'Yaourt, fruits de saison et miel' },
        { name: 'Assiette du midi', desc: 'Elle change chaque semaine : demandez-la au comptoir' },
      ] },
      { name: 'Douceurs', items: [
        { name: 'Viennoiseries du matin', desc: 'Croissant, pain au chocolat, brioche' },
        { name: 'Gâteau du jour', desc: 'Selon l\'humeur de la cuisine' },
        { name: 'Cookie maison', desc: 'Chocolat noir et fleur de sel' },
      ] },
    ],
    restaurant: [
      { name: 'Entrées', items: [
        { name: 'Velouté de saison', desc: 'Légumes du marché, crème légère, croûtons' },
        { name: 'Assiette de légumes croquants', desc: 'Crus et cuits, vinaigrette aux herbes' },
        { name: 'Entrée du jour', desc: 'Selon les arrivages : demandez-la en salle' },
      ] },
      { name: 'Plats', items: [
        { name: 'Plat du jour', desc: 'Un plat mijoté, différent chaque jour de la semaine' },
        { name: 'Pièce du boucher', desc: 'Garniture de saison et sauce maison' },
        { name: 'Poisson du marché', desc: 'Cuisson simple, légumes de saison' },
        { name: 'Assiette végétarienne', desc: 'Céréales, légumes rôtis et condiments maison' },
      ] },
      { name: 'Desserts', items: [
        { name: 'Mousse au chocolat', desc: 'Chocolat noir, éclats de noisette' },
        { name: 'Tarte du moment', desc: 'Fruits de saison, pâte sablée maison' },
        { name: 'Café gourmand', desc: 'Un café et trois petites douceurs' },
      ] },
    ],
    boulangerie: [
      { name: 'Pains', items: [
        { name: 'Pain au levain', desc: 'Longue fermentation, croûte épaisse' },
        { name: 'Baguette de tradition', desc: 'Pétrie et façonnée à la main' },
        { name: 'Pain aux céréales', desc: 'Graines de lin, tournesol et sésame' },
        { name: 'Pain du week-end', desc: 'Une recette différente chaque samedi' },
      ] },
      { name: 'Viennoiseries', items: [
        { name: 'Croissant pur beurre', desc: 'Feuilletage maison' },
        { name: 'Pain au chocolat', desc: 'Deux barres de chocolat noir' },
        { name: 'Brioche', desc: 'Moelleuse, au beurre et à la fleur d\'oranger' },
      ] },
      { name: 'Pâtisseries', items: [
        { name: 'Tarte aux fruits de saison', desc: 'À la part ou entière' },
        { name: 'Éclair', desc: 'Café ou chocolat' },
        { name: 'Gâteau du dimanche', desc: 'À réserver la veille' },
      ] },
    ],
  }[kind];

  const fiches = {
    cafe: [
      fiche('brunch', 'Brunch du week-end', 'Le samedi et le dimanche, une formule complète, salée et sucrée.', [
        'Le week-end, nous servons un brunch complet : boisson chaude, jus pressé, viennoiserie, assiette salée et petite douceur pour finir. Tout est préparé le matin même, dans notre cuisine.',
        'Vous venez en famille ou entre amis ? Prévenez-nous quelques jours avant : nous gardons une grande table et nous adaptons les assiettes aux enfants comme aux personnes végétariennes.',
      ], ['Boisson chaude et jus pressé compris', 'Assiettes salées et sucrées faites maison', 'Options végétariennes sur demande', 'Assiette adaptée pour les enfants']),
      fiche('privatisation', 'Privatisation et groupes', 'Anniversaire, réunion d\'équipe ou fête de famille : la salle est à vous.', [
        'Pour un groupe, nous pouvons vous réserver une partie de la salle ou vous la laisser entière. Nous composons le menu avec vous, du simple goûter au repas complet.',
        'Indiquez-nous la date, le nombre de personnes et l\'occasion. Nous vous répondons avec une proposition écrite et un prix par personne, sans frais cachés.',
      ], ['Menu composé avec vous', 'Prix par personne annoncé à l\'avance', 'Gâteau sur commande', 'Décoration possible avant l\'arrivée des invités']),
      fiche('a-emporter', 'Plateaux à emporter', 'Viennoiseries, tartines et café pour le bureau ou la maison.', [
        'Vous recevez du monde ou vous organisez une réunion ? Nous préparons des plateaux de viennoiseries, de tartines et de douceurs, avec du café en thermos pour toute l\'équipe.',
        'Commandez la veille avant midi, par téléphone ou par le formulaire de contact. Vous venez chercher le tout à l\'heure convenue, prêt à servir.',
      ], ['Commande la veille avant midi', 'Plateaux à partager, de quelques personnes à toute une équipe', 'Café en thermos avec gobelets', 'Emballages recyclables']),
    ],
    restaurant: [
      fiche('lunch', 'Le lunch de la semaine', 'Entrée et plat, ou plat et dessert, servis sans vous faire attendre.', [
        'Du lundi au vendredi, nous proposons une formule courte pensée pour la pause de midi : une entrée et un plat, ou un plat et un dessert, qui changent chaque semaine.',
        'La cuisine est prête dès l\'ouverture et le service est rapide. Si vous avez un rendez-vous, dites-le en arrivant : nous faisons en sorte que vous repartiez à l\'heure.',
      ], ['Formule renouvelée chaque semaine', 'Service rapide le midi', 'Option végétarienne chaque jour', 'Réservation conseillée pour les groupes']),
      fiche('groupes', 'Groupes et privatisation', 'Repas d\'équipe, anniversaire ou fête de famille, en petit comité ou dans toute la salle.', [
        'Nous accueillons les groupes dans une partie de la salle ou en privatisant le restaurant entier. Le menu se compose avec vous, à partir de la carte du moment.',
        'Envoyez-nous la date, le nombre de convives et vos envies. Vous recevez une proposition écrite avec un prix par personne, boissons comprises ou non selon votre choix.',
      ], ['Menu composé avec vous', 'Prix par personne annoncé à l\'avance', 'Allergies et régimes pris en compte', 'Privatisation complète possible']),
      fiche('a-emporter', 'Plats à emporter', 'La cuisine de la maison, à réchauffer chez vous.', [
        'Une partie de la carte existe aussi à emporter : plats mijotés, salades composées et desserts, conditionnés pour voyager sans perdre leur goût.',
        'Commandez par téléphone ou par le formulaire de contact et précisez l\'heure de passage. Tout est prêt quand vous arrivez.',
      ], ['Commande par téléphone ou en ligne', 'Retrait à l\'heure convenue', 'Conseils de réchauffage fournis', 'Emballages recyclables']),
    ],
    boulangerie: [
      fiche('gateaux-sur-commande', 'Gâteaux sur commande', 'Anniversaire, communion, mariage : un gâteau fait pour l\'occasion.', [
        'Dites-nous le nombre de parts, les parfums que vous aimez et la date. Nous vous proposons un gâteau adapté, avec ou sans inscription, et nous vous annonçons le prix tout de suite.',
        'Pour les grandes pièces, prévenez-nous une semaine à l\'avance. Pour un entremets classique, quelques jours suffisent souvent.',
      ], ['Parfums et taille au choix', 'Inscription personnalisée', 'Prix annoncé à la commande', 'Retrait à l\'heure qui vous convient']),
      fiche('plateaux', 'Plateaux et buffets', 'Mini-viennoiseries, sandwiches et douceurs pour vos réunions et vos fêtes.', [
        'Nous préparons des plateaux salés et sucrés pour les réunions, les réceptions et les fêtes de famille. Tout est fait le jour même, avec nos pains et nos pâtes.',
        'Indiquez-nous le nombre de personnes et l\'heure : nous vous conseillons les quantités pour que personne ne manque de rien, sans gaspiller.',
      ], ['Préparé le jour même', 'Salé, sucré ou les deux', 'Quantités calculées avec vous', 'Commande la veille avant midi']),
      fiche('professionnels', 'Pour les professionnels', 'Du pain frais livré ou à retirer pour les restaurants, hôtels et bureaux.', [
        'Restaurants, hôtels, cantines et bureaux : nous fournissons du pain et des viennoiseries en quantité, à heure fixe, avec la même qualité qu\'au comptoir.',
        'Nous établissons ensemble une commande régulière que vous pouvez ajuster d\'un jour à l\'autre. La facturation est mensuelle.',
      ], ['Commande régulière ajustable', 'Retrait ou livraison à heure fixe', 'Facturation mensuelle', 'Pains spéciaux sur demande']),
    ],
  }[kind];

  const place = { cafe: 'café', restaurant: 'restaurant', boulangerie: 'boulangerie' }[kind];
  const ourPlace = { cafe: 'notre café', restaurant: 'notre restaurant', boulangerie: 'notre boulangerie' }[kind];

  return {
    tagline: trade.length <= 30 ? trade : { cafe: 'Café et brunch', restaurant: 'Cuisine de saison', boulangerie: 'Boulangerie artisanale' }[kind],
    seo: {
      title: `${company} · ${trade}${at}`,
      description: {
        cafe: `${trade}${at} : cafés soignés, brunch et pâtisseries faits maison, à déguster sur place ou à emporter.`,
        restaurant: `${trade}${at} : une cuisine de saison faite maison, un lunch en semaine et une salle pour vos groupes.`,
        boulangerie: `${trade}${at} : pains au levain, viennoiseries pur beurre et gâteaux sur commande, faits sur place chaque jour.`,
      }[kind],
    },
    hero: {
      kicker: city ? `${trade} · ${city}` : trade,
      title: hero.title,
      text: hero.text,
      image_alt: { cafe: 'Table servie avec cafés et assiettes du jour', restaurant: 'Assiette dressée sur une table du restaurant', boulangerie: 'Pains et viennoiseries sortis du four' }[kind],
      cta: booking ? { label: kind === 'boulangerie' ? 'Commander' : 'Réserver une table', href: 'booking' } : kind === 'boulangerie' ? { label: 'Passer commande', href: 'page:contact' } : { label: 'Nous appeler', href: 'tel' },
      cta2: { label: kind === 'boulangerie' ? 'Voir nos produits' : 'Voir la carte', href: 'page:services' },
    },
    promises: kind === 'boulangerie' ? [
      { title: 'Fait sur place', text: 'Pétrissage, façonnage et cuisson : tout se passe dans notre fournil, derrière le comptoir.' },
      { title: 'Des farines choisies', text: 'Nous travaillons avec des meuniers que nous connaissons, et nous vous disons d\'où vient chaque farine.' },
      { title: 'Du pain frais toute la journée', text: 'Nous enfournons plusieurs fois par jour, pour que le pain du soir soit aussi bon que celui du matin.' },
    ] : [
      { title: 'Fait maison', text: `Nous préparons sur place, chaque jour, ce qui arrive dans votre assiette${kind === 'cafe' ? ' ou dans votre tasse' : ''}.` },
      { title: 'Des produits choisis', text: 'Nous travaillons avec des fournisseurs proches et des produits de saison, et nous vous disons d\'où ils viennent.' },
      { title: 'Prenez votre temps', text: kind === 'cafe' ? 'Une table pour travailler, discuter ou ne rien faire : personne ne vous pressera de partir.' : 'Une salle calme, un service attentif : ici, un repas se savoure.' },
    ],
    offer: {
      kind: 'menu',
      title: kind === 'boulangerie' ? 'Nos produits' : 'La carte',
      intro: kind === 'boulangerie'
        ? 'Le choix varie selon les jours et les saisons. Pour être sûr de trouver votre pain préféré, réservez-le la veille.'
        : 'Notre carte suit les saisons et change au fil des arrivages. Signalez-nous toute allergie : nous adaptons volontiers.',
      groups: [...groups, { name: kind === 'boulangerie' ? 'Sur commande' : 'Pour vos occasions', items: fiches }],
    },
    about: {
      title: `${company}, une adresse de quartier`,
      text: [
        `Nous avons ouvert ${company} pour faire ce que nous aimons : accueillir, préparer de bonnes choses et les servir avec soin. Les recettes sont les nôtres, et les produits viennent autant que possible de fournisseurs que nous connaissons.`,
        kind === 'boulangerie'
          ? 'Le matin, la file d\'attente sent le pain chaud ; à midi, on passe prendre un sandwich ; le soir, une baguette pour le dîner. Nous connaissons beaucoup de nos clients par leur prénom.'
          : kind === 'restaurant'
            ? 'Le midi, la salle se remplit de collègues pressés ; le soir, on y prend son temps entre amis. Dans les deux cas, la cuisine est la même : simple, généreuse et de saison.'
            : 'Le matin, la salle sent le café et les viennoiseries ; le midi, on y partage une assiette ; l\'après-midi, on y lit, on y travaille, on y retrouve des amis.',
        `Nous serions ravis de vous accueillir dans ${ourPlace}${at}. Passez nous voir, ou écrivez-nous si vous avez la moindre question.`,
      ],
      image_alt: { cafe: 'La salle du café, tables en bois et lumière naturelle', restaurant: 'La salle du restaurant dressée pour le service', boulangerie: 'Le comptoir de la boulangerie garni de pains' }[kind],
    },
    gallery: {
      title: kind === 'boulangerie' ? 'Sortis du four' : 'Dans nos assiettes',
      alts: {
        cafe: ['Assiette de brunch servie en salle', 'Café préparé au comptoir', 'Viennoiseries du matin', 'La salle et ses tables', 'Assiette du midi', 'Gâteau du jour'],
        restaurant: ['Plat du jour dressé', 'La salle prête pour le service', 'Entrée de saison', 'La cuisine en plein service', 'Dessert maison', 'Table dressée pour un groupe'],
        boulangerie: ['Pains au levain sur les étagères', 'Croissants dorés', 'Pâtisseries en vitrine', 'Le fournil au petit matin', 'Gâteau sur commande', 'Le comptoir'],
      }[kind],
    },
    faq: [
      kind === 'boulangerie'
        ? { q: 'Peut-on réserver son pain ?', a: 'Oui, et c\'est conseillé le week-end. Appelez-nous ou écrivez-nous la veille : votre pain vous attend au comptoir.' }
        : { q: 'Faut-il réserver ?', a: booking ? 'Nous vous le conseillons le week-end et pour les groupes. La réservation en ligne prend une minute ; en semaine, il y a souvent une table libre.' : 'En semaine, il y a souvent une table libre. Le week-end et pour les groupes, appelez-nous pour vérifier qu\'il reste de la place.' },
      { q: 'Proposez-vous des options végétariennes ?', a: 'Oui, une partie de la carte l\'est déjà, et nous adaptons volontiers. Demandez-nous simplement en commandant.' },
      { q: 'Et en cas d\'allergie ?', a: 'Signalez-nous toute allergie avant de commander. Nous vous indiquons ce qui convient et ce que nous pouvons adapter.' },
      { q: 'Peut-on venir avec des enfants ?', a: 'Bien sûr, les enfants sont les bienvenus. Demandez-nous une portion adaptée à leur âge.' },
      { q: 'Quels moyens de paiement acceptez-vous ?', a: 'Bancontact, les cartes de crédit et le paiement sans contact. Les espèces aussi, bien entendu.' },
      kind === 'boulangerie'
        ? { q: 'Faites-vous des gâteaux pour les grandes occasions ?', a: 'Oui. Dites-nous la date, le nombre de parts et vos envies : nous vous proposons un gâteau et son prix tout de suite.' }
        : { q: 'Peut-on privatiser la salle ?', a: 'Oui, pour un anniversaire, une réunion ou une fête de famille. Écrivez-nous avec la date et le nombre de personnes : nous revenons vers vous avec une proposition.' },
    ],
    prices: {
      intro: kind === 'boulangerie' ? 'Les prix de nos formules et commandes les plus demandées.' : 'Les formules les plus demandées. La carte complète est affichée en salle.',
      items: kind === 'boulangerie' ? [
        { name: 'Formule petit-déjeuner', unit: 'par personne', text: 'Pour les réunions et les matins pressés.', features: ['Une viennoiserie', 'Un jus de fruits', 'Une boisson chaude'] },
        { name: 'Plateau sandwiches', unit: 'le plateau', text: 'Pour les réunions de midi.', features: ['Pains de la maison', 'Garnitures variées', 'Préparé le jour même'] },
        { name: 'Gâteau d\'anniversaire', unit: 'la part', text: 'Parfum et décor au choix.', features: ['Inscription comprise', 'À commander quelques jours avant'] },
      ] : [
        { name: kind === 'restaurant' ? 'Lunch de la semaine' : 'Petit-déjeuner', unit: 'par personne', text: kind === 'restaurant' ? 'Du lundi au vendredi, le midi.' : 'Le matin, en semaine.', features: kind === 'restaurant' ? ['Entrée et plat, ou plat et dessert', 'Renouvelé chaque semaine'] : ['Boisson chaude', 'Jus pressé', 'Viennoiserie ou tartine'] },
        { name: kind === 'restaurant' ? 'Menu du soir' : 'Brunch du week-end', unit: 'par personne', text: kind === 'restaurant' ? 'Trois services, selon le marché.' : 'Le samedi et le dimanche.', features: kind === 'restaurant' ? ['Entrée, plat et dessert', 'Accord boissons possible'] : ['Boisson chaude et jus pressé', 'Assiette salée', 'Douceur maison'] },
        { name: 'Formule groupe', unit: 'par personne', text: 'À partir de quelques convives, sur réservation.', features: ['Menu composé avec vous', 'Prix annoncé à l\'avance'] },
      ],
      note: 'Prix TVA comprise. Les allergènes sont indiqués sur demande.',
    },
    team: { role: kind === 'boulangerie' ? 'Au fournil et au comptoir' : 'En salle et en cuisine', text: 'Vous accueille et veille à ce que chacun reparte content.' },
    news: [
      { title: 'Notre nouveau site est en ligne', text: `Vous y trouverez ${kind === 'boulangerie' ? 'nos produits' : 'notre carte'}, nos horaires et tout ce qu'il faut pour nous joindre. Dites-nous ce que vous en pensez lors de votre prochaine visite.` },
      { title: kind === 'boulangerie' ? 'Les pains de saison arrivent' : 'La carte change avec la saison', text: kind === 'boulangerie' ? 'À chaque saison, nous ajoutons quelques pains et pâtisseries à nos classiques. Les nouveautés sont annoncées ici et au comptoir.' : 'Nous renouvelons une partie de la carte à chaque saison, selon ce que nos fournisseurs ont de meilleur. Les nouveautés sont annoncées ici et en salle.' },
    ],
    ticker: kind === 'boulangerie'
      ? ['Pain au levain', 'Viennoiseries pur beurre', 'Gâteaux sur commande', 'Fait sur place', city || company, 'Farines choisies']
      : ['Fait maison', 'Produits de saison', kind === 'cafe' ? 'Brunch du week-end' : 'Lunch en semaine', kind === 'cafe' ? 'Cafés soignés' : 'Cuisine du marché', 'Sur place ou à emporter', city || company],
    shop: { intro: `Une partie de nos produits se commande en ligne et se retire ${diamant ? 'au comptoir' : 'sur place'}.`, note: 'Retrait à l\'heure convenue, pendant nos heures d\'ouverture.' },
    hoursNote: 'Les jours fériés, nos horaires peuvent changer : nous les annonçons ici et sur place.',
    contact: { text: kind === 'boulangerie' ? 'Une commande, une question sur un produit ? Écrivez-nous : nous vous répondons au plus vite.' : 'Une question, un groupe, une occasion à fêter ? Écrivez-nous : nous vous répondons au plus vite.' },
    shotList: { hero: 'une table servie ou la devanture', about: `la salle ou l'équipe de ${place === 'boulangerie' ? 'la boulangerie' : `${place === 'café' ? 'du café' : 'du restaurant'}`}` },
    tradeWord: tradeLower,
  };
}
