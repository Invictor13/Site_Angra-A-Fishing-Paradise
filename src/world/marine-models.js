import {BufferGeometry,Float32BufferAttribute,Color,Vector3} from 'three';
import {randomAt} from './seabed-field.js';

const {sin,cos,PI,sqrt}=Math,tau=2*PI;
// Closed, tapered sections. Local +Z is the animal's heading.
class Surface{
  constructor(detail){this.detail=detail;}
  points=[];colors=[];faces=[];
  loft(rows,n,sample){
    const source=n;
    n=Math.max(4,Math.round(n*(this.detail===2?1.65:this.detail===0?.52:1)));
    const start=this.points.length/3;
    for(let i=0;i<rows;i++)for(let k=0;k<n;k++){
      const [x,y,z,hex,shade=1]=sample(i,k*tau/n,k*source/n);
      this.points.push(x,y,z);
      const c=new Color(hex);
      this.colors.push(c.r*shade,c.g*shade,c.b*shade);
      if(!i)continue;
      const a=start+i*n+k,b=start+i*n+(k+1)%n;
      this.faces.push(a-n,b-n,a,a,b-n,b);
    }
  }
  oval(x,y,z,w,h,l,color,n=10){
    const rings=[4,8,12][this.detail];
    this.loft(rings+1,n,(i,a)=>{
      const b=i*PI/rings-PI/2;
      return [x+w*cos(a)*cos(b),y+h*sin(a)*cos(b),z+l*sin(b),color,.8+.2*sin(a)];
    });
  }
  limb(coords,widths,color,n=5){
    const path=coords.map(p=>new Vector3(...p));
    // Transport the section along the limb so bent joints keep their thickness.
    const frames=path.map((p,i)=>{
      const next=path[Math.min(path.length-1,i+1)],prev=path[Math.max(0,i-1)];
      return next.clone().sub(prev).normalize();
    });
    const axis=frames[0];
    const u=new Vector3().crossVectors(axis,Math.abs(axis.y)<.9?new Vector3(0,1,0):new Vector3(1,0,0)).normalize();
    const v=new Vector3();
    this.loft(path.length,n,(i,a)=>{
      if(a===0){
        v.crossVectors(frames[i],u).normalize();
        u.crossVectors(v,frames[i]).normalize();
      }
      const p=path[i].clone().addScaledVector(u,widths[i]*cos(a)).addScaledVector(v,widths[i]*sin(a));
      return [p.x,p.y,p.z,Array.isArray(color)?color[i]:color,.85+.15*sin(a)];
    });
  }
  finish(pelagic=false){
    const g=new BufferGeometry();
    const uv=[];
    for(let i=0;i<this.points.length;i+=3){
      const x=this.points[i],y=this.points[i+1],z=this.points[i+2];
      // Fold across the keel. Fins retain their span in UV space.
      if(pelagic)uv.push(3.1*z+.35*x,3.1*(y+.62*Math.abs(x)));
      else uv.push(4.8*(x+.4*y),4.8*(z-.61*y));
    }
    g.setAttribute('uv',new Float32BufferAttribute(uv,2));
    g.setAttribute('position',new Float32BufferAttribute(this.points,3));
    g.setAttribute('color',new Float32BufferAttribute(this.colors,3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

function pelagic(name,detail){
  const dolphin=name==='dolphin',whale=name==='whaleShark',small=name==='shoal';
  const g=new Surface(detail),back=dolphin?0x426279:whale?0x315267:small?0x326985:0x526573;
  const flank=dolphin?0x94adb9:whale?0x547a84:0x98afb8;
  const belly=0xe1e8dc;
  if(small && !detail){
    // A narrow diamond section and swept fins for sub-60-pixel migrants.
    const rows=[[-.45,.014],[-.16,.064],[.13,.098],[.36,.072],[.5,.001]];
    g.loft(rows.length,4,(i,a)=>{
      const [z,r]=rows[i];
      return [.55*r*cos(a),1.44*r*sin(a),z,sin(a)>.5?back:sin(a)<-.5?belly:flank];
    });
    for(const side of [-1,1]){
      g.limb([[0,0,-.42],[0,side*.09,-.48],[0,side*.176,-.56]],[.029,.027,.001],back,4);
    }
    g.limb([[0,.111,.06],[0,.19,-.07]],[.033,.001],back,4);
    return g.finish(true);
  }
  const profile=dolphin?
    [[-.51,.014],[-.43,.024],[-.33,.036],[-.22,.061],[-.06,.092],[.08,.103],[.22,.095],[.32,.081],[.37,.062],[.398,.032],[.42,.022],[.49,.016],[.5,.002]]:
    [[-.5,.012],[-.39,.022],[-.29,.038],[-.17,.062],[-.03,.084],[.11,.096],[.25,.09],[.36,.072],[.43,.05],[.48,.024],[.5,.001]];
  if(!small)for(let pass=0;pass<detail;pass++)for(let i=profile.length-2;i>=0;i--){
    const [z,r]=profile[i],[end,next]=profile[i+1];
    const left=profile[Math.max(0,i-1)],right=profile[Math.min(profile.length-1,i+2)];
    const curvature=(end-z)*((next-left[1])/(end-left[0])-(right[1]-r)/(right[0]-z))/8;
    profile.splice(i+1,0,[(z+end)/2,(r+next)/2+curvature]);
  }
  g.loft(profile.length,small?6:40,(i,a)=>{
    const [z,r]=profile[i],y=sin(a);
    const w=whale?1.23+Math.max(0,z)*1.3:small?.55:.91;
    const h=small?1.44:whale?.84:1;
    const width=whale && z>=.36?(.119-.17*(z-.36)):r*w;
    const beak=dolphin?Math.min(1,Math.max(0,(z-.37)/.032)):0;
    const line=y-.13*sin(12*z)-.16*z;
    const tint=new Color(back).lerp(new Color(flank),Math.min(1,Math.max(0,.84-line*1.52)))
      .lerp(new Color(belly),Math.min(1,Math.max(0,(-line-.22)*3.5)));
    return [cos(a)*width*(1+.19*beak),y*r*h-.021*beak,z,tint,.91+.09*cos(2*a)];
  });
  function fin(rows,side,vertical=false){
    g.loft(rows.length,small?4:10,(i,a)=>{
      const [reach,height,z,chord,thickness]=rows[i];
      return [side*(reach+thickness*cos(a)),height+(vertical?0:thickness*sin(a)),z+chord*(vertical?sin(a):cos(a)),back,.88+.12*sin(a)];
    });
  }
  fin([[0,.071,.019,.111,.018],[0,.102,.014,.078,.014],[0,.122,-.001,.05,.011],[0,dolphin?.153:.19,-.048,.023,.006],
    [0,dolphin?.163:.205,-.084,.001,.001]],1,true);
  for(const side of [-1,1]){
    fin([[.052,-.029,.204,.066,.014],[.121,-.051,.153,.052,.011],[.18,-.073,.085,.028,.007],
      [dolphin?.197:.243,-.089,.029,.001,.001]],side);
    if(dolphin)fin([[0,0,-.473,.047,.016],[.073,-.004,-.487,.037,.01],[.128,-.013,-.512,.021,.005],[.166,-.021,-.55,.001,.001]],side);
    else{
      const l=side>0?.211:.135;
      fin([[0,0,-.465,.051,.014],[0,side*l*.44,-.485,.045,.01],[0,side*l*.8,-.527,.021,.006],[0,side*l,-.568,.001,.001]],1,true);
      if(!small)fin([[.031,-.042,-.166,.042,.012],[.08,-.064,-.214,.001,.001]],side);
    }
    if(small||!detail)continue;
    const ex=whale?.104:dolphin?.067:.057,ez=whale?.445:dolphin?.338:.389;
    g.oval(side*(ex-.005),-.009,ez,.011,.014,.023,dolphin?0x455969:0x73858a,14);
    g.oval(side*ex,-.009,ez,.007,.009,.012,0x081623);
    g.oval(side*(ex+.005),-.006,ez+.003,.002,.002,.002,0xf7ffff);
    if(detail===2){
      const brow=Array.from({length:9},(_,i)=>[side*(ex+.004),-.009+.009*sin(PI*i/8),ez+.014*cos(PI*i/8)]);
      g.limb(brow,brow.map(()=>.0015),flank);
      if(!dolphin)g.oval(side*(whale?.096:.026),whale?-.007:-.017,whale?.489:.466,.003,.002,.005,0x293943);
      if(whale)for(let j=0;j<3;j++){
        const ridge=profile.filter(([z])=>z>-.28&&z<.23).map(([z,r])=>{
          const a=.31+.32*j;
          return [side*r*(1.23+Math.max(0,z)*1.3)*cos(a),r*.84*sin(a),z];
        });
        g.limb(ridge,ridge.map((_,i)=>.003*sin(PI*i/(ridge.length-1))),flank);
      }
    }
    if(!dolphin)for(let j=0;j<5;j++){
      const z=.245+.014*j,x=side*(.083-.002*j)*(whale?1.72:1);
      g.limb([[x*.94,.024,z],[x,.001,z-.006],[x*.92,-.033,z]], [.001,.003,.001],0x263740);
    }
    g.limb(whale?[[side*.108,-.02,.402],[side*.092,-.014,.483],[0,-.002,.501]]:
      dolphin?[[side*.063,-.032,.339],[side*.025,-.026,.411],[side*.014,-.024,.489]]:
      [[side*ex,-.023,.377],[side*ex*.69,-.036,.422],[0,-.031,.455]],[.001,.002,.001],0x1e303c);
  }
  if(whale)g.oval(0,-.004,.497,.089,.009,.005,0x1b262c,24);
  if(!dolphin&&!small)fin([[0,.03,-.26,.042,.007],[0,.072,-.285,.002,.001]],1,true);
  if(dolphin)g.oval(0,.082,.316,.012,.002,.006,0x233844,16);
  return g.finish(true);
}

export function marineGeometry(name,detail=1){
  if(['dolphin','shark','whaleShark','shoal'].includes(name))return pelagic(name,detail);
  const g=new Surface(detail),rand=i=>randomAt(17,i,667);
  if(name==='star'){
    g.loft(9,100,(i,a)=>{
      const r=(.051+.104*((1+cos(5*a))*.5)**4*(1+.08*sin(3*a)))*sin(i*PI/16);
      return [r*cos(a),.009+.033*cos(i*PI/16),r*sin(a),i%2?0xd85b25:0xff9a45,.78+.22*cos(5*a)];
    });
    if(detail)for(let k=0;k<5;k++)for(let j=1;j<=8;j++){
      const a=k*tau/5,r=.016*j;
      g.oval(r*cos(a),.01+.033*sqrt(1-(r/(.155+.008*sin(3*a)))**2),r*sin(a),.004,.004,.004,0xffdb8e,5);
    }
  }else if(name==='urchin'){
    g.oval(0,.046,0,.069,.053,.069,0x301635);
    for(let i=0;i<[52,108,178][detail];i++){
      const a=i*2.4,y=rand(i),s=sqrt(1-y*y),l=.086+.074*rand(130+i);
      const p=r=>[r*s*cos(a),.035+y*r,r*s*sin(a)];
      g.limb([p(.046),p(l)],[.006,.0004],i%4?0x291935:0x783e64,4);
    }
  }else if(name==='anemone'){
    g.oval(0,.052,0,.115,.074,.115,0xaf462f);
    if(detail===2)g.oval(0,.126,0,.027,.008,.019,0x833526);
    for(let i=0;i<[32,57,84][detail];i++){
      const a=i*2.4,r=.105*sqrt((i+1)/[32,57,84][detail]),h=.134+.078*rand(i);
      const p=(t,y)=>[r*cos(a+y*.97)*t+.012*sin(38*y+a),y,r*sin(a+y*.97)*t];
      g.limb([p(.8,.076),p(1.18,.122),p(1.55,h),p(1.61,h+.018),p(1.65,h+.023)],
        [.012,.011,.007,.011,.002],[0x863524,0xe77943,0xf79168,0xffdfa2,0xfff1c2],6);
    }
  }else if(name==='puffer'){
    const rings=[9,14,32][detail];
    g.loft(rings+1,24,(i,a)=>{
      const b=i*PI/rings-PI/2,r=.103*cos(b)*(.9+.32*sin(b));
      return [r*cos(a),r*sin(a),.168*sin(b),sin(a)<-.16?0xffefbb:0xb89c4c];
    });
    for(const s of [-1,1]){
      g.oval(s*.067,.034,.113,.017,.023,.021,0xf7bd44);
      g.oval(s*.079,.035,.119,.009,.014,.014,0x0a1a1c);
      g.oval(s*.086,.04,.124,.003,.003,.003,0xdfffff);
      g.oval(s*.101,0,.024,.018,.025,.052,0xdcb663);
    }
    g.oval(0,0,-.174,.009,.046,.054,0xbca045);
    g.oval(0,-.013,.163,.026,.012,.011,0x91593e);
  }else if(name==='linguado'){
    // Linguado: corpo oval MUITO achatado sobre a areia, os dois olhos
    // no lado de cima e a borda em franjas. A cor é um mosqueado de
    // areia (três tons sorteados por vértice) — a camuflagem é a
    // própria pintura. +Z é a cabeça.
    const prof=[[-.170,.001],[-.155,.048],[-.115,.082],[-.050,.099],[.020,.102],
      [.080,.090],[.130,.068],[.160,.038],[.175,.001]];
    g.loft(prof.length,20,(i,a)=>{
      const [z,w]=prof[i];
      const frill=1+.07*sin(z*46+1.3);
      const x=cos(a)*w*frill;
      const y=.013+sin(a)*.0105*(.35+.65*w/.102);
      const m=randomAt(Math.round((x+.21)*46),Math.round((z+.21)*46),918);
      const hex=m>.74?0x8a6f4d:m>.42?0xb59a68:0xcdb380;
      return [x,y,z,hex,.82+.18*sin(a)];
    });
    // Os dois olhos no lado de cima, perto da cabeça.
    for(const s of [-1,1])g.oval(s*.027,.0245,.104,.0085,.006,.0085,0x17130e,6);
  }else if(name==='preguari'){
    // Strombus pugilis: uma espira curta de voltas crescentes sobre a
    // grande volta do corpo, terminando no lábio externo alargado.
    // Eixo local +Z vai do ápice à abertura; a concha repousa sobre a
    // areia como os demais bentônicos. Gradiente laranja-acastanhado.
    const profile=[
      [-.052,.0015,0x6e4525],[-.047,.006,0x7d4f27],[-.040,.0105,0x8a572b],
      [-.032,.015,0x96602f],[-.023,.020,0xa06833],[-.013,.026,0xab7038],
      [-.002,.033,0xb67a3e],[.009,.039,0xc08444],[.020,.0435,0xc98d4a],
      [.030,.046,0xd29655],[.039,.0475,0xdaa05e],[.047,.046,0xe2aa68],
      [.053,.041,0xe8b478],[.057,.033,0xeab985]
    ];
    g.loft(profile.length,16,(i,a)=>{
      const [z,r,hex]=profile[i],t=i/(profile.length-1);
      // Nódulos no ombro das últimas voltas e a sutura espiralando.
      const knob=1+.16*Math.max(0,cos(6*a))**3*Math.max(0,(t-.45)/.55)*(.4+.6*Math.max(0,sin(a)));
      const seam=1+.05*sin(a-i*2.1);
      return [cos(a)*r*knob*seam,.034+sin(a)*r*(.82+.18*t)*seam+.012*t,z,hex,.85+.15*sin(a)];
    });
    // O lábio espessado enrola na borda frontal.
    g.loft(3,16,(i,a)=>{
      const r=.030-i*.0045;
      return [cos(a)*r,.034+sin(a)*r*.8,.057+i*.004,0xf0c08a,.9+.1*sin(a)];
    });
  }else if(name==='ermitao'){
    // Ermitão: a concha é a do preguiari (mesma espira, tons mais
    // avermelhados), inclinada com a abertura para baixo e para a
    // frente; o caranguejinho — garras, olhos, pernas e antenas —
    // sai pela abertura. Geometria única e mesclada, como todos
    // os encontros de cenário.
    const profile=[
      [-.052,.0015,0x74452a],[-.047,.006,0x814f2c],[-.040,.0105,0x8f5a30],
      [-.032,.015,0x9c6334],[-.023,.020,0xa96e39],[-.013,.026,0xb3783f],
      [-.002,.033,0xbd8147],[.009,.039,0xc78d50],[.020,.0435,0xd09859],
      [.030,.046,0xd8a464],[.039,.0475,0xe0ae6e],[.047,.046,0xe6b678],
      [.053,.041,0xeab983],[.057,.033,0xeec193]
    ];
    const tilt=.55,cx=cos(tilt),sx=sin(tilt);
    const spin=(px,py,pz)=>[px,.03+(py-.03)*cx-pz*sx,pz*cx+(py-.03)*sx];
    g.loft(profile.length,16,(i,a)=>{
      const [z,r,hex]=profile[i],t=i/(profile.length-1);
      const knob=1+.16*Math.max(0,cos(6*a))**3*Math.max(0,(t-.45)/.55)*(.4+.6*Math.max(0,sin(a)));
      const seam=1+.05*sin(a-i*2.1);
      const [x,y,zz]=spin(cos(a)*r*knob*seam,.034+sin(a)*r*(.82+.18*t)*seam+.012*t,z);
      return [x,y,zz,hex,.85+.15*sin(a)];
    });
    g.loft(3,16,(i,a)=>{
      const r=.030-i*.0045;
      const [x,y,zz]=spin(cos(a)*r,.034+sin(a)*r*.8,.057+i*.004);
      return [x,y,zz,0xf2c491,.9+.1*sin(a)];
    });
    const body=0xa34d28,claw=0xcf5a24,dark=0x191410;
    for(const s of [-1,1]){
      // Garras assimétricas: a maior tampa a abertura ao se fechar.
      const big=s<0?1.35:1;
      g.limb([[s*.026,.020,.052],[s*.047,.014,.082],[s*.043,.024,.104]],
        [.0115*big,.0095*big,.0105*big],claw,7);
      g.oval(s*.045,.027,.110,.0165*big,.0125*big,.019*big,claw,10);
      // Olhos em hastes curtas.
      g.limb([[s*.013,.030,.052],[s*.016,.047,.063]],[.0048,.0032],body,5);
      g.oval(s*.016,.050,.065,.0048,.0048,.0048,dark,6);
      // Três pernas por lado, só na metade da frente — o resto do
      // corpo fica dentro da concha.
      for(let j=0;j<3;j++){
        const z=.038-j*.021;
        g.limb([[s*.033,.014,z],[s*.058,.004,z+.006],[s*.076,.001,z+.012]],
          [.0048,.003,.0012],body,5);
      }
      // Antenas finas varrendo a areia.
      g.limb([[s*.010,.024,.058],[s*.020,.020,.088],[s*.027,.017,.112]],
        [.0016,.0012,.0005],body,4);
    }
  }else if(name==='papagaio'){
    // Peixe-papagaio (Scarus): corpo robusto e alto, focinho em
    // "bico" — a placa clara dos dentes fundidos — e o gradiente
    // verde-azulado da família pintado por vértice. +Z é a cabeça.
    const prof=[[-.260,.001],[-.245,.052],[-.200,.096],[-.120,.138],[-.020,.158],
      [.070,.152],[.150,.128],[.205,.096],[.240,.058],[.258,.001]];
    const back=new Color(0x2e8a67),flank=new Color(0x5cb28d),belly=new Color(0xd4e6c2),
      blue=new Color(0x3d9db4);
    g.loft(prof.length,16,(i,a)=>{
      const [z,h]=prof[i],s=sin(a);
      const tint=back.clone().lerp(flank,Math.min(1,Math.max(0,.9-s*1.35)))
        .lerp(belly,Math.min(1,Math.max(0,(-s-.25)*2.6)))
        .lerp(blue,Math.max(0,.35-Math.abs(z-.02))*.9);
      return [cos(a)*h*.46,.155+s*h,z,tint,.88+.12*cos(a)];
    });
    // O bico: placa clara e achatada onde ficam os dentes fundidos.
    g.oval(0,.148,.262,.036,.030,.026,0xeae3c2,7);
    for(const s of [-1,1]){
      g.oval(s*.055,.188,.178,.008,.010,.010,0x14342a,6);
      // Peitorais pequenas e recuadas, no tom azul da faixa média.
      g.oval(s*.072,.128,.085,.006,.034,.052,0x3d9db4,6);
    }
    // Caudal truncada, dorsal longa e anal — leques achatados.
    g.oval(0,.158,-.292,.006,.082,.052,0x2e8a67,7);
    g.oval(0,.252,-.03,.007,.040,.150,0x35936f,7);
    g.oval(0,.062,-.10,.006,.030,.085,0x35936f,6);
  }else{
    const swimmer=name==='siri',rock=name==='goia';
    const shell=swimmer?0x58796c:rock?0x723726:0xb95027;
    const claw=swimmer?0x368fbb:rock?0xcb9055:0xdc6026;
    g.loft(13,36,(i,a)=>{
      const b=i*PI/12-PI/2,t=sin(b);
      const ridge=1+.045*cos(12*b)*Math.max(0,t);
      return [(swimmer?.124:.093)*cos(a)*cos(b)*(1+.19*t)*ridge,
        .058+(rock?.056:.043)*sin(a)*cos(b),.076*t,shell,.79+.21*sin(a)];
    });
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        const z=.034-i*.025,w=.16+.027*sin(i);
        g.limb([[s*.061,.048,z],[s*w*.71,.082,z*1.42],[s*w*.75,.087,z*1.5],
          [s*w*.81,.079,z*1.63],[s*w,.033,z*2],[s*(w-.003),.016,z*2.28],[s*(w-.014),0,z*2.65]],
          [.014,.012,.014,.011,.008,.005,.001],[shell,shell,claw,shell,shell,0x603120,0x33211d],8);
        if(swimmer&&i===3)g.oval(s*w,.024,-.105,.021,.007,.041,claw);
      }
      g.limb([[s*.065,.05,.03],[s*.14,.044,.082],[s*.113,.074,.128]],[.023,.02,.021],claw);
      g.oval(s*.102,.077,.132,rock?.043:.034,.03,.044,claw,16);
      for(const j of [-1,1])g.limb([[s*.094,.078+j*.019,.145],[s*.06,.077+j*.014,.189],[s*.041,.076+j*.005,.192]],
        [.017,.011,.002],rock?0x33211d:claw);
      g.limb([[s*.036,.074,.04],[s*.041,.1,.055]],[.012,.008],shell);
      g.oval(s*.041,.102,.055,.009,.01,.01,0x111211);
      g.oval(s*.044,.107,.061,.003,.003,.003,0xfffce1);
      if(swimmer)g.limb([[s*.109,.058,.013],[s*.158,.062,-.005]],[.018,.001],shell);
      if(detail===2){
        g.limb([[s*.02,.081,.06],[s*.025,.095,.094],[s*.044,.11,.126],[s*.058,.112,.15]],
          [.003,.002,.001,.0003],claw);
        for(let j=0;j<6;j++){
          const a=.22*j;
          g.oval(s*(swimmer?.12:.09)*cos(a),.06,.075*sin(a),.006,.005,.006,claw,5);
        }
      }
    }
  }
  return g.finish();
}
