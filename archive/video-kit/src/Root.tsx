import { Composition } from 'remotion';
import { ClientVideo } from './Video';
import { FPS, SIZE, type VideoProps } from './types';
import { timeline } from './timeline';

// Preview values for `remotion studio`; real renders always pass the client's props.
const SAMPLE: VideoProps = {
  level: 'opale', template: 'nouveaute', format: '9:16', seconds: 15,
  brand: { name: 'Maison Lumen', tagline: 'Café & brunch', contact: 'Rue de l\'Exemple 12, Ixelles' },
  look: { accent: '#b35730', accentInk: '#ffffff', accent2: '#e7c9a5', bg: '#fbf7f0', ink: '#2e2019', dark: '#2e2019', darkInk: '#f6efe4', font: 'fraunces' },
  text: { kicker: 'Nouveau', headline: 'Le brunch du dimanche, servi toute la journée', sub: 'Pancakes, œufs pochés, café de spécialité', cta: 'Réservez votre table' },
  photos: [],
};

export const Root = () => (
  <Composition
    id="ClientVideo"
    component={ClientVideo}
    fps={FPS}
    width={1080}
    height={1920}
    durationInFrames={15 * FPS}
    defaultProps={SAMPLE}
    calculateMetadata={({ props }) => {
      const [width, height] = SIZE[props.format] || SIZE['9:16'];
      // the real length: on the beat and long enough for every voice line
      return { width, height, durationInFrames: timeline(props, FPS).total };
    }}
  />
);
