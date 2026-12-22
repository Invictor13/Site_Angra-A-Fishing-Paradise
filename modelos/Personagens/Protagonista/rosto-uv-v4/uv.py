import bpy,math,pathlib
from mathutils import Vector
D=pathlib.Path(__file__).parent
s=bpy.context.scene
o=bpy.data.objects['SuperHero_Male']
bpy.data.objects['Eyebrows'].hide_render=True
bpy.data.objects['Eyebrows'].hide_set(True)
m=o.data
uv=m.uv_layers.new(name='VictorUV')
mask=m.color_attributes.new(name='FaceMask',type='FLOAT_COLOR',domain='POINT')
def ramp(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
def sample(z,p):
 for (a,b),(c,d) in zip(p,p[1:]):
  if z<=c:return b+(d-b)*(z-a)/(c-a)
 return p[-1][1]
for v in m.vertices:
 x,y,z=[a*1000 for a in v.co]
 t=ramp(-18,-68,y)*ramp(94,73,abs(x))*ramp(1518,1540,z-.004*x*x)*ramp(1760,1730,z)
 if z>1380 and abs(x)<135:
  c=m.color_attributes['Tom'].data[v.index]
  jaw=ramp(1490,1530,z)*ramp(1595,1558,z-.27*y)*ramp(15,-55,y)
  ear=ramp(86,103,abs(x))
  k=ramp(1380,1480,z)
  c.color=(*[a*(1-k)+b*k*(1-.16*jaw) for a,b in zip(c.color,(.86,.295-.05*ear,.089-.014*ear))],1)
  t*=1-.55*ramp(1592,1550,z)*ramp(26,68,abs(x))
 mask.data[v.index].color=(t,t,t,1)
for l in m.loops:
 x,y,z=[a*1000 for a in m.vertices[l.vertex_index].co]
 h=sample(z,[(1510,1490),(1540,1350),(1569,1081),(1583,1005),(1597,905),(1611,818),(1649,669),(1660,590),(1670,515),(1690,430),(1747,48),(1800,0)])
 w=sample(z,[(1500,5),(1569,6.35),(1610,5.55),(1660,6.07),(1690,5.95),(1800,5)])
 u=x*w*(1-.13*ramp(45,90,abs(x)))
 uv.data[l.index].uv=(.5+u/1600,1-h/1600)
for v in m.vertices:
 x,y,z=[a*1000 for a in v.co]
 if abs(x)>135 or z<1410:continue
 neck=ramp(1420,1500,z)*ramp(1575,1520,z)
 v.co.x*=1-.11*neck-.061*ramp(1510,1550,z)*ramp(1610,1550,z)*ramp(42,75,abs(x))
 v.co.y+=.012*neck*ramp(-25,-65,y)*ramp(-106,-75,y)
 v.co.z+=.014*ramp(1460,1520,z)*ramp(1580,1530,z)*ramp(-103,-58,y)*ramp(12,-32,y)
 v.co.y-=.005*ramp(-60,-95,y)*ramp(1510,1542,z)*ramp(1575,1544,z)
import bmesh
bm=bmesh.new();bm.from_mesh(m)
for i in range(4):
 bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if abs(v.co.x)<.12 and 1.46<v.co.z<1.561],factor=.46,use_axis_x=True,use_axis_y=True,use_axis_z=True)
for v in bm.verts:
 x,y,z=[a*1000 for a in v.co]
 if abs(x)>120 or z<1440:continue
 k=ramp(1490,1540,z)*ramp(1569,1540,z)*ramp(5,-83,y)
 v.co.y-=.010*k
 v.co.z-=.003*k*ramp(-35,-90,y)
 v.co.x*=1+.05*k
 v.co.y+=.009*ramp(1470,1510,z)*ramp(1550,1520,z)*ramp(-20,-60,y)*ramp(-90,-63,y)
bm.to_mesh(m);bm.free()
hair=bpy.data.objects['Hair_Buzzed']
cap=bmesh.new();cap.from_mesh(hair.data)
bmesh.ops.remove_doubles(cap,verts=list(cap.verts),dist=.00001)
rim=[v for v in cap.verts if v.is_boundary and v.co.y<-.039]
for i in range(7):
 changes={}
 for v in rim:
  nb=[e.other_vert(v).co for e in v.link_edges if e.is_boundary]
  if len(nb)!=2:continue
  point=v.co.lerp((nb[0]+nb[1])*.5,.48)
  x,y,z=point
  if y<-.064:
   point.z+=.32*(1.743+.003*math.sin(abs(x)*54)-.005*(x/.06)**4-z)*ramp(-.064,-.078,y)
  changes[v]=point
 for v,pt in changes.items():v.co=pt
for v in rim:
 v.co.y-=.002
 v.co.x*=1.012
cap.to_mesh(hair.data);cap.free()
for v in hair.data.vertices:
 x,y,z=[a*1000 for a in v.co]
 v.co.y-=.006*ramp(1680,1600,z)*ramp(15,65,y)
 density=ramp(1635,1720,z+18*ramp(-14,45,y)+22*ramp(-25,-60,y))
 hair.data.color_attributes['Tom'].data[v.index].color=(density,density,density,1)
