// What a client video needs. Written by `npm run video -- init` from the client's order and site,
// completed by the agent (texts), then rendered by `npm run video -- render`.

export type Level = 'quartz' | 'opale' | 'diamant';
export type Template = 'nouveaute' | 'promotion' | 'avant-apres' | 'annonce' | 'coulisses' | 'presentation';
export type Format = '9:16' | '1:1' | '16:9';
export type FontPair = 'fraunces' | 'cormorant' | 'archivo';

export interface VideoProps {
  level: Level;
  template: Template;
  format: Format;
  seconds: number;
  brand: { name: string; tagline?: string; contact?: string };
  look: {
    accent: string; accentInk: string; accent2: string;
    bg: string; ink: string; dark: string; darkInk: string;
    font: FontPair; uppercase?: boolean;
  };
  text: {
    kicker?: string;
    headline: string;
    sub?: string;
    /** list (announcement, behind the scenes captions, values of the presentation) */
    lines?: string[];
    price?: string;
    oldPrice?: string;
    until?: string;
    badge?: string;
    quote?: string;
    quoteBy?: string;
    before?: string;
    after?: string;
    cta: string;
  };
  /** files inside video-kit/public (copied there by the render command): photos or clips (.mp4)
   *  filmed on site; "clip.mp4@3.5" starts the clip at 3.5 s */
  photos: string[];
  beforePhoto?: string;
  afterPhoto?: string;
  music?: string;
  /** tempo of the music: Opale and Diamant cut on the beat */
  bpm?: number;
  /** voice-over (Opale, Diamant): one sentence per scene, in scene order (null = no sentence on that scene) */
  voice?: ({ src: string; dur: number } | null)[];
  /** small line on the closing card when there is a voice-over ("Voix générée par IA") */
  aiNote?: string;
}

export const FPS = 30;
export const SIZE: Record<Format, [number, number]> = { '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080] };
