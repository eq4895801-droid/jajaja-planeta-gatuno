import * as THREE from 'three';
import type { SeasonId } from '../shared/types';
import {
  MOON_RADIUS,
  PLANET_RADIUS,
  SUN_RADIUS,
  getCelestialPositions,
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
  private readonly starMat: THREE.PointsMaterial;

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
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float alt = dot(dir, normalize(uZenith));
          float horizonBand = pow(1.0 - clamp(abs(alt), 0.0, 1.0), 3.6);

          float sunElev = dot(normalize(uSunDir), normalize(uZenith));
          float dayFactor = smoothstep(-0.18, 0.24, sunElev);
          float twilightFactor = exp(-pow((sunElev - 0.02) / 0.16, 2.0));
          float nightFactor = 1.0 - dayFactor;

          // Day sky palette (bright warm azure in summer, cooler overcast slate in winter rain)
          vec3 clearZenith = mix(vec3(0.24, 0.52, 0.86), vec3(0.18, 0.50, 0.92), uHeat * 0.65);
          vec3 clearHorizon = mix(vec3(0.76, 0.85, 0.94), vec3(0.84, 0.88, 0.93), uHeat * 0.55);
          vec3 overcastZenith = mix(vec3(0.54, 0.62, 0.72), vec3(0.38, 0.44, 0.54), uRain * 0.75);
          vec3 overcastHorizon = mix(vec3(0.70, 0.75, 0.81), vec3(0.54, 0.60, 0.68), uRain * 0.75);

          vec3 dayZenith = mix(clearZenith, overcastZenith, uCloudCover * 0.78);
          vec3 dayHorizon = mix(clearHorizon, overcastHorizon, uCloudCover * 0.72);

          // Luminous moonlit night palette (never pitch black!)
          vec3 nightZenith = mix(vec3(0.08, 0.13, 0.26), vec3(0.10, 0.13, 0.20), uRain * 0.5);
          vec3 nightHorizon = mix(vec3(0.16, 0.23, 0.38), vec3(0.16, 0.20, 0.28), uRain * 0.5);

          vec3 zenithCol = mix(nightZenith, dayZenith, dayFactor);
          vec3 horizonCol = mix(nightHorizon, dayHorizon, dayFactor);
          vec3 sky = mix(horizonCol, zenithCol, pow(clamp(alt, 0.0, 1.0), 0.58));

          // Subtle twilight / golden hour rose-amber belt along horizon
          float sunAzMatch = max(0.0, dot(normalize(dir - uZenith * alt), normalize(uSunDir - uZenith * sunElev)));
          vec3 sunsetWarm = mix(vec3(0.88, 0.52, 0.42), vec3(0.98, 0.74, 0.48), pow(sunAzMatch, 2.0));
          sky = mix(sky, sunsetWarm, twilightFactor * horizonBand * (0.55 + 0.35 * sunAzMatch) * (1.0 - uCloudCover * 0.48));

          // Solar forward scattering glow
          float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
          float mieHalo = pow(sunDot, 12.0) * (0.28 + uHeat * 0.16) + pow(sunDot, 96.0) * 0.58;
          vec3 sunTint = mix(vec3(1.0, 0.62, 0.35), vec3(1.0, 0.96, 0.86), smoothstep(-0.02, 0.28, sunElev));
          sky += sunTint * mieHalo * dayFactor * (1.0 - uCloudCover * 0.68);

          // Soft moon glow around the real orbiting night-side Moon
          float moonDot = max(0.0, dot(dir, normalize(uMoonDir)));
          sky += vec3(0.55, 0.70, 0.96) * (pow(moonDot, 18.0) * 0.22 + pow(moonDot, 140.0) * 0.38) * nightFactor * (1.0 - uCloudCover * 0.55);

          // Slight lower hemisphere bounce tint when looking across planet limb
          float below = smoothstep(0.02, -0.25, alt);
          sky = mix(sky, mix(nightHorizon * 0.75, dayHorizon * 0.85, dayFactor), below * 0.65);

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    const skyGeo = new THREE.SphereGeometry(4600, 44, 30);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.group.add(this.skyMesh);

    // 2. Twinkling Starfield around the planet (radius 4100 outside Sun & Moon orbits!)
    const starCount = 1350;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const rad = 4100;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      starPos[i * 3] = rad * s * Math.cos(theta);
      starPos[i * 3 + 1] = rad * u;
      starPos[i * 3 + 2] = rad * s * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xdce8ff,
      size: 10.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.group.add(this.starPoints);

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
          alpha *= horizonFade * mix(0.90, 0.96, uRain);
          if (alpha < 0.015) discard;

          float sunElev = dot(normalize(uSunDir), normalize(uZenith));
          float dayFactor = smoothstep(-0.14, 0.24, sunElev);
          float twilightFactor = exp(-pow((sunElev - 0.03) / 0.16, 2.0));

          float lightDot = dot(dir, normalize(uSunDir)) * 0.5 + 0.5;
          float selfShade = smoothstep(0.35, 0.85, base);

          vec3 dayBright = mix(vec3(0.98, 0.98, 0.99), vec3(1.0, 0.78, 0.64), twilightFactor * 0.85);
          vec3 dayShadow = mix(vec3(0.62, 0.68, 0.78), vec3(0.66, 0.54, 0.62), twilightFactor * 0.7);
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

    // 6. Lighting Rig (Key Light swaps smoothly between Sun & Moon so BOTH cast crisp shadows!)
    this.hemiLight = new THREE.HemisphereLight(0x94b3dc, 0x42362c, 0.30);
    this.group.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.75);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 220;
    const shadowBound = 40;
    this.keyLight.shadow.camera.left = -shadowBound;
    this.keyLight.shadow.camera.right = shadowBound;
    this.keyLight.shadow.camera.top = shadowBound;
    this.keyLight.shadow.camera.bottom = -shadowBound;
    this.keyLight.shadow.bias = -0.00022;
    this.keyLight.shadow.normalBias = 0.022;
    this.keyLight.shadow.radius = 1.3;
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
  ): SkyTelemetry {
    const cel = getCelestialPositions(worldElapsedSec);
    const season = cel.season;

    this._sunDir.set(cel.sunDir.x, cel.sunDir.y, cel.sunDir.z).normalize();
    this._moonDir.set(cel.moonDir.x, cel.moonDir.y, cel.moonDir.z).normalize();
    this._sunPos.set(cel.sunPos.x, cel.sunPos.y, cel.sunPos.z);
    this._moonPos.set(cel.moonPos.x, cel.moonPos.y, cel.moonPos.z);

    // Update sky shader uniforms
    this.skyMat.uniforms.uSunDir.value.copy(this._sunDir);
    this.skyMat.uniforms.uMoonDir.value.copy(this._moonDir);
    this.skyMat.uniforms.uZenith.value.copy(playerUp);
    this.skyMat.uniforms.uHeat.value = season.heatFactor;
    this.skyMat.uniforms.uRain.value = season.rainFactor;

    // Place physical Sun (2314..2886) & physical night-side Moon (1480)
    this.sunDisc.position.copy(this._sunPos);
    this.sunMat.uniforms.uTime.value = worldElapsedSec;
    this.sunMat.uniforms.uHeat.value = season.heatFactor;
    (this.sunCorona.material as THREE.MeshBasicMaterial).opacity = 0.20 + season.heatFactor * 0.10;

    this.moonMesh.position.copy(this._moonPos);
    this.moonMesh.lookAt(playerWorldPos);

    // Seasonal cloud modulation: crystal-clear Summer, brisk overcast Winter rain
    const baseFront =
      0.46 +
      0.32 * Math.sin(worldElapsedSec * 0.014 + 0.8) +
      0.18 * Math.cos(worldElapsedSec * 0.029 - 0.5);
    const weatherFront = Math.max(
      0,
      Math.min(
        1,
        baseFront * (1 - season.clearSkyFactor * 0.96) + season.rainFactor * 0.52,
      ),
    );
    const windBoost = 1 + season.windFactor * 0.9;
    this.cloudMat.uniforms.uTime.value = worldElapsedSec * windBoost;
    this.cloudMat.uniforms.uSunDir.value.copy(this._sunDir);
    this.cloudMat.uniforms.uMoonDir.value.copy(this._moonDir);
    this.cloudMat.uniforms.uZenith.value.copy(playerUp);
    this.cloudMat.uniforms.uWeatherFront.value = weatherFront;
    this.cloudMat.uniforms.uRain.value = season.rainFactor;
    this.skyMat.uniforms.uCloudCover.value = weatherFront;

    const sunAlt = this._sunDir.dot(playerUp);
    const isNight = sunAlt < -0.02;
    const activeBodyDir = isNight ? this._moonDir : this._sunDir;

    const samplePtX = playerWorldPos.x + activeBodyDir.x * 86;
    const samplePtZ = playerWorldPos.z + activeBodyDir.z * 86;
    const rawCloudAtBody =
      sampleCloudDensityAt(worldElapsedSec, samplePtX, samplePtZ) * 0.65 + weatherFront * 0.35;
    this.smoothedCloudAtSun = THREE.MathUtils.damp(this.smoothedCloudAtSun, rawCloudAtBody, 1.4, delta);

    const dayFactor = THREE.MathUtils.smoothstep(sunAlt, -0.14, 0.22);
    const twilightFactor = Math.exp(-Math.pow((sunAlt - 0.02) / 0.14, 2.0));
    const nightFactor = 1.0 - dayFactor;

    this.starMat.opacity = nightFactor * 0.90 * (1.0 - weatherFront * 0.78);
    this.starPoints.rotation.y = cel.planetSpinAngle * -0.18;

    this._lightDir.copy(activeBodyDir);
    if (this._lightDir.dot(playerUp) < 0.14) {
      this._lightDir.addScaledVector(playerUp, 0.14 - this._lightDir.dot(playerUp)).normalize();
    }
    this.keyLight.position.copy(playerWorldPos).addScaledVector(this._lightDir, 96);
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
        .setHex(0xfff5e0)
        .lerp(this._colHeat, season.heatFactor * 0.45)
        .lerp(this._colTwilight, twilightFactor * 0.72)
        .lerp(this._colAutumn, season.autumnColorFactor * 0.18)
        .lerp(this._colOvercast, Math.max(occl * 0.40, season.rainFactor * 0.52));
      this.keyLight.color.copy(this._targetColor);

      const clearSunInt = THREE.MathUtils.lerp(
        1.15,
        2.95 + season.heatFactor * 0.35 - season.rainFactor * 0.55,
        dayFactor,
      );
      this.keyLight.intensity = clearSunInt * (0.52 + 0.48 * shadowClarity);
      this.keyLight.shadow.radius = THREE.MathUtils.lerp(1.1, 4.8, Math.max(occl, season.rainFactor * 0.7));

      this._hemiDaySky
        .setHex(0x8fb0db)
        .lerp(this._hemiDaySkyClear, season.heatFactor * 0.25)
        .lerp(this._hemiDaySkyCloud, Math.max(occl * 0.55, season.rainFactor * 0.65));
      this._hemiDayGround
        .setHex(0x46392e)
        .lerp(this._hemiDayGroundYel, season.yellowingFactor * 0.35)
        .lerp(this._hemiDayGroundRain, season.rainFactor * 0.45);
      this.hemiLight.color.copy(this._hemiDaySky).lerp(this._hemiDaySkyTwi, twilightFactor * 0.30);
      this.hemiLight.groundColor.copy(this._hemiDayGround);
      this.hemiLight.intensity =
        THREE.MathUtils.lerp(0.22, 0.46, Math.max(occl, season.rainFactor * 0.5)) *
        THREE.MathUtils.lerp(0.68, 1.0, dayFactor);

      this.fillLight.color.setHex(0x9ab9e0);
      this.fillLight.intensity = 0.06 + Math.max(occl, season.rainFactor * 0.6) * 0.10;
    } else {
      this.keyLight.color.setHex(0xc8ddff);
      const moonAlt = Math.max(0, this._moonDir.dot(playerUp));
      const moonClearInt = THREE.MathUtils.lerp(0.88, 1.95, Math.min(1, moonAlt * 2.0));
      this.keyLight.intensity = moonClearInt * (0.54 + 0.46 * shadowClarity);
      this.keyLight.shadow.radius = THREE.MathUtils.lerp(1.4, 4.8, occl);

      this.hemiLight.color.setHex(0x35496d);
      this.hemiLight.groundColor.setHex(0x1b2333);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.22, 0.36, occl);

      this.fillLight.color.setHex(0x334769);
      this.fillLight.intensity = 0.08 + occl * 0.08;
    }

    // Horizon-matched atmospheric fog (crisper golden haze in summer, misty blue-grey in winter rain)
    this._fogDay
      .setHex(0xd4e2f0)
      .lerp(this._fogDayHeat, season.heatFactor * 0.35)
      .lerp(this._fogDayRain, Math.max(occl * 0.45, season.rainFactor * 0.68));
    this._fogColor.copy(this._fogNight).lerp(this._fogDay, dayFactor).lerp(this._fogTwilight, twilightFactor * 0.48);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this._fogColor);
      // Keep fog gentle so the physical Sun (2314..2886) and Moon (1480) shine crisply (fog:false on discs!)
      scene.fog.density = THREE.MathUtils.lerp(0.0036, 0.0068, Math.max(occl * 0.6, season.rainFactor * 0.9));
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

