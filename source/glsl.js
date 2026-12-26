// One sky function colours everything: the dome, the light on solids, reflections and haze.
export const SKY = /* glsl */`
uniform vec3 uTop, uMid, uHor, uSun, uSunDir;
uniform float uTime, uStars;
vec3 sky(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uHor, uMid, smoothstep(0., .24, h));
  c = mix(c, uTop, smoothstep(.14, .8, h));
  float s = max(dot(d, uSunDir), 0.);
  return c + uSun * (pow(s, 11.) * .2 + pow(s, 90.) * .45);
}
uniform sampler2D uNoise;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 haze(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v);
  return mix(c, sky(normalize(vec3(v.x, abs(v.y) * .4, v.z))), 1. - exp(-pow(d / 62., 2.4)));
}`;

export const domeV = /* glsl */`varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
export const domeF = /* glsl */`${SKY}
varying vec3 vD;
void main(){
  vec3 d = normalize(vD); float up = abs(d.y); d.y = up;
  vec3 c = sky(d);
  float disc = smoothstep(.99905, .9993, dot(d, uSunDir));
  c = mix(c, uSun * 1.25 + .12, disc);
  // thin high cloud, stretched by perspective
  if (up > .02) {
    vec2 q = d.xz / (up + .16) * vec2(.11, .27) + uTime * .001;
    float n = textureLod(uNoise, q, 0.).r * .72 + textureLod(uNoise, q * 2.7 + .4, 0.).r * .28;
    float cl = smoothstep(.5, .86, n) * smoothstep(.02, .2, up) * (1. - smoothstep(.45, .9, up));
    c = mix(c, uHor * .75 + uSun * .3, cl * .55);
  }
  // stars
  if (uStars > .01) {
    vec2 g = vec2(atan(d.x, -d.z) * 60., d.y * 90.); vec2 id = floor(g);
    float r = hash(id); vec2 o = fract(g) - .5 - (vec2(hash(id + 3.), hash(id + 9.)) - .5) * .7;
    c += smoothstep(.13, 0., length(o)) * step(.87, r) * uStars * (.55 + .45 * sin(uTime * (1. + r * 2.) + r * 60.)) * smoothstep(.06, .3, up);
  }
  // two far ridges sit on the horizon
  if (up < .09) {
    float a = atan(d.x, -d.z);
    float r1 = .008 + .066 * textureLod(uNoise, vec2(a * .8, .31), 0.).a;
    float r2 = .001 + .042 * textureLod(uNoise, vec2(a * 1.4 + .5, .77), 0.).a;
    float e = fwidth(up) + .0004;
    c = mix(c, mix(uHor, uMid, .42), (1. - smoothstep(r1 - e, r1 + e, up)) * .75);
    c = mix(c, mix(uHor, uMid, .8) * .8, (1. - smoothstep(r2 - e, r2 + e, up)) * .8);
  }
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

const LIT = /* glsl */`
vec3 lit(vec3 alb, vec3 N, vec3 V, float gloss, float y){
  float dif = max(dot(N, uSunDir), 0.);
  vec3 amb = mix(mix(uHor, uMid, .5) * .55, sky(normalize(N + vec3(0., .35, 0.))), N.y * .5 + .5);
  vec3 c = alb * (amb * .8 + uSun * dif * .95);
  float f = .04 + .96 * pow(1. - max(dot(N, V), 0.), 5.);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  c += sky(R) * f * gloss + sky(R) * gloss * .1;
  c += uSun * pow(max(dot(R, uSunDir), 0.), 80.) * gloss * .8;
  return c * mix(.5, 1., smoothstep(-.05, .5, y));
}`;

export const solidV = /* glsl */`varying vec3 vN, vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
export const solidF = /* glsl */`${SKY}${LIT}
uniform vec3 uCol; uniform float uGloss; varying vec3 vN, vP;
void main(){
  vec3 c = lit(uCol, normalize(vN), normalize(cameraPosition - vP), uGloss, vP.y);
  gl_FragColor = vec4(haze(c, vP), 1.);
  #include <colorspace_fragment>
}`;

// Each block stores its place in two words at once: x,y for English and z,y for Arabic.
export const pieceV = /* glsl */`
attribute vec4 w1, w2, sc;
uniform float uTime, uTurn, uIntro, uK, uCell1, uCell2, uFit;
uniform vec3 uC1, uC2, uE1, uE2, uRayO, uRayD;
varying vec3 vC; varying vec2 vQ; varying float vR;
vec4 word(vec4 w, vec3 C, vec3 E, float a, float cell){
  float s = sin(a), c = cos(a);
  vec3 p = vec3(w.x * c + w.z * s, mix(w.y, w.w, uTurn), -w.x * s + w.z * c) * uFit + C;
  // Undo perspective from the resting eye, so depth hides until the visitor moves.
  float f = (E.z - p.z) / (E.z - C.z);
  p.xy = E.xy + (p.xy - E.xy) * f;
  return vec4(p, cell * f * uFit * (1.18 + .34 * fract(sc.w * 57.3)));
}
void main(){
  float r = sc.w, r2 = fract(r * 17.31), r3 = fract(r * 91.7);
  float a = uTurn * 1.5707963 + (1. - uIntro) * 1.9;
  vec4 A = word(w1, uC1, uE1, a, uCell1), B = word(w2, uC2, uE2, a, uCell2);
  vec3 S = sc.xyz + vec3(sin(uTime * .3 + r * 40.) * .5, sin(uTime * .5 + r2 * 40.) * .35, cos(uTime * .25 + r3 * 40.) * .5);
  vec4 Z = vec4(S, .1 + r2 * r2 * .22);
  float i = smoothstep(r * .35, .65 + r * .35, uIntro);
  float h = (1. - smoothstep(.16 + r * .16, .46 + r * .2, uK)) * i;
  float e = smoothstep(4.42 + r * .2, 4.74 + r * .22, uK);
  vec4 q = mix(mix(Z, A, h), B, e);
  float loose = 1. - max(h, e);
  q.y += sin(loose * 3.14159) * (1. + r3 * 3.);
  // The pointer parts the blocks around its ray.
  vec3 o = q.xyz - uRayO; vec3 near = uRayO + uRayD * dot(o, uRayD); vec3 away = q.xyz - near; float dd = length(away);
  float push = pow(max(1. - dd / 1.9, 0.), 2.);
  q.xyz += normalize(away + .001) * push * 1.5 + vec3(0., 0., (r - .3) * push * 3.);
  vC = q.xyz; vQ = position.xy; vR = r3;
  vec4 v = viewMatrix * vec4(q.xyz, 1.); v.xy += position.xy * q.w * .5;
  gl_Position = projectionMatrix * v;
}`;
export const pieceF = /* glsl */`${SKY}${LIT}
uniform vec3 uAcc; varying vec3 vC; varying vec2 vQ; varying float vR;
void main(){
  float r2 = dot(vQ, vQ), r = sqrt(r2), e = fwidth(r);
  float cover = 1. - smoothstep(1. - e * 1.5, 1., r); if (cover < .01) discard;
  vec3 N = vec3(vQ, sqrt(max(1. - r2, 0.))) * mat3(viewMatrix), V = normalize(cameraPosition - vC);
  float acc = step(.86, vR);
  vec3 alb = mix(vec3(1., .97, .93), uAcc * 1.15, acc);
  float front = max(dot(N, normalize(V + vec3(-.5, .75, 0.))), 0.);
  vec3 warm = mix(vec3(1.), uHor, .3), cool = mix(uMid, uHor, .35);
  vec3 c = alb * mix(cool * .55, warm, smoothstep(.1, .95, front));
  c += uSun * pow(1. - max(dot(N, V), 0.), 3.) * .7;
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  c = mix(c, sky(R) * 1.15, .26) + pow(max(dot(R, normalize(vec3(-.4, .65, .65))), 0.), 60.) * .9;
  gl_FragColor = vec4(haze(c, vC), cover);
  #include <colorspace_fragment>
}`;

// Screens. uDepth turns a flat picture into a window: the view inside shifts as you move.
export const screenV = /* glsl */`uniform vec2 uSize; varying vec2 vUv; varying vec3 vP, vL; void main(){ vUv = position.xy / uSize + .5; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vL = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - position; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const screenF = /* glsl */`${SKY}
uniform sampler2D uMap; uniform vec4 uCrop; uniform float uDepth, uFade, uVideo, uGain; varying vec2 vUv; varying vec3 vP, vL;
void main(){
  vec2 u = (vUv - .5) * (1. - uDepth * .5) + .5 - vL.xy / max(vL.z, .5) * uDepth * .5;
  vec3 c = texture2D(uMap, uCrop.xy + clamp(u, 0., 1.) * uCrop.zw).rgb;
  if (uVideo > .5) c = pow(c, vec3(2.2)); // video textures arrive undecoded
  gl_FragColor = vec4(haze(c * uGain, vP), uFade);
  #include <colorspace_fragment>
}`;

export const haloF = /* glsl */`uniform vec3 uCol; uniform float uFade; varying vec2 vUv; void main(){ float d = length(vUv - .5) * 2.; gl_FragColor = vec4(uCol * pow(max(1. - d, 0.), 2.2) * uFade, 1.); 
#include <colorspace_fragment>
}`;

export const waterV = /* glsl */`uniform mat4 textureMatrix; varying vec4 vR; varying vec3 vP; void main(){ vR = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const waterF = /* glsl */`${SKY}
uniform sampler2D tDiffuse; uniform vec4 uRip[6]; uniform float uRings; varying vec4 vR; varying vec3 vP;
void main(){
  vec3 V = cameraPosition - vP; float d = length(V); V /= d;
  vec2 p = vP.xz;
  vec2 g = texture2D(uNoise, p * vec2(.05, .11) + uTime * vec2(.011, .03)).gb + texture2D(uNoise, p * vec2(.14, .25) - uTime * vec2(.018, .034)).gb - 1.;
  g *= .3 / (1. + d * .03);
  if (uRings > .5) for (int i = 0; i < 6; i++) {
    vec2 o = p - uRip[i].xy; float l = length(o), t = uTime - uRip[i].z;
    float w = (l - t * 1.9) * 5.; g += o / max(l, .01) * cos(w) * exp(-w * w * .06 - t * 1.5) * uRip[i].w;
  }
  vec3 N = normalize(vec3(-g.x, 1., -g.y));
  vec2 uv = vR.xy / vR.w + g * vec2(.32, .5);
  vec3 r = (texture2D(tDiffuse, uv + vec2(0., .004)).rgb + texture2D(tDiffuse, uv - vec2(0., .006)).rgb) * .5;
  float f = .02 + .98 * pow(1. - max(dot(N, V), 0.), 4.);
  vec3 deep = uTop * .5 + uMid * .12;
  vec3 c = mix(deep, r, clamp(.32 + f * .75, 0., .97));
  c += uSun * pow(max(dot(reflect(-V, normalize(N * vec3(2.2, 1., 2.2))), uSunDir), 0.), 220.) * .9;
  gl_FragColor = vec4(mix(c, sky(vec3(-V.x, .015, -V.z)), smoothstep(70., 230., d)), 1.);
  #include <colorspace_fragment>
}`;

export const shadowF = /* glsl */`uniform vec3 uCol; uniform float uFade; varying vec2 vUv; void main(){ float d = length(vUv - .5) * 2.; gl_FragColor = vec4(uCol, uFade * pow(max(1. - d, 0.), 1.5)); }`;
