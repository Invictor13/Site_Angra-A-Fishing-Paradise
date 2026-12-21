// The surface is a single transparent pass over the real scene. Keep all
// visible background rays within the guaranteed streaming radius; a ray's
// length includes its underwater segment, not just the air-to-water segment.
export const surfaceOptics={fadeStart:7,fadeEnd:16,angleStart:.12,angleEnd:.57,
  depthStart:5,depthEnd:9,extinction:.17,rainExtinction:.24,seaExtinction:.12};
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const o=surfaceOptics;

// Conservative radius of a circle wholly inside the resident tile union.
// Missing diagonal neighbours count, too. No extra chunks are allocated.
export function residentSurfaceRadius(eye,chunks,tileSize,visible=true){
  if(!visible)return 0;
  const cx=Math.floor(eye.x/tileSize),cz=Math.floor(eye.z/tileSize);
  let radius=tileSize;
  for(let z=cz-1;z<=cz+1;z++)for(let x=cx-1;x<=cx+1;x++){
    if(chunks.has(`${x},${z}`))continue;
    const dx=Math.max(x*tileSize-eye.x,0,eye.x-(x+1)*tileSize);
    const dz=Math.max(z*tileSize-eye.z,0,eye.z-(z+1)*tileSize);
    radius=Math.min(radius,Math.hypot(dx,dz));
  }
  return radius;
}

// CPU equivalent used by the optics regression tests. This is the scalar
// clear window before Fresnel reflection; chromatic loss is on real geometry.
export function surfaceClearWindow({depth,lookY,range,coverage=32,visibility=1,density=1,rain=0,sea=0}){
  const path=Math.max(0,depth)/Math.max(.18,lookY);
  const end=Math.min(o.fadeEnd,Math.max(.1,coverage-1.5));
  const start=Math.min(o.fadeStart,end*.48);
  return visibility*smooth(.3,3,coverage)*smooth(o.angleStart,o.angleEnd,lookY)
    *(1-smooth(start,end,range+path))*(1-smooth(o.depthStart,o.depthEnd,depth))
    *Math.exp(-path*(o.extinction+rain*o.rainExtinction+sea*o.seaExtinction)*density);
}

export const surfaceOpticsGLSL=`
  float coastClearWindow(float depth,float lookY,float range,float coverage,float visibility,float density,float rain,float sea){
    float path=max(0.,depth)/max(.18,lookY);
    float end=min(${o.fadeEnd.toFixed(1)},max(.1,coverage-1.5));
    float start=min(${o.fadeStart.toFixed(1)},end*.48);
    return visibility*smoothstep(.3,3.,coverage)*smoothstep(${o.angleStart},${o.angleEnd},lookY)
      *(1.-smoothstep(start,end,range+path))*(1.-smoothstep(${o.depthStart.toFixed(1)},${o.depthEnd.toFixed(1)},depth))
      *exp(-path*(${o.extinction}+rain*${o.rainExtinction}+sea*${o.seaExtinction})*density);
  }
`;

// Bounded apparent ripple displacement, applied only to the rendered vertex
// projection above water. Physics, shadows and material/world coordinates
// remain unchanged; no framebuffer copy or second scene render is required.
export const surfaceRefractionVertex=`
  if(surfaceRefractVisibility>.015 && surfaceRefractImmersion<.42 && cameraPosition.y>surfaceRefractLevel){
    vec4 opticalLocal=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      opticalLocal=instanceMatrix*opticalLocal;
    #endif
    vec3 opticalWorld=(modelMatrix*opticalLocal).xyz;
    float opticalDepth=surfaceRefractLevel-opticalWorld.y;
    if(opticalDepth>.015){
      float rayLength=distance(cameraPosition,opticalWorld);
      float eyeHeight=max(.02,cameraPosition.y-surfaceRefractLevel);
      float vertical=(eyeHeight+opticalDepth)/max(.02,rayLength);
      float strength=surfaceRefractVisibility*(1.-smoothstep(0.,.42,surfaceRefractImmersion))
        *smoothstep(.015,.65,opticalDepth)*(1.-smoothstep(4.,12.,rayLength))*smoothstep(.18,.60,vertical);
      if(strength>.002){
        vec2 entry=mix(opticalWorld.xz,cameraPosition.xz,opticalDepth/(opticalDepth+eyeHeight));
        float t=surfaceRefractTime;
        vec2 ripple=vec2(sin(dot(entry,vec2(2.3,1.1))-t*2.5),sin(dot(entry,vec2(-1.45,2.6))+t*1.9));
        vec3 offset=vec3(ripple.x*.038,sin(dot(entry,vec2(.9,3.1))-t*2.1)*.018,ripple.y*.038)*strength;
        gl_Position+=projectionMatrix*viewMatrix*vec4(offset,0.);
      }
    }
  }
`;
