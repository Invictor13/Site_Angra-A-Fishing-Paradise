import { waterColumn, waterline } from './water-column.js';
import { atmosphereGLSL } from './sky.js';
import { waveGLSL } from './waves.js';
import { wakeGLSL, boatWakeGLSL } from './wake.js';
import { boatWaterlineGLSL } from './boat-waterline.js';
import { surfaceOpticsGLSL } from './surface-optics.js';

export const surf = `
  float surfSet(float t) {
    return 0.80 + 0.25 * sin(t * 0.24 + sin(t * 0.11) * 1.3);
  }
  float surfAlong(vec2 pos, float t) {
    return sin(pos.x * 0.18 - pos.y * 0.14 + t * 0.16) * 0.58 + sin(pos.x * 0.37 + pos.y * 0.29 - t * 0.09) * 0.28;
  }
  // Always damp open-ocean Gerstner swell cleanly to 0 before the dry beach so no swell leaks onto sand.
  float waveReach(vec2 p,float t){
    return .5+.5*sin(t*.73+surfAlong(p,t)*1.6+sin(t*.28));
  }
  float surfPeak(vec2 p,float t,float state){
    return mix(1.65,4.25,state)*(.58+.88*waveReach(p,t));
  }
  float surfEnd(vec2 p,float t,float state){
    return mix(3.65,7.50,state)*(.68+.42*waveReach(p,t));
  }
  float coastalBlend(float d, float state) {
    return 1.0 - smoothstep(0.45, 3.0 + 2.8 * state, d);
  }
  float swashCurve(float s) {
    float up = pow(max(0.0001, smoothstep(0.0, 0.32, s)), 0.70);
    float down = 1.0 - pow(max(0.0001, smoothstep(0.32, 0.97, s)), 1.35);
    return s < 0.32 ? up : down;
  }
  float breakerPhase(vec2 pos, float d, float t, float state, float tide) {
    float dEff = max(0.0, d + tide * 3.0);
    float along = surfAlong(pos, t);
    float kShore = mix(0.285, 0.165, state);
    float cShore = mix(0.185, 0.265, state);
    float dWarp = dEff + 0.32 * sqrt(dEff);
    return dWarp * kShore + t * cShore + along * 0.105;
  }
  // Sculpted 3D coastal shoaling wall -> pitching breaking lip -> rolling whitewater bore -> calibrated beach swash.
  // Returns vec3(liftY, shorewardPitchXZ, breakWallStrength).
  vec3 breakerState(vec2 pos, float d, float t, float state, float gust, float tide) {
    float rough = state * state;
    float dEff = max(0.0, d + tide * 3.0);
    float setPulse = surfSet(t);
    float along = surfAlong(pos, t);
    float cShore = mix(0.185, 0.265, state);
    float reach=.5+.5*sin(t*.73+along*1.6+sin(t*.28));
    float cycle = fract(breakerPhase(pos, d, t, state, tide));

    // Steep front face (0.045->0.27), curved back (0.27->0.79), plus pre-wave trough draw-down (0.70->1.0).
    float shoulder=.025+.028*reach;
    float rise = smoothstep(shoulder, .27, cycle);
    float fall = 1.0 - smoothstep(.27, .70+.17*reach, cycle);
    float crestShape = pow(max(0.0001, rise * fall), 1.04);
    float trough = smoothstep(0.70, 0.90, cycle) * (1.0 - smoothstep(0.90, 1.0, cycle));

    // Tall breaking wave stays offshore (shoalStart >= 0.48 m) and collapses into a low bore before reaching dry sand.
    float shoalStart = mix(0.48, 1.55, state);
    float shoalPeak = mix(1.65,4.25,state)*(.58+.88*reach);
    float shoalEnd = mix(3.65,7.50,state)*(.68+.42*reach) + max(0.0, -tide) * 2.5;
    float shoalEnv = smoothstep(shoalStart, shoalPeak, dEff) * (1.0 - smoothstep(shoalEnd * 0.56, shoalEnd, dEff));
    float packet = 0.91 + 0.09 * sin(dot(pos, vec2(0.48, 0.31)) + t * 0.57 + along * 2.0);
    float waveAmp = (0.14 + 0.68 * state + 0.24 * rough + 0.14 * gust * state) * setPulse * packet;
    // The lip loses support on the shore side. Transfer height into the roller.
    float spill = 1.-smoothstep(.57,1.04,dEff/shoalPeak);
    float breakerY = waveAmp * shoalEnv * (crestShape * 1.24*(1.-.76*spill) - 0.36 * trough);

    // Shoreward horizontal crest pitch gives the breaking lip a forward-leaning curling silhouette.
    float pitchCurve = smoothstep(0.14, 0.28, cycle) * (1.0 - smoothstep(0.28, 0.48, cycle));
    float pitchPush = (0.025 + 0.13 * state + 0.17 * rough + 0.05 * gust * state) * setPulse * shoalEnv * pitchCurve*(1.-spill);

    // Low turbulent whitewater bore step marching from the break line into the shallow surf zone.
    float boreZone = smoothstep(0.18, 0.55, dEff) * (1.0 - smoothstep(shoalPeak * 0.72, shoalPeak * 1.25, dEff));
    float boreStep = smoothstep(0.18, 0.30, cycle) * (1.0 - smoothstep(0.30, 0.62, cycle));
    float boreY = (0.038 + 0.115 * state + 0.052 * rough) * setPulse * boreZone * boreStep + waveAmp*.32*spill*shoalEnv*boreStep;

    // Wave-specific run-up follows the bore across the beach.
    float s = fract(t * cShore + along * 0.105);
    float swashReach = swashCurve(s) * (.36+1.18*reach) * setPulse * (0.071 + 0.091 * state + 0.035 * rough + 0.012 * gust * state);
    float swashZone = 1.0 - smoothstep(0.0, (.72+.66*reach)*(1.15 + 1.85 * state), d);
    return vec3(breakerY + boreY + swashReach * swashZone, pitchPush, crestShape * shoalEnv * smoothstep(0.015, 0.34, state));
  }
  vec3 breakerState(vec2 pos, float d, float t, float state, float gust) {
    return breakerState(pos, d, t, state, gust, 0.0);
  }
  float breakerLift(vec2 pos, float d, float t, float state, float gust, float tide) {
    return breakerState(pos, d, t, state, gust, tide).x;
  }
  float breakerLift(vec2 pos, float d, float t, float state, float gust) {
    return breakerState(pos, d, t, state, gust, 0.0).x;
  }
`;

