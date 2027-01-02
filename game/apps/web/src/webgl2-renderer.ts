import { GUARDIAN_CATALOG } from '@game/sim-core';
import type {
  ChorusPreviewState,
  GuardianKind,
  PayloadId,
  RenderState,
  SimEvent,
} from '@game/sim-core';
import {
  drawAtlasSprite2D,
  getLoadedBakedAssets,
  loadBakedAssets,
} from './baked-assets.js';
import type { AtlasFrameRect, AtlasTextureKey, LoadedBakedAssets } from './baked-assets.js';
import type { ArenaRenderer } from './renderer-interface.js';
import { createBurstsFromSimEvent, evaluateBurstAtAge } from './vfx-system.js';
import type { AftermathDecal, ClientBurst, FloatingCallout } from './vfx-system.js';

// ---------------------------------------------------------------------------
// GLSL ES 3.00 Shaders
// ---------------------------------------------------------------------------

const COURTYARD_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const COURTYARD_BAKE_FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_bakeHalf;
uniform vec2 u_halfArena;
uniform vec4 u_kilns[4];
uniform sampler2D u_terra;
uniform sampler2D u_lime;
uniform sampler2D u_mosaic;
uniform sampler2D u_bossSeal;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec3 sampleLitStone(sampler2D tex, vec2 uv, vec3 sunDir, float bumpStr) {
  vec3 col = texture(tex, uv).rgb;
  float e = 0.0022;
  float l0 = dot(col, vec3(0.299, 0.587, 0.114));
  float lx = dot(texture(tex, uv + vec2(e, 0.0)).rgb, vec3(0.299, 0.587, 0.114));
  float ly = dot(texture(tex, uv + vec2(0.0, e)).rgb, vec3(0.299, 0.587, 0.114));
  vec3 n = normalize(vec3((l0 - lx) * bumpStr, (l0 - ly) * bumpStr, 1.0));
  float ndl = max(dot(n, sunDir), 0.0);
  return col * mix(vec3(0.74, 0.76, 0.88), vec3(1.15, 1.04, 0.89), ndl);
}

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 world = vec2((v_uv.x - 0.5) * u_bakeHalf.x * 2.0, (0.5 - v_uv.y) * u_bakeHalf.y * 2.0);
  vec3 sunDir = normalize(vec3(-0.62, -0.56, 0.55));
  vec2 ax = abs(world);
  float dArena = sdRoundBox(world, u_halfArena, 18.0);
  float dParapetOuter = sdRoundBox(world, u_halfArena + vec2(74.0, 74.0), 26.0);
  float waterOut = 0.0;
  vec3 color;

  // Multi-octave non-repeating spatial variation to eliminate visible tile grids
  float macroA = noise2(world * 0.0021 + vec2(3.1, 7.4));
  float macroB = noise2(world * 0.0053 + vec2(-5.2, 2.8));
  float macroC = noise2(world * 0.0135 + vec2(11.3, -4.1));
  float macroD = noise2(world * 0.0011 + vec2(-8.4, 5.9));
  vec2 altUv = vec2(world.x * 0.80 - world.y * 0.60, world.x * 0.60 + world.y * 0.80) / 470.0;
  vec2 largeUv = vec2(world.x * 0.94 + world.y * 0.34, -world.x * 0.34 + world.y * 0.94) / 760.0;

  if (dArena > 2.0) {
    vec3 limeCol = sampleLitStone(u_lime, world / 380.0, sunDir, 6.0);
    vec3 limeAlt = sampleLitStone(u_lime, altUv, sunDir, 5.0);
    color = mix(limeCol, limeAlt, macroA * 0.55) * vec3(1.06 + macroB * 0.08, 1.00 + macroB * 0.05, 0.93);
    float dOuterShad = sdRoundBox(world - vec2(44.0, 36.0), u_halfArena + vec2(74.0, 74.0), 26.0);
    float outerCast = smoothstep(32.0, -10.0, dOuterShad) * step(0.0, dParapetOuter);
    color *= mix(vec3(1.0), vec3(0.54, 0.55, 0.72), outerCast * 0.56);

    if (dParapetOuter < 3.0) {
      float pMask = smoothstep(-2.0, 2.5, dArena) * smoothstep(3.0, -2.0, dParapetOuter);
      float wallT = clamp(dArena / 74.0, 0.0, 1.0);
      vec3 parapetTop = limeCol * vec3(1.16, 1.08, 0.94);
      float ribAxis = (abs(world.x) > u_halfArena.x + 12.0 && abs(world.y) < u_halfArena.y + 12.0) ? world.y : world.x;
      float roofRib = sin(ribAxis * 0.24) * 0.5 + 0.5;
      vec3 roofTile = mix(vec3(0.58, 0.24, 0.13), vec3(0.84, 0.39, 0.22), roofRib * 0.72 + 0.18);
      float southFace = smoothstep(u_halfArena.y, u_halfArena.y + 24.0, world.y);
      float eastFace = smoothstep(u_halfArena.x, u_halfArena.x + 24.0, world.x);
      vec3 wallCol = mix(parapetTop, roofTile, smoothstep(0.46, 0.58, wallT));
      wallCol *= mix(vec3(1.08, 1.02, 0.92), vec3(0.62, 0.57, 0.70), max(southFace, eastFace) * 0.65);
      float innerTrim = smoothstep(0.0, 0.08, wallT) * (1.0 - smoothstep(0.08, 0.16, wallT));
      wallCol += vec3(0.13, 0.10, 0.06) * innerTrim;
      float edgeInk = smoothstep(0.90, 0.99, wallT) + (1.0 - smoothstep(0.0, 0.05, wallT));
      wallCol *= mix(1.0, 0.42, clamp(edgeInk, 0.0, 1.0));
      color = mix(color, wallCol, pMask);
    }
  } else {
    // 1. Triple-scale weathered terracotta base (zero visible brick repetition)
    vec3 terraA = sampleLitStone(u_terra, world / 305.0, sunDir, 7.6);
    vec3 terraB = sampleLitStone(u_terra, altUv * 1.18 + vec2(0.37, 0.61), sunDir, 5.2);
    vec3 terraL = sampleLitStone(u_terra, largeUv + vec2(-0.21, 0.44), sunDir, 4.0);
    vec3 terraCol = mix(terraA, terraB, smoothstep(0.26, 0.74, macroA) * 0.58);
    terraCol = mix(terraCol, terraL, smoothstep(0.35, 0.78, macroD) * 0.42);
    vec3 limeBlock = sampleLitStone(u_lime, world / 245.0, sunDir, 6.8);
    vec3 limeMacro = sampleLitStone(u_lime, altUv * 0.88, sunDir, 4.6);
    vec3 warmStone = mix(limeBlock, limeMacro, macroB * 0.52) * vec3(1.01, 0.93, 0.81);

    // Rich kiln-baked patina, warm dust drifts, and subtle cool weathered stone blotches
    terraCol *= mix(vec3(0.86, 0.78, 0.74), vec3(1.16, 1.02, 0.88), macroA * 0.55 + macroB * 0.45);
    float dustDrift = smoothstep(0.58, 0.86, macroC) * 0.16;
    terraCol = mix(terraCol, vec3(0.75, 0.63, 0.49), dustDrift);
    float patina = smoothstep(0.66, 0.88, noise2(world * 0.0085 + vec2(-2.7, 9.1))) * 0.14;
    terraCol = mix(terraCol, vec3(0.42, 0.34, 0.31), patina);

    // 2. Architectural stone causeways, outer weathered limestone terrace, and Boss Sanctuary apron
    float outerTerrace = smoothstep(690.0, 760.0, max(ax.x, ax.y * 1.50));
    float stoneRunner = smoothstep(118.0, 96.0, ax.x) * (1.0 - smoothstep(690.0, 700.0, ax.y));
    float ewRunner = smoothstep(82.0, 64.0, ax.y) * smoothstep(710.0, 670.0, ax.x);
    float plazaRing = smoothstep(238.0, 196.0, length(world));
    float bossCourt = smoothstep(255.0, 210.0, length(world - vec2(0.0, -525.0)));

    // Crisp stone-curbed diagonal walkways connecting sanctuary to the 4 corner kilns (±520, ±310)
    vec2 kNorm = normalize(vec2(520.0, 310.0));
    float diagProj = dot(ax, kNorm);
    float diagPerp = abs(dot(ax, vec2(-kNorm.y, kNorm.x)));
    float diagInSpan = smoothstep(190.0, 220.0, diagProj) * smoothstep(600.0, 565.0, diagProj);
    float diagWalk = smoothstep(32.0, 27.0, diagPerp) * diagInSpan;
    float diagCurb = smoothstep(39.0, 35.0, diagPerp) * smoothstep(29.0, 33.0, diagPerp) * diagInSpan;
    float diagJoint = smoothstep(0.08, 0.0, abs(fract(diagProj / 48.0) - 0.5)) * diagWalk;

    float walkwayMask = clamp(max(max(stoneRunner, ewRunner * 0.85), max(max(plazaRing * 0.84, bossCourt * 0.88), outerTerrace * 0.72)), 0.0, 1.0);
    float groove = smoothstep(0.45, 0.52, walkwayMask) * (1.0 - smoothstep(0.52, 0.62, walkwayMask));
    terraCol = mix(terraCol, warmStone, walkwayMask * 0.68);
    terraCol *= (1.0 - groove * 0.24);
    if (diagWalk > 0.01) {
      vec3 flagCol = warmStone * mix(vec3(0.92, 0.86, 0.79), vec3(1.06, 0.99, 0.90), noise2(vec2(diagProj * 0.04, diagPerp * 0.04)));
      terraCol = mix(terraCol, flagCol, diagWalk * 0.92);
      terraCol *= (1.0 - diagJoint * 0.24);
    }
    if (diagCurb > 0.01) {
      terraCol = mix(terraCol, warmStone * 0.70, diagCurb * 0.86);
    }

    // Subtle stone inset bands framing northern boss courtyard flanks (masked out cleanly around Boss medallion!)
    float northCourtBox = abs(sdRoundBox(world - vec2(0.0, -545.0), vec2(370.0, 128.0), 18.0));
    float bossMaskClear = smoothstep(168.0, 182.0, length(world - vec2(0.0, -525.0)));
    float northBand = smoothstep(10.0, 6.0, northCourtBox) * step(-690.0, world.y) * step(world.y, -415.0) * bossMaskClear;
    float northInnerBand = smoothstep(4.5, 2.0, abs(northCourtBox - 18.0)) * step(-690.0, world.y) * step(world.y, -415.0) * bossMaskClear;
    terraCol = mix(terraCol, warmStone * vec3(0.88, 0.83, 0.76), northBand * 0.62);
    terraCol = mix(terraCol, vec3(0.18, 0.48, 0.52), northInnerBand * 0.44);

    // 3. Flush inlaid turquoise-and-bronze glazed mosaic inner border frame with carved stone bevel lip
    float inTileDist = abs(sdRoundBox(world, vec2(315.0, 198.0), 28.0));
    float inGapNS = smoothstep(76.0, 62.0, ax.x) * step(150.0, ax.y);
    float inGapEW = smoothstep(54.0, 42.0, ax.y) * step(260.0, ax.x);
    float inTileMask = smoothstep(12.0, 8.5, inTileDist) * (1.0 - clamp(max(inGapNS, inGapEW), 0.0, 1.0));
    if (inTileMask > 0.01) {
      float tCheck = sin(world.x * 0.34) * sin(world.y * 0.34);
      vec3 tileEdge = warmStone * 0.84;
      vec3 glazeCol = mix(vec3(0.12, 0.47, 0.52), vec3(0.22, 0.60, 0.60), smoothstep(-0.2, 0.2, tCheck));
      vec3 runnerCol = inTileDist < 5.5 ? glazeCol : tileEdge;
      float outerBevel = smoothstep(11.5, 9.2, inTileDist) * (1.0 - smoothstep(8.2, 6.2, inTileDist));
      terraCol = mix(terraCol, runnerCol, inTileMask * 0.88);
      terraCol *= (1.0 - outerBevel * 0.32);
    }

    // Stone collar lips framing diagonal walkways where they touch the inner sanctuary corner border
    float diagLip = smoothstep(42.0, 38.0, diagPerp) * smoothstep(32.0, 36.0, diagPerp) * smoothstep(190.0, 220.0, diagProj) * smoothstep(265.0, 240.0, diagProj);
    if (diagLip > 0.01) {
      terraCol = mix(terraCol, warmStone * 1.12, diagLip * 0.72);
    }

    // 4. Central rosette mosaic inlaid into sunlit sanctuary apron
    float rCenter = length(world);
    if (rCenter < 142.0) {
      vec4 mos = texture(u_mosaic, (world / 258.0) + 0.5);
      float edgeFade = smoothstep(138.0, 120.0, rCenter);
      float ringTrim = smoothstep(126.0, 130.0, rCenter) * (1.0 - smoothstep(132.0, 136.0, rCenter));
      vec3 blendedMos = mos.rgb * mix(vec3(0.90, 0.83, 0.75), vec3(1.10, 1.03, 0.92), macroA);
      terraCol = mix(terraCol, blendedMos, mos.a * 0.92 * edgeFade);
      terraCol = mix(terraCol, warmStone * 0.72, ringTrim * 0.82);
    }

    // 5. Grounded Kiln circular dark-ash/soot & weathered stone pads (ZERO pale/yellow glow when COLD!)
    for (int i = 0; i < 4; i++) {
      vec2 kp = u_kilns[i].xy;
      float kd = length(world - kp);
      if (kd < 94.0) {
        float soot = smoothstep(94.0, 50.0, kd);
        float padRing = smoothstep(64.0, 56.0, kd) * (1.0 - smoothstep(46.0, 38.0, kd));
        float padCore = smoothstep(56.0, 44.0, kd);
        terraCol = mix(terraCol, terraCol * vec3(0.72, 0.65, 0.60), soot * 0.44);
        terraCol = mix(terraCol, vec3(0.34, 0.29, 0.27), padCore * 0.34);
        terraCol = mix(terraCol, warmStone * 0.76, padRing * 0.54);
      }
    }

    // 6. Flush Mediterranean inlaid turquoise-and-limestone glazed tile courtyard border (ZERO deep water inside playable floor!)
    //    Broad carved limestone threshold steps frame N-S & E-W axes with sunlit upper-left bevels & down-right drop edges.
    float outerX = 685.0;
    float outerY = 445.0;
    float bandHalfW = 20.0;
    float dLoopBox = abs(sdRoundBox(world, vec2(outerX, outerY), 38.0));
    float canalDist = max(dLoopBox, dArena + 24.0);

    float bridgeNS = max(ax.x - 210.0, abs(ax.y - outerY) - 44.0);
    float bridgeEW = max(ax.y - 84.0, abs(ax.x - outerX) - 44.0);
    float dBridge = min(bridgeNS, bridgeEW);

    float copingMask = smoothstep(bandHalfW + 14.0, bandHalfW + 10.0, canalDist) * smoothstep(-3.0, 2.0, dBridge);
    float inlayMask = smoothstep(bandHalfW + 1.0, bandHalfW - 1.5, canalDist) * smoothstep(-2.0, 2.5, dBridge);

    if (copingMask > 0.001) {
      vec3 cope = warmStone * vec3(1.09, 1.01, 0.89);
      float outerGroove = smoothstep(bandHalfW + 9.0, bandHalfW + 13.0, canalDist);
      float innerGroove = smoothstep(bandHalfW + 4.0, bandHalfW - 0.5, canalDist);
      cope *= mix(1.0, 0.58, max(outerGroove * 0.65, innerGroove * 0.82));
      terraCol = mix(terraCol, cope, copingMask);
    }

    if (inlayMask > 0.001) {
      // Flush geometric glazed majolica tile runner (clearly walkable solid inlaid ceramic, crisp teal-vs-terracotta!)
      float diamond = abs(fract((world.x + world.y) / 34.0) - 0.5) + abs(fract((world.x - world.y) / 34.0) - 0.5);
      float motif = smoothstep(0.46, 0.54, diamond);
      float mortar = smoothstep(0.08, 0.01, abs(diamond - 0.5));
      float centerLine = smoothstep(5.5, 2.0, canalDist);
      vec3 tealDark = vec3(0.11, 0.42, 0.48);
      vec3 tealBright = vec3(0.20, 0.58, 0.61);
      vec3 tileCol = mix(tealDark, tealBright, motif * 0.65 + centerLine * 0.35);
      tileCol = mix(tileCol, vec3(0.78, 0.68, 0.52), mortar * 0.44);
      float edgeGrout = smoothstep(bandHalfW - 2.2, bandHalfW + 0.5, canalDist);
      tileCol *= mix(1.0, 0.52, edgeGrout);
      // Recessed down-right cast lip shadow inside the border groove
      float stepLipShadow = smoothstep(bandHalfW + 2.0, bandHalfW - 3.5, canalDist) * smoothstep(-3.0, 12.0, dBridge);
      tileCol *= mix(1.0, 0.72, (1.0 - stepLipShadow) * 0.55);
      terraCol = mix(terraCol, tileCol, inlayMask);
    }

    if (dBridge < 7.0 && canalDist < bandHalfW + 15.0) {
      float bMask = smoothstep(3.0, -1.5, dBridge);
      float bCast = smoothstep(7.0, -1.0, dBridge) * (1.0 - bMask);
      vec3 bStone = warmStone * vec3(1.14, 1.05, 0.91);
      float curb = smoothstep(-10.5, -4.5, dBridge) * (1.0 - smoothstep(-1.5, 1.5, dBridge));
      float curbEdge = smoothstep(-3.0, 0.0, dBridge);
      // Upper-left sunlit stone threshold lip vs down-right bevel shadow dropping onto turquoise inlay!
      float sunSide = clamp(dot(normalize(world + vec2(0.001)), vec2(-0.7, -0.7)) * 0.5 + 0.5, 0.0, 1.0);
      bStone = mix(bStone, bStone + vec3(0.11, 0.09, 0.06) * (0.55 + 0.45 * sunSide), curb * 0.85);
      bStone *= mix(1.0, 0.54, curbEdge * 0.80);
      terraCol *= (1.0 - bCast * 0.36);
      terraCol = mix(terraCol, bStone, bMask);
    }

    // 7. Grand Northern Boss Sanctuary Octagonal Medallion — vibrant sunlit kiln-craft matching central rosette!
    vec2 bp = world - vec2(0.0, -525.0);
    float rBoss = length(bp);
    if (rBoss < 166.0) {
      vec4 seal = texture(u_bossSeal, (bp / 312.0) + 0.5);
      float sFade = smoothstep(165.0, 152.0, rBoss);
      float sTrimOuter = smoothstep(153.0, 157.0, rBoss) * (1.0 - smoothstep(160.0, 165.0, rBoss));
      float sTrimInner = smoothstep(147.0, 150.0, rBoss) * (1.0 - smoothstep(151.0, 154.0, rBoss));
      float sLuma = dot(seal.rgb, vec3(0.299, 0.587, 0.114));
      vec3 vividSeal = clamp(mix(vec3(sLuma), seal.rgb, 1.28) * vec3(1.04, 0.99, 0.92), 0.0, 1.0);
      terraCol = mix(terraCol, vividSeal, seal.a * 0.96 * sFade);
      terraCol = mix(terraCol, warmStone * 1.12, sTrimInner * 0.72);
      terraCol = mix(terraCol, vec3(0.28, 0.20, 0.18), sTrimOuter * 0.68);
    }

    // 8. Dramatic SUNGLAZE diagonal Mediterranean sunlight vs cool blue-violet architectural shadows!
    //    Aligned with upper-left sunDir (-0.62, -0.56); warm sunlit ochre keeps crimson danger rings crisp!
    float diagSun = dot(world, normalize(vec2(-0.72, -0.68)));
    float sunBandA = smoothstep(-260.0, 220.0, diagSun + macroA * 160.0);
    float shadowBand = smoothstep(500.0, 880.0, length(world * vec2(0.74, 1.06)));
    float slat = smoothstep(0.30, 0.62, sin((world.x + world.y * 1.12) * 0.0155) * 0.5 + 0.5);
    float nwCorner = smoothstep(220.0, -560.0, world.x + world.y * 1.18);
    float seShade = smoothstep(120.0, 860.0, world.x + world.y * 1.15);
    // Crisp wall-to-floor contact ambient shadow grounding the northern facade seamlessly onto the terrace!
    float northBaseAO = smoothstep(-u_halfArena.y + 52.0, -u_halfArena.y + 2.0, world.y) * 0.54;
    float northArchCast = smoothstep(-u_halfArena.y + 150.0, -u_halfArena.y, world.y) * (0.28 + 0.22 * smoothstep(220.0, 90.0, abs(world.x)));
    float eastWestShade = smoothstep(-u_halfArena.x + 115.0, -u_halfArena.x, world.x) * 0.34;
    float coolShadow = clamp(max(max(shadowBand * 0.36 + seShade * 0.18, nwCorner * slat * 0.28), max(northBaseAO, max(northArchCast, eastWestShade))), 0.0, 0.56);
    float sunShaft = smoothstep(185.0, 40.0, abs(world.x * 0.72 - world.y * 0.68 + 60.0));
    float bossBeam = smoothstep(200.0, 50.0, abs(world.x - (world.y + 525.0) * 0.30)) * smoothstep(-690.0, -560.0, world.y) * smoothstep(-220.0, -480.0, world.y);
    float warmAmt = clamp(sunBandA * 0.42 + sunShaft * 0.32 + bossBeam * 0.44, 0.0, 0.84);
    vec3 warmGrade = vec3(1.22, 1.12, 0.91);
    vec3 coolGrade = vec3(0.60, 0.67, 0.92);
    terraCol *= mix(vec3(1.02, 0.98, 0.94), warmGrade, warmAmt);
    terraCol *= mix(vec3(1.0), coolGrade, coolShadow * (1.0 - max(bossBeam, sunShaft * 0.68) * 0.58));
    float plazaSun = smoothstep(390.0, 60.0, length(world - vec2(-45.0, -35.0)));
    float bossSun = smoothstep(240.0, 45.0, length(world - vec2(10.0, -520.0)));
    terraCol += vec3(0.095, 0.075, 0.032) * max(plazaSun, bossSun * 0.88);
    color = terraCol;
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), waterOut);
}
`;

// Branchless vertex-interpolated quad sample from pre-baked courtyard FBO (4.9ms @ 1:1 NEAREST in SwiftShader)
const COURTYARD_BLIT_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
uniform vec2 u_uvScale;
uniform vec2 u_uvOff;
out vec2 v_uv;
void main() {
  v_uv = (a_pos * 0.5 + 0.5) * u_uvScale + u_uvOff;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const COURTYARD_BLIT_FRAG = `#version 300 es
