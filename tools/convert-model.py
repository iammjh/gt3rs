import bpy,sys,bmesh
from mathutils import Matrix,Vector
src,dst=sys.argv[sys.argv.index('--')+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
S=lambda X:'L' if X>0 else 'R'
def rule(n,m,a,b,nv):
    X,Y,Z=[(p+q)/2 for p,q in zip(a,b)]; s=S(X); w=b[0]-a[0]; cor=('F' if Y<0 else 'R')+s
    if 'carbon_Wing' in n:
        if 'carbon_roof' in m: return 'wing_flap'
        if abs(X)>.75: return 'wing_end_'+s
        if w>1: return 'wing_main'
        return 'wing_neck_'+s
    if 'left_leg' in n: return 'wing_neck_L'
    if 'right_leg' in n: return 'wing_neck_R'
    if 'carbon_roof' in n: return 'roof'
    if 'carbon_hood' in n: return 'hood_vents' if ('plastic' in m or 'radiator' in m) else 'hood'
    if 'sideskirts' in n: return 'skirt_'+s
    if 'tailgate' in n: return 'thirdlight' if ('brakelight' in m or 'glass' in m) else 'englid'
    if 'bumper_R' in n:
        if 'glass' in m or 'red' in m or 'headlight' in m: return 'reflector_'+s
        if 'antichrome' in m or 'CSR2' in m: return 'lettering'
        if 'radiator' in m: return 'bumper_r_mesh'
        if 'plastic' in m: return 'diffuser' if b[2]<.33 else 'bumper_r_low'
        return 'bumper_r'
    if 'bumper_F' in n:
        if 'glass' in m or 'signal' in m: return 'drl_'+s
        if 'radiator' in m: return 'bumper_f_mesh'
        return 'bumper_f_low' if 'plastic' in m else 'bumper_f'
    if n.startswith('gt3rs_spoiler'): return 'ducktail'
    if 'gt3rs_fender' in n: return ('fender_' if 'carPaint' in m else 'fender_louvre_')+s
    if 'gt3rs_door_' in n: return ('doorseal_' if 'rubber' in m else 'door_')+s
    if n in('door_L_antichrome_end','door_R_antichrome_end'): return 'doorseal_'+s
    if n.startswith('mirror_'): return 'mirror_'+s
    if n.startswith('doorglass'): return 'doorglass_'+s
    if n.startswith('quarterglass'): return 'quarterglass_'+s
    if n=='windshield': return 'windscreen'
    if n=='backlight_tint': return 'rearwindow'
    if 'fascia' in n: return 'taillight'
    if n.startswith('headlightglass'): return 'lens_'+s
    if n.startswith('headlight_'): return 'headlamp_'+s
    if n=='seat_FL': return 'seat_L'
    if n=='seat_FR': return 'seat_R'
    if n in('body_chrome_end','body.005'): return 'windowtrim_'+s if w<.6 else 'windowtrim_L'
    if n=='body.002': return 'enginefans'
    if n=='dash_9000':
        if 'gauges' in m: return 'cluster'
        return 'console' if abs(X)<.2 and w<.5 and Y>-.3 else 'dash'
    if n in('dash_noclock','black_dash_accessories'): return 'dash'
    if n=='gauges_screen': return 'cluster'
    if n=='steer_3': return 'steering'
    if n=='signalstalk': return 'stalk'
    if n=='needle_tacho_9000': return 'needle'
    if n=='shifter_A': return 'selector'
    if n=='gaspedal': return 'gaspedal'
    if n=='brakepedal': return 'brakepedal'
    if n.startswith('doorpanel') and 'antichrome' in n: return 'doorpanel_'+s
    if 'chrome_wheels_20x9' in n: return ('lock_' if 'black' in m else 'rim_')+cor
    if n.startswith('Object_4'): return 'tyre_'+cor
    if 'brakedisc' in n:
        if 'brake.002' in m and 'caliper' not in m: return 'disc_'+cor
        if 'misc.002' in m and nv>100: return 'bell_'+cor
        return 'caliper_'+cor
    if n=='exhausttip_3_antichrome': return 'tip_'+s if nv>200 and w<.12 else 'tipframe'
    if n=='underbody_gt3rs': return 'underbody'
    if n=='body_gt3rs':
        if 'carPaint' in m: return 'shell_'+s if Z<.75 and nv>1000 else 'reardeck'
        if 'blackGlass' in m:
            if w>1.3: return 'windscreen'
            if Y>.9 and w>.8: return 'rearwindow'
            if Y>.5: return 'quarterglass_'+s
            return 'cowl'
        if Y<-1.2: return None
        if 'roof_alc' in m: return 'headliner' if w>.8 else 'visor_'+s
        if 'mirror' in m: return 'rearview'
        if 'ID12' in m: return 'mat_'+s
        if 'seatbelt' in m: return 'belt_'+s
        if Y>1.3: return 'baytrim'
        if Y<-.5 and w>1.2 and 'rubber' in m: return 'cowl'
        if 'plastic_mgl' in m: return 'rearview'
        if 'carpet' in m: return 'carpet'
        if Z>1.05 and abs(X)<.35: return 'roofconsole'
        return 'trim_'+s
    return None
P={}; drop=set()
for o in [q for q in bpy.data.objects if q.type=='MESH']:
    me=o.data; n=(o.parent.name if o.parent else o.name).replace('TwiXeR_992_',''); m=me.materials[0].name.replace('TwiXeR_992_','') if me.materials else ''
    p=list(range(len(me.vertices)))
    def f(a):
        while p[a]!=a: p[a]=p[p[a]]; a=p[a]
        return a
    d={}
    for v in me.vertices:
        k=tuple(round(c,4) for c in v.co)
        if k in d: p[f(v.index)]=f(d[k])
        else: d[k]=v.index
    for e in me.edges: p[f(e.vertices[0])]=f(e.vertices[1])
    W=o.matrix_world; g={}
    for v in me.vertices: g.setdefault(f(v.index),[]).append(W@v.co)
    lab={}
    for r,q in g.items():
        a=[min(c[i] for c in q) for i in range(3)]; b=[max(c[i] for c in q) for i in range(3)]; lab[r]=rule(n,m,a,b,len(q))
        if lab[r] is None: drop.add(n)
    N=W.to_3x3().inverted().transposed(); flip=W.determinant()<0
    uv=me.uv_layers.active; cn=me.corner_normals
    for poly in me.polygons:
        L=lab[f(poly.vertices[0])]
        if not L: continue
        P.setdefault(L,{}).setdefault(me.materials[poly.material_index] if me.materials else None,[]).append([(W@me.vertices[me.loops[i].vertex_index].co,(N@cn[i].vector).normalized(),uv.data[i].uv.copy() if uv else (0,0)) for i in (reversed(poly.loop_indices) if flip else poly.loop_indices)])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
# glTF export turns Blender (x,y,z) into (x,z,-y). Wanted car axes: front +x, up +y, right +z.
# source: left +X, back +Y, up Z  ->  car x=-Y+.0635, y=Z+.055, z=-X
def cv(c,t): return Vector((-c.y+(.0635 if t else 0), c.x, c.z+(.055 if t else 0)))
tot=0
for L,M in sorted(P.items()):
    vs=[];fs=[];ns=[];uvs=[];mi=[];idx={}
    mats=list(M)
    for k,mt in enumerate(mats):
        for poly in M[mt]:
            face=[]
            for c,no,t in poly:
                key=(k,tuple(round(q,5) for q in c),tuple(round(q,2) for q in no),tuple(round(q,4) for q in t))
                if key not in idx: idx[key]=len(vs); vs.append(cv(c,True))
                face.append(idx[key]); 
            if len(set(face))<3: continue
            fs.append(face); mi.append(k)
            for c,no,t in poly: ns.append(cv(no,False)); uvs.append(t)
    me=bpy.data.meshes.new(L); me.from_pydata(vs,[],fs); tot+=sum(len(q)-2 for q in fs)
    for mt in mats: me.materials.append(mt)
    me.polygons.foreach_set('material_index',mi); u=me.uv_layers.new(); u.data.foreach_set('uv',[q for t in uvs for q in t]); me.polygons.foreach_set('use_smooth',[True]*len(fs)); me.normals_split_custom_set(ns)
    ob=bpy.data.objects.new(L,me); bpy.context.collection.objects.link(ob)
    a=[min(v[i] for v in vs) for i in range(3)]; b=[max(v[i] for v in vs) for i in range(3)]
    print('PART',L,'x',round(a[0],2),round(b[0],2),'y',round(a[2],2),round(b[2],2),'z',round(-b[1],2),round(-a[1],2),'tri',sum(len(q)-2 for q in fs),[t.name.replace('TwiXeR_992_','')[:16] for t in mats][:6])
print('PART total',tot,len(P),'dropped',sorted(drop))
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_yup=True,export_apply=False,export_animations=False)