export const oceanVertex = `
  ${surf}
  uniform float surfScale;
  uniform float gust;
  uniform float time;
  uniform float rain;
  uniform float tide;
  uniform sampler2D coastDistance;
  uniform vec4 coastBounds;
  varying vec3 world;
  varying vec3 waterClip;
  varying float vBreak;
  varying float vWaveH;
  varying float vWaveCrest;
  varying float vBreakFoam;
  varying float vBeachDist;
  varying float vShorePhase;
  varying vec2 vWaveSlope;
  varying vec2 vShoreDir;
  ${waveGLSL}
  ${wakeGLSL}
  ${boatWakeGLSL}
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.0);
    vec2 p0 = p.xz;
    float dist = length(p0 - cameraPosition.xz);
    // Coarse outer rings cannot resolve metre-scale surf. Retain the
    // fragment shoreline there, but remove aliased displacement and slopes.
    float projectedRange=distance(p.xyz,cameraPosition)/surfScale;
    float surfDetail=(1.-smoothstep(12.,21.,dist))*(1.-smoothstep(16.,48.,projectedRange));
    float waveDetail = 1.0 - smoothstep(46.0, 160.0, max(dist,projectedRange));
    float sVal = seaStrength(p0, time, seaState);
    float beach = 8.0;
    float breakIntensity = 0.0;
    // Interpolate a local phase only. A zero at the atlas edge must never
    // interpolate against an unbounded clock (visible stripes in flight).
    float clockPhase=time*mix(.185,.265,seaState);
    float shorePhase = clockPhase;
    vec2 shoreward = vec2(0.0);

    vec2 uvShore = vec2(p0.x - coastBounds.x, coastBounds.y - p0.y) / coastBounds.zw;
    bool inCoast = min(uvShore.x, uvShore.y) > 0.0 && max(uvShore.x, uvShore.y) < 1.0;
    if (inCoast) {
      beach = texture2D(coastDistance, uvShore).r * 8.0;
      if (surfDetail>0. && beach < 7.8) {
        vec2 stepUV=.40/coastBounds.zw;
        float dX = texture2D(coastDistance,uvShore+vec2(stepUV.x,0.)).r-texture2D(coastDistance,uvShore-vec2(stepUV.x,0.)).r;
        float dV = texture2D(coastDistance,uvShore+vec2(0.,stepUV.y)).r-texture2D(coastDistance,uvShore-vec2(0.,stepUV.y)).r;
        vec2 grad = vec2(dX, -dV);
        float gl = length(grad);
        shoreward = -grad / max(gl,.065);
      }
    }

    float calmFactor = coastalBlend(beach, seaState);
    float shoreCalm = 1.0 - calmFactor;
    vec2 slope = vec2(0.0);
    float waveCrest = 0.5;
    float breakFoam = 0.0;
    vec3 gw = waveDetail > 0.001
      ? gerstnerWaves(p0, time, sVal * waveDetail, dist, shoreCalm, slope, waveCrest, breakFoam)
      : vec3(0.0);
    // Suppress lateral compression in shoaling water. The breaker has
    // its own pitch and opposing displacements can invert a grid cell.
    p.xz += gw.xz*smoothstep(3.4,7.9,beach);
    float swell = gw.y * shoreCalm;
    slope *= shoreCalm;

    if (dist < 64.0) {
      vec4 wk = wakesAt(p.xz, time);
      p.y += swell + wk.x * waveDetail;
      slope += wk.yz * waveDetail;
    } else {
      p.y += swell;
    }
    if (dist < 85.0 && boatWakeBounds.w > 0.005) {
      vec3 bwk = boatWakeVertex(p.xz, time);
      p.y += bwk.x * waveDetail;
      slope += bwk.yz * waveDetail;
    }
    vWaveH = swell;

    if (inCoast && surfDetail>0. && beach<7.99) {
      shorePhase = breakerPhase(p0, beach, time, seaState, tide);
      vec3 brk = breakerState(p0, beach, time, seaState, gust, tide);
      p.y += brk.x*surfDetail;
      p.xz += shoreward * (.115*tanh(brk.y/.115))*surfDetail;
      breakIntensity = brk.z*surfDetail;

      if (beach < 7.6) {
        float eps = 0.16;
        float h1 = breakerLift(p0 + shoreward * eps, max(0.0, beach - eps), time, seaState, gust, tide);
        float h2 = breakerLift(p0 - shoreward * eps, beach + eps, time, seaState, gust, tide);
        float shoreSlope = clamp((h1 - h2) / (2.0 * eps), -1.35, 1.35);
        slope = slope + shoreward * shoreSlope*surfDetail;
      }
    }

    world = p.xyz;
    vBreak = breakIntensity;
    vWaveCrest = mix(0.5, waveCrest, shoreCalm * waveDetail);
    vBreakFoam = breakFoam * shoreCalm * waveDetail;
    vBeachDist = beach;
    vShorePhase = shorePhase-clockPhase;
    vWaveSlope = slope;
    vShoreDir = shoreward;
    gl_Position = projectionMatrix * viewMatrix * p;
    waterClip = gl_Position.xyw;
  }
`;

