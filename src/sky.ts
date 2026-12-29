import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Effect } from '@babylonjs/core/Materials/effect'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { rgb } from './parts'
import { maps, rng } from '../shared/world.js'

const header = `
precision highp float;
varying vec3 wp;
uniform float tm;
uniform vec3 eye,topColor,horizon,deep,shoal,sun;
uniform sampler2D tex;
float rand2(vec2 q){return texture2D(tex,q).r;}
float value3(vec3 p){
 vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec2 c=a.xy+vec2(37.,17.)*a.z+f.xy;
 return mix(rand2((c+.5)/256.),rand2((c+vec2(37.5,17.5))/256.),f.z);
}
vec3 atmosphere(vec3 d){
 float mu=max(dot(d,sun),0.);
 float path=1./max(.11,d.y+.105);
 vec3 extinction=exp(-vec3(.16,.097,.052)*path);
 vec3 sky=mix(horizon,topColor,extinction*smoothstep(-.04,.72,d.y));
 float g=.81;
 float mie=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
 float ray=.75*(1.+mu*mu);
 return sky+vec3(1.,.76,.48)*(.009*mie+.045*ray+smoothstep(.99955,.99992,mu));
}`
const vertex = `
precision highp float;
attribute vec3 position;
uniform mat4 world,worldViewProjection;
varying vec3 wp;
void main(){wp=(world*vec4(position,1.)).xyz;gl_Position=worldViewProjection*vec4(position,1.);}
`
const sky =
  header +
  `
uniform float storm;
void main(){
 vec3 dir=normalize(wp-eye),sky=atmosphere(dir);
 float low=2400.,high=3550.;
 float inv=1./(abs(dir.y)<.005?.005:dir.y);
 float a=(low-eye.y)*inv,b=(high-eye.y)*inv;
 float near=max(0.,min(a,b)),far=min(15000.,max(a,b));
 float width=(far-near)/float(STEPS);
 if(width>0.){
 float start=near+width*rand2(gl_FragCoord.xy/256.);
 vec4 accum=vec4(0.);
 for(int i=0;i<STEPS;i++){
 vec3 q=eye+(start+float(i)*width)*dir;
 float h=(q.y-low)/(high-low);
 vec3 p=q*.00145+vec3(.021*tm,0.,0.);
 float n=.58*value3(p)+.29*value3(p*2.23)+.13*value3(p*5.1);
 float dn=max(0.,n-.44+storm*.14-(h-.49)*(h-.49)*1.18);
 if(dn>.0){
 vec3 shade=mix(vec3(.34,.44,.56),vec3(1.,.987,.965),clamp(.2+h*.94-dn,0.,1.))*(1.-storm*.36);
 float opacity=1.-exp(-dn*width*.018);
 accum+=vec4(shade,1.)*opacity*(1.-accum.a);
 }
 if(accum.a>.96)break;
 }
 sky=mix(sky,sky*(1.-accum.a)+accum.rgb,1.-smoothstep(7500.,14999.,near));
 }
 gl_FragColor=vec4(sky,1.);
}`
const sea =
  header +
  `
void main(){
 vec3 v=normalize(eye-wp);
 vec2 uv=wp.xz*.008;
 float drift=tm*.83;
 vec2 wave=vec2(sin(uv.x+drift)+cos(uv.y*.8-drift),sin(uv.x*2.1-drift)*.6);
 wave+=vec2(value3(vec3(uv,tm*.36)),value3(vec3(uv*3.7,tm*.55)))*2.-1.;
 vec3 normal=normalize(vec3(wave.x*.07,1.,wave.y*.065));
 vec3 r=reflect(-v,normal);
 float fres=.055+.84*pow(1.-max(0.,dot(v,normal)),4.);
 vec3 color=mix(deep,shoal,.23+value3(vec3(wp.xz*.0014,0.))*.38);
 color=mix(color,atmosphere(r),fres);
 color+=vec3(1.,.87,.66)*1.8*pow(max(dot(r,sun),0.),175.);
 gl_FragColor=vec4(mix(color,horizon,smoothstep(1200.,11500.,distance(eye,wp))*.93),1.);
}`
export function weather(scene, map, quality) {
  const m: any = maps[map],
    rand = rng(9302)
  const noise = RawTexture.CreateRGBATexture(
    Uint8Array.from({ length: 256 * 256 * 4 }, () => rand() * 255),
    256,
    256,
    scene,
    false,
    false,
    2,
  )
  noise.wrapU = noise.wrapV = 1
  function shader(name, fragment) {
    const mat = new ShaderMaterial(
      name,
      scene,
      { vertexSource: vertex, fragmentSource: fragment },
      {
        attributes: ['position'],
        uniforms: [
          'world',
          'worldViewProjection',
          'tm',
          'eye',
          'topColor',
          'horizon',
          'deep',
          'shoal',
          'sun',
          'storm',
        ],
        samplers: ['tex'],
        defines: ['#define STEPS ' + [4, 9, 16][quality]],
      },
    )
    mat.backFaceCulling = false
    mat.setTexture('tex', noise)
    mat.setFloat('storm', map === 5 ? 1 : map === 4 ? 0.47 : 0)
    mat.setColor3('topColor', rgb(m[3]))
    mat.setColor3('horizon', rgb(m[4]))
    mat.setColor3('deep', rgb(m[5]))
    mat.setColor3('shoal', rgb(m[6]))
    mat.setVector3('sun', new Vector3(0.6, 0.411, 0.686))
    return mat
  }
  const dome = CreateSphere('sky', { diameter: 35000, segments: 20 }, scene)
  const water = CreateGround('ocean', { width: 55000, height: 55000 }, scene)
  const a = shader('atmosphere', sky),
    b = shader('waves', sea)
  dome.material = a
  dome.infiniteDistance = true
  dome.isPickable = false
  water.material = b
  return (t, eye) => {
    for (const m of [a, b]) {
      m.setFloat('tm', t)
      m.setVector3('eye', eye)
    }
  }
}
export function finish(camera) {
  Effect.ShadersStore.aeroFragmentShader = `
 precision highp float;
 varying vec2 vUV;uniform sampler2D textureSampler;uniform float speed,hurt;
 void main(){
 vec2 p=vUV-.5;float radius=dot(p,p);
 vec3 c=texture2D(textureSampler,vUV).rgb;
 if(speed>.001){
 for(int i=1;i<=8;i++){c+=texture2D(textureSampler,vUV-p*speed*radius*float(i)*.042).rgb;}
 c/=9.;
 }
 float l=dot(c,vec3(.2126,.7152,.0722));
 c=mix(vec3(l),c,1.1);c=(c-.45)*1.068+.45+vec3(.012,.021,.024);
 c*=1.-.42*radius;
 gl_FragColor=vec4(c+vec3(1.,.085,0.)*radius*hurt,1.);
 }`
  let speed = 0,
    hurt = 0
  const pass = new PostProcess('grade', 'aero', ['speed', 'hurt'], null, 1, camera, 2)
  pass.onApply = (e) => {
    e.setFloat('speed', speed)
    e.setFloat('hurt', hurt)
  }
  return (v, d) => {
    speed = v
    hurt = d
  }
}
