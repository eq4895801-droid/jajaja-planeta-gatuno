import * as THREE from 'three';
import type { SeasonId } from '../shared/types';
import {
  MOON_RADIUS,
  PLANET2_CENTER,
  PLANET2_RADIUS,
  PLANET_RADIUS,
  SUN_RADIUS,
  getCelestialPositions,
  getPlanet2CelestialPositions,
  getSunDirection,
  sampleCloudDensityAt,
} from '../shared/planetMath';
import { createMoonTexture } from './textures';

export interface SkyTelemetry {
  phaseLabel: 'Amanecer' | 'Día' | 'Atardecer' | 'Noche';
  cloudLabel: 'Despejado' | 'Parcial' | 'Nublado';
  seasonId: SeasonId;
  seasonLabel: 'Primavera' | 'Verano' | 'Otoño' | 'Invierno';
  yearIndex: number;
  isNight: boolean;
  sunAltitude: number; // dot(sunDir, localUp) in [-1, 1]
  cloudDensityAtSun: number; // [0, 1]
  heatFactor: number;
  yellowingFactor: number;
  bareFactor: number;
  autumnColorFactor: number;
  fallingLeafRate: number;
  rainFactor: number;
  windFactor: number;
  useWinterCitrus: boolean;
  potatoesActive: boolean;
  sunPos: THREE.Vector3;
  moonPos: THREE.Vector3;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
}

export class RealisticSkyAndClouds {
  public readonly group = new THREE.Group();
  public readonly keyLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fillLight: THREE.DirectionalLight;

  private readonly skyMesh: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly cloudShell: THREE.Mesh;
  private readonly cloudMat: THREE.ShaderMaterial;
  private readonly sunDisc: THREE.Mesh;
  private readonly sunMat: THREE.ShaderMaterial;
  private readonly sunCorona: THREE.Mesh;
  private readonly moonMesh: THREE.Mesh;
  private readonly moonHalo: THREE.Mesh;
  private readonly starPoints: THREE.Points;
  private readonly starMat: THREE.ShaderMaterial;
  private readonly deepStarPoints: THREE.Points;
  private readonly deepStarMat: THREE.ShaderMaterial;
  private readonly planetAtmoInner: THREE.Mesh;
  private readonly planetAtmoInnerMat: THREE.ShaderMaterial;
  private readonly planetAtmoOuter: THREE.Mesh;
  private readonly planetAtmoOuterMat: THREE.ShaderMaterial;

  private readonly _sunDir = new THREE.Vector3(0.4, 0.8, 0.2).normalize();
  private readonly _moonDir = new THREE.Vector3(-0.4, -0.8, -0.2).normalize();
  private readonly _sunPos = new THREE.Vector3(0, 2600, 0);
  private readonly _moonPos = new THREE.Vector3(0, -1480, 0);
  private readonly _lightDir = new THREE.Vector3();
  private readonly _targetColor = new THREE.Color();
  private readonly _fogColor = new THREE.Color();
  private readonly _colHeat = new THREE.Color(0xffe9be);
  private readonly _colTwilight = new THREE.Color(0xffb478);
  private readonly _colAutumn = new THREE.Color(0xffdda8);
  private readonly _colOvercast = new THREE.Color(0xcfd9e6);
  private readonly _hemiDaySky = new THREE.Color();
  private readonly _hemiDaySkyClear = new THREE.Color(0xc2dcfa);
  private readonly _hemiDaySkyCloud = new THREE.Color(0x95a3b5);
  private readonly _hemiDaySkyTwi = new THREE.Color(0xc48b78);
  private readonly _hemiDayGround = new THREE.Color();
  private readonly _hemiDayGroundYel = new THREE.Color(0x6e593d);
  private readonly _hemiDayGroundRain = new THREE.Color(0x4b535a);
  private readonly _fogDay = new THREE.Color();
  private readonly _fogDayHeat = new THREE.Color(0xe3ebf2);
  private readonly _fogDayRain = new THREE.Color(0x95a3b3);
  private readonly _fogTwilight = new THREE.Color(0xd1947a);
  private readonly _fogNight = new THREE.Color(0x1f2c48);
  private readonly _spaceBg = new THREE.Color(0x03050d);

  private smoothedCloudAtSun = 0;

