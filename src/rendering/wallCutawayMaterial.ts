import { createContext } from 'react';
import * as THREE from 'three';

type Point = { x: number; z: number };
export function createWallCut(
  line: { start: Point; end: Point },
  spans: readonly { from: number; to: number }[]
) {
  const { start, end } = line;
  const axis = new THREE.Vector2(end.x - start.x, end.z - start.z).normalize();
  return {
    axis: new THREE.Vector4(axis.x, axis.y, start.x, start.z),
    spans: new Float32Array(spans.flatMap((s) => [s.from, s.to])),
    limits: new THREE.Vector2(0, 1),
  };
}
type Binding = ReturnType<typeof createWallCut>;
export const WallCutBinding = createContext<Binding | null>(null);

/** Only the wall surface receives this binding. Each clone shares its wall's
 * live limits, not a camera or document. Screen-door coverage keeps opaque
 * depth ordering and does not make the wall a transparent render pass. */
export function cutWallMaterial(source: THREE.Material, cut: Binding) {
  const material = source.clone();
  const count = cut.spans.length / 2;
  material.customProgramCacheKey = () =>
    `${source.customProgramCacheKey()}:room-cut:${count}`;
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    const project = '#include <project_vertex>',
      opaque = '#include <opaque_fragment>';
    if (
      !shader.vertexShader.includes(project) ||
      !shader.fragmentShader.includes(opaque)
    )
      return;
    Object.assign(shader.uniforms, {
      cutAxis: { value: cut.axis },
      cutSpans: { value: cut.spans },
      cutLimits: { value: cut.limits },
    });
    shader.vertexShader =
      'varying vec3 cutWorld;\n' +
      shader.vertexShader.replace(
        project,
        `${project}
 cutWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`
      );
    shader.fragmentShader =
      `varying vec3 cutWorld;
 uniform vec4 cutAxis;
 uniform vec2 cutLimits, cutSpans[${count}];
 ` +
      shader.fragmentShader.replace(
        opaque,
        `if(cutLimits.y<1.0 && cutWorld.y>cutLimits.x){
 float alongWall=dot(cutWorld.xz-cutAxis.zw,cutAxis.xy);
 for(int i=0;i<${count};i++){
 if(alongWall>=cutSpans[i].x && alongWall<=cutSpans[i].y){
 float coverage=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
 if(coverage>=cutLimits.y)discard;
 }
 }
 }
 ${opaque}`
      );
  };
  return material;
}
