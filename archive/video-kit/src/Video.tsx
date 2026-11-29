// A client video: the scenes of the template (src/timeline.ts), the transitions of the plan,
// the music composed for it and, for Opale and Diamant, the voice-over (the music dips under the voice).
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from 'remotion';
import { Shot, isClip, useFonts } from './parts';
import { Announce, BeforeAfter, Cta, Detail, Intro, Montage, PhotoTitle, Price, Quote, Values } from './scenes';
import { Carousel, ProductStage } from './three';
import { timeline, overlapOf } from './timeline';
import type { VideoProps } from './types';

const SCENES: Record<string, (props: any) => JSX.Element> = {
  intro: Intro, title: PhotoTitle, photo: PhotoTitle, detail: Detail, price: Price, before: BeforeAfter,
  announce: Announce, montage: Montage, values: Values, quote: Quote, cta: Cta, product: ProductStage, carousel: Carousel,
};

export function ClientVideo(v: VideoProps) {
  useFonts(v.look.font);
  const { fps, durationInFrames: total } = useVideoConfig();
  const { scenes } = timeline(v, fps);
  const overlap = overlapOf(v);
  const anyClip = v.photos.some(isClip);
  // voice lines start just after their scene settles in; the music dips to 30 % under each of them
  const lines = scenes.flatMap((s, i) => {
    const line = s.voice != null ? v.voice?.[s.voice] : null;
    if (!line) return [];
    const from = s.from + (i === 0 ? 6 : overlap);
    return [{ from, len: Math.ceil(line.dur * fps) + 4, src: line.src }];
  });
  const volume = (f: number) => {
    let level = interpolate(f, [0, fps * 0.5, total - fps * 1.5, total], [0, 0.9, 0.9, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    for (const l of lines) {
      const duck = interpolate(f, [l.from - 8, l.from, l.from + l.len, l.from + l.len + 10], [1, 0.3, 0.3, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      level = Math.min(level, level * duck);
    }
    return level;
  };
  return (
    <AbsoluteFill style={{ background: v.look.dark }}>
      {scenes.map(({ kind, from, len, extra }, i) => {
        // 3D scenes use photos; with footage filmed on site the flat (2D) version keeps the clip moving
        const k = anyClip && kind === 'carousel' ? 'montage' : kind === 'product' && isClip(extra?.photo) ? 'title' : kind;
        const Scene = SCENES[k];
        return (
          <Sequence key={i} from={from} durationInFrames={len} name={k}>
            <Shot level={v.level} len={len} edge={overlap} index={i} accent={v.look.accent} last={i === scenes.length - 1}>
              <Scene v={v} len={len} {...extra} />
            </Shot>
          </Sequence>
        );
      })}
      {v.music && <Audio src={staticFile(v.music)} volume={volume} />}
      {lines.map((l, i) => (
        <Sequence key={`voice-${i}`} from={l.from} durationInFrames={l.len} name={`voix ${i + 1}`}>
          <Audio src={staticFile(l.src)} volume={1} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
