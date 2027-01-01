import bpy, sys, os, math, glob
from importlib import import_module
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'renders'); os.makedirs(OUT, exist_ok=True)
M = next(n for n in sys.modules if n.endswith('.mpfb'))
svc = lambda mod, cls: getattr(import_module(f'{M}.services.{mod}'), cls)
Human = svc('humanservice', 'HumanService')
Target = svc('targetservice', 'TargetService')
DATA = svc('locationservice', 'LocationService').get_user_data()

def find(kind, name, ext='mhclo'):
    hits = glob.glob(os.path.join(DATA, kind, name, '*.' + ext))
    if not hits:
        raise SystemExit(f'falta {kind}/{name}: {os.listdir(os.path.join(DATA, kind))}')
    return hits[0]

def flat(name, color, rough=.6, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 90
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .25; bump.inputs['Distance'].default_value = .01
    nt.links.new(noise.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

import bmesh
from mathutils import Matrix

TORSO = ('pelvis', 'spine', 'clavicle', 'breast')
ARM = ('upperarm', 'lowerarm')
LEG = ('thigh', 'calf')
FOOT = ('foot', 'ball')

def body_copy(base, rig, offset):
    """Malha só do corpo (sem os auxiliares), já com o formato final, afastada da pele."""
    ob = base.copy(); ob.data = base.data.copy()
    bpy.context.collection.objects.link(ob)
    if ob.data.shape_keys:
        ob.shape_key_add(name='mix', from_mix=True)
        mix = [v.co.copy() for v in ob.data.shape_keys.key_blocks['mix'].data]
        ob.shape_key_clear()
        for v, co in zip(ob.data.vertices, mix): v.co = co
    body = ob.vertex_groups['body'].index
    names = {g.index: g.name for g in ob.vertex_groups if g.name in rig.data.bones}
    normals = [v.normal.copy() for v in ob.data.vertices]
    info = []
    for v in ob.data.vertices:
        w = [(g.weight, names[g.group]) for g in v.groups if g.group in names]
        info.append((any(g.group == body for g in v.groups), max(w)[1] if w else ''))
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
    for v in bm.verts: v.co += normals[v.index] * offset
    return ob, bm, info

def finish(ob, bm, mat, thick):
    bm.to_mesh(ob.data); bm.free()
    for mod in list(ob.modifiers):
        if mod.type != 'ARMATURE': ob.modifiers.remove(mod)
    ob.data.materials.clear(); ob.data.materials.append(mat)
    for p in ob.data.polygons: p.material_index = 0; p.use_smooth = True
    if thick:
        s = ob.modifiers.new('esp', 'SOLIDIFY'); s.thickness = thick; s.offset = 1
    ob.modifiers.new('suave', 'SUBSURF').render_levels = 2
    return ob

def piece(base, rig, name, parts, mat, offset, cuts=(), thick=.003):
    """Peça de roupa: escolhe os membros pelos ossos e corta com planos, para a borda ficar reta."""
    ob, bm, info = body_copy(base, rig, offset); ob.name = name
    ok = [inbody and bone.startswith(parts) for inbody, bone in info]
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not ok[v.index]], context='VERTS')
    for point, normal in cuts:   # remove o lado para onde a normal aponta
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=point, plane_no=normal, clear_outer=True)
    return finish(ob, bm, mat, thick)

def mesh_object(name, verts, faces, mat, rig, thick=.004):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    s = ob.modifiers.new('esp', 'SOLIDIFY'); s.thickness = thick; s.offset = 0
    ob.modifiers.new('suave', 'SUBSURF').render_levels = 2
    ob.parent = rig
    return ob

