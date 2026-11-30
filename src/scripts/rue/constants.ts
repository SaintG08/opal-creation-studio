// Constantes partagées par la page et la scène 3D, dans un module minuscule :
// la page les lit tout de suite, la scène (three.js, lourde) se charge après.
export type TradeId = 'cafe' | 'coiffure' | 'artisan';
/** Vitrine du visiteur (maison x = 25), en coordonnées monde : centre et taille, pour y poser la maquette HTML. */
export const VISITOR_WINDOW = { x: 24.25, y: 1.78, z: -0.04, w: 4.4, h: 2.56 };