precision lowp float;
in vec2 v_uv;
uniform sampler2D u_baked;
out vec4 fragColor;
void main() {
  fragColor = texture(u_baked, v_uv);
}
`;

const SPRITE_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
in vec4 a_tint;
in vec4 a_fx;   // x=flash01, y=gilded01, z=crackFrac01, w=mode + texIdx*8.0
uniform vec2 u_res;
uniform vec2 u_cam;
uniform float u_scale;
out vec2 v_uv;
out vec4 v_tint;
out vec4 v_fx;
void main() {
  vec2 sp = (a_pos - u_cam) * u_scale + u_res * 0.5;
  vec2 clip = vec2(sp.x / u_res.x * 2.0 - 1.0, 1.0 - sp.y / u_res.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_uv = a_uv;
  v_tint = a_tint;
  v_fx = a_fx;
}
`;

const SPRITE_FRAG = `#version 300 es
precision mediump float;
in vec2 v_uv;
in vec4 v_tint;
in vec4 v_fx;
uniform sampler2D u_tex0; // atlas_actors
uniform sampler2D u_tex1; // atlas_guardians
uniform sampler2D u_tex2; // atlas_courtyard
uniform sampler2D u_tex3; // north_archway
uniform sampler2D u_tex4; // sprite_boss
uniform vec2 u_texSize;   // atlas_guardians size (sole gilded atlas)
uniform float u_time;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.12);
  return fract(p.x * p.y);
}

vec4 sampleAtlas(float idx, vec2 uv) {
  if (idx < 0.5) return texture(u_tex0, uv);
  if (idx < 1.5) return texture(u_tex1, uv);
  if (idx < 2.5) return texture(u_tex2, uv);
  if (idx < 3.5) return texture(u_tex3, uv);
  return texture(u_tex4, uv);
}

void main() {
  float texIdx = floor((v_fx.w + 0.25) * 0.125);
  float mode = v_fx.w - texIdx * 8.0;
  vec4 tex = sampleAtlas(texIdx, v_uv);

  // Mode 1: Oblique Mediterranean sun-cast ground shadow silhouette
  if (mode > 0.5 && mode < 1.5) {
    if (tex.a < 0.12) discard;
    fragColor = vec4(v_tint.rgb, tex.a * v_tint.a);
    return;
  }

  float flash = v_fx.x;
  float gilded = v_fx.y;
  float crackFrac = v_fx.z;

  // Strictly Gild-Fused 3-piece guardians receive a molten-gold outer contour outline!
  if (gilded > 0.5 && tex.a < 0.45 && mode < 0.5) {
    vec2 px = 1.0 / max(u_texSize, vec2(1.0));
    float maxNb = 0.0;
    float r = 2.6;
    maxNb = max(maxNb, texture(u_tex1, v_uv + vec2(r * px.x, 0.0)).a);
    maxNb = max(maxNb, texture(u_tex1, v_uv - vec2(r * px.x, 0.0)).a);
    maxNb = max(maxNb, texture(u_tex1, v_uv + vec2(0.0, r * px.y)).a);
    maxNb = max(maxNb, texture(u_tex1, v_uv - vec2(0.0, r * px.y)).a);
    float d = 1.9;
    maxNb = max(maxNb, texture(u_tex1, v_uv + vec2(d * px.x, d * px.y)).a);
    maxNb = max(maxNb, texture(u_tex1, v_uv + vec2(-d * px.x, d * px.y)).a);
    maxNb = max(maxNb, texture(u_tex1, v_uv + vec2(d * px.x, -d * px.y)).a);
    maxNb = max(maxNb, texture(u_tex1, v_uv + vec2(-d * px.x, -d * px.y)).a);
    if (maxNb > 0.45) {
      float pulse = 0.85 + 0.15 * sin(u_time * 5.2 + v_uv.y * 8.0);
      fragColor = vec4(vec3(1.0, 0.81, 0.22) * pulse, maxNb * 0.96 * v_tint.a);
      return;
    }
  }

  if (tex.a < 0.04) discard;

  vec3 col = tex.rgb * v_tint.rgb;

  // Mode 4: Static prop / wall / foliage fast path (skips gild, ink-lift & crack checks)
  if (mode > 3.5) {
    fragColor = vec4(col, tex.a * v_tint.a);
    return;
  }

  // Cast-wide sunlit harmonization (zero extra texture taps!): lift crushed charcoal ink
  // toward warm umber-slate and align crevices/highlights with Mediterranean bounce light
  float castLuma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col + vec3(0.068, 0.054, 0.070) * tex.a, col, smoothstep(0.06, 0.36, castLuma));
  col *= mix(vec3(0.95, 0.96, 1.05), vec3(1.07, 1.01, 0.92), smoothstep(0.26, 0.76, castLuma));

  // Mode 2: Shattered guardian ghost stone pedestal silhouette
  if (mode > 1.5 && mode < 2.5) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 stone = mix(vec3(luma), vec3(0.45, 0.43, 0.40), 0.72);
    fragColor = vec4(stone, tex.a * v_tint.a * 0.46);
    return;
  }

  // Gild-Fused inner warm shimmer sheen (strictly Gild-Fused!)
  if (gilded > 0.5) {
    float band = smoothstep(0.32, 0.5, sin((v_uv.x + v_uv.y) * 9.0 - u_time * 3.4) * 0.5 + 0.5);
    col = mix(col, vec3(1.0, 0.86, 0.36), 0.18 + band * 0.20);
  }

  // Visible procedural dark ceramic crack fissures when damaged (Hero or Guardians!)
  if (crackFrac > 0.05) {
    vec2 cell = v_uv * (18.0 + crackFrac * 8.0);
    vec2 ci = floor(cell);
    vec2 cf = fract(cell);
    float d1 = abs(cf.x - 0.5 + (hash21(ci) - 0.5) * 0.5);
    float d2 = abs(cf.y - 0.5 + (hash21(ci + 13.7) - 0.5) * 0.5);
    float line = smoothstep(0.065, 0.015, min(d1, d2 * 1.15));
    float mask = step(1.0 - crackFrac * 0.75, hash21(ci * 2.1));
    col = mix(col, vec3(0.09, 0.05, 0.04), line * mask * 0.88);
  }

  // Hit flash (ivory for enemies/guardians, crimson alert for Hero cracks!)
  if (mode > 2.5 && mode < 3.5) {
    col = mix(col, vec3(1.0, 0.24, 0.32), flash * 0.78);
  } else {
    col = mix(col, vec3(1.0, 0.97, 0.88), flash * 0.80);
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), tex.a * v_tint.a);
}
`;

