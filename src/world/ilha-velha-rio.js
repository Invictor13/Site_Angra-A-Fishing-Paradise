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

function loadBotanicalTex(url){
  if(typeof document==='undefined' || typeof TextureLoader==='undefined')return null;
  const tex=new TextureLoader().load(url);
  tex.colorSpace=SRGBColorSpace;
  tex.magFilter=LinearFilter;
  tex.minFilter=LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  return tex;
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
  const mat=new MeshStandardMaterial({
    color:0x6f9638,
    map:soilMaps?.moss??null,
    roughness:0.94,
    metalness:0.0,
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
  const mat=new MeshStandardMaterial({roughness:.22,metalness:.04});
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
    new Vector3(0,-0.35,0),
    new Vector3(0.32,2.4,0.08),
    new Vector3(0.75,5.3,0.16),
    new Vector3(1.05,7.8,0.22),
  ]);
  const trunkGeo=new TubeGeometry(trunkCurve,10,0.145,6,false);
  const tp=trunkGeo.attributes.position;
  for(let vi=0;vi<tp.count;vi++){
    const y=tp.getY(vi);
    const t=Math.max(0,Math.min(1,y/7.8));
    const c=trunkCurve.getPointAt(t);
    const taper=1.42-0.70*t+Math.sin(t*28.0)*0.036;
    tp.setXYZ(vi,c.x+(tp.getX(vi)-c.x)*taper,c.y+(tp.getY(vi)-c.y)*taper,c.z+(tp.getZ(vi)-c.z)*taper);
  }
  trunkGeo.computeVertexNormals();
  const trunkMat=new MeshStandardMaterial({color:0x78654e,...(barkTex?{map:barkTex}:{}),roughness:0.88});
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
  const crowns=new InstancedMesh(crownGeo,new MeshStandardMaterial({map:tex,alphaTest:0.42,side:DoubleSide,roughness:0.78}),sites.length);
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
  // Cohesive damp aged-timber palette (eliminates harsh zebra stripes on bridge & boardwalk, ref 04-cachoeiras.png!)
  const woodMain=0x5d432e,woodWet=0x493424,woodLight=0x694c34,woodDark=0x3a291c,mossBark=0x43462d,white=0xffffff;
  const roofA=0x523f2d,roofMoss=0x464d2c,roofTrim=0x3f2d1e,altarStone=0x757268,goldGlow=0xffcf78;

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
  walkway([[165,198.5,6.68],[165,203,7.12],[165,207,7.32],[165,211,7.15],[165,215.5,6.88]],2.18,.44,true);

  // 1b. Clear, dry wooden bridgehead access structures (zero wading in water or climbing vertical cliff walls!)
  {
    const landU=165, landV=198.5, landY=6.68;
    // Welcoming north bridgehead platform joining both trails smoothly to the bridge
    addBox('wood',landU,landY-.07,landV-.45,2.75,.14,2.45,woodMain);
    addBox('solid',landU,landY-.07,landV-.45,2.75,.14,2.45,white);
    for(const pu of [landU-1.22,landU+1.22])for(const pv of [landV-1.52,landV+.62]){
      const gf=Math.min(landY-.85,hAt(pu,pv)-.75);
      addLog('bark',pu,gf,pv,pu,landY-.02,pv,.108,woodWet);
    }
    // Rustic wooden entrance arch + warm hanging lantern marking the bridge entry from beach & trail!
    addLog('bark',landU-1.20,landY,landV-.15,landU-1.20,landY+2.68,landV-.15,.105,woodDark);
    addLog('bark',landU+1.20,landY,landV-.15,landU+1.20,landY+2.68,landV-.15,.105,woodDark);
    addLog('bark',landU-1.55,landY+2.62,landV-.15,landU+1.55,landY+2.62,landV-.15,.098,mossBark);
    addBox('roof',landU,landY+2.86,landV-.15,3.25,.12,.92,roofMoss);
    addLog('bark',landU,landY+2.60,landV-.15,landU,landY+2.36,landV-.15,.02,woodDark);
    addBox('glow',landU,landY+2.22,landV-.15,.18,.24,.18,goldGlow);
    addBox('bark',landU,landY+2.35,landV-.15,.22,.05,.22,woodDark);
    addBox('bark',landU,landY+2.08,landV-.15,.20,.04,.20,woodDark);

    // Ramp A: smooth elevated wooden stairway/ramp from dry beach-side path (u=155.5, v=194.2) up to north bridgehead!
    const lowStartY=Math.max(hAt(155.5,194.2)+0.18,4.95);
    const lowMidY=Math.max(hAt(160.2,196.4)+0.42,(lowStartY+landY)*0.5);
    walkway([[155.5,194.2,lowStartY],[160.2,196.4,lowMidY],[164.0,198.2,landY]],2.15,.44,true);
    // Flat earthen-contact entry step deck so player walks effortlessly onto the first plank
    addBox('wood',155.0,lowStartY-.08,194.0,2.35,.16,1.85,woodWet);
    addBox('solid',155.0,lowStartY-.08,194.0,2.35,.16,1.85,white);

    // Ramp B: wooden boardwalk connecting the north bridgehead along the upper west trail (oeste)
    const eastEndY=Math.max(hAt(179.0,195.8)+0.18,6.75);
    const eastMidY=Math.max(hAt(172.0,198.5)+0.35,(landY+eastEndY)*0.52);
    walkway([[166.0,198.5,landY],[172.0,198.5,eastMidY],[179.0,195.8,eastEndY]],2.08,.48,true);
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
      // Wet rainforest timber gleams softly under the waterfall mist; aged sapê roof carries real moss texture
      const roughness=k==='wood'?.38:k==='bark'?.64:k==='roof'?.90:.84;
      const m=new Mesh(g,new MeshStandardMaterial({vertexColors:true,...(map?{map}:{}),roughness}));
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
    // Keep plants out of the bridge, access ramps & lakeside boardwalk decks
    if(su>162.4 && su<167.6 && sv>197 && sv<217)return null;
    if(su>153.5 && su<180.5 && sv>192.5 && sv<200.5)return null;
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
    // End the river ribbon cleanly BEFORE the ocean plane (h <= 0.08) so two waters NEVER overlap or cause double-diving!
    const mouthFade=h<0.85?Math.min(1,Math.max(0,(0.85-h)/0.78)):0;
    const waterY=sea+Math.max(h,0.03);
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
          const size=.68+randomAt(i,side,863)*1.52;
          const mY=minSurvey(x,z,size*0.55);
          rocks.push([x,sea+mY-size*.28,z,size,0]);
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
      // Project the falling sheet away from the steep triangulated rock face.
      const push=fall*(1.43+.37*Math.sin(across*13.+s*.21)+.22*Math.cos(s*1.23+across*4.));
      pos.push(x-dz*push,waterY,z+dx*push);
      flow.push(across,travel,fall,foam);
      const j=i*(segments+1)+k;
      const prev=j-segments-1;
      if(i && k)indices.push(prev-1,j-1,j,prev-1,j,prev);
      if(fall<.3 && (k===1 || k===segments-1) && i%5===0 && s<374 && depth>-.8 &&
        randomAt(i,k,850)<.58+foam*.4){
        const br=.52+randomAt(i,k,851)*1.55;
        const minBank=minSurvey(x,z,br*0.58);
        rocks.push([x,sea+Math.min(h-.30,minBank-br*.36),z,br,depth]);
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
  const material=new ShaderMaterial({
    transparent:true,side:DoubleSide,depthWrite:false,
    uniforms:{
      clock:{value:0},day:{value:1},grain:{value:maps?.albedo},ripples:{value:maps?.sandNormal},
      uRocks:{value:uRockVec4},uRockFlow:{value:uRockFlowArr}
    },
    vertexShader:`
      attribute vec4 flow;
      attribute float riverDepth;
      attribute float rapid;
      attribute float mouthFade;
      varying float channelDepth;
      varying float rapidAmt;
      varying float estuaryFade;
      varying vec4 route;
      varying vec3 point;
      void main(){
        route=flow;
        channelDepth=riverDepth;
        rapidAmt=rapid;
        estuaryFade=mouthFade;
        point=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      uniform sampler2D grain,ripples;
      uniform float clock,day;
      uniform vec4 uRocks[36];
      uniform vec2 uRockFlow[36];
      varying float channelDepth;
      varying float rapidAmt;
      varying float estuaryFade;
      varying vec4 route;
      varying vec3 point;
      float causticFromWaves(vec2 n1, vec2 n2){
        float d1 = length(n1 * 2.15 + n2 * 1.45);
        float d2 = length(n1 * 1.65 - n2 * 2.05);
        float cell = min(d1, d2);
        return smoothstep(0.16, 0.78, cell) * smoothstep(0.05, 0.9, 1.0 - abs(n1.x - n2.y) * 1.4);
      }
      void main(){
        vec3 eye=normalize(cameraPosition-point);
        float bank=smoothstep(.34,.93,abs(route.x));
        float speed=1.45+rapidAmt*2.15+route.z*2.6;
        vec2 uv=vec2(route.x*1.65,(route.y-clock*speed)*.24);
        vec2 n1=texture2D(ripples,uv).rg-.5;
        vec2 n2=texture2D(ripples,mat2(.76,-.65,.65,.76)*point.xz*.30+clock*vec2(-.032,.028)).rg-.5;
        vec2 wave=n1+n2*.85;
        float fine=texture2D(grain,uv*vec2(3.2,.82)+wave*.12).g;
        // Fixed Z-scroll sign (+clock moves downstream toward -Z, matching riverRows!)
        float fine2=texture2D(grain,point.xz*.88+vec2(-clock*0.04,clock*0.24)).r;
        float fine3=texture2D(grain,point.xz*1.65+vec2(clock*0.05,clock*0.36)).g;
        float streak=texture2D(grain,uv*vec2(1.9,.42)).g;
        // === DIRECTIONAL BOULDER IMPACT FOAM (NO 360° rings! Upstream impact crescent + trailing V-wake only!) ===
        float rockCollar=0.;
        float rockWake=0.;
        float rockRipple=0.;
        float energy=0.58+0.42*clamp(rapidAmt*1.5+route.z,0.,1.);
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
        float fresnel=pow(1.-clamp(abs(eye.y+dot(wave+vec2(rockRipple),eye.xz)*.58),0.,1.),3.4);
        float shallow=1.-smoothstep(.08,2.9,channelDepth);
        float bankShade=mix(1.,0.46,smoothstep(.42,.95,abs(route.x))*(1.-estuaryFade*.4));
        vec3 deepPool=mix(vec3(.004,.078,.056),vec3(.018,.040,.024),estuaryFade);
        vec3 shallowPool=mix(vec3(.022,.205,.128),vec3(.036,.075,.046),estuaryFade);
        vec3 water=mix(deepPool,shallowPool,shallow)*bankShade;
        float aeration=clamp((rockCollar*0.42+rockWake*0.36+rapidAmt*0.34+smoothstep(0.35,0.85,route.z)*0.68),0.,1.)*(1.-estuaryFade);
        water=mix(water,vec3(.08,.36,.32),aeration*0.48);
        float caustic=causticFromWaves(n1, n2);
        float causticSharp=pow(max(0.0001,clamp(caustic*1.25,0.,1.)),2.2);
        water+=vec3(.22,.36,.18)*causticSharp*(.32+.68*shallow)*(1.-estuaryFade*.85)*bankShade;
        vec3 reflCol=mix(vec3(.045,.17,.12),vec3(.04,.08,.05),estuaryFade);
        water=mix(water,reflCol,.48*fresnel);
        water+=vec3(.34,.48,.40)*smoothstep(.18,.52,wave.x+wave.y+rockRipple)*(.50+.72*rapidAmt)*(1.-estuaryFade*.7);
        // Tightened waterfall threshold so calm Lago da Mata stays clear emerald RIGHT up to the lip!
        float fallTex=smoothstep(0.20,0.72,streak*0.46+fine*0.34+fine2*0.38);
        float fallLip=smoothstep(0.34,0.62,route.z)*(1.-smoothstep(0.75,0.99,route.z));
        float falls=smoothstep(0.42,0.86,route.z)*(0.45+0.88*fallTex+0.34*fallLip)*(1.-bank*.46);
        float churn=(1.-route.z)*route.w*(1.-bank*.65)*(.48+1.35*fine+0.78*fine2+wave.y*.42);
        float riffle=rapidAmt*(1.-route.z)*smoothstep(.24,.64,fine*.52+streak*.46+fine2*.38+wave.y*.45)*(1.-bank*.24)*0.88;
        float bankLace=bank*smoothstep(.0,.35,1.-channelDepth*.9)*smoothstep(.28,.58,fine+wave.x*.22)*.34*(1.-estuaryFade);
        float rockFoam=clamp(rockCollar+rockWake,0.,0.86);
        float foam=clamp(max(max(max(falls,churn),riffle),rockFoam)+bankLace,0.,1.);
        vec3 foamTint=mix(vec3(.82,.92,.94),vec3(.97,.99,1.0),smoothstep(0.25,0.88,foam));
        vec3 col=mix(water,foamTint,foam);
        float baseAlpha=mix(.84-.40*shallow+.16*fresnel,.98,foam);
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
      uniform float day;
      void main(){
        gl_FragColor=vec4(vec3(.08+.9*day),opacity*(1.-smoothstep(0.,.5,length(gl_PointCoord-.5))));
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
    [173.8,201.5,2.8],[174.5,213.8,2.7],[170.5,201.2,2.6],[171.2,214.2,2.5],
    [168.0,202.2,2.2],[168.6,213.0,2.3],[163.5,199.8,2.4],[163.8,215.2,2.3],
    // Terraced outcrops breaking up the smooth steep dirt bank opposite the temple (fixes bare vertical walls!)
    [188.0,191.5,2.8],[195.0,189.0,3.2],[204.0,189.8,2.8],[212.0,191.5,3.0],
    [183.5,193.8,2.3],[192.2,193.5,2.1],[200.5,192.2,2.5],[208.5,192.8,2.4],
    [217.5,193.5,2.9],[221.5,197.2,2.5],[177.0,195.5,2.5],[173.5,214.0,2.3],
    // Clear terraced framing along the south boardwalk (north bridgehead access is now a clear wooden ramp!)
    [169.5,216.8,1.9],[172.2,218.2,2.2],[175.4,217.6,1.8],[178.2,219.5,2.0],
    [181.2,222.5,2.3],[185.0,224.2,2.6],[191.0,225.8,2.4],
  ]){
    const [wx,wz]=toW(hu,hv);
    const minW=minSurvey(wx,wz,hs*0.62);
    rocks.push([wx,sea+minW-hs*.54,wz,hs,0,false,hs*0.72,sea+minW+hs*0.18]);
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
  const palmSites=[];
  for(const [pu,pv,ps] of [
    [228.0,224.8,1.15],[221.5,227.5,1.05],[204.5,228.0,1.18],[193.5,226.5,1.02],
    [232.0,200.5,1.22],[224.5,194.2,1.08],[212.5,191.2,1.12],[196.0,189.8,1.15],
    [182.5,192.5,1.04],[172.0,196.8,0.96],[172.2,219.5,1.02],[161.5,217.0,0.95],
  ]){
    const [px,pz]=toW(pu,pv), py=survey(px,pz);
    if(py>4.0)palmSites.push([px,sea+py,pz,ps]);
  }
  const palmMesh=riverPalms(palmSites,soilMaps?.bark??null);
  if(palmMesh)root.add(palmMesh);
  // === CONTINUOUS FULL-WIDTH SCULPTED 3D WATERFALL SHEETS (zero sausage gaps, zero rectangular seams!) ===
  const fallCurtains=new Group();
  fallCurtains.name='Ilha Velha · Cortinas Cachoeira';
  {
    const curtainMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.clock,day:material.uniforms.day,grain:{value:maps?.albedo??null}},
      vertexShader:`
        uniform float clock;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main(){
          vUv=uv;
          // Subtle living ripple pulsing smoothly down the full-width 3D sheet (vUv.y: 0=lip -> 1=plunge)
          float pulse=(sin(vUv.y*16.0-clock*7.2+vUv.x*22.0)*0.05+cos(vUv.x*34.0-clock*4.8)*0.032)*sin(vUv.y*3.14159);
          vec3 displaced=position+normal*pulse;
          vec4 wp=modelMatrix*vec4(displaced,1.);
          vWorldPos=wp.xyz;
          vNormalW=normalize(mat3(modelMatrix)*normal);
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
      fragmentShader:`
        uniform float clock,day; uniform sampler2D grain;
        varying vec2 vUv; varying vec3 vNormalW; varying vec3 vWorldPos;
        void main(){
          // vUv.x = 0..1 across full waterfall width; vUv.y = 0 (top lip) -> 1 (submerged bottom)
          vec3 viewDir=normalize(cameraPosition-vWorldPos);
          float facing=abs(dot(normalize(vNormalW),viewDir));
          float n1=texture2D(grain,vec2(vUv.x*4.5, vUv.y*1.9-clock*1.45)).g;
          float n2=texture2D(grain,vec2(vUv.x*9.2+0.19, vUv.y*3.4-clock*2.15)).r;
          float n3=texture2D(grain,vec2(vUv.x*2.4, vUv.y*1.1-clock*0.95)).b;
          float streak=texture2D(grain,vec2(vUv.x*14.5, vUv.y*0.85-clock*1.85)).g;
          // Natural multi-stream sculpted lobes inside ONE continuous sheet (never dark gaps!)
          float lobe=0.5+0.5*sin(vUv.x*25.0+n3*2.4);
          // Soft rock-hugging side feathering + smooth top crest + deeply submerged bottom blend
          float sideFade=smoothstep(0.0,0.08,vUv.x)*(1.-smoothstep(0.92,1.0,vUv.x));
          float topFade=smoothstep(0.0,0.10,vUv.y);
          float botFade=1.-smoothstep(0.68,0.99,vUv.y);
          float lipCrest=smoothstep(0.03,0.16,vUv.y)*(1.-smoothstep(0.16,0.42,vUv.y))*0.42;
          float botBoil=smoothstep(0.46,0.84,vUv.y)*0.55;
          float foamVein=smoothstep(0.28,0.72,n1*0.38+n2*0.34+streak*0.42+lobe*0.18);
          float glint=pow(max(0.0001,streak*0.58+n2*0.42),3.0)*smoothstep(0.05,0.75,facing);
          vec3 clearWater=mix(vec3(0.04,0.34,0.34),vec3(0.22,0.62,0.60),clamp(n3*0.55+facing*0.45,0.,1.));
          vec3 foamWhite=mix(vec3(0.84,0.95,0.96),vec3(1.0,1.0,1.0),smoothstep(0.32,0.88,foamVein+botBoil+lipCrest));
          vec3 col=mix(clearWater,foamWhite,clamp(foamVein*0.82+botBoil*0.62+lipCrest,0.,1.));
          col+=vec3(0.82,0.96,0.97)*glint*0.38;
          col*=0.80+0.26*clamp(vNormalW.y*0.6+0.4,0.,1.);
          float alpha=clamp((0.62+foamVein*0.34+botBoil*0.24)*sideFade*topFade*botFade,0.,0.94);
          gl_FragColor=vec4(col*(0.18+0.82*day),alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    // Inner continuous translucent emerald-aqua water curtain tucked behind the frothy sheet for real depth
    const liquidMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.clock,day:material.uniforms.day,grain:{value:maps?.albedo??null}},
      vertexShader:curtainMat.vertexShader,
      fragmentShader:`
        uniform float clock,day; uniform sampler2D grain;
        varying vec2 vUv; varying vec3 vNormalW; varying vec3 vWorldPos;
        void main(){
          vec3 viewDir=normalize(cameraPosition-vWorldPos);
          float facing=abs(dot(normalize(vNormalW),viewDir));
          float n1=texture2D(grain,vec2(vUv.x*5.2, vUv.y*2.2-clock*1.75)).g;
          float n2=texture2D(grain,vec2(vUv.x*11.0+0.31, vUv.y*1.2-clock*1.25)).r;
          float sideFade=smoothstep(0.0,0.07,vUv.x)*(1.-smoothstep(0.93,1.0,vUv.x));
          float topFade=smoothstep(0.0,0.08,vUv.y);
          float botFade=1.-smoothstep(0.72,1.0,vUv.y);
          float spec=pow(max(0.0001,n1*0.55+n2*0.45),3.4);
          vec3 col=mix(vec3(0.03,0.34,0.33),vec3(0.32,0.74,0.72),clamp(facing*0.55+n1*0.35,0.,1.));
          col+=vec3(0.92,0.99,1.0)*spec*0.52;
          float alpha=sideFade*topFade*botFade*(0.62+0.26*facing+spec*0.18);
          gl_FragColor=vec4(col*(0.16+0.84*day),clamp(alpha,0.,0.88));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const buildSheet=(u0,v0,yTop,u1,v1,yBot,width,offsetBack=0,segU=36,segV=18)=>{
      const [x0,z0]=toW(u0,v0),[x1,z1]=toW(u1,v1);
      const fx=x1-x0, fz=z1-z0, len=Math.hypot(fx,fz)||1;
      const nx=fx/len, nz=fz/len;
      const px=-nz, pz=nx;
      const posArr=[], uvArr=[], idxArr=[];
      for(let iv=0;iv<=segV;iv++){
        const v=iv/segV; // 0 (crest lip) -> 1 (plunge deeply below water surface)
        const horiz=Math.pow(v,0.74);
        const vert=Math.pow(v,1.38);
        const archDrop=v*v*0.45;
        for(let iu=0;iu<=segU;iu++){
          const u=iu/segU;
          const across=u-0.5;
          // Fan gently wider at the bottom so waterfall fills the entire rocky alcove!
          const wAt=width*(1.0+v*0.14);
          const edgeCurl=Math.pow(Math.abs(across)*2.0,2.2)*0.32;
          // Sculpted organic longitudinal ribs so the sheet looks like rich 3D plunging water, never a flat plane!
          const bulge=(0.24*Math.sin(u*Math.PI*6.0+v*0.8)+0.13*Math.cos(u*Math.PI*13.0-v*1.4))*Math.sin(v*Math.PI);
          const shift=offsetBack+bulge-edgeCurl;
          const x=x0+fx*horiz+px*(across*wAt)+nx*shift;
          const z=z0+fz*horiz+pz*(across*wAt)+nz*shift;
          const y=yTop+(yBot-yTop)*vert-archDrop;
          posArr.push(x,y,z);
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
    const addChute=(u0,v0,yTop,u1,v1,yBot,width)=>{
      // Inner continuous glossy emerald water curtain extending safely beneath the lake surface
      const inner=new Mesh(buildSheet(u0,v0,yTop+0.12,u1,v1,yBot-0.75,width+0.6,-0.22,36,18),liquidMat);
      inner.renderOrder=3;
      fallCurtains.add(inner);
      // Outer continuous frothy lacy whitewater sheet layered directly in front for lush 3D volume
      const outer=new Mesh(buildSheet(u0,v0,yTop+0.18,u1,v1,yBot-0.55,width+0.3,0.14,36,18),curtainMat);
      outer.renderOrder=4;
      fallCurtains.add(outer);
      // Fine mist & spray anchor bank across the full plunge impact line
      const [x0,z0]=toW(u0,v0),[x1,z1]=toW(u1,v1);
      const fx=x1-x0, fz=z1-z0, len=Math.hypot(fx,fz)||1;
      const px=-fz/len, pz=fx/len;
      for(let d=0;d<130;d++){
        const sOff=(randomAt(d,u0,1241)-0.5)*width*1.12;
        const fPush=0.76+randomAt(d,v0,1242)*0.30;
        dropletAnchors.push(x0+fx*fPush+px*sOff,yBot+0.36,z0+fz*fPush+pz*sOff);
      }
    };
    const plungeMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.clock,day:material.uniforms.day,grain:{value:maps?.albedo??null}},
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        uniform float clock,day; uniform sampler2D grain; varying vec2 vUv;
        void main(){
          // Soft organic foaming apron expanding smoothly downstream (zero hard square edge or fake concentric rings!)
          vec2 p=(vUv-vec2(0.5,0.44))*2.0;
          float r=length(p*vec2(0.95,1.08));
          float n1=texture2D(grain,vUv*3.4+vec2(clock*0.18,-clock*0.52)).g;
          float n2=texture2D(grain,vUv*6.8-vec2(clock*0.26,clock*0.44)).r;
          float n3=texture2D(grain,vUv*2.1+vec2(0.3,-clock*0.32)).b;
          float warp=r+(n3-0.5)*0.28;
          float edge=1.-smoothstep(0.18,0.92,warp);
          float core=smoothstep(0.52,0.02,r)*0.68;
          float lace=smoothstep(0.24,0.74,n1*0.48+n2*0.38+n3*0.28+core);
          float alpha=edge*lace*0.80;
          vec3 col=mix(vec3(0.66,0.88,0.88),vec3(0.99,1.0,1.0),smoothstep(0.28,0.90,lace+core*0.4));
          gl_FragColor=vec4(col*(0.20+0.80*day),alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const addPlunge=(u,v,y,w,d)=>{
      const [px,pz]=toW(u,v);
      const pg=new PlaneGeometry(w,d,1,1);
      pg.rotateX(-Math.PI/2);
      const pm=new Mesh(pg,plungeMat);
      pm.position.set(px,y+0.09,pz);
      pm.renderOrder=4;
      fallCurtains.add(pm);
    };
    // Upper full-width continuous 3D cascade plunging into Lago da Mata (zero side gaps!)
    addChute(229.2,208.8,sea+7.65,223.8,208.2,sea+5.92,10.6);
    addPlunge(223.0,208.2,sea+6.02,13.5,10.5);
    // Lower full-width continuous 3D spillway chute under the bridge (spans rock wall to rock wall!)
    addChute(175.4,207.2,sea+6.14,169.4,207.4,sea+3.84,10.4);
    addPlunge(168.8,207.4,sea+3.95,12.2,9.8);
    // 3rd layer: ultra-fine side spray veils & glossy rock-runoff sheen so flanking rocks never look dry!
    const veilMat=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{clock:material.uniforms.clock,day:material.uniforms.day,grain:{value:maps?.albedo??null}},
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        uniform float clock,day; uniform sampler2D grain; varying vec2 vUv;
        void main(){
          float n1=texture2D(grain,vec2(vUv.x*3.4,vUv.y*1.2+clock*1.35)).g;
          float n2=texture2D(grain,vec2(vUv.x*6.2,vUv.y*2.1+clock*1.95)).r;
          float edge=smoothstep(0.0,0.28,vUv.x)*(1.-smoothstep(0.72,1.0,vUv.x))*smoothstep(0.0,0.24,vUv.y)*smoothstep(1.0,0.72,vUv.y);
          float spec=pow(max(0.0001,n1*0.6+n2*0.4),2.4);
          vec3 col=mix(vec3(0.72,0.90,0.92),vec3(0.98,1.0,1.0),spec);
          gl_FragColor=vec4(col*(0.18+0.82*day),edge*(0.14+0.30*spec));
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
    addVeil(225.4,203.8,sea+6.85,3.2,2.2,Math.PI*0.42,0.26);
    addVeil(225.8,213.4,sea+6.85,3.2,2.2,Math.PI*0.58,0.26);
    addVeil(173.4,203.2,sea+4.95,2.8,2.4,Math.PI*0.46,0.28);
    addVeil(173.6,211.6,sea+4.95,2.8,2.4,Math.PI*0.54,0.28);
    // Glossy rock-runoff film across the central spillway sill rocks
    addVeil(172.2,207.4,sea+5.05,5.6,3.2,Math.PI*0.5,1.02);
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
  root.audioWeights=eye=>{
    const dUp=Math.hypot(eye.x-upFallX,eye.z-upFallZ,eye.y-(sea+6.8));
    const dLo=Math.hypot(eye.x-loFallX,eye.z-loFallZ,eye.y-(sea+4.6));
    const dBr=Math.hypot(eye.x-bridgeCX,eye.z-bridgeCZ,eye.y-(sea+5.2));
    const dLk=Math.hypot(eye.x-poolCX,eye.z-poolCZ);
    const waterfall=Math.min(1,Math.max(0,1-Math.min(dUp,dLo)/36));
    const rapids=Math.min(1,Math.max(0,1-dBr/28));
    const lake=Math.min(1,Math.max(0,1-(dLk-18)/42));
    return {waterfall,rapids,lake};
  };
  root.tick=(time,daylight,eye)=>{
    // Two-sector LOD: never render waterfall curtains, fish, bugs, or upper palms when player is down in the mangrove!
    const distPool=Math.hypot(eye.x-poolCX,eye.z-poolCZ);
    const distMouth=Math.hypot(eye.x-mouthCX,eye.z-mouthCZ);
    const nearPool=distPool<195 && eye.y<200;
    const nearRiver=nearPool || distMouth<185;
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
    godRays.visible=nearPool && daylight>0.30;
    if(rainbowMesh)rainbowMesh.visible=nearPool && daylight>0.50;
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