  constructor(isSoftwareGl: boolean) {
    // 1. Atmospheric Sky Dome Shader (large enough to enclose physical Sun at ~2886 & Moon at ~1480!)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2).normalize() },
        uMoonDir: { value: new THREE.Vector3(-0.4, -0.8, -0.2).normalize() },
        uZenith: { value: new THREE.Vector3(0, 1, 0) },
        uCloudCover: { value: 0.2 },
        uHeat: { value: 0.0 },
        uRain: { value: 0.0 },
        uSpaceFactor: { value: 0.0 },
        uSkySpin: { value: 0.0 },
        uWarmFactor: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        uniform vec3 uZenith;
        uniform float uCloudCover;
        uniform float uHeat;
        uniform float uRain;
        uniform float uSpaceFactor;
        uniform float uSkySpin;
        uniform float uWarmFactor;
        varying vec3 vWorldDir;

        float nebHash(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float nebNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(nebHash(i + vec3(0,0,0)), nebHash(i + vec3(1,0,0)), f.x),
              mix(nebHash(i + vec3(0,1,0)), nebHash(i + vec3(1,1,0)), f.x),
              f.y
            ),
            mix(
              mix(nebHash(i + vec3(0,0,1)), nebHash(i + vec3(1,0,1)), f.x),
              mix(nebHash(i + vec3(0,1,1)), nebHash(i + vec3(1,1,1)), f.x),
              f.y
            ),
            f.z
          );
        }

        float nebFbm(vec3 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 4; i++) {
            v += a * nebNoise(p);
            p = p * 2.04 + vec3(9.3, 5.1, 12.7);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float alt = dot(dir, normalize(uZenith));
          float horizonBand = pow(1.0 - clamp(abs(alt), 0.0, 1.0), 3.6);

          float sunElev = dot(normalize(uSunDir), normalize(uZenith));
          // True horizon lighting onset: light rises right as the Sun peeks above the horizon
          float dayFactor = smoothstep(-0.08, 0.18, sunElev);
          float twilightFactor = exp(-pow((sunElev - 0.01) / 0.12, 2.0));
          float nightFactor = 1.0 - dayFactor;

          // Realistic Rayleigh daytime sky palette (deep cobalt zenith -> luminous atmospheric horizon)
          vec3 clearZenith = mix(vec3(0.11, 0.36, 0.80), vec3(0.08, 0.33, 0.86), uHeat * 0.65);
          vec3 clearHorizon = mix(vec3(0.68, 0.82, 0.96), vec3(0.84, 0.88, 0.95), uHeat * 0.52);
          // Warm golden-amber atmosphere tint on Solis (closer to the Sun!)
          clearZenith = mix(clearZenith, vec3(0.24, 0.44, 0.72), uWarmFactor * 0.68);
          clearHorizon = mix(clearHorizon, vec3(0.95, 0.78, 0.52), uWarmFactor * 0.72);
          vec3 overcastZenith = mix(vec3(0.46, 0.55, 0.67), vec3(0.32, 0.39, 0.49), uRain * 0.75);
          vec3 overcastHorizon = mix(vec3(0.65, 0.72, 0.80), vec3(0.49, 0.55, 0.64), uRain * 0.75);

          vec3 dayZenith = mix(clearZenith, overcastZenith, uCloudCover * 0.80);
          vec3 dayHorizon = mix(clearHorizon, overcastHorizon, uCloudCover * 0.74);

          // Realistic astronomical night palette (deep indigo-midnight overhead + gentle blue horizon airglow)
          vec3 nightZenith = mix(vec3(0.018, 0.036, 0.098), vec3(0.042, 0.058, 0.105), uRain * 0.55);
          vec3 nightHorizon = mix(vec3(0.068, 0.112, 0.220), vec3(0.085, 0.112, 0.175), uRain * 0.55);
          nightHorizon = mix(nightHorizon, vec3(0.14, 0.10, 0.09), uWarmFactor * 0.45);

          vec3 zenithCol = mix(nightZenith, dayZenith, dayFactor);
          vec3 horizonCol = mix(nightHorizon, dayHorizon, dayFactor);
          vec3 sky = mix(horizonCol, zenithCol, pow(clamp(alt, 0.0, 1.0), mix(0.56, 0.44, dayFactor)));

          // Natural twilight / golden hour coral-amber toward the Sun & soft rose-violet Belt of Venus opposite
          float sunAzMatch = max(0.0, dot(normalize(dir - uZenith * alt), normalize(uSunDir - uZenith * sunElev)));
          vec3 sunsetWarm = mix(vec3(0.88, 0.42, 0.36), vec3(1.0, 0.74, 0.42), pow(sunAzMatch, 2.2));
          vec3 antiSunBelt = mix(vec3(0.24, 0.28, 0.52), vec3(0.76, 0.50, 0.58), smoothstep(-0.04, 0.20, alt) * (1.0 - smoothstep(0.20, 0.42, alt)));
          float twiWeight = twilightFactor * horizonBand * (1.0 - uCloudCover * 0.48) * (1.0 - uSpaceFactor);
          sky = mix(sky, antiSunBelt, twiWeight * (1.0 - sunAzMatch) * 0.55);
          sky = mix(sky, sunsetWarm, twiWeight * (0.42 + 0.54 * pow(sunAzMatch, 1.35)));

          // Solar Rayleigh/Mie forward scattering aureole (tight crisp halo in vacuum of space)
          float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
          float mieHalo = pow(sunDot, 12.0) * (0.28 + uHeat * 0.18) + pow(sunDot, 110.0) * 0.76;
          vec3 sunTint = mix(vec3(1.0, 0.58, 0.28), vec3(1.0, 0.96, 0.87), smoothstep(-0.02, 0.26, sunElev));
          sky += sunTint * mieHalo * dayFactor * (1.0 - uCloudCover * 0.68) * (1.0 - uSpaceFactor * 0.84);

          // Crisp subtle lunar scattering glow around the physical night Moon
          float moonDot = max(0.0, dot(dir, normalize(uMoonDir)));
          sky += vec3(0.56, 0.72, 0.98) * (pow(moonDot, 22.0) * 0.18 + pow(moonDot, 180.0) * 0.34) * nightFactor * (1.0 - uCloudCover * 0.58) * (1.0 - uSpaceFactor * 0.68);

          // Gentle atmospheric lower-hemisphere bounce when viewing near planet limb
          float below = smoothstep(0.02, -0.25, alt);
          sky = mix(sky, mix(nightHorizon * 0.72, dayHorizon * 0.84, dayFactor), below * 0.65 * (1.0 - uSpaceFactor));

          // Deep cosmic outer-space backdrop (takes over smoothly as you exit the real atmosphere)
          vec3 deepSpace = vec3(0.007, 0.010, 0.024);
          sky = mix(sky, deepSpace, uSpaceFactor);

          // Realistic Milky Way dust/starlight band on clear nights + richer cosmic nebulae in outer space
          float nebulaVis = max(uSpaceFactor * 0.95, nightFactor * (1.0 - uCloudCover * 0.80) * smoothstep(-0.04, 0.24, alt) * 0.28);
          if (nebulaVis > 0.01) {
            float cs = cos(-uSkySpin);
            float sn = sin(-uSkySpin);
            vec3 nd = vec3(dir.x * cs - dir.z * sn, dir.y, dir.x * sn + dir.z * cs);

            float band = exp(-pow((nd.y * 0.82 + nd.x * 0.42 - nd.z * 0.32) * 2.9, 2.0));
            float w = nebFbm(nd * 2.2 + vec3(1.4, -0.8, 2.1));
            float n1 = nebFbm(nd * 3.1 + vec3(w * 1.15));
            float n2 = nebFbm(nd * 4.4 - vec3(w * 0.95, 2.3, -1.7));

            // Subtle natural silver-blue Milky Way sheen inside atmosphere, vivid nebulae in space
            float mMilky = smoothstep(0.36, 0.78, n1 * 0.65 + n2 * 0.35) * band;
            vec3 milkyCol = vec3(0.24, 0.30, 0.44) * mMilky * 0.52;

            float mRose = smoothstep(0.42, 0.78, n1) * (0.35 + 0.65 * band);
            float mCyan = smoothstep(0.46, 0.82, n2) * (0.28 + 0.72 * band);
            float mViolet = smoothstep(0.32, 0.74, w) * band;

            vec3 nebCol = vec3(0.46, 0.12, 0.38) * mRose * 0.56
                        + vec3(0.11, 0.36, 0.56) * mCyan * 0.46
                        + vec3(0.22, 0.13, 0.44) * mViolet * 0.42;
            float core = pow(max(0.0, dot(nd, normalize(vec3(0.68, 0.42, -0.60)))), 5.0);
            nebCol += mix(vec3(0.62, 0.18, 0.50), vec3(0.26, 0.52, 0.76), n2) * core * smoothstep(0.34, 0.74, n1) * 0.52;

            sky += mix(milkyCol, nebCol, uSpaceFactor) * nebulaVis;
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    const skyGeo = new THREE.SphereGeometry(4600, 44, 30);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.group.add(this.skyMesh);

    // 2. Synced Two-Layer Twinkling Starfield (EXACT SAME stars on planet & in space — denser & brighter in space!)
    const buildStarLayer = (
      count: number,
      minSize: number,
      maxSize: number,
      seedOffset: number,
    ): { points: THREE.Points; mat: THREE.ShaderMaterial } => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const phases = new Float32Array(count);

      // Deterministic PRNG so the starfield stays identical & consistent
      let st = (0x9e3779b9 ^ seedOffset) >>> 0;
      const rand = () => {
        st = (st + 0x6d2b79f5) >>> 0;
        let t = Math.imul(st ^ (st >>> 15), 1 | st);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };

      const starTints = [
        [0.80, 0.89, 1.0],  // O/B blue-white
        [0.95, 0.97, 1.0],  // A crisp white
        [1.0, 0.98, 0.94],  // F warm white
        [1.0, 0.92, 0.78],  // G solar pale-gold
        [1.0, 0.83, 0.66],  // K soft amber
      ];

      for (let i = 0; i < count; i++) {
        const u = rand() * 2 - 1;
        const theta = rand() * Math.PI * 2;
        const rad = 4100 + (rand() - 0.5) * 140;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        positions[i * 3] = rad * s * Math.cos(theta);
        positions[i * 3 + 1] = rad * u;
        positions[i * 3 + 2] = rad * s * Math.sin(theta);

        const tint = starTints[Math.floor(rand() * starTints.length)];
        colors[i * 3] = tint[0];
        colors[i * 3 + 1] = tint[1];
        colors[i * 3 + 2] = tint[2];

        // Power-law magnitude distribution: crisp standout stars among delicate pinpoints
        const sizeBias = Math.pow(rand(), 3.0);
        sizes[i] = minSize + (maxSize - minSize) * sizeBias;
        phases[i] = rand() * Math.PI * 2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOpacity: { value: 0 },
          uTime: { value: 0 },
          uZenith: { value: new THREE.Vector3(0, 1, 0) },
          uSpaceFactor: { value: 0 },
          uPixelRatio: { value: isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 2.0) },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          uniform vec3 uZenith;
          uniform float uSpaceFactor;
          uniform float uPixelRatio;
          varying vec3 vColor;
          varying float vTwinkle;
          varying float vExtinction;
          varying float vBright;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            float alt = dot(normalize(worldPos.xyz), normalize(uZenith));
            // Real atmospheric extinction near the horizon inside atmosphere; crystal clear in space
            float atmoExt = smoothstep(-0.02, 0.22, alt);
            vExtinction = mix(atmoExt, 1.0, uSpaceFactor);

            // Subtle realistic scintillation: gentler overhead & almost steady in vacuum of space
            float scintAmt = mix(0.28 * (1.0 - atmoExt * 0.52), 0.08, uSpaceFactor);
            vTwinkle = (1.0 - scintAmt * 0.5) + scintAmt * 0.5 * sin(uTime * (1.4 + fract(aPhase) * 2.8) + aPhase * 6.2831);
            vColor = aColor;
            vBright = clamp((aSize - 2.0) / 5.5, 0.0, 1.0);

            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = max(1.15, aSize * uPixelRatio * (3800.0 / max(800.0, -mvPosition.z)));
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vTwinkle;
          varying float vExtinction;
          varying float vBright;
          void main() {
            vec2 c = gl_PointCoord - vec2(0.5);
            float d = length(c);
            if (d > 0.5) discard;
            // Pinpoint Airy-disk core with delicate atmospheric halo (never blobby!)
            float core = exp(-d * d * 28.0);
            float halo = exp(-d * d * 7.5) * (0.24 + vBright * 0.22);
            float sparkle = core + halo;
            float alpha = clamp(sparkle, 0.0, 1.0) * uOpacity * vTwinkle * vExtinction;
            if (alpha < 0.01) discard;
            vec3 starCol = mix(vColor, vec3(1.0), core * 0.58) * (0.95 + core * 0.45);
            gl_FragColor = vec4(starCol, alpha);
          }
        `,
      });

      const points = new THREE.Points(geo, mat);
      return { points, mat };
    };

    // Layer A: 1,450 brighter stars visible softly on planet at night & vividly in space
    const primaryLayer = buildStarLayer(1450, 2.8, 7.6, 101);
    this.starPoints = primaryLayer.points;
    this.starMat = primaryLayer.mat;
    this.group.add(this.starPoints);

    // Layer B: 3,200 finer deep-space stars (faint shimmer on planet night, dense starry sky in space!)
    const deepLayer = buildStarLayer(3200, 1.7, 4.6, 709);
    this.deepStarPoints = deepLayer.points;
    this.deepStarMat = deepLayer.mat;
    this.group.add(this.deepStarPoints);

    // 3. Physical Larger, Farther Sun (SUN_RADIUS = 76.7 at 2314..2886 -> identical apparent size!)
    const sunGeo = new THREE.SphereGeometry(SUN_RADIUS, 32, 24);
    this.sunMat = new THREE.ShaderMaterial({
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uHeat: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalPos;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        void main() {
          vNormalPos = normalize(position);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uHeat;
        varying vec3 vNormalPos;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;

        void main() {
          float g1 = sin(vNormalPos.x * 9.0 + uTime * 0.25) * cos(vNormalPos.y * 8.0 - uTime * 0.18);
          float g2 = sin(vNormalPos.z * 14.0 - uTime * 0.32) * cos(vNormalPos.x * 11.0 + uTime * 0.22);
          float gran = clamp((g1 + g2) * 0.25 + 0.5, 0.0, 1.0);
          float limb = clamp(dot(vViewNormal, vViewDir), 0.0, 1.0);
          vec3 core = mix(vec3(1.0, 0.94, 0.72), vec3(1.0, 0.97, 0.84), uHeat * 0.5);
          vec3 edge = mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.80, 0.36), uHeat * 0.4);
          vec3 col = mix(edge, core, pow(limb, 0.55) * (0.86 + gran * 0.14));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sunDisc = new THREE.Mesh(sunGeo, this.sunMat);
    this.group.add(this.sunDisc);

    const coronaGeo = new THREE.SphereGeometry(SUN_RADIUS * 1.92, 24, 18);
    const coronaMat = new THREE.MeshBasicMaterial({
      color: 0xffd578,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
    });
    this.sunCorona = new THREE.Mesh(coronaGeo, coronaMat);
    this.sunDisc.add(this.sunCorona);

    // 4. Physical Larger, Farther Cratered Moon (MOON_RADIUS = 38.8 at 1480 -> identical apparent size!)
    const moonTex = createMoonTexture();
    const moonGeo = new THREE.SphereGeometry(MOON_RADIUS, 32, 24);
    const moonMat = new THREE.MeshBasicMaterial({ map: moonTex, color: 0xe6efff, fog: false });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.group.add(this.moonMesh);

    const haloGeo = new THREE.SphereGeometry(MOON_RADIUS * 1.75, 20, 16);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x9fc2ff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
    });
    this.moonHalo = new THREE.Mesh(haloGeo, haloMat);
    this.moonMesh.add(this.moonHalo);

    // 5. Spherical Multi-Layer Irregular Volumetric Cloud Deck
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
        uZenith: { value: new THREE.Vector3(0, 1, 0) },
        uWeatherFront: { value: 0.5 },
        uRain: { value: 0.0 },
        uSpaceFactor: { value: 0.0 },
        uWarmFactor: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalDir;
        void main() {
          vNormalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        uniform vec3 uZenith;
        uniform float uWeatherFront;
        uniform float uRain;
        uniform float uSpaceFactor;
        uniform float uWarmFactor;
        varying vec3 vNormalDir;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float noise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
              mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
              f.y
            ),
            mix(
              mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
              mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
              f.y
            ),
            f.z
          );
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.54;
          for (int i = 0; i < 4; i++) {
            v += a * noise3(p);
            p = p * 2.07 + vec3(13.1, 7.7, 4.3);
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vNormalDir);
          vec3 drift = vec3(uTime * 0.018, uTime * 0.004, uTime * 0.011);
          float warp = fbm(dir * 2.6 + drift * 0.65);
          float base = fbm(dir * 3.8 + drift + vec3(warp * 0.75));
          float detail = fbm(dir * 8.6 - drift * 1.4);

          float raw = base * 0.74 + detail * 0.26;
          // Threshold driven dynamically by shifting seasonal weather front (clear summer <-> overcast rainy winter)
          float threshold = mix(0.70, 0.34, uWeatherFront);
          float alpha = smoothstep(threshold, threshold + 0.26, raw);

          float horizonFade = smoothstep(-0.08, 0.22, dot(dir, normalize(uZenith)));
          alpha *= horizonFade * mix(0.90, 0.96, uRain) * (1.0 - smoothstep(0.08, 0.85, uSpaceFactor));
          if (alpha < 0.015) discard;

          float sunElev = dot(normalize(uSunDir), normalize(uZenith));
          float dayFactor = smoothstep(-0.14, 0.24, sunElev);
          float twilightFactor = exp(-pow((sunElev - 0.03) / 0.16, 2.0));

          float lightDot = dot(dir, normalize(uSunDir)) * 0.5 + 0.5;
          float selfShade = smoothstep(0.35, 0.85, base);

          vec3 dayBright = mix(vec3(0.98, 0.98, 0.99), vec3(1.0, 0.78, 0.64), twilightFactor * 0.85);
          vec3 dayShadow = mix(vec3(0.62, 0.68, 0.78), vec3(0.66, 0.54, 0.62), twilightFactor * 0.7);
          // Soft yellowish warm clouds on Solis
          dayBright = mix(dayBright, vec3(0.98, 0.90, 0.66), uWarmFactor * 0.78);
          dayShadow = mix(dayShadow, vec3(0.72, 0.60, 0.42), uWarmFactor * 0.72);
          // Darker rain-heavy clouds in winter
          dayBright = mix(dayBright, vec3(0.68, 0.73, 0.80), uRain * 0.65);
          dayShadow = mix(dayShadow, vec3(0.36, 0.42, 0.52), uRain * 0.72);

          vec3 nightBright = mix(vec3(0.42, 0.52, 0.70), vec3(0.28, 0.34, 0.44), uRain * 0.6);
          vec3 nightShadow = mix(vec3(0.18, 0.24, 0.38), vec3(0.12, 0.16, 0.24), uRain * 0.6);

          vec3 bright = mix(nightBright, dayBright, dayFactor);
          vec3 shade = mix(nightShadow, dayShadow, dayFactor);
          vec3 col = mix(shade, bright, clamp(lightDot * 0.65 + (1.0 - selfShade) * 0.55, 0.0, 1.0));

          float haloSun = pow(max(0.0, dot(dir, normalize(uSunDir))), 10.0) * 0.35 * dayFactor * (1.0 - uRain * 0.7);
          float haloMoon = pow(max(0.0, dot(dir, normalize(uMoonDir))), 10.0) * 0.25 * (1.0 - dayFactor);
          col += vec3(1.0, 0.92, 0.78) * haloSun + vec3(0.70, 0.84, 1.0) * haloMoon;

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const cloudGeo = new THREE.SphereGeometry(PLANET_RADIUS + 86, 48, 32);
    this.cloudShell = new THREE.Mesh(cloudGeo, this.cloudMat);
    this.group.add(this.cloudShell);

    // 5b. Planetary Atmospheric Envelope (visible from outer space hugging the planet globe)
    const atmoInnerRadius = PLANET_RADIUS + 18;
    const atmoOuterRadius = PLANET_RADIUS + 68;
    this.planetAtmoInnerMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uAtmoOpacity: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uAtmoOpacity;
        varying vec3 vWorldPos;
        void main() {
          vec3 normal = normalize(vWorldPos);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
          float fresnel = pow(1.0 - ndotv, 2.35);

          float sunDot = dot(normal, normalize(uSunDir));
          float daySide = smoothstep(-0.20, 0.34, sunDot);
          float twilight = exp(-pow((sunDot - 0.04) / 0.22, 2.0));

          vec3 dayCol = vec3(0.32, 0.68, 1.0);
          vec3 twiCol = vec3(1.0, 0.62, 0.38);
          vec3 nightCol = vec3(0.11, 0.22, 0.50);

          vec3 col = mix(nightCol, dayCol, daySide);
          col = mix(col, twiCol, twilight * 0.55);

          float alpha = (fresnel * 0.88 + 0.06) * mix(0.30, 0.90, clamp(daySide + twilight * 0.32, 0.0, 1.0)) * uAtmoOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.planetAtmoInner = new THREE.Mesh(
      new THREE.SphereGeometry(atmoInnerRadius, 64, 48),
      this.planetAtmoInnerMat,
    );
    this.planetAtmoInner.visible = false;
    this.planetAtmoInner.renderOrder = 2;
    this.group.add(this.planetAtmoInner);

    this.planetAtmoOuterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uAtmoOpacity: { value: 0.0 },
        uPlanetRadius: { value: PLANET_RADIUS - 0.5 },
        uOuterRadius: { value: atmoOuterRadius },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uAtmoOpacity;
        uniform float uPlanetRadius;
        uniform float uOuterRadius;
        varying vec3 vWorldPos;
        void main() {
          vec3 rayDir = normalize(vWorldPos - cameraPosition);
          float tClosest = dot(-cameraPosition, rayDir);
          if (tClosest <= 0.0) discard;
          vec3 closestPt = cameraPosition + rayDir * tClosest;
          float distFromCenter = length(closestPt);
          float h = clamp((distFromCenter - uPlanetRadius) / max(1.0, uOuterRadius - uPlanetRadius), 0.0, 1.0);
          float rimFade = pow(1.0 - h, 2.75);

          vec3 limbDir = normalize(closestPt);
          float sunDot = dot(limbDir, normalize(uSunDir));
          float daySide = smoothstep(-0.24, 0.35, sunDot);
          float twilight = exp(-pow((sunDot - 0.05) / 0.24, 2.0));

          vec3 dayCol = vec3(0.30, 0.68, 1.0);
          vec3 twiCol = vec3(1.0, 0.58, 0.36);
          vec3 nightCol = vec3(0.12, 0.24, 0.54);

          vec3 col = mix(nightCol, dayCol, daySide);
          col = mix(col, twiCol, twilight * 0.58 * (1.0 - h * 0.45));

          float alpha = rimFade * mix(0.30, 0.94, clamp(daySide + twilight * 0.34, 0.0, 1.0)) * uAtmoOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.planetAtmoOuter = new THREE.Mesh(
      new THREE.SphereGeometry(atmoOuterRadius, 64, 48),
      this.planetAtmoOuterMat,
    );
    this.planetAtmoOuter.visible = false;
    this.planetAtmoOuter.renderOrder = 3;
    this.group.add(this.planetAtmoOuter);

    // 6. Lighting Rig (Key Light swaps smoothly between Sun & Moon so BOTH cast crisp shadows!)
    this.hemiLight = new THREE.HemisphereLight(0x94b3dc, 0x42362c, 0.30);
    this.group.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.75);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.camera.near = 8;
    this.keyLight.shadow.camera.far = 260;
    const shadowBound = isSoftwareGl ? 40 : 48;
    this.keyLight.shadow.camera.left = -shadowBound;
    this.keyLight.shadow.camera.right = shadowBound;
    this.keyLight.shadow.camera.top = shadowBound;
    this.keyLight.shadow.camera.bottom = -shadowBound;
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 0.015;
    this.keyLight.shadow.radius = 1.05;
    this.group.add(this.keyLight);
    this.group.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight(0x8faed6, 0.08);
    this.group.add(this.fillLight);
  }

  /**
   * Synchronizes heliocentric planet orbit, axial day/night spin, orbiting night-side physical Moon,
   * slow 1-month seasons, clouds, and shadow lighting across every player from the shared server clock.
   */
  public update(
    worldElapsedSec: number,
    playerWorldPos: THREE.Vector3,
    playerUp: THREE.Vector3,
    scene: THREE.Scene,
    delta: number,
    activePlanet: 'main' | 'ember' = 'main',
    indoorFactor = 0,
  ): SkyTelemetry {
    const isEmber = activePlanet === 'ember';
    const indoor = Math.max(0, Math.min(1, indoorFactor));
    const warmFactor = isEmber ? 1.0 : 0.0;
    const cel = getCelestialPositions(worldElapsedSec);
    const season = cel.season;
    const p2Cel = isEmber ? getPlanet2CelestialPositions(worldElapsedSec) : null;

    const pCenterX = isEmber ? PLANET2_CENTER.x : 0;
    const pCenterY = isEmber ? PLANET2_CENTER.y : 0;
    const pCenterZ = isEmber ? PLANET2_CENTER.z : 0;
    const activeRadius = isEmber ? PLANET2_RADIUS : PLANET_RADIUS;

    if (p2Cel) {
      this._sunDir.set(p2Cel.sunDir.x, p2Cel.sunDir.y, p2Cel.sunDir.z).normalize();
      this._moonDir.set(p2Cel.moonDir.x, p2Cel.moonDir.y, p2Cel.moonDir.z).normalize();
      this._sunPos.set(
        pCenterX + p2Cel.sunPosLocal.x,
        pCenterY + p2Cel.sunPosLocal.y,
        pCenterZ + p2Cel.sunPosLocal.z,
      );
      this._moonPos.set(
        pCenterX + p2Cel.moonDir.x * 1850,
        pCenterY + p2Cel.moonDir.y * 1850,
        pCenterZ + p2Cel.moonDir.z * 1850,
      );
    } else {
      this._sunDir.set(cel.sunDir.x, cel.sunDir.y, cel.sunDir.z).normalize();
      this._moonDir.set(cel.moonDir.x, cel.moonDir.y, cel.moonDir.z).normalize();
      this._sunPos.set(cel.sunPos.x, cel.sunPos.y, cel.sunPos.z);
      this._moonPos.set(cel.moonPos.x, cel.moonPos.y, cel.moonPos.z);
    }

    // Center sky dome, starfield & clouds around whichever planet the player is on
    this.skyMesh.position.set(pCenterX, pCenterY, pCenterZ);
    this.starPoints.position.set(pCenterX, pCenterY, pCenterZ);
    this.deepStarPoints.position.set(pCenterX, pCenterY, pCenterZ);
    this.cloudShell.position.set(pCenterX, pCenterY, pCenterZ);
    this.cloudShell.visible = !isEmber; // Solis renders its own persistent yellowish orbital cloud deck

    const localDist = Math.hypot(
      playerWorldPos.x - pCenterX,
      playerWorldPos.y - pCenterY,
      playerWorldPos.z - pCenterZ,
    );
    const playerAlt = Math.max(0, localDist - activeRadius);
    const spaceStart = isEmber ? 82 : 58;
    const spaceEnd = isEmber ? 132 : 96;
    const spaceFactor = THREE.MathUtils.smoothstep(playerAlt, spaceStart, spaceEnd);
    const skySpin = (p2Cel ? p2Cel.spinAngle : cel.planetSpinAngle) * -0.18;

    // Planeta Gatuno orbital atmosphere envelope (always visible from space or Solis!)
    const mainDist = playerWorldPos.length();
    const mainAlt = Math.max(0, mainDist - PLANET_RADIUS);
    const atmoShellOpacity = THREE.MathUtils.smoothstep(mainAlt, 54, 112);
    const showAtmoShell = atmoShellOpacity > 0.005;
    this.planetAtmoInner.visible = showAtmoShell;
    this.planetAtmoOuter.visible = showAtmoShell;
    if (showAtmoShell) {
      const mainSun = cel.sunDir;
      this.planetAtmoInnerMat.uniforms.uSunDir.value.set(mainSun.x, mainSun.y, mainSun.z).normalize();
      this.planetAtmoInnerMat.uniforms.uAtmoOpacity.value = atmoShellOpacity;
      this.planetAtmoOuterMat.uniforms.uSunDir.value.set(mainSun.x, mainSun.y, mainSun.z).normalize();
      this.planetAtmoOuterMat.uniforms.uAtmoOpacity.value = atmoShellOpacity;
    }

    // Update sky shader uniforms (including space transition, nebula rotation & warm Solis tint)
    this.skyMat.uniforms.uSunDir.value.copy(this._sunDir);
    this.skyMat.uniforms.uMoonDir.value.copy(this._moonDir);
    this.skyMat.uniforms.uZenith.value.copy(playerUp);
    this.skyMat.uniforms.uHeat.value = isEmber ? 1.0 : season.heatFactor;
    this.skyMat.uniforms.uRain.value = isEmber ? 0.0 : season.rainFactor;
    this.skyMat.uniforms.uSpaceFactor.value = spaceFactor;
    this.skyMat.uniforms.uSkySpin.value = skySpin;
    this.skyMat.uniforms.uWarmFactor.value = warmFactor;

    // Place physical Sun (closer & larger on Solis!) & night-side Moon
    this.sunDisc.position.copy(this._sunPos);
    this.sunDisc.scale.setScalar(isEmber ? 1.28 : 1.0);
    this.sunMat.uniforms.uTime.value = worldElapsedSec;
    this.sunMat.uniforms.uHeat.value = isEmber ? 1.0 : season.heatFactor;
    (this.sunCorona.material as THREE.MeshBasicMaterial).opacity = isEmber ? 0.34 : 0.20 + season.heatFactor * 0.10;

    this.moonMesh.visible = !isEmber;
    this.moonMesh.position.copy(this._moonPos);
    this.moonMesh.lookAt(playerWorldPos);

    // Seasonal cloud modulation
    const baseFront =
      0.46 +
      0.32 * Math.sin(worldElapsedSec * 0.014 + 0.8) +
      0.18 * Math.cos(worldElapsedSec * 0.029 - 0.5);
    const weatherFront = isEmber
      ? Math.max(0.18, Math.min(0.45, baseFront * 0.55))
      : Math.max(
          0,
          Math.min(
            1,
            baseFront * (1 - season.clearSkyFactor * 0.96) + season.rainFactor * 0.52,
          ),
        );
    const windBoost = isEmber ? 1.15 : 1 + season.windFactor * 0.9;
    this.cloudMat.uniforms.uTime.value = worldElapsedSec * windBoost;
    this.cloudMat.uniforms.uSunDir.value.copy(this._sunDir);
    this.cloudMat.uniforms.uMoonDir.value.copy(this._moonDir);
    this.cloudMat.uniforms.uZenith.value.copy(playerUp);
    this.cloudMat.uniforms.uWeatherFront.value = weatherFront;
    this.cloudMat.uniforms.uRain.value = isEmber ? 0.0 : season.rainFactor;
    this.cloudMat.uniforms.uSpaceFactor.value = spaceFactor;
    this.cloudMat.uniforms.uWarmFactor.value = warmFactor;
    this.skyMat.uniforms.uCloudCover.value = weatherFront;

    const sunAlt = this._sunDir.dot(playerUp);
    // True horizon lighting: switch direct sunlight ON as the Sun peeks over the horizon & OFF as it hides below
    const isNight = sunAlt < -0.025;
    const activeBodyDir = isNight ? this._moonDir : this._sunDir;

    const samplePtX = playerWorldPos.x + activeBodyDir.x * 86;
    const samplePtZ = playerWorldPos.z + activeBodyDir.z * 86;
    const rawCloudAtBody = isEmber
      ? 0.14
      : sampleCloudDensityAt(worldElapsedSec, samplePtX, samplePtZ) * 0.65 + weatherFront * 0.35;
    this.smoothedCloudAtSun = THREE.MathUtils.damp(this.smoothedCloudAtSun, rawCloudAtBody, 1.4, delta);

    const dayFactor = THREE.MathUtils.smoothstep(sunAlt, -0.08, 0.18);
    const horizonLight = THREE.MathUtils.smoothstep(sunAlt, -0.025, 0.14);
    const twilightFactor = Math.exp(-Math.pow((sunAlt - 0.01) / 0.12, 2.0));
    const nightFactor = 1.0 - dayFactor;

    // Shared synced starfield: crisp pinpoint stars on clear nights on either planet,
    // and exploding with full brilliance + thousands of extra deep stars in outer space!
    const planetPrimaryOpacity = nightFactor * 0.88 * (1.0 - weatherFront * 0.78);
    const planetDeepOpacity = nightFactor * 0.28 * (1.0 - weatherFront * 0.86);
    this.starMat.uniforms.uOpacity.value = Math.max(planetPrimaryOpacity, spaceFactor * 1.0);
    this.starMat.uniforms.uTime.value = worldElapsedSec;
    this.starMat.uniforms.uZenith.value.copy(playerUp);
    this.starMat.uniforms.uSpaceFactor.value = spaceFactor;
    this.deepStarMat.uniforms.uOpacity.value = Math.max(planetDeepOpacity, spaceFactor * 0.96);
    this.deepStarMat.uniforms.uTime.value = worldElapsedSec;
    this.deepStarMat.uniforms.uZenith.value.copy(playerUp);
    this.deepStarMat.uniforms.uSpaceFactor.value = spaceFactor;
    this.starPoints.rotation.y = skySpin;
    this.deepStarPoints.rotation.y = skySpin;

    this._lightDir.copy(activeBodyDir);
    if (this._lightDir.dot(playerUp) < 0.09) {
      this._lightDir.addScaledVector(playerUp, 0.09 - this._lightDir.dot(playerUp)).normalize();
    }
    this.keyLight.position.copy(playerWorldPos).addScaledVector(this._lightDir, 102);
    this.keyLight.target.position.copy(playerWorldPos);
    this.keyLight.target.updateMatrixWorld();

    this.fillLight.position
      .copy(playerWorldPos)
      .addScaledVector(this._lightDir, -60)
      .addScaledVector(playerUp, 35);

    const occl = Math.max(0, Math.min(1, this.smoothedCloudAtSun));
    const shadowClarity = 1.0 - occl * 0.58;

    if (!isNight) {
      this._targetColor
        .setHex(isEmber ? 0xffe9c2 : 0xfff5e0)
        .lerp(this._colHeat, (isEmber ? 0.65 : season.heatFactor * 0.45))
        .lerp(this._colTwilight, twilightFactor * 0.78)
        .lerp(this._colAutumn, isEmber ? 0 : season.autumnColorFactor * 0.18)
        .lerp(this._colOvercast, isEmber ? occl * 0.16 : Math.max(occl * 0.40, season.rainFactor * 0.52));
      this.keyLight.color.copy(this._targetColor);

      const basePeak = isEmber
        ? 3.86
        : 3.38 + season.heatFactor * 0.35 - season.rainFactor * 0.55;
      // Ramps cleanly from 0.25 right as Sun touches the horizon up to full strength
      const clearSunInt = THREE.MathUtils.lerp(0.28, basePeak, horizonLight);
      this.keyLight.intensity = clearSunInt * (0.58 + 0.42 * shadowClarity);
      this.keyLight.shadow.radius = THREE.MathUtils.lerp(0.95, 3.8, Math.max(occl, isEmber ? 0 : season.rainFactor * 0.7));

      this._hemiDaySky
        .setHex(isEmber ? 0xc2b08a : 0x88a9d6)
        .lerp(this._hemiDaySkyClear, isEmber ? 0.18 : season.heatFactor * 0.22)
        .lerp(this._hemiDaySkyCloud, isEmber ? occl * 0.25 : Math.max(occl * 0.55, season.rainFactor * 0.65));
      this._hemiDayGround
        .setHex(isEmber ? 0x3f2e22 : 0x3e3228)
        .lerp(this._hemiDayGroundYel, isEmber ? 0.25 : season.yellowingFactor * 0.35)
        .lerp(this._hemiDayGroundRain, isEmber ? 0 : season.rainFactor * 0.45);
      this.hemiLight.color.copy(this._hemiDaySky).lerp(this._hemiDaySkyTwi, twilightFactor * 0.32);
      this.hemiLight.groundColor.copy(this._hemiDayGround);
      // Darker ambient/indirect fill so shadows and unlit zones feel richer and deeper
      const hemiBase = isEmber
        ? THREE.MathUtils.lerp(0.06, 0.145, occl)
        : THREE.MathUtils.lerp(0.072, 0.20, Math.max(occl, season.rainFactor * 0.5));
      this.hemiLight.intensity = hemiBase * THREE.MathUtils.lerp(0.45, 1.0, dayFactor) * (1 - indoor * 0.58);

      this.fillLight.color.setHex(isEmber ? 0xd9a874 : 0x8aa8d0);
      this.fillLight.intensity =
        (isEmber
          ? 0.011 + occl * 0.02
          : 0.013 + Math.max(occl, season.rainFactor * 0.6) * 0.036) * (1 - indoor * 0.68);
    } else {
      this.keyLight.color.setHex(isEmber ? 0xbecbe0 : 0xc8ddff);
      const moonAlt = Math.max(0, this._moonDir.dot(playerUp));
      const moonClearInt = THREE.MathUtils.lerp(0.88, 2.12, Math.min(1, moonAlt * 2.0));
      this.keyLight.intensity = moonClearInt * (0.56 + 0.44 * shadowClarity);
      this.keyLight.shadow.radius = THREE.MathUtils.lerp(1.3, 4.6, occl);

      this.hemiLight.color.setHex(isEmber ? 0x2c344a : 0x2d3f62);
      this.hemiLight.groundColor.setHex(isEmber ? 0x161214 : 0x121824);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.062, 0.145, occl) * (1 - indoor * 0.65);

      this.fillLight.color.setHex(0x283a58);
      this.fillLight.intensity = (0.015 + occl * 0.028) * (1 - indoor * 0.72);
    }

    // Horizon-matched atmospheric fog (warmer golden-dust haze on Solis!)
    this._fogDay
      .setHex(isEmber ? 0xe0c597 : 0xd4e2f0)
      .lerp(this._fogDayHeat, isEmber ? 0.20 : season.heatFactor * 0.35)
      .lerp(this._fogDayRain, isEmber ? 0 : Math.max(occl * 0.45, season.rainFactor * 0.68));
    this._fogColor
      .copy(this._fogNight)
      .lerp(this._fogDay, dayFactor)
      .lerp(this._fogTwilight, twilightFactor * 0.52)
      .lerp(this._spaceBg, spaceFactor);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this._fogColor);
      const baseDens = isEmber
        ? 0.0022
        : THREE.MathUtils.lerp(0.0028, 0.0062, Math.max(occl * 0.6, season.rainFactor * 0.9));
      scene.fog.density = baseDens * (1.0 - spaceFactor);
    }
    scene.background = this._fogColor;

    let phaseLabel: SkyTelemetry['phaseLabel'];
    if (sunAlt > 0.20) phaseLabel = 'Día';
    else if (sunAlt < -0.06) phaseLabel = 'Noche';
    else {
      const nextAlt =
        getSunDirection(worldElapsedSec + 2).x * playerUp.x +
        getSunDirection(worldElapsedSec + 2).y * playerUp.y +
        getSunDirection(worldElapsedSec + 2).z * playerUp.z;
      phaseLabel = nextAlt >= sunAlt ? 'Amanecer' : 'Atardecer';
    }

    const cloudLabel: SkyTelemetry['cloudLabel'] =
      weatherFront < 0.34 ? 'Despejado' : weatherFront < 0.64 ? 'Parcial' : 'Nublado';

    return {
      phaseLabel,
      cloudLabel,
      seasonId: season.seasonId,
      seasonLabel: season.seasonLabel,
      yearIndex: season.yearIndex,
      isNight,
      sunAltitude: sunAlt,
      cloudDensityAtSun: occl,
      heatFactor: season.heatFactor,
      yellowingFactor: season.yellowingFactor,
      bareFactor: season.bareFactor,
      autumnColorFactor: season.autumnColorFactor,
      fallingLeafRate: season.fallingLeafRate,
      rainFactor: season.rainFactor,
      windFactor: season.windFactor,
      useWinterCitrus: season.useWinterCitrus,
      potatoesActive: season.potatoesActive,
      sunPos: this._sunPos,
      moonPos: this._moonPos,
      sunDir: this._sunDir,
      moonDir: this._moonDir,
    };
  }
}