def boots(base, rig, mat, offset=.017):
    for side in (1, -1):
        ob, bm, info = body_copy(base, rig, offset)
        pts = [v.co.copy() for v in bm.verts if info[v.index][0] and info[v.index][1].startswith(FOOT) and v.co.x * side > 0]
        bm.free(); bpy.data.objects.remove(ob)
        low = min(p.z for p in pts)
        pts += [Vector((p.x, p.y, low - .004)) for p in pts]
        hb = bmesh.new()
        for p in pts: hb.verts.new(p)
        out = bmesh.ops.convex_hull(hb, input=list(hb.verts))
        bmesh.ops.delete(hb, geom=[g for g in out['geom_interior'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
        me = bpy.data.meshes.new('pe'); hb.to_mesh(me); hb.free()
        o = bpy.data.objects.new('pe', me); bpy.context.collection.objects.link(o); me.materials.append(mat); o.parent = rig
        r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .006; r.use_smooth_shade = True
        sm = o.modifiers.new('s', 'SMOOTH'); sm.iterations = 14; sm.factor = .6

import random
from mathutils.bvhtree import BVHTree

def face_targets(base, female):
    """Traços do rosto: olhos maiores, queixo mais fino, sobrancelha e boca mais definidas."""
    both = lambda n, w: [(f'{n.split("/")[0]}/{s}-{n.split("/")[1]}', w) for s in 'lr']
    wish = both('eyes/eye-scale-incr', .75 if female else .5) + both('eyes/eye-height2-incr', .45 if female else .25) + both('cheek/cheek-bones-incr', .35)
    if female:
        wish += both('eyes/eye-corner2-up', .35) + [('head/head-oval', .5), ('chin/chin-width-decr', .55), ('mouth/mouth-lowerlip-volume-incr', .5), ('mouth/mouth-upperlip-volume-incr', .4),
                 ('nose/nose-scale-horiz-decr', .4), ('eyebrows/eyebrows-angle-up', .25), ('mouth/mouth-angles-up', .25)]
    else:
        wish += [('head/head-rectangular', .25), ('chin/chin-prominent-incr', .3), ('chin/chin-bones-incr', .35), ('nose/nose-scale-horiz-decr', .3), ('eyebrows/eyebrows-angle-up', .2), ('mouth/mouth-angles-up', .15)]
    for name, weight in wish:
        path = Target.target_full_path(name.split('/')[1])
        if not path: print('sem alvo', name); continue
        Target.load_target(base, path, weight=weight, name=name.split('/')[1])

def recolor(ob, dark, light, lo=.02, hi=.45):
    """Troca a cor da textura mantendo os fios: o claro e escuro vira um degradê entre duas cores."""
    for m in ob.data.materials:
        nt = m.node_tree
        for n in [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED']:
            link = n.inputs['Base Color'].links
            if not link: continue
            bw = nt.nodes.new('ShaderNodeRGBToBW'); ramp = nt.nodes.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = lo, hi
            ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*dark, 1), (*light, 1)
            nt.links.new(link[0].from_socket, bw.inputs[0]); nt.links.new(bw.outputs[0], ramp.inputs[0]); nt.links.new(ramp.outputs[0], n.inputs['Base Color'])
            n.inputs['Roughness'].default_value = .42

def tint(ob, color, glow=0.0):
    """Multiplica a cor da textura; "glow" devolve um pouco de luz própria (olhos legíveis de longe)."""
    for m in ob.data.materials:
        nt = m.node_tree
        for n in [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED']:
            link = n.inputs['Base Color'].links
            if not link: continue
            mul = nt.nodes.new('ShaderNodeMixRGB'); mul.blend_type = 'MULTIPLY'; mul.inputs['Fac'].default_value = 1; mul.inputs['Color2'].default_value = (*color, 1)
            nt.links.new(link[0].from_socket, mul.inputs['Color1']); nt.links.new(mul.outputs['Color'], n.inputs['Base Color'])
            if glow:
                nt.links.new(mul.outputs['Color'], n.inputs['Emission Color']); n.inputs['Emission Strength'].default_value = glow; n.inputs['Roughness'].default_value = .12

def to_mesh(ob, name, mat, rig, bone_name=None):
    """Aplica os modificadores; com "bone_name", prende a peça inteira ao osso."""
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.transform(ob.matrix_world); bpy.data.objects.remove(ob)
    me.materials.clear(); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.parent = rig
    if bone_name:
        o.vertex_groups.new(name=bone_name).add(range(len(me.vertices)), 1.0, 'REPLACE')
        a = o.modifiers.new('osso', 'ARMATURE'); a.object = rig
    return o

def locks(rig, hairdo, head, female, mat):
    """Mechas que afinam na ponta, penteadas sobre a base de cabelo: quebram a silhueta de capacete."""
    rnd = random.Random(11)
    dg = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(o, dg) for o in hairdo]
    c = head + Vector((0, -.012, .075))
    def skin_at(az, el):                                   # 0 = frente, 90 = esquerda, 180 = nuca
        a, e = math.radians(az), math.radians(el)
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        far = [h[3] for h in (t.ray_cast(c + d * .4, -d) for t in trees) if h[0]]
        return c + d * (min(.16, .4 - min(far)) if far else .105)
    cu = bpy.data.curves.new('mechas', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1; cu.bevel_resolution = 2; cu.resolution_u = 5; cu.use_fill_caps = True
    def lock(az0, el0, az1, el1, hang=0, out=0, width=.0085, lift=.004, curl=0):
        pts = []
        for k in range(7):
            t = k / 6
            p = skin_at(az0 + (az1 - az0) * t, el0 + (el1 - el0) * t)
            pts.append(p + (p - c).normalized() * (lift * math.sin(math.pi * min(1, t * 1.15)) + .002))
        if hang:
            a = math.radians(az1); side = Vector((math.sin(a), -math.cos(a), 0)); last = pts[-1]
            for k in range(1, 7):
                t = k / 6; w = math.sin(t * 5 + az0) * .012 * curl
                pts.append(last + Vector((0, 0, -hang * t)) + side * (out * t * t + .006) + Vector((math.cos(a), math.sin(a), 0)) * w)
        elif out:
            d = (pts[-1] - pts[-2]).normalized(); n = (pts[-1] - c).normalized(); pts.append(pts[-1] + d * out + n * out * .55)
        sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.order_u = 4; sp.use_endpoint_u = True
        for k, p in enumerate(pts):
            t = k / (len(pts) - 1)
            sp.points[k].co = (*p, 1); sp.points[k].radius = width * (.35 + 1.1 * math.sin(math.pi * min(1, t * .8 + .12))) * (1 - t ** 3.2) + .0006
    j = lambda a, b: rnd.uniform(a, b)
    if female:
        for k in range(26):                                 # franja repartida, varrida para os lados
            s = 1 if k % 3 else -1; lock(j(-14, 2), j(58, 78), s * j(30, 74), j(6, 32), out=.02, width=j(.0035, .006), lift=j(.006, .012))
        for s in (-1, 1):                                   # mechas que emolduram o rosto
            for k in range(13): lock(s * 6, j(62, 78), s * (54 + k * 2.6), -12, hang=j(.10, .25), out=j(-.03, .0), width=j(.0035, .0065), lift=j(.004, .010), curl=1)
        for k in range(54):                                 # comprimento nas costas
            az = 90 + k * 3.4; lock(180 + (az - 180) * .5, j(55, 78), az, -14, hang=j(.18, .33), out=j(.01, .05), width=j(.004, .008), lift=j(.003, .009), curl=1)
        for k in range(34): az = j(60, 300); lock(az, 78, az + j(-16, 16), j(-4, 18), out=.018, width=j(.0035, .006), lift=.006)
    else:
        for k in range(20):                                 # topete desalinhado, jogado para um lado
            lock(j(-60, 70), j(66, 84), -58 + k * 6.2 + j(-5, 5), j(24, 36), out=j(.014, .03), width=j(.007, .011), lift=j(.012, .022))
        for k in range(34):
            az = 62 + k * 7; lock(az + j(-16, 16), j(60, 84), az, j(-6, 26), out=j(.016, .034), width=j(.007, .011), lift=j(.008, .016))
        for k in range(16):                                 # nuca mais comprida
            az = 112 + k * 9; lock(az, 34, az + j(-6, 6), -24, hang=j(.03, .075), out=j(.015, .035), width=j(.007, .010), lift=.006)
    o = bpy.data.objects.new('mechas', cu); bpy.context.collection.objects.link(o)
    return to_mesh(o, 'mechas', mat, rig, 'head')

def strand_mat(dark, light):
    m = bpy.data.materials.new('mecha'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .52
    geo = nt.nodes.new('ShaderNodeNewGeometry'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements; e[0].color = (*dark, 1); e[1].color = (*light, 1); e[1].position = .8
    nt.links.new(geo.outputs['Random Per Island'], ramp.inputs[0]); nt.links.new(ramp.outputs[0], b.inputs['Base Color'])
    return m

def mantle(base, rig, mat, trim, shoulder, neck, female):
    """Manto curto sobre os ombros: um pano solto em cima do corpo, sem borda serrilhada."""
    ob, bm, info = body_copy(base, rig, .014)
    ob.modifiers.clear(); bm.to_mesh(ob.data); bm.free(); bpy.context.view_layer.update()
    tree = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get()); bpy.data.objects.remove(ob)
    N, R = 72, 14; sx = abs(shoulder.x); verts, faces = [], []; drop = {}
    for j_ in range(R):
        t = j_ / (R - 1)
        for i in range(N):
            a = math.tau * i / N; c, s = math.cos(a), math.sin(a)
            edge = 1 - (.05 if female else .035) * math.sin(a * 9) * t
            x = c * (.060 + (sx * (1.24 if female else 1.28) - .060) * t) * edge; y = .006 + s * (.066 + (.178 - .066) * t) * edge
            hit = tree.ray_cast(Vector((x, y, neck + .03)), Vector((0, 0, -1)))
            z = hit[0].z + .016 if hit[0] else -9
            if j_:
                px, py, pz = verts[(j_ - 1) * N + i]; step = math.hypot(x - px, y - py)
                z = min(pz - step * .12, max(z, pz - step * 1.55 - .006 * t))
            else: z = neck + .022
            verts.append((x, y, z))
    for _ in range(3):                                      # alisa em volta, para o pano não copiar o relevo
        verts = [(x, y, z if k < N else (verts[k // N * N + (k - 1) % N][2] + 2 * z + verts[k // N * N + (k + 1) % N][2]) / 4) for k, (x, y, z) in enumerate(verts)]
    for j_ in range(R - 1):
        for i in range(N): a, b = j_ * N + i, j_ * N + (i + 1) % N; faces.append((a, b, b + N, a + N))
    made = [mesh_object('manto', verts, faces, mat, rig, .007)]
    lip = [(x * 1.012, (y - .006) * 1.012 + .006, z - .002) for x, y, z in verts[-2 * N:]]
    made.append(mesh_object('manto_barra', lip, [(i, (i + 1) % N, (i + 1) % N + N, i + N) for i in range(N)], trim, rig, .010))
    roll = []                                               # gola enrolada
    for k in range(8):
        b = math.tau * k / 8
        for i in range(N): a = math.tau * i / N; q = .013 * (1 + .25 * math.sin(a * 5)); roll.append((math.cos(a) * (.064 + q * math.cos(b)), .004 + math.sin(a) * (.070 + q * math.cos(b)), neck + .022 - .012 * math.sin(a) + q * math.sin(b)))
    made.append(mesh_object('manto_gola', roll, [(k * N + i, k * N + (i + 1) % N, ((k + 1) % 8) * N + (i + 1) % N, ((k + 1) % 8) * N + i) for k in range(8) for i in range(N)], mat, rig, .001))
    for o in made:
        gs, gl, gr = (o.vertex_groups.new(name=n) for n in ('spine_03', 'clavicle_l', 'clavicle_r'))
        for v in o.data.vertices:
            k = max(0, min(.75, (abs(v.co.x) - sx * .45) / (sx * .6)))
            gs.add([v.index], 1 - k, 'REPLACE'); (gl if v.co.x > 0 else gr).add([v.index], k, 'REPLACE')
        m = o.modifiers.new('osso', 'ARMATURE'); m.object = rig; o.modifiers.move(len(o.modifiers) - 1, 0)

def pauldron(rig, side, mat, trim, size):
    """Ombreira de três lâminas curvas, sobrepostas de cima para baixo."""
    b = rig.data.bones['upperarm_' + side]; o = b.head_local; d = (b.tail_local - o).normalized()
    sx = 1 if side == 'l' else -1
    up = Vector((sx * .75, 0, 1)); up = (up - d * up.dot(d)).normalized(); fw = d.cross(up)
    for k in range(3):
        N, R = 20, 7; verts, faces = [], []; s0 = -.068 + k * .046; L = .066; rad = size * (1 - k * .07)
        for j_ in range(R):
            t = j_ / (R - 1); flare = (math.sin(min(1, .30 + t * .8) * math.pi / 2) if k == 0 else .93 + .10 * t)
            for i in range(N + 1):
                a = math.radians(-98 + 196 * i / N); trimz = .012 * math.cos(a) * t
                verts.append(o + d * (s0 + L * t + trimz) + (up * math.cos(a) * 1.06 + fw * math.sin(a)) * rad * flare)
        for j_ in range(R - 1):
            for i in range(N): a = j_ * (N + 1) + i; faces.append((a, a + 1, a + N + 2, a + N + 1))
        plate = mesh_object('placa', verts, faces, mat, rig, .006)
        rim = [o + (v - o) * 1.004 + (v - o - d * (v - o).dot(d)).normalized() * .003 for v in verts[-2 * (N + 1):]]
        edge = mesh_object('placa_friso', rim, [(i, i + 1, i + N + 2, i + N + 1) for i in range(N)], trim, rig, .005)
        for q in (plate, edge):
            ga, gc = q.vertex_groups.new(name='upperarm_' + side), q.vertex_groups.new(name='clavicle_' + side); w = (.45, .7, .9)[k]
            ids = range(len(q.data.vertices)); ga.add(ids, w, 'REPLACE'); gc.add(ids, 1 - w, 'REPLACE')
            m = q.modifiers.new('osso', 'ARMATURE'); m.object = rig; q.modifiers.move(len(q.modifiers) - 1, 0)

def box(rig, name, center, size, mat, bone_name, bevel=.008):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector(center) + Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    return to_mesh(o, name, mat, rig, bone_name)

def build(female):
    macro = Target.get_default_macro_info_dict()
    macro.update(gender=0.0 if female else 1.0, age=.5, muscle=.52 if female else .74, weight=.40 if female else .46,
                 height=.58 if female else .64, proportions=1.0, cupsize=.5, firmness=.6)
    macro['race'] = {'asian': .15, 'caucasian': .75, 'african': .1}
    base = Human.create_human(macro_detail_dict=macro)
    face_targets(base, female)
    rig = Human.add_builtin_rig(base, 'game_engine')
    skin = find('skins', 'young_caucasian_female' if female else 'young_caucasian_male', 'mhmat')
    Human.set_character_skin(skin, base, skin_type='MAKESKIN')
    for kind, name, asset in (('eyes', 'high-poly', 'Eyes'), ('eyebrows', 'eyebrow001' if female else 'eyebrow009', 'Eyebrows'),
                              ('eyelashes', 'eyelashes02', 'Eyelashes'), ('hair', 'long01' if female else 'short04', 'Hair')):
        Human.add_mhclo_asset(find(kind, name), base, asset_type=asset, material_type='MAKESKIN')
    bpy.context.view_layer.update()
    teal = flat('tecido', (.018, .085, .085), .8)
    leather = flat('couro', (.10, .045, .018), .45)
    dark = flat('calca', (.030, .026, .034), .75)
    metal = flat('metal', (.42, .44, .48), .28, 1.0)
    gold = flat('ouro', (.62, .38, .11), .3, 1.0)
    wine = flat('manto', (.20, .020, .022) if female else (.022, .045, .15), .85)
    plate = flat('placa', (.15, .062, .024), .4) if female else metal
    cream = flat('linho', (.55, .48, .36), .85)

    bone = lambda n: rig.data.bones[n]
    zup = Vector((0, 0, 1))
    neck = bone('neck_01').head_local.z
    hip = bone('thigh_l').head_local.z
    knee = bone('calf_l').head_local.z
    ankle = bone('foot_l').head_local.z
    waist = hip + (neck - hip) * .26
    chest = hip + (neck - hip) * .52
    shoulder = bone('upperarm_l').head_local.copy()
    above = lambda z: (Vector((0, 0, z)), -zup)   # fica só o que está acima de z
    below = lambda z: (Vector((0, 0, z)), zup)    # fica só o que está abaixo de z
    def along(name, t, side):                     # corta o braço na fração t do osso
        a, c = bone(name + side).head_local, bone(name + side).tail_local
        return (a.lerp(c, t), (c - a).normalized())

    piece(base, rig, 'camisa', TORSO, cream, .004, [below(neck - .015), above(hip - .02)])
    piece(base, rig, 'calca', LEG + ('pelvis',), dark, .004, [below(waist), above(ankle + .05)])
    for side, sx in (('l', 1), ('r', -1)):
        half = (Vector((0, 0, 0)), Vector((-sx, 0, 0)))
        piece(base, rig, 'manga' + side, ('upperarm_' + side, 'lowerarm_' + side, 'clavicle_' + side), cream, .005, [half, along('lowerarm_', .96, side)])
        piece(base, rig, 'bracelete' + side, ('lowerarm_' + side,), leather, .011, [along('lowerarm_', .93, side), (along('lowerarm_', .28, side)[0], -along('lowerarm_', .28, side)[1])])
        pauldron(rig, side, plate, gold, .074 if female else .092)
    boot_top = ankle + (knee - ankle) * .92
    piece(base, rig, 'canos', ('calf', 'foot'), leather, .011, [below(boot_top), above(ankle - .005)], .005)
    piece(base, rig, 'dobra', ('calf',), leather, .019, [below(boot_top + .005), above(boot_top - .055)], .006)
    boots(base, rig, flat('bota', (.085, .038, .016), .8))
    piece(base, rig, 'tunica', TORSO, teal, .011, [below(neck - .06), above(hip)])
    # couraça rígida: contorno convexo do tronco em várias alturas, sem copiar o relevo do corpo
    ob, bm, info = body_copy(base, rig, .012)
    trunk = [v.co.copy() for v in bm.verts if info[v.index][0] and info[v.index][1].startswith(TORSO) and abs(v.co.x) < abs(shoulder.x) * .92]
    bm.free(); bpy.data.objects.remove(ob)
    z0, z1 = waist + .025, chest + (neck - chest) * .5
    N, R = 64, 12
    radii = []
    for j in range(R):
        z = z0 + (z1 - z0) * j / (R - 1)
        band = [p for p in trunk if abs(p.z - z) < .035]
        row = []
        cy = (max(p.y for p in band) + min(p.y for p in band)) / 2
        for i in range(N):
            a = math.tau * i / N
            c, sn = math.cos(a), math.sin(a)
            # raio do contorno de uma elipse ajustada ao apoio máximo em cada direção
            sup = max(p.x * c + (p.y - cy) * sn for p in band)
            row.append((c * sup, cy + sn * sup))
        radii.append((z, row))
    verts, faces = [], []
    for j, (z, row) in enumerate(radii):
        for i in range(N):
            near = [radii[k][1][(i + m) % N] for k in range(max(0, j - 1), min(R, j + 2)) for m in (-2, -1, 0, 1, 2)]
            verts.append((sum(q[0] for q in near) / len(near) * 1.045, sum(q[1] for q in near) / len(near) * 1.045 - .004, z))
    for j in range(R - 1):
        for i in range(N):
            a, b_ = j * N + i, j * N + (i + 1) % N
            faces.append((a, b_, b_ + N, a + N))
    mesh_object('couraca', verts, faces, leather if female else metal, rig, .008)
    for row_start, nm in ((0, 'friso_baixo'), ((R - 2) * N, 'friso_alto')):
        rim = [(x * 1.02, y * 1.02, z) for x, y, z in verts[row_start:row_start + N * 2]]
        mesh_object(nm, rim, [(i, (i + 1) % N, (i + 1) % N + N, i + N) for i in range(N)], gold, rig, .006)
    mantle(base, rig, wine, gold, shoulder, neck, female)
    piece(base, rig, 'cinto', TORSO + LEG, leather, .022, [below(waist + .03), above(waist - .02)], .006)
    piece(base, rig, 'fivela', TORSO, gold, .031, [below(waist + .032), above(waist - .022),
          (Vector((.028, 0, 0)), Vector((1, 0, 0))), (Vector((-.028, 0, 0)), Vector((-1, 0, 0))), (Vector((0, 0, 0)), Vector((0, 1, 0)))], .006)

    # saiote aberto na frente, medido no contorno da cintura e do quadril
    ob, bm, info = body_copy(base, rig, 0)
    ring = [v.co.copy() for v in bm.verts if info[v.index][0] and info[v.index][1].startswith(TORSO + ('thigh',)) and abs(v.co.z - hip) < .04]
    bm.free(); bpy.data.objects.remove(ob)
    cy = (max(p.y for p in ring) + min(p.y for p in ring)) / 2
    rx = max(abs(p.x) for p in ring) + .03
    ry = (max(p.y for p in ring) - min(p.y for p in ring)) / 2 + .03
    N, R = 48, 9
    verts, faces = [], []
    drop = waist - (knee + (hip - knee) * (.25 if female else .42))
    for j in range(R):
        t = j / (R - 1)
        for i in range(N + 1):
            ang = math.radians(-78 + (336 * i / N))       # 0 = lado direito; vão na frente (-90)
            fold = 1 + .05 * t * math.sin(i * 1.9)
            grow = (.86 + .14 * min(1, t * 3) + .22 * t) * fold
            verts.append((math.cos(ang) * rx * grow, cy + math.sin(ang) * ry * (grow + .06 * t), waist - .01 - drop * t))
    for j in range(R - 1):
        for i in range(N):
            a = j * (N + 1) + i
            faces.append((a, a + 1, a + N + 2, a + N + 1))
    mesh_object('saiote', verts, faces, teal, rig)
    mesh_object('barra', verts[-(N + 1) * 2:], [(i, i + 1, i + N + 2, i + N + 1) for i in range(N)], gold, rig, .009)

    # capa presa nos ombros
    back = max(v.co.y for v in base.data.vertices if abs(v.co.z - chest) < .05 and abs(v.co.x) < .08)
    N, R = 20, 16
    verts, faces = [], []
    bottom = ankle + (knee - ankle) * (.55 if female else .35)
    for j in range(R):
        t = j / (R - 1)
        half_w = abs(shoulder.x) * (.95 + .55 * t)
        for i in range(N + 1):
            u = i / N * 2 - 1
            y = back + .045 + .21 * t - .06 * (1 - min(1, t * 5)) - .05 * u * u + .022 * t * math.sin(u * 9)
            verts.append((u * half_w, y, neck - .035 - (neck - .035 - bottom) * t))
    for j in range(R - 1):
        for i in range(N):
            a = j * (N + 1) + i
            faces.append((a, a + 1, a + N + 2, a + N + 1))
    mesh_object('capa', verts, faces, flat('capa', (.16, .016, .014) if female else (.014, .03, .10), .85), rig)

    # bolsa, frasco e placas laterais do quadril
    side_x = max(abs(p.x) for p in ring)
    box(rig, 'bolsa', (side_x * .72, cy - .085, waist - .055), (.075, .045, .07), leather, 'pelvis')
    box(rig, 'bolsa_aba', (side_x * .72, cy - .109, waist - .036), (.079, .012, .038), plate, 'pelvis', .004)
    box(rig, 'bolsa_fecho', (side_x * .72, cy - .117, waist - .052), (.014, .008, .016), gold, 'pelvis', .003)

    # rosto e cabelo
    named = lambda *keys: [o for o in bpy.context.scene.objects if o.type == 'MESH' and any(k in o.name.lower() for k in keys)]
    tint(base, (1.0, .90, .83) if female else (1.0, .93, .87))
    for o in named('high-poly'):
        for n in o.data.materials[0].node_tree.nodes:
            if n.type == 'TEX_IMAGE': n.image = bpy.data.images.load(find('eyes', 'materials', 'png').replace(os.path.basename(find('eyes', 'materials', 'png')), 'green_eye.png' if female else 'lightblue_eye.png'))
        tint(o, (1.25, 1.25, 1.25), .35)
    tones = ((.11, .016, .005), (.40, .085, .020)) if female else ((.13, .125, .13), (.72, .70, .68))
    hairdo = named('long01', 'short04')
    for o in hairdo: recolor(o, *tones)
    for o in named('eyebrow0'): recolor(o, tuple(v * .5 for v in tones[0]), tuple(v * .45 for v in tones[1]))
    locks(rig, hairdo, bone('head').head_local, female, strand_mat(*tones))

    # o corpo escondido pela roupa sai da conta: nada de pele atravessando o tecido
    groups = {g.index: g.name for g in base.vertex_groups if g.name in rig.data.bones}
    hidden = base.vertex_groups.new(name='coberto')
    for v in base.data.vertices:
        w = [(g.weight, groups[g.group]) for g in v.groups if g.group in groups]
        if w and max(w)[1].startswith(LEG + FOOT + ('pelvis', 'spine_01', 'spine_02', 'upperarm')): hidden.add([v.index], 1, 'REPLACE')
    # braços: desce um pouco, pose de repouso
    for side, s in (('l', 1), ('r', -1)):
        pb = rig.pose.bones.get('upperarm_' + side)
        if not pb: continue
        bpy.context.view_layer.update()
        head = rig.matrix_world @ pb.head; tail = rig.matrix_world @ pb.tail
        d = (tail - head).normalized(); want = Vector((s * .22, .0, -.975)).normalized()
        q = d.rotation_difference(want)
        mw = rig.matrix_world @ pb.matrix
        from mathutils import Matrix
        T = Matrix.Translation(head)
        pb.matrix = rig.matrix_world.inverted() @ (T @ q.to_matrix().to_4x4() @ T.inverted() @ mw)
    bpy.context.view_layer.update()
    zs = [(base.matrix_world @ v.co).z for v in base.data.vertices if any(g.group == base.vertex_groups["body"].index for g in v.groups)]
    ev = base.evaluated_get(bpy.context.evaluated_depsgraph_get()); em = ev.to_mesh()
    body = base.vertex_groups["body"].index
    ids = [v.index for v in base.data.vertices if any(g.group == body for g in v.groups)]
    zs = [(ev.matrix_world @ em.vertices[i].co).z for i in ids] if len(em.vertices) == len(base.data.vertices) else [(ev.matrix_world @ v.co).z for v in em.vertices]
    ev.to_mesh_clear()
    m = base.modifiers.new('coberto', 'MASK'); m.vertex_group = 'coberto'; m.invert_vertex_group = True
    return rig, min(zs), max(zs) - min(zs)

def scene(lo, H):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (.45, .52, .6, 1); bg.inputs['Strength'].default_value = .55
    for name, energy, color, rot in (('chave', 3.2, (1, .92, .82), (52, 0, -35)), ('preenche', 1.0, (.75, .83, 1), (65, 0, 55)), ('contorno', 3.0, (1, .85, .65), (60, 0, 160))):
        l = bpy.data.lights.new(name, 'SUN'); l.energy = energy; l.color = color; l.angle = math.radians(8)
        o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.rotation_euler = [math.radians(a) for a in rot]
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    return sc, co

def shot(sc, cam, target, dist, elev, size, res, name):
    e = math.radians(elev)
    cam.location = target + Vector((0, -math.cos(e) * dist, math.sin(e) * dist))
    cam.rotation_euler = (math.radians(90) - e, 0, 0)
    cam.data.ortho_scale = size
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)

for female in (True, False):
    bpy.ops.wm.read_homefile(use_empty=True)
    rig, lo, H = build(female)
    sc, cam = scene(lo, H)
    g = 'f' if female else 'm'
    mid = Vector((0, 0, lo + H * .5))
    for name, turn in (('frente', 0), ('lado', 90), ('costas', 180)):
        rig.rotation_euler.z = math.radians(turn)
        shot(sc, cam, mid, 8, 8, H * 1.14, (520, 900), f'{g}_{name}')
    rig.rotation_euler.z = 0
    shot(sc, cam, Vector((0, 0, lo + H * .9)), 8, 3, H * .27, (520, 520), f'{g}_rosto')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, f'hero_{g}.blend'))
    print('PRONTO', g, 'altura', round(H, 3))
