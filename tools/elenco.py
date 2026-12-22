"""Build the CC0 NPC bases from Quaternius Standard ZIPs (directory argument)."""
import json, struct, sys, zipfile
from pathlib import Path
folder = Path(sys.argv[1])
base = zipfile.ZipFile(folder/'universal-base-characters.zip')
lib = zipfile.ZipFile(folder/'universal-animation-library.zip')
raw = lib.read(next(n for n in lib.namelist() if n.endswith('UAL1_Standard.glb')))
end = 20 + struct.unpack_from('<I',raw,12)[0]
anim = json.loads(raw[20:end])
clip = next(a for a in anim['animations'] if a['name']=='Idle_Loop')
for sex in ('Male','Female'):
    file = next(n for n in base.namelist() if n.endswith('Superhero_'+sex+'_FullBody.gltf'))
    d = json.loads(base.read(file))
    def read(n): return base.read(file.rsplit('/',1)[0]+'/'+n)
    buf = bytearray(read(d['buffers'][0].pop('uri')))
    def append(data):
        buf.extend(bytes(-len(buf)%4))
        d['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(data)))
        buf.extend(data)
        return len(d['bufferViews'])-1
    d['images']=[dict(bufferView=append(read('T_Eye_Brown.png')),mimeType='image/png')]
    d['textures']=[dict(source=0)]
    d['materials']=[dict(pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.78)) for _ in range(3)]
    d['materials'][1]['pbrMetallicRoughness']['baseColorTexture']=dict(index=0)
    for i,m in enumerate(d['meshes']):
        for p in m['primitives']:p['material']=i
    names={n['name']:i for i,n in enumerate(d['nodes'])}
    cache={}
    def copy(i):
        if i not in cache:
            a=anim['accessors'][i].copy()
            v=anim['bufferViews'][a['bufferView']]
            start=end+8+v.get('byteOffset',0)
            a['bufferView']=append(raw[start:start+v['byteLength']])
            cache[i]=len(d['accessors'])
            d['accessors'].append(a)
        return cache[i]
    channels=[];samplers=[]
    for c in clip['channels']:
        target=c['target']
        name=anim['nodes'][target['node']]['name']
        if name not in names or target['path']!='rotation':continue
        s=clip['samplers'][c['sampler']]
        channels.append(dict(sampler=len(samplers),target=dict(node=names[name],path='rotation')))
        samplers.append(dict(input=copy(s['input']),output=copy(s['output'])))
    print(sex,len(channels))
    d['animations']=[dict(name='Idle_Loop',channels=channels,samplers=samplers)]
    buf.extend(bytes(-len(buf)%4))
    d['buffers'][0]['byteLength']=len(buf)
    j=json.dumps(d,separators=(',',':')).encode()
    j+=b' '*(-len(j)%4)
    Path('modelos/Elenco/'+sex+'.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(buf),len(j),b'JSON')+j+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
