import {BufferGeometry,CatmullRomCurve3,Color,DoubleSide,Float32BufferAttribute,
  IcosahedronGeometry,InstancedMesh,MeshLambertMaterial,MeshStandardMaterial,Object3D,PlaneGeometry,TextureLoader,
  SRGBColorSpace,MeshDepthMaterial,RGBADepthPacking,TubeGeometry,Vector3} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {noise,randomAt,bedHeight} from './seabed-field.js';
import {granite} from './ilha-velha-rio.js';
import {riverRows} from './ilha-velha-aguas.js';
import {villageReserve,villageGardens,streetVAtCoord,onVillageFootprint} from './ilha-velha-vila.js';
import {carregarEspecie,obterEspecieCarregada,obterGeometriaPorLod} from './natureza/carregador.js';
import {FOREST_TRAILS,distToForestTrail} from './ilha-velha-trilhas.js';
import barkUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-musgo.jpg';
import jucaraPalmUrl from '../../modelos/Ambientes/ilha-velha/mata/palmeira-jucara.png';

const river=[[315,425],[323,385],[307,346],[331,309],[302,273],[274,259],[246,220],
  [198,205],[154,206],[114,189],[92,185]];
export const forestTrails=FOREST_TRAILS.map(t=>t.pts);
function onTrail(u,v,pad=3.2){
  return distToForestTrail(u,v)<pad;
}
function riverBank(u,v){
  if(u>=173 && u<=227 && v>175 && v<237){
    const row=riverRows.find(p=>p[0]<=u);
    if(Math.abs(v-row[1])<row[5]+1)return true;
  }
  if(u>345 || v>440 || v<170)return false;
  for(let i=1;i<river.length;i++){
    const [x,z]=river[i-1],dx=river[i][0]-x,dz=river[i][1]-z;
    const t=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz)));
    if((u-x-t*dx)**2+(v-z-t*dz)**2<100)return true;
  }
  return false;
}

