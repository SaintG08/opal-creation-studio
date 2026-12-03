// Interface words of every client site, in the 6 languages the studio offers.
// The client's own words (titles, services, prices…) are in clients/<slug>/site.json, never here.

export const LANGS = ['fr', 'nl', 'en', 'es', 'pt', 'it'] as const;
export type Lang = (typeof LANGS)[number];

/** Configurator names → codes (the configurator stores "Français", "Nederlands"…). */
export const LANG_CODE: Record<string, Lang> = {
  Français: 'fr', Nederlands: 'nl', English: 'en', Español: 'es', Português: 'pt', Italiano: 'it',
};
export const LANG_NAME: Record<Lang, string> = {
  fr: 'Français', nl: 'Nederlands', en: 'English', es: 'Español', pt: 'Português', it: 'Italiano',
};
export const LOCALE: Record<Lang, string> = { fr: 'fr-BE', nl: 'nl-BE', en: 'en-GB', es: 'es-ES', pt: 'pt-PT', it: 'it-IT' };

export const PAGE_IDS = ['accueil', 'services', 'a-propos', 'galerie', 'avis', 'tarifs', 'equipe', 'actualites', 'boutique', 'faq', 'contact'] as const;
/** "x:<key>" = a page made for the client (extra_pages in site.json, Opale and Diamant);
 *  "s:<key>" = the page of a service sheet (an offer item with a slug), under the services page */
export type PageId = (typeof PAGE_IDS)[number] | 'merci' | 'confidentialite' | `x:${string}` | `s:${string}`;
export type FixedPage = Exclude<PageId, `x:${string}` | `s:${string}`>;

/** Configurator page names → page ids. */
export const PAGE_CODE: Record<string, PageId> = {
  Accueil: 'accueil', 'Services ou carte': 'services', 'À propos': 'a-propos', Galerie: 'galerie', 'Avis clients': 'avis',
  Contact: 'contact', FAQ: 'faq', Tarifs: 'tarifs', Équipe: 'equipe', Actualités: 'actualites', Boutique: 'boutique',
};

type Row = Record<Lang, string>;
const row = (fr: string, nl: string, en: string, es: string, pt: string, it: string): Row => ({ fr, nl, en, es, pt, it });

/** URL of each page in each language ("" = home). The menu variant replaces "services" for food places. */
export const SLUG: Record<FixedPage | 'menu', Row> = {
  boutique: row('boutique', 'winkel', 'shop', 'tienda', 'loja', 'negozio'),
  accueil: row('', '', '', '', '', ''),
  services: row('services', 'diensten', 'services', 'servicios', 'servicos', 'servizi'),
  menu: row('carte', 'menukaart', 'menu', 'carta', 'menu', 'menu'),
  'a-propos': row('a-propos', 'over-ons', 'about', 'sobre-nosotros', 'sobre-nos', 'chi-siamo'),
  galerie: row('galerie', 'galerij', 'gallery', 'galeria', 'galeria', 'galleria'),
  avis: row('avis', 'reviews', 'reviews', 'opiniones', 'avaliacoes', 'recensioni'),
  contact: row('contact', 'contact', 'contact', 'contacto', 'contacto', 'contatti'),
  faq: row('faq', 'faq', 'faq', 'preguntas', 'perguntas', 'faq'),
  tarifs: row('tarifs', 'tarieven', 'prices', 'precios', 'precos', 'prezzi'),
  equipe: row('equipe', 'team', 'team', 'equipo', 'equipa', 'team'),
  actualites: row('actualites', 'nieuws', 'news', 'noticias', 'noticias', 'notizie'),
  merci: row('merci', 'bedankt', 'thank-you', 'gracias', 'obrigado', 'grazie'),
  confidentialite: row('confidentialite', 'privacy', 'privacy', 'privacidad', 'privacidade', 'privacy'),
};

