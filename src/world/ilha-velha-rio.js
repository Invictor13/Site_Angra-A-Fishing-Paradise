import {BufferGeometry,Float32BufferAttribute,Mesh,ShaderMaterial,DoubleSide,
  Group,InstancedMesh,IcosahedronGeometry,MeshLambertMaterial,MeshStandardMaterial,MeshBasicMaterial,
  Object3D,Color,Points,PointLight,Matrix4,Quaternion,Euler,BoxGeometry,CylinderGeometry,PlaneGeometry,
  TextureLoader,SRGBColorSpace,LinearFilter,LinearMipmapLinearFilter,Vector2,Vector3,Vector4,CatmullRomCurve3,TubeGeometry,AdditiveBlending} from 'three';
import {mergeVertices,mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import fernTexUrl from '../../modelos/Ambientes/ilha-velha/mata/samambaia-xaxim.png';
import calatheaTexUrl from '../../modelos/Ambientes/ilha-velha/mata/caete-calateia.png';
import bromeliaTexUrl from '../../modelos/Ambientes/ilha-velha/mata/rasteira-bromelia.png';
import raboTexUrl from '../../modelos/Ambientes/ilha-velha/mata/rabo-de-gato.png';
import shrubTexUrl from '../../modelos/Ambientes/ilha-velha/mata/arbusto-mata.png';
import bambooTexUrl from '../../modelos/Ambientes/ilha-velha/mata/taquara-bambu.png';
import peperomiaTexUrl from '../../modelos/Ambientes/ilha-velha/mata/peperomia-listrada.png';
import palmTexUrl from '../../modelos/Ambientes/ilha-velha/mata/palmeira-jucara.png';
import barkUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-musgo.jpg';
import {getSharedTexture} from './shared-textures.js';

function loadBotanicalTex(url){
  return getSharedTexture(url,{srgb:true,repeat:false,anisotropy:4});
}

function buildCrossedCardCluster(count,w,h,tilt=0.14,hang=false){
  const parts=[];
  for(let i=0;i<count;i++){
    const p=new PlaneGeometry(w,h,1,1);
    p.translate(0,hang?-h*.46:h*.46,0);
    p.rotateX(hang?tilt:-tilt);
    p.rotateY((i/count)*Math.PI);
    const g=p.index?p.toNonIndexed():p.clone();
    p.dispose();
    parts.push(g);
  }
  const merged=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  return merged;
}
import {riverRows as rows} from './ilha-velha-aguas.js';
import {randomAt,bedHeight} from './seabed-field.js';
import {IslandCollision} from './collision.js';

export function granite(maps,coastal=false,soilMaps=null){
  const raw=new IcosahedronGeometry(1,2);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo=mergeVertices(raw);
  raw.dispose();
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    // Natural water-worn angular granite boulder sculpting (no origami facets, bold ledges & shoulders!)
    const n1=.15*Math.sin(2.4*x+1.8*z)*Math.cos(2.1*y-0.9*z);
    const n2=.095*Math.sin(4.7*z-2.3*x+1.2*y);
    const n3=.055*Math.cos(7.2*x+5.4*y-3.1*z);
    const ridge=.04*Math.abs(Math.sin(5.2*x-4.1*z));
    const wave=1+n1+n2+n3-ridge;
    const flatY=y>0?y*wave*0.76:y*wave*0.72;
    const shoulder=1+Math.max(0,-y)*0.22;
    p.setXYZ(i,x*wave*shoulder,flatY+.05*x,z*wave*shoulder);
  }
  geo.computeVertexNormals();
  const material=new MeshStandardMaterial({
    roughness:coastal?.76:.64,
    metalness:0.03,
  });
  const clock={value:0};
  material.userData.clock=clock;
  material.customProgramCacheKey=()=>coastal?'coastal-granite-pbr-v4':'river-granite-pbr-v4';
  material.onBeforeCompile=shader=>{
    const mossTex=soilMaps?.moss??null;
    shader.uniforms.granitePhoto={value:maps?.albedo??null};
    shader.uniforms.graniteNorm={value:maps?.normal??null};
    shader.uniforms.mossPhoto={value:mossTex};
    shader.uniforms.hasGranite={value:maps?.albedo?1:0};
    shader.uniforms.hasMossPhoto={value:mossTex?1:0};
    shader.uniforms.riverClock=clock;
    shader.vertexShader='varying vec3 granitePos; varying vec3 graniteWorldN; varying float localH;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      granitePos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      graniteWorldN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
      localH=position.y;
    `);
    shader.fragmentShader='uniform sampler2D granitePhoto, graniteNorm, mossPhoto; uniform float hasGranite; uniform float hasMossPhoto; uniform float riverClock; varying vec3 granitePos; varying vec3 graniteWorldN; varying float localH;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 st=granitePos*.62;
      vec3 aw=abs(graniteWorldN);
      vec3 w=aw*aw/(dot(aw,aw)+0.001);
      vec3 grain=hasGranite>.5
        ? texture2D(granitePhoto,st.yz).rgb*w.x+texture2D(granitePhoto,st.xz).rgb*w.y+texture2D(granitePhoto,st.xy).rgb*w.z
        : vec3(.42,.40,.36);
      vec3 fineG=hasGranite>.5
        ? texture2D(granitePhoto,st.xz*2.4+vec2(.31,.17)).rgb
        : vec3(.42,.40,.36);
      vec3 mossReal=hasMossPhoto>.5
        ? texture2D(mossPhoto,st.yz*0.95).rgb*w.x+texture2D(mossPhoto,st.xz*0.95).rgb*w.y+texture2D(mossPhoto,st.xy*0.95).rgb*w.z
        : vec3(.14,.22,.05);
      float topFace=clamp(graniteWorldN.y,0.,1.);
      // Organic breakup (NOTE: avoid GLSL reserved keyword 'patch' which kills WebGL2 compilation!)
      float nA=sin(granitePos.x*0.95+granitePos.z*0.85+fineG.r*2.8)*cos(granitePos.z*0.75-granitePos.x*0.65);
      float nB=sin(granitePos.x*2.7-granitePos.z*2.2+grain.g*3.5);
      float mossPatch=nA*.58+nB*.42;
      // High-contrast crisp Atlantic Forest granite (warm grey-ochre + dark quartz fissures)
      vec3 rockBase=diffuseColor.rgb*(.38+2.55*grain)*mix(vec3(.82,.76,.68),vec3(1.18,1.08,.94),fineG.r);
      float crevice=smoothstep(.06,.38,grain.g*.7+fineG.r*.3);
      float strata=0.88+0.18*sin(granitePos.y*4.2+grain.r*3.5);
      rockBase*=(.56+.58*crevice)*strata;
      // Pale grey-green lichens on drier upper faces
      float lichen=smoothstep(.26,.78,topFace*.58+mossPatch*.38+fineG.g*.40)*smoothstep(.05,.46,localH);
      rockBase=mix(rockBase,vec3(.50,.52,.44)*(.55+grain.g*.8),lichen*.34);
      // Real photographic velvety dark-olive moss/limo creeping over tops, crevices & humid flanks!
      float mossMask=smoothstep(.30,.86,topFace*.68+mossPatch*.36+grain.g*.48)*smoothstep(-.10,.30,localH);
      vec3 mossCol=mix(mossReal*vec3(0.76,0.92,0.52),vec3(.11,.20,.04)*(.65+grain.g*1.15),hasMossPhoto>.5?.28:.85);
      rockBase=mix(rockBase,mossCol,mossMask*${coastal?'.18':'.86'});
      ${coastal?'diffuseColor.rgb=rockBase;':`
      // Rich glistening wet algae/limo collar hugging the waterfall waterline & splash zones
      float wetZone=1.-smoothstep(-.22,.48+.18*nA,localH);
      vec3 limoCol=mix(vec3(.05,.15,.032)*(.55+grain.g*1.35),mossReal*vec3(0.45,0.68,0.28),hasMossPhoto>.5?.62:0.);
      rockBase=mix(rockBase,limoCol,wetZone*.76*(.42+.58*topFace));
      rockBase*=mix(vec3(1.),vec3(.38,.44,.38),wetZone*.68);
      // Organic non-grid shimmering caustic light on wet submerged stone faces
      vec2 cu1=granitePos.xz*0.62+vec2(riverClock*0.04,-riverClock*0.03);
      vec2 g1=hasGranite>.5?texture2D(graniteNorm,cu1).rg-.5:vec2(0.);
      float caustic=pow(max(0.0001,clamp(1.-length(g1)*3.6,0.,1.)),3.5);
      rockBase+=vec3(.34,.42,.24)*caustic*smoothstep(.15,.95,topFace)*wetZone*.48;
      diffuseColor.rgb=rockBase;
      `}
    `)
      .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Real triplanar granite normal-map relief + moss micro-bump (eliminates smooth blurry rock blobs!)
      if(hasGranite>.5){
        vec3 bSt=granitePos*0.68;
        vec3 bAw=abs(graniteWorldN);
        vec3 bW=bAw*bAw/(dot(bAw,bAw)+0.001);
        vec2 nX=texture2D(graniteNorm,bSt.yz).xy*2.-1.;
        vec2 nY=texture2D(graniteNorm,bSt.xz).xy*2.-1.;
        vec2 nZ=texture2D(graniteNorm,bSt.xy).xy*2.-1.;
        vec3 rockBump=bW.x*vec3(0.,nX.y,nX.x)+bW.y*vec3(nY.x,0.,nY.y)+bW.z*vec3(nZ.x,nZ.y,0.);
        vec2 fN=texture2D(graniteNorm,bSt.xz*2.6+vec2(0.19,0.47)).xy*2.-1.;
        rockBump+=vec3(fN.x,0.,fN.y)*0.42*bW.y;
        float mBumpW=hasMossPhoto>.5?smoothstep(.25,.75,graniteWorldN.y)*0.65:0.;
        if(mBumpW>0.01){
          float m0=dot(texture2D(mossPhoto,bSt.xz*1.35).rgb,vec3(.3,.55,.15));
          float mR=dot(texture2D(mossPhoto,bSt.xz*1.35+vec2(0.012,0.)).rgb,vec3(.3,.55,.15));
          float mD=dot(texture2D(mossPhoto,bSt.xz*1.35+vec2(0.,0.012)).rgb,vec3(.3,.55,.15));
          rockBump+=clamp(vec3(m0-mR,0.,m0-mD)*14.0,-0.85,0.85)*mBumpW;
        }
        vec3 vB=mat3(viewMatrix)*(rockBump*0.72);
        normal=normalize(normal+vB-normal*dot(normal,vB));
      }
    `)
      .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      ${coastal?'':`
      float rWet=1.-smoothstep(-.18,.38,localH);
      float rMoss=smoothstep(.42,.85,graniteWorldN.y)*smoothstep(.08,.35,localH);
      roughnessFactor=mix(roughnessFactor,.88,rMoss*.65);
      roughnessFactor=mix(roughnessFactor,.09,rWet*.92);
      `}
    `);
  };
  return {geo,material};
}