// One shared model per species and distance. All dimensions in metres.
export function model(kind,lod){
  const points=[],colors=[],color=new Color(),uv=[];
  const {sin,cos}=Math;
  function tri(a,b,c,tint,light=1){
    uv.push(-1,0,-1,0,-1,0);
    points.push(...a,...b,...c);
    color.setHex(tint).multiplyScalar(light);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  // Curved volumetric leaf card (2x2 or 1x1 arched shell) — breaks flat rectangular "paper" silhouettes!
  function curvedBlade(originFn,cell,t0,t1,u0,u1,tint,segsU=2,segsV=2,dome=0.14){
    const x=(cell%2)*.5+.006,y=cell<2?.506:.006;
    const grid=[];
    for(let iv=0;iv<=segsV;iv++){
      const vt=iv/segsV;
      const t=t0+(t1-t0)*vt;
      const row=[];
      for(let iu=0;iu<=segsU;iu++){
        const vu=iu/segsU;
        const side=vu*2-1;
        const arch=dome*(1-side*side*0.9)*(0.35+0.65*Math.sin(vt*Math.PI));
        const p=originFn(side,vt,arch);
        const su=x+.488*(u0+(u1-u0)*vu);
        const sv=y+.488*t;
        row.push({p,su,sv});
      }
      grid.push(row);
    }
    const pushV=(v,colMul=1)=>{
      points.push(v.p[0],v.p[1],v.p[2]);
      uv.push(v.su,v.sv);
      color.setHex(tint).multiplyScalar(colMul);
      colors.push(color.r,color.g,color.b);
    };
    for(let iv=0;iv<segsV;iv++){
      for(let iu=0;iu<segsU;iu++){
        const a=grid[iv][iu],b=grid[iv+1][iu],c=grid[iv+1][iu+1],d=grid[iv][iu+1];
        pushV(a,1);pushV(b,1);pushV(c,1);
        pushV(a,1);pushV(c,1);pushV(d,1);
      }
    }
  }
  // Convert flat leaf-card normals into soft spherical canopy normals + baked interior AO (kills flat "paper" shading!)
  function applySphericalCanopy(geo,centerY,rx,ry,rz,upBias=0.42,aoStrength=0.46){
    const pos=geo.attributes.position;
    const uvAttr=geo.attributes.uv;
    const colAttr=geo.attributes.color;
    const normAttr=geo.attributes.normal;
    if(!pos||!uvAttr||!normAttr)return;
    for(let i=0;i<pos.count;i++){
      if(uvAttr.getX(i)<0)continue; // leave bark/trunk cylindrical normals & colors untouched
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const nx=x/Math.max(0.1,rx);
      const ny=(y-centerY)/Math.max(0.1,ry);
      const nz=z/Math.max(0.1,rz);
      const rad=Math.hypot(nx,ny,nz);
      let sx=nx,sy=ny+upBias,sz=nz;
      const len=Math.hypot(sx,sy,sz)||1;
      sx/=len;sy/=len;sz/=len;
      // Blend slightly with upward sky normal for lush rainforest top-light gradient
      normAttr.setXYZ(i,sx,sy,sz);
      if(colAttr){
        // Interior + underside AO: core near trunk darkens gently while sunlit outer rim pops!
        const heightF=Math.max(0,Math.min(1,(ny+0.95)/1.75));
        const shellF=Math.max(0,Math.min(1,(rad-0.18)/0.85));
        const ao=(1-aoStrength)+(aoStrength*0.92)*(0.38*shellF+0.62*heightF)+0.08*Math.max(0,sy);
        const shade=Math.max(0.42,Math.min(1.12,ao));
        colAttr.setXYZ(i,colAttr.getX(i)*shade,colAttr.getY(i)*shade,colAttr.getZ(i)*shade);
      }
    }
    normAttr.needsUpdate=true;
    if(colAttr)colAttr.needsUpdate=true;
  }
  function blade(a,b,c,d,cell,t,u,left,right,tint){
    const x=(cell%2)*.5+.006,y=cell<2?.506:.006;
    const l=x+.488*left,r=x+.488*right,v=y+.488*t,w=y+.488*u;
    tri(a,b,c,tint);tri(a,c,d,tint);
    uv.length-=12;
    uv.push(l,v,l,w,r,w,l,v,r,w,r,v);
  }
  const palm=kind==='palm',banana=kind==='banana',bush=kind==='scrub',grass=kind==='grass',restinga=kind==='restinga';
  const jequitiba=kind==='jequitiba',embauba=kind==='embauba',manaca=kind==='manaca',amendoeira=kind==='amendoeira';
  const figueira=kind==='figueira',paubrasil=kind==='paubrasil',guapuruvu=kind==='guapuruvu';
  const isNewSpecies=jequitiba||embauba||manaca||amendoeira||figueira||paubrasil||guapuruvu;
  if(grass){
    const tufts=lod?4:7;
    for(let i=0;i<tufts;i++){
      const a=i*2.399+0.4,r=0.06+0.16*(i/tufts);
      const h=(0.24+0.18*((i*7)%5)/4);
      const leanX=cos(a)*0.14,leanZ=sin(a)*0.14;
      const w=0.042;
      const px=r*cos(a),pz=r*sin(a);
      const tint=i%3===0?0x7fb052:i%2?0x689e46:0x8ebd5c;
      tri([px-w*sin(a),0,pz+w*cos(a)],[px+w*sin(a),0,pz-w*cos(a)],[px+leanX,h,pz+leanZ],tint);
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(points,3));
    geo.setAttribute('color',new Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    return geo;
  }
  if(restinga){
    // True coastal beach restinga (salsa-da-praia / Ipomoea pes-caprae + low creeping dune grass):
    // prostrate horizontal runners radiating FLAT across the sand, NOT upright bushes!
    const runners=lod?4:7;
    for(let i=0;i<runners;i++){
      const ang=i*(6.283185/runners)+.35*sin(i*4.1);
      const reach=lod?.95:1.15+.32*((i*5)%3)/2;
      const segs=lod?3:5;
      let px=0,py=.022,pz=0;
      for(let s=1;s<=segs;s++){
        const t=s/segs;
        const bend=.22*sin(t*3.2+i*1.9);
        const nx=cos(ang+bend)*reach*t;
        const nz=sin(ang+bend)*reach*t;
        const ny=.016+.035*sin(t*2.4+i)+.014*t;
        // Thin trailing stem lying almost flush on the sand
        const sw=.016*(1-t*.35);
        const sx=-sin(ang+bend)*sw,sz=cos(ang+bend)*sw;
        tri([px-sx,py,pz-sz],[nx-sx,ny,nz-sz],[nx+sx,ny,nz+sz],0x6f7f38);
        tri([px-sx,py,pz-sz],[nx+sx,ny,nz+sz],[px+sx,py,pz+sz],0x5e6e2e);
        // Rounded / bilobed waxy olive-yellow leaves sprouting flat along the runner
        if(s>=1){
          for(const side of [-1,1]){
            if(lod && side<0 && s%2===0)continue;
            const la=ang+bend+side*(1.05+.25*sin(s+i));
            const leafR=.095+.035*(1-t*.45);
            const lx=nx+cos(la)*.055,lz=nz+sin(la)*.055;
            const ly=ny+.028+.02*cos(i+s);
            const lTint=(i+s+side)%3===0?0x7d9c44:(i+s)%2?0x688b3a:0x8eab4e;
            const fx=cos(la),fz=sin(la),rx=-fz,rz=fx;
            const p0=[nx,ny+.012,nz];
            const p1=[lx+rx*leafR*.68,ly+.016,lz+rz*leafR*.68];
            const p2=[lx+fx*leafR*.92,ly+.004,lz+fz*leafR*.92];
            const p3=[lx-rx*leafR*.68,ly+.016,lz-rz*leafR*.68];
            tri(p0,p1,p2,lTint);
            tri(p0,p2,p3,lTint,0.92);
          }
        }
        // Occasional delicate pinkish-lilac salsa-da-praia blossom on LOD 0
        if(!lod && s===segs-1 && i%2===0){
          const bx=nx+.04*cos(ang+1.2),bz=nz+.04*sin(ang+1.2),by=ny+.075;
          for(let p=0;p<4;p++){
            const pa=p*1.57+i*.6;
            const fx=cos(pa)*.048,fz=sin(pa)*.048;
            const sx2=-sin(pa)*.032,sz2=cos(pa)*.032;
            tri([bx,by,bz],[bx+fx+sx2,by+.025,bz+fz+sz2],[bx+fx-sx2,by+.025,bz+fz-sz2],p%2?0xd782b8:0xe59bc9);
          }
        }
        px=nx;py=ny;pz=nz;
      }
    }
    // Low wispy curved dune-grass shoots peeking cleanly from the crown
    const blades=lod?4:8;
    for(let i=0;i<blades;i++){
      const a=i*2.399+.8,r=.04+.18*(i/blades);
      const h=.16+.14*((i*3)%4)/3;
      const ox=r*cos(a),oz=r*sin(a);
      const wx=-sin(a)*.024,wz=cos(a)*.024;
      const tx=ox+cos(a)*.19,tz=oz+sin(a)*.19;
      tri([ox-wx,.005,oz-wz],[ox+wx,.005,oz+wz],[tx,h,tz],i%2?0x8ea854:0xa2b666);
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(points,3));
    geo.setAttribute('color',new Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    return geo;
  }
  const height=jequitiba?14.5:figueira?12.2:guapuruvu?15.8:paubrasil?9.8:embauba?10.6:manaca?8.2:amendoeira?6.8:palm?8.6:banana?2.5:bush?.45:6.8;
  const lean=jequitiba?0.45:figueira?0.35:guapuruvu?0.22:paubrasil?0.48:embauba?0.32:manaca?0.42:amendoeira?0.95:palm?1.65:banana?.18:.28;
  const axis=t=>lean*t*(2-t);
  if(lod<2 && !bush){
    const sides=lod?4:8, rings=lod?2:6;
    const baseR=jequitiba?.66:figueira?.58:guapuruvu?.34:paubrasil?.32:embauba?.20:manaca?.24:amendoeira?.30:banana?.20:palm?.21:.36;
    function trunk(i,j){
      const t=j/rings,a=i*6.283185/sides,r=baseR*(1.40-.68*t);
      return [axis(t)+r*cos(a),t*(height+1)-1,r*sin(a)];
    }
    for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
      const a=trunk(i,j),b=trunk(i+1,j),c=trunk(i+1,j+1),d=trunk(i,j+1);
      const bark=banana?(j<2?0x6d613b:0x768a3e):(embauba||guapuruvu)?(j%2?0xbbb6a4:0x9e9888):(jequitiba||figueira)?(j%2?0x5c4632:0x4b3826):j%2?0x86684a:0x75573e;
      tri(a,d,c,bark);tri(a,c,b,bark);
    }
    // Iconic flared buttress roots (sapopembas) anchoring giant Jequitibá emergents into the rainforest floor!
    if(jequitiba && !lod){
      for(let rt=0;rt<5;rt++){
        const ra=rt*1.2566+0.25*sin(rt*3.1);
        const rx=cos(ra), rz=sin(ra);
        const px=-rz*0.16, pz=rx*0.16;
        const reach=2.35+0.45*sin(rt*2.3);
        const hRoot=2.9+0.6*cos(rt*1.7);
        tri([rx*0.55+px,hRoot,rz*0.55+pz],[rx*0.55-px,hRoot,rz*0.55-pz],[rx*reach,-0.9,rz*reach],0x4b3826);
        tri([rx*0.55-px,hRoot,rz*0.55-pz],[rx*reach,-0.9,rz*reach],[rx*0.35-px*1.3,-0.9,rz*0.35-pz*1.3],0x3e2f20);
        tri([rx*0.55+px,hRoot,rz*0.55+pz],[rx*0.35+px*1.3,-0.9,rz*0.35+pz*1.3],[rx*reach,-0.9,rz*reach],0x543f2c);
      }
    }
  }
  // Ground rosettes + softer natural heliconia stalks on close shrubs.
  if(bush && !lod){
    for(let i=0;i<18;i++){
      const angle=i*2.4,outer=i/18;
      function tip(t,k){
        const r=t*(.18+.62*outer),width=.105*k;
        return [.45+r*cos(angle)-width*sin(angle),
          .14+t*(.78-.44*outer)-.34*t*t*outer,.35+r*sin(angle)+width*cos(angle)];
      }
      for(let j=0;j<3;j++){
        const t=j/3,u=(j+1)/3;
        blade(tip(t,-1),tip(u,-1),tip(u,1),tip(t,1),3,t,u,0,1,i%3===0?0x9ec77a:0x7ea85d);
      }
    }
    for(let h=0;h<2;h++){
      const bx=.36+h*.26,bz=.28+h*.22;
      tri([bx-.025,.08,bz],[bx+.025,.08,bz],[bx,.78+h*.12,bz+.02],0x426625);
      for(let b=0;b<3;b++){
        const by=.54+b*.09,dir=b%2?1:-1;
        tri([bx,by,bz],[bx+dir*.10,by+.07,bz+.02],[bx,by+.10,bz],b%2?0xb83324:0xd44b2a);
      }
    }
  }
  if(palm || banana){
    const count=banana?(lod?8:11):(lod?9:14),steps=lod?4:10;
    for(let i=0;i<count;i++){
      const a=i*2.399,f=i/count,L=(palm?4.6:2.25)*(.65+.35*f);
      const tint=banana?(i%3===0?0xa6cf82:i%2?0xc4e29d:0x8eb86b):(f>.86?0xe1b375:i%2?0xf7ffe4:0xcce5bc);
      function leaf(t,k){
        const r=L*t,width=(palm?1.08:.72)*(banana?Math.sin(Math.min(1,t*1.12)*Math.PI)*.78+.22:1);
        const yOff=banana
          ? height-.18*f+L*t*(1.05-.42*f-t*(.78+.38*f))-Math.abs(k)*width*.24
          : height+L*t*(1.4-.83*f-t*(.64+.58*f))-Math.abs(k)*width*.45;
        return [lean+r*cos(a)-k*width*sin(a),yOff,r*sin(a)+k*width*cos(a)];
      }
      for(let j=0;j<steps;j++){
        const t=j/steps,u=(j+1)/steps;
        for(const k of [-1,1]){
          const a0=leaf(t,0),b=leaf(u,0),c=leaf(u,k),d=leaf(t,k);
          blade(a0,b,c,d,palm?2:3,t,u,.5,.5+k*.5,tint);
        }
      }
    }
    // Hanging golden-green banana bunch on close banana trees (03-vila-caicara foreground).
    if(banana && !lod){
      const bx=lean+.22,by=height-.34;
      for(let r=0;r<4;r++){
        const ry=by-r*.15,rad=.15-r*.02;
        for(let s=0;s<5;s++){
          const a1=s*1.256,a2=(s+1)*1.256;
          tri([bx+rad*cos(a1),ry,rad*sin(a1)],[bx+rad*cos(a2),ry,rad*sin(a2)],[bx,ry-.16,0],r<2?0xc4cf44:0xe5c842);
        }
      }
    }
  }else if(isNewSpecies){
    const segU=lod===2?1:2, segV=lod===2?1:2;
    if(jequitiba){
      // Monumental umbrella-crowned emergent (wide spreading boughs + layered curved cloud lobes!)
      const rad=6.6;
      if(lod<2){
        for(let b=0;b<6;b++){
          const ba=b*1.0472+0.2*sin(b*2.9);
          const bx=lean+cos(ba)*rad*0.58, bz=sin(ba)*rad*0.58;
          const by=height+1.6+0.6*sin(b*1.7);
          const px=-sin(ba)*0.26, pz=cos(ba)*0.26;
          tri([lean*0.7-px,height*0.62,-pz],[lean*0.7+px,height*0.62,pz],[bx,by,bz],0x4b3826);
        }
      }
      const lobes=lod===2?6:lod?11:18;
      for(let i=0;i<lobes;i++){
        const ga=i*2.39996;
        const tier=i/(lobes-1);
        const rr=0.6+rad*0.68*Math.sqrt(tier);
        const cx=lean+rr*cos(ga), cz=rr*sin(ga);
        const cy=height+2.2*(1-tier*0.68)+0.45*sin(i*2.7);
        const w=rad*(lod===2?0.58:0.38), hS=rad*(lod===2?0.72:0.54);
        const ox=cos(ga), oz=sin(ga), tx=-oz, tz=ox;
        const tint=i%3===0?0xb7d48e:i%2?0x84ad64:0x9cc179;
        curvedBlade((side,vt,arch)=>{
          const along=(vt-0.5)*hS;
          return [cx+tx*side*w+ox*along*0.68, cy+along*0.36+arch*1.15, cz+tz*side*w+oz*along*0.68];
        },i%4===0?1:0,0,1,0,1,tint,segU,segV,0.92);
      }
    }else if(figueira){
      // Broad shady strangler fig with signature dangling aerial prop roots descending from boughs!
      const rad=5.9;
      if(lod<2){
        for(let b=0;b<5;b++){
          const ba=b*1.2566+0.3;
          const bx=lean+cos(ba)*rad*0.62, bz=sin(ba)*rad*0.62;
          const px=-sin(ba)*0.22, pz=cos(ba)*0.22;
          tri([lean*0.7-px,height*0.62,-pz],[lean*0.7+px,height*0.62,pz],[bx,height+0.8,bz],0x4b3826);
          if(!lod){
            // Hanging aerial root dropping straight from mid-bough down into soil!
            const rx=lean+cos(ba)*rad*0.48, rz=sin(ba)*rad*0.48;
            tri([rx-0.06,height+0.4,rz],[rx+0.06,height+0.4,rz],[rx+0.09,-0.6,rz-0.06],0x4b3926);
          }
        }
      }
      const lobes=lod===2?5:lod?10:16;
      for(let i=0;i<lobes;i++){
        const ga=i*2.39996, tier=i/(lobes-1);
        const rr=rad*0.65*Math.sqrt(tier);
        const cx=lean+rr*cos(ga), cz=rr*sin(ga);
        const cy=height+1.6*(1-tier*0.72)+0.35*sin(i*2.3);
        const ox=cos(ga), oz=sin(ga), tx=-oz, tz=ox;
        const w=rad*(lod===2?0.58:0.40), hS=rad*(lod===2?0.70:0.52);
        curvedBlade((side,vt,arch)=>{
          const along=(vt-0.5)*hS;
          return [cx+tx*side*w+ox*along*0.62, cy+along*0.42+arch*0.95, cz+tz*side*w+oz*along*0.62];
        },i%3===0?1:0,0,1,0,1,i%2?0x688f4c:0x527a3d,segU,segV,0.82);
      }
    }else if(guapuruvu){
      // Towering slender fern-tree canopy flat umbrella at the very top with golden blossom accents!
      const rad=5.2;
      const lobes=lod===2?5:lod?9:14;
      for(let i=0;i<lobes;i++){
        const ga=i*2.39996, tier=i/(lobes-1);
        const rr=rad*0.68*Math.sqrt(tier);
        const cx=lean+rr*cos(ga), cz=rr*sin(ga);
        const cy=height+0.8*(1-tier*0.45);
        const ox=cos(ga), oz=sin(ga), tx=-oz, tz=ox;
        const gold=i%5===0;
        curvedBlade((side,vt,arch)=>{
          const along=(vt-0.5)*rad*0.56;
          return [cx+tx*side*rad*0.42+ox*along*0.75, cy+along*0.24+arch*0.62, cz+tz*side*rad*0.42+oz*along*0.75];
        },0,0,1,0,1,gold?0xdcc44e:(i%2?0x94ba6e:0x7ea65c),segU,1,0.52);
      }
    }else if(paubrasil){
      // Airy spreading Pau-brasil crown lightly speckled with warm golden-yellow flower tips!
      const rad=4.1;
      const lobes=lod===2?5:lod?9:15;
      for(let i=0;i<lobes;i++){
        const ga=i*2.39996, tier=i/(lobes-1);
        const rr=rad*0.58*Math.sqrt(tier);
        const cx=lean+rr*cos(ga), cz=rr*sin(ga);
        const cy=height+1.4*(1-tier*0.76);
        const ox=cos(ga), oz=sin(ga), tx=-oz, tz=ox;
        const gold=(i%4===0 && tier<0.7);
        curvedBlade((side,vt,arch)=>{
          const along=(vt-0.5)*rad*0.62;
          return [cx+tx*side*rad*0.45+ox*along*0.6, cy+along*0.45+arch*0.72, cz+tz*side*rad*0.45+oz*along*0.6];
        },1,0,1,0,1,gold?0xe6c84a:(i%2?0x84ad64:0x6d9652),segU,segV,0.62);
      }
    }else if(embauba){
      // Iconic pale-barked candelabra Cecropia with open sky gaps and palmate leaf clusters at branch tips!
      const arms=lod===2?3:lod?4:6;
      for(let a=0;a<arms;a++){
        const ang=a*(6.283185/arms)+0.35*sin(a*2.1);
        const reach=(1.9+1.1*(a%2))*((a===0&&arms>3)?0.35:1.0);
        const tx=lean+cos(ang)*reach, tz=sin(ang)*reach;
        const ty=height+0.8+1.1*(a%2)+((a===0&&arms>3)?1.5:0);
        if(lod<2){
          const px=-sin(ang)*0.11, pz=cos(ang)*0.11;
          tri([lean*0.85-px,height*0.65,-pz],[lean*0.85+px,height*0.65,pz],[tx,ty,tz],0xa8a391);
        }
        const tufts=lod===2?2:lod?3:5;
        for(let t=0;t<tufts;t++){
          const ta=ang+t*(6.283185/tufts);
          const ox=cos(ta), oz=sin(ta), sx=-oz, sz=ox;
          const tint=t%2?0xcce0ae:0xa2c184;
          curvedBlade((side,vt,arch)=>{
            const out=0.15+vt*1.75;
            return [tx+ox*out+sx*side*0.92, ty+0.28+sin(vt*Math.PI)*0.42-vt*0.28+arch*0.35, tz+oz*out+sz*side*0.92];
          },1,0,1,0,1,tint,segU,1,0.34);
        }
      }
    }else if(manaca){
      // Rounded Serra do Mar Manacá-da-Serra dotted with delicate lilac/violet/white blooms on upper crown!
      const rad=3.6;
      if(lod<2){
        for(let b=0;b<4;b++){
          const ba=b*1.57+0.4;
          tri([lean*0.6-0.12,height*0.5,0],[lean*0.6+0.12,height*0.5,0],[lean+cos(ba)*1.9,height+0.5,sin(ba)*1.9],0x6b5038);
        }
      }
      const lobes=lod===2?5:lod?9:16;
      for(let i=0;i<lobes;i++){
        const ga=i*2.39996, tier=i/(lobes-1);
        const rr=rad*0.52*Math.sqrt(tier);
        const cx=lean+rr*cos(ga), cz=rr*sin(ga);
        const cy=height+rad*(0.45*(1-tier*0.85)+0.1*sin(i*3.3));
        const ox=cos(ga), oz=sin(ga), tx=-oz, tz=ox;
        const w=rad*(lod===2?0.78:0.52), hS=rad*(lod===2?0.88:0.68);
        const bloom=(i%4===0 && tier<0.75);
        const tint=bloom?(i%8===0?0xe8d4f5:0xc292e0):(i%2?0x84ad6c:0x6d965a);
        curvedBlade((side,vt,arch)=>{
          const along=(vt-0.5)*hS;
          return [cx+tx*side*w+ox*along*0.55, cy+along*0.65+arch*0.65, cz+tz*side*w+oz*along*0.55];
        },bloom?0:1,0,1,0,1,tint,segU,segV,0.58);
      }
    }else if(amendoeira){
      // Iconic horizontal tiered pagoda-like coastal Terminalia catappa (warm bronze-olive sunlit whorls!)
      const tierCount=lod===2?2:3;
      for(let t=0;t<tierCount;t++){
        const tf=tierCount===1?0.5:t/(tierCount-1);
        const ty=height-0.6+tf*2.6;
        const tRad=4.8-tf*1.75;
        const fronds=lod===2?4:lod?5:7;
        for(let f=0;f<fronds;f++){
          const fa=f*(6.283185/fronds)+t*0.72;
          const ox=cos(fa), oz=sin(fa), sx=-oz, sz=ox;
          const tint=(f===0&&t===0)?0xc49c52:f%3===0?0xb7cc7a:0x8cad62;
          curvedBlade((side,vt,arch)=>{
            const rr=0.35+vt*tRad;
            const wid=tRad*0.38*(0.35+0.65*sin(vt*Math.PI));
            return [lean+ox*rr+sx*side*wid, ty+sin(vt*Math.PI)*0.34-vt*0.18+arch*0.30, oz*rr+sz*side*wid];
          },0,0,1,0,1,tint,segU,1,0.38);
        }
      }
    }
  }else{
    // Volumetric curved foliage tufts grouped into organic domes + forked interior branches (zero flat paper cards!).
    const radius=bush?1.24:4.6;
    const segU=lod===2?1:2, segV=lod===2?1:2;
    const domeAmp=bush?0.24:0.86;
    // Inner forked woody branches visible beneath the sunlit canopy on close/mid trees
    if(lod<2 && !bush){
      const bCount=lod?3:6;
      for(let b=0;b<bCount;b++){
        const ba=b*2.399+0.3;
        const bx=cos(ba)*radius*0.46, bz=sin(ba)*radius*0.46;
        const by=height+radius*(0.06+0.12*sin(b*2.7));
        const px=-sin(ba)*0.17, pz=cos(ba)*0.17;
        tri([lean*0.75-px,3.6,-pz],[lean*0.75+px,3.6,pz],[bx,by,bz],b%2?0x684b34:0x583e2a);
      }
    }
    // Core crown tufts forming a rounded multi-lobed 3D dome silhouette
    const lobes=lod===2?5:lod?9:16;
    for(let i=0;i<lobes;i++){
      const golden=i*2.39996;
      const tier=lobes===1?0.5:i/(lobes-1);
      const radial=(bush?0.12:0.14)+radius*(0.42*Math.sqrt(tier));
      const cx=radial*cos(golden), cz=radial*sin(golden);
      const cy=height+radius*(0.42*(1-tier*0.88)+0.09*sin(i*3.1)-(lod===2?0.20:0));
      const w=radius*(lod===2?0.98:lod?0.68:0.56);
      const hSpan=radius*(lod===2?1.24:1.08);
      const outX=cos(golden), outZ=sin(golden);
      const tanX=-outZ, tanZ=outX;
      const tiltPitch=0.38+tier*0.58; // steeper near crown top, arching outward on flanks
      const tint=i%3===0?0xcde2a8:i%2?0x9ec482:0xb2d291;
      curvedBlade((side,vt,arch)=>{
        const along=(vt-0.5)*hSpan;
        const spread=side*w;
        const up=along*cos(tiltPitch)+arch*0.85;
        const out=along*sin(tiltPitch)*0.65+arch*0.55;
        return [cx+tanX*spread+outX*out, cy+up, cz+tanZ*spread+outZ*out];
      },i%4===0?1:0,0,1,0,1,tint,segU,segV,domeAmp);
    }
    // Outer billowing skirt tufts giving rich organic shadow-catching depth around the perimeter
    if(lod<2){
      const skirt=bush?(lod?5:12):(lod?8:28);
      for(let i=0;i<skirt;i++){
        const a=i*2.39996+0.55;
        const tier=(i%4)/3;
        const width=radius*(lod?0.58:0.46);
        const outX=cos(a), outZ=sin(a);
        const tanX=-outZ, tanZ=outX;
        const rStart=radius*(0.32+0.14*tier);
        const rEnd=radius*(0.92-0.20*tier);
        const yStart=height+radius*(tier*0.65-0.68);
        const yEnd=height+radius*(tier*0.78-0.14);
        const tint=i%5===0?0xa8c88c:i%2?0xe6f2d4:0xbfd8a2;
        curvedBlade((side,vt,arch)=>{
          const rr=rStart+(rEnd-rStart)*vt;
          const yy=yStart+(yEnd-yStart)*vt+sin(vt*Math.PI)*radius*0.18+arch*0.45;
          return [outX*rr+tanX*side*width, yy, outZ*rr+tanZ*side*width];
        },i%5===0?1:0,0,1,0,1,tint,segU,lod?1:2,domeAmp*0.72);
      }
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(points,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  // Apply soft 3D spherical normals & baked interior AO to ALL canopy/frond species!
  if(palm)applySphericalCanopy(geo,height+0.4,4.2,3.4,4.2,0.52,0.34);
  else if(banana)applySphericalCanopy(geo,height+0.2,2.2,1.8,2.2,0.55,0.30);
  else if(jequitiba)applySphericalCanopy(geo,height+1.1,6.8,3.6,6.8,0.54,0.44);
  else if(figueira)applySphericalCanopy(geo,height+0.8,6.2,3.4,6.2,0.52,0.46);
  else if(guapuruvu)applySphericalCanopy(geo,height+0.6,5.6,2.4,5.6,0.65,0.30);
  else if(paubrasil)applySphericalCanopy(geo,height+0.7,4.4,2.8,4.4,0.56,0.38);
  else if(embauba)applySphericalCanopy(geo,height+1.4,3.4,2.8,3.4,0.62,0.28);
  else if(manaca)applySphericalCanopy(geo,height+0.5,3.8,3.0,3.8,0.46,0.42);
  else if(amendoeira)applySphericalCanopy(geo,height+0.6,5.2,2.6,5.2,0.64,0.34);
  else if(bush)applySphericalCanopy(geo,0.62,1.35,1.1,1.35,0.48,0.42);
  else applySphericalCanopy(geo,height+0.35,4.8,4.2,4.8,0.42,0.48);
  return geo;
}

// Shared 3D Juçara palm (curved ringed trunk + 12 arching V-pleated palmeira-jucara.png fronds)
function buildJucaraParts(palmTex,barkTex){
  const trunkCurve=new CatmullRomCurve3([
    new Vector3(0,-0.45,0),
    new Vector3(0.32,2.6,0.08),
    new Vector3(0.76,5.6,0.16),
    new Vector3(1.06,8.2,0.22),
  ]);
  const trunkGeo=new TubeGeometry(trunkCurve,10,0.14,6,false);
  const tp=trunkGeo.attributes.position;
  for(let vi=0;vi<tp.count;vi++){
    const y=tp.getY(vi);
    const t=Math.max(0,Math.min(1,y/8.2));
    const c=trunkCurve.getPointAt(t);
    const taper=1.42-0.70*t+Math.sin(t*28.0)*0.036;
    tp.setXYZ(vi,c.x+(tp.getX(vi)-c.x)*taper,c.y+(tp.getY(vi)-c.y)*taper,c.z+(tp.getZ(vi)-c.z)*taper);
  }
  trunkGeo.computeVertexNormals();
  const trunkMat=new MeshStandardMaterial({color:0x78654e,...(barkTex?{map:barkTex}:{}),roughness:0.88});

  const frondParts=[];
  const tiers=[
    {count:4,len:2.7,wid:1.1,pitch:0.42,droop:0.62},
    {count:5,len:3.3,wid:1.28,pitch:0.96,droop:1.12},
    {count:3,len:2.9,wid:1.16,pitch:1.42,droop:1.34},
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
      fg.translate(1.06,8.08,0.22);
      fg.computeVertexNormals();
      const g=fg.index?fg.toNonIndexed():fg.clone();
      fg.dispose();
      for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
      frondParts.push(g);
    }
  }
  const crownGeo=mergeGeometries(frondParts);
  for(const g of frondParts)g.dispose();
  const crownMat=new MeshStandardMaterial({map:palmTex,alphaTest:0.42,side:DoubleSide,roughness:0.78});
  return {
    parts:[
      {geometria:trunkGeo,material:trunkMat},
      {geometria:crownGeo,material:crownMat},
    ],
    scaleNorm:1,
    usarTint:true,
    procedural:true,
  };
}

export class IslandForest{
  constructor(scene,markers,survey){
    this.scene=scene;
    this.survey=survey;
    this.forward=markers.fishing.clone().sub(markers.spawn).setY(0).normalize();
    this.origin=markers.fishing.clone().addScaledVector(this.forward,1200);
    this.sea=markers.datum.y;
    this.groups=new Map();
    this.gardens=villageGardens();
    this.leaves=new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
    this.depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide});
    this.barkUniform={value:null};
    this.hasBarkUniform={value:0};
    this.windUniform={value:0};
    this.dayUniform={value:1};
    this.sunUniform={value:new Vector3(0.48,0.72,-0.45).normalize()};
    this.scratchObj=new Object3D();
    this.lastPos=new Vector3(1e9,0,1e9);
    // Ultra-light opaque distant canopy impostor (LOD 3: NO alphaTest, NO shadows, early-Z friendly!)
    // Keeps forest visible up to 1350 m alongside rocks so the island NEVER appears bald at distance.
    const farGeo=new IcosahedronGeometry(1,0);
    const fp=farGeo.attributes.position;
    for(let i=0;i<fp.count;i++){
      const vx=fp.getX(i),vy=fp.getY(i),vz=fp.getZ(i);
      const lump=1+0.16*Math.sin(vx*3.2+vz*2.7)+0.10*Math.cos(vy*4.1-vx*2.3);
      fp.setXYZ(i,vx*lump*1.12,(vy>0?vy*0.86:vy*0.52)*lump,vz*lump*1.12);
    }
    farGeo.computeVertexNormals();
    const fn=farGeo.attributes.normal;
    for(let i=0;i<fn.count;i++){
      const sx=fp.getX(i),sy=fp.getY(i)+0.95,sz=fp.getZ(i);
      const l=Math.hypot(sx,sy,sz)||1;
      fn.setXYZ(i,sx/l,sy/l,sz/l);
    }
    fn.needsUpdate=true;
    farGeo.computeBoundingSphere();
    this.farCanopyGeo=farGeo;
    this.farCanopyMat=new MeshLambertMaterial({color:0xffffff});
    this.farCanopyMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vFarWorld; varying float vFarLocalY;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vFarLocalY=position.y;
        #ifdef USE_INSTANCING
          vFarWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;
        #else
          vFarWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
        #endif
      `);
      shader.fragmentShader='varying vec3 vFarWorld; varying float vFarLocalY;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
        #include <color_fragment>
        // Procedural leaf-cluster stipple + underside crown AO (zero texture/alphaTest cost!)
        float leafA=sin(vFarWorld.x*0.95+vFarWorld.z*0.72)*cos(vFarWorld.z*1.12-vFarWorld.y*0.84);
        float leafB=sin(vFarWorld.x*2.4-vFarWorld.y*1.9+vFarWorld.z*2.1);
        float stipple=0.82+0.26*(leafA*0.6+leafB*0.4);
        float crownAO=mix(0.46,1.08,smoothstep(-0.65,0.82,vFarLocalY));
        diffuseColor.rgb*=stipple*crownAO;
      `)
        .replace('#include <fog_fragment>',`
        float haze=.00028+.065*max(0.,fogDensity-.0032);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-haze*haze*vFogDepth*vFogDepth));
      `);
    };
    this.farCanopyMat.customProgramCacheKey=()=>'forest-far-canopy-opaque-v2';
    // Negative UVs mark solid bark and the shaded interior of the canopy.
    // Keep shadow-pass wind synchronized with visible foliage so shadows move naturally!
    this.depth.customProgramCacheKey=()=>'forest-depth-wind-v2';
    this.depth.onBeforeCompile=shader=>{
      shader.uniforms.uLeafWind=this.windUniform;
      shader.vertexShader='uniform float uLeafWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_MAP
          if(uv.x>=0.){
            float swayMask=smoothstep(0.18,3.6,position.y);
            #ifdef USE_INSTANCING
              float wPh=instanceMatrix[3].x*0.21+instanceMatrix[3].z*0.17;
            #else
              float wPh=0.0;
            #endif
            float gust=sin(uLeafWind*1.05+wPh+position.x*0.28)*0.11+cos(uLeafWind*2.15+wPh*1.6+position.z*0.32)*0.04;
            transformed.x+=gust*swayMask;
            transformed.z+=gust*0.62*swayMask;
          }
        #endif
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec4 texelLeaf=texture2D(map,vMapUv);
          if(vMapUv.x>=0.)diffuseColor*=texelLeaf;
        #endif
      `);
    };
    this.leaves.customProgramCacheKey=()=>'forest-leaves-3d-v2';
    this.leaves.onBeforeCompile=shader=>{
      shader.uniforms.uBarkMap=this.barkUniform;
      shader.uniforms.uHasBark=this.hasBarkUniform;
      shader.uniforms.uLeafWind=this.windUniform;
      shader.uniforms.uLeafDay=this.dayUniform;
      shader.uniforms.uLeafSun=this.sunUniform;
      shader.vertexShader='uniform float uLeafWind;\nvarying vec3 vBarkW; varying vec3 vBarkN; varying vec3 vLeafWorld; varying float vLeafCrownH; varying float vIsLeaf;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_UV
          float isLeafV=step(0.0,uv.x);
        #else
          float isLeafV=1.0;
        #endif
        vIsLeaf=isLeafV;
        if(isLeafV>0.5){
          float swayMask=smoothstep(0.18,3.6,position.y);
          #ifdef USE_INSTANCING
            float wPh=instanceMatrix[3].x*0.21+instanceMatrix[3].z*0.17;
          #else
            float wPh=0.0;
          #endif
          float gust=sin(uLeafWind*1.05+wPh+position.x*0.28)*0.11+cos(uLeafWind*2.15+wPh*1.6+position.z*0.32)*0.04;
          transformed.x+=gust*swayMask;
          transformed.z+=gust*0.62*swayMask;
          transformed.y+=sin(uLeafWind*1.6+wPh*0.9+position.x*0.4)*0.028*swayMask;
        }
        vLeafCrownH=clamp((position.y-1.6)/9.5,0.0,1.0);
        #ifdef USE_INSTANCING
          vec4 lWorld=modelMatrix*instanceMatrix*vec4(transformed,1.0);
          vBarkW=lWorld.xyz;
          vBarkN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
        #else
          vec4 lWorld=modelMatrix*vec4(transformed,1.0);
          vBarkW=lWorld.xyz;
          vBarkN=normalize(mat3(modelMatrix)*objectNormal);
        #endif
        vLeafWorld=lWorld.xyz;
      `);
      shader.fragmentShader='uniform sampler2D uBarkMap; uniform float uHasBark; uniform float uLeafDay; uniform vec3 uLeafSun;\nvarying vec3 vBarkW; varying vec3 vBarkN; varying vec3 vLeafWorld; varying float vLeafCrownH; varying float vIsLeaf;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
        #ifdef USE_MAP
          if(vMapUv.x>=0.){
            vec4 texelLeaf=texture2D(map,vMapUv);
            diffuseColor*=texelLeaf;
            // Subtle sunlit-top vs cool-shaded-underside crown gradient enhances 3D volume
            float topGrad=mix(0.76,1.14,clamp(vBarkN.y*0.5+0.5,0.0,1.0));
            diffuseColor.rgb*=topGrad*(0.88+0.18*vLeafCrownH);
          }else if(uHasBark>0.5){
            // Photorealistic seamless wet mossy bark (triplanar world-space — kills flat brown trunk bands!)
            vec3 bw=abs(vBarkN);
            bw/=max(0.001,bw.x+bw.y+bw.z);
            vec3 bCol=texture2D(uBarkMap,vBarkW.zy*0.48).rgb*bw.x
                     +texture2D(uBarkMap,vBarkW.xz*0.48).rgb*bw.y
                     +texture2D(uBarkMap,vBarkW.xy*0.48).rgb*bw.z;
            diffuseColor.rgb=bCol*1.12;
          }
        #endif
      `)
        .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        // Cheap Subsurface Scattering: sunlit warm golden-green translucency through leaf edges!
        if(vIsLeaf>0.5){
          vec3 lView=normalize(cameraPosition-vLeafWorld);
          float backSun=pow(max(0.0,dot(-lView,normalize(uLeafSun))),3.0);
          float rimLift=pow(max(0.0,1.0-abs(dot(normalize(vBarkN),lView))),1.7);
          float trans=(backSun*0.52+rimLift*0.14*max(0.15,uLeafSun.y))*smoothstep(0.18,0.85,uLeafDay);
          reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(0.58,0.82,0.18)*trans;
        }
      `);
      this.material.onBeforeCompile(shader);
    };
    this.material=new MeshLambertMaterial({vertexColors:true,side:DoubleSide});
    this.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        float haze=.00028+.065*max(0.,fogDensity-.0032);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-haze*haze*vFogDepth*vFogDepth));
      `);
    };
  }

  seed(tile){
    const {cos,sin}=Math;
    if(!this.natureRequested){
      this.natureRequested=true;
      for(const kind of ['banana','palm','tree','scrub','restinga','grass','shoreStones']){
        carregarEspecie(kind).then(d=>{if(d)this.last=null;});
      }
    }
    if(this.url && !this.atlas){
      this.atlas=new TextureLoader().load(this.url,texture=>{
        if(texture!==this.atlas)return;
        texture.colorSpace=SRGBColorSpace;
        for(const material of [this.leaves,this.depth]){
          material.map=texture;
          material.alphaTest=.39;
          material.needsUpdate=true;
        }
      });
    }
    if(!this.barkTex && typeof document!=='undefined'){
      this.barkTex=new TextureLoader().load(barkUrl,texture=>{
        if(texture!==this.barkTex)return;
        texture.colorSpace=SRGBColorSpace;
        texture.wrapS=texture.wrapT=1000; // RepeatWrapping
        texture.anisotropy=8;
        this.barkUniform.value=texture;
        this.hasBarkUniform.value=1;
      });
    }
    const plants=[];
    tile.stones=[];
    const F=this.forward;
    for(const [u,v,kind,scale] of this.gardens){
      const x=this.origin.x+(v-46)*F.x-(u-429)*F.z;
      const z=this.origin.z+(v-46)*F.z+(u-429)*F.x;
      if(x<tile.x || x>=tile.x+64 || z<tile.z || z>=tile.z+64)continue;
      plants.push({x,z,y:this.sea+this.survey(x,z)-.08,kind,scale,
        angle:u*2.4,tint:new Color(0xe1eeb7)});
    }
    for(let i=0;i<16;i++)for(let j=0;j<16;j++){
      const a=tile.x+4*i,b=tile.z+4*j;
      const rnd=k=>randomAt(a,b,840+k);
      const x=a+.25+3.5*rnd(0),z=b+.25+3.5*rnd(1);
      const h=this.survey(x,z);
      if(!(h>.08))continue;
      const dx=x-this.origin.x,dz=z-this.origin.z;
      const u=429-F.z*dx+F.x*dz,v=46+F.x*dx+F.z*dz;
      if(riverBank(u,v) || onTrail(u,v,2.0))continue; // 2026-12-22: mata encosta na trilha (era 3.6)
      const slope=Math.hypot(this.survey(x+2,z)-this.survey(x-2,z),
        this.survey(x,z+2)-this.survey(x,z-2))*.25;
      const sand=this.survey(x,z,null,true);
      const inVillageZone=u>370 && u<546 && v>52 && v<170;
      const reserved=inVillageZone && villageReserve(u,v);
      const footprint=inVillageZone && onVillageFootprint(u,v);
      const sv=inVillageZone?streetVAtCoord(u):0;
      // Village lawn 3D grass tufts & coastal slope restinga + boulders (matching 02-chegada-de-barco / 05-vista-aerea).
      if(inVillageZone && !footprint && v>sv+1.8 && slope<.75 && h>1.3 && sand<.48 && rnd(71)<.88){
        for(let g=0;g<3;g++){
          const gx=x+(rnd(72+g)-.5)*2.8,gz=z+(rnd(74+g)-.5)*2.8;
          const gdx=gx-this.origin.x,gdz=gz-this.origin.z;
          const gu=429-F.z*gdx+F.x*gdz,gv=46+F.x*gdx+F.z*gdz;
          if(onVillageFootprint(gu,gv))continue;
          const gh=this.survey(gx,gz);
          if(gh>1.3)plants.push({x:gx,z:gz,y:this.sea+gh-.04,kind:'grass',scale:.85+.55*rnd(76+g),
            angle:rnd(78+g)*6.283,tint:new Color().setHSL(.22+.05*rnd(80+g),.42,.56+.18*rnd(82+g))});
        }
      }
      if(inVillageZone && !footprint && v>56 && v<sv-2.0 && h>.40 && h<4.8 && (slope>.18 || u<394 || u>522)){
        const nearDock=[406,438,478,536].some(du=>Math.abs(u-du)<4.2) || (Math.abs(u-385)<4.2 && v<105);
        if(!nearDock){
          if(sand<=.95 && rnd(84)<.78){
            for(let k=0;k<3;k++){
              const ang=rnd(85+k)*6.283,ox=x+k*.65*cos(ang),oz=z+k*.65*sin(ang);
              const oh=this.survey(ox,oz);
              if(oh<.30 || this.survey(ox,oz,null,true)>.95)continue;
              const sc=.38+.24*rnd(87+k);
              tile.stones.push({x:ox,y:this.sea+oh-.08*sc,z:oz,angle:ang,scale:sc,
                tint:new Color(oh<1.2?0x7d766b:0xaba18e).multiplyScalar(.84+.26*rnd(89+k))});
            }
          }
          if(h>.75 && rnd(88)<.78){
            plants.push({x,z,y:this.sea+h-.015,kind:'restinga',scale:.82+.68*rnd(89),
              angle:rnd(90)*6.283,tint:new Color().setHSL(.20+.06*rnd(91),.38,.66+.14*rnd(92))});
          }
        }
      }
      if(reserved)continue;
      if(slope>1.85)continue;
      // Compact crowns occupy ledges. Keep continuous granite faces clear.
      if(slope>.92){
        if(h<6 || noise(x/13,z/13,978)+rnd(59)*.46<.52+slope*.13)continue;
        plants.push({x,z,y:this.sea+h-.62,kind:'tree',scale:.55+.33*rnd(5),
          angle:rnd(6)*6.283,tint:new Color(0x99b87a).multiplyScalar(.77+.45*rnd(8))});
        continue;
      }
      if(h<4.6 && sand>.025 && sand<.94 && rnd(20)<.82){
        // Small scree fans, with progressively finer fragments toward open sand.
        for(let k=0;k<5;k++){
          const angle=rnd(21+k)*6.283,spread=k*.38;
          const sx=x+spread*cos(angle),sz=z+spread*sin(angle);
          const sdx=sx-this.origin.x,sdz=sz-this.origin.z;
          if(onTrail(429-F.z*sdx+F.x*sdz,46+F.x*sdx+F.z*sdz,2.4))continue;
          const y=bedHeight(sx,sz);
          if(y<.05 || this.survey(sx,sz,null,true)>.95)continue;
          const scale=(.17+.45*rnd(26+k))*(1-.62*sand)/(1+.47*k);
          tile.stones.push({x:sx,y:this.sea+y-.06*scale,z:sz,angle,scale,
            tint:new Color(y<.42?0x69635a:0xa19885).multiplyScalar(.78+.39*rnd(31+k))});
        }
      }
      if(h<1.35)continue;
      if(h<5.4 && sand>.05 && slope<.63 && (sand<.78 || h>2.5) &&
        noise(x/9,z/9,941)+.34*rnd(40)>.55){
        for(let k=0;k<4;k++){
          const angle=rnd(41+k)*6.283;
          const sx=x+k*.53*cos(angle),sz=z+k*.53*sin(angle);
          const sdx=sx-this.origin.x,sdz=sz-this.origin.z;
          if(onTrail(429-F.z*sdx+F.x*sdz,46+F.x*sdx+F.z*sdz,3.1))continue;
          const y=bedHeight(sx,sz);
          if(y<1.25 || (y<2.4 && this.survey(sx,sz,null,true)>.8))continue;
          const scale=(.22+.42*rnd(45+k))*Math.min(1,y*.37);
          plants.push({x:sx,z:sz,y:this.sea+y-.12*scale,kind:'scrub',scale,angle,
            tint:new Color().setHSL(.18+.06*rnd(49+k),.35,.61+.19*rnd(53+k))});
        }
      }
      if(sand>.32 && h<2.85)continue;
      const village=((u-439)/84)**2+((v-125)/40)**2<1;
      const grove=noise(x/21,z/21,847);
      const spN=noise(x/34,z/34,913);
      let kind;
      if(h<9.2 && slope<.48 && (sand>.14 || h<4.2) && rnd(2)<.20)kind='palm';
      else if(h<9.5 && slope<.50 && (sand>.06 || h<5.0) && rnd(12)<.22)kind='amendoeira';
      else if(village)continue;
      else if(h<27 && slope<.52 && grove>.62 && rnd(3)<.48)kind='banana';
      else if(h>3.5 && h<42 && slope<.62 && (distToForestTrail(u,v)<18 || grove>.45) && rnd(13)<.14)kind='jucara';
      else if(h<4 || rnd(4)>.51+.43*grove-.19*slope)kind='scrub';
      else if(h>8.5 && slope<.62 && grove>.50 && rnd(14)<.11)kind='jequitiba';
      else if(h>4.5 && h<36 && slope<.58 && grove>.48 && rnd(17)<.10)kind='figueira';
      else if(h>12 && h<62 && slope<.68 && spN>.58 && rnd(18)<.11)kind='guapuruvu';
      else if(h>6 && h<44 && slope<.56 && rnd(19)<.11)kind='paubrasil';
      else if(h>10 && slope>.22 && slope<.86 && spN>.46 && rnd(15)<.19)kind='embauba';
      else if(h>5.5 && h<58 && spN<.48 && rnd(16)<.20)kind='manaca';
      else kind='tree';
      const scale=kind==='jequitiba'?(.92+.28*rnd(5)):kind==='figueira'?(.90+.26*rnd(5)):kind==='guapuruvu'?(.92+.24*rnd(5)):kind==='jucara'?(.86+.36*rnd(5)):(.66+.69*rnd(5));
      // Tint por espécie harmonizado (manaca/amendoeira/embauba/jequitiba/figueira/paubrasil/guapuruvu preservam nuances próprias!)
      const tint=kind==='banana'
        ? new Color(.80+.20*rnd(7),.86+.14*rnd(8),.72+.20*rnd(11))
        : (kind==='jequitiba' || kind==='embauba' || kind==='manaca' || kind==='amendoeira' || kind==='jucara' || kind==='figueira' || kind==='paubrasil' || kind==='guapuruvu')
          ? new Color(.86+.18*rnd(7),.90+.14*rnd(8),.84+.16*rnd(11))
          : new Color().setHSL(.13+.22*rnd(7),.38,.57+.4*rnd(8));
      plants.push({x,z,y:this.sea+h-.13,kind,scale,angle:rnd(6)*6.283,tint});
      // Tapete rasteiro da mata (2026-12-22): tufos de grama/sombra no chão
      // da floresta, densos perto das trilhas e ralos longe delas.
      if(!village && h>1.6 && slope<.62 && sand<.30){
        const dTrail=distToForestTrail(u,v);
        const nTufo=dTrail<9?3:dTrail<20?2:1;
        for(let g=0;g<nTufo;g++){
          if(rnd(90+g)>.82)continue;
          const gx=x+(rnd(93+g)-.5)*3.6,gz=z+(rnd(96+g)-.5)*3.6;
          const gdx=gx-this.origin.x,gdz=gz-this.origin.z;
          if(onTrail(429-F.z*gdx+F.x*gdz,46+F.x*gdx+F.z*gdz,1.35))continue;
          const gh=this.survey(gx,gz);
          if(!(gh>1.4))continue;
          plants.push({x:gx,z:gz,y:this.sea+gh-.04,kind:'grass',scale:.9+.7*rnd(99+g),
            angle:rnd(102+g)*6.283,
            tint:new Color().setHSL(.21+.05*rnd(105+g),.40,.50+.20*rnd(108+g))});
        }
      }
      if(kind==='tree' && rnd(9)<.72){
        const dTr=distToForestTrail(u,v);
        // Smart density: skip hidden understory shrubs deep inside inaccessible steep forest
        if(dTr<26 || h<28){
          const cx=x+.9,cz=z+.75;
          const cdx=cx-this.origin.x,cdz=cz-this.origin.z;
          if(!onTrail(429-F.z*cdx+F.x*cdz,46+F.x*cdx+F.z*cdz,3.2)){
            plants.push({x:cx,z:cz,y:this.sea+this.survey(cx,cz)-.2,kind:'scrub',scale:scale*1.34,
              angle:rnd(10)*6.283,tint:plants[plants.length-1].tint});
          }
        }
      }
    }
    tile.plants=plants;
  }

  update(tiles,eye,visible,force=false,time=0,daylight=1,hour=10,_camera=null){
    // Keep GPU canopy wind & solar translucency live every frame at zero CPU instance cost!
    this.windUniform.value=time;
    this.dayUniform.value=daylight;
    const sunAz=(hour/24)*Math.PI*2-Math.PI*0.7;
    const sunEl=Math.max(0.18,Math.sin(Math.max(0,Math.min(1,(hour-6)/12))*Math.PI)*1.1);
    this.sunUniform.value.set(Math.cos(sunAz)*Math.cos(sunEl),Math.sin(sunEl),Math.sin(sunAz)*Math.cos(sunEl)).normalize();
    for(const g of this.groups.values())for(const m of (g.meshes??[g.mesh]))if(m)m.visible=visible && m.count>0;
    if(!visible)return;
    // Rebuild LOD rings only when moving > 22 m (NEVER on camera turn -> zero rotation stutter/pop!).
    // Three.js native per-sector frustum culling handles what's on-screen every frame with exact FOV.
    if(!force && this.last && this.lastPos.distanceToSquared(eye)<484)return;
    this.last=this.lastPos.copy(eye);
    for(const group of this.groups.values())group.list.length=0;
    if(!this.jucaraTex && typeof document!=='undefined'){
      this.jucaraTex=new TextureLoader().load(jucaraPalmUrl,t=>{
        if(t!==this.jucaraTex)return;
        t.colorSpace=SRGBColorSpace;
        t.needsUpdate=true;
      });
    }
    const SECTOR=256;
    const sectorOf=(x,z)=>`${Math.floor(x/SECTOR)},${Math.floor(z/SECTOR)}`;
    for(const tile of tiles){
      const tcx=tile.x+32-eye.x,tcz=tile.z+32-eye.z;
      const td=Math.hypot(tcx,tcz);
      if(td>1360)continue;
      if(Math.abs(tcx)<100 && Math.abs(tcz)<100){
        for(const stone of tile.stones){
          if((stone.x-eye.x)**2+(stone.z-eye.z)**2>(22+stone.scale*78)**2)continue;
          const existingStone=this.groups.get('shoreStones');
          const loadedStone=obterEspecieCarregada('shoreStones');
          if(!existingStone || (!existingStone.glb && loadedStone)){
            const st=existingStone?.material?{material:existingStone.material}:granite(this.maps,true);
            if(existingStone && !existingStone.glb){
              for(const m of (existingStone.meshes??[existingStone.mesh])){m?.removeFromParent();m?.dispose();}
              existingStone.geo?.dispose();
            }
            const geo=loadedStone?.parts[0]?.geometria??granite(this.maps,true).geo;
            this.groups.set('shoreStones',{parts:[{geometria:geo,material:st.material}],geo,material:st.material,scaleNorm:loadedStone?.scaleNorm??1,usarTint:true,glb:Boolean(loadedStone),meshes:[],mesh:null,list:[],kind:'shoreStones',lod:0});
          }
          this.groups.get('shoreStones').list.push(stone);
        }
      }
      for(const plant of tile.plants){
        const {x,y,z,kind}=plant;
        const px=x-eye.x,pz=z-eye.z,py=y-eye.y;
        const d=px*px+pz*pz+py*py;
        const isTreeSpecies=kind==='tree'||kind==='jequitiba'||kind==='figueira'||kind==='guapuruvu'||kind==='paubrasil'||kind==='embauba'||kind==='manaca'||kind==='amendoeira'||kind==='palm'||kind==='jucara';
        if(!isTreeSpecies){
          if(kind==='scrub' && d>115**2 || kind==='banana' && d>135**2)continue;
          if(kind==='grass' && d>56**2 || kind==='restinga' && d>82**2)continue;
        }else if(d>1350**2){
          continue;
        }
        // Distant opaque LOD 3 canopy keeps trees visible WITH rocks across the whole island (480 m -> 1350 m)!
        const farCut=(kind==='jequitiba'||kind==='figueira'||kind==='guapuruvu')?440:kind==='embauba'?360:kind==='palm'?330:kind==='jucara'?210:kind==='tree'?(plant.scale<.85?310:390):310;
        const useFar=isTreeSpecies && d>farCut*farCut;
        if(useFar){
          const key=`far@${sectorOf(x,z)}`;
          let group=this.groups.get(key);
          if(!group){
            group={parts:[{geometria:this.farCanopyGeo,material:this.farCanopyMat}],geo:this.farCanopyGeo,material:this.farCanopyMat,scaleNorm:1,usarTint:true,glb:false,isFar:true,meshes:[],mesh:null,list:[],kind:'far',lod:3};
            this.groups.set(key,group);
          }
          group.list.push(plant);
          continue;
        }
        const lod=kind==='jucara'?0
          :(kind==='grass' || kind==='restinga')?(d<42**2?0:1)
          :(kind==='jequitiba' || kind==='figueira' || kind==='guapuruvu')?(d<68**2?0:d>160**2?2:1)
          :(kind==='embauba' || kind==='paubrasil')?(d<62**2?0:d>145**2?2:1)
          :(kind==='manaca' || kind==='amendoeira')?(d<58**2?0:d>140**2?2:1)
          :(d<(kind==='palm'?78:kind==='tree'?54:48)**2?0:kind==='tree' && d>140**2?2:1);
        const key=`${kind}${lod}@${sectorOf(x,z)}`;
        const existing=this.groups.get(key);
        const skipGlb = kind === 'restinga' || kind === 'jequitiba' || kind === 'figueira' || kind === 'guapuruvu' || kind === 'paubrasil' || kind === 'embauba' || kind === 'manaca' || kind === 'amendoeira' || kind === 'jucara';
        if(!existing || (!skipGlb && lod===0 && !existing.glb && obterEspecieCarregada(kind))){
          if(existing && !existing.glb){
            for(const m of (existing.meshes??[existing.mesh])){m?.removeFromParent();m?.dispose();}
            existing.geo?.dispose();
          }
          const spec = kind === 'jucara'
            ? buildJucaraParts(this.jucaraTex,this.barkTex)
            : skipGlb
              ? { parts: [{ geometria: model(kind, lod), material: null }], scaleNorm: 1, usarTint: true, procedural: true }
              : obterGeometriaPorLod(kind,lod,model);
          this.groups.set(key,{parts:spec.parts,geo:spec.parts[0].geometria,scaleNorm:spec.scaleNorm,usarTint:spec.usarTint,glb:!spec.procedural,meshes:[],mesh:null,list:[],kind,lod});
        }
        this.groups.get(key).list.push(plant);
      }
    }
    const obj=this.scratchObj;
    const farCol=new Color();
    for(const [key,group] of this.groups){
      const {list,parts}=group;
      if(!list.length){
        for(const m of group.meshes){m.count=0;m.visible=false;}
        continue;
      }
      // Allocate generous power-of-2 capacity headroom to stop periodic GPU realloc freezes
      const cap=2**Math.ceil(Math.log2(Math.max(32,Math.ceil(list.length*1.35))));
      let grew=false;
      if(!group.meshes.length || list.length>group.meshes[0].instanceMatrix.count){
        grew=true;
        for(const m of group.meshes){m.removeFromParent();m.dispose();}
        group.meshes=[];
        const isHeroShadow=group.lod===0 && (group.kind==='tree' || group.kind==='jequitiba' || group.kind==='palm' || group.kind==='banana');
        for(let pIdx=0;pIdx<parts.length;pIdx++){
          const part=parts[pIdx];
          const mat=part.material??group.material??(part.geometria.attributes.uv?this.leaves:this.material);
          const m=new InstancedMesh(part.geometria,mat,cap);
          m.castShadow=isHeroShadow;
          m.receiveShadow=group.lod===0 && !group.isFar;
          if(m.castShadow)m.customDepthMaterial=part.depthMaterial??this.depth;
          m.name=parts.length>1?`Ilha Velha · ${key}[${pIdx}]`:'Ilha Velha · '+key;
          this.scene.add(m);
          group.meshes.push(m);
        }
        group.mesh=group.meshes[0]??null;
      }
      const normScale=group.scaleNorm??1;
      const isFarCanopy=group.lod===2;
      const skirtBoost=isFarCanopy?1.28:1.0; // Distant canopy skirt closes bare mountain gaps cheaply!
      for(const m of group.meshes){m.count=list.length;m.visible=visible;}
      if(group.isFar){
        for(let i=0;i<list.length;i++){
          const p=list[i];
          const isGiant=p.kind==='jequitiba';
          const isPalm=p.kind==='palm'||p.kind==='jucara';
          const crownR=(isGiant?7.2:isPalm?3.8:p.kind==='embauba'?4.4:5.1)*p.scale;
          const crownH=(isGiant?14.5:isPalm?9.2:p.kind==='embauba'?10.8:8.6)*p.scale;
          obj.position.set(p.x,p.y+crownH*0.86,p.z);
          obj.rotation.set(0,p.angle,0);
          obj.scale.set(crownR,crownR*(isPalm?0.48:isGiant?0.64:0.72),crownR);
          obj.updateMatrix();
          group.meshes[0].setMatrixAt(i,obj.matrix);
          // Deep rich Atlantic Forest greens matching LOD 1/2 textured crowns (zero washed-out pastel!)
          const shadeIdx=((i*7+Math.floor(Math.abs(p.x*0.3+p.z*0.5)))&255)%5;
          const basePalette=[0x0c2406,0x112f08,0x19400c,0x225111,0x2d6115];
          if(p.kind==='manaca' && (i%9===0))farCol.setHex(0x3a2a4a);
          else if(p.kind==='embauba')farCol.setHex(0x284714);
          else if(p.kind==='amendoeira')farCol.setHex(0x2b3e11);
          else if(p.kind==='jequitiba')farCol.setHex(shadeIdx%2?0x112c08:0x1b420d);
          else farCol.setHex(basePalette[shadeIdx]);
          group.meshes[0].setColorAt(i,farCol);
        }
      }else{
        for(let i=0;i<list.length;i++){
          const p=list[i];
          obj.position.set(p.x,p.y,p.z);
          obj.rotation.y=p.angle;
          // Alternate tall, narrow crowns with lower spreading trees, raised to match the new canopy height.
          const aspect=p.kind==='tree'?1+.23*Math.sin(p.angle*3):1;
          const s=p.scale*normScale;
          const hBoost=p.kind==='tree'?1.48:1;
          const wBoost=(p.kind==='tree'?1.12:1)*skirtBoost;
          obj.scale.set(s*wBoost/aspect,s*aspect*hBoost,s*wBoost/aspect);
          if(group.kind==='shoreStones')obj.scale.set(s,s*(.39+.16*Math.cos(p.angle)),s*.74);
          obj.updateMatrix();
          for(const m of group.meshes){
            m.setMatrixAt(i,obj.matrix);
            if(group.usarTint!==false)m.setColorAt(i,p.tint);
          }
        }
      }
      for(const m of group.meshes){
        m.instanceMatrix.needsUpdate=true;
        if(m.instanceColor)m.instanceColor.needsUpdate=true;
        // Always refresh boundingSphere when sector membership changes so native frustum culling is exact!
        m.computeBoundingSphere();
      }
    }
  }

  clear(tiles){
    if(this.jucaraTex){
      this.jucaraTex.dispose();
      this.jucaraTex=null;
    }
    if(this.barkTex){
      this.barkTex.dispose();
      this.barkTex=null;
      this.barkUniform.value=null;
      this.hasBarkUniform.value=0;
    }
    if(this.atlas){
      this.atlas.dispose();
      this.atlas=null;
      for(const material of [this.leaves,this.depth]){
        material.map=null;
        material.alphaTest=0;
        material.needsUpdate=true;
      }
    }
    for(const tile of tiles)tile.plants=tile.stones=null;
    for(const group of this.groups.values()){
      if(!group.glb && !group.isFar){
        group.material?.dispose();
        for(const p of (group.parts??[])){p.material?.dispose();p.geometria?.dispose();}
      }
      for(const m of (group.meshes??[group.mesh])){
        m?.removeFromParent();
        m?.dispose();
      }
      if(!group.glb && !group.isFar)group.geo?.dispose();
    }
    this.groups.clear();
    this.last=null;
  }
}