/** Menu label of each page. */
export const LABEL: Record<FixedPage | 'menu', Row> = {
  boutique: row('Boutique', 'Winkel', 'Shop', 'Tienda', 'Loja', 'Negozio'),
  accueil: row('Accueil', 'Home', 'Home', 'Inicio', 'Início', 'Home'),
  services: row('Services', 'Diensten', 'Services', 'Servicios', 'Serviços', 'Servizi'),
  menu: row('La carte', 'Menukaart', 'Menu', 'La carta', 'Menu', 'Il menù'),
  'a-propos': row('À propos', 'Over ons', 'About', 'Sobre nosotros', 'Sobre nós', 'Chi siamo'),
  galerie: row('Galerie', 'Galerij', 'Gallery', 'Galería', 'Galeria', 'Galleria'),
  avis: row('Avis', 'Reviews', 'Reviews', 'Opiniones', 'Avaliações', 'Recensioni'),
  contact: row('Contact', 'Contact', 'Contact', 'Contacto', 'Contacto', 'Contatti'),
  faq: row('Questions', 'Vragen', 'FAQ', 'Preguntas', 'Perguntas', 'Domande'),
  tarifs: row('Tarifs', 'Tarieven', 'Prices', 'Precios', 'Preços', 'Prezzi'),
  equipe: row('Équipe', 'Team', 'Team', 'Equipo', 'Equipa', 'Team'),
  actualites: row('Actualités', 'Nieuws', 'News', 'Noticias', 'Notícias', 'Notizie'),
  merci: row('Merci', 'Bedankt', 'Thank you', 'Gracias', 'Obrigado', 'Grazie'),
  confidentialite: row('Confidentialité', 'Privacy', 'Privacy', 'Privacidad', 'Privacidade', 'Privacy'),
};

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];
const DAY_NAMES: Record<Lang, string[]> = {
  fr: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'],
  nl: ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  es: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
  pt: ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'],
  it: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
};
export const dayName = (d: Day, lang: Lang) => DAY_NAMES[lang][DAYS.indexOf(d)];

/** "08:00-12:00, 13:30-18:00" → "8 h – 12 h, 13 h 30 – 18 h" (fr) or "8:00 – 12:00, 13:30 – 18:00". */
export function formatHours(v: string, lang: Lang) {
  return v.split(',').map((range) => range.trim().split('-').map((t) => {
    const [h, m = '00'] = t.trim().split(':');
    const hh = String(Number(h));
    if (lang === 'fr') return m === '00' ? `${hh} h` : `${hh} h ${m}`;
    return `${hh}:${m}`;
  }).join(' – ')).join(', ');
}

