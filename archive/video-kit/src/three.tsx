// Diamant: real 3D scenes (Three.js through @remotion/three, rendered frame by frame).
//  · ProductStage: the product photo becomes a glossy card turning in space, with light, a reflection
//    on the floor and floating crystals in the client's colours.
//  · Carousel: the photos hang in space and the camera glides from one to the next (cover-flow).
import { useEffect, useMemo, useState } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { AbsoluteFill, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import { BODY_FAMILY, Marker, Words, clamp, ease, fadeIn, headStyle, isTall, useUnit } from './parts';
import type { VideoProps } from './types';

function useTexture(src?: string) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const [handle] = useState(() => delayRender(`Texture ${src}`));
  useEffect(() => {
    if (!src) { continueRender(handle); return; }
    new THREE.TextureLoader().load(staticFile(src), (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      setTex(t);
      continueRender(handle);
    }, undefined, () => continueRender(handle));
  }, [src, handle]);
  return tex;
}

function Card({ tex, width, height, rotY, rotX, y, z, edge }: { tex: THREE.Texture | null; width: number; height: number; rotY: number; rotX: number; y: number; z: number; edge: string }) {
  const mats = useMemo(() => {
    const side = new THREE.MeshPhysicalMaterial({ color: edge, roughness: 0.25, metalness: 0.4, clearcoat: 1 });
    const front = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 });
    const back = new THREE.MeshPhysicalMaterial({ color: edge, roughness: 0.5 });
    return [side, side, side, side, front, back];
  }, [tex, edge]);
  return (
    <group position={[0, y, z]} rotation={[rotX, rotY, 0]}>
      <mesh material={mats}><boxGeometry args={[width, height, 0.08]} /></mesh>
    </group>
  );
}