cap=bmesh.new();cap.from_mesh(hair.data)
for v in cap.verts:
 if v.is_boundary and v.co.y<-.04:
  hair.data.color_attributes['Tom'].data[v.index].color=(.84,.84,.84,1)
cap.free()
hn=hair.data.materials[0].node_tree
bs=next(n for n in hn.nodes if n.type=='BSDF_PRINCIPLED')
L=hn.links.new
def H(t):return hn.nodes.new('ShaderNode'+t)
def mathH(t,a,b):
 n=H('Math');n.operation=t;L(a,n.inputs[0])
 if isinstance(b,float):n.inputs[1].default_value=b
 else:L(b,n.inputs[1])
 return n.outputs[0]
density=bs.inputs[0].links[0].from_socket
noise=H('TexNoise');noise.inputs['Scale'].default_value=118
noise.inputs['Detail'].default_value=2
f=mathH('SUBTRACT',noise.outputs[0],.5)
amount=mathH('ADD',density,mathH('MULTIPLY',f,.89))
alpha=mathH('MULTIPLY',mathH('SUBTRACT',amount,.14),1.38);alpha.node.use_clamp=True
# Curved temple falloff in object coordinates
coords=H('TexCoord');parts=H('SeparateXYZ');L(coords.outputs['Object'],parts.inputs[0])
X,Y,Z=parts.outputs[:3]
def scale(a,b):return mathH('MULTIPLY',a,float(b))
def add(a,b):return mathH('ADD',a,b)
def sat(a):
 a.node.use_clamp=True
 return a
xx=mathH('ABSOLUTE',X,0.)
curve=scale(mathH('POWER',scale(xx,15.),2.),-2.5)
top=add(scale(add(Z,-1.749),1000),curve)
side=add(scale(add(Y,.048),1000),scale(add(Z,-1.70),110))
edge=mathH('SMOOTH_MAX',top,side)
edge.node.inputs[2].default_value=15
soft=sat(add(add(scale(edge,.13),.43),scale(f,1.85)))
alpha=mathH('MULTIPLY',alpha,soft)
L(alpha,bs.inputs['Alpha'])
tone=H('MixRGB');tone.inputs[1].default_value=(.012,.004,.002,1);tone.inputs[2].default_value=(.095,.038,.013,1)
L(mathH('MULTIPLY',f,2.45),tone.inputs[0]);L(tone.outputs[0],bs.inputs[0])
bs.inputs['Roughness'].default_value=.87
nt=o.data.materials[0].node_tree
def node(n):return nt.nodes.new('ShaderNode'+n)
a=node('UVMap');a.uv_map='VictorUV'
tex=node('TexImage');tex.image=bpy.data.images.load('C:/Users/VICTOR~1.VIA/AppData/Local/Temp/codex-clipboard-1e5438d3-62af-41fe-8f63-43ca7bfefa34.png');tex.image.pack()
fac=node('VertexColor');fac.layer_name='FaceMask'
mix=node('MixRGB')
base=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color']
link=nt.links.new
link(a.outputs[0],tex.inputs[0]); 
def op(kind,x,y):
 n=node('Math');n.operation=kind
 for i,q in enumerate([x,y]):
  if isinstance(q,(float,int)):n.inputs[i].default_value=q
  else:link(q,n.inputs[i])
 return n.outputs[0]
sep=node('SeparateXYZ');link(a.outputs[0],sep.inputs[0])
dx=op('SUBTRACT',sep.outputs[0],.5)
edge=op('SUBTRACT',op('SUBTRACT',sep.outputs[1],.137),op('MULTIPLY',op('MULTIPLY',dx,dx),3.08))
alpha=op('MULTIPLY',edge,10);alpha.node.use_clamp=True
link(op('MULTIPLY',alpha,fac.outputs[0]),mix.inputs[0])
link(base.links[0].from_socket,mix.inputs[1]);link(tex.outputs[0],mix.inputs[2]);link(mix.outputs[0],base)
s.world=bpy.data.worlds.new('Neutro');s.world.use_nodes=True
next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(.95,.95,.95,1)
s.render.engine='CYCLES';s.cycles.samples=12;s.cycles.use_denoising=True;s.cycles.max_bounces=2
s.view_settings.view_transform='Standard'
s.render.resolution_x=440;s.render.resolution_y=490;s.render.resolution_percentage=100
bpy.ops.object.camera_add()
cam=s.camera=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.351
bpy.context.preferences.filepaths.save_version=0
for name,angle in [('costas',180),('perfil',90),('tres',29),('frente',0)]:
 a=math.radians(angle)
 cam.location=(2*math.sin(a),-2*math.cos(a),1.64)
 cam.rotation_euler=(Vector((0,0,1.64))-cam.location).to_track_quat('-Z','Y').to_euler()
 s.render.filepath=str(D/(name+'.png'))
 bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(D/'Victor-UV.blend'))