const SDF_VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_local;
in vec4 a_color;
in vec4 a_params; // x=kind, y=p1, z=p2, w=p3
uniform vec2 u_res;
uniform vec2 u_cam;
uniform float u_scale;
uniform float u_screenSpace;
out vec2 v_local;
out vec4 v_color;
out vec4 v_params;
void main() {
  vec2 sp = u_screenSpace > 0.5 ? a_pos : ((a_pos - u_cam) * u_scale + u_res * 0.5);
  vec2 clip = vec2(sp.x / u_res.x * 2.0 - 1.0, 1.0 - sp.y / u_res.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_local = a_local;
  v_color = a_color;
  v_params = a_params;
}
`;

const SDF_FRAG = `#version 300 es
precision mediump float;
in vec2 v_local;
in vec4 v_color;
in vec4 v_params;
out vec4 fragColor;

void main() {
  float kind = v_params.x;
  float p1 = v_params.y;
  float p2 = v_params.z;
  float p3 = v_params.w;
  float r = length(v_local);

  // 0: Soft radial glow / shadow disc / dust mote (fast polynomial falloff, zero pow()!)
  if (kind < 0.5) {
    if (r >= 0.992) discard;
    float t = 1.0 - r;
    float fall = p1 > 1.65 ? t * t : (p1 < 1.1 ? t : t * t * (1.2 - 0.2 * t));
    if (fall < 0.008) discard;
    fragColor = vec4(v_color.rgb, v_color.a * fall);
    return;
  }

  // 1: Crisp ring / locator / dashed aura (p1=thickness, p2=dashCount)
  if (kind < 1.5) {
    float inner = 1.0 - max(0.03, p1);
    if (r > 1.005 || r < inner - 0.065) discard;
    float outer = 1.0;
    float ring = smoothstep(outer, outer - 0.06, r) * smoothstep(inner - 0.06, inner, r);
    if (p2 > 0.5) {
      float ang = atan(v_local.y, v_local.x);
      float dash = smoothstep(0.0, 0.14, sin(ang * p2) + 0.18);
      ring *= dash;
    }
    if (ring < 0.01) discard;
    fragColor = vec4(v_color.rgb, v_color.a * ring);
    return;
  }

  // 2: High-contrast Crimson Thrower Danger Ring (p1=progress01, p2=isBoss)
  if (kind < 2.5) {
    if (r > 1.03) discard;
    float prog = clamp(p1, 0.0, 1.0);
    float baseFill = smoothstep(1.0, 0.96, r) * 0.17;
    float innerFill = smoothstep(prog + 0.03, prog - 0.02, r) * (0.24 + prog * 0.34);
    float rimWidth = p2 > 0.5 ? 0.075 : 0.065;
    float outerRim = smoothstep(1.0, 0.96, r) * smoothstep(1.0 - rimWidth - 0.03, 1.0 - rimWidth, r);
    float ang = atan(v_local.y, v_local.x); // -pi..pi, angle from +X
    float sweep = mod(ang + 1.5707963, 6.2831853) / 6.2831853;
    float sweptArc = outerRim * step(sweep, prog);
    float innerEdge = smoothstep(prog + 0.03, prog + 0.005, r) * smoothstep(prog - 0.045, prog - 0.018, r);

    vec3 col = vec3(0.95, 0.12, 0.25);
    float alpha = baseFill + innerFill + outerRim * 0.42;
    col = mix(col, vec3(1.0, 0.22, 0.36), clamp(sweptArc * 1.4, 0.0, 1.0));
    alpha = max(alpha, sweptArc * 0.96);
    col = mix(col, vec3(1.0, 0.92, 0.94), clamp(innerEdge * 0.9, 0.0, 1.0));
    alpha = max(alpha, innerEdge * 0.92);
    fragColor = vec4(col, clamp(alpha, 0.0, 0.98) * v_color.a);
    return;
  }

  // 3: Heavy / Boss Slam Telegraph Cone (p1=halfArc, p2=progress01)
  if (kind < 3.5) {
    if (r > 1.02) discard;
    float ang = abs(atan(v_local.y, v_local.x));
    if (ang > p1 + 0.04) discard;
    float edgeAng = smoothstep(p1 + 0.03, p1 - 0.025, ang);
    float prog = clamp(p2, 0.0, 1.0);
    float fill = smoothstep(1.0, 0.96, r) * 0.22 * edgeAng;
    float pFill = smoothstep(prog + 0.02, prog - 0.02, r) * 0.36 * edgeAng;
    float outerArc = smoothstep(1.0, 0.97, r) * smoothstep(0.91, 0.95, r) * edgeAng;
    float sideEdge = smoothstep(p1 - 0.06, p1 - 0.01, ang) * smoothstep(p1 + 0.02, p1 - 0.01, ang) * smoothstep(1.0, 0.95, r);
    float alpha = max(fill + pFill, max(outerArc, sideEdge) * 0.92);
    vec3 col = mix(vec3(0.96, 0.14, 0.26), vec3(1.0, 0.88, 0.90), max(outerArc, sideEdge) * 0.35);
    fragColor = vec4(col, clamp(alpha, 0.0, 0.96) * v_color.a);
    return;
  }

  // 4: Razor-Sharp Inked Cel-Shaded Melee Crescent Slash (p1=halfArc, p2=thickness, p3=inkRimFlag)
  if (kind < 4.5) {
    if (r > 1.01 || r < 0.55) discard;
    float ang = abs(atan(v_local.y, v_local.x));
    if (ang > p1 + 0.03) discard;
    float normA = ang / max(0.1, p1);
    float tx = max(0.0, 1.0 - normA);
    float taper = tx * (1.35 - 0.35 * tx);
    float thick = p2 * (0.18 + 0.82 * taper);
    float outer = 0.96;
    float inner = outer - thick;
    float body = smoothstep(outer + 0.012, outer - 0.01, r) * smoothstep(inner - 0.014, inner + 0.008, r);
    // Crisp dark cel-ink outline framing the blade when p3 > 0.5
    float edgeMask = smoothstep(outer + 0.022, outer + 0.004, r) * smoothstep(inner - 0.026, inner - 0.006, r) * step(normA, 0.99);
    float bandT = clamp((r - inner) / max(0.02, thick), 0.0, 1.0);
    // Stepped cel-shading: mid glaze body + crisp sunlit ivory cutting edge + motion streak cutout
    float streak = smoothstep(0.32, 0.36, bandT) * (1.0 - smoothstep(0.39, 0.43, bandT)) * (1.0 - normA);
    vec3 col = mix(v_color.rgb * 0.92, v_color.rgb * 1.18, step(0.45, bandT));
    col = mix(col, vec3(1.0, 0.98, 0.92), step(0.76, bandT) * (1.0 - normA * 0.45));
    col = mix(col, vec3(1.0, 0.99, 0.94), streak * 0.65);
    if (p3 > 0.5) {
      float inkOnly = clamp(edgeMask - body, 0.0, 1.0);
      vec3 inkCol = vec3(0.12, 0.06, 0.04);
      col = mix(col, inkCol, inkOnly);
      float aOut = max(body, inkOnly * 0.88) * v_color.a * smoothstep(1.0, 0.86, normA);
      if (aOut < 0.02) discard;
      fragColor = vec4(col, clamp(aOut, 0.0, 1.0));
      return;
    }
    float alpha = body * v_color.a * smoothstep(1.0, 0.84, normA);
    if (alpha < 0.02) discard;
    fragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    return;
  }

  // 5: Crisp Inked Piercing Lance / Beam Capsule (p1=coreFrac)
  if (kind < 5.5) {
    float dy = abs(v_local.y);
    float dx = max(0.0, abs(v_local.x) - 0.84) / 0.16;
    float d = length(vec2(dx, dy));
    if (d > 1.0) discard;
    float body = smoothstep(0.92, 0.72, d);
    float core = smoothstep(max(0.24, p1), 0.14, dy) * smoothstep(0.98, 0.80, abs(v_local.x));
    vec3 col = mix(v_color.rgb, vec3(1.0, 0.99, 0.95), step(0.45, core) * 0.92);
    fragColor = vec4(col, clamp(body * 0.94 + core * 0.4, 0.0, 1.0) * v_color.a);
    return;
  }

  // 6: Asymmetric Tapered Ceramic Shatter Shard (zero boxy square/diamond!)
  if (kind < 6.5) {
    float x = v_local.x;
    float y = v_local.y;
    // Skewed triangular-wedge shard contour
    float topLine = (x + 0.95) * 0.52 - 0.08;
    float botLine = -(x + 0.95) * 0.34 - 0.06;
    float rightCut = (x - 0.88) + abs(y) * 0.55;
    float inside = smoothstep(0.08, -0.04, y - topLine)
      * smoothstep(0.08, -0.04, botLine - y)
      * smoothstep(0.06, -0.04, rightCut)
      * smoothstep(-0.98, -0.84, x);
    if (inside < 0.05) discard;
    float facet = y > -0.06 ? 1.18 : 0.70;
    vec3 shardCol = clamp(v_color.rgb * facet, 0.0, 1.0);
    fragColor = vec4(shardCol, v_color.a * inside);
    return;
  }

  // 7: Soft Capsule Ribbon Segment (Chorus Charge Light)
  if (kind < 7.5) {
    float d = abs(v_local.y);
    float glow = smoothstep(1.0, 0.0, d);
    float core = smoothstep(max(0.18, p1), 0.04, d);
    vec3 col = mix(v_color.rgb, vec3(1.0, 0.99, 0.94), core * 0.75);
    fragColor = vec4(col, (glow * 0.48 + core * 0.76) * v_color.a);
    return;
  }

  // 8: Critical Low-HP Screen-Edge Vignette
  float vig = smoothstep(p1, 1.0, length(v_local * vec2(0.88, 1.0)));
  if (vig < 0.01) discard;
  fragColor = vec4(v_color.rgb, v_color.a * vig * vig);
}
`;

// ---------------------------------------------------------------------------
// Shader & Geometry Helpers
// ---------------------------------------------------------------------------

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('WebGL2 createShader failed.');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s) ?? 'unknown';
    gl.deleteShader(s);
    throw new Error(`WebGL2 shader compile error: ${info}`);
  }
  return s;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('WebGL2 createProgram failed.');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) ?? 'unknown';
    gl.deleteProgram(prog);
    throw new Error(`WebGL2 program link error: ${info}`);
  }
  return prog;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 6) {
    const n = parseInt(clean, 16);
    if (!Number.isNaN(n)) {
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
  }
  return [1, 0.96, 0.88];
}

function createWhiteFallbackTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('createTexture failed');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([140, 88, 60, 255]),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return tex;
}

interface GpuTextureEntry {
  readonly tex: WebGLTexture;
  readonly width: number;
  readonly height: number;
}

interface SpriteDrawCmd {
  readonly sortY: number;
  readonly atlasKey: AtlasTextureKey;
  readonly frame: AtlasFrameRect;
  readonly cx: number;
  readonly footY: number;
  readonly drawW: number;
  readonly drawH: number;
  readonly flipX: boolean;
  readonly tiltRad: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
  readonly flash01: number;
  readonly gilded01: number;
  readonly crackFrac01: number;
  readonly mode: number; // 0=lit, 1=shadow, 2=shattered, 3=heroHit
}

// Decorative Mediterranean cypress + bougainvillea + amphorae clusters along perimeter terrace walls (strictly outside arena!)
const PERIMETER_FOLIAGE: ReadonlyArray<{ readonly x: number; readonly y: number; readonly s: number; readonly flip: boolean }> = [
  { x: -1148, y: -640, s: 1.15, flip: false },
  { x: 1148, y: -640, s: 1.15, flip: true },
  { x: -1148, y: 615, s: 1.18, flip: true },
  { x: 1148, y: 615, s: 1.18, flip: false },
  { x: -840, y: -746, s: 0.94, flip: false },
  { x: -580, y: -754, s: 0.84, flip: true },
  { x: 580, y: -754, s: 0.84, flip: false },
  { x: 840, y: -746, s: 0.94, flip: true },
  { x: -680, y: 742, s: 0.95, flip: true },
  { x: 0, y: 746, s: 1.02, flip: false },
  { x: 680, y: 742, s: 0.95, flip: false },
  { x: -1148, y: -180, s: 0.92, flip: false },
  { x: -1148, y: 210, s: 0.94, flip: true },
  { x: 1148, y: -180, s: 0.92, flip: true },
  { x: 1148, y: 210, s: 0.94, flip: false },
];

// Grounded limestone courtyard braziers flanking Boss Sanctuary archway & causeway entries (strictly decorative)
const COURTYARD_BRAZIERS: ReadonlyArray<{ readonly x: number; readonly y: number; readonly s: number }> = [
  { x: -190, y: -632, s: 0.95 },
  { x: 190, y: -632, s: 0.95 },
  { x: -252, y: -492, s: 0.80 },
  { x: 252, y: -492, s: 0.80 },
  { x: -240, y: 396, s: 0.78 },
  { x: 240, y: 396, s: 0.78 },
  { x: -626, y: -102, s: 0.76 },
  { x: 626, y: -102, s: 0.76 },
];

// Painted Mediterranean amphorae & glazed tile stacks tucked flush beside kilns & perimeter walls (zero freestanding mid-corridor stamps!)
const COURTYARD_AMPHORAE: ReadonlyArray<{ readonly x: number; readonly y: number; readonly s: number; readonly flip: boolean }> = [
  { x: -600, y: -314, s: 0.88, flip: false },
  { x: 600, y: -312, s: 0.88, flip: true },
  { x: -600, y: 316, s: 0.88, flip: true },
  { x: 600, y: 314, s: 0.88, flip: false },
  { x: -456, y: -692, s: 0.90, flip: false },
  { x: 456, y: -692, s: 0.90, flip: true },
  { x: -846, y: -692, s: 0.92, flip: true },
  { x: 846, y: -692, s: 0.92, flip: false },
  { x: -1052, y: -180, s: 0.88, flip: false },
  { x: 1052, y: -180, s: 0.88, flip: true },
  { x: -1052, y: 205, s: 0.88, flip: true },
  { x: 1052, y: 205, s: 0.88, flip: false },
];

// All playable courtyard tiles (including the flush turquoise inlaid border) are dry solid ceramic — zero actors wade on water.
function isWorldWater(_x: number, _y: number, _halfW: number, _halfH: number): boolean {
  return false;
}

// ---------------------------------------------------------------------------
// Unified WebGL2 2.5D Renderer + Crisp Diegetic 2D Overlay
// ---------------------------------------------------------------------------

export class SunlitWebGL2Renderer implements ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly diegeticLayer: HTMLDivElement;
  private readonly dPips: HTMLDivElement[] = [];
  private readonly dReforms: Array<{ root: HTMLDivElement; arc: SVGCircleElement; num: HTMLSpanElement }> = [];
  private readonly dKilnBadges: Array<{
    root: HTMLDivElement;
    dotRepair: HTMLSpanElement;
    dotAfford: HTMLSpanElement;
  }> = [];
  private readonly dCallouts: HTMLDivElement[] = [];
  private readonly dOpeningBanner: HTMLDivElement;
  private readonly dBossWrap: HTMLDivElement;
  private readonly dBossFill: HTMLDivElement;
  private readonly dBossLabel: HTMLDivElement;
  private readonly dBossTag: HTMLDivElement;
  private readonly dChevrons: Array<{
    root: HTMLDivElement;
    text: HTMLSpanElement;
    arrow: HTMLSpanElement;
  }> = [];
  private readonly gl: WebGL2RenderingContext;

  private readonly courtyardProg: WebGLProgram;
  private readonly courtyardBakeProg: WebGLProgram;
  private readonly courtyardVao: WebGLVertexArrayObject;
  private readonly courtyardLocs: {
    baked: WebGLUniformLocation | null;
    uvScale: WebGLUniformLocation | null;
    uvOff: WebGLUniformLocation | null;
  };
  private readonly bakedCourtyardTex: WebGLTexture;
  private readonly bakedCourtyardFbo: WebGLFramebuffer;
  private bakedCourtyardKey = '';
  private bakedCourtyardNearest = false;
  private readonly bakeHalfW = 1380;
  private readonly bakeHalfH = 1020;

  private readonly spriteProg: WebGLProgram;
  private readonly spriteVao: WebGLVertexArrayObject;
  private readonly spriteVbo: WebGLBuffer;
  private readonly spriteBuf = new Float32Array(26000);
  private readonly spriteLocs: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    scale: WebGLUniformLocation | null;
    texSize: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
  };

  private readonly sdfProg: WebGLProgram;
  private readonly sdfVao: WebGLVertexArrayObject;
  private readonly sdfVbo: WebGLBuffer;
  private readonly sdfBuf = new Float32Array(26000);
  private readonly sdfLocs: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    scale: WebGLUniformLocation | null;
    screenSpace: WebGLUniformLocation | null;
  };

  private readonly fallbackTex: WebGLTexture;
  private readonly mosaicTex: WebGLTexture;
  private readonly bossSealTex: WebGLTexture;
  private assets: LoadedBakedAssets | null = null;
  private textures: Partial<Record<AtlasTextureKey, GpuTextureEntry>> = {};
  public readonly ready: Promise<void>;

  private cssWidth = 1280;
  private cssHeight = 800;
  private lastRenderTick = -1;

  private burstIdSeq = 1;
  private bursts: ClientBurst[] = [];
  private decals: AftermathDecal[] = [];
  private callouts: FloatingCallout[] = [];

  private readonly enemyFlashUntil = new Map<number, number>();
  private readonly guardianFlashUntil = new Map<number, number>();
  private readonly guardianPulseUntil = new Map<number, number>();
  private readonly pillarPulseUntil = new Map<number, number>();
  private heroHitFlashUntil = -1;
  private heroVignetteFlashUntil = -1;

  private shakePower = 0;
  private shakeUntilTick = -1;
  private shakeDuration = 1;
  private camX = 0;
  private camY = 0;
  private camInitialized = false;

  public constructor(canvas: HTMLCanvasElement, _overlayEl?: HTMLElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      premultipliedAlpha: false,
    });
    if (!gl) {
      throw new Error('WebGL2 context is unavailable on #game-canvas.');
    }
    this.gl = gl;

    const existingLayer = document.getElementById('hud-diegetic-layer') as HTMLDivElement | null;
    if (existingLayer) {
      this.diegeticLayer = existingLayer;
    } else {
      const layer = document.createElement('div');
      layer.id = 'hud-diegetic-layer';
      layer.setAttribute('aria-hidden', 'true');
      canvas.parentElement?.insertBefore(layer, canvas.nextSibling);
      this.diegeticLayer = layer;
    }
    this.diegeticLayer.hidden = true;
    this.diegeticLayer.innerHTML = '';

    // Pre-allocate small reusable DOM pools (zero allocations during combat frames)
    for (let i = 0; i < 4; i += 1) {
      const pip = document.createElement('div');
      pip.className = 'd-pip';
      pip.hidden = true;
      this.diegeticLayer.appendChild(pip);
      this.dPips.push(pip);

      const ref = document.createElement('div');
      ref.className = 'd-reform';
      ref.hidden = true;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 34 34');
      svg.setAttribute('width', '34');
      svg.setAttribute('height', '34');
      const bgRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      bgRing.setAttribute('cx', '17');
      bgRing.setAttribute('cy', '17');
      bgRing.setAttribute('r', '14');
      bgRing.setAttribute('fill', 'none');
      bgRing.setAttribute('stroke', 'rgba(20,12,8,0.78)');
      bgRing.setAttribute('stroke-width', '4.2');
      const fgArc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      fgArc.setAttribute('cx', '17');
      fgArc.setAttribute('cy', '17');
      fgArc.setAttribute('r', '14');
      fgArc.setAttribute('fill', 'none');
      fgArc.setAttribute('stroke', '#82e8d4');
      fgArc.setAttribute('stroke-width', '2.8');
      fgArc.setAttribute('transform', 'rotate(-90 17 17)');
      const circ = 2 * Math.PI * 14;
      fgArc.setAttribute('stroke-dasharray', String(circ));
      fgArc.setAttribute('stroke-dashoffset', String(circ));
      svg.appendChild(bgRing);
      svg.appendChild(fgArc);
      ref.appendChild(svg);
      const refNum = document.createElement('span');
      refNum.className = 'd-reform-num';
      refNum.textContent = String(i + 1);
      ref.appendChild(refNum);
      this.diegeticLayer.appendChild(ref);
      this.dReforms.push({ root: ref, arc: fgArc, num: refNum });

      const kb = document.createElement('div');
      kb.className = 'd-kiln-badge';
      kb.hidden = true;
      kb.textContent = 'KILN · E';
      const dotR = document.createElement('span');
      dotR.className = 'd-kiln-dot repair';
      dotR.textContent = 'MEND';
      dotR.title = 'Mends cracked Hero & shattered band';
      dotR.hidden = true;
      const dotA = document.createElement('span');
      dotA.className = 'd-kiln-dot afford';
      dotA.textContent = 'BUY';
      dotA.title = 'Can afford a Guardian piece';
      dotA.hidden = true;
      kb.appendChild(dotR);
      kb.appendChild(dotA);
      this.diegeticLayer.appendChild(kb);
      this.dKilnBadges.push({ root: kb, dotRepair: dotR, dotAfford: dotA });
    }

    for (let i = 0; i < 16; i += 1) {
      const c = document.createElement('div');
      c.className = 'd-callout';
      c.hidden = true;
      this.diegeticLayer.appendChild(c);
      this.dCallouts.push(c);
    }

    const banner = document.createElement('div');
    banner.className = 'd-opening-banner';
    banner.textContent = 'HOLD THE TERRACE  ·  BREAK THE WARDEN';
    banner.hidden = true;
    this.diegeticLayer.appendChild(banner);
    this.dOpeningBanner = banner;

    const bossWrap = document.createElement('div');
    bossWrap.className = 'd-boss-wrap';
    bossWrap.hidden = true;
    const bossBar = document.createElement('div');
    bossBar.className = 'd-boss-bar';
    const bossFill = document.createElement('div');
    bossFill.className = 'd-boss-fill';
    bossBar.appendChild(bossFill);
    for (const frac of ['33%', '66%']) {
      const notch = document.createElement('div');
      notch.className = 'd-boss-notch';
      notch.style.left = frac;
      bossBar.appendChild(notch);
    }
    const bossLabel = document.createElement('div');
    bossLabel.className = 'd-boss-label';
    bossBar.appendChild(bossLabel);
    const bossTag = document.createElement('div');
    bossTag.className = 'd-boss-tag';
    bossTag.hidden = true;
    bossWrap.appendChild(bossBar);
    bossWrap.appendChild(bossTag);
    this.diegeticLayer.appendChild(bossWrap);
    this.dBossWrap = bossWrap;
    this.dBossFill = bossFill;
    this.dBossLabel = bossLabel;
    this.dBossTag = bossTag;

    for (let i = 0; i < 3; i += 1) {
      const root = document.createElement('div');
      root.className = 'd-chevron';
      root.hidden = true;
      const text = document.createElement('span');
      const arrow = document.createElement('span');
      arrow.className = 'd-chevron-arrow';
      root.appendChild(text);
      root.appendChild(arrow);
      this.diegeticLayer.appendChild(root);
      this.dChevrons.push({ root, text, arrow });
    }

    // Compile programs
    this.courtyardProg = createProgram(gl, COURTYARD_BLIT_VERT, COURTYARD_BLIT_FRAG);
    this.courtyardBakeProg = createProgram(gl, COURTYARD_VERT, COURTYARD_BAKE_FRAG);
    this.spriteProg = createProgram(gl, SPRITE_VERT, SPRITE_FRAG);
    this.sdfProg = createProgram(gl, SDF_VERT, SDF_FRAG);

    const bTex = gl.createTexture();
    if (!bTex) throw new Error('WebGL2 baked courtyard texture init failed');
    this.bakedCourtyardTex = bTex;
    const bFbo = gl.createFramebuffer();
    if (!bFbo) throw new Error('WebGL2 baked courtyard FBO init failed');
    this.bakedCourtyardFbo = bFbo;
    gl.bindTexture(gl.TEXTURE_2D, bTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([122, 74, 52, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Courtyard fullscreen quad VAO (used for one-time bake pass)
    const cv = gl.createVertexArray();
    const cb = gl.createBuffer();
    if (!cv || !cb) throw new Error('WebGL2 VAO/VBO init failed');
    this.courtyardVao = cv;
    gl.bindVertexArray(cv);
    gl.bindBuffer(gl.ARRAY_BUFFER, cb);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const cPos = gl.getAttribLocation(this.courtyardBakeProg, 'a_pos');
    gl.enableVertexAttribArray(cPos);
    gl.vertexAttribPointer(cPos, 2, gl.FLOAT, false, 0, 0);

    this.courtyardLocs = {
      baked: gl.getUniformLocation(this.courtyardProg, 'u_baked'),
      uvScale: gl.getUniformLocation(this.courtyardProg, 'u_uvScale'),
      uvOff: gl.getUniformLocation(this.courtyardProg, 'u_uvOff'),
    };
    const cBlitPos = gl.getAttribLocation(this.courtyardProg, 'a_pos');
    if (cBlitPos >= 0 && cBlitPos !== cPos) {
      gl.enableVertexAttribArray(cBlitPos);
      gl.vertexAttribPointer(cBlitPos, 2, gl.FLOAT, false, 0, 0);
    }

    // Sprite batch VAO (12 floats per vertex: pos2, uv2, tint4, fx4)
    const sv = gl.createVertexArray();
    const sb = gl.createBuffer();
    if (!sv || !sb) throw new Error('WebGL2 sprite VAO init failed');
    this.spriteVao = sv;
    this.spriteVbo = sb;
    gl.bindVertexArray(sv);
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, this.spriteBuf.byteLength, gl.DYNAMIC_DRAW);
    const sStride = 12 * 4;
    const sPos = gl.getAttribLocation(this.spriteProg, 'a_pos');
    const sUv = gl.getAttribLocation(this.spriteProg, 'a_uv');
    const sTint = gl.getAttribLocation(this.spriteProg, 'a_tint');
    const sFx = gl.getAttribLocation(this.spriteProg, 'a_fx');
    gl.enableVertexAttribArray(sPos);
    gl.vertexAttribPointer(sPos, 2, gl.FLOAT, false, sStride, 0);
    gl.enableVertexAttribArray(sUv);
    gl.vertexAttribPointer(sUv, 2, gl.FLOAT, false, sStride, 8);
    gl.enableVertexAttribArray(sTint);
    gl.vertexAttribPointer(sTint, 4, gl.FLOAT, false, sStride, 16);
    gl.enableVertexAttribArray(sFx);
    gl.vertexAttribPointer(sFx, 4, gl.FLOAT, false, sStride, 32);

    this.spriteLocs = {
      res: gl.getUniformLocation(this.spriteProg, 'u_res'),
      cam: gl.getUniformLocation(this.spriteProg, 'u_cam'),
      scale: gl.getUniformLocation(this.spriteProg, 'u_scale'),
      texSize: gl.getUniformLocation(this.spriteProg, 'u_texSize'),
      time: gl.getUniformLocation(this.spriteProg, 'u_time'),
    };
    gl.useProgram(this.spriteProg);
    for (let u = 0; u < 5; u += 1) {
      gl.uniform1i(gl.getUniformLocation(this.spriteProg, `u_tex${u}`), u);
    }

    // SDF batch VAO (12 floats per vertex: pos2, local2, color4, params4)
    const dv = gl.createVertexArray();
    const db = gl.createBuffer();
    if (!dv || !db) throw new Error('WebGL2 SDF VAO init failed');
    this.sdfVao = dv;
    this.sdfVbo = db;
    gl.bindVertexArray(dv);
    gl.bindBuffer(gl.ARRAY_BUFFER, db);
    gl.bufferData(gl.ARRAY_BUFFER, this.sdfBuf.byteLength, gl.DYNAMIC_DRAW);
    const dPos = gl.getAttribLocation(this.sdfProg, 'a_pos');
    const dLoc = gl.getAttribLocation(this.sdfProg, 'a_local');
    const dCol = gl.getAttribLocation(this.sdfProg, 'a_color');
    const dPar = gl.getAttribLocation(this.sdfProg, 'a_params');
    gl.enableVertexAttribArray(dPos);
    gl.vertexAttribPointer(dPos, 2, gl.FLOAT, false, sStride, 0);
    gl.enableVertexAttribArray(dLoc);
    gl.vertexAttribPointer(dLoc, 2, gl.FLOAT, false, sStride, 8);
    gl.enableVertexAttribArray(dCol);
    gl.vertexAttribPointer(dCol, 4, gl.FLOAT, false, sStride, 16);
    gl.enableVertexAttribArray(dPar);
    gl.vertexAttribPointer(dPar, 4, gl.FLOAT, false, sStride, 32);

    this.sdfLocs = {
      res: gl.getUniformLocation(this.sdfProg, 'u_res'),
      cam: gl.getUniformLocation(this.sdfProg, 'u_cam'),
      scale: gl.getUniformLocation(this.sdfProg, 'u_scale'),
      screenSpace: gl.getUniformLocation(this.sdfProg, 'u_screenSpace'),
    };

    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    this.fallbackTex = createWhiteFallbackTexture(gl);
    const transparent = gl.createTexture();
    if (!transparent) throw new Error('createTexture failed');
    gl.bindTexture(gl.TEXTURE_2D, transparent);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.mosaicTex = transparent;

    const transparentSeal = gl.createTexture();
    if (!transparentSeal) throw new Error('createTexture failed');
    gl.bindTexture(gl.TEXTURE_2D, transparentSeal);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 0]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.bossSealTex = transparentSeal;

    this.resize();
    this.ready = loadBakedAssets()
      .then((loaded) => {
        this.assets = loaded;
        this.uploadTextures(loaded);
      })
      .catch((err) => {
        console.error('[SunlitWebGL2Renderer] Failed to load atlases:', err);
      });
  }

  private uploadTextures(loaded: LoadedBakedAssets): void {
    const gl = this.gl;
    const keys = Object.keys(loaded.images) as AtlasTextureKey[];
    for (const key of keys) {
      const img = loaded.images[key];
      const tex = gl.createTexture();
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      const isTile = key === 'terracotta_floor' || key === 'limestone_apron';
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, isTile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, isTile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isTile ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (isTile) gl.generateMipmap(gl.TEXTURE_2D);
      this.textures[key] = { tex, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
    }

    // Crop dedicated plaza_mosaic texture from atlas_actors for clean direct sampling in courtyard shader
    const mosaicFrame = loaded.manifest.frames['plaza_mosaic'];
    if (mosaicFrame) {
      const [sx, sy, sw, sh] = mosaicFrame.px;
      const off = document.createElement('canvas');
      off.width = sw;
      off.height = sh;
      const octx = off.getContext('2d');
      if (octx) {
        octx.drawImage(loaded.images.atlas_actors, sx, sy, sw, sh, 0, 0, sw, sh);
        gl.bindTexture(gl.TEXTURE_2D, this.mosaicTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    }

    // Crop dedicated boss_sanctuary_seal from atlas_courtyard for the northern Boss arena medallion
    const sealFrame = loaded.manifest.frames['boss_sanctuary_seal'];
    if (sealFrame && loaded.images.atlas_courtyard) {
      const [sx, sy, sw, sh] = sealFrame.px;
      const off = document.createElement('canvas');
      off.width = sw;
      off.height = sh;
      const octx = off.getContext('2d');
      if (octx) {
        octx.drawImage(loaded.images.atlas_courtyard, sx, sy, sw, sh, 0, 0, sw, sh);
        gl.bindTexture(gl.TEXTURE_2D, this.bossSealTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    }
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || window.innerWidth || 1280));
    const height = Math.max(240, Math.floor(rect.height || window.innerHeight || 800));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssWidth = width;
    this.cssHeight = height;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  public resetCosmetics(): void {
    this.bursts = [];
    this.decals = [];
    this.callouts = [];
    this.enemyFlashUntil.clear();
    this.guardianFlashUntil.clear();
    this.guardianPulseUntil.clear();
    this.pillarPulseUntil.clear();
    this.heroHitFlashUntil = -1;
    this.heroVignetteFlashUntil = -1;
    this.shakePower = 0;
    this.shakeUntilTick = -1;
    this.shakeDuration = 1;
    this.camX = 0;
    this.camY = 0;
    this.camInitialized = false;
    this.lastRenderTick = -1;
  }

  private addShake(tick: number, power: number, durationTicks: number): void {
    const currentRem =
      this.shakeUntilTick > tick
        ? this.shakePower * ((this.shakeUntilTick - tick) / Math.max(1, this.shakeDuration))
        : 0;
    if (power >= currentRem) {
      this.shakePower = power;
      this.shakeDuration = Math.max(4, durationTicks);
      this.shakeUntilTick = tick + this.shakeDuration;
    }
  }

  private pushCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    tick: number,
    scale: number,
  ): void {
    let cy = y;
    for (let iter = 0; iter < 4; iter += 1) {
      const hit = this.callouts.some((c) => Math.abs(c.x - x) < 96 && Math.abs(c.y - cy) < 24);
      if (!hit) break;
      cy -= 24;
    }
    this.callouts.push({
      id: this.burstIdSeq++,
      x,
      y: cy,
      text,
      color,
      bornTick: tick,
      lifeTicks: 48,
      scale,
    });
  }

  public ingestSimEvents(events: readonly SimEvent[], tick: number): void {
    if (tick < this.lastRenderTick) this.resetCosmetics();
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (!ev) continue;
      const created = createBurstsFromSimEvent(ev, tick, () => this.burstIdSeq++);
      for (let b = 0; b < created.length; b += 1) {
        const item = created[b];
        if (item) this.bursts.push(item);
      }
      switch (ev.type) {
        case 'enemy_hit':
          this.enemyFlashUntil.set(ev.enemyId, tick + 7);
          break;
        case 'enemy_killed':
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: ev.role === 'heavy' || ev.role === 'boss' ? 260 : 160,
            radius: ev.role === 'boss' ? 48 : ev.role === 'heavy' ? 32 : 16,
            kind: 'shards',
          });
          if (ev.role === 'heavy') this.addShake(tick, 6, 10);
          break;
        case 'chorus_strike':
          if (ev.isFull) this.addShake(tick, 5.2, 10);
          break;
        case 'guardian_attack':
          this.guardianPulseUntil.set(ev.guardianId, tick + 12);
          break;
        case 'guardian_crack':
          this.guardianFlashUntil.set(ev.guardianId, tick + 10);
          this.addShake(tick, 3.2, 8);
          break;
        case 'guardian_shatter': {
          const def = GUARDIAN_CATALOG[ev.guardianKind];
          this.guardianFlashUntil.set(ev.guardianId, tick + 14);
          this.addShake(tick, 7.5, 14);
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: 260,
            radius: 34,
            kind: 'shards',
          });
          this.pushCallout(ev.x, ev.y, 'SHATTER!', ev.gilded ? '#ffdf5e' : def.highlight, tick, 1.16);
          break;
        }
        case 'guardian_reform':
          this.guardianPulseUntil.set(ev.guardianId, tick + 16);
          this.pushCallout(ev.x, ev.y, 'REFORMED!', '#c8f8ec', tick, 1.08);
          break;
        case 'hero_crack':
          this.heroHitFlashUntil = tick + 16;
          this.heroVignetteFlashUntil = tick + 28;
          this.addShake(tick, 9.5, 16);
          break;
        case 'hero_down':
          this.heroHitFlashUntil = tick + 30;
          this.heroVignetteFlashUntil = tick + 45;
          this.addShake(tick, 14, 22);
          break;
        case 'heavy_slam':
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.targetX,
            y: ev.targetY,
            bornTick: tick,
            lifeTicks: 220,
            radius: ev.role === 'boss' ? 66 : 52,
            kind: 'scorch',
          });
          this.addShake(tick, ev.role === 'boss' ? 11 : 7.5, 15);
          break;
        case 'heavy_interrupt':
          this.addShake(tick, 8.5, 14);
          this.pushCallout(ev.x, ev.y, 'INTERRUPT!', '#fff8d4', tick, 1.28);
          break;
        case 'combo_trigger':
          if (ev.combo === 'flash_kiln') {
            this.decals.push({
              id: this.burstIdSeq++,
              x: ev.x,
              y: ev.y,
              bornTick: tick,
              lifeTicks: 220,
              radius: 48,
              kind: 'scorch',
            });
            this.addShake(tick, 7.2, 12);
            this.pushCallout(ev.x, ev.y, 'FLASH-KILN!', '#ffb95e', tick, 1.24);
          } else if (ev.combo === 'steam') {
            this.addShake(tick, 4.5, 9);
            this.pushCallout(ev.x, ev.y, 'STEAM!', '#bff6ff', tick, 1.15);
          } else {
            this.addShake(tick, 4.0, 8);
            this.pushCallout(ev.x, ev.y, 'BRITTLE!', '#9eeaff', tick, 1.12);
          }
          break;
        case 'pillar_pulse':
          this.pillarPulseUntil.set(ev.pillarId, tick + 18);
          this.pushCallout(ev.x, ev.y, 'ECHO!', '#90f5e6', tick, 1.1);
          break;
        case 'kiln_ring':
          this.addShake(tick, 6.5, 14);
          break;
        case 'gild_fuse':
          if (ev.guardianId > 0) this.guardianPulseUntil.set(ev.guardianId, tick + 22);
          this.addShake(tick, 8.0, 14);
          this.pushCallout(ev.x, ev.y, 'GILD-FUSED!', '#ffdf5e', tick, 1.32);
          break;
        case 'boss_arrive':
          this.addShake(tick, 12, 22);
          this.pushCallout(ev.x, ev.y, 'KILN-WARDEN!', '#ff9688', tick, 1.34);
          break;
        case 'boss_break':
          this.addShake(tick, 10.5, 18);
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: 280,
            radius: 44,
            kind: 'shards',
          });
          this.pushCallout(ev.x, ev.y, 'CARAPACE BREAK!', '#ffe5a8', tick, 1.24);
          break;
        case 'victory':
          this.addShake(tick, 9, 20);
          this.pushCallout(ev.x, ev.y, 'WARDEN SHATTERED!', '#fff4bd', tick, 1.38);
          break;
        default:
          break;
      }
    }
    if (this.bursts.length > 140) this.bursts = this.bursts.slice(-140);
    if (this.decals.length > 26) this.decals = this.decals.slice(-26);
    if (this.callouts.length > 12) this.callouts = this.callouts.slice(-12);
  }

  private pruneCosmetics(tick: number): void {
    if (tick < this.lastRenderTick) this.resetCosmetics();
    this.lastRenderTick = tick;
    this.bursts = this.bursts.filter((b) => tick >= b.bornTick && tick - b.bornTick < b.lifeTicks);
    this.decals = this.decals.filter((d) => tick >= d.bornTick && tick - d.bornTick < d.lifeTicks);
    this.callouts = this.callouts.filter((c) => tick >= c.bornTick && tick - c.bornTick < c.lifeTicks);
    for (const [id, until] of this.enemyFlashUntil) if (until <= tick) this.enemyFlashUntil.delete(id);
    for (const [id, until] of this.guardianFlashUntil) if (until <= tick) this.guardianFlashUntil.delete(id);
    for (const [id, until] of this.guardianPulseUntil) if (until <= tick) this.guardianPulseUntil.delete(id);
    for (const [id, until] of this.pillarPulseUntil) if (until <= tick) this.pillarPulseUntil.delete(id);
  }

  private getFlash01(untilTick: number | undefined, currentTick: number, span: number): number {
    if (untilTick === undefined || untilTick <= currentTick) return 0;
    return Math.max(0, Math.min(1, (untilTick - currentTick) / Math.max(1, span)));
  }

  private getShakeOffset(tick: number): { x: number; y: number } {
    if (this.shakeUntilTick <= tick || this.shakePower <= 0.05) return { x: 0, y: 0 };
    const frac = Math.max(0, Math.min(1, (this.shakeUntilTick - tick) / Math.max(1, this.shakeDuration)));
    const amp = this.shakePower * frac * frac;
    const angle = tick * 2.39996 + this.shakePower;
    return { x: Math.cos(angle) * amp, y: Math.sin(angle * 1.31) * amp };
  }

  // Push one SDF quad into sdfBuf (cursor returned)
  private pushSdfQuad(
    cursor: number,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    angleRad: number,
    r: number,
    g: number,
    b: number,
    a: number,
    kind: number,
    p1 = 0,
    p2 = 0,
    p3 = 0,
  ): number {
    if (cursor + 72 > this.sdfBuf.length) return cursor;
    const ca = Math.cos(angleRad);
    const sa = Math.sin(angleRad);
    const buf = this.sdfBuf;

    const write = (idx: number, lx: number, ly: number): void => {
      const wx = cx + lx * halfW * ca - ly * halfH * sa;
      const wy = cy + lx * halfW * sa + ly * halfH * ca;
      buf[idx] = wx;
      buf[idx + 1] = wy;
      buf[idx + 2] = lx;
      buf[idx + 3] = ly;
      buf[idx + 4] = r;
      buf[idx + 5] = g;
      buf[idx + 6] = b;
      buf[idx + 7] = a;
      buf[idx + 8] = kind;
      buf[idx + 9] = p1;
      buf[idx + 10] = p2;
      buf[idx + 11] = p3;
    };

    write(cursor, -1, -1);
    write(cursor + 12, 1, -1);
    write(cursor + 24, -1, 1);
    write(cursor + 36, -1, 1);
    write(cursor + 48, 1, -1);
    write(cursor + 60, 1, 1);
    return cursor + 72;
  }

  private pushRibbonSeg(
    cursor: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    halfWidth: number,
    r: number,
    g: number,
    b: number,
    a: number,
    coreFrac: number,
  ): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return cursor;
    return this.pushSdfQuad(
      cursor,
      (x0 + x1) * 0.5,
      (y0 + y1) * 0.5,
      len * 0.5,
      halfWidth,
      Math.atan2(dy, dx),
      r,
      g,
      b,
      a,
      7,
      coreFrac,
    );
  }

  private flushSdf(
    cursor: number,
    camX: number,
    camY: number,
    scale: number,
    additive: boolean,
    screenSpace = false,
  ): void {
    if (cursor <= 0) return;
    const gl = this.gl;
    gl.useProgram(this.sdfProg);
    gl.bindVertexArray(this.sdfVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sdfVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sdfBuf, 0, cursor);
    gl.uniform2f(this.sdfLocs.res, this.cssWidth, this.cssHeight);
    gl.uniform2f(this.sdfLocs.cam, camX, camY);
    gl.uniform1f(this.sdfLocs.scale, scale);
    gl.uniform1f(this.sdfLocs.screenSpace, screenSpace ? 1.0 : 0.0);
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, cursor / 12);
    if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  private getSpriteTexUnit(key: AtlasTextureKey): number {
    switch (key) {
      case 'atlas_actors': return 0;
      case 'atlas_guardians': return 1;
      case 'atlas_courtyard': return 2;
      case 'north_archway': return 3;
      case 'sprite_boss': return 4;
      default: return -1;
    }
  }

  private flushSpriteBatch(
    cmds: SpriteDrawCmd[],
    camX: number,
    camY: number,
    scale: number,
    timeSec: number,
    bindAtlases: boolean,
  ): void {
    if (cmds.length === 0) return;
    const gl = this.gl;
    if (bindAtlases) {
      gl.useProgram(this.spriteProg);
      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
      gl.uniform2f(this.spriteLocs.res, this.cssWidth, this.cssHeight);
      gl.uniform2f(this.spriteLocs.cam, camX, camY);
      gl.uniform1f(this.spriteLocs.scale, scale);
      gl.uniform1f(this.spriteLocs.time, timeSec);
      const gTex = this.textures.atlas_guardians;
      gl.uniform2f(this.spriteLocs.texSize, gTex?.width ?? 1024, gTex?.height ?? 1024);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const keys: readonly AtlasTextureKey[] = [
        'atlas_actors',
        'atlas_guardians',
        'atlas_courtyard',
        'north_archway',
        'sprite_boss',
      ];
      for (let u = 0; u < keys.length; u += 1) {
        const entry = this.textures[keys[u]!];
        gl.activeTexture(gl.TEXTURE0 + u);
        gl.bindTexture(gl.TEXTURE_2D, entry ? entry.tex : this.fallbackTex);
      }
      gl.activeTexture(gl.TEXTURE0);
    }

    let i = 0;
    while (i < cmds.length) {
      let cursor = 0;
      while (i < cmds.length) {
        const c = cmds[i];
        if (!c) {
          i += 1;
          continue;
        }
        const texUnit = this.getSpriteTexUnit(c.atlasKey);
        if (texUnit < 0 || !this.textures[c.atlasKey]) {
          i += 1;
          continue;
        }
        if (cursor + 72 > this.spriteBuf.length) break;

        const hw = c.drawW * 0.5;
        const anchorOffY = c.drawH * c.frame.anchorY;
        const topY = -anchorOffY;
        const botY = c.drawH - anchorOffY;
        const u0 = c.flipX ? c.frame.u1 : c.frame.u0;
        const u1 = c.flipX ? c.frame.u0 : c.frame.u1;
        const v0 = c.frame.v0;
        const v1 = c.frame.v1;
        const ca = Math.cos(c.tiltRad);
        const sa = Math.sin(c.tiltRad);
        const isShadow = c.mode === 1;
        // Directional Mediterranean sun from upper-left casts compact shadows down-right (+X, +Y)!
        const skewTopX = isShadow ? c.drawH * 0.28 : 0;
        const skewBotX = isShadow ? c.drawH * 0.03 : 0;
        const shadTopY = isShadow ? -topY * 0.16 : topY;
        const shadBotY = isShadow ? botY * 0.28 : botY;
        const packedMode = c.mode + texUnit * 8.0;

        const write = (idx: number, lx: number, ly: number, u: number, v: number): void => {
          const sx = lx + (ly < 0 ? skewTopX : skewBotX);
          const sy = ly < 0 ? shadTopY : shadBotY;
          const wx = c.cx + sx * ca - sy * sa;
          const wy = c.footY + sx * sa + sy * ca;
          this.spriteBuf[idx] = wx;
          this.spriteBuf[idx + 1] = wy;
          this.spriteBuf[idx + 2] = u;
          this.spriteBuf[idx + 3] = v;
          this.spriteBuf[idx + 4] = c.r;
          this.spriteBuf[idx + 5] = c.g;
          this.spriteBuf[idx + 6] = c.b;
          this.spriteBuf[idx + 7] = c.a;
          this.spriteBuf[idx + 8] = c.flash01;
          this.spriteBuf[idx + 9] = c.gilded01;
          this.spriteBuf[idx + 10] = c.crackFrac01;
          this.spriteBuf[idx + 11] = packedMode;
        };

        write(cursor, -hw, topY, u0, v0);
        write(cursor + 12, hw, topY, u1, v0);
        write(cursor + 24, -hw, botY, u0, v1);
        write(cursor + 36, -hw, botY, u0, v1);
        write(cursor + 48, hw, topY, u1, v0);
        write(cursor + 60, hw, botY, u1, v1);
        cursor += 72;
        i += 1;
      }

      if (cursor > 0) {
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.spriteBuf, 0, cursor);
        gl.drawArrays(gl.TRIANGLES, 0, cursor / 12);
      }
    }
  }

  public render(state: RenderState): void {
    const dtTicks = this.lastRenderTick >= 0 && state.tick >= this.lastRenderTick
      ? Math.min(180, Math.max(1, state.tick - this.lastRenderTick))
      : 1;
    this.pruneCosmetics(state.tick);
    const gl = this.gl;
    const w = this.cssWidth;
    const h = this.cssHeight;
    const timeSec = state.tick / 60;
    const halfW = state.arena.halfWidth;
    const halfH = state.arena.halfHeight;

    const scale =
      state.phase === 'title'
        ? Math.min(w / 1560, h / 955)
        : Math.min(w / 1160, h / 740);
    const halfViewW = (w * 0.5) / scale;
    const halfViewH = (h * 0.5) / scale;

    const marginX = 115;
    const marginTop = 315;
    const marginBottom = 125;
    const minCamX = Math.min(0, -(halfW + marginX - halfViewW));
    const maxCamX = Math.max(0, halfW + marginX - halfViewW);
    const minCamY = Math.min(0, -(halfH + marginTop - halfViewH));
    const maxCamY = Math.max(0, halfH + marginBottom - halfViewH);

    // Smart camera framing:
    // - On Title screen: pull back slightly to showcase all 4 kilns, sunlit courtyard & central mosaic above the dock!
    // - During active Boss fights: frame midpoint so towering Kiln-Warden & north arches stay strictly below the top HUD/HP bar!
    let targetCamX = state.hero.x;
    let targetCamY = state.hero.y;
    if (state.phase === 'title') {
      targetCamX = 0;
      targetCamY = 18;
    } else if (state.boss.spawned && !state.boss.defeated) {
      const bossEntity = state.enemies.find((e) => e.role === 'boss');
      if (bossEntity) {
        const dxB = bossEntity.x - state.hero.x;
        const dyB = bossEntity.y - state.hero.y;
        const biasX = Math.max(-220, Math.min(220, dxB * 0.45));
        const biasY = Math.max(-290, Math.min(200, dyB * 0.56 - (dyB < 40 ? 64 : 0)));
        targetCamX += biasX;
        targetCamY += biasY;
      }
    }
    targetCamX = Math.max(minCamX, Math.min(maxCamX, targetCamX));
    targetCamY = Math.max(minCamY, Math.min(maxCamY, targetCamY));

    if (
      !this.camInitialized ||
      state.tick <= 1 ||
      state.phase === 'title' ||
      dtTicks >= 20 ||
      Math.hypot(targetCamX - this.camX, targetCamY - this.camY) > 400
    ) {
      this.camX = targetCamX;
      this.camY = targetCamY;
      this.camInitialized = true;
    } else {
      const alpha = 1 - Math.pow(0.86, dtTicks);
      this.camX += (targetCamX - this.camX) * alpha;
      this.camY += (targetCamY - this.camY) * alpha;
    }

    const shake = this.getShakeOffset(state.tick);
    const camX = this.camX - shake.x;
    const camY = this.camY - shake.y;

    // -----------------------------------------------------------------------
    // Pass 1: Pre-baked static courtyard FBO + branchless 2-tri UV quad sample
    // -----------------------------------------------------------------------
    const gameplayScale = Math.min(w / 1160, h / 740);
    const bakeScale = Math.min(1.15, Math.max(0.85, gameplayScale));
    const fboW = Math.min(3200, Math.round(this.bakeHalfW * 2 * bakeScale));
    const fboH = Math.min(2400, Math.round(this.bakeHalfH * 2 * bakeScale));
    const bakeKey = `${halfW}x${halfH}:${fboW}x${fboH}:${this.textures.terracotta_floor ? 1 : 0}:${this.textures.limestone_apron ? 1 : 0}:${this.textures.atlas_courtyard ? 1 : 0}`;
    if (this.bakedCourtyardKey !== bakeKey) {
      gl.bindTexture(gl.TEXTURE_2D, this.bakedCourtyardTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fboW, fboH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bakedCourtyardFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bakedCourtyardTex, 0);
      gl.viewport(0, 0, fboW, fboH);
      gl.disable(gl.BLEND);
      gl.useProgram(this.courtyardBakeProg);
      gl.bindVertexArray(this.courtyardVao);
      gl.uniform2f(gl.getUniformLocation(this.courtyardBakeProg, 'u_bakeHalf'), this.bakeHalfW, this.bakeHalfH);
      gl.uniform2f(gl.getUniformLocation(this.courtyardBakeProg, 'u_halfArena'), halfW, halfH);
      const bkKilns = new Float32Array(16);
      for (let i = 0; i < 4; i += 1) {
        const k = state.kilns[i];
        if (!k) continue;
        bkKilns[i * 4] = k.x;
        bkKilns[i * 4 + 1] = k.y;
      }
      gl.uniform4fv(gl.getUniformLocation(this.courtyardBakeProg, 'u_kilns'), bkKilns);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.terracotta_floor?.tex ?? this.fallbackTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_terra'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.limestone_apron?.tex ?? this.fallbackTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_lime'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.mosaicTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_mosaic'), 2);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.bossSealTex);
      gl.uniform1i(gl.getUniformLocation(this.courtyardBakeProg, 'u_bossSeal'), 3);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.bakedCourtyardKey = bakeKey;
    }

    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const isOneToOne = Math.abs(scale - bakeScale) <= 0.01 && cw <= fboW && ch <= fboH;
    let srcX0: number;
    let srcY0: number;
    let srcX1: number;
    let srcY1: number;
    if (isOneToOne) {
      srcX0 = Math.max(0, Math.min(fboW - cw, Math.round(((camX - halfViewW) / (this.bakeHalfW * 2) + 0.5) * fboW)));
      srcY0 = Math.max(0, Math.min(fboH - ch, Math.round(((this.bakeHalfH - (camY + halfViewH)) / (this.bakeHalfH * 2)) * fboH)));
      srcX1 = srcX0 + cw;
      srcY1 = srcY0 + ch;
    } else {
      srcX0 = Math.max(0, Math.min(fboW - 1, Math.round(((camX - halfViewW) / (this.bakeHalfW * 2) + 0.5) * fboW)));
      srcX1 = Math.max(srcX0 + 1, Math.min(fboW, Math.round(((camX + halfViewW) / (this.bakeHalfW * 2) + 0.5) * fboW)));
      srcY0 = Math.max(0, Math.min(fboH - 1, Math.round(((this.bakeHalfH - (camY + halfViewH)) / (this.bakeHalfH * 2)) * fboH)));
      srcY1 = Math.max(srcY0 + 1, Math.min(fboH, Math.round(((this.bakeHalfH - (camY - halfViewH)) / (this.bakeHalfH * 2)) * fboH)));
    }
    gl.disable(gl.BLEND);
    gl.useProgram(this.courtyardProg);
    gl.bindVertexArray(this.courtyardVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bakedCourtyardTex);
    if (this.bakedCourtyardNearest !== isOneToOne) {
      const f = isOneToOne ? gl.NEAREST : gl.LINEAR;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      this.bakedCourtyardNearest = isOneToOne;
    }
    gl.uniform1i(this.courtyardLocs.baked, 0);
    gl.uniform2f(this.courtyardLocs.uvScale, (srcX1 - srcX0) / fboW, (srcY1 - srcY0) / fboH);
    gl.uniform2f(this.courtyardLocs.uvOff, srcX0 / fboW, srcY0 / fboH);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.enable(gl.BLEND);

    const bossEnt = state.boss.spawned && !state.boss.defeated
      ? state.enemies.find((e) => e.role === 'boss')
      : undefined;
    const strikeAge = state.tick - state.chorus.lastStrikeTick;
    const strikeLight = strikeAge >= 0 && strikeAge < 18 ? 1.0 - strikeAge / 18 : 0.0;

    // -----------------------------------------------------------------------
    // Pass 2: Ground-Space Decals, Telegraphs, Chorus Ribbon & Hero Locator
    // -----------------------------------------------------------------------
    let gCur = 0;
    // Aftermath decals (fast fading, strictly beneath crimson telegraphs!)
    for (const d of this.decals) {
      const age = state.tick - d.bornTick;
      const life = Math.max(1, d.lifeTicks);
      const fade = Math.max(0, 1 - age / life);
      if (d.kind === 'scorch') {
        gCur = this.pushSdfQuad(gCur, d.x, d.y, d.radius, d.radius * 0.82, 0, 0.14, 0.08, 0.06, fade * 0.42, 0, 1.3);
      } else {
        gCur = this.pushSdfQuad(gCur, d.x, d.y, d.radius * 0.72, d.radius * 0.48, d.id * 0.7, 0.24, 0.19, 0.16, fade * 0.36, 6);
      }
    }

    // Kiln hot ring / warm aura indicator on ground
    for (const k of state.kilns) {
      if (state.economy.kilnHot) {
        const pulse = 1 + Math.sin(state.tick * 0.14 + k.id) * 0.06;
        gCur = this.pushSdfQuad(gCur, k.x, k.y + 8, 68 * pulse, 52 * pulse, 0, 1.0, 0.66, 0.20, 0.68, 1, 0.08, 12);
        gCur = this.pushSdfQuad(gCur, k.x, k.y + 8, 76, 58, 0, 1.0, 0.52, 0.12, 0.28, 0, 1.6);
      } else if (state.economy.kilnHeat01 >= 0.45) {
        const f = state.economy.kilnHeat01;
        gCur = this.pushSdfQuad(gCur, k.x, k.y + 8, 56, 44, 0, 0.92, 0.62, 0.28, 0.24 * f, 1, 0.06, 10);
      }
    }

    // Resonant Pillar turquoise aura ring
    for (const p of state.pillars) {
      const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
      gCur = this.pushSdfQuad(
        gCur,
        p.x,
        p.y + 6,
        52 + pp * 40,
        38 + pp * 30,
        0,
        0.34,
        0.90,
        0.94,
        0.24 + pp * 0.52,
        1,
        0.09,
        0,
      );
    }

    // Heavy & Boss Slam Telegraph Cones (crimson, clipped optically near arena)
    for (const e of state.enemies) {
      if ((e.role !== 'heavy' && e.role !== 'boss') || e.intent !== 'windup') continue;
      const aimAngle = Math.atan2(e.facingY, e.facingX);
      const halfArc = e.role === 'boss' ? 0.85 : 0.72;
      const range = e.role === 'boss' ? 215 : 175;
      gCur = this.pushSdfQuad(
        gCur,
        e.x,
        e.y,
        range,
        range,
        aimAngle,
        0.96,
        0.16,
        0.28,
        0.95,
        3,
        halfArc,
        e.windupProgress01,
      );
      // Aim lock dashed guide line
      gCur = this.pushRibbonSeg(gCur, e.x, e.y, e.targetX, e.targetY, 3.2, 1.0, 0.36, 0.44, 0.68, 0.38);
      if (e.interruptibleNow) {
        const pulse = 1 + Math.sin(state.tick * 0.32) * 0.08;
        gCur = this.pushSdfQuad(
          gCur,
          e.x,
          e.y + 8,
          (e.radius * 1.65 + 12) * pulse,
          (e.radius * 0.96 + 8) * pulse,
          0,
          1.0,
          0.96,
          0.82,
          0.92,
          1,
          0.11,
          12,
        );
      }
    }

    // Hero Tier-1 Ground Locator Ring (easiest object on screen to find!)
    const readyPulse = state.chorus.readyFull ? 1 + Math.sin(state.tick * 0.24) * 0.07 : 1;
    gCur = this.pushSdfQuad(
      gCur,
      state.hero.x,
      state.hero.y + 6,
      34 * readyPulse,
      21 * readyPulse,
      0,
      state.chorus.readyFull ? 1.0 : 0.86,
      state.chorus.readyFull ? 0.98 : 0.94,
      state.chorus.readyFull ? 0.88 : 1.0,
      state.chorus.readyFull ? 0.85 : 0.56,
      1,
      0.13,
      0,
    );

    // Charging Chorus Light braided curve ribbon connecting Hero -> 1 -> 2 -> ...
    if (state.chorus.mode === 'chorus') {
      const standing = state.guardians.filter((g) => !g.shattered);
      if (standing.length > 0) {
        const drawSeg = (x0: number, y0: number, x1: number, y1: number, frac: number, lit: boolean): void => {
          gCur = this.pushRibbonSeg(gCur, x0, y0, x1, y1, 2.5, 0.98, 0.94, 0.84, 0.16, 0.4);
          if (frac <= 0.02) return;
          const ex = x0 + (x1 - x0) * frac;
          const ey = y0 + (y1 - y0) * frac;
          const full = state.chorus.readyFull;
          gCur = this.pushRibbonSeg(
            gCur,
            x0,
            y0,
            ex,
            ey,
            full ? 6.8 : 4.8,
            full ? 1.0 : lit ? 0.98 : 0.62,
            full ? 0.97 : lit ? 0.90 : 0.84,
            full ? 0.82 : lit ? 0.72 : 0.96,
            full ? 0.88 : lit ? 0.76 : 0.62,
            0.34,
          );
          const beadT = ((state.tick * 0.032) % 1) * frac;
          gCur = this.pushSdfQuad(
            gCur,
            x0 + (x1 - x0) * beadT,
            y0 + (y1 - y0) * beadT,
            full ? 8.5 : 6.0,
            full ? 8.5 : 6.0,
            0,
            1.0,
            0.98,
            0.90,
            0.95,
            0,
            1.8,
          );
        };
        const g0 = standing[0];
        if (g0) drawSeg(state.hero.x, state.hero.y + 4, g0.x, g0.y + 4, g0.chargeFraction, g0.lit);
        for (let i = 1; i < standing.length; i += 1) {
          const prev = standing[i - 1];
          const cur = standing[i];
          if (prev && cur) drawSeg(prev.x, prev.y + 4, cur.x, cur.y + 4, cur.chargeFraction, cur.lit);
        }
      }
    }

    // Subtle soft ground shadows under standing guardians & enemies inside SDF buffer
    // (combined with oblique sprite cast shadows below for rock-solid grounding!)
    // Fast ground contact shadow ellipses for small swarmers & drops (zero atlas texture overhead!)
    for (const d of state.drops) {
      gCur = this.pushSdfQuad(gCur, d.x + 2, d.y + 9, d.kind === 'shard' ? 12 : 9, d.kind === 'shard' ? 5 : 4, 0, 0.10, 0.07, 0.14, 0.34, 0, 1.4);
    }
    for (const e of state.enemies) {
      if (e.role === 'swarmer') {
        gCur = this.pushSdfQuad(gCur, e.x + 4, e.y + 13, 21, 9, 0, 0.10, 0.07, 0.14, 0.38, 0, 1.3);
      }
    }

    // Live shallow water-wading ripple rings beneath any actor stepping through outer aqueduct moat
    const pushRipple = (wx: number, wy: number, phaseOff: number, radBase: number): void => {
      if (!isWorldWater(wx, wy, halfW, halfH)) return;
      const p1 = (timeSec * 1.4 + phaseOff) % 1;
      const p2 = (timeSec * 1.4 + phaseOff + 0.5) % 1;
      gCur = this.pushSdfQuad(gCur, wx, wy + 10, radBase * (0.6 + p1 * 0.9), radBase * 0.55 * (0.6 + p1 * 0.9), 0, 0.80, 0.95, 0.94, (1 - p1) * 0.65, 1, 0.14, 0);
      gCur = this.pushSdfQuad(gCur, wx, wy + 10, radBase * (0.6 + p2 * 0.9), radBase * 0.55 * (0.6 + p2 * 0.9), 0, 0.72, 0.92, 0.94, (1 - p2) * 0.52, 1, 0.12, 0);
    };
    pushRipple(state.hero.x, state.hero.y, 0.1, 24);
    for (const g of state.guardians) {
      if (!g.shattered) pushRipple(g.x, g.y, g.slotIndex * 0.27, 22);
    }
    for (const e of state.enemies) {
      pushRipple(e.x, e.y, (e.id % 7) * 0.13, e.role === 'boss' ? 46 : e.role === 'heavy' ? 28 : 18);
    }

    this.flushSdf(gCur, camX, camY, scale, false, false);

    // -----------------------------------------------------------------------
    // Pass 3: Y-Sorted Baked Painted Sprites + Oblique Sun Cast Shadows
    // -----------------------------------------------------------------------
    const litCmds: SpriteDrawCmd[] = [];
    const shadowCmds: SpriteDrawCmd[] = [];
    const frames = this.assets?.manifest.frames;

    const viewMinX = camX - halfViewW - 140;
    const viewMaxX = camX + halfViewW + 140;
    const viewMinY = camY - halfViewH - 180;
    const viewMaxY = camY + halfViewH + 180;

    if (frames) {
      const pushActor = (
        frameName: string,
        atlasKey: AtlasTextureKey,
        cx: number,
        footY: number,
        drawSize: number,
        opts?: {
          flipX?: boolean;
          tiltRad?: number;
          squashX?: number;
          squashY?: number;
          r?: number;
          g?: number;
          b?: number;
          a?: number;
          flash01?: number;
          gilded01?: number;
          crackFrac01?: number;
          mode?: number;
          castShadow?: boolean;
          shadowAlpha?: number;
          sortY?: number;
        },
      ): void => {
        const frame = frames[frameName];
        if (!frame) return;
        const dw = drawSize * (opts?.squashX ?? 1);
        const dh = drawSize * (opts?.squashY ?? 1);
        if (cx + dw * 0.7 < viewMinX || cx - dw * 0.7 > viewMaxX || footY + dh * 0.3 < viewMinY || footY - dh > viewMaxY) {
          return;
        }
        const flipX = opts?.flipX ?? false;
        const tilt = opts?.tiltRad ?? 0;
        const sy = opts?.sortY ?? footY;
        if (opts?.castShadow !== false) {
          shadowCmds.push({
            sortY: sy - 0.1,
            atlasKey,
            frame,
            cx,
            footY: footY + 1,
            drawW: dw * 1.02,
            drawH: dh * 0.92,
            flipX,
            tiltRad: tilt,
            r: 0.10,
            g: 0.08,
            b: 0.15,
            a: opts?.shadowAlpha ?? 0.34,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 1,
          });
        }
        litCmds.push({
          sortY: sy,
          atlasKey,
          frame,
          cx,
          footY,
          drawW: dw,
          drawH: dh,
          flipX,
          tiltRad: tilt,
          r: opts?.r ?? 1,
          g: opts?.g ?? 1,
          b: opts?.b ?? 1,
          a: opts?.a ?? 1,
          flash01: opts?.flash01 ?? 0,
          gilded01: opts?.gilded01 ?? 0,
          crackFrac01: opts?.crackFrac01 ?? 0,
          mode: opts?.mode ?? 0,
        });
      };

      // Decorative Mediterranean Cypress & Amphorae outside the raised parapet walls
      for (const f of PERIMETER_FOLIAGE) {
        pushActor('cypress', 'atlas_actors', f.x, f.y, 128 * f.s, {
          flipX: f.flip,
          shadowAlpha: 0.30,
          mode: 4,
        });
      }

      // Grand orthographic Mediterranean North Archway Wall Facade — center sanctuary gate drawn ONCE,
      // flanks extended cleanly with zero-bougainvillea stone niche bays (edge-matched 0↔0 and u1↔u1, zero repeated gates!)
      const wallFrame = frames['north_archway'];
      if (wallFrame && -halfH + 14 >= viewMinY - 40 && -halfH - 360 <= viewMaxY) {
        const mainW = 640;
        const mainH = mainW / Math.max(0.5, wallFrame.aspect);
        const wallY = -halfH + 14;
        if (mainW * 0.55 >= viewMinX && -mainW * 0.55 <= viewMaxX) {
          litCmds.push({
            sortY: -halfH - 120,
            atlasKey: 'north_archway',
            frame: wallFrame,
            cx: 0,
            footY: wallY,
            drawW: mainW,
            drawH: mainH,
            flipX: false,
            tiltRad: 0,
            r: 1.0,
            g: 0.97,
            b: 0.93,
            a: 1,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
        }
        const wingU1 = 0.200;
        const wingW = mainW * wingU1;
        const wingFrame: AtlasFrameRect = {
          ...wallFrame,
          u0: 0,
          u1: wingU1,
          aspect: wingW / Math.max(1, mainH),
        };
        const wingStep = wingW - 1;
        // Extend symmetrically outward from ±mainW/2 (`u=0` matches center outer edge; alternating `flipX` matches `wingU1↔wingU1` and `0↔0`)
        for (let k = 0; k < 8; k += 1) {
          const offset = mainW * 0.5 + wingW * 0.5 - 1 + k * wingStep;
          const flipL = k % 2 === 0;
          const flipR = k % 2 === 1;
          const lx = -offset;
          const rx = offset;
          if (lx + wingW * 0.55 >= viewMinX && lx - wingW * 0.55 <= viewMaxX) {
            litCmds.push({
              sortY: -halfH - 121 - k * 0.01,
              atlasKey: 'north_archway',
              frame: wingFrame,
              cx: lx,
              footY: wallY,
              drawW: wingW,
              drawH: mainH,
              flipX: flipL,
              tiltRad: 0,
              r: 1.0,
              g: 0.97,
              b: 0.93,
              a: 1,
              flash01: 0,
              gilded01: 0,
              crackFrac01: 0,
              mode: 4,
            });
          }
          if (rx + wingW * 0.55 >= viewMinX && rx - wingW * 0.55 <= viewMaxX) {
            litCmds.push({
              sortY: -halfH - 121 - k * 0.01,
              atlasKey: 'north_archway',
              frame: wingFrame,
              cx: rx,
              footY: wallY,
              drawW: wingW,
              drawH: mainH,
              flipX: flipR,
              tiltRad: 0,
              r: 1.0,
              g: 0.97,
              b: 0.93,
              a: 1,
              flash01: 0,
              gilded01: 0,
              crackFrac01: 0,
              mode: 4,
            });
          }
        }
      }

      // Grounded Mediterranean amphorae & glazed tile stacks dressing kiln yards & north flanks
      for (const a of COURTYARD_AMPHORAE) {
        pushActor('amphora_cluster', 'atlas_courtyard', a.x, a.y + 14, 58 * a.s, {
          flipX: a.flip,
          shadowAlpha: 0.30,
          sortY: a.y + 2,
          mode: 4,
        });
      }

      // Carved limestone courtyard braziers flanking Boss Sanctuary archway & causeway entries
      for (const br of COURTYARD_BRAZIERS) {
        pushActor('brazier_urn', 'atlas_courtyard', br.x, br.y + 18, 64 * br.s, {
          shadowAlpha: 0.34,
          sortY: br.y + 8,
          mode: 4,
        });
      }

      // Minute-0 Kiln-Warden looming menacingly behind northern fortress archway before arrival
      if (!state.boss.spawned && !state.boss.defeated) {
        const loomBob = Math.sin(timeSec * 1.8) * 3;
        pushActor('boss', 'sprite_boss', 0, -halfH + 4 + loomBob, 152, {
          r: 0.72,
          g: 0.68,
          b: 0.68,
          a: 0.94,
          castShadow: false,
          sortY: -halfH - 50,
          mode: 4,
        });
      }

      // Kilns (de-duplicated: NW/SE use original left-flue dome, NE/SW use right-flue alt dome!)
      for (const k of state.kilns) {
        const hot = state.economy.kilnHot;
        const pulse = hot ? 1 + Math.sin(timeSec * 5.0 + k.id) * 0.025 : 1;
        const useAlt = k.id === 2 || k.id === 3;
        const atlasKey: AtlasTextureKey = useAlt ? 'atlas_courtyard' : 'atlas_actors';
        const frameKey = useAlt
          ? hot
            ? 'kiln_hot_alt'
            : 'kiln_cold_alt'
          : hot
            ? 'kiln_hot'
            : 'kiln_cold';
        pushActor(frameKey, atlasKey, k.x, k.y + 22, 128, {
          squashX: pulse,
          squashY: hot ? 1 / pulse : 1,
          shadowAlpha: 0.38,
          sortY: k.y + 12,
          mode: 4,
        });
      }

      // Resonant Stone Pillars
      for (const p of state.pillars) {
        const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
        pushActor('pillar', 'atlas_actors', p.x, p.y + 24, 112, {
          squashX: 1 + pp * 0.06,
          squashY: 1 + pp * 0.08,
          flash01: pp * 0.48,
          shadowAlpha: 0.38,
          sortY: p.y + 14,
          mode: pp > 0.05 ? 0 : 4,
        });
      }

      // Drops (faceted aqua ceramic XP shard, hammered bronze coin, aqua shard crystal)
      for (const d of state.drops) {
        const bob = Math.sin(d.ageTicks * 0.14 + d.id * 0.9) * 2.6;
        const frameKey = d.kind === 'xp' ? 'drop_xp' : d.kind === 'gold' ? 'drop_gold' : 'drop_shard';
        const sz = d.kind === 'shard' ? 34 : d.kind === 'gold' ? 28 : 24;
        pushActor(frameKey, 'atlas_actors', d.x, d.y + 6 + bob, sz, {
          castShadow: false,
          sortY: d.y - 4,
          r: 1,
          g: 1,
          b: 1,
          mode: 4,
        });
      }

      // Enemies (Swarmer, Thrower, Heavy, monumental Kiln-Warden Boss)
      for (const e of state.enemies) {
        const eFlash = this.getFlash01(this.enemyFlashUntil.get(e.id), state.tick, 7);
        const flipX = e.facingX < -0.05;
        const walkBob = Math.sin(timeSec * (e.role === 'swarmer' ? 14 : 7) + e.id * 1.3);
        const windupPull = e.intent === 'windup' ? -0.14 * e.windupProgress01 : 0;
        const staggerTilt = e.intent === 'stagger' ? Math.sin(timeSec * 22 + e.id) * 0.12 : 0;
        const hitTilt = flipX ? -windupPull : windupPull;

        if (e.role === 'boss') {
          pushActor('boss', 'sprite_boss', e.x, e.y + 42, 206, {
            flipX,
            tiltRad: hitTilt + staggerTilt,
            squashX: 1 + walkBob * 0.025 + (e.intent === 'windup' ? 0.08 * e.windupProgress01 : 0),
            squashY: 1 - walkBob * 0.025 - (e.intent === 'windup' ? 0.06 * e.windupProgress01 : 0),
            flash01: eFlash,
            r: e.intent === 'stagger' ? 1.0 : 1,
            g: e.intent === 'stagger' ? 0.90 : 1,
            b: e.intent === 'stagger' ? 0.72 : 1,
            shadowAlpha: 0.44,
            sortY: e.y + 20,
          });
        } else if (e.role === 'heavy') {
          pushActor('heavy', 'atlas_actors', e.x, e.y + 26, 108, {
            flipX,
            tiltRad: hitTilt + staggerTilt,
            squashX: 1 + walkBob * 0.03,
            squashY: 1 - walkBob * 0.03,
            flash01: eFlash,
            shadowAlpha: 0.40,
            sortY: e.y + 12,
          });
        } else if (e.role === 'thrower') {
          pushActor('thrower', 'atlas_actors', e.x, e.y + 18, 74, {
            flipX,
            tiltRad: walkBob * 0.04,
            flash01: eFlash,
            shadowAlpha: 0.36,
            sortY: e.y + 6,
          });
        } else {
          pushActor('swarmer', 'atlas_actors', e.x, e.y + 14, 54, {
            flipX,
            tiltRad: walkBob * 0.06,
            squashX: 1 + walkBob * 0.04,
            squashY: 1 - walkBob * 0.04,
            flash01: eFlash,
            castShadow: false,
            sortY: e.y,
          });
        }
      }

      // 12 Guardians (rich unique glazes, molten-gold outline shader STRICTLY for Gild-Fused!)
      for (const g of state.guardians) {
        if (g.shattered) {
          // Rendered cleanly as cracked ceramic shards + circular reform timer badge (no murky ghost body!)
          continue;
        }
        const gPulse = this.getFlash01(this.guardianPulseUntil.get(g.id), state.tick, 12);
        const gFlash = this.getFlash01(this.guardianFlashUntil.get(g.id), state.tick, 10);
        const flipX = g.facingX < -0.05;
        const bob = Math.sin(timeSec * 4.5 + g.slotIndex * 1.4);
        const sz = (g.gilded ? 90 : 82) * (1 + gPulse * 0.14);
        const crackFrac = g.maxCracks > 0 ? g.cracks / g.maxCracks : 0;

        pushActor(g.kind, 'atlas_guardians', g.x, g.y + 22 + bob * 2.1, sz, {
          flipX,
          tiltRad: bob * 0.03,
          squashX: 1 + gPulse * 0.08,
          squashY: 1 - gPulse * 0.06,
          flash01: gFlash,
          gilded01: g.gilded ? 1.0 : 0.0,
          crackFrac01: crackFrac,
          mode: 0,
          castShadow: true,
          shadowAlpha: 0.35,
          sortY: g.y + 8,
        });
      }

      // Heroic Kiln-Warden Player Champion (#1 unmistakable figure on screen!)
      const heroFlash = this.getFlash01(this.heroHitFlashUntil, state.tick, 16);
      const strikeSwing = Math.max(0, 1 - (state.tick - state.chorus.lastStrikeTick) / 14);
      const heroFlipX = state.hero.facingX < -0.08;
      const heroSpeed = Math.hypot(state.hero.vx, state.hero.vy);
      const heroBob = heroSpeed > 25 ? Math.sin(timeSec * 13) * 3.0 : Math.sin(timeSec * 3.8) * 1.4;
      const heroCrackFrac = state.hero.maxCracks > 0 ? state.hero.crackCount / state.hero.maxCracks : 0;
      const heroInvulnBlink = state.hero.invulnTicks > 0 && Math.floor(state.tick / 3) % 2 === 0 ? 0.68 : 1.0;

      pushActor('hero', 'atlas_actors', state.hero.x, state.hero.y + 26 + heroBob, 96, {
        flipX: heroFlipX,
        tiltRad: heroFlipX ? -strikeSwing * 0.14 : strikeSwing * 0.14,
        squashX: 1 + strikeSwing * 0.12,
        squashY: 1 - strikeSwing * 0.08,
        a: heroInvulnBlink,
        flash01: heroFlash,
        crackFrac01: heroCrackFrac,
        mode: heroFlash > 0.05 ? 3 : 0,
        shadowAlpha: 0.40,
        sortY: state.hero.y + 10,
      });
    }

    // Flush oblique ground shadows FIRST beneath all upright painted bodies
    this.flushSpriteBatch(shadowCmds, camX, camY, scale, timeSec, true);
    // True Y-sorted upright painted sprites (single multi-texture draw call!)
    litCmds.sort((a, b) => a.sortY - b.sortY);
    this.flushSpriteBatch(litCmds, camX, camY, scale, timeSec, shadowCmds.length === 0);

    // -----------------------------------------------------------------------
    // Pass 4: Crisp Additive Combat VFX, Embers, Dust Motes & Top-Layer Hazards
    // -----------------------------------------------------------------------
    let vCur = 0;

    // Subtle crisp shattered guardian stone-ring & ceramic shard markers on the floor
    for (const g of state.guardians) {
      if (!g.shattered) continue;
      const def = GUARDIAN_CATALOG[g.kind];
      const [gr, gg, gb] = hexToRgb01(def.color);
      vCur = this.pushSdfQuad(vCur, g.x, g.y + 10, 26, 15, 0, 0.14, 0.08, 0.06, 0.55, 1, 0.22, 0);
      for (let k = 0; k < 5; k += 1) {
        const ang = (k / 5) * Math.PI * 2 + g.slotIndex * 0.8;
        vCur = this.pushSdfQuad(
          vCur,
          g.x + Math.cos(ang) * 18,
          g.y + 10 + Math.sin(ang) * 9,
          7,
          4,
          ang,
          gr,
          gg,
          gb,
          0.90,
          6,
        );
      }
    }

    // Pass 4A: Hand-painted gouache/ceramic VFX sprites (replaces flat geometric vector crescents/lances!)
    const vfxCmds: SpriteDrawCmd[] = [];
    const fSlash = frames?.['vfx_slash'];
    const fLance = frames?.['vfx_lance'];
    const fBurst = frames?.['vfx_burst'];
    const fRing = frames?.['vfx_ring'];
    for (let i = 0; i < this.bursts.length; i += 1) {
      const raw = this.bursts[i];
      if (!raw) continue;
      const ev = evaluateBurstAtAge(raw, state.tick - raw.bornTick);
      if (!ev) continue;
      const [cr, cg, cb] = hexToRgb01(ev.gilded ? '#ffcb2e' : ev.color);
      const a = Math.max(0, Math.min(1, ev.alpha01));
      if (ev.kind === 'guardian_cleave' || ev.kind === 'hero_strike') {
        const isHero = ev.kind === 'hero_strike';
        const rad = ev.radius * (isHero ? 1.12 : 1.14);
        const cx = ev.x + Math.cos(ev.angle) * rad * 0.24;
        const cy = ev.y - 4 + Math.sin(ev.angle) * rad * 0.24;
        const sr = isHero ? 0.78 : Math.min(1, cr * 1.18);
        const sg = isHero ? 0.91 : Math.min(1, cg * 1.18);
        const sb = isHero ? 1.0 : Math.min(1, cb * 1.18);
        if (fSlash) {
          // Dark under-contour (cobalt-indigo for Hero, warm umber for guardians) for crisp terracotta contrast
          vfxCmds.push({
            sortY: 0,
            atlasKey: 'atlas_courtyard',
            frame: fSlash,
            cx,
            footY: cy + 2,
            drawW: rad * 1.52,
            drawH: rad * 1.98,
            flipX: false,
            tiltRad: ev.angle,
            r: isHero ? 0.08 : 0.14,
            g: isHero ? 0.16 : 0.07,
            b: isHero ? 0.34 : 0.04,
            a: a * 0.62,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
          vfxCmds.push({
            sortY: 1,
            atlasKey: 'atlas_courtyard',
            frame: fSlash,
            cx,
            footY: cy,
            drawW: rad * 1.44,
            drawH: rad * 1.88,
            flipX: false,
            tiltRad: ev.angle,
            r: sr,
            g: sg,
            b: sb,
            a: a * 0.98,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
        }
        // Tapered ceramic glaze chips flung off blade tips (strictly ivory-cobalt on Hero; gold ONLY when Gild-Fused!)
        const halfA = isHero ? 0.72 : 0.62;
        for (let k = -1; k <= 1; k += 2) {
          const sa = ev.angle + k * halfA;
          vCur = this.pushSdfQuad(
            vCur,
            ev.x + Math.cos(sa) * rad * 0.78,
            ev.y - 4 + Math.sin(sa) * rad * 0.78,
            10.5,
            5.0,
            sa + k * 0.25,
            isHero ? 0.90 : 1.0,
            isHero ? 0.96 : 0.96,
            isHero ? 1.0 : 0.84,
            a * 0.94,
            6,
          );
        }
      } else if (ev.kind === 'guardian_lance' || ev.kind === 'guardian_volley' || ev.kind === 'guardian_boomerang') {
        const sy = ev.y - 10;
        const dx = ev.targetX - ev.x;
        const dy = ev.targetY - sy;
        const dist = Math.max(40, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        const mx = (ev.x + ev.targetX) * 0.5;
        const my = (sy + ev.targetY) * 0.5;
        const lw = dist * 1.08;
        const lh = ev.kind === 'guardian_lance' ? 112 : 84;
        if (fLance) {
          vfxCmds.push({
            sortY: 0,
            atlasKey: 'atlas_courtyard',
            frame: fLance,
            cx: mx,
            footY: my + 2,
            drawW: lw * 1.03,
            drawH: lh * 1.24,
            flipX: false,
            tiltRad: ang,
            r: 0.08,
            g: 0.06,
            b: 0.05,
            a: a * 0.58,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
          vfxCmds.push({
            sortY: 1,
            atlasKey: 'atlas_courtyard',
            frame: fLance,
            cx: mx,
            footY: my,
            drawW: lw,
            drawH: lh,
            flipX: false,
            tiltRad: ang,
            r: Math.min(1, cr * 1.26 + 0.16),
            g: Math.min(1, cg * 1.26 + 0.16),
            b: Math.min(1, cb * 1.26 + 0.16),
            a: a * 0.99,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
        }
        if (fBurst) {
          vfxCmds.push({
            sortY: 2,
            atlasKey: 'atlas_courtyard',
            frame: fBurst,
            cx: ev.x,
            footY: sy,
            drawW: 66,
            drawH: 66,
            flipX: false,
            tiltRad: ang,
            r: 1.0,
            g: 0.99,
            b: 0.94,
            a: a * 0.95,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
        }
      } else if (ev.kind === 'shard_shatter' || ev.kind === 'swarmer_pop') {
        if (fBurst) {
          const bSz = ev.radius * (ev.kind === 'shard_shatter' ? 2.0 : 1.55);
          vfxCmds.push({
            sortY: 1,
            atlasKey: 'atlas_courtyard',
            frame: fBurst,
            cx: ev.x,
            footY: ev.y,
            drawW: bSz,
            drawH: bSz,
            flipX: ev.id % 2 === 0,
            tiltRad: ev.id * 0.85,
            r: Math.min(1, cr * 1.15),
            g: Math.min(1, cg * 1.15),
            b: Math.min(1, cb * 1.15),
            a: a * 0.94,
            flash01: 0,
            gilded01: 0,
            crackFrac01: 0,
            mode: 4,
          });
        }
        const count = ev.kind === 'shard_shatter' ? 5 : 3;
        for (let k = 0; k < count; k += 1) {
          const ang = (k / count) * Math.PI * 2 + ev.id * 0.7;
          const dist = ev.radius * (0.4 + 0.65 * (1 - a));
          vCur = this.pushSdfQuad(
            vCur,
            ev.x + Math.cos(ang) * dist,
            ev.y + Math.sin(ang) * dist,
            ev.kind === 'shard_shatter' ? 10 : 6.5,
            ev.kind === 'shard_shatter' ? 5.0 : 3.5,
            ang + 0.35 * (k % 2 === 0 ? 1 : -1),
            cr,
            cg,
            cb,
            a,
            6,
          );
        }
      } else if (fRing) {
        const rSz = ev.radius * 2.15;
        vfxCmds.push({
          sortY: 1,
          atlasKey: 'atlas_courtyard',
          frame: fRing,
          cx: ev.x,
          footY: ev.y,
          drawW: rSz,
          drawH: rSz * 0.86,
          flipX: ev.id % 2 === 1,
          tiltRad: ev.id * 1.1 + (1 - a) * 0.8,
          r: Math.min(1, cr * 1.12),
          g: Math.min(1, cg * 1.12),
          b: Math.min(1, cb * 1.12),
          a: a * 0.92,
          flash01: 0,
          gilded01: 0,
          crackFrac01: 0,
          mode: 4,
        });
      }
    }
    this.flushSdf(vCur, camX, camY, scale, false, false);
    if (vfxCmds.length > 0) {
      this.flushSpriteBatch(vfxCmds, camX, camY, scale, timeSec, true);
    }

    // Pass 4B: Crisp additive light pools, kiln/brazier embers & sunlit pollen motes
    let aCur = 0;

    // Fast localized dynamic light pools (replaces expensive per-pixel full-screen light loops!)
    if (state.economy.kilnHot) {
      for (const k of state.kilns) {
        if (k.x < viewMinX || k.x > viewMaxX || k.y < viewMinY || k.y > viewMaxY) continue;
        const kw = 0.44 + 0.06 * Math.sin(timeSec * 4.2 + k.id * 1.7);
        aCur = this.pushSdfQuad(aCur, k.x, k.y + 8, 128, 102, 0, 1.0, 0.50, 0.14, kw, 0, 1.9);
      }
    }
    for (const p of state.pillars) {
      const pp = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
      if (pp > 0.05 && p.x >= viewMinX && p.x <= viewMaxX && p.y >= viewMinY && p.y <= viewMaxY) {
        aCur = this.pushSdfQuad(aCur, p.x, p.y + 4, 96, 78, 0, 0.24, 0.88, 0.94, pp * 0.42, 0, 1.8);
      }
    }
    if (bossEnt) {
      const staggered = state.boss.staggered;
      aCur = this.pushSdfQuad(
        aCur,
        bossEnt.x,
        bossEnt.y + 10,
        148,
        118,
        0,
        staggered ? 1.0 : 0.92,
        staggered ? 0.68 : 0.22,
        staggered ? 0.18 : 0.14,
        staggered ? 0.34 : 0.24,
        0,
        1.9,
      );
    }
    if (strikeLight > 0.02) {
      aCur = this.pushSdfQuad(aCur, state.hero.x, state.hero.y, 118, 96, 0, 1.0, 0.92, 0.72, strikeLight * 0.30, 0, 1.7);
    }

    // Subtle warm ember shimmer on visible decorative courtyard braziers
    for (let i = 0; i < COURTYARD_BRAZIERS.length; i += 1) {
      const br = COURTYARD_BRAZIERS[i]!;
      if (br.x < viewMinX || br.x > viewMaxX || br.y < viewMinY || br.y > viewMaxY) continue;
      const flick = 0.28 + 0.12 * Math.sin(timeSec * 6.5 + i * 2.1);
      aCur = this.pushSdfQuad(aCur, br.x, br.y - 6, 22 * br.s, 18 * br.s, 0, 1.0, 0.56, 0.16, flick, 0, 1.8);
      const phase = (timeSec * 0.65 + i * 0.37) % 1;
      aCur = this.pushSdfQuad(aCur, br.x + Math.sin(phase * 5 + i) * 7, br.y - 14 - phase * 26, 3.2, 3.2, 0, 1.0, 0.72, 0.28, (1 - phase) * 0.65, 0, 1.5);
    }

    // Rising Hot Kiln amber embers + gentle sunlit dust motes
    if (state.economy.kilnHot) {
      for (const k of state.kilns) {
        if (k.x < viewMinX || k.x > viewMaxX || k.y < viewMinY || k.y > viewMaxY) continue;
        for (let m = 0; m < 4; m += 1) {
          const phase = (timeSec * 0.75 + m * 0.25 + k.id * 0.19) % 1;
          const ex = k.x + Math.sin(phase * 6.2 + m + k.id) * 18;
          const ey = k.y - 18 - phase * 64;
          aCur = this.pushSdfQuad(aCur, ex, ey, 4.5, 4.5, 0, 1.0, 0.68, 0.24, (1 - phase) * 0.78, 0, 1.6);
        }
      }
    }
    // Floating sunlit Mediterranean pollen / dust motes drifting across viewport
    for (let m = 0; m < 12; m += 1) {
      const mx = camX + ((((m * 211 + timeSec * (11 + (m % 3) * 3)) % (halfViewW * 2.2)) + halfViewW * 2.2) % (halfViewW * 2.2)) - halfViewW * 1.1;
      const my = camY + ((((m * 157 - timeSec * (7 + (m % 2) * 3)) % (halfViewH * 2.2)) + halfViewH * 2.2) % (halfViewH * 2.2)) - halfViewH * 1.1;
      const flicker = 0.24 + 0.20 * Math.sin(timeSec * 2.1 + m * 1.7);
      const sz = 2.6 + (m % 3) * 0.7;
      aCur = this.pushSdfQuad(aCur, mx, my, sz, sz, 0, 1.0, 0.94, 0.74, flicker, 0, 1.5);
    }

    // Subtle Boss chimney steam puffs
    if (bossEnt) {
      for (let m = 0; m < 4; m += 1) {
        const phase = (timeSec * 0.8 + m * 0.25) % 1;
        const sx = bossEnt.x + (m % 2 === 0 ? -18 : 18) + Math.sin(phase * 5 + m) * 12;
        const sy = bossEnt.y - 72 - phase * 48;
        aCur = this.pushSdfQuad(aCur, sx, sy, 10 + phase * 14, 10 + phase * 14, 0, 1.0, 0.62, 0.34, (1 - phase) * 0.32, 0, 1.8);
      }
    }
    this.flushSdf(aCur, camX, camY, scale, true, false);

    // Top-priority Crimson Enemy Danger Rings (ZERO puddles ever cover them!)
    let hCur = 0;
    for (const hz of state.hazards) {
      if (hz.sourceX !== null && hz.sourceY !== null && !hz.fromBoss) {
        const mx = (hz.sourceX + hz.x) * 0.5;
        const my = (hz.sourceY + hz.y) * 0.5 - 38;
        hCur = this.pushRibbonSeg(hCur, hz.sourceX, hz.sourceY - 16, mx, my, 2.2, 1.0, 0.28, 0.42, 0.66, 0.45);
        hCur = this.pushRibbonSeg(hCur, mx, my, hz.x, hz.y, 2.2, 1.0, 0.28, 0.42, 0.66, 0.45);
      }
      hCur = this.pushSdfQuad(
        hCur,
        hz.x,
        hz.y,
        hz.radius,
        hz.radius,
        0,
        1.0,
        0.16,
        0.28,
        1.0,
        2,
        hz.progress01,
        hz.fromBoss ? 1.0 : 0.0,
      );
    }
    this.flushSdf(hCur, camX, camY, scale, false, false);

    // Screen-space Low-HP Critical Vignette directly inside WebGL2
    const remaining = state.hero.maxCracks - state.hero.crackCount;
    const isCritical = state.phase === 'playing' && remaining === 1;
    const hitFlash = this.getFlash01(this.heroVignetteFlashUntil, state.tick, 28);
    if (isCritical || hitFlash > 0.01) {
      const pulse = isCritical ? 0.58 + 0.42 * Math.sin(state.tick * 0.16) : 0;
      const ea = Math.min(0.68, pulse * 0.44 + hitFlash * 0.46);
      const vOnly = this.pushSdfQuad(
        0,
        w * 0.5,
        h * 0.5,
        w * 0.5,
        h * 0.5,
        0,
        0.78,
        0.10,
        0.16,
        ea,
        8,
        isCritical ? 0.58 : 0.68,
      );
      this.flushSdf(vOnly, camX, camY, scale, false, true);
    }

    // -----------------------------------------------------------------------
    // Pass 5: Crisp Screen-Space Diegetic Text & Callout Overlay (2D canvas)
    // -----------------------------------------------------------------------
    this.renderOverlay(state, w, h, camX, camY, scale);
  }

  private renderOverlay(
    state: RenderState,
    w: number,
    h: number,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    if (state.phase === 'title') {
      if (!this.diegeticLayer.hidden) this.diegeticLayer.hidden = true;
      return;
    }
    if (this.diegeticLayer.hidden) this.diegeticLayer.hidden = false;

    const toScreenX = (wx: number): number => (wx - camX) * scale + w * 0.5;
    const toScreenY = (wy: number): number => (wy - camY) * scale + h * 0.5;

    // 1. Guardian Chorus line order pips (1, 2, 3, 4) — gold rim STRICTLY when Gild-Fused!
    let pipUsed = 0;
    let refUsed = 0;
    if (state.chorus.mode === 'chorus') {
      const circ = 2 * Math.PI * 14;
      for (const g of state.guardians) {
        if (g.shattered) {
          const refEl = this.dReforms[refUsed++];
          if (!refEl) continue;
          const sx = toScreenX(g.x);
          const sy = toScreenY(g.y + 8);
          const frac = Math.max(0, Math.min(1, 1 - g.reformTicksRemaining / 660));
          refEl.root.hidden = false;
          refEl.root.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          refEl.arc.setAttribute('stroke-dashoffset', (circ * (1 - frac)).toFixed(2));
          const rLabel = `${g.slotIndex + 1}↻`;
          if (refEl.num.textContent !== rLabel) refEl.num.textContent = rLabel;
          continue;
        }
        const pip = this.dPips[pipUsed++];
        if (!pip) continue;
        const sx = toScreenX(g.x + 20);
        const sy = toScreenY(g.y + 18);
        pip.hidden = false;
        pip.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
        const label = String(g.slotIndex + 1);
        if (pip.textContent !== label) pip.textContent = label;
        if (pip.dataset['glaze'] !== g.glaze) pip.dataset['glaze'] = g.glaze;
        const cls = g.gilded ? 'd-pip gilded' : g.lit ? 'd-pip lit' : 'd-pip';
        if (pip.className !== cls) pip.className = cls;
      }
    }
    for (let i = pipUsed; i < this.dPips.length; i += 1) {
      const el = this.dPips[i];
      if (el && !el.hidden) el.hidden = true;
    }
    for (let i = refUsed; i < this.dReforms.length; i += 1) {
      const el = this.dReforms[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }

    // 2. Hot Kiln crisp prompt badge when Hot & on-screen
    let kilnUsed = 0;
    if (state.economy.kilnHot && state.phase === 'playing') {
      for (const k of state.kilns) {
        const sx = toScreenX(k.x);
        const sy = toScreenY(k.y + 34);
        if (sx < 12 || sx > w - 12 || sy < 52 || sy > h - 24) continue;
        const clampedSx = Math.max(78, Math.min(w - 78, sx));
        const kb = this.dKilnBadges[kilnUsed++];
        if (!kb) continue;
        kb.root.hidden = false;
        kb.root.style.transform = `translate3d(${clampedSx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        kb.dotRepair.hidden = !state.economy.needsRepair;
        kb.dotAfford.hidden = !state.economy.canAffordPiece;
      }
    }
    for (let i = kilnUsed; i < this.dKilnBadges.length; i += 1) {
      const el = this.dKilnBadges[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }

    // 3. Floating combat callouts
    let calloutUsed = 0;
    for (const c of this.callouts) {
      const el = this.dCallouts[calloutUsed++];
      if (!el) break;
      const age = state.tick - c.bornTick;
      const t = Math.max(0, Math.min(1, age / Math.max(1, c.lifeTicks)));
      const sx = toScreenX(c.x);
      const sy = toScreenY(c.y - 26 - t * 28);
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      el.hidden = false;
      if (el.textContent !== c.text) el.textContent = c.text;
      el.style.color = c.color;
      el.style.opacity = alpha.toFixed(2);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${c.scale.toFixed(2)})`;
    }
    for (let i = calloutUsed; i < this.dCallouts.length; i += 1) {
      const el = this.dCallouts[i];
      if (el && !el.hidden) el.hidden = true;
    }

    // 4. Fixed Opening Hook Banner — cleanly in TOP screen space below Chorus plaque, NEVER over Hero!
    const showBanner =
      state.phase === 'playing' &&
      state.tick <= 170 &&
      !(state.boss.spawned && !state.boss.defeated);
    if (showBanner) {
      const alpha = state.tick < 125 ? 1 : Math.max(0, 1 - (state.tick - 125) / 45);
      this.dOpeningBanner.hidden = false;
      this.dOpeningBanner.style.opacity = (alpha * 0.98).toFixed(2);
    } else if (!this.dOpeningBanner.hidden) {
      this.dOpeningBanner.hidden = true;
    }

    // 5. Screen-space compact Kiln-Warden Boss HP bar (tucked neatly below top HUD plaques!)
    if (state.boss.spawned && !state.boss.defeated) {
      const hp = Math.max(0, Math.min(1, state.boss.hpRatio));
      this.dBossWrap.hidden = false;
      this.dBossFill.style.width = `${(hp * 100).toFixed(1)}%`;
      const bossText = `KILN-WARDEN  ${Math.round(hp * 100)}%`;
      if (this.dBossLabel.textContent !== bossText) this.dBossLabel.textContent = bossText;
      if (state.boss.staggered || state.boss.armored) {
        const tag = state.boss.staggered
          ? 'EXPOSED  +35% DMG'
          : `ARMORED  PHASE ${state.boss.breakPhase + 1}/3`;
        const cls = state.boss.staggered ? 'd-boss-tag staggered' : 'd-boss-tag armored';
        this.dBossTag.hidden = false;
        if (this.dBossTag.textContent !== tag) this.dBossTag.textContent = tag;
        if (this.dBossTag.className !== cls) this.dBossTag.className = cls;
      } else if (!this.dBossTag.hidden) {
        this.dBossTag.hidden = true;
      }
    } else if (!this.dBossWrap.hidden) {
      this.dBossWrap.hidden = true;
    }

    // 6. Off-screen directional KILN & WARDEN edge chevrons
    let chevUsed = 0;
    if (state.phase === 'playing') {
      const minX = 56;
      const maxX = w - 56;
      const minY = state.boss.spawned && !state.boss.defeated ? 124 : 84;
      const maxY = h - 46;
      const cx = w * 0.5;
      const cy = h * 0.5;

      const placeChevron = (
        tx: number,
        ty: number,
        label: string,
        fill: string,
        stroke: string,
        textColor: string,
      ): void => {
        const sx = toScreenX(tx);
        const sy = toScreenY(ty);
        if (sx >= 34 && sx <= w - 34 && sy >= 54 && sy <= h - 34) return;
        const ch = this.dChevrons[chevUsed++];
        if (!ch) return;
        const dx = sx - cx;
        const dy = sy - cy;
        const ang = Math.atan2(dy, dx);
        const tX = dx !== 0 ? (dx > 0 ? (maxX - cx) / dx : (minX - cx) / dx) : 9999;
        const tY = dy !== 0 ? (dy > 0 ? (maxY - cy) / dy : (minY - cy) / dy) : 9999;
        const t = Math.min(tX, tY);
        const px = Math.max(minX, Math.min(maxX, cx + dx * t));
        const py = Math.max(minY, Math.min(maxY, cy + dy * t));
        const distMeters = Math.max(
          1,
          Math.round(Math.hypot(tx - state.hero.x, ty - state.hero.y) / 32),
        );
        const fullLabel = `${label} ${distMeters}m`;
        const approxW = Math.max(68, Math.round(fullLabel.length * 6.2 + 16));
        ch.root.hidden = false;
        ch.root.style.background = fill;
        ch.root.style.borderColor = stroke;
        ch.root.style.color = textColor;
        ch.root.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
        if (ch.text.textContent !== fullLabel) ch.text.textContent = fullLabel;
        const ax = Math.cos(ang) * (approxW * 0.5 + 8);
        const ay = Math.sin(ang) * 16;
        ch.arrow.style.color = stroke;
        ch.arrow.style.transform = `translate(-50%, -50%) translate(${ax.toFixed(1)}px, ${ay.toFixed(1)}px) rotate(${ang.toFixed(3)}rad)`;
      };

      if (state.economy.kilnHot || state.economy.kilnHeat01 >= 0.85) {
        let onScreenKilns = 0;
        for (const k of state.kilns) {
          const sx = toScreenX(k.x);
          const sy = toScreenY(k.y);
          if (sx >= 24 && sx <= w - 24 && sy >= 44 && sy <= h - 24) {
            onScreenKilns += 1;
          }
        }
        if (onScreenKilns === 0) {
          const sorted = [...state.kilns].sort(
            (a, b) =>
              Math.hypot(a.x - state.hero.x, a.y - state.hero.y) -
              Math.hypot(b.x - state.hero.x, b.y - state.hero.y),
          );
          let shown = 0;
          for (const k of sorted) {
            if (shown >= 2) break;
            placeChevron(
              k.x,
              k.y,
              state.economy.kilnHot ? 'KILN' : 'WARM',
              state.economy.kilnHot ? 'rgba(62, 30, 14, 0.94)' : 'rgba(42, 28, 18, 0.86)',
              state.economy.kilnHot ? '#e8a248' : '#b8854b',
              '#fff3db',
            );
            shown += 1;
          }
        }
      }
      if (state.boss.spawned && !state.boss.defeated) {
        const b = state.enemies.find((e) => e.role === 'boss');
        if (b) {
          placeChevron(b.x, b.y, 'WARDEN', 'rgba(86, 16, 26, 0.95)', '#ff4762', '#ffeef2');
        }
      }
    }
    for (let i = chevUsed; i < this.dChevrons.length; i += 1) {
      const el = this.dChevrons[i];
      if (el && !el.root.hidden) el.root.hidden = true;
    }
  }

  /**
   * Live Level-Up Chorus Preview rendered using the exact same baked terracotta floor
   * and painterly character/guardian/enemy atlases as the live WebGL2 arena!
   */
  public renderPreview(
    targetCanvas: HTMLCanvasElement,
    previewState: ChorusPreviewState,
    hoveredPayloadId?: PayloadId,
    synergyBadgeText?: string,
  ): void {
    const rect = targetCanvas.getBoundingClientRect();
    const cssW = Math.round(rect.width);
    const cssH = Math.round(rect.height);
    if (cssW >= 40 && cssH >= 40) {
      if (targetCanvas.width !== cssW) targetCanvas.width = cssW;
      if (targetCanvas.height !== cssH) targetCanvas.height = cssH;
    }
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const assets = getLoadedBakedAssets();
    if (assets) {
      const tile = assets.images.terracotta_floor;
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat) {
        ctx.save();
        ctx.scale(0.32, 0.32);
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w / 0.32, h / 0.32);
        ctx.restore();
      } else {
        ctx.fillStyle = '#6f422c';
        ctx.fillRect(0, 0, w, h);
      }
    } else {
      ctx.fillStyle = '#6f422c';
      ctx.fillRect(0, 0, w, h);
    }

    // Warm Mediterranean top-left sunlit glaze gradient
    const sun = ctx.createLinearGradient(0, 0, w, h);
    sun.addColorStop(0, 'rgba(255, 232, 184, 0.16)');
    sun.addColorStop(1, 'rgba(22, 12, 14, 0.24)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    const enemyFlash = new Map<number, number>();
    const guardianPulse = new Map<number, number>();
    const previewBursts: ClientBurst[] = [];
    let previewId = 10000;
    for (let i = 0; i < previewState.previewTimelineEvents.length; i += 1) {
      const item = previewState.previewTimelineEvents[i];
      if (!item) continue;
      if (item.event.type === 'enemy_hit' && item.ageTicks <= 7) {
        enemyFlash.set(item.event.enemyId, Math.max(enemyFlash.get(item.event.enemyId) ?? 0, 1 - item.ageTicks / 7));
      } else if (item.event.type === 'guardian_attack' && item.ageTicks <= 12) {
        guardianPulse.set(item.event.guardianId, Math.max(guardianPulse.get(item.event.guardianId) ?? 0, 1 - item.ageTicks / 12));
      }
      const spawned = createBurstsFromSimEvent(item.event, item.emittedAtCycleTick, () => previewId++);
      for (const raw of spawned) {
        const eb = evaluateBurstAtAge(raw, item.ageTicks);
        if (eb) previewBursts.push(eb);
      }
    }

    ctx.save();
    ctx.translate(w * 0.46, h * 0.56);
    const scale = Math.min(w / 460, h / 185);
    ctx.scale(scale, scale);

    // Subtle Chorus ribbon inside preview
    const standing = previewState.guardians.filter((g) => !g.shattered);
    if (standing.length > 0) {
      ctx.strokeStyle = 'rgba(255, 246, 214, 0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(previewState.hero.x, previewState.hero.y + 4);
      for (const g of standing) ctx.lineTo(g.x, g.y + 4);
      ctx.stroke();
    }

    // Heavy danger cone
    for (const e of previewState.enemies) {
      if (e.role === 'heavy' && e.intent === 'windup') {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(Math.atan2(e.facingY, e.facingX));
        ctx.fillStyle = `rgba(235, 32, 62, ${(0.24 + e.windupProgress01 * 0.25).toFixed(2)})`;
        ctx.strokeStyle = '#ff304e';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 150, -0.72, 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    const drawSpriteCentered = (key: string, x: number, y: number, sz: number, flipX = false, flash = 0): void => {
      if (!assets) return;
      // Soft contact shadow
      ctx.fillStyle = 'rgba(22, 12, 18, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + sz * 0.32, sz * 0.36, sz * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      if (flipX) ctx.scale(-1, 1);
      if (flash > 0.1) ctx.filter = `brightness(${1 + flash * 0.8})`;
      drawAtlasSprite2D(ctx, assets, key, -sz * 0.5, -sz * 0.62, sz, sz);
      ctx.restore();
    };

    for (const e of previewState.enemies) {
      const sz = e.role === 'heavy' ? 84 : e.role === 'thrower' ? 58 : 44;
      drawSpriteCentered(e.role, e.x, e.y, sz, e.facingX < 0, enemyFlash.get(e.id) ?? 0);
    }
    for (const g of previewState.guardians) {
      const pulse = guardianPulse.get(g.id) ?? 0;
      drawSpriteCentered(g.kind, g.x, g.y, (g.gilded ? 68 : 62) * (1 + pulse * 0.1), g.facingX < 0);
    }
    // Hero ground locator ring
    ctx.strokeStyle = 'rgba(232, 245, 255, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(previewState.hero.x, previewState.hero.y + 18, 28, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawSpriteCentered('hero', previewState.hero.x, previewState.hero.y, 70, previewState.hero.facingX < 0);

    // Burst VFX overlays (exact same hand-painted gouache sprites as live WebGL2!)
    const drawTintedVfx = (
      frameName: string,
      cx: number,
      cy: number,
      dw: number,
      dh: number,
      angleRad: number,
      tintHex: string,
      alphaVal: number,
      underContourHex = '#1f100a',
    ): void => {
      if (!assets?.manifest.frames[frameName]) return;
      const off = document.createElement('canvas');
      off.width = 160;
      off.height = 160;
      const octx = off.getContext('2d');
      if (!octx) return;
      drawAtlasSprite2D(octx, assets, frameName, 0, 0, 160, 160);
      octx.globalCompositeOperation = 'source-atop';
      octx.fillStyle = tintHex;
      octx.fillRect(0, 0, 160, 160);
      const offDark = document.createElement('canvas');
      offDark.width = 160;
      offDark.height = 160;
      const dctx = offDark.getContext('2d');
      if (dctx) {
        drawAtlasSprite2D(dctx, assets, frameName, 0, 0, 160, 160);
        dctx.globalCompositeOperation = 'source-atop';
        dctx.fillStyle = underContourHex;
        dctx.fillRect(0, 0, 160, 160);
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angleRad);
      // Colored dry-brush under-contour matching live WebGL2 (cobalt for Hero, umber for guardians)
      ctx.globalAlpha = alphaVal * 0.58;
      ctx.drawImage(dctx ? offDark : off, -dw * 0.54, -dh * 0.54 + 2, dw * 1.08, dh * 1.08);
      // Vibrant glaze color body
      ctx.globalAlpha = alphaVal * 0.98;
      ctx.drawImage(off, -dw * 0.5, -dh * 0.5, dw, dh);
      // Bright tinted edge highlight (never warm grey-white over terracotta)
      ctx.globalAlpha = alphaVal * 0.42;
      ctx.drawImage(off, -dw * 0.48, -dh * 0.48, dw * 0.96, dh * 0.96);
      ctx.restore();
    };
    for (const b of previewBursts) {
      const alpha = Math.max(0, Math.min(1, b.alpha01));
      const baseColor = b.gilded ? '#ffcb2e' : b.color;
      if (b.kind === 'guardian_cleave' || b.kind === 'hero_strike') {
        const isHero = b.kind === 'hero_strike';
        const rad = b.radius * (isHero ? 0.94 : 0.88);
        const cx = b.x + Math.cos(b.angle) * rad * 0.24;
        const cy = b.y - 4 + Math.sin(b.angle) * rad * 0.24;
        drawTintedVfx(
          'vfx_slash',
          cx,
          cy,
          rad * 1.48,
          rad * 1.92,
          b.angle,
          isHero ? '#9ad0ff' : baseColor,
          alpha * 0.98,
          isHero ? '#142c57' : '#24120a',
        );
      } else if (b.kind === 'guardian_lance' || b.kind === 'guardian_volley') {
        const sy = b.y - 10;
        const dx = b.targetX - b.x;
        const dy = b.targetY - sy;
        const dist = Math.max(36, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        drawTintedVfx(
          'vfx_lance',
          (b.x + b.targetX) * 0.5,
          (sy + b.targetY) * 0.5,
          dist * 1.08,
          b.kind === 'guardian_lance' ? 86 : 64,
          ang,
          baseColor,
          alpha * 0.98,
        );
        drawTintedVfx('vfx_burst', b.x, sy, 42, 42, ang, '#fff9e8', alpha * 0.90);
      } else {
        drawTintedVfx('vfx_ring', b.x, b.y, b.radius * 2.1, b.radius * 1.8, b.id * 0.9, baseColor, alpha * 0.92);
      }
    }
    ctx.restore();

    if (hoveredPayloadId) {
      const fallbackLabel =
        hoveredPayloadId === 'crescendo_echo'
          ? 'ECHO ×2 GHOST ARC'
          : hoveredPayloadId === 'tempo_spark'
            ? '+35% CHORUS TEMPO'
            : hoveredPayloadId === 'twin_arc'
              ? '+30% REACH & ARC'
              : hoveredPayloadId === 'breaker_wedge'
                ? 'BONUS VS WINDUP'
                : hoveredPayloadId === 'seeded_burst'
                  ? 'PLANTS POP-SEEDS'
                  : hoveredPayloadId === 'resin_coat'
                    ? 'RESIN · +EMBER / +TIDE'
                    : hoveredPayloadId === 'kiln_ember'
                      ? 'EMBER · +RESIN / +TIDE'
                      : 'TIDE · +EMBER / +RESIN';
      const deltaLabel = synergyBadgeText && synergyBadgeText.length > 0 ? synergyBadgeText : fallbackLabel;
      ctx.save();
      ctx.font = '800 9.5px system-ui, sans-serif';
      const textW = ctx.measureText(deltaLabel).width;
      const pillW = Math.max(138, Math.min(w - 16, Math.ceil(textW) + 20));
      ctx.fillStyle = 'rgba(26, 14, 9, 0.90)';
      ctx.strokeStyle = synergyBadgeText?.startsWith('COMBO:') ? '#56e0c2' : '#c89b52';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(w - pillW - 8, 8, pillW, 21, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = synergyBadgeText?.startsWith('COMBO:') ? '#d8fff4' : '#ffefc8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(deltaLabel, w - pillW * 0.5 - 8, 19);
      ctx.restore();
    }
  }

  public dispose(): void {
    const gl = this.gl;
    gl.deleteProgram(this.courtyardProg);
    gl.deleteProgram(this.courtyardBakeProg);
    gl.deleteTexture(this.bakedCourtyardTex);
    gl.deleteFramebuffer(this.bakedCourtyardFbo);
    gl.deleteTexture(this.mosaicTex);
    gl.deleteTexture(this.bossSealTex);
    gl.deleteProgram(this.spriteProg);
    gl.deleteProgram(this.sdfProg);
  }
}

export function getAtlasGuardianKinds(): readonly GuardianKind[] {
  return Object.keys(GUARDIAN_CATALOG) as GuardianKind[];
}