/** Words of the interface. {name} and {email} are replaced on the page. */
export const UI = {
  skip: row('Aller au contenu', 'Naar de inhoud', 'Skip to content', 'Ir al contenido', 'Ir para o conteúdo', 'Vai al contenuto'),
  menu: row('Menu', 'Menu', 'Menu', 'Menú', 'Menu', 'Menu'),
  languages: row('Langue', 'Taal', 'Language', 'Idioma', 'Idioma', 'Lingua'),
  hours: row('Horaires', 'Openingsuren', 'Opening hours', 'Horario', 'Horário', 'Orari'),
  notice: row('Annonce', 'Mededeling', 'Notice', 'Aviso', 'Aviso', 'Avviso'),
  availability: row('Prochaines disponibilités', 'Volgende beschikbaarheden', 'Upcoming availability', 'Próximas fechas disponibles', 'Próximas disponibilidades', 'Prossime disponibilità'),
  placesLeft: row('{n} places restantes', 'Nog {n} plaatsen', '{n} places left', 'Quedan {n} plazas', 'Restam {n} lugares', 'Ancora {n} posti'),
  placeLeft: row('Plus qu\'une place', 'Nog 1 plaats', '1 place left', 'Queda 1 plaza', 'Resta 1 lugar', 'Ancora 1 posto'),
  full: row('Complet', 'Volzet', 'Full', 'Completo', 'Esgotado', 'Completo'),
  closed: row('Fermé', 'Gesloten', 'Closed', 'Cerrado', 'Fechado', 'Chiuso'),
  findUs: row('Nous trouver', 'Waar vindt u ons?', 'Find us', 'Dónde estamos', 'Onde estamos', 'Dove siamo'),
  route: row('Itinéraire', 'Routebeschrijving', 'Directions', 'Cómo llegar', 'Como chegar', 'Indicazioni'),
  call: row('Appeler', 'Bellen', 'Call', 'Llamar', 'Ligar', 'Chiama'),
  book: row('Réserver', 'Reserveren', 'Book', 'Reservar', 'Reservar', 'Prenota'),
  contactUs: row('Nous contacter', 'Contacteer ons', 'Contact us', 'Contáctenos', 'Contacte-nos', 'Contattaci'),
  seeAll: row('Tout voir', 'Alles bekijken', 'See all', 'Ver todo', 'Ver tudo', 'Vedi tutto'),
  readMore: row('En savoir plus', 'Meer weten', 'Learn more', 'Saber más', 'Saber mais', 'Scopri di più'),
  areas: row('Zone d\'intervention', 'Werkgebied', 'Areas we cover', 'Zona de trabajo', 'Zona de atuação', 'Zona di intervento'),
  reviewsTitle: row('Ce que disent nos clients', 'Wat onze klanten zeggen', 'What our customers say', 'Lo que dicen nuestros clientes', 'O que dizem os nossos clientes', 'Cosa dicono i nostri clienti'),
  reviewsGoogle: row('Voir nos avis sur Google', 'Bekijk onze reviews op Google', 'See our Google reviews', 'Ver nuestras opiniones en Google', 'Ver as nossas avaliações no Google', 'Vedi le recensioni su Google'),
  stars: row('{n} étoiles sur 5', '{n} op 5 sterren', '{n} out of 5 stars', '{n} de 5 estrellas', '{n} de 5 estrelas', '{n} stelle su 5'),
  faqTitle: row('Questions fréquentes', 'Veelgestelde vragen', 'Frequently asked questions', 'Preguntas frecuentes', 'Perguntas frequentes', 'Domande frequenti'),
  teamTitle: row('L\'équipe', 'Ons team', 'Our team', 'Nuestro equipo', 'A nossa equipa', 'Il nostro team'),
  newsTitle: row('Actualités', 'Nieuws', 'News', 'Noticias', 'Notícias', 'Notizie'),
  galleryTitle: row('Galerie', 'Galerij', 'Gallery', 'Galería', 'Galeria', 'Galleria'),
  pricesTitle: row('Tarifs', 'Tarieven', 'Prices', 'Precios', 'Preços', 'Prezzi'),
  writeUs: row('Écrivez-nous', 'Schrijf ons', 'Write to us', 'Escríbanos', 'Escreva-nos', 'Scriveteci'),
  fName: row('Votre nom', 'Uw naam', 'Your name', 'Su nombre', 'O seu nome', 'Il vostro nome'),
  fEmail: row('Votre e-mail', 'Uw e-mail', 'Your email', 'Su correo electrónico', 'O seu e-mail', 'La vostra e-mail'),
  fPhone: row('Téléphone (facultatif)', 'Telefoon (optioneel)', 'Phone (optional)', 'Teléfono (opcional)', 'Telefone (opcional)', 'Telefono (facoltativo)'),
  fMessage: row('Votre message', 'Uw bericht', 'Your message', 'Su mensaje', 'A sua mensagem', 'Il vostro messaggio'),
  fSend: row('Envoyer', 'Versturen', 'Send', 'Enviar', 'Enviar', 'Invia'),
  fConsent: row(
    'Vos coordonnées servent uniquement à vous répondre.',
    'Uw gegevens worden alleen gebruikt om u te antwoorden.',
    'Your details are only used to reply to you.',
    'Sus datos solo se usan para responderle.',
    'Os seus dados servem apenas para lhe responder.',
    'I vostri dati servono solo a rispondervi.'),
  thanksTitle: row('Merci, votre message est bien parti', 'Bedankt, uw bericht is verstuurd', 'Thank you, your message has been sent', 'Gracias, su mensaje se ha enviado', 'Obrigado, a sua mensagem foi enviada', 'Grazie, il vostro messaggio è stato inviato'),
  thanksText: row('Nous vous répondons dès que possible.', 'We antwoorden u zo snel mogelijk.', 'We will reply as soon as possible.', 'Le responderemos lo antes posible.', 'Responderemos o mais rapidamente possível.', 'Vi risponderemo al più presto.'),
  backHome: row('Retour à l\'accueil', 'Terug naar home', 'Back to home', 'Volver al inicio', 'Voltar ao início', 'Torna alla home'),
  notFound: row('Cette page n\'existe pas', 'Deze pagina bestaat niet', 'This page does not exist', 'Esta página no existe', 'Esta página não existe', 'Questa pagina non esiste'),
  companyNo: row('N° d\'entreprise', 'Ondernemingsnummer', 'Company number', 'N.º de empresa', 'N.º de empresa', 'N. impresa'),
  madeBy: row('Site réalisé par', 'Website gemaakt door', 'Website by', 'Sitio creado por', 'Site criado por', 'Sito realizzato da'),
  buy: row('Acheter', 'Kopen', 'Buy', 'Comprar', 'Comprar', 'Acquista'),
  securePay: row('Paiement sécurisé par Stripe : carte, Bancontact, Apple Pay ou Google Pay.', 'Veilig betalen via Stripe: kaart, Bancontact, Apple Pay of Google Pay.', 'Secure payment by Stripe: card, Bancontact, Apple Pay or Google Pay.', 'Pago seguro con Stripe: tarjeta, Bancontact, Apple Pay o Google Pay.', 'Pagamento seguro com Stripe: cartão, Bancontact, Apple Pay ou Google Pay.', 'Pagamento sicuro con Stripe: carta, Bancontact, Apple Pay o Google Pay.'),
  shopTitle: row('La boutique', 'De winkel', 'The shop', 'La tienda', 'A loja', 'Il negozio'),
  close: row('Fermer', 'Sluiten', 'Close', 'Cerrar', 'Fechar', 'Chiudi'),
  prev: row('Photo précédente', 'Vorige foto', 'Previous photo', 'Foto anterior', 'Foto anterior', 'Foto precedente'),
  next: row('Photo suivante', 'Volgende foto', 'Next photo', 'Foto siguiente', 'Foto seguinte', 'Foto successiva'),
  photoOf: row('{n} / {total}', '{n} / {total}', '{n} / {total}', '{n} / {total}', '{n} / {total}', '{n} / {total}'),
  showMap: row('Afficher la carte', 'Kaart tonen', 'Show the map', 'Mostrar el mapa', 'Mostrar o mapa', 'Mostra la mappa'),
  showBooking: row('Ouvrir l\'agenda de réservation', 'Reservatieagenda openen', 'Open the booking calendar', 'Abrir el calendario de reservas', 'Abrir a agenda de reservas', 'Apri il calendario delle prenotazioni'),
  embedNote: row(
    'Ce contenu vient d\'un service externe : il ne se charge que si vous cliquez.',
    'Deze inhoud komt van een externe dienst: hij wordt pas geladen als u klikt.',
    'This content comes from an external service: it only loads if you click.',
    'Este contenido procede de un servicio externo: solo se carga si hace clic.',
    'Este conteúdo vem de um serviço externo: só é carregado se clicar.',
    'Questo contenuto proviene da un servizio esterno: si carica solo se cliccate.'),
  privacyTitle: row('Vie privée', 'Privacy', 'Privacy', 'Privacidad', 'Privacidade', 'Privacy'),
  // service sheets (services/<slug>)
  included: row('Ce qui est compris', 'Wat inbegrepen is', 'What is included', 'Qué incluye', 'O que está incluído', 'Cosa è incluso'),
  price: row('Prix', 'Prijs', 'Price', 'Precio', 'Preço', 'Prezzo'),
  duration: row('Durée', 'Duur', 'Duration', 'Duración', 'Duração', 'Durata'),
  seeAlso: row('À découvrir aussi', 'Ontdek ook', 'See also', 'Descubra también', 'Descubra também', 'Scopri anche'),
  backTo: row('Retour : {page}', 'Terug: {page}', 'Back: {page}', 'Volver: {page}', 'Voltar: {page}', 'Torna a: {page}'),
  askTitle: row('Une question sur cette prestation ?', 'Een vraag over deze dienst?', 'A question about this service?', '¿Una pregunta sobre este servicio?', 'Uma pergunta sobre este serviço?', 'Una domanda su questo servizio?'),
  askText: row('Écrivez-nous ou appelez-nous : nous vous répondons rapidement.', 'Schrijf of bel ons: we antwoorden snel.', 'Write or call us: we reply quickly.', 'Escríbanos o llámenos: le respondemos enseguida.', 'Escreva-nos ou ligue-nos: respondemos rapidamente.', 'Scriveteci o chiamateci: vi rispondiamo in fretta.'),
  askWrite: row('Écrivez-nous : nous vous répondons rapidement.', 'Schrijf ons: we antwoorden snel.', 'Write to us: we reply quickly.', 'Escríbanos: le respondemos enseguida.', 'Escreva-nos: respondemos rapidamente.', 'Scriveteci: vi rispondiamo in fretta.'),
  // studio demos (fictional businesses)
  demo: row('Site de démonstration : entreprise fictive, réalisé par Opal Creation Studio.', 'Demowebsite: fictief bedrijf, gemaakt door Opal Creation Studio.', 'Demo website: fictional business, made by Opal Creation Studio.', 'Sitio de demostración: empresa ficticia, creado por Opal Creation Studio.', 'Site de demonstração: empresa fictícia, criado pela Opal Creation Studio.', 'Sito dimostrativo: attività fittizia, realizzato da Opal Creation Studio.'),
  demoShort: row('Démo : entreprise fictive.', 'Demo: fictief bedrijf.', 'Demo: fictional business.', 'Demo: empresa ficticia.', 'Demo: empresa fictícia.', 'Demo: attività fittizia.'),
  demoCta: row('Composer le vôtre', 'Stel de uwe samen', 'Design yours', 'Diseñe el suyo', 'Crie o seu', 'Componete il vostro'),
  demoForm: row('Formulaire de démonstration : rien n\'est envoyé.', 'Demoformulier: er wordt niets verstuurd.', 'Demo form: nothing is sent.', 'Formulario de demostración: no se envía nada.', 'Formulário de demonstração: nada é enviado.', 'Modulo dimostrativo: non viene inviato nulla.'),
  privacy: {
    fr: ['{name} est responsable des données envoyées par le formulaire de ce site (nom, e-mail, téléphone, message). Elles servent uniquement à vous répondre et ne sont ni vendues ni utilisées pour de la publicité.', 'Elles sont conservées le temps nécessaire pour traiter votre demande, au maximum deux ans. Le formulaire est géré par notre prestataire Opal Creation Studio, qui les traite pour notre compte.', 'Ce site n\'utilise aucun cookie publicitaire ni outil de suivi.', 'Vous pouvez demander à consulter, corriger ou supprimer vos données en écrivant à {email}. Vous pouvez aussi vous adresser à l\'Autorité de protection des données (autoriteprotectiondonnees.be).'],
    nl: ['{name} is verantwoordelijk voor de gegevens die via het formulier van deze website worden verstuurd (naam, e-mail, telefoon, bericht). Ze dienen alleen om u te antwoorden en worden niet verkocht of voor reclame gebruikt.', 'Ze worden bewaard zolang nodig is om uw vraag te behandelen, maximaal twee jaar. Het formulier wordt beheerd door onze dienstverlener Opal Creation Studio, die de gegevens in onze naam verwerkt.', 'Deze website gebruikt geen reclamecookies of trackingtools.', 'U kunt uw gegevens inkijken, laten verbeteren of laten verwijderen door te schrijven naar {email}. U kunt zich ook wenden tot de Gegevensbeschermingsautoriteit (gegevensbeschermingsautoriteit.be).'],
    en: ['{name} is responsible for the data sent through the form on this website (name, email, phone, message). It is only used to reply to you and is never sold or used for advertising.', 'It is kept as long as needed to handle your request, for two years at most. The form is run by our provider Opal Creation Studio, which processes the data on our behalf.', 'This website uses no advertising cookies or tracking tools.', 'You can ask to see, correct or delete your data by writing to {email}. You can also contact the Belgian Data Protection Authority (dataprotectionauthority.be).'],
    es: ['{name} es responsable de los datos enviados mediante el formulario de este sitio (nombre, correo, teléfono, mensaje). Solo sirven para responderle y nunca se venden ni se usan para publicidad.', 'Se conservan el tiempo necesario para tratar su solicitud, como máximo dos años. El formulario lo gestiona nuestro proveedor Opal Creation Studio, que trata los datos por cuenta nuestra.', 'Este sitio no utiliza cookies publicitarias ni herramientas de seguimiento.', 'Puede pedir consultar, corregir o borrar sus datos escribiendo a {email}. También puede dirigirse a la autoridad belga de protección de datos (dataprotectionauthority.be).'],
    pt: ['{name} é responsável pelos dados enviados através do formulário deste site (nome, e-mail, telefone, mensagem). Servem apenas para lhe responder e nunca são vendidos nem usados para publicidade.', 'São conservados durante o tempo necessário para tratar o seu pedido, no máximo dois anos. O formulário é gerido pelo nosso prestador Opal Creation Studio, que trata os dados por nossa conta.', 'Este site não utiliza cookies publicitários nem ferramentas de rastreio.', 'Pode pedir para consultar, corrigir ou apagar os seus dados escrevendo para {email}. Pode também dirigir-se à autoridade belga de proteção de dados (dataprotectionauthority.be).'],
    it: ['{name} è responsabile dei dati inviati tramite il modulo di questo sito (nome, e-mail, telefono, messaggio). Servono solo a rispondervi e non vengono mai venduti né usati per pubblicità.', 'Sono conservati per il tempo necessario a gestire la vostra richiesta, al massimo due anni. Il modulo è gestito dal nostro fornitore Opal Creation Studio, che tratta i dati per nostro conto.', 'Questo sito non utilizza cookie pubblicitari né strumenti di tracciamento.', 'Potete chiedere di consultare, correggere o cancellare i vostri dati scrivendo a {email}. Potete anche rivolgervi all\'autorità belga per la protezione dei dati (dataprotectionauthority.be).'],
  } as Record<Lang, string[]>,
};