function Crystals({ color, count = 14, frame, spread = 5 }: { color: string; count?: number; frame: number; spread?: number }) {
  const data = useMemo(() => {
    let s = 7;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280), s / 233280);
    return Array.from({ length: count }, () => ({ x: (rnd() * 2 - 1) * spread, y: (rnd() * 2 - 1) * spread * 0.9, z: -1 - rnd() * 4, s: 0.08 + rnd() * 0.22, v: 0.3 + rnd() }));
  }, [count, spread]);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ color, roughness: 0.1, metalness: 0.3, clearcoat: 1, transmission: 0, iridescence: 0.7, flatShading: true }), [color]);
  return (
    <>
      {data.map((d, i) => (
        <mesh key={i} material={mat} position={[d.x, d.y + Math.sin(frame / 30 * d.v + i) * 0.25, d.z]} rotation={[frame / 40 * d.v, frame / 30 * d.v, 0]} scale={d.s}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
    </>
  );
}

const lighten = (hex: string, k: number) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();

export function ProductStage({ v, len, photo, withSub = false }: { v: VideoProps; len: number; photo?: string; withSub?: boolean }) {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const u = useUnit();
  const tall = isTall();
  const tex = useTexture(photo);
  const img = tex?.image as { width: number; height: number } | undefined;
  const aspect = img ? img.width / img.height : 1.4;
  // the card fits the upper part of the frame; text below (tall) or beside (wide)
  // visible width at the card's depth: 2·9·tan(20°)·(w/h) ≈ 3.7 in 9:16 → keep a margin on both sides
  const maxH = tall ? 3.4 : 3.3, maxW = tall ? 2.9 : 4.6;
  const ch = Math.min(maxH, maxW / aspect), cw = ch * aspect;
  const enter = spring({ frame, fps, config: { damping: 18, mass: 1.2 } });
  const rotY = interpolate(frame, [0, len], [-0.55, 0.4], { ...clamp, easing: ease }) + (1 - enter) * 1.4;
  const rotX = 0.08 + Math.sin(frame / 45) * 0.03;
  const y = (tall ? 1.1 : 0.2) + Math.sin(frame / 38) * 0.06;
  const z = -4 + enter * 4;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% ${tall ? 32 : 45}%, ${lighten(v.look.dark, 0.18)}, ${v.look.dark} 70%)` }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 40, position: [0, 0, 9] }} gl={{ antialias: true }}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[3, 5, 6]} intensity={2.2} />
        <pointLight position={[-4, -1, 4]} intensity={40} color={v.look.accent} />
        <pointLight position={[4, 3, 2]} intensity={25} color={v.look.accent2} />
        <group position={[tall ? 0 : -1.6, 0, 0]}>
          <Card tex={tex} width={cw} height={ch} rotY={rotY} rotX={rotX} y={y} z={z} edge={v.look.accent2} />
          {/* reflection on a polished floor */}
          <group scale={[1, -1, 1]} position={[0, (tall ? 1.1 : 0.2) * 2 - ch - 0.25, 0]}>
            <Card tex={tex} width={cw} height={ch} rotY={rotY} rotX={-rotX} y={y} z={z} edge={v.look.accent2} />
          </group>
        </group>
        <Crystals color={v.look.accent2} frame={frame} spread={tall ? 4 : 6} />
      </ThreeCanvas>
      {/* floor fading the reflection out */}
      <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent ${tall ? 52 : 70}%, ${v.look.dark} ${tall ? 66 : 88}%)` }} />
      <AbsoluteFill style={{ paddingLeft: tall ? '8%' : '56%', paddingRight: '8%', paddingBottom: tall ? '20%' : 0, justifyContent: tall ? 'flex-end' : 'center' }}>
        {v.text.kicker && (
          <Marker color={v.look.accent} delay={10} style={{ alignSelf: 'flex-start', ...{ fontFamily: BODY_FAMILY, fontWeight: 700, fontSize: u * 3.1, color: v.look.accentInk, letterSpacing: '0.14em', textTransform: 'uppercase', padding: `${u * 1}px ${u * 2.4}px`, borderRadius: u * 0.6, marginBottom: u * 2.6 } }}>
            {v.text.kicker}
          </Marker>
        )}
        <Words text={v.text.headline} level="diamant" delay={14} style={{ ...headStyle(v.look, u * (tall ? 8.6 : 6.4)), color: v.look.darkInk }} />
        {withSub && v.text.sub && <p style={{ fontFamily: BODY_FAMILY, fontSize: u * 3.6, color: v.look.darkInk, opacity: 0.85 * fadeIn(frame, 30), margin: `${u * 2.4}px 0 0` }}>{v.text.sub}</p>}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Carousel({ v, len }: { v: VideoProps; len: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const u = useUnit();
  const tall = isTall();
  const pics = v.photos.slice(0, 6);
  const texes = pics.map((p) => useTexture(p)); // fixed count per render: hooks stay in order
  const each = len / pics.length;
  const pos = interpolate(frame, pics.map((_, i) => i * each + each * 0.15).concat([len]), pics.map((_, i) => i).concat([pics.length - 1]), { ...clamp, easing: ease });
  const i = Math.min(pics.length - 1, Math.floor(frame / each));
  const local = frame - i * each;
  const spacing = tall ? 3.2 : 4.2;
  const h = tall ? 4.2 : 3.6;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 40%, ${lighten(v.look.dark, 0.15)}, ${v.look.dark} 72%)` }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 42, position: [0, 0, 8] }} gl={{ antialias: true }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[2, 4, 6]} intensity={2} />
        <pointLight position={[0, -2, 4]} intensity={20} color={v.look.accent} />
        <group position={[-pos * spacing, tall ? 0.7 : 0.3, 0]}>
          {texes.map((tex, k) => {
            const d = k - pos;
            const img = tex?.image as { width: number; height: number } | undefined;
            const a = img ? img.width / img.height : 1.3;
            const w = Math.min(h * a, spacing * 0.86);
            return (
              <group key={k} position={[k * spacing, 0, 0]}>
                <Card tex={tex} width={w} height={w / a} rotY={-Math.max(-1, Math.min(1, d)) * 0.75} rotX={0} y={0} z={-Math.abs(d) * 1.6} edge={v.look.accent2} />
              </group>
            );
          })}
        </group>
        <Crystals color={v.look.accent2} frame={frame} count={10} />
      </ThreeCanvas>
      {v.text.lines?.[i] && (
        <AbsoluteFill style={{ justifyContent: 'flex-end', padding: tall ? '0 8% 20%' : '0 8% 8%' }}>
          <p key={i} style={{ ...headStyle(v.look, u * (tall ? 7 : 5.5)), color: v.look.darkInk, opacity: fadeIn(local, 6), transform: `translateY(${(1 - fadeIn(local, 6)) * 40}px)` }}>{v.text.lines[i]}</p>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
}
