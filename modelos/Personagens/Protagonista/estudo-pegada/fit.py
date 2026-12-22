import bpy, pathlib, math, bmesh, random
from mathutils import Vector
from math import exp, sin, cos, pi
bpy.ops.wm.read_factory_settings(use_empty=True)
d=pathlib.Path(__file__).parent
path=pathlib.Path.cwd()/'modelos/Personagens/Protagonista'
bpy.ops.import_scene.gltf(filepath=str(d/'male.gltf'))
arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
def blend(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
def paint(o,col):
 o.data.materials.clear()
 m=bpy.data.materials.new(o.name+' acabamento')
 m.use_nodes=True
 bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 bs.inputs['Roughness'].default_value=.68
 while len(o.data.color_attributes):o.data.color_attributes.remove(o.data.color_attributes[0])
 attr=o.data.color_attributes.new(name='Tom',type='FLOAT_COLOR',domain='POINT')
 for v in o.data.vertices:attr.data[v.index].color=(*col(*v.co),1)
 o.data.color_attributes.active_color=attr
 o.data.color_attributes.render_color_index=0
 vc=m.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Tom'
 m.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
 o.data.materials.append(m)
def skin(x,y,z):
 cheek=exp(-((abs(x)-.055)/.031)**2-((z-1.637)/.025)**2)*blend(0,-.06,y)
 beard=blend(1.62,1.567,z)*blend(1.50,1.565,z)*blend(.015,-.048,y)
 return (.71-.23*beard,.323-.077*beard-.037*cheek,.142-.028*beard-.02*cheek)
for o in list(bpy.context.scene.objects):
 if o.type!='MESH':continue
 print(o.name,tuple(o.location),tuple(o.scale))
 for v in o.data.vertices:
  x,y,z=v.co
  head=blend(1.54,1.61,z) if abs(x)<.15 else 0
  if abs(x)<.16 and z>1.424:
   head=blend(1.425,1.60,z)
   v.co.x*=.66+.60*head
   v.co.z=1.425+(z-1.425)*.68 if z<1.60 else 1.544+(z-1.60)*1.19
   v.co.y=y*(.58+.42*head)-.014*head
  elif z>1.25 and abs(x)>.23:
   k=1-.22*blend(.22,.31,abs(x))*blend(.70,.45,abs(x))
   v.co.y=.065+(y-.065)*k
   v.co.z=1.456+(z-1.456)*k
  elif z>.82:
   v.co.x*=.91
   v.co.y*=.81
  if z>1.60 and abs(x)<.115:
   eye=exp(-((z-1.699)/.021)**2-((abs(x)-.033)/.035)**2)*blend(-.025,-.065,y)
   v.co.z+=(z-1.699)*.16*eye
   if o.name=='Eyebrows':v.co.z+=.001
 if o.name=='SuperHero_Male':
  bm=bmesh.new();bm.from_mesh(o.data)
  def covered(v):
   x,y,z=v.co
   return .237<z<1.39 and abs(x)<.31 or (.10<abs(x)<.324 and 1.34<z<1.56)
  bmesh.ops.delete(bm,geom=[v for v in bm.verts if covered(v)],context='VERTS')
  bm.to_mesh(o.data);bm.free()
  for v in o.data.vertices:
   x,y,z=v.co
   if 1.38<z<1.55 and abs(x)<.14:
    k=blend(1.55,1.515,z)*blend(-.098,-.053,y)
    r=(x*x+y*y)**.5
    scale=min(1,(.060+.015*blend(1.49,1.41,z))/max(r,.001))
    v.co.x*=1+k*(scale-1)
    v.co.y*=1+k*(scale-1)
    v.co.z-=.038*k
   if abs(x)>.32 and z>1.32:
    k=blend(.44,.33,abs(x))
    v.co.z+=(1.456-v.co.z)*.32*k
    v.co.y+=(.065-v.co.y)*.32*k
  bm=bmesh.new();bm.from_mesh(o.data)
  zone=[v for v in bm.verts if 1.38<v.co.z<1.605 and v.co.y>-.09 and abs(v.co.x)<.14]
  bmesh.ops.remove_doubles(bm,verts=zone,dist=.0001)
  for i in range(5):
   bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if 1.405<v.co.z<(1.585 if v.co.y>0 else 1.55) and v.co.y>-.076 and abs(v.co.x)<.13],factor=.56,use_axis_x=True,use_axis_y=True,use_axis_z=True)
  bm.to_mesh(o.data);bm.free()
  paint(o,skin)
 elif o.name=='Eyes':
  paint(o,lambda *p:(1,1,1))
  nt=o.data.materials[0].node_tree
  tex=nt.nodes.new('ShaderNodeTexImage')
  tex.image=bpy.data.images.load(str(d/'T_Eye_Brown.png'))
  tex.image.scale(512,512)
  tex.image.pack()
  nt.links.new(tex.outputs['Color'],next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color'])
 else:paint(o,lambda *p:(.042,.018,.009))
def bind(o,name):
 o.parent=arm
 o.modifiers.clear()
 o.vertex_groups.clear()
 g=o.vertex_groups.new(name=name)
 g.add(list(range(len(o.data.vertices))),1,'REPLACE')
 mod=o.modifiers.new('Rig','ARMATURE');mod.object=arm
bpy.ops.import_scene.gltf(filepath=str(d/'Hair_Buzzed.gltf'))
hair=bpy.data.objects['Hair_Buzzed']
old=hair.parent
bind(hair,'Head')
if old and old!=arm:bpy.data.objects.remove(old,do_unlink=True)
for v in hair.data.vertices:
 x,y,z=v.co
 v.co=(1.27*x,y-.014,1.544+(z-1.60)*1.19)
def fade(x,y,z):
 t=blend(1.635,1.742,z)
 return tuple(a*(1-t)+b*t for a,b in zip((.35,.15,.07),(.035,.014,.007)))
paint(hair,fade)
with bpy.data.libraries.load(str(path/'Protagonista-v19.blend')) as (src,dst):
 dst.objects=[n for n in src.objects if n.startswith(('Camisa','Camiseta','Bolsa','Calça','Barra'))]
for o in dst.objects:
 bpy.context.scene.collection.objects.link(o)
 o.matrix_basis.identity()
 side='l' if o.name.endswith('.L') else 'r'
 sign=1 if side=='l' else -1
 sleeve='manga' in o.name or 'dobra.' in o.name
 leg='perna' in o.name or 'Barra' in o.name
 bind(o,'upperarm_'+side if sleeve else 'thigh_'+side if leg else 'pelvis' if 'quadril' in o.name else 'spine_03')
 for v in o.data.vertices:
  x,y,z=v.co
  if sleeve:
   v.co=(sign*(.197+(1.41-z)*.99+.27*(abs(x)-.234)), .065+(y-.016)*1.04,1.456+(abs(x)-.238+.10*(1.23-z))*.91)
  elif 'quadril' in o.name:
   v.co=(-x*.91,y*.66+.031,z+.044)
  elif leg:
   v.co=(-x*1.04,y+.035+.03*blend(.53,.24,z),z-.082*blend(.77,1.0,z)*blend(.06,.18,abs(x)))
  elif o.name.startswith('Bolsa'):
   v.co=(-x*1.055,y*1.08+.008+.024*blend(1.13,1.075,z)-.012*blend(1.05,1.13,z)*blend(1.35,1.21,z)*blend(0,-.08,y),z+.049*blend(.95,1.40,z))
  else:
   v.co=(-x*1.055,y*1.08+.008,z+.049*blend(.95,1.40,z))
  if o.name.startswith('Camisa') and 'gola' in o.name and y>0:
   v.co.y*=.88
   v.co.z+=.009
  if o.name.startswith('Camiseta') and y>0:
   v.co.z-=.036
 if o.data.shape_keys:o.shape_key_clear()
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='SELECT')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(path/'Victor-Quaternius-ajuste.blend'))
bpy.ops.export_scene.gltf(filepath=str(path/'Victor-Quaternius-ajuste.glb'),use_selection=True,export_animations=False,export_vertex_color='ACTIVE')