export const oceanFragment = `
  uniform float surfScale;
  ${waterline}
  varying vec3 waterClip;
  varying float vBreak;
  varying float vWaveH;
  varying float vWaveCrest;
  varying float vBreakFoam;
  varying float vBeachDist;
  varying float vShorePhase;
  varying vec2 vWaveSlope;
  varying vec2 vShoreDir;
  ${surf}
  uniform sampler2D oceanAtlas;
  uniform sampler2D bathymetry;
  uniform sampler2D islandBathymetry;
  uniform sampler2D mirrorMap;
  uniform mat4 mirrorVP;
  uniform float mirrorStrength, mirrorLevel;
  uniform float diveDepth;
  uniform float surfaceVisibility;
  uniform float surfaceCoverage;
  ${surfaceOpticsGLSL}
  ${waterColumn}
  uniform float immersed;
  uniform sampler2D coastDepth;
  uniform sampler2D coastDistance;
  uniform vec4 coastBounds;
  uniform vec2 coastRange;
  uniform vec3 practiceLure;
  uniform vec2 schoolCenter;
  uniform vec4 wadePose;
  uniform vec4 uMgRoots[20];
  uniform float uMgSurge;
  uniform vec2 uMgFlowDir;
  uniform vec4 uRiverCutA;
  uniform float uRiverCutR;
  uniform float motor, tide, tideFlow;
  varying vec3 world;
  ${atmosphereGLSL}
  ${waveGLSL}
  ${wakeGLSL}
  ${boatWakeGLSL}
  ${boatWaterlineGLSL}

  float depthAt(vec2 uv) {
    vec2 size = vec2(textureSize(coastDepth, 0));
    vec2 coordinates = uv * size - 0.5;
    vec2 cell = (floor(coordinates) + 0.5) / size;
    vec2 f = fract(coordinates);
    vec2 texel = 1.0 / size;
    float a = mix(texture2D(coastDepth, cell).r, texture2D(coastDepth, cell + vec2(texel.x, 0.0)).r, f.x);
    float b = mix(texture2D(coastDepth, cell + vec2(0.0, texel.y)).r, texture2D(coastDepth, cell + texel).r, f.x);
    float ground = coastRange.x - mix(a, b, f.y) * coastRange.y;
    return world.y - ground;
  }

  // A grazing sightline can enter just above sand and end above a much
  // deeper shelf. Probe ahead on the same ray, using the existing maps.
  float opticalDepthHint(vec2 q,float fallback) {
    vec2 uv=(q+260.)/520.;
    if(min(uv.x,uv.y)>0. && max(uv.x,uv.y)<1.)
      return max(.0,texture2D(bathymetry,uv).r*36.+tide);
    uv=vec2(q.x-1120.,q.y+480.)/vec2(768.,1088.);
    if(min(uv.x,uv.y)>0. && max(uv.x,uv.y)<1.)
      return max(.15,texture2D(islandBathymetry,uv).r*24.+tide);
    return fallback;
  }

  vec3 rainRipples(vec2 p) {
    vec2 g = p * 2.1;
    vec2 id = floor(g);
    vec2 seed = vec2(hash21(id), hash21(id + 15.28));
    vec2 local = fract(g) - vec2(0.19) - seed * 0.62;
    float age = fract(time * (1.45 + seed.y * 0.5) + seed.x * 39.0);
    float radius = age * (0.18 + .09*seed.x);
    float d = length(local);
    float ring = (1.0 - smoothstep(0.012, 0.058, abs(d - radius)))
      * (1.0 - age) * smoothstep(0.02, 0.20, age) * step(0.22, seed.y);
    float wave = sin((d - radius) * 52.0) * exp(-abs(d - radius) * 28.0) * (1.0 - age) * smoothstep(0.02, 0.16, age) * step(0.22, seed.y);
    vec2 dir = local / max(0.004, d);
    return vec3(dir * wave, ring);
  }

  // Advect independent, rotated bands of continuous noise. The large
  // Gerstner slopes still carry the swell and the silhouette.
  vec3 oceanWavelets(vec2 pos,float t,float state,float pixelScale){
    vec2 p=pos+waveOffset;
    mat2 spin=mat2(.6,.8,-.8,.6);
    vec2 drift=vec2(-.037,.016)*t;
    vec2 swell=texture2D(oceanAtlas,p*.042-drift).ar-.5;
    vec2 q=p+1.15*swell;
    vec2 mid=texture2D(oceanAtlas,spin*q*.127-drift.yx*1.6).ar-.5;
    vec2 fine=texture2D(oceanAtlas,spin*spin*q*.34-drift*1.85+mid*.09).ar-.5;
    vec2 grain=texture2D(oceanAtlas,spin*p*.83+drift.yx*2.3).ar-.5;
    vec2 slope=swell*.30 + spin*mid*.23;
    slope+=fine*.17*(1.-smoothstep(.025,.17,pixelScale));
    slope+=spin*grain*.093*(1.-smoothstep(.008,.06,pixelScale));
    return vec3(slope*(.48+state*.85+.12*gust),clamp(.5+swell.x+.45*mid.y,0.,1.));
  }

  void main() {
    if (insideHull(world)) discard;
    if (uRiverCutR > 0.1) {
      vec2 rcA = uRiverCutA.xy;
      vec2 rcB = uRiverCutA.zw;
      vec2 rcAB = rcB - rcA;
      float rcLen2 = max(1e-4, dot(rcAB, rcAB));
      float rcT = clamp(dot(world.xz - rcA, rcAB) / rcLen2, 0.0, 1.0);
      vec2 rcClose = rcA + rcAB * rcT;
      float rcDist = length(world.xz - rcClose);
      // Strictly discard ocean inside the river channel so ONLY the river surface exists there!
      float rcHalf = uRiverCutR * (1.0 - smoothstep(0.74, 0.90, rcT) * 0.16);
      if (rcT > 0.0 && rcT < 0.87 && rcDist < rcHalf) discard;
    }
    vec2 p = world.xz;
    vec3 ray = world - cameraPosition;
    float range = length(ray);
    vec3 view = -ray / max(0.0001, range);
    float absViewY = max(0.06, abs(view.y));
    float pixelScale = max(0.0005, (range / absViewY) * 0.00145);

    // 3D Gerstner + coastal breaker slope from vertex shader
    vec2 slope = vWaveSlope;
    float waveH = vWaveH;
    vec3 rainImpact = vec3(0.0);
    float wadeFoam = 0.0;

    if (wadePose.w > 0.01 && range < 24.0) {
      vec2 wOff = p - wadePose.xy;
      float wDist = length(wOff);
      if (wDist < 1.45) {
        float wRipple = sin(wDist * 22.0 - time * 9.5 + wadePose.z) * exp(-wDist * 3.0) * wadePose.w;
        slope += wOff / max(0.06, wDist) * wRipple * 0.09;
        wadeFoam = max(0.0, wRipple) * exp(-wDist * 4.2) * 0.42;
      }
    }

    if (rain > 0.08 && range < 20.0) {
      float falloff = rain * (1.0 - smoothstep(7.0, 20.0, range));
      rainImpact = rainRipples(p);
      slope += rainImpact.xy * 0.11 * falloff;
    }

    // Analytical dispersive ocean wavelets (zero carpet tiling, zero walking shimmer)
    vec3 wavelets = oceanWavelets(p, time, seaState, pixelScale);
    float grazingDamp = mix(0.62, 1.0, smoothstep(0.04, 0.30, absViewY));
    slope += wavelets.xy * grazingDamp * (1. + .22*(1.-smoothstep(28.,105.,range)));
    float microCrest = wavelets.z;

    vec2 windDir = vec2(-0.934, 0.357);
    vec2 windOrtho = vec2(-windDir.y, windDir.x);

    // Organic foam & current atlas samples (R=dense foam, G=lacy Voronoi web, B=micro bubbles, A=organic flow)
    vec2 foamDriftA = windDir * (time * 0.024 + cloudDrift * 0.0022);
    vec2 foamDriftB = windDir * (time * 0.038) - windOrtho * (time * 0.015);
    vec4 atlasA = texture2D(oceanAtlas, p * 0.085 + foamDriftA - wavelets.xy * 0.035);
    vec4 atlasB = texture2D(oceanAtlas, mat2(0.79, -0.61, 0.61, 0.79) * p * 0.21 + foamDriftB);
    float currentField = texture2D(oceanAtlas, p * 0.013 + vec2(0.17, 0.31)).a;

    // Curvilinear boat propeller wash & Kelvin V-wake
    float boatWakeFoam = 0.0;
    float boatWakeThick = 0.0;
    float boatWakeBubble = 0.0;
    if (range < 92.0 && boatWakeBounds.w > 0.005) {
      float wDist, wSignedLat, wAge, wStrength, wArc, wSpeed;
      vec2 wFwd, wSide;
      if (findBoatWake(p, time, wDist, wSignedLat, wAge, wStrength, wArc, wSpeed, wFwd, wSide)) {
        float wS = max(0.0, boatTravel - wArc);
        float wAhead = dot(p - boatTrail[0].xy, boatTrailMeta[0].xy);
        float sternMask = 1.0 - smoothstep(-0.08, 0.28, wAhead) * (1.0 - smoothstep(0.15, 0.75, wS));
        if (sternMask > 0.001) {
          float wFade = (1.0 - smoothstep(4.8, 8.8, wAge)) * exp(-wAge * 0.15) * sternMask;
          float wAmp = wStrength * wFade;
          float arcWrap = mod(wArc, 32.0);
          float sideSign = wSignedLat >= 0.0 ? 1.0 : -1.0;

          float coreW = 0.22 + 0.13 * sqrt(wS) + 0.27 * wAge;
          float coreNorm = wDist / max(coreW, 0.15);
          float coreEnv = exp(-coreNorm * coreNorm * 1.40);
          float swirlScale = 1.0 + wAge * 0.15;
          float flowScroll = time * (1.35 + 1.95 * wStrength) * exp(-wAge * 0.28);

          vec2 uvJet1 = vec2(wSignedLat / swirlScale * 0.85, (arcWrap + flowScroll) * 0.24);
          vec2 uvJet2 = vec2(wSignedLat / swirlScale * 1.95 + 0.37, (arcWrap - time * 0.42) * 0.54);
          vec4 jA = texture2D(oceanAtlas, uvJet1);
          vec4 jB = texture2D(oceanAtlas, uvJet2);

          // Analytical + organic swirling propeller boil normals (no dependency on normal-map channels)
          float swirlAng1 = wSignedLat * 6.8 / swirlScale + arcWrap * 1.9 + jA.a * 5.2 - time * 2.6;
          float swirlAng2 = wSignedLat * 11.4 / swirlScale - arcWrap * 3.1 + jB.a * 4.8 + time * 1.8;
          vec2 turb = vec2(
            sin(swirlAng1) * 0.56 + cos(swirlAng2) * 0.34,
            cos(swirlAng1) * 0.52 - sin(swirlAng2) * 0.32
          );
          vec4 jFoam = texture2D(oceanAtlas, uvJet1 * 1.15 + turb * 0.16 - vec2(0.0, time * 0.08));

          float boilGain = (0.50 + 0.72 * exp(-wAge * 0.45)) * coreEnv * wAmp;
          float vortexRipple = sin(wSignedLat * 7.8 / swirlScale + turb.x * 2.8) * 0.10 * boilGain;
          slope += (wSide * (turb.x * 1.15 * boilGain + vortexRipple) + wFwd * (turb.y * 1.15 * boilGain));

          float freshBoil = exp(-wAge * 0.80);
          // Fresh wake is thick aerated boil (R); aging wake opens into lingering reticulated foam web (G)
          float boilDense = jA.r * 0.50 + jFoam.r * 0.32 + jB.b * 0.28;
          float agingLace = jFoam.g * 0.58 + jA.g * 0.32 + jB.b * 0.20;
          float wakePattern = mix(agingLace, boilDense, freshBoil);
          float propLace = smoothstep(0.24 - freshBoil * 0.14, 0.72 - freshBoil * 0.12, wakePattern);
          float streak = 0.78 + 0.22 * sin(wSignedLat * 9.0 / swirlScale + turb.x * 3.6);
          float propFoam = coreEnv * wAmp * (freshBoil * 0.55 + propLace * streak * (0.80 + 0.42 * freshBoil));
          boatWakeBubble = coreEnv * wAmp * (0.38 + 0.62 * exp(-wAge * 0.45)) * 0.72;

          // Kelvin divergent V-wake crests & angled echelon feather wavelets
          float spreadRate = 0.95 + 1.35 * smoothstep(0.0, 1.0, wSpeed / 7.2);
          float armCenter = 0.58 + spreadRate * wAge;
          float dArm = wDist - armCenter;
          float armW = 0.82 + wAge * 0.38;
          float uArm = (dArm - 0.30) / armW;
          float armEnv = exp(-uArm * uArm * 1.35) * smoothstep(-1.15, -0.05, dArm) * smoothstep(0.04, 0.24, wAge + wS * 0.08);
          float ridgeSlope = armEnv * (-0.56 * sin(dArm * 3.8) - 0.30 * sin(dArm * 6.4)) * 0.26 * wAmp;

          float featherPhase = dArm * 5.4 + arcWrap * 1.35;
          float featherEnv = exp(-uArm * uArm * 1.75) * smoothstep(-0.90, 0.0, dArm) * smoothstep(0.05, 0.28, wAge);
          float featherSlope = -sin(featherPhase) * featherEnv * wAmp * 0.24;
          slope += wSide * (sideSign * (ridgeSlope + featherSlope * 0.82)) + wFwd * (featherSlope * 0.42);

          float inV = (1.0 - smoothstep(armCenter * 0.52, armCenter + 0.35, wDist)) * smoothstep(0.25, 0.85, wS);
          slope += wFwd * (sin(arcWrap * 1.95 - time * 3.4) * 0.085 * inV * wAmp * exp(-wAge * 0.28));

          float crestBand = exp(-dArm * dArm * 2.9) * smoothstep(0.05, 0.30, wAge) * (1.0 - smoothstep(3.8, 7.6, wAge));
          float featherMask = 0.52 + 0.48 * cos(featherPhase);
          float armLace = smoothstep(0.24, 0.68, jFoam.g * 0.55 + jA.r * 0.30 + jB.b * 0.25);
          float armFoam = crestBand * featherMask * armLace * wStrength * exp(-wAge * 0.14) * 0.88;

          boatWakeFoam = propFoam + armFoam;
          boatWakeThick = clamp(boatWakeFoam * 0.90, 0.0, 1.0);
        }
      }
    }

    vec3 hullPoint = vec3(0.0);
    bool nearHull = range < 16.0 && distance(p, boatCenter) < 2.8;
    if (nearHull) {
      hullPoint = (worldToHull * vec4(world, 1.0)).xyz;
      if (motor > 0.04) {
        float rim = abs(hullPoint.x) - hullWidth(hullPoint);
        float bowZone = smoothstep(-1.95, -1.25, hullPoint.z) * (1.0 - smoothstep(0.85, 1.85, hullPoint.z));
        float bowU = (rim - 0.18) / 0.34;
        float bowWave = exp(-bowU * bowU) * smoothstep(-0.02, 0.12, rim) * bowZone;
        vec2 fwd0 = normalize(boatTrailMeta[0].xy + vec2(1e-5, 0.0));
        vec2 side0 = vec2(-fwd0.y, fwd0.x) * (hullPoint.x >= 0.0 ? 1.0 : -1.0);
        slope += (side0 * 0.36 - fwd0 * 0.16) * bowWave * motor * (0.75 + 0.45 * atlasB.a);
      }
    }

    vec2 shoreUV = vec2(p.x - coastBounds.x, coastBounds.y - p.y) / coastBounds.zw;
    float shoreDistance = 8.0;
    float coast = 0.0;
    float depth = 20.0;
    vec2 shoreDir = vShoreDir / max(.42,length(vShoreDir));
    if (min(shoreUV.x, shoreUV.y) > 0.0 && max(shoreUV.x, shoreUV.y) < 1.0) {
      shoreDistance = texture2D(coastDistance, shoreUV).r * 8.0;
      coast = 1.0 - smoothstep(1.6, 4.8, shoreDistance);
      if (shoreDistance < 5.8 || (coastBounds.x > 900.0 && range < 55.0)) {
        depth = depthAt(shoreUV);
        if (depth < -0.004) discard;
        depth = max(0.0, depth);
        if (coastBounds.x > 900.0) {
          float offshoreFade = smoothstep(5.8, 8.0, shoreDistance) * smoothstep(32.0, 55.0, range);
          depth = mix(depth, 20.0, offshoreFade);
        }
      }
    }

    float aerial=smoothstep(4.,22.,cameraPosition.y-mirrorLevel);
    slope*=1.-.58*aerial*(1.-smoothstep(4.,9.,shoreDistance));
    vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

    vec3 above = vec3(0.0);
    float foam = 0.0;
    float oceanAlpha = 1.0;
    float undersideAlpha = 1.0;
    float clearWindow = 0.0;
    if (immersed < 1.0) {
      vec3 reflectionRay = reflect(-view, normal);
      // Prevent steep foreground wave faces from sampling below the horizon
      vec3 skyReflDir = normalize(vec3(reflectionRay.x, max(0.015, reflectionRay.y), reflectionRay.z));
      vec3 reflection = skyGradient(skyReflDir);

      // Enhance warm twilight / sunset sheen on undulating waves (Ref 02 & Ref 03)
      if (twilight > 0.02 && rain < 0.85) {
        float sunDirAlign = max(0.0, dot(normalize(vec2(skyReflDir.x, skyReflDir.z) + vec2(1e-5)), normalize(vec2(sun.x, sun.z) + vec2(1e-5))));
        float horizonGlow = exp(-skyReflDir.y * 5.2) * (0.28 + 0.72 * pow(max(0.0001, sunDirAlign), 2.5));
        reflection += vec3(0.68, 0.34, 0.16) * horizonGlow * twilight * (1.0 - rain * 0.82) * 0.55;
      }

      if (cover > 0.08 && range < 420.0) {
        float reflectedCloud = projectedCloud(world, skyReflDir);
        vec3 cloudReflectCol = mix(vec3(0.88, 0.93, 0.97), vec3(0.14, 0.20, 0.27), smoothstep(0.12, 0.95, rain));
        cloudReflectCol = mix(cloudReflectCol, vec3(1.06, 0.56, 0.30), twilight * (1.0 - rain * 0.85));
        float cloudContrast = 0.72 + 0.28 * microCrest;
        reflection = mix(
          reflection,
          cloudReflectCol * cloudContrast * (0.14 + 0.86 * max(daylight, twilight * 0.58)),
          reflectedCloud * 0.76 * smoothstep(0.01, 0.24, skyReflDir.y)
        );
      }

      if (flash > 0.007) {
        float lateral = dot(reflectionRay.xz, vec2(-sin(bearing), cos(bearing)));
        reflection += vec3(0.56, 0.76, 1.0) * strikeGlow(reflectionRay) * exp(-abs(lateral) * 44.0) * 5.0;
      }

      float angle = clamp(abs(dot(normal, view)), 0.0, 0.9999);
      // Local wave Fresnel + a stable grazing-angle reflection envelope.
      // Individual wave normals cannot punch transparent holes in the horizon.
      float fresnel = 0.02 + 0.94 * pow(max(0.0001, 1.0 - angle), 5.0);
      float lookY=max(0.,view.y);
      fresnel=max(fresnel,.02+.90*(1.-smoothstep(.055,.64,lookY)));

      // Bathymetry + Beer-Lambert depth color model matching all reference moods:
      // Ref 04 (turquoise shallow reef) -> Ref 05 (Angra emerald-teal coast) -> Ref 01/03 (deep Atlantic sapphire)
      float tideClarity = 1.0 + clamp(tide * 0.65, -0.15, 0.18);
      vec2 bathUV = (p + 260.0) / 520.0;
      float seaDepth = min(bathUV.x, bathUV.y) > 0.0 && max(bathUV.x, bathUV.y) < 1.0
        ? texture2D(bathymetry, bathUV).r * 36.0 + tide
        : 24.0;
      vec2 islandUV = vec2(p.x - 1120.0, p.y + 480.0) / vec2(768.0, 1088.0);
      bool inIslandShelf = min(islandUV.x, islandUV.y) > 0.0 && max(islandUV.x, islandUV.y) < 1.0;
      float islandShoreDist = 130.0;
      float islandSand = 0.0;
      float islandShallow = 0.0;
      float islandEmerald = 0.0;
      if (inIslandShelf) {
        vec3 ic = texture2D(islandBathymetry, islandUV).rgb;
        float iDepth = ic.r * 24.0;
        islandShoreDist = ic.g * 130.0;
        islandSand = ic.b;
        float edgeFade = smoothstep(0.0, 0.05, min(min(islandUV.x, 1.0 - islandUV.x), min(islandUV.y, 1.0 - islandUV.y)));
        float iWaterDepth = mix(24.0, max(0.20, min(iDepth + 0.15, 0.22 + islandShoreDist * 0.14)), edgeFade);
        seaDepth = min(seaDepth, iWaterDepth);
        islandShallow = edgeFade * (1.0 - smoothstep(0.04, 0.42, ic.g));
        islandEmerald = edgeFade * (1.0 - smoothstep(0.28, 0.90, ic.g));
      }
      float waterDepth = min(depth, max(0.15, seaDepth));

      // Use the stable eye angle and the whole estimated sightline through
      // the sea. Probe only pixels that can actually show streamed scenery.
      if(surfaceVisibility>.015 && surfaceCoverage>.3 && lookY>.12 && range<16. && waterDepth<9.){
        float reach=clamp(max(.5,waterDepth)/max(.25,lookY),.7,10.);
        float ahead=opticalDepthHint(p-view.xz*reach,waterDepth);
        // Ignore a shallower land sample; it must not reopen a deep ray.
        float estimatedDepth=max(waterDepth,mix(waterDepth,ahead,(1.-lookY)*.72));
        clearWindow=coastClearWindow(estimatedDepth,lookY,range,surfaceCoverage,surfaceVisibility,opticalDensity,rain,seaState);
      }

      // Beer-Lambert wavelength attenuation (red dies quickly, green lasts mid-depth, blue deepest)
      vec3 transmit = exp(-waterDepth * vec3(0.36, 0.095, 0.062) / tideClarity);
      float shallowTurquoise = 1.0 - smoothstep(0.25, 5.8 * tideClarity, waterDepth);
      float midCoastal = max(
        (1.0 - smoothstep(1.6, 7.6, shoreDistance)) * coast,
        1.0 - smoothstep(4.2, 16.5, waterDepth)
      );

      vec3 deepAtlantic = mix(vec3(0.004, 0.044, 0.125), vec3(0.010, 0.102, 0.195), currentField * 0.65 + 0.18);
      vec3 coastalEmerald = mix(vec3(0.010, 0.23, 0.27), vec3(0.024, 0.37, 0.35), currentField * 0.60 + 0.22);
      vec3 reefTurquoise = mix(vec3(0.025, 0.34, 0.32), vec3(0.080, 0.52, 0.46), clamp(transmit.g * 0.72 + 0.20, 0.0, 1.0));

      vec3 waterBodyCol = mix(deepAtlantic, coastalEmerald, clamp(midCoastal * 0.85 + currentField * 0.18 * (1.0 - rain * 0.6), 0.0, 1.0));
      // Stormy / rough seas deepen into Atlantic steel-blue (Ref 01); twilight into rich navy-indigo (Ref 02)
      float roughDarken = clamp(rain * 0.62 + smoothstep(0.55, 1.0, seaState) * 0.42, 0.0, 0.82);
      waterBodyCol = mix(waterBodyCol, vec3(0.007, 0.052, 0.108), roughDarken);
      waterBodyCol = mix(waterBodyCol, vec3(0.003, 0.014, 0.042), twilight * 0.52 * (1.0 - shallowTurquoise * 0.7));

      vec3 pigment = mix(waterBodyCol, reefTurquoise, shallowTurquoise * 0.92 * (1.0 - rain * 0.36));

      // Single-surface dark tannin/brackish mangrove estuary water (zero overlapping planes or z-fighting!)
      // Oriented cleanly along the Ilha Velha mangrove bay (u=34..136, v=152..230 -> world x~1340..1410, z~-320..-220)
      vec2 mgDelta = p - vec2(1372.0, -270.0);
      vec2 mgLocal = vec2(mgDelta.x * 0.78 - mgDelta.y * 0.62, mgDelta.x * 0.62 + mgDelta.y * 0.78);
      float mgEll = length(vec2(mgLocal.x / 52.0, mgLocal.y / 38.0));
      // Add organic shoreline edge break so the estuary blends naturally into Angra's emerald sea
      float mgBreak = (atlasA.a - 0.5) * 0.24 + (currentField - 0.5) * 0.16;
      float mangroveWater = (1.0 - smoothstep(0.45, 1.18, mgEll + mgBreak));
      // Only tint shallow-to-mid bay water near the mangrove mouth (never deep offshore Atlantic!)
      mangroveWater *= (1.0 - smoothstep(4.5, 12.0, waterDepth));
      float mgRootFoam = 0.0;
      if (mangroveWater > 0.001) {
        // Mirror-calm sheltered estuary surface: damp waves so lush green-gold canopy reflections pop (ref 06!)
        float mgGustMask = smoothstep(0.32, 0.80, texture2D(oceanAtlas, p * 0.024 - windDir * time * (0.14 + gust * 0.22)).a);
        float mgGustRip = mgGustMask * (0.10 + gust * 0.52) * mangroveWater;
        slope *= mix(1.0, 0.20 + mgGustRip * 0.45, mangroveWater);
        // Wind-driven capillary ripples sweeping across the mirror surface during gusts
        if (mgGustRip > 0.02 && range < 130.0) {
          vec2 mgChop = texture2D(oceanAtlas, p * 0.42 - windDir * time * (0.55 + gust * 0.9)).ar - 0.5;
          slope += mgChop * 0.14 * mgGustRip * (1.0 - smoothstep(65.0, 130.0, range));
        }
        // Crisp rain-drop impact rings sparkling across the sheltered mangrove mirror
        if (rain > 0.05 && range < 34.0) {
          float mgRainFade = rain * (1.0 - smoothstep(14.0, 34.0, range)) * mangroveWater;
          vec3 mgDrop = rainRipples(p * 1.18 + vec2(3.7, -5.1));
          slope += mgDrop.xy * 0.22 * mgRainFade;
          mgRootFoam = max(mgRootFoam, mgDrop.z * mgRainFade * 0.36);
        }
        normal = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 tanninDeep = vec3(0.014, 0.042, 0.018);
        vec3 tanninShallow = vec3(0.044, 0.068, 0.026);
        vec3 mgCol = mix(tanninDeep, tanninShallow, clamp(shallowTurquoise * 0.85, 0.0, 1.0));
        // Subtle rain silt darkening inside the mangrove itself
        mgCol = mix(mgCol, vec3(0.068, 0.056, 0.026), clamp(uMgSurge * 0.65 + rain * 0.25, 0.0, 0.78));
        // Subtle canopy dappled shade painted straight on shallow estuary water (zero shadow-map cost!)
        float mgDapple = smoothstep(0.32, 0.78, atlasA.a * 0.62 + currentField * 0.38);
        mgCol *= mix(0.62, 1.12, mgDapple);
        pigment = mix(pigment, mgCol, mangroveWater * 0.94);
        float mgFres = mix(0.42, 0.58, twilight * (1.0 - rain * 0.6));
        fresnel = mix(fresnel, max(fresnel, mgFres), mangroveWater * 0.80);
        clearWindow *= (1.0 - mangroveWater * 0.90);
        // Reactive tide/river-outflow ripples & soft downstream foam wakes flowing with uMgFlowDir!
        // Early-out outside mangrove mask: ZERO loop cost across the open ocean!
        if (mangroveWater > 0.005 && range < 95.0) {
          vec2 mgFlow = normalize(uMgFlowDir + vec2(1e-5));
          vec2 mgPerp = vec2(-mgFlow.y, mgFlow.x);
          // Sample organic water streaks ADVECTED strictly downstream along mgFlow (zero static spiderwebs!)
          vec2 mgUV = p * 0.28 - mgFlow * (time * (0.34 + uMgSurge * 0.28));
          vec2 mgUV2 = p * 0.56 - mgFlow * (time * (0.52 + uMgSurge * 0.36));
          float softFoamA = texture2D(oceanAtlas, mgUV).r;
          float softFoamB = texture2D(oceanAtlas, mgUV2).a;
          float organicFoam = smoothstep(0.30, 0.78, softFoamA * 0.62 + softFoamB * 0.48);
          for (int i = 0; i < 20; i++) {
            if (uMgRoots[i].w < 0.5) continue;
            vec2 toR = p - uMgRoots[i].xy;
            float r = uMgRoots[i].z;
            float maxD = r * 2.6;
            if (abs(toR.x) > maxD || abs(toR.y) > maxD) continue;
            float d = length(toR);
            if (d > maxD) continue;
            float along = dot(toR, mgFlow) / max(0.1, r);
            float across = abs(dot(toR, mgPerp)) / max(0.1, r);
            float dr = d / max(0.1, r);
            float rip = sin(along * 8.5 - time * 3.2) * exp(-max(0.0, d - r * 0.35) * 1.15) * smoothstep(-0.35, 0.35, along);
            slope += mgFlow * rip * 0.11 * mangroveWater;
            // Upstream impact crescent (water hitting trunk) + gentle feathery wake trailing DOWNSTREAM
            float frontHit = smoothstep(0.18, -0.58, along) * (1.0 - smoothstep(0.04, 0.38, abs(dr - 0.72))) * organicFoam;
            float wakeSpread = 0.28 + max(0.0, along) * 0.22;
            float trail = smoothstep(-0.05, 0.42, along) * (1.0 - smoothstep(0.42, 2.35, along))
              * exp(-pow(abs(across - wakeSpread) / 0.26, 2.0)) * organicFoam;
            float leeSoft = smoothstep(0.12, 0.65, along) * (1.0 - smoothstep(0.65, 1.85, along))
              * exp(-across * across * 3.4) * softFoamB * 0.45;
            mgRootFoam = max(mgRootFoam, (frontHit * 0.44 + trail * 0.48 + leeSoft) * mangroveWater * (0.85 + uMgSurge * 0.35));
          }
        }
      }

      // Muddy freshwater outflow plume spreading from the mangrove mouth into the turquoise bay during rain/flood!
      float plumeAmt = clamp(uMgSurge * 0.95 + rain * 0.35, 0.0, 1.0);
      if (plumeAmt > 0.02 && waterDepth < 18.0) {
        vec2 mgOut = normalize(uMgFlowDir + vec2(1e-5));
        vec2 mgSide = vec2(-mgOut.y, mgOut.x);
        vec2 plOrigin = vec2(1366.0, -278.0);
        vec2 plRel = p - plOrigin;
        float plAlong = dot(plRel, mgOut);
        float plAcross = dot(plRel, mgSide);
        float plReach = 34.0 + plumeAmt * 78.0;
        float plWidth = 24.0 + max(0.0, plAlong) * 0.52 + plumeAmt * 22.0;
        float plSwirl = (atlasA.a - 0.5) * 0.42 + (atlasB.g - 0.5) * 0.26;
        float plDist = length(vec2(plAcross / plWidth, (plAlong - plReach * 0.42) / (plReach * 0.58))) + plSwirl * 0.45;
        float plMask = (1.0 - smoothstep(0.32, 1.06, plDist)) * smoothstep(-16.0, 18.0, plAlong);
        plMask *= (1.0 - smoothstep(10.0, 18.0, waterDepth)) * plumeAmt;
        if (plMask > 0.001) {
          vec3 siltDeep = vec3(0.095, 0.072, 0.030);
          vec3 siltEdge = vec3(0.165, 0.128, 0.056);
          vec3 siltCol = mix(siltEdge, siltDeep, smoothstep(0.18, 0.85, plMask));
          pigment = mix(pigment, siltCol, plMask * 0.78);
          clearWindow *= (1.0 - plMask * 0.84);
          // Delicate mixing foam ribbon along the leading freshwater/saltwater convergence front
          float frontRibbon = smoothstep(0.76, 0.92, plDist) * (1.0 - smoothstep(0.92, 1.05, plDist));
          mgRootFoam = max(mgRootFoam, frontRibbon * plumeAmt * 0.26 * smoothstep(0.35, 0.78, atlasB.g));
        }
      }

      if (boatWakeBubble > 0.001) {
        pigment = mix(pigment, vec3(0.14, 0.48, 0.46), boatWakeBubble * 0.64);
      }

      // Strong trough depth shadowing vs sunlit upper wave slopes (gives 3D Sea of Thieves sculptural depth)
      float combinedCrest = clamp(vWaveCrest * 0.64 + microCrest * 0.36, 0.0, 1.0);
      float troughAO = mix(0.58, 1.12, smoothstep(0.16, 0.86, combinedCrest));
      float sunDiffuse = 0.78 + 0.22 * clamp(normal.y, 0.0, 1.0) + 0.22 * max(0.0, dot(normal, sun)) * daylight;
      pigment *= troughAO * sunDiffuse * (0.24 + 0.76 * daylight) * (1.0 - rain * 0.28);

      float shade = (daylight > 0.02 && cover > 0.08 && sun.y > 0.02 && range < 280.0)
        ? daylight * smoothstep(0.03, 0.23, sun.y) * projectedCloud(world, sun)
        : 0.0;
      pigment *= 1.0 - 0.30 * shade;

      // Coastal breaking wave wall emerald-turquoise translucency (Ref 06 / Sea of Thieves)
      if (vBreak > 0.015) {
        float faceTowardBeach = clamp(dot(normal.xz, -shoreDir) * 0.5 + 0.5, 0.0, 1.0);
        float wallGlow = vBreak * smoothstep(0.18, 0.82, faceTowardBeach);
        vec3 curlGlow = vec3(0.020, 0.54, 0.48) * (0.38 + 0.92 * daylight) * (1.0 - rain * 0.44);
        pigment = mix(pigment, curlGlow, wallGlow * 0.76);
        pigment += vec3(0.038, 0.58, 0.50) * wallGlow * (0.18 + 0.82 * daylight) * (1.0 - rain * 0.55) * 0.65;
      }

      // Real-time 60fps SeaMirror reflections (islands, chapel, pier, trees, boat)
      if (mirrorStrength > 0.0 && range < 130.0) {
        vec4 clip = mirrorVP * vec4(p.x, mirrorLevel, p.y, 1.0);
        vec2 coords = 0.5 + 0.5 * clip.xy / max(0.001, clip.w) + normal.xz * vec2(0.055, 0.135)*(1.-.88*aerial);
        vec2 edge = min(coords, 1.0 - coords);
        float fade = smoothstep(0.0, 0.05, min(edge.x, edge.y)) * mirrorStrength * (1.-.85*aerial) * (1.0 - smoothstep(90.0, 130.0, range));
        vec4 image = texture2D(mirrorMap, coords);
        reflection = reflection * (1.0 - image.a * fade) + image.rgb * fade;
        fresnel += 0.15 * fade * image.a * (1.0 - fresnel);
      }

      // Normal alpha blending already accounts for the transmitted fraction.
      // Normalise the reflected energy by opacity rather than attenuating it
      // twice: a clear near-vertical view still has a visible water surface.
      oceanAlpha=1.-clearWindow*(1.-fresnel)*.94;
      above = mix(pigment, reflection, clamp(fresnel/max(.001,oceanAlpha),0.,1.));
      if (islandEmerald > 0.001 && range > 75.0) {
        float farVis = smoothstep(75.0, 220.0, range) * (1.0 - mangroveWater * 0.92);
        vec3 emeraldCol = mix(deepAtlantic * 1.15, vec3(0.014, 0.42, 0.44), islandEmerald);
        vec3 aquaShallow = vec3(0.055, 0.78, 0.68) * (0.92 + 0.24 * islandSand);
        vec3 haloCol = mix(emeraldCol, aquaShallow, clamp(islandShallow * 1.18, 0.0, 1.0));
        vec3 litHalo = haloCol * (0.28 + 0.92 * daylight) * (1.0 - rain * 0.55);
        above = mix(above, litHalo, farVis * islandEmerald * (0.56 + 0.36 * islandShallow));
      }

      // Signature Sea-of-Thieves / Ref 06 Wave-Crest Subsurface Scattering (SSS)
      float daySpecular = (1.0 - shade * 0.76) * (1.0 - rain * 0.86) * smoothstep(-0.03, 0.26, sun.y);
      float sssCrest = smoothstep(0.50, 0.94, combinedCrest)
        * smoothstep(0.005, 0.24, max(0.0, waveH) + vBreak * 0.22 + microCrest * (0.04 + 0.08 * seaState));
      float backlit = pow(max(0.0001, dot(view, normalize(-sun + normal * 0.42))), 3.0);
      float sssAlign = 0.26 + 0.74 * backlit;
      vec3 sssCol = mix(
        vec3(0.016, 0.46, 0.44),
        vec3(0.042, 0.72, 0.62),
        clamp(shallowTurquoise * 0.65 + (1.0 - seaState) * 0.35, 0.0, 1.0)
      );
      above += sssCol * sssCrest * sssAlign * (0.28 + 0.88 * daySpecular) * (0.30 + 0.70 * daylight) * (1.0 - rain * 0.45) * (1.0 - fresnel * 0.74);

      // Anti-aliased microfacet Blinn-Phong sun & moon glitter (zero pixel buzzing when walking!)
      vec3 halfVec = normalize(sun + view);
      float ndh = max(0.0, dot(normal, halfVec));
      float aaBroaden = clamp(pixelScale * 2.2, 0.0, 0.85);
      float expTight = mix(460.0, 48.0, clamp(seaState * 0.45 + aaBroaden, 0.0, 1.0));
      float expBroad = mix(42.0, 14.0, clamp(seaState * 0.5 + aaBroaden * 0.6, 0.0, 1.0));
      vec3 sunCol = mix(vec3(1.0, 0.95, 0.80), vec3(1.0, 0.52, 0.24), twilight * 0.72);
      float energyNorm = mix(1.0, 0.38, aaBroaden);
      above += sunCol * (
        0.16 * pow(max(0.0001, ndh), expBroad)
        + 0.95 * pow(max(0.0001, ndh), expTight) * energyNorm
      ) * daySpecular;

      // Subtle cool moonlight shimmer at night
      float nightVis = (1.0 - daylight) * (1.0 - rain * 0.82);
      if (nightVis > 0.05) {
        vec3 moonDir = normalize(vec3(-sun.x, max(0.22, abs(sun.y) + 0.25), -sun.z));
        vec3 moonHalf = normalize(moonDir + view);
        float mNdh = max(0.0, dot(normal, moonHalf));
        above += vec3(0.55, 0.72, 0.92) * (0.12 * pow(max(0.0001, mNdh), 26.0) + 0.35 * pow(max(0.0001, mNdh), mix(180.0, 40.0, aaBroaden))) * nightVis;
      }

      // =========================================================================
      // 100% WAVE-SYNCHRONIZED FOAM SYSTEM (ZERO RANDOM FLOATING FOAM)
      // =========================================================================
      float foamThickness = 0.0;

      // 1. Coastal surf, crashing lip, rolling whitewater bore & swash foam:
      // 100% locked to undisplaced vBeachDist & continuous vShorePhase from oceanVertex!
      float maxBreakDist = surfEnd(p,time,seaState) + max(0.0, -tide) * 2.5;
      if (shoreDistance < 7.99 && range < 135.0) {
        float setPulse = surfSet(time);
        float along = surfAlong(p, time);
        float screenRange=range/surfScale;
        float farSurf=max(smoothstep(8.,16.,length(p-cameraPosition.xz)),smoothstep(12.,36.,screenRange));
        float surfD=mix(vBeachDist,shoreDistance,farSurf);
        float dEff = max(0.0, surfD + tide * 3.0);
        float cShore = mix(0.185, 0.265, seaState);
        // Exact continuous phase interpolated from vertex shader -> 100% locked to 3D breaking wave crest!
        float phase=mix(vShorePhase+time*cShore,breakerPhase(p,shoreDistance,time,seaState,tide),farSurf);
        float cycle=fract(phase+.086*(atlasA.a-.5)+.038*(atlasB.r-.5));

        float peelMod = 0.5 + 0.5 * sin(p.x * 0.25 - p.y * 0.21 + time * 0.22);
        float breakCenter = 0.28 + 0.045 * (peelMod - 0.5);

        float shoalStart = mix(0.48, 1.55, seaState);
        float shoalPeak = surfPeak(p,time,seaState);
        float breakZone = smoothstep(shoalStart * 0.72, shoalPeak * 0.92, dEff)
          * (1.0 - smoothstep(maxBreakDist * 0.50, maxBreakDist * 0.96, dEff));

        // A. Thick, boiling crashing lip right along the peeling wave crest
        float lipWindow = smoothstep(breakCenter - 0.07, breakCenter + 0.015, cycle)
          * (1.0 - smoothstep(breakCenter + 0.035, breakCenter + 0.17, cycle));
        float lipEnv = max(breakZone * lipWindow, vBreak * smoothstep(0.16, 0.30, cycle) * (1.0 - smoothstep(0.32, 0.49, cycle)));

        // B. Rolling whitewater bore marching from the break line all the way across the surf zone to the beach!
        float surfZone = smoothstep(0.12, 0.52, dEff) * (1.0 - smoothstep(shoalPeak * 0.85, shoalPeak * 1.48, dEff));
        float rollerFront = smoothstep(0.16, 0.28, cycle) * (1.0 - smoothstep(0.32, 0.54, cycle));
        float decay=.70+.27*atlasA.r;
        float rollerWake = smoothstep(.28,.44,cycle)*(1.-smoothstep(.46,decay,cycle));

        // C. Calibrated beach swash advance & receding lace on the wet sand edge
        float s = fract(time * cShore + along * 0.105);
        float advancing = smoothstep(.0,.09,s)*(1.0 - smoothstep(0.22, 0.42, s));
        float receding = smoothstep(.31,.46,s)*(1.-smoothstep(.78,.99,s));
        float reach = waveReach(p,time);
        float sheet = swashCurve(s)*(.36+1.18*reach);
        float retreat = smoothstep(.32,.96,s);

        float meniscus = (1.0 - smoothstep(0.002, 0.026, depth)) * smoothstep(0.0, 0.004, depth);
        float swashRim = (1.0 - smoothstep(0.008, (.045+.065*seaState)*(.48+.75*sheet), depth)) * smoothstep(0.0, 0.008, depth);
        float swashSheet = (1.0 - smoothstep(0.020, (.16+.14*seaState)*(.46+.85*sheet), depth)) * smoothstep(0.003, 0.015, depth);

        // Advect foam textures shoreward with the crashing wave and seaward on backwash
        vec2 shoreFlow = -shoreDir * (.68*swashCurve(cycle)+.35*swashCurve(s));
        vec2 swashAdvect = shoreDir * (sheet*.60-retreat*.85);
        vec4 sTex1 = texture2D(oceanAtlas, p * 0.28 + shoreFlow * 0.45 + vec2(0.006, -0.005) * time);
        float fine=1.-smoothstep(11.,29.,screenRange);
        float medium=1.-smoothstep(29.,60.,screenRange);
        vec4 sTex2=sTex1, sTex3=sTex1;
        if(medium>0.) sTex2=mix(sTex1,texture2D(oceanAtlas, mat2(0.74, 0.67, -0.67, 0.74) * p * 0.68 - swashAdvect * 0.14),medium);
        if(fine>0.) sTex3=mix(sTex1,texture2D(oceanAtlas, p * 0.42 + swashAdvect * 0.16 + vec2(-0.005, 0.007) * time),fine);

        // Thick frothy aerated whitewater for crashing lip & rolling bore front
        float boilNoise = sTex1.r * 0.54 + sTex2.r * 0.26 + sTex2.b * 0.28;
        float thickCrestFoam = smoothstep(0.25, 0.76, boilNoise + lipEnv * 0.23);
        float rollerFoamTex = smoothstep(0.26, 0.74, boilNoise + rollerFront * 0.17);
        // Reticulated Voronoi web trailing behind the whitewater roller & on receding swash
        float trailingLace = smoothstep(0.24, 0.69, sTex1.g * 0.24 + sTex2.r * 0.34 + sTex2.b * 0.21 + sTex3.a * 0.21);
        float swashLace = smoothstep(0.20, 0.62, sTex3.g * 0.60 + sTex2.g * 0.40 - receding * 0.05);
        float meniscusLace = smoothstep(0.24, 0.62, sTex2.b * 0.52 + sTex3.g * 0.48);

        float runUp=sheet;
        swashRim*=.12+.88*runUp;
        swashSheet*=runUp;
        meniscus*=.18+.82*runUp;
        float surfEnergy = (0.52 + 0.58 * smoothstep(0.05, 0.72, seaState) + 0.16 * gust * seaState) * setPulse;
        // Crashing lip is bold and bright right on the breaking crest
        float patches = smoothstep(.22,.78,.55*sTex3.a+.45*atlasA.r);
        float relative=dEff/shoalPeak;
        float collapse=smoothstep(.48,.84,relative)*(1.-smoothstep(.94,1.23,relative));
        float burst=smoothstep(.13,.26,cycle)*(1.-smoothstep(.35,.57,cycle));
        // Dense cores split into cellular strands as the roller loses height.
        float web=smoothstep(.32,.73,sTex1.g*.58+sTex2.g*.42);
        float holes=smoothstep(.27,.67,sTex3.a*.54+atlasA.r*.46);
        float froth=mix(web,thickCrestFoam,.32+.54*holes);
        float lipAmt=collapse*burst*(.39+1.02*froth)*(.60+.71*patches);
        // The advancing front continues after the lip drops, then opens into lace.
        float broken=1.-smoothstep(.72,1.02,relative);
        float wash=smoothstep(.095,.25,cycle)*(1.-smoothstep(.32,.55,cycle));
        float boreAmt=broken*smoothstep(.0,.32,dEff)*
          (wash*(.26+.82*rollerFoamTex+.27*web)+rollerWake*trailingLace*(.12+.65*web));
        float swashAmt=swashRim*(.23+.82*advancing)*(.30+.56*froth+.38*web)
          +swashSheet*(advancing*.72+receding*.46)*swashLace*(.22+.78*web)
          +meniscus*meniscusLace*.43;
        // The foam left by the collapse stretches seaward into a porous sheet.
        float backwashZone=(1.-smoothstep(.16,.32+.34*retreat,depth))
          * (1.-smoothstep(.65+retreat*.9,1.25+retreat*1.55,surfD));
        float residual=smoothstep(.26,.72,sTex3.g*.52+sTex1.g*.28+sTex2.b*.20);
        swashAmt+=receding*backwashZone*residual*(.26+.34*reach)*(.47+.53*holes);
        surfEnergy*=1.-smoothstep(75.,135.,range);

        // Aerate shallow surf water slightly milky-turquoise beneath the rolling whitewater bore
        float boreAeration = clamp((lipEnv * 0.45 + surfZone * (rollerFront * 0.55 + rollerWake * 0.35)) * surfEnergy, 0.0, 0.65);
        above = mix(above, vec3(0.14, 0.54, 0.52) * (0.34 + 0.66 * daylight) * (1.0 - rain * 0.25), boreAeration * 0.42);

        foamThickness = clamp((lipAmt * 1.15 + surfZone * rollerFront * 0.85) * surfEnergy, 0.0, 1.0);
        foam = surfEnergy * (lipAmt + boreAmt + swashAmt * 1.28) + meniscus * (0.16 + 0.42 * meniscusLace)*(1.-smoothstep(75.,135.,range));
      }

      // 2. Open-ocean whitecaps & trailing webbed foam lace (Ref 01 & Ref 06):
      // Strictly driven by vBreakFoam (Gerstner Jacobian peak compression) — NEVER spawns randomly in smooth troughs!
      float roughSea = smoothstep(0.26, 1.0, seaState + gust * 0.22);
      if (vBreakFoam > 0.008 && range < 145.0) {
        float distFade = 1.0 - smoothstep(38.0, 145.0, range);
        // Crest modulation locks whitecaps onto crisp local peaks
        float capEnergy = vBreakFoam * (0.64 + 0.58 * smoothstep(0.36, 0.84, microCrest));

        // Thick aerated whitecap core right at the pinching crest lip
        float densePattern = atlasA.r * 0.56 + atlasB.r * 0.28 + atlasB.b * 0.26;
        float whitecapCore = smoothstep(0.32, 0.72, densePattern + capEnergy * 0.34)
          * smoothstep(0.10, 0.46, capEnergy);

        // Reticulated Voronoi webbed foam trailing along the breaking crest & upper back slope (Ref 01)
        vec4 webTex = texture2D(oceanAtlas, p * 0.14 + foamDriftA * 1.15 - windDir * 0.18 - slope * 0.04);
        float webPattern = webTex.g * 0.62 + atlasB.g * 0.38;
        float trailingWeb = smoothstep(0.20, 0.62, webPattern)
          * smoothstep(0.03, 0.34, capEnergy) * (1.0 - whitecapCore * 0.65) * 0.74;

        float oceanFoam = (whitecapCore * 1.12 + trailingWeb) * (0.45 + 0.75 * roughSea + gust * 0.35) * distFade;
        foam += oceanFoam;
        foamThickness = max(foamThickness, clamp(whitecapCore * 0.94 * distFade, 0.0, 1.0));
      }

      // 3. Curved motorboat wake, swimmer/dolphin wakes, hull bow wash, wading & rain splashes
      if (boatWakeFoam > 0.001) {
        foam += boatWakeFoam;
        foamThickness = max(foamThickness, boatWakeThick);
      }
      if (range < 52.0) foam += wakesAt(p, time).w * (0.68 + atlasB.g * 0.55);
      if (wadeFoam > 0.001) {
        foam += wadeFoam * (0.50 + 0.75 * atlasB.g);
      }
      if (nearHull && distance(p, boatCenter) < 2.6) {
        float rim = abs(hullPoint.x) - hullWidth(hullPoint);
        float bow = 1.0 - smoothstep(0.0, 0.95, abs(hullPoint.z + 1.21));
        float chine = smoothstep(-1.45, -0.35, hullPoint.z) * (1.0 - smoothstep(1.35, 1.75, hullPoint.z))
          * (1.0 - smoothstep(0.0, 0.36, abs(rim)));
        foam += bow * (1.0 - smoothstep(0.0, 0.47, abs(rim))) * (0.36 + atlasA.r * 0.8) * (0.65 * motor + roughSea * smoothstep(0.0, 0.24, hullPoint.y));
        foam += chine * motor * (0.32 + 0.68 * atlasB.g) * 0.65;
      }
      if (rain > 0.07 && range < 20.0) foam += rainImpact.z * rain * 0.095 * (1.0 - smoothstep(8.0, 20.0, range));
      // Subtle static/low-cost coastal surf ring around Ilha Velha when seen from afar
      if (inIslandShelf && range > 65.0 && islandShoreDist < 14.0) {
        float ringBand = (1.0 - smoothstep(1.6, 8.2 + 2.4 * seaState, islandShoreDist));
        float ringBreak = 0.50 + 0.50 * smoothstep(0.20, 0.64, atlasA.g * 0.60 + atlasB.b * 0.40);
        foam += ringBand * ringBreak * (.22+.24*seaState) * smoothstep(.1,.95,sin(islandShoreDist*1.17+time*1.5+surfAlong(p,time))) * smoothstep(65.0, 150.0, range);
      }

      // Shaded volumetric foam lighting (crisp white in sun, clear moonlit silver-white at night)
      // Calm sheltered mangrove estuary suppresses bright crashing ocean whitewater lines
      if (mangroveWater > 0.001) {
        foam *= mix(1.0, 0.14, mangroveWater);
        foamThickness *= mix(1.0, 0.18, mangroveWater);
        foam = max(foam, mgRootFoam * 0.85);
      }
      float foamLight = clamp(dot(normal, sun) * 0.42 + 0.66, 0.48, 1.08);
      vec3 shadowFoam = mix(vec3(0.22, 0.32, 0.40), vec3(0.62, 0.75, 0.78), daylight);
      vec3 litFoam = mix(vec3(0.46, 0.57, 0.66), vec3(0.96, 0.99, 1.0), daylight);
      litFoam = mix(litFoam, vec3(0.98, 0.78, 0.64), twilight * 0.36 * (1.0 - rain * 0.8));
      vec3 foamColor = mix(shadowFoam, litFoam, mix(1.0, foamLight, foamThickness * 0.80));
      above = mix(above, foamColor * (.86 + .20*atlasB.b - rain * .12), clamp(foam, 0.0, 0.97));

      vec2 heading = ray.xz / max(0.001, length(ray.xz));
      vec3 horizon = skyGradient(vec3(heading.x, 0.0, heading.y));
      float clearSeaHaze = 1.0 - exp(-pow(range * 0.00056, 1.85));
      float weatherSeaHaze = 1.0 - exp(-range * (rain * 0.0026 + mist * 0.0034));
      float horizonEdge = smoothstep(1550.0, 2280.0, range);
      float haze = clamp(max(max(clearSeaHaze, weatherSeaHaze), horizonEdge), 0.0, 1.0);
      above = mix(above, horizon, haze);
    }

    vec3 below = vec3(0.0);
    if (immersed > 0.001) {
      vec3 dir = -view;
      vec3 axis = shaftAxis(sun);
      vec3 deepTint = openWater(dir, diveDepth, axis, daylight, rain);
      float sunEnergy = daylight * smoothstep(0.01, 0.32, sun.y) * (1.0 - rain * 0.48 - cover * 0.43);

      // Underwater Snell's window uses the live dispersive wavelets for crisp overhead liquid distortion
      vec2 facet = wavelets.xy * (0.85 + 0.55 * seaState);
      vec3 underside = normalize(normal + vec3(facet.x, 0.0, facet.y));

      float windowEdge = smoothstep(0.659, 0.694, dot(dir, underside));
      // Shallow swimmers can also see the real pier/hull through the
      // overhead Snell window. The reflective outer cone remains opaque.
      undersideAlpha = 1.0 - .48 * windowEdge * (1.0-smoothstep(1.0,4.0,diveDepth))
        * (1.0-smoothstep(7.0,18.0,range)) * (1.0-.45*rain);
      vec3 skyRay = refract(dir, -underside, 1.333);
      vec3 refracted = -refract(-sun, underside, 0.751);
      float alignment = max(0.0, dot(refracted, dir));
      float sparkle = pow(max(0.0001, alignment), 390.0) * 4.6 + pow(max(0.0001, alignment), 32.0) * 0.81;
      float bands = sunBands(dir, axis, cameraPosition, time);
      float flicker = smoothstep(0.02, 0.22, length(slope)) * 0.45 + 0.32 * microCrest;
      vec3 reflected = reflect(dir, underside);
      float bottomView = smoothstep(0.02, 0.71, -reflected.y);
      vec3 mirrorWater = mix(deepTint * 0.36, vec3(0.018, 0.40, 0.263) * (0.12 + 0.88 * daylight), bottomView);
      mirrorWater += vec3(0.12, 0.18, 0.071) * sunEnergy * bottomView * exp(-diveDepth * 0.25);
      vec3 glass = mix(mirrorWater, skyGradient(skyRay) * vec3(0.74, 1.13, 1.0), windowEdge);
      glass += sunEnergy * vec3(1.34, 1.18, 0.86) * (sparkle + 1.6 * pow(max(0.0001, alignment), 9.0));
      float glints = smoothstep(0.092, 0.235, dot(underside.xz, vec2(0.83, -0.55)) + 0.09 * (microCrest - 0.5));
      glass += sunEnergy * vec3(1.12, 1.18, 0.91) * glints * (0.76 + flicker + windowEdge);
      vec3 rays = vec3(0.17, 0.53, 0.60) * sunEnergy * bands * (0.24 + pow(max(0.0001, dot(dir, axis)), 2.0));
      below = mix(deepTint, glass, exp(-range * 0.093 * opticalDensity)) + rays * exp(-range * 0.075 * opticalDensity);
      below += shallowRays(dir, axis, diveDepth, range, time, sunEnergy, bands);
    }

    float alpha = oceanAlpha;
    if (shoreDistance < 3.2) {
      float edgeFeather = smoothstep(0.0, 0.014, depth);
      float waterBody = 1.0 - exp(-depth * (5.8 + 1.6 * seaState + 1.5 * rain));
      float opaqueMask = max(smoothstep(0.18, 0.42, depth), smoothstep(1.6, 2.9, shoreDistance));
      float clearAlpha = mix(waterBody, 1.0, opaqueMask);
      // A thin beach film can feather close to the eye, never cut a hole in
      // an otherwise opaque distant/grazing-water fragment.
      float filmView=surfaceVisibility*smoothstep(.25,.66,view.y)*(1.-smoothstep(5.,10.,range))
        *smoothstep(1.5,5.,surfaceCoverage)*smoothstep(.08,.45,clearWindow);
      alpha = mix(alpha,min(alpha,clearAlpha)*edgeFeather,filmView);
    }
    alpha = max(alpha, clamp(foam * 1.25, 0.0, 0.99));
    float wet = wetPixel(waterClip, immersed, time);
    alpha = mix(alpha, undersideAlpha, wet);
    if (practiceLure.y > -9999.0 && immersed < 0.1 && range < 32.0) {
      float along = dot(practiceLure - world, -view);
      float depthToLure = max(0.0, world.y - practiceLure.y);
      float radius = length(practiceLure - (world - view * along));
      float reveal = (1.0 - smoothstep(0.095, 0.33, radius)) * (1.0 - smoothstep(0.13, 1.12, depthToLure));
      float localReveal=surfaceVisibility*smoothstep(.22,.55,view.y)*(1.-smoothstep(7.,13.,range))
        *smoothstep(3.,8.,surfaceCoverage);
      alpha -= 0.45 * reveal * smoothstep(-0.075, 0.02, along)*localReveal;
    }
    gl_FragColor = vec4(mix(above, below, wet), clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
