import bpy,bmesh,pathlib,numpy as np,math
D=pathlib.Path(__file__).parent
s=bpy.context.scene
s.cycles.samples=1
skin,hair,eyes=[bpy.data.objects[n] for n in ('SuperHero_Male','Hair_Buzzed','Eyes')]
for ob in (skin,hair,eyes):
 ob.parent=None;ob.modifiers.clear();ob.vertex_groups.clear()
 if ob.data.shape_keys:ob.shape_key_clear()
m=skin.data
bm=bmesh.new();bm.from_mesh(m)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if abs(v.co.x)>.14 or v.co.z<1.33],context='VERTS')
bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if v.co.z<1.53],dist=.00001)
bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),plane_co=(0,0,1.512),plane_no=(0,0,1),clear_inner=True,dist=.000001)
rim=[e for e in bm.edges if e.is_boundary and all(abs(v.co.z-1.512)<.0001 for v in e.verts)]

for side in (-1,1):
 ends=[v for v in bm.verts if side*v.co.x>0 and abs(v.co.z-1.512)<.0001 and sum(e in rim for e in v.link_edges)==1]
 print('UVTEST',len(ends))
 if len(ends)==2:rim.append(bm.edges.new(ends))
for z,rx,ry,cy in [(1.483,.056,.056,.009),(1.45,.058,.063,0),(1.41,.068,.076,-.004),(1.365,.092,.089,-.005),(1.33,.096,.092,0)]:
 geo=bmesh.ops.extrude_edge_only(bm,edges=rim)['geom']
 rim=[e for e in geo if isinstance(e,bmesh.types.BMEdge)]
 for v in geo:
  if isinstance(v,bmesh.types.BMVert):
   a=math.atan2(v.co.y-(.015 if z==1.483 else last),v.co.x)
   v.co=(rx*math.cos(a),cy+ry*math.sin(a),z)
  elif isinstance(v,bmesh.types.BMFace):v.smooth=True
 last=cy
bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if v.co.z<1.54],dist=.0003)
edges=[e for e in bm.edges if e.is_boundary and all(1.331<v.co.z<1.56 for v in e.verts)]
print('UVTEST',[(round(v.co.x*1000),round(v.co.y*1000),round(v.co.z*1000)) for v in bm.verts if v.is_boundary and 1.331<v.co.z<1.56][:30])
bmesh.ops.holes_fill(bm,edges=edges,sides=0)
for face in bm.faces:face.smooth=True
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(m);bm.free()
for v in m.vertices:
 if v.co.z<1.5121:
  m.color_attributes['Tom'].data[v.index].color=(.86,.295,.089,1)
  m.color_attributes['FaceMask'].data[v.index].color=(0,0,0,1)
def bake(ob,name,size):
 bpy.ops.object.select_all(action='DESELECT')
 ob.select_set(True);bpy.context.view_layer.objects.active=ob
 m=ob.data
 uv=m.uv_layers.new(name='Atlas');m.uv_layers.active=uv;uv.active_render=True
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
 bpy.ops.uv.smart_project(angle_limit=1.23,island_margin=.008)
 bpy.ops.object.mode_set(mode='OBJECT')
 nt=ob.data.materials[0].node_tree
 bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
 out=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL')
 emit=nt.nodes.new('ShaderNodeEmission')
 nt.links.new(emit.outputs[0],out.inputs[0])
 def render(socket,suffix):
  img=bpy.data.images.new(name+suffix,width=size,height=size,alpha=True,float_buffer=True)
  tex=nt.nodes.new('ShaderNodeTexImage');tex.image=img;nt.nodes.active=tex
  nt.links.new(bs.inputs[socket].links[0].from_socket,emit.inputs[0])
  bpy.ops.object.bake(type='EMIT',margin=4,uv_layer='Atlas')
  pix=np.empty(size*size*4,dtype=np.float32);img.pixels.foreach_get(pix)
  return pix
 color=render(0,'Albedo')
 color[3::4]=render('Alpha','Alpha')[::4] if ob==hair else 1
 if ob==hair:color.reshape(-1,4)[:,:3]*=color[3::4,None]
 img=bpy.data.images.new(name,width=size,height=size,alpha=True,float_buffer=True)
 img.alpha_mode='STRAIGHT';img.pixels.foreach_set(color);img.filepath_raw=str(D/(name+'.png'));img.file_format='PNG';img.save()
 mat=bpy.data.materials.new(name);mat.use_nodes=True;m.materials.clear();m.materials.append(mat)
 nt=mat.node_tree;bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
 tex=nt.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(img.filepath_raw)
 nt.links.new(tex.outputs[0],bs.inputs[0]);bs.inputs['Roughness'].default_value=.8
 if ob==hair:
  nt.links.new(tex.outputs[1],bs.inputs['Alpha']);mat.surface_render_method='BLENDED'
 for layer in list(m.uv_layers):
  if layer.name!='Atlas':m.uv_layers.remove(layer)
 for attr in list(m.color_attributes):m.color_attributes.remove(attr)
bake(skin,'Rosto',1024)
bake(hair,'Corte',1024)

bpy.ops.object.select_all(action='DESELECT')
for ob,label in [(skin,'Pele'),(hair,'Cabelo'),(eyes,'Olhos')]:
 ob.name='Rosto • '+label
 ob.select_set(True)
 if ob==hair:continue
 ob.shape_key_add(name='Base')
 blink=ob.shape_key_add(name='Piscar')
 def smooth(t):
  t=max(0,min(1,t));return t*t*(3-2*t)
 for v in ob.data.vertices:
  x,y,z=v.co
  k=smooth((.034-abs(abs(x)-.042))/.014)*smooth((.029-abs(z-1.661))/.014)*smooth((-y-.04)/.035)
  blink.data[v.index].co.z+=((1.658-z)*.98)*k
  if ob==eyes:blink.data[v.index].co.y+=.018
 if ob==skin:
  speak=ob.shape_key_add(name='Fala')
  for v in ob.data.vertices:
   x,y,z=v.co
   speak.data[v.index].co.z-=.007*math.exp(-(x/.036)**2-((z-1.557)/.019)**2)*smooth((-y-.06)/.03)
 else:
  for name,sign in [('OlharEsquerda',1),('OlharDireita',-1)]:
   key=ob.shape_key_add(name=name)
   for v in ob.data.vertices:
    x,y,z=v.co
    key.data[v.index].co.x+=sign*.005*smooth((-y-.063)/.025)
bpy.ops.export_scene.gltf(filepath=str(D/'cabeca.glb'),use_selection=True,export_animations=False,export_vertex_color='NONE',export_morph=True,export_morph_normal=False)

