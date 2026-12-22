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
print("UVTEST",len(rim),[(round(v.co.x*1000),round(v.co.y*1000)) for v in bm.verts if v.is_boundary and v.co.z<1.53][:70])
