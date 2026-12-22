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
bm.to_mesh(m);bm.free()
hair=bpy.data.objects['Hair_Buzzed']
for v in hair.data.vertices:
 x,y,z=[a*1000 for a in v.co]
 v.co.y-=.008*ramp(1660,1596,z)*ramp(0,55,y)
 f=ramp(1642,1740,z+17*ramp(-22,55,y))
 f=max(f,ramp(-55,-87,y))
 hair.data.color_attributes['Tom'].data[v.index].color=(*[a*(1-f)**2+b*f for a,b in zip((.86,.29,.089),(.038,.014,.005))],1)
hn=hair.data.materials[0].node_tree
bs=next(n for n in hn.nodes if n.type=='BSDF_PRINCIPLED')
noise=hn.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=130
mult=hn.nodes.new('ShaderNodeMixRGB');mult.blend_type='MULTIPLY';mult.inputs[0].default_value=.69
hn.links.new(bs.inputs[0].links[0].from_socket,mult.inputs[1]);hn.links.new(noise.outputs[0],mult.inputs[2]);hn.links.new(mult.outputs[0],bs.inputs[0])
bs.inputs['Roughness'].default_value=.9
geo=hn.nodes.new('ShaderNodeTexCoord')
xyz=hn.nodes.new('ShaderNodeSeparateXYZ');hn.links.new(geo.outputs['Generated'],xyz.inputs[0])
rng=hn.nodes.new('ShaderNodeMapRange');rng.inputs[1].default_value=.09;rng.inputs[2].default_value=.45
hn.links.new(xyz.outputs[2],rng.inputs[0]);fade=hn.nodes.new('ShaderNodeMixRGB');fade.inputs[1].default_value=(.86,.295,.089,1)
hn.links.new(rng.outputs[0],fade.inputs[0]);hn.links.new(mult.outputs[0],fade.inputs[2]);hn.links.new(fade.outputs[0],bs.inputs[0])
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
s.render.engine='CYCLES';s.cycles.samples=20;s.cycles.use_denoising=True;s.cycles.max_bounces=2
s.view_settings.view_transform='Standard'
s.render.resolution_x=440;s.render.resolution_y=490;s.render.resolution_percentage=100
bpy.ops.object.camera_add()
cam=s.camera=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=.351
bpy.context.preferences.filepaths.save_version=0
for name,angle in [('perfil',90),('tres',29),('frente',0)]:
 a=math.radians(angle)
 cam.location=(2*math.sin(a),-2*math.cos(a),1.64)
 cam.rotation_euler=(Vector((0,0,1.64))-cam.location).to_track_quat('-Z','Y').to_euler()
 s.render.filepath=str(D/(name+'.png'))
 bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(D/'Victor-UV.blend'))