// Sculpted 3D velvet moss/limo cushion caps resting on hero emergent waterfall boulders!
function mossCushions(sites,soilMaps){
  if(!sites.length)return null;
  const raw=new IcosahedronGeometry(1,2);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo=mergeVertices(raw);
  raw.dispose();
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const tuft=0.09*Math.sin(6.5*x+4.2*z)+0.06*Math.cos(9.1*z-5.8*x);
    const py=y>0?(y*0.32+tuft):(y*0.18);
    p.setXYZ(i,x*(1+tuft*0.5),py,z*(1+tuft*0.5));
  }
  geo.computeVertexNormals();
  const mat=new MeshLambertMaterial({
    color:0x6f9638,
    map:soilMaps?.moss??null,
  });
  mat.customProgramCacheKey=()=>'boulder-moss-cap-3d';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.mTex={value:soilMaps?.moss??null};
    shader.uniforms.hasM={value:soilMaps?.moss?1:0};
    shader.vertexShader='varying vec3 mPos; varying vec3 mN;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      mPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      mN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
    `);
    shader.fragmentShader='uniform sampler2D mTex; uniform float hasM; varying vec3 mPos; varying vec3 mN;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 mc=hasM>.5?texture2D(mTex,mPos.xz*1.45).rgb:vec3(.24,.36,.09);
      float damp=smoothstep(-0.2,0.8,mN.y);
      diffuseColor.rgb=mix(mc*vec3(0.55,0.78,0.28),mc*vec3(0.95,1.25,0.52),damp)*0.95;
    `)
      .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      if(hasM>.5){
        float c0=dot(texture2D(mTex,mPos.xz*2.1).rgb,vec3(.3,.55,.15));
        float cR=dot(texture2D(mTex,mPos.xz*2.1+vec2(0.015,0.)).rgb,vec3(.3,.55,.15));
        float cD=dot(texture2D(mTex,mPos.xz*2.1+vec2(0.,0.015)).rgb,vec3(.3,.55,.15));
        vec3 mb=mat3(viewMatrix)*clamp(vec3(c0-cR,0.,c0-cD)*16.0,-0.9,0.9);
        normal=normalize(normal+mb-normal*dot(normal,mb));
      }
    `);
  };
  const mesh=new InstancedMesh(geo,mat,sites.length);
  const obj=new Object3D(),col=new Color();
  sites.forEach(([x,y,z,rx,ry,rz,yaw],i)=>{
    obj.position.set(x,y,z);
    obj.rotation.set(0.08*Math.sin(i*1.7),yaw,0.08*Math.cos(i*2.1));
    obj.scale.set(rx,ry,rz);
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
    col.setHex(i%3===0?0x7fa63d:i%2?0x5c802c:0x6d9134);
    mesh.setColorAt(i,col);
  });
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  mesh.computeBoundingSphere();
  mesh.receiveShadow=true;
  mesh.name='Ilha Velha · Limo 3D Pedras';
  return mesh;
}

// Smooth water-worn riverbed pebbles & cobbles clustered organically in shallow water (ref #1 & 04-cachoeiras.png)
function riverbedPebbles(sites,maps){
  if(!sites.length)return null;
  const raw=new IcosahedronGeometry(.5,1);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo=mergeVertices(raw);
  raw.dispose();
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const n=1+.11*Math.sin(3.8*x+2.4*z)+.08*Math.cos(3.2*y-2.1*x);
    p.setXYZ(i,x*n*1.24,y*n*.82,z*n*.96);
  }
  geo.computeVertexNormals();
  const clock={value:0};
  const mat=new MeshLambertMaterial({});
  mat.userData.clock=clock;
  mat.customProgramCacheKey=()=>'river-pebbles-caustic-v2';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.riverClock=clock;
    shader.uniforms.pebbleTex={value:maps?.albedo??null};
    shader.uniforms.pebbleNorm={value:maps?.sandNormal??null};
    shader.uniforms.hasTex={value:maps?.albedo?1:0};
    shader.vertexShader='varying vec3 pebPos; varying float pebTop;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      pebPos=(instanceMatrix*vec4(position,1.)).xyz;
      pebTop=normal.y;
    `);
    shader.fragmentShader='uniform float riverClock; uniform sampler2D pebbleTex, pebbleNorm; uniform float hasTex; varying vec3 pebPos; varying float pebTop;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 g=hasTex>.5?texture2D(pebbleTex,pebPos.xz*.78).rgb:vec3(.5);
      // Warm earthy river-pebble variation instead of uniform blue-green discs
      diffuseColor.rgb*=.52+g*1.25;
      // True organic non-grid underwater caustic shimmer driven by dual scrolling normal maps
      vec2 u1=pebPos.xz*0.36+vec2(riverClock*0.032,-riverClock*0.025);
      vec2 u2=mat2(0.76,-0.65,0.65,0.76)*pebPos.xz*0.51+vec2(-riverClock*0.041,riverClock*0.029);
      vec2 n1=hasTex>.5?texture2D(pebbleNorm,u1).rg-.5:vec2(0.);
      vec2 n2=hasTex>.5?texture2D(pebbleNorm,u2).rg-.5:vec2(0.);
      float ridge=pow(max(0.0001,clamp(1.-abs(n1.x+n2.y)*2.8,0.,1.)),4.2);
      diffuseColor.rgb+=vec3(.56,.62,.30)*ridge*smoothstep(.10,.95,pebTop)*.88;
    `);
  };
  // Rich natural river cobble palette (warm ochre, golden quartz, slate grey, dark basalt, earthy brown)
  const palette=[0x8e7c63,0x615a50,0xa69070,0x49453e,0x7d6548,0x6b6c5a,0x998c78,0x544b40];
  const mesh=new InstancedMesh(geo,mat,sites.length);
  const obj=new Object3D(),col=new Color();
  sites.forEach(([x,y,z,sx,sy,sz],i)=>{
    obj.position.set(x,y,z);
    obj.rotation.set((randomAt(i,1,931)-.5)*.38,randomAt(i,2,932)*Math.PI*2,(randomAt(i,3,933)-.5)*.38);
    obj.scale.set(sx,sy,sz);
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
    col.setHex(palette[i%palette.length]);
    mesh.setColorAt(i,col);
  });
  mesh.receiveShadow=true;
  mesh.userData.clock=clock;
  mesh.name='Ilha Velha · Seixos do Rio';
  return mesh;
}

// Real photorealistic tropical broadleafs (caete-calateia.png) clustering around wet banks & temple stilts!
function tropicalBroadleafs(sites){
  if(!sites.length)return null;
  const geo=buildCrossedCardCluster(2,1.55,1.45,0.12,false);
  const tex=loadBotanicalTex(calatheaTexUrl);
  const mat=new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide});
  const mesh=new InstancedMesh(geo,mat,sites.length);
  const obj=new Object3D(),col=new Color();
  sites.forEach(([x,y,z,s],i)=>{
    obj.position.set(x,y-.08,z);
    obj.rotation.y=randomAt(i,1,961)*Math.PI*2;
    obj.scale.setScalar((s??1.0)*(0.75+randomAt(i,2,962)*.42));
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
    col.setHex(i%2?0xdbe8cc:0xf2f7e8);
    mesh.setColorAt(i,col);
  });
  mesh.receiveShadow=true;
  mesh.name='Ilha Velha · Taiobas Cachoeira';
  return mesh;
}

// Real photorealistic hanging rainforest foliage (rabo-de-gato.png) draping rock walls & waterfall cliffs!
function hangingVines(sites){
  if(!sites.length)return null;
  const geo=buildCrossedCardCluster(2,1.15,2.2,0.08,true);
  const tex=loadBotanicalTex(raboTexUrl);
  const mat=new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide});
  const mesh=new InstancedMesh(geo,mat,sites.length);
  const obj=new Object3D();
  sites.forEach(([x,y,z,s],i)=>{
    obj.position.set(x,y,z);
    obj.rotation.y=randomAt(i,1,971)*Math.PI*2;
    obj.scale.setScalar((s??1.0)*(0.8+randomAt(i,2,972)*.55));
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.name='Ilha Velha · Cipos Cachoeira';
  return mesh;
}

// Real photorealistic Atlantic Forest shrub clusters (arbusto-mata.png) covering bare valley slopes around Lago da Mata & temple!
function waterfallShrubs(sites){
  if(!sites.length)return null;
  const geo=buildCrossedCardCluster(3,2.15,1.85,0.16,false);
  const tex=loadBotanicalTex(shrubTexUrl);
  const mat=new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide});
  const mesh=new InstancedMesh(geo,mat,sites.length);
  const obj=new Object3D(),col=new Color();
  sites.forEach(([x,y,z,s],i)=>{
    obj.position.set(x,y,z);
    obj.rotation.y=randomAt(i,1,981)*Math.PI*2;
    obj.scale.setScalar((s??1.0)*(0.85+randomAt(i,2,982)*.55));
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
    col.setHex(i%3===0?0xcde2b8:i%2?0xe4f0d5:0xb8d4a4);
    mesh.setColorAt(i,col);
  });
  mesh.receiveShadow=true;
  mesh.name='Ilha Velha · Arbustos Cachoeira';
  return mesh;
}

// Graceful Atlantic Forest bamboo clumps (taquara-bambu.png) accenting waterfall flanks & temple ridge (07-cachoeira-templinho-conceito.jpg)
function waterfallBamboo(sites){
  if(!sites.length)return null;
  const geo=buildCrossedCardCluster(2,2.4,4.4,0.08,false);
  const tex=loadBotanicalTex(bambooTexUrl);
  const mat=new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide});
  const mesh=new InstancedMesh(geo,mat,sites.length);
  const obj=new Object3D();
  sites.forEach(([x,y,z,s],i)=>{
    obj.position.set(x,y,z);
    obj.rotation.y=randomAt(i,1,991)*Math.PI*2;
    obj.scale.setScalar((s??1.0)*(0.82+randomAt(i,2,992)*.48));
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.receiveShadow=true;
  mesh.name='Ilha Velha · Bambus Cachoeira';
  return mesh;
}

// Real photorealistic bromeliad & maidenhair fern clusters (rasteira-bromelia.png) clinging to mossy boulders!
function bromeliads(sites){
  const geo=buildCrossedCardCluster(2,1.45,0.92,0.10,false);
  const tex=loadBotanicalTex(bromeliaTexUrl);
  const mesh=new InstancedMesh(geo,new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide}),sites.length);
  const obj=new Object3D();
  sites.forEach(([x,y,z],i)=>{
    obj.position.set(x,y-.12,z);
    obj.rotation.set(.10*Math.sin(i),i*2.1,.10*Math.cos(i));
    obj.scale.setScalar(.82+randomAt(i,3,871)*.52);
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.receiveShadow=true;
  return mesh;
}

// Lush striped peperomia groundcover (peperomia-listrada.png) hugging wet rocks, banks & temple stilts!
function peperomias(sites){
  if(!sites.length)return null;
  const geo=buildCrossedCardCluster(2,1.08,0.68,0.18,false);
  const tex=loadBotanicalTex(peperomiaTexUrl);
  const mesh=new InstancedMesh(geo,new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide}),sites.length);
  const obj=new Object3D(),col=new Color();
  sites.forEach(([x,y,z,s],i)=>{
    obj.position.set(x,y-.08,z);
    obj.rotation.set(.08*Math.sin(i),randomAt(i,1,1301)*Math.PI*2,.08*Math.cos(i));
    obj.scale.setScalar((s??1.0)*(0.72+randomAt(i,2,1302)*.52));
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
    col.setHex(i%2?0xddeed2:0xf0f8e8);
    mesh.setColorAt(i,col);
  });
  mesh.receiveShadow=true;
  mesh.computeBoundingSphere();
  mesh.name='Ilha Velha · Peperomias Cachoeira';
  return mesh;
}

// Full 3D Atlantic Forest Juçara palms (curved slender ringed trunk + 12 arching V-pleated fronds!)
function riverPalms(sites,barkTex=null){
  if(!sites.length)return null;
  const grp=new Group();
  grp.name='Ilha Velha · Palmeiras Cachoeira';
  const trunkCurve=new CatmullRomCurve3([
    new Vector3(0,-2.15,0),
    new Vector3(0.05,-0.35,0.01),
    new Vector3(0.32,2.4,0.08),
    new Vector3(0.75,5.3,0.16),
    new Vector3(1.05,7.8,0.22),
  ]);
  const trunkGeo=new TubeGeometry(trunkCurve,12,0.145,6,false);
  const tp=trunkGeo.attributes.position;
  for(let vi=0;vi<tp.count;vi++){
    const y=tp.getY(vi);
    const t=Math.max(0,Math.min(1,(y+2.15)/9.95));
    const c=trunkCurve.getPointAt(t);
    const flare=y<0.2?Math.max(0,0.2-y)*0.22:0;
    const taper=1.42-0.70*t+flare+Math.sin(t*32.0)*0.036;
    tp.setXYZ(vi,c.x+(tp.getX(vi)-c.x)*taper,c.y+(tp.getY(vi)-c.y)*taper,c.z+(tp.getZ(vi)-c.z)*taper);
  }
  trunkGeo.computeVertexNormals();
  const resolvedBark=barkTex??getSharedTexture(barkUrl,{srgb:true,repeat:true,anisotropy:4});
  const trunkMat=new MeshLambertMaterial({color:0xb8a48c,...(resolvedBark?{map:resolvedBark}:{})});
  const trunks=new InstancedMesh(trunkGeo,trunkMat,sites.length);

  const frondParts=[];
  const tiers=[
    {count:4,len:2.75,wid:1.12,pitch:0.42,droop:0.62},
    {count:5,len:3.35,wid:1.30,pitch:0.96,droop:1.12},
    {count:3,len:2.95,wid:1.18,pitch:1.42,droop:1.34},
  ];
  for(let ti=0;ti<tiers.length;ti++){
    const tier=tiers[ti];
    for(let f=0;f<tier.count;f++){
      const yaw=(f/tier.count)*Math.PI*2+ti*0.68;
      const fg=new PlaneGeometry(tier.wid,tier.len,2,5);
      const fp=fg.attributes.position;
      for(let vi=0;vi<fp.count;vi++){
        const lx=fp.getX(vi);
        const ly=fp.getY(vi)+tier.len*0.5;
        const u=ly/tier.len;
        fp.setXYZ(vi,lx,ly,tier.droop*u*u+Math.abs(lx)*0.16*(0.4+0.6*u));
      }
      fg.rotateX(tier.pitch);
      fg.rotateY(yaw);
      fg.translate(1.05,7.70,0.22);
      fg.computeVertexNormals();
      const g=fg.index?fg.toNonIndexed():fg.clone();
      fg.dispose();
      for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
      frondParts.push(g);
    }
  }
  const crownGeo=mergeGeometries(frondParts);
  for(const g of frondParts)g.dispose();
  const tex=loadBotanicalTex(palmTexUrl);
  const crowns=new InstancedMesh(crownGeo,new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide}),sites.length);
  const obj=new Object3D(),col=new Color();
  sites.forEach(([x,y,z,s],i)=>{
    obj.position.set(x,y-.45,z);
    obj.rotation.set((randomAt(i,1,1311)-0.5)*0.08,randomAt(i,2,1312)*Math.PI*2,(randomAt(i,3,1313)-0.5)*0.08);
    obj.scale.setScalar((s??1.0)*(0.86+randomAt(i,4,1314)*0.30));
    obj.updateMatrix();
    trunks.setMatrixAt(i,obj.matrix);
    crowns.setMatrixAt(i,obj.matrix);
    col.setHex(i%3===0?0xcce2a8:i%2?0xe0f0c6:0xb6d290);
    crowns.setColorAt(i,col);
  });
  trunks.receiveShadow=true;
  crowns.receiveShadow=true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  trunks.name='Ilha Velha · Troncos Palmeiras Cachoeira';
  crowns.name='Ilha Velha · Copas Palmeiras Cachoeira';
  grp.add(trunks,crowns);
  return grp;
}

// Rustic river crossing bridge, damp log-rail lakeside boardwalk, and waterfall stilt temple/lookout (ref. 04-cachoeiras.png).
function waterfallStructures(forest,maps,riverRoot,soilMaps=null){
  const {origin:O,forward:F,sea,survey}=forest;
  const solidGroup=new Group();
  const toWorld=new Matrix4();
  const anchor=new Vector3(O.x-46*F.x+429*F.z,sea,O.z-46*F.z-429*F.x);
  const rootYaw=Math.atan2(-F.x,-F.z);
  toWorld.makeRotationY(rootYaw);
  toWorld.setPosition(anchor);
  solidGroup.matrixAutoUpdate=false;
  solidGroup.matrix.copy(toWorld);

  const cube=new BoxGeometry().toNonIndexed();
  const cyl=new CylinderGeometry(1,1,1,7,1).toNonIndexed();
  const mat=new Matrix4(),rot=new Quaternion(),scl=new Vector3(),pt=new Vector3(),col=new Color(),eul=new Euler();
  const upVec=new Vector3(0,1,0),dirVec=new Vector3();
  const batches={
    wood:{pos:[],col:[],uv:[]},
    bark:{pos:[],col:[],uv:[]},
    roof:{pos:[],col:[],uv:[]},
    stone:{pos:[],col:[],uv:[]},
    glow:{pos:[],col:[],uv:[]},
    solid:{pos:[],col:[],uv:[]},
  };
  function pushGeo(key,src,matrix,hex,uvScaleU=.5,uvScaleV=.5){
    const b=batches[key];
    col.setHex(hex);
    const {position,uv}=src.attributes;
    for(let i=0;i<position.count;i++){
      pt.fromBufferAttribute(position,i).applyMatrix4(matrix);
      b.pos.push(pt.x,pt.y,pt.z);
      b.col.push(col.r,col.g,col.b);
      b.uv.push(uv.getX(i)*uvScaleU,uv.getY(i)*uvScaleV);
    }
  }
  function addBox(key,u,y,v,w,h,d,hex,rz=0,rx=0,yaw=0){
    mat.compose(pt.set(u,y,-v),rot.setFromEuler(eul.set(rx,yaw,rz,'YXZ')),scl.set(w,h,d));
    pushGeo(key,cube,mat,hex,w*.5,h*.5);
  }
  // Round rustic log between two local points (u0,y0,v0) -> (u1,y1,v1)
  function addLog(key,u0,y0,v0,u1,y1,v1,r,hex){
    dirVec.set(u1-u0,y1-y0,-(v1-v0));
    const len=dirVec.length();
    if(len<0.01)return;
    dirVec.divideScalar(len);
    rot.setFromUnitVectors(upVec,dirVec);
    mat.compose(pt.set((u0+u1)*.5,(y0+y1)*.5,( -(v0+v1)*.5 )),rot,scl.set(r,len,r));
    pushGeo(key,cyl,mat,hex,r*4,len*.6);
  }
  const hAt=(u,v)=>{
    pt.set(u,0,-v).applyMatrix4(toWorld);
    return survey(pt.x,pt.z);
  };
  // Warm damp weathered cedar palette (brightened to compensate for dark madeiraLimo/sapeMusgo maps — zero black-out planks!)
  const woodMain=0xf2dfc8,woodWet=0xcbb8a2,woodLight=0xfff0dc,woodDark=0x9e8870,mossBark=0xbac490,white=0xffffff;
  const roofA=0xd6c0a4,roofMoss=0xaebb88,roofTrim=0x9a846c,altarStone=0x8a867c,goldGlow=0xffcf78;
  const hMax=(u,v,pad=1.15)=>Math.max(
    hAt(u,v),hAt(u+pad,v),hAt(u-pad,v),hAt(u,v+pad),hAt(u,v-pad)
  );

  // Helper to build a damp rustic plank deck with thick round log posts, optional X-braced pilings, & two-tier pole railings.
  function walkway(nodes,width,stepLen=.50,braceTall=false,skipEndRailSide=0){
    for(let s=1;s<nodes.length;s++){
      const [u0,v0,y0]=nodes[s-1],[u1,v1,y1]=nodes[s];
      const len=Math.hypot(u1-u0,v1-v0);
      const count=Math.max(2,Math.ceil(len/stepLen));
      const yaw=Math.atan2(u1-u0,-(v1-v0));
      const pitch=-Math.atan2(y1-y0,len);
      const nx=-(v1-v0)/len,nz=(u1-u0)/len;
      let prevPiling=null;
      // Solid collision deck for the whole segment
      addBox('solid',(u0+u1)*.5,(y0+y1)*.5-.08,(v0+v1)*.5,width,.16,Math.hypot(len,y1-y0)+.18,white,0,pitch,yaw);
      for(let i=0;i<count;i++){
        const t=(i+.5)/count;
        const u=u0+(u1-u0)*t,v=v0+(v1-v0)*t,y=y0+(y1-y0)*t;
        const jit=(randomAt(s,i,911)-.5)*.014;
        // Subtle damp-wood variation (all dark weathered cedar, zero green/beige zebra striping!)
        const tone=i%5===0?woodDark:i%3===0?woodWet:i%2?woodMain:woodLight;
        addBox('wood',u,y-.065+jit,v,width,.12,len/count-.024,tone,jit*.6,pitch,yaw);
        if(i%5===0 || i===count-1){
          const pair=[];
          for(const side of [-1,1]){
            const pu=u+nx*side*(width*.5-.09),pv=v+nz*side*(width*.5-.09);
            const groundY=Math.min(y-.55,hAt(pu,pv)-.55);
            const postLean=(randomAt(s+i,side,912)-.5)*.04;
            const pilingR=braceTall?.118:.095;
            // Lower piling + mossy wet base collar + upper railing log post
            addLog('bark',pu,groundY,pv,pu,y-.02,pv,pilingR,woodWet);
            addLog('bark',pu,y-.02,pv,pu+postLean,y+.96,pv+postLean,.082,i%2?mossBark:woodMain);
            pair.push({u:pu,v:pv,top:y-.22,bot:groundY});
          }
          // Cross X-bracing under tall river bridge spans (matching the stilt temple craft!)
          if(braceTall && pair.length===2){
            const [a,b]=pair;
            const dropH=a.top-Math.max(a.bot,b.bot);
            if(dropH>1.35){
              const yLow=a.top-Math.min(dropH-.35,2.4);
              addLog('bark',a.u,yLow,a.v,b.u,a.top,b.v,.052,woodDark);
              addLog('bark',b.u,yLow,b.v,a.u,a.top,a.v,.052,woodDark);
            }
            if(prevPiling){
              const pDrop=a.top-Math.max(prevPiling[0].bot,a.bot);
              if(pDrop>1.55){
                const yLow=a.top-Math.min(pDrop-.35,2.4);
                addLog('bark',prevPiling[0].u,yLow,prevPiling[0].v,a.u,a.top,a.v,.048,woodDark);
                addLog('bark',prevPiling[1].u,yLow,prevPiling[1].v,b.u,a.top,b.v,.048,woodDark);
              }
            }
            prevPiling=pair;
          }
        }
      }
      // Side stringer beams and two horizontal round rustic pole rails
      const span3d=Math.hypot(len,y1-y0)+.12;
      for(const side of [-1,1]){
        // Leave clean open exit on the last boardwalk segment where the temple staircase meets!
        if(skipEndRailSide===side && s===nodes.length-1)continue;
        const off=side*(width*.5-.09);
        const mu0=u0+nx*off,mv0=v0+nz*off,mu1=u1+nx*off,mv1=v1+nz*off;
        addBox('wood',(mu0+mu1)*.5,(y0+y1)*.5-.16,(mv0+mv1)*.5,.14,.18,span3d,woodDark,0,pitch,yaw);
        addLog('bark',mu0,y0+.44,mv0,mu1,y1+.44,mv1,.046,woodMain);
        addLog('bark',mu0,y0+.87,mv0,mu1,y1+.87,mv1,.060,mossBark);
      }
    }
  }

  // 1. Ponte Rústica sobre o Rio (165, 198.5 -> 165, 215.5) with sturdy X-braced pilings over the gorge
  const northLandY=Math.max(6.82,hMax(165,198.5,1.25)+0.32);
  walkway([[165,198.5,northLandY],[165,203,7.18],[165,207,7.32],[165,211,7.15],[165,215.5,6.88]],2.18,.44,true);

  // 1b. Clear, elevated, zero-clipping wooden bridgehead & trail access ramps!
  {
    const landU=165, landV=198.5, landY=northLandY;
    // Welcoming north bridgehead platform joining Ramp A (west), Ramp B (east/oeste trail) and the bridge smoothly
    addBox('wood',landU,landY-.07,landV-.45,2.95,.14,2.55,woodMain);
    addBox('solid',landU,landY-.07,landV-.45,2.95,.14,2.55,white);
    for(const pu of [landU-1.32,landU+1.32])for(const pv of [landV-1.56,landV+.68]){
      const gf=Math.min(landY-.85,hAt(pu,pv)-.75);
      addLog('bark',pu,gf,pv,pu,landY-.02,pv,.108,woodWet);
    }
    // Rustic wooden entrance arch positioned cleanly over the SOUTH edge of the landing (facing the bridge!)
    // so NEITHER Ramp A nor Ramp B ever collides with the arch posts!
    const archV=landV+0.78;
    addLog('bark',landU-1.22,landY,archV,landU-1.22,landY+2.68,archV,.105,woodDark);
    addLog('bark',landU+1.22,landY,archV,landU+1.22,landY+2.68,archV,.105,woodDark);
    addLog('bark',landU-1.58,landY+2.62,archV,landU+1.58,landY+2.62,archV,.098,mossBark);
    addBox('roof',landU,landY+2.74,archV,3.28,.12,.92,roofMoss);
    addLog('bark',landU,landY+2.58,archV,landU,landY+2.36,archV,.02,woodDark);
    addBox('glow',landU,landY+2.22,archV,.18,.24,.18,goldGlow);
    addBox('bark',landU,landY+2.35,archV,.22,.05,.22,woodDark);
    addBox('bark',landU,landY+2.08,archV,.20,.04,.20,woodDark);

    // Ramp A: smooth elevated wooden walkway from the mangrove edge (u=154.0, v=193.2) cleanly into the west side of the landing!
    const lowStartY=Math.max(hMax(154.0,193.2,1.0)+0.20,4.85);
    const lowMidY=Math.max(hMax(159.0,195.8,1.15)+0.34,(lowStartY+landY)*0.52);
    walkway([[154.0,193.2,lowStartY],[159.0,195.8,lowMidY],[163.55,198.1,landY]],2.15,.44,true);
    // Flat entry step deck resting squarely on the dry mangrove edge
    addBox('wood',153.3,lowStartY-.08,192.9,2.35,.16,1.95,woodWet);
    addBox('solid',153.3,lowStartY-.08,192.9,2.35,.16,1.95,white);

    // Ramp B: FULL curved lakeside wooden bridge extending ALL THE WAY across the north cove
    // until it lands squarely on the dry FOREST_TRAILS 'oeste' entrance at (209.0, 187.8)!
    const bPts=[
      [166.45,198.5,landY],
      [172.0,198.8,Math.max(hMax(172.0,198.8,1.25)+0.38,landY+0.25)],
      [178.5,197.2,Math.max(hMax(178.5,197.2,1.25)+0.38,7.95)],
      [184.5,194.2,Math.max(hMax(184.5,194.2,1.0)+0.34,7.45)],
      [190.5,190.8,Math.max(hMax(190.5,190.8,1.0)+0.34,7.20)],
      [196.5,188.5,Math.max(hMax(196.5,188.5,1.0)+0.34,7.35)],
      [202.5,187.5,Math.max(hMax(202.5,187.5,1.0)+0.30,7.68)],
      [209.0,187.8,Math.max(hAt(209.0,187.8)+0.12,7.80)],
    ];
    const bEndY=bPts[bPts.length-1][2];
    walkway(bPts,2.08,.48,true);
    // Flat earthen-contact trailhead landing + gentle timber transition steps joining seamlessly onto the 'oeste' dirt trail!
    addBox('wood',209.8,bEndY-.08,187.8,2.45,.16,2.25,woodMain);
    addBox('solid',209.8,bEndY-.08,187.8,2.45,.16,2.25,white);
    const stepEndY=Math.max(hAt(212.2,187.1)+0.04,bEndY-0.32);
    walkway([[210.8,187.6,bEndY],[212.4,187.0,stepEndY]],2.02,.46,false);
    for(const pu of [208.7,210.9])for(const pv of [186.8,188.8]){
      const gf=Math.min(bEndY-.6,hAt(pu,pv)-.65);
      addLog('bark',pu,gf,pv,pu,bEndY-.02,pv,.098,woodWet);
    }
    addLog('bark',209.8,hAt(209.8,186.7)-.6,186.7,209.8,bEndY+2.35,186.7,.082,woodDark);
    addLog('bark',209.8,bEndY+2.25,186.7,209.8,bEndY+2.25,187.15,.046,woodDark);
    addBox('bark',209.8,bEndY+2.15,187.15,.20,.05,.20,woodDark);
    addBox('glow',209.8,bEndY+2.01,187.15,.15,.22,.15,goldGlow);
    addBox('bark',209.8,bEndY+1.88,187.15,.18,.04,.18,woodDark);
  }

  // 2. Passarela do Lago da Mata (04-cachoeiras foreground) — leaves clean opening on south side at end for temple stairs!
  walkway([[165,215.5,6.88],[174,215.8,6.62],[186,221.5,6.52],[199,223.0,6.48],[212,221.2,6.52],[217.5,219.5,6.58]],2.08,.48,false,1);
  // Warm rustic lantern post at the bridge/boardwalk junction guiding the eye toward the temple
  {
    const lu=165.9,lv=215.0,ly=6.88;
    addLog('bark',lu,ly,lv,lu,ly+2.35,lv,.072,woodDark);
    addLog('bark',lu,ly+2.25,lv,lu+.38,ly+2.25,lv,.046,woodDark);
    addBox('bark',lu+.38,ly+2.14,lv,.20,.05,.20,woodDark);
    addBox('glow',lu+.38,ly+2.0,lv,.15,.22,.15,goldGlow);
    addBox('bark',lu+.38,ly+1.87,lv,.18,.04,.18,woodDark);
  }

  // 3. Templinho / Palafita da Cachoeira on the cliff shoulder (zero clipping, ref. 04-cachoeiras.png)
  // Moved slightly lakeward from the steep 11.5m rock wall so stilts frame the mossy slope cleanly.
  const lanternWorldPos=new Vector3();
  {
    const cu=211.5,cv=225.5,cw=4.6,cd=4.0,ch=2.55;
    const cabinYaw=0.0; // Front (-v) faces directly across Lago da Mata & toward the waterfall vista
    // Sample real carved terrain across entire cabin footprint so deck NEVER clips into the rock slope
    let maxGround=-Infinity,minGround=Infinity;
    for(const su of [-1,0,1])for(const sv of [-1,0,1]){
      const gy=hAt(cu+su*cw*.5,cv+sv*cd*.5);
      if(gy>maxGround)maxGround=gy;
      if(gy<minGround)minGround=gy;
    }
    const cy=Math.max(8.2,maxGround+0.58);
    const stiltCols=[-1,0,1],stiltRows=[-1,1];
    const postGrid={};

    // Flat wooden stair landing joining cleanly from the boardwalk edge (no rail crossing across the steps!)
    const sx0=216.9,sv0=220.4,sy0=6.58;
    addBox('wood',217.1,sy0-.065,219.8,1.95,.13,1.55,woodMain);
    addBox('solid',217.1,sy0-.065,219.8,1.95,.13,1.55,white);
    const sx1=cu+1.55,sv1=cv-cd*.5+0.15,sy1=cy;
    const sLen=Math.hypot(sx1-sx0,sv1-sv0);
    const sYaw=Math.atan2(sx1-sx0,-(sv1-sv0));
    const snx=-(sv1-sv0)/sLen,snz=(sx1-sx0)/sLen;
    const steps=14;
    for(let i=0;i<steps;i++){
      const t=(i+0.5)/steps;
      const su=sx0+(sx1-sx0)*t;
      const sv=sv0+(sv1-sv0)*t;
      const sy=sy0+(sy1-sy0)*((i+1)/steps);
      const treadW=1.55,treadD=Math.max(0.32,sLen/steps+0.07);
      addBox('wood',su,sy-.06,sv,treadW,.11,treadD,i%3===0?woodWet:i%2?woodMain:woodLight,0,0,sYaw);
      addBox('solid',su,sy-.06,sv,treadW,.11,treadD,white,0,0,sYaw);
      if(i===0 || i===5 || i===10 || i===steps-1){
        for(const s of [-1,1]){
          const pu=su+snx*s*(treadW*.5-.08),pv=sv+snz*s*(treadW*.5-.08);
          const gf=Math.min(sy-.5,hAt(pu,pv)-.55);
          addLog('bark',pu,gf,pv,pu,sy-.02,pv,.075,woodWet);
          addLog('bark',pu,sy-.02,pv,pu,sy+.86,pv,.065,mossBark);
        }
      }
    }
    // Stair side stringers & angled round pole handrails
    for(const s of [-1,1]){
      const off=s*0.69;
      addLog('bark',sx0+snx*off,sy0-.10,sv0+snz*off,sx1+snx*off,sy1-.10,sv1+snz*off,.075,woodDark);
      addLog('bark',sx0+snx*off,sy0+.82,sv0+snz*off,sx1+snx*off,sy1+.82,sv1+snz*off,.048,woodLight);
      addLog('bark',sx0+snx*off,sy0+.44,sv0+snz*off,sx1+snx*off,sy1+.44,sv1+snz*off,.036,mossBark);
    }

    // Stilt cabin floor framing & plank deck
    addBox('wood',cu,cy-.14,cv,cw+.15,.16,cd+.15,woodDark,0,0,cabinYaw);
    addBox('solid',cu,cy-.08,cv,cw+.1,.16,cd+.1,white,0,0,cabinYaw);
    const deckPlanks=14;
    for(let i=0;i<deckPlanks;i++){
      const pv=cv-cd*.5+(i+.5)*(cd/deckPlanks);
      addBox('wood',cu,cy-.035,pv,cw+.08,.08,cd/deckPlanks-.025,i%3===0?woodWet:i%2?woodMain:woodLight);
    }

    // Heavy round stilts anchored deep in the rocky slope + iconic X-bracing (04-cachoeiras.png)
    for(const sx of stiltCols)for(const sz of stiltRows){
      const px=cu+sx*(cw*.5-.22),pz=cv+sz*(cd*.5-.22);
      const gf=Math.min(cy-0.9,hAt(px,pz)-0.85);
      postGrid[`${sx},${sz}`]={x:px,z:pz,bot:gf};
      addLog('bark',px,gf,pz,px,cy-.05,pz,.115,woodWet);
      // Mossy wet base collar
      addLog('bark',px,gf,pz,px,gf+.75,pz,.13,mossBark);
      // Upper cabin support corner/mid posts
      addLog('bark',px,cy-.02,pz,px,cy+ch,pz,.095,woodMain);
    }
    // Cross X-braces on front row, back row, and left/right sides
    const brace=(a,b)=>{
      const yTop=cy-.22;
      const yBotA=Math.max(a.bot+.55,cy-2.45);
      const yBotB=Math.max(b.bot+.55,cy-2.45);
      addLog('bark',a.x,yBotA,a.z,b.x,yTop,b.z,.052,woodDark);
      addLog('bark',b.x,yBotB,b.z,a.x,yTop,a.z,.052,woodDark);
    };
    brace(postGrid['-1,-1'],postGrid['0,-1']);
    brace(postGrid['0,-1'],postGrid['1,-1']);
    brace(postGrid['-1,1'],postGrid['0,1']);
    brace(postGrid['0,1'],postGrid['1,1']);
    brace(postGrid['-1,-1'],postGrid['-1,1']);
    brace(postGrid['1,-1'],postGrid['1,1']);

    // Front veranda railing (leaves right entry gap at x = cu+1.05..cu+2.05 for the stairs)
    const frontV=cv-cd*.5+.22;
    addLog('bark',cu-cw*.5+.22,cy+.88,frontV,cu+0.95,cy+.88,frontV,.056,woodLight);
    addLog('bark',cu-cw*.5+.22,cy+.46,frontV,cu+0.95,cy+.46,frontV,.042,mossBark);
    addBox('solid',cu-0.65,cy+.48,frontV,2.95,.96,.16,white);
    // Veranda wooden knee braces under the roof front beam
    for(const sx of [-1,0,1]){
      const px=cu+sx*(cw*.5-.22);
      addLog('bark',px,cy+ch-.55,frontV,px+(sx===0?0:-sx*.45),cy+ch-.05,frontV,.055,woodDark);
      addLog('bark',px,cy+ch-.50,frontV,px,cy+ch-.05,frontV+.45,.05,woodDark);
    }
    // Front veranda bench facing the waterfall
    addBox('wood',cu-1.15,cy+.46,cv-1.25,1.55,.08,.44,woodMain);
    addLog('bark',cu-1.75,cy,cv-1.25,cu-1.75,cy+.44,cv-1.25,.055,woodWet);
    addLog('bark',cu-0.55,cy,cv-1.25,cu-0.55,cy+.44,cv-1.25,.055,woodWet);

    // Back sanctuary walls (vertical weathered planks, open doorway toward veranda, mullioned side window)
    const wallFrontV=cv-cd*.5+1.45; // Leaves a 1.45m deep open veranda facing the falls
    const backV=cv+cd*.5-.18;
    const roomW=cw-.34;
    // Solid back wall
    addBox('wood',cu,cy+ch*.5,backV,roomW,ch,.14,woodMain);
    addBox('solid',cu,cy+ch*.5,backV,roomW,ch,.16,white);
    for(let i=0;i<12;i++){
      const wx=cu-roomW*.5+(i+.5)*(roomW/12);
      addBox('wood',wx,cy+ch*.5,backV-.06,roomW/12-.02,ch-.04,.05,i%3===0?woodWet:i%2?woodLight:woodMain);
    }
    // Side walls (left has mullioned window like 04-cachoeiras.png; right is weathered plank wall)
    const sideLen=backV-wallFrontV;
    const sideMidV=(backV+wallFrontV)*.5;
    for(const side of [-1,1]){
      const sx=cu+side*(cw*.5-.18);
      if(side===1){
        addBox('wood',sx,cy+ch*.5,sideMidV,.14,ch,sideLen,woodMain);
        addBox('solid',sx,cy+ch*.5,sideMidV,.16,ch,sideLen,white);
      }else{
        // Left wall with framed square window looking out along the boardwalk
        addBox('wood',sx,cy+.52,sideMidV,.14,1.04,sideLen,woodWet);
        addBox('wood',sx,cy+2.20,sideMidV,.14,.70,sideLen,woodMain);
        addBox('wood',sx,cy+1.45,wallFrontV+.42,.14,.86,.84,woodMain);
        addBox('wood',sx,cy+1.45,backV-.42,.14,.86,.84,woodMain);
        // Window cross mullions, sill & warm glowing interior pane (cozy hero sanctuary detail!)
        addBox('bark',sx,cy+1.04,sideMidV,.22,.07,.95,woodDark);
        addBox('bark',sx,cy+1.88,sideMidV,.22,.07,.95,woodDark);
        addBox('glow',sx+0.08,cy+1.46,sideMidV,.04,.78,.82,0xffc970);
        addLog('bark',sx,cy+1.04,sideMidV,sx,cy+1.86,sideMidV,.028,woodDark);
        addLog('bark',sx,cy+1.45,sideMidV-.44,sx,cy+1.45,sideMidV+.44,.028,woodDark);
        addBox('solid',sx,cy+ch*.5,sideMidV,.16,ch,sideLen,white);
      }
      // Side veranda open railings
      addLog('bark',sx,cy+.88,frontV,sx,cy+.88,wallFrontV,.054,woodLight);
      addLog('bark',sx,cy+.46,frontV,sx,cy+.46,wallFrontV,.040,mossBark);
      addBox('solid',sx,cy+.48,(frontV+wallFrontV)*.5,.16,.96,wallFrontV-frontV,white);
    }
    // Front sanctuary wall with centered open doorway (1.15m wide)
    const doorHalf=.58,wingW=(roomW*.5-doorHalf);
    for(const side of [-1,1]){
      const wx=cu+side*(doorHalf+wingW*.5);
      addBox('wood',wx,cy+ch*.5,wallFrontV,wingW,ch,.14,woodMain);
      addBox('solid',wx,cy+ch*.5,wallFrontV,wingW,ch,.16,white);
      addLog('bark',cu+side*doorHalf,cy,wallFrontV,cu+side*doorHalf,cy+2.05,wallFrontV,.068,woodDark);
    }
    // Door lintel & transom board
    addBox('wood',cu,cy+2.30,wallFrontV,doorHalf*2+.16,.50,.14,woodWet);
    addLog('bark',cu-doorHalf-.08,cy+2.05,wallFrontV,cu+doorHalf+.08,cy+2.05,wallFrontV,.072,woodDark);

    // Gable wall triangles (front & back eaves)
    const rPitch=.46,rRise=(cw*.5)*Math.tan(rPitch);
    for(const gv of [wallFrontV,backV]){
      for(let k=1;k<=4;k++){
        const t=k/5;
        const w=roomW*(1-t);
        addBox('wood',cu,cy+ch+rRise*t,gv,w,rRise*.24,.12,k%2?woodMain:woodWet);
      }
    }
    // Front veranda header beam & timber rafters
    addLog('bark',cu-cw*.5-.15,cy+ch,frontV,cu+cw*.5+.15,cy+ch,frontV,.095,roofTrim);
    addLog('bark',cu-cw*.5-.15,cy+ch,backV,cu+cw*.5+.15,cy+ch,backV,.095,roofTrim);
    // Two-slope weathered mossy roof with generous overhang + ridge beam
    const rHalf=cw*.5+.68,rDepth=cd+1.15;
    for(const s of [-1,1]){
      const slabLen=rHalf/Math.cos(rPitch)+.14;
      const midX=cu+s*rHalf*.5;
      const midY=cy+ch+rRise+.06-rHalf*.5*Math.tan(rPitch);
      addBox('roof',midX,midY,cv,slabLen,.14,rDepth,s<0?roofA:roofMoss,-s*rPitch);
      // Exposed rustic eaves rafters along the underside
      for(let i=-2;i<=2;i++){
        const rz=cv+i*(rDepth*.21);
        addBox('bark',midX,midY-.11,rz,slabLen-.05,.09,.09,roofTrim,-s*rPitch);
      }
      // Subtle mossy shingle courses + exposed fascia boards framing the gable ends (hero detail!)
      for(let k=0;k<4;k++){
        const f=.16+k*.24;
        const sx=cu+s*rHalf*f;
        const sy=cy+ch+rRise+.14-rHalf*f*Math.tan(rPitch);
        addBox('roof',sx,sy,cv+(k%2-.5)*.28,.48,.06,rDepth*.86,k%2?roofMoss:roofA,-s*rPitch);
      }
      addBox('bark',midX,midY-.02,cv-rDepth*.5,slabLen+.08,.18,.08,roofTrim,-s*rPitch);
      addBox('bark',midX,midY-.02,cv+rDepth*.5,slabLen+.08,.18,.08,roofTrim,-s*rPitch);
    }
    addBox('roof',cu,cy+ch+rRise+.16,cv,.24,.22,rDepth+.08,roofTrim);

    // Small temple/sanctuary interior: stone altar, glowing beeswax candles, hanging warm lantern & bell
    const altarV=backV-.55;
    addBox('stone',cu,cy+.42,altarV,1.42,.84,.62,altarStone);
    addBox('stone',cu,cy+.88,altarV,1.56,.10,.74,0x8a867c);
    addBox('solid',cu,cy+.45,altarV,1.52,.90,.70,white);
    // Two glowing candles flanking a small dark-wood cross/statuette niche
    addBox('glow',cu-.38,cy+1.06,altarV-.04,.07,.26,.07,goldGlow);
    addBox('glow',cu+.38,cy+1.06,altarV-.04,.07,.26,.07,goldGlow);
    addBox('bark',cu,cy+1.26,altarV+.06,.08,.62,.08,woodDark);
    addBox('bark',cu,cy+1.36,altarV+.06,.42,.07,.07,woodDark);
    // === FASE 2: Altar narrative details (straw mat, bamboo offering basket w/ flowers, incense bowl, wind chimes) ===
    addBox('wood',cu,cy+.018,altarV-.95,1.55,.03,.92,0x8b7042);
    addBox('bark',cu+.34,cy+.97,altarV-.10,.26,.11,.26,0x7d5d36);
    addBox('roof',cu+.30,cy+1.04,altarV-.12,.09,.08,.09,0xc94a38);
    addBox('roof',cu+.38,cy+1.05,altarV-.06,.09,.09,.09,0xe6a832);
    addBox('stone',cu-.12,cy+.97,altarV-.14,.16,.09,.16,0x524c44);
    addBox('bark',cu-.12,cy+1.08,altarV-.14,.02,.20,.02,0x3a2618);
    const wcU=cu+1.65,wcV=frontV;
    addLog('bark',wcU,cy+ch-.04,wcV,wcU,cy+2.12,wcV,.016,woodDark);
    addBox('wood',wcU,cy+2.10,wcV,.20,.04,.20,0x7d5d36);
    for(let t=0;t<4;t++){
      const a=t*Math.PI*.5;
      addLog('wood',wcU+Math.cos(a)*.06,cy+1.78-t*.04,wcV+Math.sin(a)*.06,wcU+Math.cos(a)*.06,cy+2.08,wcV+Math.sin(a)*.06,.014,0x9e7d47);
    }
    const incenseWorld=new Vector3(cu-.12,cy+1.20,-(altarV-.14)).applyMatrix4(toWorld);
    const eaveWorldA=new Vector3(cu-cw*.5-.55,cy+ch-.18,-frontV).applyMatrix4(toWorld);
    const eaveWorldB=new Vector3(cu+cw*.5+.55,cy+ch-.18,-frontV).applyMatrix4(toWorld);
    {
      const incPos=new Float32Array(24*3);
      for(let i=0;i<24;i++){incPos[i*3]=incenseWorld.x;incPos[i*3+1]=incenseWorld.y;incPos[i*3+2]=incenseWorld.z;}
      const incGeo=new BufferGeometry();
      incGeo.setAttribute('position',new Float32BufferAttribute(incPos,3));
      const incMat=new ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{clock:{value:0}},
        vertexShader:`uniform float clock; varying float vA; void main(){float id=float(gl_VertexID)/24.;float age=fract(clock*.28+id);vec3 p=position+vec3(sin(age*7.+clock*1.3)*.12*age,age*1.15,cos(age*5.-clock)*.08*age);vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((120.+age*240.)/max(1.,-mv.z),2.,18.);vA=sin(age*3.14159)*.22;}`,
        fragmentShader:`varying float vA; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(.88,.86,.82),(1.-d*2.)*vA);}`
      });
      const inc=new Points(incGeo,incMat);
      inc.name='Ilha Velha · Incenso Templinho';
      riverRoot.add(inc);
      riverRoot.userData.incenseClock=incMat.uniforms.clock;
    }
    {
      const dripPos=[];
      for(let i=0;i<18;i++){
        const t=i/17;
        dripPos.push(eaveWorldA.x+(eaveWorldB.x-eaveWorldA.x)*t,eaveWorldA.y,eaveWorldA.z+(eaveWorldB.z-eaveWorldA.z)*t);
      }
      const dripGeo=new BufferGeometry();
      dripGeo.setAttribute('position',new Float32BufferAttribute(dripPos,3));
      const dripMat=new ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{clock:{value:0}},
        vertexShader:`uniform float clock; varying float vA; void main(){float id=float(gl_VertexID);float ph=fract(sin(id*19.17)*4375.5);float t=fract(clock*(0.75+ph*0.45)+ph);vec3 p=position-vec3(0.,t*t*2.9,0.);vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(28./max(1.,-mv.z),1.,2.6);vA=sin(t*3.14159)*0.55;}`,
        fragmentShader:`varying float vA; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(.84,.95,.97),(1.-d*2.)*vA);}`
      });
      const drips=new Points(dripGeo,dripMat);
      drips.name='Ilha Velha · Gotejamento Templinho';
      riverRoot.add(drips);
      riverRoot.userData.dripClock=dripMat.uniforms.clock;
    }
    // Hanging warm lantern on the open veranda facing the waterfall
    const lU=cu+.65,lY=cy+ch-.48,lV=frontV;
    addLog('bark',lU,cy+ch-.04,lV,lU,lY+.14,lV,.018,woodDark);
    addBox('bark',lU,lY+.15,lV,.22,.05,.22,woodDark);
    addBox('glow',lU,lY,lV,.16,.24,.16,goldGlow);
    addBox('bark',lU,lY-.14,lV,.18,.04,.18,woodDark);
    lanternWorldPos.set(lU,lY,-lV).applyMatrix4(toWorld);
    // Small hanging temple bell on left veranda post
    const bU=cu-1.45,bY=cy+1.96,bV=frontV;
    addLog('bark',bU,cy+ch-.04,bV,bU,bY+.12,bV,.018,woodDark);
    addBox('stone',bU,bY,bV,.18,.22,.18,0x8c7342);
  }

  for(const [k,b] of Object.entries(batches)){
    if(!b.pos.length)continue;
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(b.pos,3));
    g.setAttribute('color',new Float32BufferAttribute(b.col,3));
    g.setAttribute('uv',new Float32BufferAttribute(b.uv,2));
    g.computeVertexNormals();
    if(k==='solid'){
      const m=new Mesh(g,new MeshStandardMaterial({color:white}));
      solidGroup.add(m);
    }else if(k==='glow'){
      const m=new Mesh(g,new MeshBasicMaterial({color:goldGlow}));
      m.position.copy(anchor);
      m.rotation.y=rootYaw;
      m.name='Ilha Velha · Mirante Cachoeira · '+k;
      riverRoot.add(m);
    }else{
      const useWood=k==='wood'||k==='bark'||k==='roof';
      const map=k==='roof'
        ? (soilMaps?.sapeMusgo??maps?.wood?.[0]??null)
        : (k==='wood'||k==='bark')
          ? (soilMaps?.madeiraLimo??maps?.wood?.[0]??null)
          : (useWood?maps?.wood?.[0]:null);
      const m=new Mesh(g,new MeshLambertMaterial({vertexColors:true,...(map?{map}:{})}));
      m.castShadow=m.receiveShadow=true;
      m.position.copy(anchor);
      m.rotation.y=rootYaw;
      m.name='Ilha Velha · Mirante Cachoeira · '+k;
      riverRoot.add(m);
    }
  }
  // Subtle warm sanctuary glow (safe in headless tests)
  const warmLight=new PointLight(0xffb866,1.35,9.5,1.8);
  warmLight.position.copy(lanternWorldPos);
  warmLight.name='Ilha Velha · Luz Templinho';
  riverRoot.add(warmLight);

  cube.dispose();
  cyl.dispose();
  solidGroup.updateMatrixWorld(true);
  const collider=new IslandCollision(solidGroup);
  for(const m of solidGroup.children)m.geometry.dispose();
  return collider;
}
// Real photorealistic Atlantic Forest fern rosette (samambaia-xaxim.png)!
function ferns(sites){
  const parts=[];
  for(let j=0;j<6;j++){
    const a=(j/6)*Math.PI*2;
    const frond=new PlaneGeometry(.88,1.38,1,1);
    frond.translate(0,.64,0);
    frond.rotateX(-1.05);
    frond.rotateY(a);
    const g=frond.index?frond.toNonIndexed():frond.clone();
    frond.dispose();
    parts.push(g);
  }
  const geo=mergeGeometries(parts);
  for(const g of parts)g.dispose();
  const tex=loadBotanicalTex(fernTexUrl);
  const mesh=new InstancedMesh(geo,new MeshLambertMaterial({map:tex,alphaTest:0.42,side:DoubleSide}),sites.length);
  const obj=new Object3D();
  sites.forEach(([x,y,z],i)=>{
    obj.position.set(x,y-.06,z);
    obj.rotation.y=i*2.4;
    obj.scale.setScalar(0.85+randomAt(i,0,859)*.72);
    obj.updateMatrix();
    mesh.setMatrixAt(i,obj.matrix);
  });
  mesh.receiveShadow=true;
  return mesh;
}

export function buildRiver(forest,maps,soilMaps=null){
  const sites=[],depths=[],bromSites=[],pebbleSites=[],rapids=[],mouthFades=[];
  const leafSites=[],vineSites=[];
  const root=new Group(),pos=[],flow=[],indices=[],rocks=[],spray=[];
  root.name='Ilha Velha · Rio';
  const {origin,forward:F,sea,survey}=forest;
  const toW=(u,v)=>[origin.x+(v-46)*F.x-(u-429)*F.z,origin.z+(v-46)*F.z+(u-429)*F.x];
  // Strict grounding helper: ALWAYS re-samples survey() at the exact final (x, z),
  // skips bridge/boardwalk corridors & steep walls so NO plant floats or clips through planks!
  const groundPlant=(x,z,minAboveWater,_waterH,maxSlope=0.92,sink=0.28)=>{
    const dx=x-origin.x, dz=z-origin.z;
    const su=429-F.z*dx+F.x*dz, sv=46+F.x*dx+F.z*dz;
    // Keep plants out of the bridge, Ramp A, extended Ramp B lakeside boardwalk & south boardwalk
    if(su>162.4 && su<167.6 && sv>196.5 && sv<217)return null;
    if(su>151.0 && su<212.5 && sv>185.0 && sv<201.5)return null;
    if(su>164 && su<219 && sv>214 && sv<224.2 && Math.abs(su-213)<3.5===false)return null;
    const y=survey(x,z);
    if(y<minAboveWater)return null;
    const slope=Math.hypot(survey(x+.55,z)-survey(x-.55,z),survey(x,z+.55)-survey(x,z-.55))/1.1;
    if(slope>maxSlope)return null;
    return sea+y-sink-slope*0.18;
  };
  const splashSites=[];
  const rockTopFerns=[], rockTopBroms=[], mossCapSites=[], dropletAnchors=[];
  // Sample lowest ground height across a footprint so NO stone/pebble EVER hovers over a slope or cliff!
  const minSurvey=(x,z,rad=0.45)=>Math.min(
    survey(x,z),survey(x+rad,z),survey(x-rad,z),survey(x,z+rad),survey(x,z-rad)
  );
  const segments=8;
  let impact=-100,travel=0;
  for(let i=0;i<rows.length;i++){
    const [u,v,nx,nz,h,r,s]=rows[i];
    const drop=i?rows[i-1][4]-h:0;
    const fall=Math.min(1,drop*3);
    if(fall>.7)impact=s;
    travel+=Math.hypot(drop,.5)/(1+fall*5);
    const foam=Math.exp(-(s-impact)*.18);
    // Gentle rapids energy on sloped sections outside the calm Lago da Mata
    const calmLake=u>174 && u<226 ? 0.0 : 1.0;
    const rapid=Math.min(1,Math.max(0,drop*11.5))*calmLake;
    // Extend the flowing river corridor all the way through the mangrove to the sea (u=98 -> 82)!
    const mouthFade=u<98?Math.min(1,Math.max(0,(98-u)/16)):0;
    const waterY=sea+Math.max(h,0.045);
    const cx=origin.x+(v-46)*F.x-(u-429)*F.z;
    const cz=origin.z+(v-46)*F.z+(u-429)*F.x;
    const dx=nz*F.x-nx*F.z,dz=nz*F.z+nx*F.x;
    if(i%3===0 && s<378){
      for(const side of [-1,1]){
        const off=side*r*(0.98+.58*randomAt(i,side,861));
        const x=cx+dx*off,z=cz+dz*off,y=survey(x,z);
        if(fall>.35){
          // Anchor hanging cliff vegetation directly onto the steep rock surface (never floating +1.8m!)
          if(randomAt(i,side,882)<.55){
            const vy=survey(x,z);
            if(vy>h+0.4)vineSites.push([x,sea+vy+0.15,z,1.0+randomAt(i,side,883)*.85]);
          }
          continue;
        }
        const slope=Math.hypot(survey(x+.5,z)-survey(x-.5,z),survey(x,z+.5)-survey(x,z-.5));
        if(slope>1.45){
          if(randomAt(i,side,884)<.40)vineSites.push([x,sea+y+0.12,z,.90+randomAt(i,side,885)*.60]);
          continue;
        }
        if(randomAt(i,side,862)<.44){
          const rdx=x-origin.x, rdz=z-origin.z;
          const ru=429-F.z*rdx+F.x*rdz, rv=46+F.x*rdx+F.z*rdz;
          // Keep north lakeside Ramp B bridge & trailhead completely free of floating bank boulders!
          if(ru>162 && ru<215 && rv>183.5 && rv<202)continue;
          const size=.68+randomAt(i,side,863)*1.52;
          const mY=minSurvey(x,z,size*0.75);
          rocks.push([x,sea+mY-size*.72,z,size,0]);
        }else{
          const fy=groundPlant(x,z,h+0.02,h,1.25,0.22);
          if(fy!==null){
            sites.push([x,fy,z]);
            if(randomAt(i,side,872)<.68){
              const bx=x+(randomAt(i,side,873)-.5)*1.2, bz=z+(randomAt(i,side,874)-.5)*1.2;
              const by=groundPlant(bx,bz,h+0.04,h,1.2,0.24);
              if(by!==null)bromSites.push([bx,by,bz]);
            }
            if(randomAt(i,side,875)<.72){
              const lx=x+(randomAt(i,side,876)-.5)*1.3, lz=z+(randomAt(i,side,877)-.5)*1.3;
              const ly=groundPlant(lx,lz,h+0.04,h,1.2,0.22);
              if(ly!==null)leafSites.push([lx,ly,lz,1.0+randomAt(i,side,878)*.58]);
            }
          }
        }
      }
    }
    // Large, clearly visible 3D riverbed cobbles & submerged rocks across Lago da Mata & rapids (zero floating!)
    if(fall<.25 && s>165 && s<395 && i%2===0){
      const isPool=u>173 && u<227;
      const barBias=Math.sin(s*.18)*.42;
      const pCount=isPool?38:18;
      for(let p=0;p<pCount;p++){
        const spread=(randomAt(i,p,941)-0.5)*1.90;
        const edgeSide=p%3===0?barBias*0.85:spread;
        const lat=Math.max(-.96,Math.min(.96,edgeSide+(randomAt(i,p,947)-.5)*.38))*r;
        const px=cx+dx*lat+(randomAt(i,p,942)-.5)*.95;
        const pz=cz+dz*lat+(randomAt(i,p,943)-.5)*.95;
        const bed=survey(px,pz);
        const wDepth=h-bed;
        if(wDepth>-0.18 && wDepth<(isPool?4.8:2.4)){
          const rSize=randomAt(i,p,944);
          // Substantial 3D rounded river cobbles & submerged boulders (0.34m..1.05m, occasional 1.25m!)
          const ps=0.34+rSize*rSize*0.72+(rSize>0.92?0.26:0.0);
          const safeBed=minSurvey(px,pz,ps*0.48);
          const heightScale=ps*(0.72+randomAt(i,p,948)*0.34);
          // Embed bottom ~30% into the terrain while letting the rounded crown rise proudly above the painted texture
          pebbleSites.push([px,sea+safeBed+heightScale*0.14,pz,ps*(0.96+randomAt(i,p,945)*0.56),heightScale,ps*(0.86+randomAt(i,p,946)*0.52)]);
        }
      }
    }
    if(fall<.7 && s-impact<.61){
      for(let j=0;j<72;j++){
        const off=(randomAt(i,j,856)-.5)*r*1.55;
        const drift=.3+randomAt(i,j,857)*4.2;
        spray.push(cx+dx*off-dz*drift,sea+h,cz+dz*off+dx*drift);
      }
    }
    for(let k=0;k<=segments;k++){
      const across=k*2/segments-1;
      const offset=r*across*1.11*(1+fall*(.056*Math.sin(s*1.4)+.082*Math.sin(s*.8+across)));
      const x=cx+dx*offset,z=cz+dz*offset;
      const depth=h-survey(x,z);
      depths.push(depth);
      rapids.push(rapid);
      mouthFades.push(mouthFade);
      // Encode estuary colour transition cleanly in alpha-friendly flow (mouthFade handles edge transparency)
      // Project the falling sheet away from the steep triangulated rock face.
      const push=fall*(1.43+.37*Math.sin(across*13.+s*.21)+.22*Math.cos(s*1.23+across*4.));
      pos.push(x-dz*push,waterY,z+dx*push);
      flow.push(across,travel,fall,foam);
      const j=i*(segments+1)+k;
      const prev=j-segments-1;
      if(i && k)indices.push(prev-1,j-1,j,prev-1,j,prev);
      if(fall<.3 && (k===1 || k===segments-1) && i%5===0 && s<374 && depth>-.8 &&
        randomAt(i,k,850)<.58+foam*.4){
        const rdx=x-origin.x, rdz=z-origin.z;
        const ru=429-F.z*rdx+F.x*rdz, rv=46+F.x*rdx+F.z*rdz;
        if(ru>162 && ru<215 && rv>183.5 && rv<202)continue;
        const br=.52+randomAt(i,k,851)*1.55;
        const minBank=minSurvey(x,z,br*0.75);
        rocks.push([x,sea+Math.min(h-.38,minBank-br*.72),z,br,depth]);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(pos,3));
  geo.setAttribute('flow',new Float32BufferAttribute(flow,4));
  geo.setAttribute('riverDepth',new Float32BufferAttribute(depths,1));
  geo.setAttribute('rapid',new Float32BufferAttribute(rapids,1));
  geo.setAttribute('mouthFade',new Float32BufferAttribute(mouthFades,1));
  geo.setIndex(indices);
  // Precompute emergent mid-river boulder list BEFORE building water shader so water reacts LIVE to stones!
  const midStreamBoulders=[
    // Dense rushing rapids boulders under & downstream of the bridge (u=136..176)
    [173.2,205.2,1.95],[172.0,209.6,2.15],[170.0,206.8,1.75],[168.4,209.2,1.90],
    [166.2,205.6,1.65],[163.8,208.8,1.80],[161.2,205.8,2.05],[158.6,208.2,1.70],
    [156.2,205.0,2.25],[153.2,208.2,1.85],[150.2,204.8,1.95],[147.2,207.2,1.75],
    [144.2,203.2,2.10],[141.0,201.4,2.20],[137.5,199.5,1.85],
    // === 3 NATURAL ASYMMETRIC ARCHIPELAGOS IN LAGO DA MATA (opens clean central mirror pool for temple & waterfall reflections!) ===
    // 1. Lower exit archipelago near spillway crest
    [179.2,204.2,2.05],[181.4,207.8,2.35],[183.0,206.0,1.45],
    // 2. Temple-side edge cluster hugging boardwalk curve
    [186.8,216.2,2.15],[189.6,215.0,1.65],[203.2,216.6,2.25],[206.0,215.6,1.55],
    // 3. Opposite-bank & waterfall-plunge shoulder cluster
    [204.2,198.2,2.85],[206.8,200.2,1.85],[216.2,200.5,2.55],[218.5,202.2,1.70],[222.4,213.2,2.25],
    // Upper rushing rapids entering Lago da Mata (u=228..252)
    [231.5,210.8,2.45],[233.8,208.6,1.85],[236.2,213.5,2.20],[238.5,211.2,1.75],
    [241.0,216.2,2.55],[244.0,214.2,1.90],[246.2,219.2,2.15],[249.5,221.4,1.95],
    // Sill boulders splitting the lower spillway waterfall into dramatic foaming jets!
    [174.8,204.6,1.65],[174.6,209.8,1.60],[175.0,207.2,1.35],[173.8,207.4,1.15],
  ];
  const MAX_FOAM_ROCKS=36;
  const uRocks=Array.from({length:MAX_FOAM_ROCKS},()=>new Vector3(0,-9999,0));
  const uRockRad=new Float32Array(MAX_FOAM_ROCKS);
  const uRockFlow=Array.from({length:MAX_FOAM_ROCKS},()=>({x:1,y:0}));
  const uRockMeta=[];
  let rfIdx=0;
  for(const [bu,bv,bs] of midStreamBoulders){
    if(rfIdx>=MAX_FOAM_ROCKS)break;
    let rRow=rows[0], bestD=Infinity;
    for(let k=0;k<rows.length;k++){
      const d2=(rows[k][0]-bu)**2+(rows[k][1]-bv)**2;
      if(d2<bestD){bestD=d2;rRow=rows[k];}
    }
    const [wx,wz]=toW(bu,bv);
    const fx=rRow[3]*F.x-rRow[2]*F.z, fz=rRow[3]*F.z+rRow[2]*F.x;
    const fl=Math.hypot(fx,fz)||1;
    // Flow points downstream (-tangent perpendicular to normal? In rio.json river flows west = -u!)
    uRocks[rfIdx].set(wx,sea+rRow[4],wz);
    uRockRad[rfIdx]=bs*1.06;
    uRockFlow[rfIdx]={x:-fz/fl,y:fx/fl};
    uRockMeta.push([wx,sea+rRow[4],wz,bs,Math.atan2(-fz/fl,fx/fl),bu<176||bu>226]);
    rfIdx++;
  }
  const uRockVec4=uRocks.map((v,i)=>new Vector4(v.x,v.z,uRockRad[i],uRockMeta[i]?1.0:0.0));
  const uRockFlowArr=uRockFlow.map(v=>new Vector2(v.x,v.y));
  const [dnX1,dnZ1]=toW(224,208),[dnX2,dnZ2]=toW(170,207);
  const dnLen=Math.hypot(dnX2-dnX1,dnZ2-dnZ1)||1;
  const riverDownDir=new Vector2((dnX2-dnX1)/dnLen,(dnZ2-dnZ1)/dnLen);
  const [mgX1,mgZ1]=toW(128,195),[mgX2,mgZ2]=toW(82,177);
  const mgLen=Math.hypot(mgX2-mgX1,mgZ2-mgZ1)||1;
  root.userData.mouthFlowDir=new Vector2((mgX2-mgX1)/mgLen,(mgZ2-mgZ1)/mgLen);
  // Exact world-space corridor cutout passed to ocean-surface.js so ocean & river NEVER overlap!
  const [rcX1,rcZ1]=toW(138,199),[rcX2,rcZ2]=toW(92,185);
  root.userData.riverCutA=new Vector4(rcX1,rcZ1,rcX2,rcZ2);
  root.userData.riverCutR=7.9;
  const fallbackMgRoots=Array.from({length:20},()=>new Vector4(0,-9999,0,0));
  const material=new ShaderMaterial({
    transparent:true,side:DoubleSide,depthWrite:false,
    uniforms:{
      clock:{value:0},uFlowClock:{value:0},uFallClock:{value:0},uGustClock:{value:0},
      day:{value:1},uRain:{value:0},uGust:{value:0},uSurge:{value:0},uFloodY:{value:0},
      uFlowDir:{value:riverDownDir},
      uMgFlowDir:{value:root.userData.mouthFlowDir},
      uMgRoots:{value:fallbackMgRoots},
      uSunDir:{value:new Vector3(0.45,0.65,-0.58)},uTwilight:{value:0},
      grain:{value:maps?.albedo},ripples:{value:maps?.sandNormal},
      uRocks:{value:uRockVec4},uRockFlow:{value:uRockFlowArr}
    },
    vertexShader:`
      uniform float clock,uFlowClock,uGustClock,uRain,uGust,uSurge,uFloodY;
      attribute vec4 flow;
      attribute float riverDepth;
      attribute float rapid;
      attribute float mouthFade;
      varying float channelDepth;
      varying float rapidAmt;
      varying float estuaryFade;
      varying float vWaveH;
      varying vec2 vWaveSlope;
      varying vec4 route;
      varying vec3 point;
      void main(){
        route=flow;
        channelDepth=riverDepth;
        rapidAmt=rapid;
        estuaryFade=mouthFade;
        // Real 3D traveling river & lake undulations driven by MONOTONIC uFlowClock (never reverses!)
        float waveAmp=0.032+rapidAmt*0.055+uRain*0.062+uSurge*0.048+uGust*0.028;
        float edgeDamp=(1.-smoothstep(0.58,0.99,abs(flow.x)))*(1.-mouthFade)*(1.-smoothstep(0.32,0.85,flow.z));
        float ph1=flow.y*0.58-uFlowClock*2.25+flow.x*1.8;
        float ph2=position.x*0.36+position.z*0.28-uFlowClock*1.65;
        float ph3=position.x*0.72-position.z*0.55+uFlowClock*2.45;
        float wH=(sin(ph1)*0.48+sin(ph2)*0.34+cos(ph3)*0.18)*waveAmp*edgeDamp;
        float dWx=(cos(ph2)*0.36*0.34-sin(ph3)*0.72*0.18)*waveAmp*edgeDamp;
        float dWz=(cos(ph2)*0.28*0.34+sin(ph3)*0.55*0.18)*waveAmp*edgeDamp;
        vec3 p=position;
        p.y+=uFloodY*(1.-mouthFade)+wH;
        vWaveH=wH;
        vWaveSlope=vec2(dWx,dWz);
        point=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain,ripples;
      uniform float clock,uFlowClock,uFallClock,uGustClock,day,uRain,uGust,uSurge,uTwilight;
      uniform vec2 uFlowDir,uMgFlowDir;
      uniform vec4 uMgRoots[20];
      uniform vec3 uSunDir;
      uniform vec4 uRocks[36];
      uniform vec2 uRockFlow[36];
      varying float channelDepth;
      varying float rapidAmt;
      varying float estuaryFade;
      varying float vWaveH;
      varying vec2 vWaveSlope;
      varying vec4 route;
      varying vec3 point;
      float rHash(vec2 p){
        p=fract(p*vec2(123.34,456.21));
        p+=dot(p,p+45.32);
        return fract(p.x*p.y);
      }
      vec3 freshRainRipples(vec2 p,float t){
        vec2 g=p*1.95;
        vec2 id=floor(g);
        vec2 sd=vec2(rHash(id),rHash(id+19.47));
        vec2 lc=fract(g)-vec2(0.18)-sd*0.64;
        float age=fract(t*(1.42+sd.y*0.52)+sd.x*31.0);
        float rad=age*(0.24+0.11*sd.x);
        float d=length(lc);
        float act=step(0.18,sd.y);
        float env=(1.-age)*smoothstep(0.02,0.16,age)*act;
        float ring=(1.-smoothstep(0.014,0.062,abs(d-rad)))*env;
        float w=sin((d-rad)*48.0)*exp(-abs(d-rad)*26.0)*env;
        return vec3((lc/max(0.005,d))*w,ring);
      }
      float causticFromWaves(vec2 n1, vec2 n2){
        float d1 = length(n1 * 2.15 + n2 * 1.45);
        float d2 = length(n1 * 1.65 - n2 * 2.05);
        float cell = min(d1, d2);
        return smoothstep(0.16, 0.78, cell) * smoothstep(0.05, 0.9, 1.0 - abs(n1.x - n2.y) * 1.4);
      }
      void main(){
        vec3 eye=normalize(cameraPosition-point);
        float camDist=length(cameraPosition-point);
        float bank=smoothstep(.34,.93,abs(route.x));
        // Strictly monotonic flow phases (uFlowClock / uGustClock) -> NEVER reverses or spikes when rain changes!
        float speed=1.18+rapidAmt*1.65+route.z*2.0;
        vec2 uv=vec2(route.x*1.45,(route.y-uFlowClock*speed)*.19);
        vec2 n1=texture2D(ripples,uv).rg-.5;
        vec2 n2=texture2D(ripples,mat2(.76,-.65,.65,.76)*point.xz*.24+vec2(-uGustClock*0.032,uFlowClock*0.042)).rg-.5;
        // Passing wind gust bands sweeping capillary ripples across calm Lago da Mata mirror pools
        float calmPool=(1.-smoothstep(0.08,0.45,rapidAmt))*(1.-smoothstep(0.15,0.55,route.z));
        float gustBand=smoothstep(0.32,0.78,texture2D(grain,point.xz*0.042+vec2(-uGustClock*0.09,uGustClock*0.14)).r);
        float gustChop=gustBand*(0.10+uGust*0.72)*calmPool;
        vec2 wave=(n1*0.85+n2*0.72)*(0.92+uRain*0.62+uGust*0.48+uSurge*0.36+gustChop*0.58)+vWaveSlope*(2.2+uRain*1.3+uSurge*0.9);
        // Raindrop impact ripple rings across river & calm Lago da Mata surfaces
        float dropRing=0.;
        if(uRain>0.06 && route.z<0.32 && camDist<62.0){
          float rFade=uRain*(1.-smoothstep(22.0,62.0,camDist))*(1.-smoothstep(0.12,0.32,route.z));
          vec3 rd1=freshRainRipples(point.xz,clock);
          vec3 rd2=freshRainRipples(point.xz*1.37+vec2(4.3,-2.9),clock*1.18+7.1);
          wave+=(rd1.xy*0.62+rd2.xy*0.42)*0.22*rFade;
          dropRing=max(rd1.z,rd2.z)*rFade;
        }
        float fine=texture2D(grain,uv*vec2(2.1,.72)+wave*.09).g;
        // Strictly aligned downstream scroll using uFlowDir (exact match with river UV, leaves & 3D foam!)
        float fine2=texture2D(grain,point.xz*.72-uFlowDir*uFlowClock*0.24).r;
        float fine3=texture2D(grain,point.xz*1.35-uFlowDir*uFlowClock*0.36).g;
        float streak=texture2D(grain,uv*vec2(1.4,.36)).g;
        // === DIRECTIONAL BOULDER IMPACT FOAM (NO 360° rings! Upstream impact crescent + trailing V-wake only!) ===
        float rockCollar=0.;
        float rockWake=0.;
        float rockRipple=0.;
        float energy=(0.58+0.42*clamp(rapidAmt*1.5+route.z,0.,1.))*(1.0+uSurge*0.55);
        if(estuaryFade<0.85){
          for(int i=0;i<36;i++){
            if(uRocks[i].w<0.5)continue;
            vec2 toP=point.xz-uRocks[i].xy;
            float r=uRocks[i].z;
            float maxD=r*2.75;
            if(abs(toP.x)>maxD || abs(toP.y)>maxD)continue;
            float d=length(toP);
            if(d>maxD)continue;
            float dr=d/max(0.1,r);
            vec2 fDir=uRockFlow[i];
            float along=dot(toP,fDir)/max(0.1,r);
            vec2 perp=vec2(-fDir.y,fDir.x);
            float across=abs(dot(toP,perp))/max(0.1,r);
            float ang=atan(toP.y,toP.x);
            float wobble=0.07*sin(ang*7.0+clock*2.4+fine2*4.5)+0.04*cos(ang*12.0-clock*3.2);
            float lace=smoothstep(0.32,0.74,fine*0.44+fine2*0.44+fine3*0.32);
            // Strictly UPSTREAM facing crescent where water slams into the front of the rock (open behind!)
            float frontFace=smoothstep(0.15,-0.52,along);
            float frontBand=(1.-smoothstep(0.02,0.20,abs(dr-1.04+wobble)))*frontFace;
            float upPillow=smoothstep(0.08,-0.78,along)*exp(-across*across*2.2)*smoothstep(1.56,0.96,dr);
            // Swept-back lacy V-wake peeling off the two shoulders downstream
            float wakeSpread=0.42+max(0.,along)*0.30;
            float vArm=smoothstep(-0.08,0.38,along)*(1.-smoothstep(0.38,2.55,along))*exp(-pow(abs(across-wakeSpread)/0.18,2.0));
            float leeWisp=smoothstep(0.28,0.92,along)*(1.-smoothstep(0.92,1.95,along))*exp(-across*across*3.0)*0.45;
            float ringWave=sin(d*9.5-clock*4.6)*exp(-(d-r)*1.6)*smoothstep(0.95,1.15,dr)*frontFace;
            rockCollar=max(rockCollar,(frontBand*0.85+upPillow*0.92)*(0.38+0.82*lace)*energy);
            rockWake=max(rockWake,(vArm*0.80+leeWisp)*lace*energy);
            rockRipple+=ringWave*0.28;
          }
        }
        // Live animated downstream foam wakes around submerged mangrove prop roots INSIDE the river corridor!
        float mgRootWake=0.;
        if(camDist<110.0){
          vec2 mf=normalize(uMgFlowDir+vec2(1e-5));
          vec2 mp=vec2(-mf.y,mf.x);
          float mTexA=texture2D(grain,point.xz*0.46-mf*uFlowClock*0.42).g;
          float mTexB=texture2D(grain,point.xz*0.92-mf*uFlowClock*0.64).r;
          float mFoam=smoothstep(0.28,0.76,mTexA*0.58+mTexB*0.46);
          for(int i=0;i<20;i++){
            if(uMgRoots[i].w<0.5)continue;
            vec2 toM=point.xz-uMgRoots[i].xy;
            float mr=uMgRoots[i].z*0.92;
            float mMax=mr*2.9;
            if(abs(toM.x)>mMax || abs(toM.y)>mMax)continue;
            float md=length(toM);
            if(md>mMax)continue;
            float mAlong=dot(toM,mf)/max(0.1,mr);
            float mAcross=abs(dot(toM,mp))/max(0.1,mr);
            float mDr=md/max(0.1,mr);
            // Impact crescent hitting the upstream face of the mangrove roots
            float mFront=smoothstep(0.20,-0.55,mAlong)*(1.-smoothstep(0.05,0.40,abs(mDr-0.78)))*mFoam;
            // Trailing silky wake flowing DOWNSTREAM toward the sea
            float mSpread=0.28+max(0.,mAlong)*0.24;
            float mArm=smoothstep(-0.05,0.42,mAlong)*(1.-smoothstep(0.42,2.55,mAlong))*exp(-pow(abs(mAcross-mSpread)/0.25,2.0))*mFoam;
            float mLee=smoothstep(0.12,0.72,mAlong)*(1.-smoothstep(0.72,1.95,mAlong))*exp(-mAcross*mAcross*3.2)*mTexB*0.42;
            mgRootWake=max(mgRootWake,(mFront*0.68+mArm*0.64+mLee)*(0.88+uSurge*0.36));
          }
        }
        float fresnel=pow(1.-clamp(abs(eye.y+dot(wave+vec2(rockRipple),eye.xz)*.58),0.,1.),3.4);
        float shallow=1.-smoothstep(.08,2.9,channelDepth);
        float bankShade=mix(1.,0.46,smoothstep(.42,.95,abs(route.x))*(1.-estuaryFade*.4));
        vec3 deepPool=mix(vec3(.004,.078,.056),vec3(.018,.040,.024),estuaryFade);
        vec3 shallowPool=mix(vec3(.022,.205,.128),vec3(.036,.075,.046),estuaryFade);
        // Serra do Mar turbidity ("cabeça d'água"): shifts from clear emerald to warm olive-silt during heavy rain!
        deepPool=mix(deepPool,vec3(.048,.054,.024),uSurge*0.72);
        shallowPool=mix(shallowPool,vec3(.112,.106,.050),uSurge*0.68);
        vec3 water=mix(deepPool,shallowPool,shallow)*bankShade;
        float aeration=clamp((rockCollar*0.42+rockWake*0.36+rapidAmt*(0.34+uSurge*0.30)+smoothstep(0.35,0.85,route.z)*0.68),0.,1.)*(1.-estuaryFade);
        water=mix(water,vec3(.08,.36,.32),aeration*0.48*(1.-uSurge*0.45));
        float caustic=causticFromWaves(n1, n2);
        float causticSharp=pow(max(0.0001,clamp(caustic*1.25,0.,1.)),2.2);
        water+=vec3(.22,.36,.18)*causticSharp*(.32+.68*shallow)*(1.-estuaryFade*.85)*(1.-uSurge*0.80)*bankShade;
        // Dynamic sky, sunset/twilight & storm Fresnel reflections + solar glitter
        vec3 sDir=normalize(uSunDir+vec3(1e-4));
        vec3 sNorm=normalize(vec3(-wave.x*1.25,1.0,-wave.y*1.25));
        // Subtle sunlit crest vs cool trough shading so 3D undulations visibly read at every distance!
        float crestTone=clamp(0.84+vWaveH*4.6,0.72,1.24);
        water*=crestTone;
        vec3 reflDir=reflect(-eye,sNorm);
        float skyUp=clamp(reflDir.y,0.,1.);
        vec3 canopyTint=mix(vec3(.042,.155,.102),vec3(.036,.078,.048),estuaryFade);
        vec3 skyClear=mix(vec3(.42,.62,.72),vec3(.16,.36,.58),skyUp);
        vec3 skySunset=mix(vec3(.92,.44,.22),vec3(.24,.22,.38),skyUp);
        vec3 skyStorm=mix(vec3(.20,.23,.24),vec3(.11,.13,.15),skyUp);
        vec3 dynSky=mix(skyClear,skySunset,uTwilight*(1.-uRain*0.8));
        dynSky=mix(dynSky,skyStorm,clamp(uRain*0.82,0.,0.9));
        vec3 reflCol=mix(canopyTint,dynSky,smoothstep(0.08,0.68,skyUp)*0.68+0.18);
        // Gust silver sheen streak sweeping across calm mirror surface
        reflCol+=vec3(.16,.20,.18)*gustChop*0.42*(1.-uRain*0.5);
        float fresStrength=mix(0.46,0.68,uTwilight*(1.-uRain*0.7))*(1.-gustChop*0.18);
        water=mix(water,reflCol,fresStrength*fresnel);
        // Sun-path sparkle glitter on rippling water (suppressed in heavy rain)
        vec3 hVec=normalize(sDir+eye);
        float specSun=pow(max(0.0001,dot(sNorm,hVec)),72.0)*(1.-uRain*0.88)*smoothstep(-0.02,0.22,sDir.y);
        vec3 sunSparkCol=mix(vec3(1.0,.96,.84),vec3(1.0,.62,.32),uTwilight);
        water+=sunSparkCol*specSun*0.58*(1.-estuaryFade*0.55)*day;
        // Subtle glistening raindrop ring highlight
        water+=vec3(.55,.68,.66)*dropRing*0.24*(1.-estuaryFade*0.6);
        water+=vec3(.34,.48,.40)*smoothstep(.18,.52,wave.x+wave.y+rockRipple)*(.50+.72*rapidAmt)*(1.-estuaryFade*.7);
        // Seamless vertical waterfall ribbons (zero sharp horizontal teal/white cutoff!)
        float fallTex=smoothstep(0.14,0.72,streak*0.50+fine*0.30+fine2*0.36);
        float fallStreak=smoothstep(0.18,0.82,texture2D(grain,vec2(route.x*5.2,route.y*0.16-uFlowClock*1.45)).g*0.62+streak*0.48);
        float fallMask=smoothstep(0.06,0.58,route.z);
        float fallLip=smoothstep(0.04,0.28,route.z)*(1.-smoothstep(0.32,0.82,route.z))*(0.38+uSurge*0.28);
        float fallBase=smoothstep(0.68,0.98,route.z)*0.34;
        float falls=fallMask*(0.30+0.68*fallTex+0.42*fallStreak+fallBase)+fallLip*fallStreak;
        falls*=(1.-bank*.32);
        float churn=(1.-smoothstep(0.35,0.92,route.z))*route.w*(1.-bank*.62)*(.50+1.25*fine+0.75*fine2+wave.y*.42)*(1.0+uSurge*0.42);
        float riffle=rapidAmt*(1.-route.z)*smoothstep(.24,.64,fine*.52+streak*.46+fine2*.38+wave.y*.45)*(1.-bank*.24)*(0.88+uSurge*0.55);
        float bankLace=bank*smoothstep(.0,.35,1.-channelDepth*.9)*smoothstep(.28,.58,fine+wave.x*.22)*(.34+uSurge*.24)*(1.-estuaryFade);
        float rockFoam=clamp(max(rockCollar+rockWake,mgRootWake),0.,0.92);
        float foam=clamp(max(max(max(falls,churn),riffle),rockFoam)+bankLace,0.,1.);
        vec3 foamTint=mix(vec3(.82,.92,.94),vec3(.97,.99,1.0),smoothstep(0.25,0.88,foam));
        foamTint=mix(foamTint,vec3(.86,.83,.72),uSurge*0.32);
        vec3 col=mix(water,foamTint,foam);
        float baseAlpha=mix(min(0.95,.84-.40*shallow+.16*fresnel+uSurge*0.20),.98,foam);
        // Underside view (Snell's Window + emerald total internal reflection when diving in Lago da Mata / Rio!)
        if(cameraPosition.y < point.y){
          float lookUp=clamp(abs(eye.y),0.,1.);
          float snellWindow=smoothstep(0.42,0.78,lookUp+dot(wave,eye.xz)*0.25);
          vec3 tirCol=mix(vec3(.02,.18,.14),vec3(.06,.34,.27),smoothstep(0.,1.,fine2));
          vec3 skyThru=mix(vec3(.18,.56,.48),vec3(.62,.90,.82),snellWindow);
          col=mix(tirCol,skyThru,snellWindow*0.78);
          baseAlpha=mix(0.88,0.42,snellWindow);
        }
        float alpha=baseAlpha*(1.-smoothstep(.15,.98,estuaryFade));
        gl_FragColor=vec4(col*(.09+.91*day),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass=true;
  const surface=new Mesh(geo,material);
  surface.renderOrder=3;
  root.add(surface);
  const mist=new BufferGeometry();
  mist.setAttribute('position',new Float32BufferAttribute(spray,3));
  const plume=new Points(mist,new ShaderMaterial({
    uniforms:material.uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying float opacity;
      void main(){
        float seed=float(gl_VertexID)*23.67;
        float age=fract(clock*.62+seed);
        vec3 p=position+vec3(cos(seed)*age*3.+age*age*1.4,age*(4.+sin(seed)),sin(seed)*age*3.);
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((860.+age*1050.)/max(1.,-v.z),1.,140.);
        opacity=.28*sin(age*3.14159)*(1.-smoothstep(85.,210.,-v.z));
      }`,
    fragmentShader:`
      varying float opacity;
      uniform float day,uSurge;
      void main(){
        gl_FragColor=vec4(vec3(.08+.9*day),opacity*(0.85+uSurge*0.75)*(1.-smoothstep(0.,.5,length(gl_PointCoord-.5))));
        #include <colorspace_fragment>
      }`
  }));
  plume.renderOrder=4;
  root.add(plume);
  // Hero mossy granite boulders + stacked canyon outcrops hugging the temple stilts, boardwalk & waterfall drop (04-cachoeiras.png!)
  for(const [hu,hv,hs] of [
    // Temple cliff base & mossy shoulder boulders
    [208.5,222.8,2.4],[210.2,223.2,1.8],[213.8,223.0,2.1],[215.5,225.2,2.6],
    [206.0,224.0,2.3],[203.0,223.8,1.9],[217.2,222.4,2.0],[200.5,225.5,2.4],
    [194.5,224.8,2.2],[189.0,223.2,2.6],[182.5,221.0,2.1],[178.0,218.8,2.3],
    // Towering stacked rock walls framing the upper waterfall plunge chute into Lago da Mata
    [225.5,203.2,3.1],[226.8,214.2,2.9],[229.0,201.4,3.6],[231.0,215.8,3.4],
    [223.5,207.4,1.65],[223.8,211.4,1.55],[227.4,205.4,2.2],[227.8,212.2,2.0],
    [229.8,204.2,2.6],[230.2,213.6,2.4],[224.6,201.2,2.7],[225.2,216.2,2.6],
    // Lower spillway canyon shoulder boulders framing the waterfall drop under the bridge
    [173.8,201.5,2.8],[174.5,213.8,2.7],[170.5,201.6,2.5],[171.2,214.2,2.5],
    [168.0,202.2,2.2],[168.6,213.0,2.3],[162.8,202.2,2.1],[163.8,215.2,2.3],
    // Terraced outcrops framing the far bank behind the extended north walkway (zero collision or floating!)
    [217.5,193.5,2.9],[221.5,197.2,2.5],[173.5,214.0,2.3],
    [194.0,196.2,1.8],[201.5,196.5,1.9],
    // Clear terraced framing along the south boardwalk (north bridgehead access is now a clear wooden ramp!)
    [169.5,216.8,1.9],[172.2,218.2,2.2],[175.4,217.6,1.8],[178.2,219.5,2.0],
    [181.2,222.5,2.3],[185.0,224.2,2.6],[191.0,225.8,2.4],
  ]){
    const [wx,wz]=toW(hu,hv);
    const minW=minSurvey(wx,wz,hs*0.72);
    rocks.push([wx,sea+minW-hs*.90,wz,hs,0,false,hs*0.72,sea+minW+hs*0.18]);
    if(hs>1.5){
      const bx=wx+(randomAt(hu,hv,981)-.5)*1.8, bz=wz+(randomAt(hu,hv,982)-.5)*1.8;
      const by=groundPlant(bx,bz,-99,0,1.15,0.28);
      if(by!==null)bromSites.push([bx,by,bz]);
      const lx=wx+(randomAt(hu,hv,983)-.5)*2.0, lz=wz+(randomAt(hu,hv,984)-.5)*2.0;
      const ly=groundPlant(lx,lz,-99,0,1.1,0.28);
      if(ly!==null)leafSites.push([lx,ly,lz,1.18]);
      const fx=wx+(randomAt(hu,hv,985)-.5)*1.9, fz=wz+(randomAt(hu,hv,986)-.5)*1.9;
      const fy=groundPlant(fx,fz,-99,0,1.1,0.28);
      if(fy!==null)sites.push([fx,fy,fz]);
    }
  }
  // Anchor EVERY mid-river & Lago da Mata boulder DEEPLY into the carved riverbed (ZERO underwater floating!)
  for(const [bu,bv,bs] of midStreamBoulders){
    let rRow=rows[0], bestD=Infinity;
    for(let k=0;k<rows.length;k++){
      const d2=(rows[k][0]-bu)**2+(rows[k][1]-bv)**2;
      if(d2<bestD){bestD=d2;rRow=rows[k];}
    }
    const [wx,wz]=toW(bu,bv);
    const wLevel=sea+rRow[4];
    const bedY=sea+minSurvey(wx,wz,bs*0.65);
    // Natural broad rounded boulder profile seated firmly in the riverbed (NO tall silo stretching or plate caps!)
    const topY=wLevel+bs*0.48;
    const botY=Math.min(wLevel-bs*0.52,bedY-0.72);
    const centerY=(topY+botY)*0.5;
    const scaleY=(topY-botY)/(2*0.76);
    rocks.push([wx,centerY,wz,bs,0,true,scaleY,topY]);
    const isRapid=bu<176 || bu>226;
    // Tuck small grounded ferns/bromeliads naturally on only the largest boulders (breaks uniform grid!)
    if(bs>=2.35 && randomAt(bu,bv,1203)<0.55){
      rockTopFerns.push([wx+(randomAt(bu,bv,1204)-0.5)*bs*0.35,topY-0.28,wz+(randomAt(bu,bv,1205)-0.5)*bs*0.35]);
    }
    if(bs>=2.10 && randomAt(bu,bv,1206)<0.42){
      rockTopBroms.push([wx+(randomAt(bu,bv,1207)-0.5)*bs*0.42,topY-0.30,wz+(randomAt(bu,bv,1208)-0.5)*bs*0.42]);
    }
    // Emit fine splash droplets ONLY at steep rapids boulders (never floating orbs in the calm lake!)
    if(isRapid){
      for(let e=0;e<8;e++){
        const a=randomAt(bu+e,bv,1220)*Math.PI*2;
        const dr=bs*(0.72+randomAt(bu,bv+e,1221)*0.42);
        dropletAnchors.push(wx+Math.cos(a)*dr,wLevel+0.06,wz+Math.sin(a)*dr);
      }
    }
  }
  const rock=granite(maps,false,soilMaps);
  const stones=new InstancedMesh(rock.geo,rock.material,rocks.length);
  const obj=new Object3D();
  rocks.forEach(([x,y,z,r,depth,emergent,customSY],i)=>{
    const sink=emergent?0:Math.max(0,depth*.55);
    const sy=customSY??(r*(emergent?.80:.66)+sink);
    obj.position.set(x,y-sink,z);
    obj.rotation.set(emergent?(.08*Math.sin(i)):(.20*Math.sin(i)),i*2.4,emergent?(.07*Math.cos(i)):(.16*Math.cos(i)));
    obj.scale.set(r*(0.92+randomAt(i,1,1061)*0.30),sy,r*(1.04+randomAt(i,2,1062)*0.32));
    obj.updateMatrix();
    stones.setMatrixAt(i,obj.matrix);
    stones.setColorAt(i,new Color(emergent?(i%2?0x72695b:0x5e594d):i%4===0?0x8a7f6d:i%3?0x70685a:0x5c5b4b));
  });
  stones.instanceMatrix.needsUpdate=true;
  if(stones.instanceColor)stones.instanceColor.needsUpdate=true;
  stones.computeBoundingSphere();
  stones.receiveShadow=true;
  stones.castShadow=false;
  root.add(stones);
  const foliage=ferns(sites);
  foliage.computeBoundingSphere();
  root.add(foliage);
  const broms=bromeliads(bromSites);
  broms.computeBoundingSphere();
  root.add(broms);
  const pebbles=riverbedPebbles(pebbleSites,maps);
  if(pebbles){pebbles.computeBoundingSphere();root.add(pebbles);}
  const broadleafs=tropicalBroadleafs(leafSites);
  if(broadleafs){broadleafs.computeBoundingSphere();root.add(broadleafs);}
  // === DENSE LUSH RAINFOREST UNDERGROWTH AROUND LAGO DA MATA, WATERFALL & BARE SLOPES ===
  const shrubSites=[],bambooSites=[];
  const extraFernSites=[];
  for(let u=142;u<=252;u+=4.5){
    for(let v=180;v<=238;v+=4.5){
      const ju=(randomAt(u,v,1011)-.5)*3.4, jv=(randomAt(u,v,1012)-.5)*3.4;
      const su=u+ju, sv=v+jv;
      if(su>174 && su<226 && sv>195 && sv<217)continue;
      if(su>208 && su<216 && sv>222 && sv<229)continue;
      const [wx,wz]=toW(su,sv);
      let nearH=4.0, bestD=Infinity;
      for(let k=0;k<rows.length;k+=4){
        const d2=(rows[k][0]-su)**2+(rows[k][1]-sv)**2;
        if(d2<bestD){bestD=d2;nearH=rows[k][4];}
      }
      const gy=groundPlant(wx,wz,nearH+0.08,nearH,1.28,0.34);
      if(gy===null)continue;
      const distBand=Math.sqrt(bestD);
      if(distBand<4.4 || distBand>28)continue;
      if(randomAt(u,v,1013)<0.78){
        shrubSites.push([wx,gy,wz,0.92+randomAt(u,v,1014)*0.88]);
      }
      if(randomAt(u,v,1015)<0.52){
        extraFernSites.push([wx+(randomAt(u,v,1016)-.5)*1.4,gy+0.04,wz+(randomAt(u,v,1017)-.5)*1.4]);
      }
      if(randomAt(u,v,1018)<0.26 && su>178){
        bambooSites.push([wx,gy,wz,0.92+randomAt(u,v,1019)*0.58]);
      }
    }
  }
  const shrubs=waterfallShrubs(shrubSites);
  if(shrubs){shrubs.computeBoundingSphere();root.add(shrubs);}
  const bamboos=waterfallBamboo(bambooSites);
  if(bamboos){bamboos.computeBoundingSphere();root.add(bamboos);}
  const vines=hangingVines(vineSites);
  if(vines){vines.computeBoundingSphere();root.add(vines);}
  const extraFerns=extraFernSites.length?ferns(extraFernSites):null;
  if(extraFerns){
    extraFerns.computeBoundingSphere();
    extraFerns.name='Ilha Velha · Samambaias Encosta';
    root.add(extraFerns);
  }
  // Grounded ferns & bromeliads tucked directly into rock crevices (no flat plate caps!)
  const boulderFerns=rockTopFerns.length?ferns(rockTopFerns):null;
  if(boulderFerns){
    boulderFerns.computeBoundingSphere();
    boulderFerns.name='Ilha Velha · Samambaias Pedras';
    root.add(boulderFerns);
  }
  const boulderBroms=rockTopBroms.length?bromeliads(rockTopBroms):null;
  if(boulderBroms){
    boulderBroms.computeBoundingSphere();
    boulderBroms.name='Ilha Velha · Bromelias Pedras';
    root.add(boulderBroms);
  }
  // Damp striped peperomia groundcover hugging wet banks, temple stilts & rock crevices (peperomia-listrada.png!)
  const pepSites=[];
  for(let i=0;i<38;i++){
    const u=166+randomAt(i,1,1321)*64;
    const v=i%2===0?(214+randomAt(i,2,1322)*14):(189+randomAt(i,3,1323)*10);
    const [px,pz]=toW(u,v);
    const py=groundPlant(px,pz,-99,0,1.35,0.22);
    if(py!==null)pepSites.push([px,py,pz,0.88+randomAt(i,4,1324)*0.58]);
  }
  // Extra lush hanging vines & roots draping the steep upper waterfall walls!
  const cliffVineSites=[];
  for(const [vu,vv,vs] of [
    [226.2,202.5,1.35],[228.5,202.0,1.55],[230.5,203.2,1.45],[226.8,214.5,1.40],
    [229.2,215.2,1.50],[231.2,214.0,1.35],[224.2,201.8,1.25],[224.8,215.8,1.30],
    [173.2,201.8,1.20],[173.8,213.5,1.25],[170.8,201.4,1.15],[171.2,214.0,1.15],
  ]){
    const [vx,vz]=toW(vu,vv), vy=survey(vx,vz);
    if(vy>4.5)cliffVineSites.push([vx,sea+vy+0.65,vz,vs]);
  }
  const cliffVines=hangingVines(cliffVineSites);
  if(cliffVines){cliffVines.computeBoundingSphere();cliffVines.name='Ilha Velha · Cipos Queda';root.add(cliffVines);}
  const peperomiaMesh=peperomias(pepSites);
  if(peperomiaMesh)root.add(peperomiaMesh);
  // Iconic Juçara palms framing the upper waterfall & temple vista (palmeira-jucara.png!)
  // Strictly placed on dry, moderate-gradient ground away from the river channel & bridge corridor.
  const palmSites=[];
  for(const [pu,pv,ps] of [
    [228.0,224.8,1.15],[221.5,227.5,1.05],[206.5,232.0,1.18],[193.5,226.5,1.02],
    [234.5,198.2,1.18],[224.5,194.2,1.08],[214.5,183.0,1.12],[196.0,181.2,1.15],
    [183.5,182.2,1.04],[172.0,191.5,0.96],[172.2,219.5,1.02],[161.5,217.0,0.95],
  ]){
    const [px,pz]=toW(pu,pv), py=survey(px,pz);
    const pSlope=Math.hypot(survey(px+1,pz)-survey(px-1,pz),survey(px,pz+1)-survey(px,pz-1))*0.5;
    if(py>4.2 && pSlope<1.45)palmSites.push([px,sea+py,pz,ps]);
  }
  const palmMesh=riverPalms(palmSites,soilMaps?.bark??null);
  if(palmMesh)root.add(palmMesh);
  // === CONTINUOUS FULL-WIDTH SCULPTED 3D WATERFALL SHEETS (zero sausage gaps, zero rectangular seams!) ===
  const fallCurtains=new Group();
  fallCurtains.name='Ilha Velha · Cortinas Cachoeira';
  {
    const curtainMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.uFallClock,day:material.uniforms.day,uSurge:material.uniforms.uSurge,grain:{value:maps?.albedo??null}},
      vertexShader:`
        uniform float clock,uSurge;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main(){
          vUv=uv;
          // Living ripple & swelling water volume during heavy rain (monotonic uFallClock!)
          float pulse=(sin(vUv.y*14.0-clock*5.4+vUv.x*18.0)*0.05+cos(vUv.x*26.0-clock*3.8)*0.032)*sin(vUv.y*3.14159);
          vec3 displaced=position+normal*(pulse+uSurge*0.16*sin(vUv.y*3.14159));
          vec4 wp=modelMatrix*vec4(displaced,1.);
          vWorldPos=wp.xyz;
          vNormalW=normalize(mat3(modelMatrix)*normal);
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
      fragmentShader:`
        uniform float clock,day,uSurge; uniform sampler2D grain;
        varying vec2 vUv; varying vec3 vNormalW; varying vec3 vWorldPos;
        void main(){
          vec3 viewDir=normalize(cameraPosition-vWorldPos);
          float facing=abs(dot(normalize(vNormalW),viewDir));
          float n1=texture2D(grain,vec2(vUv.x*3.8, vUv.y*1.6-clock*1.05)).g;
          float n2=texture2D(grain,vec2(vUv.x*7.6+0.19, vUv.y*2.8-clock*1.55)).r;
          float n3=texture2D(grain,vec2(vUv.x*2.2, vUv.y*1.0-clock*0.72)).b;
          float streak=texture2D(grain,vec2(vUv.x*11.0, vUv.y*0.75-clock*1.32)).g;
          float lobe=0.5+0.5*sin(vUv.x*20.0+n3*2.4);
          // Rock-hugging edges spanning full river width (widthScale=1.06 handles outer bank tuck!)
          float sideFade=smoothstep(0.0,0.08,vUv.x)*(1.-smoothstep(0.92,1.0,vUv.x));
          float topFade=smoothstep(0.0,0.28,vUv.y);
          float botFade=1.-smoothstep(0.55,1.0,vUv.y);
          float lipCrest=smoothstep(0.03,0.18,vUv.y)*(1.-smoothstep(0.18,0.44,vUv.y))*(0.42+uSurge*0.32);
          float botBoil=smoothstep(0.46,0.88,vUv.y)*(0.56+uSurge*0.32);
          float foamVein=smoothstep(0.28-uSurge*0.14,0.70,n1*0.38+n2*0.34+streak*0.40+lobe*0.18);
          float glint=pow(max(0.0001,streak*0.58+n2*0.42),3.0)*smoothstep(0.05,0.75,facing);
          vec3 clearWater=mix(vec3(0.04,0.34,0.34),vec3(0.20,0.58,0.56),clamp(n3*0.55+facing*0.45,0.,1.));
          clearWater=mix(clearWater,vec3(0.16,0.18,0.09),uSurge*0.45);
          vec3 foamWhite=mix(vec3(0.86,0.95,0.96),vec3(1.0,1.0,1.0),smoothstep(0.28,0.86,foamVein+botBoil+lipCrest));
          foamWhite=mix(foamWhite,vec3(0.88,0.86,0.76),uSurge*0.24);
          vec3 col=mix(clearWater,foamWhite,clamp(foamVein*0.86+botBoil*0.64+lipCrest,0.,1.));
          col+=vec3(0.82,0.96,0.97)*glint*0.32;
          col*=0.82+0.24*clamp(vNormalW.y*0.6+0.4,0.,1.);
          float alpha=clamp((0.52+uSurge*0.34+foamVein*0.38+botBoil*0.26)*sideFade*topFade*botFade,0.,0.95);
          gl_FragColor=vec4(col*(0.18+0.82*day),alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    // Inner translucent emerald-aqua sheet draped directly underneath the frothy crest
    const liquidMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.uFallClock,day:material.uniforms.day,uSurge:material.uniforms.uSurge,grain:{value:maps?.albedo??null}},
      vertexShader:curtainMat.vertexShader,
      fragmentShader:`
        uniform float clock,day,uSurge; uniform sampler2D grain;
        varying vec2 vUv; varying vec3 vNormalW; varying vec3 vWorldPos;
        void main(){
          vec3 viewDir=normalize(cameraPosition-vWorldPos);
          float facing=abs(dot(normalize(vNormalW),viewDir));
          float n1=texture2D(grain,vec2(vUv.x*4.4, vUv.y*1.9-clock*1.25)).g;
          float n2=texture2D(grain,vec2(vUv.x*9.0+0.31, vUv.y*1.1-clock*0.92)).r;
          float sideFade=smoothstep(0.0,0.09,vUv.x)*(1.-smoothstep(0.91,1.0,vUv.x));
          float topFade=smoothstep(0.0,0.26,vUv.y);
          float botFade=1.-smoothstep(0.58,1.0,vUv.y);
          float spec=pow(max(0.0001,n1*0.55+n2*0.45),3.2);
          vec3 col=mix(vec3(0.03,0.32,0.31),vec3(0.28,0.68,0.66),clamp(facing*0.55+n1*0.35,0.,1.));
          col=mix(col,vec3(0.18,0.20,0.10),uSurge*0.42);
          col+=vec3(0.92,0.99,1.0)*spec*0.44;
          float alpha=sideFade*topFade*botFade*(0.46+uSurge*0.28+0.20*facing+spec*0.14);
          gl_FragColor=vec4(col*(0.16+0.84*day),clamp(alpha,0.,0.86));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    // Contour-hugging cascade sheet built directly from real riverRows heights & widths (ZERO levitating!)
    const buildContourSheet=(uStart,uEnd,widthScale=0.92,centerLift=0.14,edgeDrop=-0.26,segU=28)=>{
      const slice=rows.filter(([u])=>u<=uStart && u>=uEnd);
      if(slice.length<2)return null;
      const posArr=[], uvArr=[], idxArr=[];
      const segV=slice.length-1;
      for(let iv=0;iv<=segV;iv++){
        const v=iv/segV;
        const [ru,rv,rnx,rnz,rh,rr]=slice[iv];
        const [cx,cz]=toW(ru,rv);
        const dx=rnz*F.x-rnx*F.z, dz=rnz*F.z+rnx*F.x;
        const halfW=rr*widthScale;
        // Tuck both head (v=0) and tail (v=1) slightly below water surface so ZERO floating seam!
        const endTuck=v<0.12?(-0.14*(1-v/0.12)):(v>0.85?(-0.24*((v-0.85)/0.15)):0);
        for(let iu=0;iu<=segU;iu++){
          const u=iu/segU;
          const across=(u-0.5)*2.0; // -1..1
          const arch=Math.max(0,1-across*across);
          const rib=(0.09*Math.sin(u*Math.PI*7.0+v*2.2)+0.05*Math.cos(u*Math.PI*13.0-v*3.1))*Math.sin(v*Math.PI)*arch;
          const yOff=edgeDrop+(centerLift-edgeDrop)*arch+rib+endTuck;
          posArr.push(cx+dx*(across*halfW),sea+rh+yOff,cz+dz*(across*halfW));
          uvArr.push(u,v);
        }
      }
      const stride=segU+1;
      for(let iv=0;iv<segV;iv++){
        for(let iu=0;iu<segU;iu++){
          const a=iv*stride+iu, b=a+stride;
          idxArr.push(a,b,a+1,b,b+1,a+1);
        }
      }
      const g=new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(posArr,3));
      g.setAttribute('uv',new Float32BufferAttribute(uvArr,2));
      g.setIndex(idxArr);
      g.computeVertexNormals();
      return g;
    };
    const addContourChute=(uStart,uEnd,widthScale=0.90)=>{
      const innerGeo=buildContourSheet(uStart,uEnd,widthScale+0.04,0.08,-0.28,28);
      const outerGeo=buildContourSheet(uStart,uEnd,widthScale,0.20,-0.24,28);
      if(innerGeo){const inner=new Mesh(innerGeo,liquidMat);inner.renderOrder=3;fallCurtains.add(inner);}
      if(outerGeo){const outer=new Mesh(outerGeo,curtainMat);outer.renderOrder=4;fallCurtains.add(outer);}
      // Seed fine mist & spray droplets along the lower half of the real contour chute
      const tail=rows.filter(([u])=>u<=uEnd+3 && u>=uEnd-1);
      for(let d=0;d<110;d++){
        const rr=tail[d%Math.max(1,tail.length)];
        if(!rr)continue;
        const [rx,rz]=toW(rr[0],rr[1]);
        const dx=rr[3]*F.x-rr[2]*F.z, dz=rr[3]*F.z+rr[2]*F.x;
        const lat=(randomAt(d,Math.round(uEnd),1241)-0.5)*rr[5]*1.45;
        dropletAnchors.push(rx+dx*lat,sea+rr[4]+0.22,rz+dz*lat);
      }
    };
    const plungeMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.uFallClock,day:material.uniforms.day,uSurge:material.uniforms.uSurge,grain:{value:maps?.albedo??null}},
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        uniform float clock,day,uSurge; uniform sampler2D grain; varying vec2 vUv;
        void main(){
          vec2 p=(vUv-vec2(0.5,0.44))*2.0;
          float r=length(p*vec2(0.95,1.08));
          float n1=texture2D(grain,vUv*3.4+vec2(clock*0.14,-clock*0.38)).g;
          float n2=texture2D(grain,vUv*6.8-vec2(clock*0.20,clock*0.32)).r;
          float n3=texture2D(grain,vUv*2.1+vec2(0.3,-clock*0.24)).b;
          float warp=r+(n3-0.5)*0.28;
          float edge=1.-smoothstep(0.18,0.92,warp);
          float core=smoothstep(0.52,0.02,r)*0.68;
          float lace=smoothstep(0.24-uSurge*0.08,0.72,n1*0.48+n2*0.38+n3*0.28+core);
          float alpha=edge*lace*(0.72+uSurge*0.20);
          vec3 col=mix(vec3(0.70,0.90,0.90),vec3(0.99,1.0,1.0),smoothstep(0.26,0.88,lace+core*0.4));
          col=mix(col,vec3(0.90,0.87,0.76),uSurge*0.24);
          gl_FragColor=vec4(col*(0.20+0.80*day),clamp(alpha,0.,0.92));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const addPlunge=(u,v,y,w,d)=>{
      const [px,pz]=toW(u,v);
      const pg=new PlaneGeometry(w,d,1,1);
      pg.rotateX(-Math.PI/2);
      const pm=new Mesh(pg,plungeMat);
      pm.position.set(px,y+0.08,pz);
      pm.renderOrder=4;
      fallCurtains.add(pm);
    };
    // 1. Real steep upper cliff waterfall bank-to-bank (u=248.5 -> 241.5, h=11.7 -> 7.8)
    addContourChute(248.5,241.5,1.06);
    // 2. Upper shelf cascade spanning 100% of river channel into Lago da Mata (u=229.5 -> 221.0)
    addContourChute(229.5,221.0,1.06);
    addPlunge(221.5,207.8,sea+6.02,13.8,10.8);
    // 3. Lower spillway cascade spanning 100% bank-to-bank under the bridge (u=179.0 -> 170.5)
    addContourChute(179.0,170.5,1.06);
    addPlunge(169.5,207.3,sea+4.10,11.6,9.2);
    // 3rd layer: ultra-fine side spray veils & glossy rock-runoff sheen
    const veilMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.uFallClock,day:material.uniforms.day,uSurge:material.uniforms.uSurge,grain:{value:maps?.albedo??null}},
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        uniform float clock,day,uSurge; uniform sampler2D grain; varying vec2 vUv;
        void main(){
          float n1=texture2D(grain,vec2(vUv.x*3.4,vUv.y*1.2+clock*0.95)).g;
          float n2=texture2D(grain,vec2(vUv.x*6.2,vUv.y*2.1+clock*1.45)).r;
          float edge=smoothstep(0.0,0.28,vUv.x)*(1.-smoothstep(0.72,1.0,vUv.x))*smoothstep(0.0,0.24,vUv.y)*smoothstep(1.0,0.72,vUv.y);
          float spec=pow(max(0.0001,n1*0.6+n2*0.4),2.4);
          vec3 col=mix(vec3(0.74,0.92,0.94),vec3(0.98,1.0,1.0),spec);
          gl_FragColor=vec4(col*(0.18+0.82*day),edge*(0.12+uSurge*0.14+0.26*spec));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const addVeil=(u,v,y,w,h,yaw,tilt=0.18)=>{
      const [vx,vz]=toW(u,v);
      const vg=new PlaneGeometry(w,h,1,1);
      const vm=new Mesh(vg,veilMat);
      vm.position.set(vx,y,vz);
      vm.rotation.set(tilt,yaw,0);
      vm.renderOrder=5;
      fallCurtains.add(vm);
    };
    addVeil(225.4,203.8,sea+7.05,2.8,1.8,Math.PI*0.42,0.26);
    addVeil(225.8,213.4,sea+7.05,2.8,1.8,Math.PI*0.58,0.26);
    addVeil(173.4,203.2,sea+4.45,2.6,1.8,Math.PI*0.46,0.28);
    addVeil(173.6,211.6,sea+4.45,2.6,1.8,Math.PI*0.54,0.28);
    root.add(fallCurtains);
  }
  // Balanced glistening spray droplets + soft billowing waterfall vapor mist!
  let droplets=null;
  if(dropletAnchors.length){
    const dGeo=new BufferGeometry();
    dGeo.setAttribute('position',new Float32BufferAttribute(dropletAnchors,3));
    droplets=new Points(dGeo,new ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{clock:material.uniforms.clock,day:material.uniforms.day},
      vertexShader:`
        uniform float clock; varying float vAlpha; varying float vKind;
        void main(){
          float id=float(gl_VertexID);
          float s1=fract(sin(id*12.9898)*43758.5453);
          float s2=fract(sin(id*78.233)*43758.5453);
          float s3=fract(sin(id*39.425)*43758.5453);
          vKind=step(0.62,s3);
          float life=fract(clock*(vKind>0.5?(0.48+s2*0.32):(0.92+s2*0.80))+s1);
          vec2 dir=vec2(cos(s1*6.283),sin(s1*6.283));
          float speed=vKind>0.5 ? (1.8+s2*1.9) : (2.1+s2*2.4);
          float spread=(vKind>0.5?(1.2+s3*1.8):(0.65+s3*1.15))*life;
          float py=vKind>0.5 ? (speed*life*0.95) : (speed*life - 2.6*life*life);
          vec3 p=position+vec3(dir.x*spread,max(-0.22,py),dir.y*spread);
          vec4 mv=viewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*mv;
          float sz=vKind>0.5 ? (520.+life*760.) : (24.+s2*16.);
          gl_PointSize=clamp(sz/max(1.,-mv.z),vKind>0.5?16.:1.0,vKind>0.5?66.:2.2);
          vAlpha=sin(life*3.14159)*(vKind>0.5?0.12:0.42)*(1.-smoothstep(42.,115.,-mv.z));
        }`,
      fragmentShader:`
        uniform float day; varying float vAlpha; varying float vKind;
        void main(){
          float d=length(gl_PointCoord-.5);
          if(d>0.5)discard;
          float soft=vKind>0.5 ? pow(max(0.,1.-d*2.),1.8) : (1.-smoothstep(0.18,0.5,d));
          vec3 col=mix(vec3(0.84,0.94,0.96),vec3(0.99,1.0,1.0),1.-vKind*0.25);
          gl_FragColor=vec4(col*(0.20+0.80*day), soft*vAlpha);
          #include <colorspace_fragment>
        }`
    }));
    droplets.frustumCulled=false;
    droplets.renderOrder=5;
    droplets.name='Ilha Velha · Respingos Cachoeira';
    root.add(droplets);
  }
  // === FASE 3: Modeled freshwater lake fish (fusiform body + tail & dorsal fins) reacting to player! ===
  const lakeFishData=[];
  for(let f=0;f<28;f++){
    const u=180+randomAt(f,1,1101)*40;
    const v=196+randomAt(f,2,1102)*20;
    const [fx,fz]=toW(u,v);
    lakeFishData.push({cx:fx,cz:fz,y:sea+5.25+randomAt(f,3,1103)*0.55,rad:1.6+randomAt(f,4,1104)*2.8,spd:0.45+randomAt(f,5,1105)*0.55,ph:randomAt(f,6,1106)*6.28,sz:0.62+randomAt(f,7,1107)*0.48});
  }
  const fParts=[];
  const fBody=new CylinderGeometry(0.012,0.088,0.44,6);
  fBody.rotateX(Math.PI/2);
  fBody.scale(0.55,1.05,1.0);
  fParts.push(fBody.index?fBody.toNonIndexed():fBody.clone());fBody.dispose();
  const fTail=new PlaneGeometry(0.16,0.18);
  fTail.rotateY(Math.PI/2);
  fTail.translate(0,0,-0.28);
  fParts.push(fTail.index?fTail.toNonIndexed():fTail.clone());fTail.dispose();
  const fDorsal=new PlaneGeometry(0.18,0.10);
  fDorsal.rotateY(Math.PI/2);
  fDorsal.translate(0,0.09,-0.02);
  fParts.push(fDorsal.index?fDorsal.toNonIndexed():fDorsal.clone());fDorsal.dispose();
  for(const g of fParts){for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.normal)g.computeVertexNormals();}
  const fGeo=mergeGeometries(fParts);
  for(const g of fParts)g.dispose();
  const fMat=new MeshStandardMaterial({roughness:0.22,metalness:0.38,side:DoubleSide});
  const lakeFish=new InstancedMesh(fGeo,fMat,lakeFishData.length);
  const fCol=new Color();
  for(let f=0;f<lakeFishData.length;f++){
    fCol.setHex(f%3===0?0xd8b45c:f%2?0x9cb8b2:0x6b8c6e);
    lakeFish.setColorAt(f,fCol);
  }
  lakeFish.computeBoundingSphere();
  lakeFish.name='Ilha Velha · Peixes Lago';
  root.add(lakeFish);
  const fObj=new Object3D();

  // Animated sunlit insects / midges fluttering above the humid waterfall pool & around the temple!
  // === FASE 2: SUBMERGED LEAVES/TWIGS, UNDERWATER BUBBLES, GOD RAYS & WATERFALL RAINBOW ===
  let submergedDebris=null;
  {
    const debSites=[];
    for(let i=0;i<60;i++){
      const u=182+randomAt(i,1,1401)*38, v=196+randomAt(i,2,1402)*20;
      const [dx,dz]=toW(u,v);
      const bed=minSurvey(dx,dz,0.28);
      if(bed<5.6 && bed>1.2)debSites.push([dx,sea+bed+0.025,dz,0.22+randomAt(i,3,1403)*0.34,i%3===0]);
    }
    if(debSites.length){
      const dLeaf=new PlaneGeometry(0.45,0.24);
      dLeaf.rotateX(-Math.PI/2);
      const dMat=new MeshStandardMaterial({roughness:0.42,metalness:0.0,side:DoubleSide});
      submergedDebris=new InstancedMesh(dLeaf,dMat,debSites.length);
      const dObj=new Object3D(),dCol=new Color();
      debSites.forEach(([x,y,z,s,twig],i)=>{
        dObj.position.set(x,y,z);
        dObj.rotation.set(0,randomAt(i,4,1404)*Math.PI*2,0);
        dObj.scale.set(twig?s*2.2:s,1,twig?s*0.32:s*0.85);
        dObj.updateMatrix();
        submergedDebris.setMatrixAt(i,dObj.matrix);
        dCol.setHex(twig?0x493522:(i%2?0x6d4a26:0x8a642c));
        submergedDebris.setColorAt(i,dCol);
      });
      submergedDebris.computeBoundingSphere();
      submergedDebris.name='Ilha Velha · Folhas Fundo Lago';
      root.add(submergedDebris);
    }
  }
  let waterfallBubbles=null;
  {
    const bubPos=[];
    const addBub=(u,v,yBot,yTop,w)=>{
      const [bx,bz]=toW(u,v);
      for(let i=0;i<55;i++){
        const off=(randomAt(i,u,1411)-0.5)*w;
        const spread=(randomAt(i,v,1412)-0.5)*3.4;
        bubPos.push(bx+spread,yBot+(yTop-yBot)*randomAt(i,u+v,1413),bz+off);
      }
    };
    addBub(223.2,208.2,sea+2.8,sea+5.1,7.6);
    addBub(169.0,207.4,sea+1.4,sea+3.1,6.2);
    const bGeo=new BufferGeometry();
    bGeo.setAttribute('position',new Float32BufferAttribute(bubPos,3));
    waterfallBubbles=new Points(bGeo,new ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{clock:material.uniforms.clock,day:material.uniforms.day},
      vertexShader:`uniform float clock; varying float vA; void main(){float id=float(gl_VertexID);float ph=fract(sin(id*31.7)*4375.5);float age=fract(clock*(0.38+ph*0.30)+ph);vec3 p=position+vec3(sin(clock*2.0+id)*0.18,age*1.15,cos(clock*1.7+id)*0.18);vec4 mv=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((18.+ph*22.)/max(1.,-mv.z),1.0,4.0);vA=sin(age*3.14159)*0.34;}`,
      fragmentShader:`uniform float day; varying float vA; void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;float soft=pow(max(0.,1.-d*2.),1.3);gl_FragColor=vec4(vec3(.84,.96,.98)*(.25+.75*day),soft*vA);}`
    }));
    waterfallBubbles.renderOrder=4;
    waterfallBubbles.name='Ilha Velha · Bolhas Cachoeira';
    root.add(waterfallBubbles);
  }
  const godRays=new Group();
  godRays.name='Ilha Velha · Raios de Sol Lago';
  {
    const grMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,
      uniforms:{day:material.uniforms.day,clock:material.uniforms.clock},
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`uniform float day,clock; varying vec2 vUv; void main(){float beam=smoothstep(0.0,0.42,vUv.x)*(1.-smoothstep(0.58,1.0,vUv.x));float len=smoothstep(0.0,0.28,vUv.y)*(1.-smoothstep(0.45,1.0,vUv.y));float shimmer=0.82+0.18*sin(vUv.x*14.0+clock*0.45);float vis=smoothstep(0.32,0.85,day)*beam*len*shimmer*0.14;gl_FragColor=vec4(vec3(1.0,0.95,0.78),vis);}`
    });
    for(const [gu,gv,gy,gw,gh,ry,rz] of [
      [219.5,206.5,sea+12.2,9.5,14.5,0.42,-0.32],
      [208.0,208.5,sea+13.0,11.0,15.5,0.36,-0.30],
      [194.0,211.0,sea+12.6,8.5,14.0,0.46,-0.28],
    ]){
      const [gx,gz]=toW(gu,gv);
      const gm=new Mesh(new PlaneGeometry(gw,gh),grMat);
      gm.position.set(gx,gy,gz);
      gm.rotation.set(0,ry,rz);
      gm.renderOrder=5;
      godRays.add(gm);
    }
    root.add(godRays);
  }
  let rainbowMesh=null;
  {
    const [rx,rz]=toW(222.5,208.0);
    const rbMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,
      uniforms:{day:material.uniforms.day},
      vertexShader:`varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; void main(){vUv=uv;vec4 wp=modelMatrix*vec4(position,1.);vWP=wp.xyz;vWN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*wp;}`,
      fragmentShader:`uniform float day; varying vec2 vUv; varying vec3 vWN; varying vec3 vWP; void main(){vec2 p=(vUv-vec2(0.5,0.0))*vec2(2.0,1.05);float r=length(p);float band=(r-0.58)/0.18;if(band<0.0 || band>1.0)discard;float arch=smoothstep(0.0,0.18,band)*(1.-smoothstep(0.82,1.0,band))*smoothstep(0.02,0.22,p.y);vec3 col=mix(vec3(0.45,0.35,0.95),vec3(0.25,0.75,0.95),smoothstep(0.0,0.35,band));col=mix(col,vec3(0.35,0.95,0.45),smoothstep(0.30,0.58,band));col=mix(col,vec3(1.0,0.85,0.28),smoothstep(0.55,0.82,band));col=mix(col,vec3(0.95,0.38,0.28),smoothstep(0.78,1.0,band));vec3 vd=normalize(cameraPosition-vWP);float angleVis=smoothstep(0.18,0.72,abs(dot(normalize(vWN),vd)));float vis=arch*angleVis*smoothstep(0.52,0.92,day)*0.22;gl_FragColor=vec4(col,vis);}`
    });
    rainbowMesh=new Mesh(new PlaneGeometry(10.5,5.8),rbMat);
    rainbowMesh.position.set(rx,sea+8.15,rz);
    rainbowMesh.rotation.y=-Math.PI*0.46;
    rainbowMesh.renderOrder=5;
    rainbowMesh.name='Ilha Velha · Arco-Iris Cachoeira';
    root.add(rainbowMesh);
  }
  const bugPos=[];
  const [poolX,poolZ]=toW(202,208);
  for(let b=0;b<85;b++){
    const bu=174+randomAt(b,1,1121)*52, bv=194+randomAt(b,2,1122)*34;
    const [bx,bz]=toW(bu,bv);
    bugPos.push(bx,sea+6.8+randomAt(b,3,1123)*3.2,bz);
  }
  const bugGeo=new BufferGeometry();
  bugGeo.setAttribute('position',new Float32BufferAttribute(bugPos,3));
  const bugs=new Points(bugGeo,new ShaderMaterial({
    transparent:true,depthWrite:false,blending:AdditiveBlending,
    uniforms:{clock:material.uniforms.clock,day:material.uniforms.day},
    vertexShader:`
      uniform float clock,day; varying float glint;
      void main(){
        float id=float(gl_VertexID)*13.37;
        float night=1.-smoothstep(0.15,0.55,day);
        vec3 p=position+vec3(sin(clock*(1.1-night*.35)+id)*(.75+night*.55),sin(clock*(1.8-night*.5)+id*1.3)*(.42+night*.35),cos(clock*1.0+id*.9)*(.75+night*.55));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((140.+night*190.)/max(1.,-mv.z),1.5,mix(5.5,11.0,night));
        float pulse=pow(max(0.0,sin(clock*(3.2-night*1.4)+id*2.1)*.5+.5),mix(1.0,2.4,night));
        glint=mix(0.45+0.55*pulse,0.12+0.88*pulse,night);
      }`,
    fragmentShader:`
      uniform float day; varying float glint;
      void main(){
        float d=length(gl_PointCoord-.5);
        if(d>0.5)discard;
        float night=1.-smoothstep(0.15,0.55,day);
        vec3 c=mix(vec3(1.0,0.82,0.28),vec3(0.95,0.98,0.78),day);
        float fall=pow(max(0.,1.-d*2.),mix(1.2,2.2,night));
        gl_FragColor=vec4(c,fall*glint*mix(0.95,0.68,day));
      }`
  }));
  bugs.renderOrder=5;
  bugs.name='Ilha Velha · Fauna Cachoeira';
  root.add(bugs);

  // === FASE 3 WATER: Floating dry leaves & small twigs drifting downstream all the way into the mangrove! ===
  const riverFloatRows=rows.filter(([u])=>u>=90 && u<=248);
  const floatDebrisCount=54;
  const floatDebrisData=[];
  let floatDebris=null;
  if(riverFloatRows.length>2){
    const flLeaf=new PlaneGeometry(0.32,0.18,1,1);
    flLeaf.rotateX(-Math.PI/2);
    const flMat=new MeshStandardMaterial({roughness:0.46,metalness:0.0,side:DoubleSide});
    floatDebris=new InstancedMesh(flLeaf,flMat,floatDebrisCount);
    const flCol=new Color();
    for(let i=0;i<floatDebrisCount;i++){
      const isTwig=i%4===0;
      floatDebrisData.push({
        phase:randomAt(i,1,1601),
        across:(randomAt(i,2,1602)-0.5)*1.42,
        speedScale:0.78+randomAt(i,3,1603)*0.48,
        spin:randomAt(i,4,1604)*Math.PI*2,
        spinRate:(randomAt(i,5,1605)-0.5)*1.1,
        s:isTwig?(0.48+randomAt(i,6,1606)*0.45):(0.42+randomAt(i,6,1606)*0.48),
        twig:isTwig,
      });
      flCol.setHex(isTwig?(i%8===0?0x3e2c1b:0x523b26):(i%3===0?0x9e6f28:i%2?0x7d4f22:0x8c732a));
      floatDebris.setColorAt(i,flCol);
    }
    floatDebris.frustumCulled=false;
    floatDebris.name='Ilha Velha · Folhas Flutuantes Rio';
    root.add(floatDebris);
  }
  const flObj=new Object3D();
  let flTravel=0;

  // === Sculpted 3D billowing whitewater foam cushions (ONLY at waterfall plunge feet & real mid-stream boulders!) ===
  let foam3DMesh=null;
  const foam3DUniforms={
    clock:material.uniforms.uFlowClock,
    day:material.uniforms.day,
    uSurge:material.uniforms.uSurge,
    uFloodY:material.uniforms.uFloodY,
    uFlowDir:{value:riverDownDir},
    uSunDir:material.uniforms.uSunDir,
    grain:{value:maps?.albedo??null},
  };
  {
    const foamSites=[];
    const nearestRowH=u=>rows.reduce((b,r)=>Math.abs(r[0]-u)<Math.abs(b[0]-u)?r:b,rows[0])[4];
    // 1. Upper waterfall plunge + lush billowing 3D foam mounds spreading into the slow basin (u=211.0..225.4)
    for(let i=0;i<44;i++){
      const u=211.0+Math.pow(randomAt(i,1,1701),1.10)*14.4;
      const v=201.4+randomAt(i,2,1702)*14.2;
      const [wx,wz]=toW(u,v);
      const nearFall=u>219.5?1.45:(u>214.5?1.15:0.88);
      const sx=(1.25+randomAt(i,3,1703)*1.95)*(u>217?1.12:0.98);
      const sy=(0.34+randomAt(i,4,1704)*0.42)*nearFall;
      const sz=(1.15+randomAt(i,5,1705)*1.80)*(u>217?1.12:0.98);
      foamSites.push([wx,sea+nearestRowH(u),wz,sx,sy,sz,randomAt(i,6,1706)*Math.PI*2,i*1.9]);
    }
    // 2. Lower spillway plunge + billowing 3D foam mounds into the slower bridge eddy pool (u=158.0..173.4)
    for(let i=0;i<38;i++){
      const u=158.0+Math.pow(randomAt(i,1,1711),1.08)*15.4;
      const v=202.2+randomAt(i,2,1712)*10.4;
      const [wx,wz]=toW(u,v);
      const nearFall=u>168.0?1.38:(u>163.0?1.12:0.86);
      const sx=1.10+randomAt(i,3,1713)*1.70;
      const sy=(0.30+randomAt(i,4,1714)*0.36)*nearFall;
      const sz=1.00+randomAt(i,5,1715)*1.55;
      foamSites.push([wx,sea+nearestRowH(u),wz,sx,sy,sz,randomAt(i,6,1716)*Math.PI*2,60+i*1.7]);
    }
    // 3. Rock-anchored 3D impact foam hugging ACTUAL emergent boulders (ZERO solitary open-water foam!)
    for(let bi=0;bi<uRockMeta.length;bi++){
      const [rx,ry,rz,bs,ang]=uRockMeta[bi];
      const fx=Math.cos(ang), fz=Math.sin(ang);
      // Place strictly on the upstream impact face where rushing water slams into the rock!
      const px=rx-fx*(bs*0.86);
      const pz=rz-fz*(bs*0.86);
      foamSites.push([px,ry,pz,bs*0.92,0.22+bs*0.09,bs*0.82,ang,120+bi*2.3]);
    }
    const baseFoam=new IcosahedronGeometry(1,2).toNonIndexed();
    const bPos=baseFoam.attributes.position;
    const fPosArr=[], fOffArr=[], fNormArr=[], fSeedArr=[], fHArr=[], fRadArr=[];
    const tmpN=new Vector3();
    for(let s=0;s<foamSites.length;s++){
      const [cx,cy,cz,sx,sy,sz,yaw,seed]=foamSites[s];
      const cyw=Math.cos(yaw), syw=Math.sin(yaw);
      for(let vi=0;vi<bPos.count;vi++){
        const vx=bPos.getX(vi),vy=bPos.getY(vi),vz=bPos.getZ(vi);
        const rad=Math.min(1.0,Math.hypot(vx,vz));
        // Smooth rounded organic pillow (no jagged polygon spikes!)
        const puff=1.0+0.14*Math.sin(vx*3.2+vz*2.8+seed)+0.09*Math.cos(vz*4.5-vx*3.8+seed*0.7);
        const ly=(vy>0?vy*0.92*puff:vy*0.14)*sy;
        const lx=vx*puff*sx, lz=vz*puff*sz;
        const ox=lx*cyw-lz*syw, oz=lx*syw+lz*cyw;
        tmpN.set(vx*cyw-vz*syw,Math.max(0.22,vy*1.45),vx*syw+vz*cyw).normalize();
        fPosArr.push(cx+ox,cy+0.02+ly,cz+oz);
        fOffArr.push(ox,ly,oz);
        fNormArr.push(tmpN.x,tmpN.y,tmpN.z);
        fSeedArr.push(seed);
        fHArr.push(Math.max(0,vy));
        fRadArr.push(rad);
      }
    }
    baseFoam.dispose();
    const mergedFoam=new BufferGeometry();
    mergedFoam.setAttribute('position',new Float32BufferAttribute(fPosArr,3));
    mergedFoam.setAttribute('aOffset',new Float32BufferAttribute(fOffArr,3));
    mergedFoam.setAttribute('normal',new Float32BufferAttribute(fNormArr,3));
    mergedFoam.setAttribute('aSeed',new Float32BufferAttribute(fSeedArr,1));
    mergedFoam.setAttribute('aH',new Float32BufferAttribute(fHArr,1));
    mergedFoam.setAttribute('aRadial',new Float32BufferAttribute(fRadArr,1));
    const foamMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:foam3DUniforms,
      vertexShader:`
        uniform float clock,uSurge,uFloodY;
        uniform vec2 uFlowDir;
        attribute vec3 aOffset;
        attribute float aSeed;
        attribute float aH;
        attribute float aRadial;
        varying vec3 vN;
        varying vec3 vW;
        varying float vH;
        varying float vRad;
        varying float vRoll;
        void main(){
          float phase=dot(position.xz,uFlowDir)*1.15-clock*2.5+aSeed;
          float roll=sin(phase);
          float pulse=0.92+0.12*roll;
          float surgeBoost=1.0+uSurge*0.52;
          vec3 p=position;
          p.y+=uFloodY+aOffset.y*(pulse*surgeBoost-1.0)+(0.048+uSurge*0.040)*roll*aH*(1.-aRadial*0.6);
          p.xz+=aOffset.xz*(pulse*(1.0+uSurge*0.24)-1.0)+uFlowDir*(0.10*sin(phase-0.8)*aH);
          vW=p;
          vec3 nAdj=normal+vec3(-uFlowDir.x*cos(phase)*0.24,0.,-uFlowDir.y*cos(phase)*0.24)*aH;
          vN=normalize(nAdj);
          vH=aH;
          vRad=aRadial;
          vRoll=roll*0.5+0.5;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float clock,day,uSurge;
        uniform vec2 uFlowDir;
        uniform vec3 uSunDir;
        uniform sampler2D grain;
        varying vec3 vN;
        varying vec3 vW;
        varying float vH;
        varying float vRad;
        varying float vRoll;
        float fHash(vec2 p){
          p=fract(p*vec2(127.1,311.7));
          p+=dot(p,p+34.23);
          return fract(p.x*p.y);
        }
        float bubbleCells(vec2 p){
          vec2 i=floor(p), f=fract(p);
          float md=1.0;
          for(int y=-1;y<=1;y++){
            for(int x=-1;x<=1;x++){
              vec2 g=vec2(float(x),float(y));
              vec2 o=vec2(fHash(i+g),fHash(i+g+17.3));
              vec2 d=g+o-f;
              md=min(md,dot(d,d));
            }
          }
          return clamp(sqrt(md)*1.35,0.,1.);
        }
        void main(){
          vec3 N=normalize(vN);
          vec3 vd=normalize(cameraPosition-vW);
          vec3 sDir=normalize(uSunDir+vec3(1e-4));
          // Strictly aligned downstream drift matching river surface, leaves & mangrove outflow!
          vec2 flowA=vW.xz-uFlowDir*clock*0.58;
          vec2 flowB=vW.xz-uFlowDir*clock*0.92;
          float n1=texture2D(grain,flowA*0.72).g;
          float n2=texture2D(grain,mat2(0.8,-0.6,0.6,0.8)*flowB*1.55).r;
          float cellsMacro=bubbleCells(flowA*1.75+(n1-0.5)*0.55);
          float cellsMicro=bubbleCells(flowB*4.35+(n2-0.5)*0.35);
          float web=smoothstep(0.28,0.88,cellsMacro*0.60+cellsMicro*0.40);
          // Organic radial edge warp + smooth feather so billowing 3D mounds have ZERO polygon edges!
          float warpR=vRad+(n1-0.5)*0.22+(n2-0.5)*0.12;
          float radialFade=1.-smoothstep(0.34,0.96,warpR);
          float body=smoothstep(0.10,0.68,n1*0.46+n2*0.36+vH*0.40+vRoll*0.16);
          float foamMask=clamp(max(body*0.78,web*smoothstep(0.06,0.58,vH+0.14)),0.,1.);
          float ndl=dot(N,sDir)*0.5+0.5;
          float domeAO=0.70+0.34*clamp(vH*1.12+0.18,0.,1.);
          float cellDepth=0.74+0.30*web;
          vec3 aquaShadow=mix(vec3(0.46,0.72,0.74),vec3(0.62,0.66,0.56),uSurge*0.42);
          vec3 brightCrest=mix(vec3(0.95,0.99,1.0),vec3(0.94,0.91,0.82),uSurge*0.26);
          vec3 col=mix(aquaShadow,brightCrest,smoothstep(0.18,0.86,ndl*0.60+vH*0.46+web*0.28))*domeAO*cellDepth;
          float sparkle=pow(max(0.0001,dot(N,normalize(sDir+vd))),32.0)*smoothstep(0.55,0.95,cellsMicro);
          col+=vec3(1.0,0.98,0.92)*sparkle*0.44*(1.-uSurge*0.45);
          float fres=pow(max(0.0001,abs(dot(N,vd))),0.85);
          float alpha=radialFade*fres*foamMask*smoothstep(0.04,0.28,vH+0.08)*(0.76+uSurge*0.18);
          if(alpha<0.01)discard;
          gl_FragColor=vec4(col*(0.24+0.76*day),clamp(alpha,0.,0.93));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    foam3DMesh=new Mesh(mergedFoam,foamMat);
    foam3DMesh.frustumCulled=false;
    foam3DMesh.renderOrder=5;
    foam3DMesh.name='Ilha Velha · Espuma 3D Cachoeira';
    root.add(foam3DMesh);
  }

  root.collider=waterfallStructures(forest,maps,root,soilMaps);
  const [upFallX,upFallZ]=toW(224.0,208.2);
  const [loFallX,loFallZ]=toW(169.8,207.4);
  root.inFallMist=eye=>{
    const d1=Math.hypot(eye.x-upFallX,eye.z-upFallZ,eye.y-(sea+6.8));
    const d2=Math.hypot(eye.x-loFallX,eye.z-loFallZ,eye.y-(sea+4.6));
    return Math.min(1,Math.max(Math.max(0,1-d1/7.5),Math.max(0,1-d2/6.8)));
  };
  const [poolCX,poolCZ]=toW(200,208);
  const [mouthCX,mouthCZ]=toW(118,195);
  const [bridgeCX,bridgeCZ]=toW(165,207);
  root.userData.bindMgRoots=u=>{
    if(u && material.uniforms.uMgRoots!==u)material.uniforms.uMgRoots=u;
  };
  root.userData.surge=0;
  let lastTickTime=null;
  let flowPhase=0, fallPhase=0, gustPhase=0;
  root.audioWeights=eye=>{
    const dUp=Math.hypot(eye.x-upFallX,eye.z-upFallZ,eye.y-(sea+6.8));
    const dLo=Math.hypot(eye.x-loFallX,eye.z-loFallZ,eye.y-(sea+4.6));
    const dBr=Math.hypot(eye.x-bridgeCX,eye.z-bridgeCZ,eye.y-(sea+5.2));
    const dLk=Math.hypot(eye.x-poolCX,eye.z-poolCZ);
    const stormVol=1.0+root.userData.surge*0.65;
    const waterfall=Math.min(1.85,Math.max(0,1-Math.min(dUp,dLo)/36)*stormVol);
    const rapids=Math.min(1.85,Math.max(0,1-dBr/28)*stormVol);
    const lake=Math.min(1,Math.max(0,1-(dLk-18)/42));
    return {waterfall,rapids,lake};
  };
  root.tick=(time,daylight,eye,rain=0,gust=0,climateUniforms=null)=>{
    // Smooth flood inertia ("cabeça d'água"): swells during heavy rain and slowly clears after!
    const dtTick=lastTickTime===null?0.016:Math.min(0.25,Math.max(0,time-lastTickTime));
    lastTickTime=time;
    const prevSurge=root.userData.surge;
    const rate=rain>prevSurge?0.35:0.12;
    const surge=prevSurge+(rain-prevSurge)*(1-Math.exp(-dtTick*rate));
    root.userData.surge=surge;
    // STRICTLY MONOTONIC accumulated shader phases (eliminates flow reversal & violent speed jumps!)
    flowPhase+=dtTick*(1.0+surge*0.52+gust*0.12);
    fallPhase+=dtTick*(1.0+surge*0.42);
    gustPhase+=dtTick*(1.0+gust*0.65);
    material.uniforms.uFlowClock.value=flowPhase;
    material.uniforms.uFallClock.value=fallPhase;
    material.uniforms.uGustClock.value=gustPhase;
    material.uniforms.uRain.value=rain;
    material.uniforms.uGust.value=gust;
    material.uniforms.uSurge.value=surge;
    if(climateUniforms?.sun?.value)material.uniforms.uSunDir.value.copy(climateUniforms.sun.value);
    material.uniforms.uTwilight.value=climateUniforms?.twilight?.value??0;
    // Physically raise/lower river & Lago da Mata water level between dry spell (-0.06m) and flood (+0.42m)
    // Applied in vertex shader scaled by (1 - mouthFade) so the river mouth NEVER detaches from the sea!
    const floodY=-0.06+surge*0.48;
    material.uniforms.uFloodY.value=floodY;
    surface.position.y=0;
    fallCurtains.position.y=floodY;
    // Advance floating dry leaves & twigs smoothly downstream (gentle natural speed increase in rain!)
    flTravel+=dtTick*(0.0085+surge*0.0055+gust*0.0018);
    // Two-sector LOD: never render waterfall curtains, fish, bugs, or upper palms when player is down in the mangrove!
    const distPool=Math.hypot(eye.x-poolCX,eye.z-poolCZ);
    const distMouth=Math.hypot(eye.x-mouthCX,eye.z-mouthCZ);
    const nearPool=distPool<195 && eye.y<200;
    const nearRiver=nearPool || distMouth<185;
    if(foam3DMesh)foam3DMesh.visible=nearPool;
    if(floatDebris){
      floatDebris.visible=nearRiver;
      if(nearRiver){
        const rLen=riverFloatRows.length-1;
        for(let i=0;i<floatDebrisCount;i++){
          const fd=floatDebrisData[i];
          // Continuous linear interpolation between river rows -> silky 60fps downstream glide (zero stepping!)
          const t=(fd.phase+flTravel*fd.speedScale)%1.0;
          const posF=t*rLen;
          const i0=Math.min(rLen-1,Math.floor(posF));
          const frac=posF-i0;
          const a=riverFloatRows[i0], b=riverFloatRows[i0+1];
          const ru=a[0]+(b[0]-a[0])*frac;
          const rv=a[1]+(b[1]-a[1])*frac;
          const rnx=a[2]+(b[2]-a[2])*frac;
          const rnz=a[3]+(b[3]-a[3])*frac;
          const rh=a[4]+(b[4]-a[4])*frac;
          const rr=a[5]+(b[5]-a[5])*frac;
          const mFade=ru<98?Math.min(1,Math.max(0,(98-ru)/16)):0;
          const [rx,rz]=toW(ru,rv);
          const dx=rnz*F.x-rnx*F.z,dz=rnz*F.z+rnx*F.x;
          const lat=fd.across*rr*0.76;
          const wx=rx+dx*lat, wz=rz+dz*lat;
          const wAmp=0.032+rain*0.062+surge*0.048+gust*0.028;
          const bob=(Math.sin(wx*0.36+wz*0.28-flowPhase*1.65)*0.5+Math.cos(wx*0.72-wz*0.55+flowPhase*2.45)*0.25)*wAmp*(1-mFade);
          const [bx,bz]=toW(b[0],b[1]), [ax,az]=toW(a[0],a[1]);
          const heading=Math.atan2(bx-ax,bz-az);
          flObj.position.set(wx,sea+rh+floodY*(1-mFade)+bob+0.042,wz);
          flObj.rotation.set(Math.sin(time*2.2+fd.spin)*0.06,heading+fd.spin+time*fd.spinRate*(0.35+surge*0.8),Math.cos(time*1.9+fd.spin)*0.06);
          flObj.scale.set(fd.twig?fd.s*2.1:fd.s,1,fd.twig?fd.s*0.26:fd.s*0.92);
          flObj.updateMatrix();
          floatDebris.setMatrixAt(i,flObj.matrix);
        }
        floatDebris.instanceMatrix.needsUpdate=true;
      }
    }
    plume.visible=nearPool && (mist.boundingSphere ? mist.boundingSphere.distanceToPoint(eye)<215 : true);
    foliage.visible=broms.visible=nearRiver;
    if(pebbles)pebbles.visible=nearRiver;
    if(broadleafs)broadleafs.visible=nearRiver;
    if(shrubs)shrubs.visible=nearPool;
    if(bamboos)bamboos.visible=nearPool;
    if(vines)vines.visible=nearPool;
    if(cliffVines)cliffVines.visible=nearPool;
    if(peperomiaMesh)peperomiaMesh.visible=nearPool;
    if(palmMesh)palmMesh.visible=nearPool;
    if(extraFerns)extraFerns.visible=nearPool;
    if(boulderFerns)boulderFerns.visible=nearPool;
    if(boulderBroms)boulderBroms.visible=nearPool;
    if(submergedDebris)submergedDebris.visible=nearPool;
    if(waterfallBubbles)waterfallBubbles.visible=nearPool;
    godRays.visible=nearPool && daylight>0.30 && rain<0.45;
    if(rainbowMesh)rainbowMesh.visible=nearPool && daylight>0.50 && rain<0.35;
    if(droplets)droplets.visible=nearPool;
    fallCurtains.visible=nearPool;
    lakeFish.visible=nearPool;
    bugs.visible=nearPool;
    if(root.userData.incenseClock)root.userData.incenseClock.value=time;
    if(root.userData.dripClock)root.userData.dripClock.value=time;
    if(nearPool){
      for(let i=0;i<lakeFishData.length;i++){
        const d=lakeFishData[i];
        const a=time*d.spd+d.ph;
        let x=d.cx+Math.cos(a)*d.rad, z=d.cz+Math.sin(a)*d.rad*0.78;
        let nx=d.cx+Math.cos(a+0.08)*d.rad, nz=d.cz+Math.sin(a+0.08)*d.rad*0.78;
        // Gently dart away when the player/swimmer dives close!
        const pd=Math.hypot(x-eye.x,z-eye.z);
        if(pd<5.5 && Math.abs(eye.y-d.y)<3.8){
          const flee=(5.5-pd)*0.48;
          const fx=(x-eye.x)/Math.max(0.2,pd), fz=(z-eye.z)/Math.max(0.2,pd);
          x+=fx*flee; z+=fz*flee; nx=x+fx*0.5; nz=z+fz*0.5;
        }
        fObj.position.set(x,d.y+Math.sin(time*1.5+d.ph)*0.08,z);
        fObj.rotation.set(0,Math.atan2(nx-x,nz-z)+Math.sin(time*(pd<5.5?14.0:7.5)+d.ph)*0.14,0);
        fObj.scale.setScalar(d.sz);
        fObj.updateMatrix();
        lakeFish.setMatrixAt(i,fObj.matrix);
      }
      lakeFish.instanceMatrix.needsUpdate=true;
    }
    material.uniforms.clock.value=time;
    rock.material.userData.clock.value=time;
    if(pebbles)pebbles.userData.clock.value=time;
    material.uniforms.day.value=daylight;
  };
  return root;
}
