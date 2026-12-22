import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import male from '../../modelos/Elenco/Male.glb';
import female from '../../modelos/Elenco/Female.glb';

// Quaternius, Universal Base Characters & Universal Animation Library (Standard, CC0).
// id, base, stature, skin, shirt, trousers, hair
const designs = [
 ['mestre',male,1.73,0x985234,0xe4c997,0x45535a,0xd7d1b9],
 ['zefa',female,1.63,0x733721,0xffe3ac,0x214e73,0x241612],
 ['firmino',male,1.79,0xaf6439,0xdec59b,0x3b5160,0x291b16],
 ['lourdes',female,1.67,0xb97147,0xffdf9f,0xdeb169,0x33231d],
 ['marina',female,1.52,0xbf7249,0xffefcd,0x6084a1,0x392118],
];
export async function loadCast(){
 const loader=new GLTFLoader();
 return Object.fromEntries(await Promise.all(designs.map(async ([id,data,height,skin,shirt,pants,hair])=>{
  const {scene:rig,animations}=await loader.parseAsync(data.buffer,'');
  const root=new T.Group();root.name=id;root.add(rig);
  const woman=data===female,Z=id==='zefa',M=id==='mestre',L=id==='lourdes',F=id==='firmino',A=id==='marina';
  const h=woman?1.656:1.699;
  rig.updateMatrixWorld(true);
  rig.traverse(m=>{
   if(!m.isMesh)return;
   m.frustumCulled=false;
   if(m.name==='Eyes')return;
   if(m.name==='Eyebrows'){m.material.color.set(M?0x645747:hair);
    const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
     const x=p.getX(i);
     p.setXYZ(i,x*(woman?1.23:1.04),p.getY(i)+.007+(.032-Math.abs(x))*.25,p.getZ(i)+.002);
    }
    return}
   const g=m.geometry,a=g.attributes.position,colors=[],c=new T.Color();
   for(let i=0;i<a.count;i++){
    let x=a.getX(i),y=a.getY(i),z=a.getZ(i),u=Math.abs(x);
    const head=y>h-.16&&u<.14;
    const sleeve=u>(woman?.333:.387)&&y>1.24;
    let shade=head||sleeve?skin:y>1.01?shirt:y<(M?.29:A?.74:L?.52:.13)?skin:pants;
    if(!A&&!M&&y<.114)shade=0x4c3022;
    if(head){
     x*=Z?1.2:1.10;
     if(y<h-.044&&y>h-.094&&z>.075&&u<.027)shade=0x924f39;
    }else if(y>1.23&&u>.22){
     const f=woman?1:.8;
     z=.053+(z-.053)*f;
    }else if(y>.79&&y<h-.13){
     x*=Z?1.14:woman?1:.88;
    }
    a.setXYZ(i,x,y,z);c.set(shade);colors.push(c.r,c.g,c.b)
   }
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3));m.material.vertexColors=true;
  });
  const mixer=new T.AnimationMixer(rig);
  const idle=mixer.clipAction(animations[0]);idle.play();mixer.update(.1);
  rig.getObjectByName('Head').scale.multiplyScalar(A?1.24:1.13);
  // Accessories are authored in metres, then attached to the idle skeleton.
  rig.updateMatrixWorld(true);
  const anchor=(bone,x,y,z)=>{
   const group=new T.Group();group.position.set(x,y,z);rig.add(group);
   rig.getObjectByName(bone).attach(group);return group;
  };
  const eye=rig.getObjectByName('Eyes');eye.skeleton.update();
  const center=new T.Box3().setFromObject(eye,true).getCenter(new T.Vector3());
  const face=anchor('Head',center.x,center.y,center.z-.074);face.scale.multiplyScalar(A?1.22:1.13);
  const body=anchor('spine_02',0,0,0),hip=anchor('pelvis',0,0,0);
  function part(parent,shape,color,x,y,z,w,a,b,rz=0){
   const obj=new T.Mesh(shape,new T.MeshStandardMaterial({color,roughness:.87,side:T.DoubleSide}));
   obj.position.set(x,y,z);obj.scale.set(w,a,b);obj.rotation.z=rz;parent.add(obj);return obj;
  }
  const oval=(parent,...args)=>part(parent,new T.SphereGeometry(1,16,12),...args);
  const block=(parent,...args)=>part(parent,new T.BoxGeometry(),...args);
  const ring=(parent,color,x,y,z,r,t)=>part(parent,new T.TorusGeometry(r,t,6,24),color,x,y,z,1,1,1);
  function cloth(parent,color,rows,fold=0){
   const g=new T.LatheGeometry(rows.map(([y,w])=>new T.Vector2(w,y)),32);
   const a=g.attributes.position;
   for(let i=0;i<a.count;i++){
    const j=i%rows.length,[y,w,depth,offset=0]=rows[j];
    const f=1+fold*Math.cos(Math.floor(i/rows.length)*Math.PI*.75);
    a.setXYZ(i,a.getX(i)*f,y,a.getZ(i)*depth/w*f+offset);
   }
   g.computeVertexNormals();return part(parent,g,color,0,0,0,1,1,1);
  }
  const cream=0xffe9c5, leather=0x704329, gold=0xdca749, ink=0x342422;
  const crown=Z?0xffe9ca:hair;
  oval(face,crown,0,.065,-.036,Z?.127:.111,Z?.114:.088,.119);
  for(const side of [-1,1]){
   oval(face,crown,side*.085,.035,-.033,.026,.061,.074);
   if(woman)ring(face,gold,side*.09,-.033,.001,.013,.003);
  }
  if(Z){
   oval(face,cream,-.025,.148,-.052,.107,.068,.102,.29);
   oval(face,cream,.076,.123,.03,.05,.037,.05,-.4);
   for(let i=0;i<13;i++)oval(face,0xb36845,.105*Math.sin(i*.46),.098+.009*Math.cos(i*4),.103*Math.cos(i*.46)-.022,.006,.006,.006);
   ring(body,gold,0,1.362,.185,.024,.005);
  }else if(woman){
   for(let i=-3;i<=3;i++)oval(face,hair,.029*i,.084-.004*i*i,.041-.005*i*i,.042,.038,.046,.38);
   for(const k of [-1,1])for(let i=0;i<5;i++)
    oval(face,hair,k*(.084+.008*Math.sin(i)),.033-i*(A?.055:.019),-.067,.047,.068,.07);
   if(L){
    for(const k of [-1,1])ring(face,0x593b26,k*.046,.001,.093,.038,.0036);
    block(face,gold,0,.006,.094,.02,.005,.005);
   }
  }else{
   const hat=M?0xc49956:0x544b3d;
   oval(face,hat,0,.093,M?0:.043,M?.263:.133,.018,M?.246:.154);
   oval(face,hat,0,.121,-.021,M?.145:.133,M?.088:.056,.136);
   if(M){
    oval(face,0x765637,0,.111,-.021,.151,.019,.141);
    oval(face,hair,0,-.135,.033,.09,.067,.06);
    for(let i=-3;i<=3;i++)oval(face,hair,i*.021,-.156+.005*i*i,.071,.027,.069-.004*i*i,.031,.09*i);
   }
   for(const k of [-1,1])oval(face,hair,.024*k,-.05,.097,.031,.009,.013,-k*.29);
  }
  if(woman){
   for(const k of [-1,1])oval(body,shirt,.184*k,1.345,.002,.084,.113,.105,-.27*k);
  }
  const width=Z?.217:woman?.174:.211;
  cloth(body,shirt,[[.93,width,.164],[1.018,width+.008,.17],[1.116,width-.009,.157],[1.26,width+.022,.19],[1.36,width+.02,.18],[1.41,width,.135],[woman?1.462:1.5,.095,.092],[woman?1.47:1.51,.076,.077]],.018);
  const neckline=woman?1.46:1.5;
  cloth(body,shirt,[[neckline-.04,.128,.126],[neckline+.018,.089,.09],[neckline+.026,.064,.073]]);
  if(Z||L){
   const skirt=cloth(hip,0xffffff,[[Z?.105:.356,Z?.411:.355,.336],[.72,.31,.259],[.925,.275,.22],[1.075,width+.012,.187]],.034);
   const tile=document.createElement('canvas');tile.width=tile.height=128;
   const ctx=tile.getContext('2d');ctx.fillStyle=Z?'#224974':'#f0dca4';ctx.fillRect(0,0,128,128);
   for(const [x,y] of [[27,31],[87,91]]){
    ctx.fillStyle=Z?'#709383':'#699784';
    ctx.beginPath();ctx.ellipse(x+11,y+12,4,13,-.72,0,7);ctx.fill();
    ctx.fillStyle=Z?'#e89845':'#d79840';
    for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(x+Math.cos(1.257*i)*7,y+Math.sin(1.257*i)*7,5,0,7);ctx.fill()}
    ctx.fillStyle=Z?'#ffe7ae':'#93563c';ctx.beginPath();ctx.arc(x,y,4,0,7);ctx.fill();
   }
   const print=new T.CanvasTexture(tile);print.colorSpace=T.SRGBColorSpace;
   print.wrapS=print.wrapT=T.RepeatWrapping;print.repeat.set(11,5);skirt.material.map=print;
   if(Z){
    const apron=block(hip,cream,0,.759,.27,.323,.586,.018);apron.rotation.x=-.29;
    block(hip,0xd2a66e,0,.51,.355,.325,.019,.015);
   }
  }
  cloth(hip,F?leather:Z?0xc46640:L?0x678378:leather,[[.988,width+.049,.229],[1.081,width+.035,.209]]);
  if(F||M){
   if(F){
    block(body,leather,0,1.235,.19,.304,.425,.029);
    block(hip,leather,0,.919,.197,.39,.313,.026);
    block(body,0x905332,0,1.194,.21,.18,.124,.014);
    for(const k of [-1,1]){
     block(body,leather,k*.129,1.42,.131,.044,.226,.038,k*.14).rotation.x=-.53;
     oval(body,gold,k*.125,1.403,.211,.012,.012,.006);
    }
    block(hip,0x54381d,-.175,.878,.22,.035,.36,.032,-.35);
    block(hip,0x515351,-.125,1.033,.227,.146,.062,.052,-.35);
   }else{
    for(const k of [-1,1])oval(body,0x334c58,k*.136,1.284,.064,.123,.251,.168,-k*.12);
    for(let i=0;i<8;i++)ring(hip,0xc3995d,.08,1.031-i*.008,.208,.074+i*.002,.006);
   }
  }else if(A||L){
   block(body,leather,0,1.27,.199,.033,.527,.017,-.59);
   block(hip,A?0xe3c195:0x915628,.186,.926,.208,.209,.206,.095);
   block(hip,A?0xd1ac7b:leather,.186,.98,.261,.214,.09,.013);
   block(hip,gold,.186,.937,.273,.028,.04,.01);
   if(L)for(let i=0;i<3;i++)block(body,[0x375c62,cream,0x9e5539][i],-.098,1.149,.222+i*.017,.17,.235,.019,.18);
  }
  root.scale.setScalar(height/(h+.112));
  const bones={};
  for(const name of ['Head','neck_01','spine_03','spine_02','pelvis',
   'thigh_l','thigh_r','calf_l','calf_r','foot_l','foot_r',
   'upperarm_l','upperarm_r','lowerarm_l','lowerarm_r','hand_l','hand_r'])
   bones[name]=rig.getObjectByName(name);
  return [id,{root,mixer,height,idle,bones}];
 })));
}
