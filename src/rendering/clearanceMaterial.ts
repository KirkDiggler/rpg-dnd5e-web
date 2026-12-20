import { createContext } from 'react';
import type * as T from 'three';
import type { ClearanceProp, PlayerClearance } from './playerClearance';

export const ClearanceView = createContext<PlayerClearance | null>(null);
export const ClearanceBinding = createContext<{
  view: PlayerClearance;
  prop: ClearanceProp;
} | null>(null);

/** This exact captured finish includes both the crossbar and hanging cloth.
 * A material name alone is not an attachment identifier across models. */
const PILLAR = 'dnd5e:props:keep-regalia:heraldic_banner_pillar_01';
export function clearanceMaterial(source: T.Material, prop: ClearanceProp) {
  const m = source.clone();
  const banner = prop.assetRef === PILLAR && source.name === 'Grand_Banner';
  m.customProgramCacheKey = () =>
    source.customProgramCacheKey() + ':player-clearance';
  m.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    const project = '#include <project_vertex>',
      opaque = '#include <opaque_fragment>';
    if (
      !shader.vertexShader.includes(project) ||
      !shader.fragmentShader.includes(opaque)
    )
      return;
    Object.assign(shader.uniforms, {
      clearanceFeet: { value: prop.feet },
      clearanceHead: { value: prop.head },
      clearanceParams: { value: banner ? prop.banner : prop.body },
    });
    shader.vertexShader =
      `varying vec3 clearanceView;\n` +
      shader.vertexShader.replace(
        project,
        `${project}\nclearanceView=mvPosition.xyz;`
      );
    shader.fragmentShader =
      `varying vec3 clearanceView;
uniform vec3 clearanceFeet,clearanceHead;
uniform vec4 clearanceParams;\n` +
      shader.fragmentShader.replace(
        opaque,
        `
   if(clearanceParams.z>0.){
    // View-space distances keep the soft edge in world units at any zoom.
    vec2 segment=clearanceHead.xy-clearanceFeet.xy;
    vec2 sampleAt=clearanceView.xy;
    if(!isOrthographic)sampleAt*=clearanceFeet.z/clearanceView.z;
    float k=clamp(dot(sampleAt-clearanceFeet.xy,segment)/max(dot(segment,segment),.00001),0.,1.);
    vec3 center=mix(clearanceFeet,clearanceHead,k);
    if(!isOrthographic)sampleAt=clearanceView.xy*center.z/clearanceView.z;
    float windowMask=1.-smoothstep(clearanceParams.x-clearanceParams.y,clearanceParams.x,distance(sampleAt,center.xy));
    windowMask*=smoothstep(-.12,.08,clearanceView.z-center.z);
    float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    if(grain<clearanceParams.z*mix(windowMask,1.,clearanceParams.w)) discard;
   }
   ${opaque}`
      );
  };
  return m;
}
