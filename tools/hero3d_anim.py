"""Anima o personagem 3D (hero3d.py) e renderiza os quadros da folha do jogo.
Uso: blender -b --python hero3d_anim.py -- f|m PASTA_DE_SAIDA [animação] [direção] [passo]   (MPFB e itens básicos instalados)
Os três últimos são só para prévias rápidas: por exemplo, "run side 4" faz um quadro a cada quatro, só de lado.
"""
import bpy, sys, os, math, bmesh
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'hero3d.py'), encoding='utf-8-sig').read().split('for female in (True, False):')[0])

ARGS = sys.argv[sys.argv.index('--') + 1:]
FEMALE, DEST = ARGS[0] == 'f', ARGS[1]
CELL, FEET_Y, PX_M, ELEV = 208, 182, 84, 22
# calmo: espada nas costas. Combate: espada nas mãos
FRAMES = {'calm_idle': 16, 'calm_run': 32, 'sheathe': 8, 'emote': 16,
          'idle': 16, 'run': 32, 'attack1': 16, 'attack2': 16, 'attack3': 16, 'death': 12}
CYCLE_M = 1.86        # metros andados num ciclo (dois passos); casa com "stride" em js/vivid.js
DIRS = (('down', 0), ('downSide', 45), ('side', 90), ('upSide', 135), ('up', 180))
Z = Vector((0, 0, 1))

bpy.ops.wm.read_homefile(use_empty=True)
rig, lo, H = build(FEMALE)
col = bpy.context.scene.collection
objs = lambda prefix: [o for o in col.all_objects if o.name.startswith(prefix)]
bone = lambda n: rig.data.bones[n]
for pb in rig.pose.bones:
    pb.matrix_basis.identity()
bpy.context.view_layer.update()

def skin(ob, name):
    """Prende a peça inteira a um osso."""
    ob.vertex_groups.new(name=name).add(range(len(ob.data.vertices)), 1.0, 'REPLACE')
    m = ob.modifiers.new('osso', 'ARMATURE'); m.object = rig

# botas: aplica o remesh antes de prender ao pé, senão os grupos de vértices somem
for o in objs('pe'):
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(ev)
    o.modifiers.clear(); o.data = me
    skin(o, 'foot_l' if sum(v.co.x for v in me.vertices) > 0 else 'foot_r')
for name in ('couraca', 'friso_baixo', 'friso_alto'):
    for o in objs(name): skin(o, 'spine_03')

# espada: uma na mão (só no golpe) e outra nas costas (parado e correndo)
steel = flat('aco', (.72, .76, .84), .2, 1.0)
grip = flat('punho', (.05, .022, .012), .6)
brass = flat('latao', (.62, .38, .11), .3, 1.0)
sheath = flat('bainha', (.06, .022, .020) if FEMALE else (.020, .028, .07), .5)

def sword(name, origin, direction, bone_name):
    d = direction.normalized()
    side = d.orthogonal().normalized(); flat_ = d.cross(side)
    made = []
    def bar(a, b, w, t, mat, tip=1.0, diamond=False):
        vs = []
        ring = ((-1, 0), (0, -1), (1, 0), (0, 1)) if diamond else ((-1, -1), (1, -1), (1, 1), (-1, 1))
        for k, s in ((a, 1.0), (b, tip)):
            for sx, sy in ring:
                vs.append(origin + d * k + side * sx * w * s + flat_ * sy * t * (s if diamond else 1))
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        me = bpy.data.meshes.new(name); me.from_pydata(vs, [], faces); me.materials.append(mat)
        o = bpy.data.objects.new(name, me); col.objects.link(o); o.parent = rig
        skin(o, bone_name); made.append(o)
    if name == 'bainha':
        bar(.10, .74, .042, .020, sheath, .8); bar(.10, .15, .046, .024, brass); bar(.40, .43, .041, .023, brass); bar(.70, .79, .037, .022, brass, .35)
        return made
    bar(-.17, .07, .015, .015, grip)
    for k in range(4): bar(-.15 + k * .055, -.137 + k * .055, .018, .018, brass)
    bar(-.215, -.17, .026, .024, brass, .7)
    bar(.07, .10, .115, .020, brass, .9); bar(.055, .115, .026, .026, brass)
    bar(.10, .68, .036, .010, steel, .82, True)
    bar(.68, .80, .0295, .0082, steel, .04, True)
    return made

hand = bone('hand_r')
forearm = (bone('lowerarm_r').tail_local - bone('lowerarm_r').head_local).normalized()
palm = hand.head_local.lerp(hand.tail_local, .8)
BLADE = (forearm * .55 + Vector((0, -1, .1))).normalized()
held = sword('espada_mao', palm, BLADE, 'hand_r')
chest_z = bone('neck_01').head_local.z
back_y = max(v.co.y for v in objs('capa')[0].data.vertices if v.co.z > chest_z - .3)
BACK = Vector((-.17, back_y + .03, chest_z + .03)), Vector((.42, .03, -.9))
sheathed = sword('espada_costas', *BACK, 'spine_03')
sword('bainha', *BACK, 'spine_03')

CLOTH = {n: [v.co.copy() for v in objs(n)[0].data.vertices] for n in ('saiote', 'barra', 'capa')}
HIP = bone('thigh_l').head_local.copy()

def turn_bone(name, axis, angle):
    """Gira o osso em torno da própria base, em eixos da armadura."""
    pb = rig.pose.bones[name]
    bpy.context.view_layer.update()
    T = Matrix.Translation(pb.head.copy())
    pb.matrix = T @ Matrix.Rotation(math.radians(angle), 4, axis) @ T.inverted() @ pb.matrix

def aim(name, want):
    pb = rig.pose.bones[name]
    bpy.context.view_layer.update()
    q = (pb.tail - pb.head).normalized().rotation_difference(Vector(want).normalized())
    T = Matrix.Translation(pb.head.copy())
    pb.matrix = T @ q.to_matrix().to_4x4() @ T.inverted() @ pb.matrix

def mix(keys, t):
    for (t0, a), (t1, b) in zip(keys, keys[1:]):
        if t <= t1:
            k = max(0, min(1, (t - t0) / (t1 - t0))); k = k * k * (3 - 2 * k)
            return Vector(a).lerp(Vector(b), k)
    return Vector(keys[-1][1])

def loop(keys, t):
    """Curva suave e periódica (Hermite) por pontos [fase, valores...]; t de 0 a 1."""
    n = len(keys); t %= 1.0
    i = max(k for k in range(n) if keys[k][0] <= t)
    at = lambda k: (keys[k % n][0] + k // n, keys[k % n][1:])
    (ta, a), (t0, p), (t1, q), (tb, b) = at(i - 1), at(i), at(i + 1), at(i + 2)
    d = t1 - t0; u = (t - t0) / d
    h = (2*u**3 - 3*u**2 + 1, (u**3 - 2*u**2 + u) * d, -2*u**3 + 3*u**2, (u**3 - u**2) * d)
    return [h[0]*p[k] + h[1]*(q[k]-a[k])/(t1-ta) + h[2]*q[k] + h[3]*(b[k]-p[k])/(tb-t0) for k in range(len(p))]

# caminho do tornozelo num ciclo: [fase, à frente do quadril (m), altura extra (m), inclinação do pé (graus, + = ponta para baixo)]
# 0 a .36 = pé no chão, recuando na velocidade do corpo (não patina); depois sai pela ponta, recolhe e avança
STANCE = .36
_x = .26
GAIT = [(0, _x, 0, -12), (.06, _x - .06*CYCLE_M, 0, 0), (.14, _x - .14*CYCLE_M, 0, 0), (.22, _x - .22*CYCLE_M, .004, 4),
        (.30, _x - .30*CYCLE_M, .035, 22), (.37, _x - .36*CYCLE_M, .11, 46), (.47, -.43, .27, 68), (.58, -.26, .35, 60),
        (.69, .05, .30, 32), (.80, .30, .20, 4), (.90, .37, .085, -14)]

def leg(s, sx, t, at=None):
    """Pernas por cinemática inversa: o pé segue o caminho e o joelho dobra o que for preciso."""
    fwd, up, pitch = at[:3] if at else loop(GAIT, t)
    wide, yaw = at[3:] if at else (.055, 0)             # afastamento lateral e ponta do pé para fora
    bpy.context.view_layer.update()
    pb = rig.pose.bones
    hip = pb['thigh_' + s].head.copy()
    L1, L2 = bone('thigh_' + s).length, bone('calf_' + s).length
    rest = bone('foot_' + s).head_local
    ankle = Vector((sx * wide, HIP.y - fwd, rest.z + up))
    d = ankle - hip; dist = min(d.length, (L1 + L2) * .995); u = d.normalized()
    want = Vector((sx * (.10 + math.sin(math.radians(yaw))), -1, 0)); pole = (want - u * want.dot(u)).normalized()
    c = (L1*L1 + dist*dist - L2*L2) / (2 * L1 * dist)
    thigh = u * c + pole * math.sqrt(max(0, 1 - c*c))
    aim('thigh_' + s, thigh); aim('calf_' + s, hip + u * dist - (hip + thigh * L1))
    bpy.context.view_layer.update()
    f = pb['foot_' + s]
    f.matrix = Matrix.Translation(f.head.copy()) @ Matrix.Rotation(math.radians(sx * yaw), 4, 'Z') @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ bone('foot_' + s).matrix_local.to_3x3().to_4x4()
    return math.degrees(math.atan2(thigh.y, -thigh.z))

def spline(keys, u):
    """Curva suave (Hermite) que passa por todos os pontos [tempo, valores...] sem parar em cada um."""
    k = max(i for i in range(len(keys) - 1) if keys[i][0] <= u or i == 0)
    p, q = keys[k], keys[k + 1]; a, b = keys[max(0, k - 1)], keys[min(len(keys) - 1, k + 2)]
    d = q[0] - p[0]; x = max(0, min(1, (u - p[0]) / d)); out = []
    for n in range(1, len(p)):
        m0 = (q[n] - a[n]) / (q[0] - a[0]) if k else 0
        m1 = (b[n] - p[n]) / (b[0] - p[0]) if k + 2 < len(keys) else 0
        out.append((2*x**3 - 3*x**2 + 1) * p[n] + (x**3 - 2*x**2 + x) * d * m0 + (-2*x**3 + 3*x**2) * q[n] + (x**3 - x**2) * d * m1)
    return out

def chest_frame(yaw):
    """Origem entre os ombros; x para a esquerda do corpo, -y para a frente, girando com o peito."""
    bpy.context.view_layer.update()
    pb = rig.pose.bones
    return Matrix.Translation((pb['upperarm_l'].head + pb['upperarm_r'].head) / 2) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')

def reach(s, target, pole):
    """Braço por cinemática inversa: leva o punho ao alvo, com o cotovelo para o lado de "pole"."""
    bpy.context.view_layer.update()
    pb = rig.pose.bones; o = pb['upperarm_' + s].head.copy(); L1, L2 = bone('upperarm_' + s).length, bone('lowerarm_' + s).length
    d = target - o; dist = max(.12, min(d.length, (L1 + L2) * .99)); u = d.normalized()
    p = (pole - u * pole.dot(u)).normalized(); c = max(-1, min(1, (L1*L1 + dist*dist - L2*L2) / (2 * L1 * dist)))
    up = u * c + p * math.sqrt(1 - c * c)
    aim('upperarm_' + s, up); aim('lowerarm_' + s, o + u * dist - (o + up * L1))

def palm_of(s):
    pb = rig.pose.bones['hand_' + s]; return pb.head.lerp(pb.tail, .8)

def hold(frame, at, blade, both=True):
    """Segura a espada: palma direita em "at" e lâmina na direção "blade" (no peito); a esquerda fecha no punho da espada."""
    want = frame @ Vector(at); d = (frame.to_3x3() @ Vector(blade)).normalized(); wrist = want.copy()
    turn = frame.to_3x3()
    for _ in range(3):
        reach('r', wrist, turn @ Vector((-.7, .35, -1)))
        bpy.context.view_layer.update()
        pb = rig.pose.bones['hand_r']
        now = (pb.matrix.to_3x3() @ hand.matrix_local.to_3x3().inverted() @ BLADE).normalized()
        T = Matrix.Translation(pb.head.copy()); pb.matrix = T @ now.rotation_difference(d).to_matrix().to_4x4() @ T.inverted() @ pb.matrix
        bpy.context.view_layer.update()
        wrist = wrist + (want - palm_of('r'))
    if both:
        grab = palm_of('r') - d * .105; w = grab.copy()
        for _ in range(3):
            reach('l', w, turn @ Vector((.7, .25, -1))); bpy.context.view_layer.update(); w = w + (grab - palm_of('l'))

def curl(s, amount):
    """Fecha os dedos em direção à palma: 0 = mão aberta, 1 = punho."""
    bpy.context.view_layer.update(); pb = rig.pose.bones
    across = (pb['index_01_' + s].head - pb['pinky_01_' + s].head).normalized()
    along_ = (pb['middle_01_' + s].tail - pb['middle_01_' + s].head).normalized()
    inner = pb['thumb_03_' + s].tail - pb['index_01_' + s].head; n = along_.cross(across)
    if n.dot(inner) < 0: n = -n
    axis = along_.cross(n).normalized()
    for f in ('index', 'middle', 'ring', 'pinky'):
        for k, a in (('01', 62), ('02', 78), ('03', 55)): turn_bone(f'{f}_{k}_{s}', axis, a * amount)
    for k, a in (('02', 30), ('03', 35)): turn_bone(f'thumb_{k}_{s}', axis, a * amount)

HAIR = {}
def hair(t, amount):
    """Cabelo comprido balança abaixo do queixo, com atraso em relação ao passo."""
    for o in col.all_objects:
        if o.type != 'MESH' or not any(k in o.name.lower() for k in ('long01', 'mechas')): continue
        if o.name not in HAIR:
            if o.data.shape_keys: o.shape_key_clear()
            HAIR[o.name] = [v.co.copy() for v in o.data.vertices]
        rest = HAIR[o.name]; top = bone('head').head_local.z + .06; low = min(min(p.z for p in rest), top - .22)
        for v, p in zip(o.data.vertices, rest):
            k = max(0, min(1, (top - p.z) / max(.05, top - low))) ** 1.5 * amount
            v.co = p + Vector((.035 * k * math.sin(math.tau * t - 1.2 - k), k * (.10 + .025 * math.sin(2 * math.tau * t - 1.4 - 2*k)), k * .03 * math.cos(2 * math.tau * t - 1.5)))
        o.data.update()

def cloth(swing_l, swing_r, lift, lying=0):
    """Saiote acompanha as coxas e a capa levanta atrás conforme a velocidade."""
    bpy.context.view_layer.update()
    moved = lambda n: rig.pose.bones[n].matrix @ bone(n).matrix_local.inverted()
    hips, back = moved('pelvis'), moved('spine_03')      # o pano acompanha quadril e costas quando o corpo inclina
    for name in ('saiote', 'barra'):
        o = objs(name)[0]
        for v, rest in zip(o.data.vertices, CLOTH[name]):
            depth = max(0, min(1, (HIP.z + .08 - rest.z) / .42))
            left = max(0, min(1, .5 + rest.x / .16))
            a = math.radians(swing_l * left + swing_r * (1 - left)) * .85 * depth
            rel = rest - Vector((0, 0, HIP.z))
            v.co = hips @ Vector((rest.x, rel.y * math.cos(a) - rel.z * math.sin(a), HIP.z + rel.y * math.sin(a) + rel.z * math.cos(a)))
        o.data.update()
    o = objs('capa')[0]
    top, bottom = max(p.z for p in CLOTH['capa']), min(p.z for p in CLOTH['capa'])
    pin = Vector((0, max(p.y for p in CLOTH['capa'] if p.z > top - .05), top)); hang = back @ pin
    yaw = Matrix.Rotation(back.to_euler('ZXY').z, 3, 'Z')
    for v, rest in zip(o.data.vertices, CLOTH['capa']):
        t = (top - rest.z) / (top - bottom)
        # onda que desce dos ombros para a barra, com dobras e um balanço lateral mais lento
        go = min(1, lift[0] * 6)
        wave = math.sin(lift[1] - t * 4.2 + rest.x * 3)
        fold = math.sin(rest.x * 34 + t * 2) * .012 * t
        side = math.sin(lift[1] / 2 - t * 2.4) * .05 * t * go
        v.co = rest + Vector((side + rest.x * .5 * t * lying, fold + (t ** 1.3) * (lift[0] + .06 * wave * go) - .20 * t * lying, (t ** 2) * (lift[0] * .45 + .02 * wave * go)))
        v.co = (back @ v.co).lerp(hang + yaw @ (v.co - pin), min(1, t * 2.2))
    o.data.update()

GUARD = (-.05, -.33, -.27, .10, -.62, .78)      # palma (x, y, z) e lâmina (x, y, z), em relação ao peito
# golpes: [tempo, palma, lâmina, giro do peito, inclinação, avanço do pé da frente, altura do quadril]. Corte entre .40 e .67
STRIKES = {
    'attack1': [(0, *GUARD, -14, 4, 0, -.05), (.30, -.30, -.02, .06, -.45, .70, .50, -44, -4, -.03, -.03), (.41, -.22, -.28, .10, -.78, -.45, .42, -14, 6, .10, -.06),
                (.50, -.02, -.42, -.10, -.22, -.97, -.05, 12, 14, .18, -.09), (.60, .16, -.33, -.28, .68, -.62, -.38, 32, 17, .20, -.10), (.70, .24, -.16, -.35, .85, .10, -.5, 38, 15, .18, -.09), (1, *GUARD, -14, 4, 0, -.05)],
    'attack2': [(0, *GUARD, -14, 4, 0, -.05), (.30, .22, -.12, -.12, .62, .76, .12, 44, 5, .02, -.06), (.41, .12, -.34, -.09, .92, -.38, .05, 20, 8, .12, -.08),
                (.50, -.08, -.44, -.05, .05, -1, .08, -4, 10, .18, -.09), (.60, -.28, -.32, .0, -.86, -.45, .2, -28, 8, .18, -.08), (.70, -.37, -.12, .05, -.82, .45, .32, -40, 4, .14, -.06), (1, *GUARD, -14, 4, 0, -.05)],
    'attack3': [(0, *GUARD, -14, 4, 0, -.05), (.20, -.08, -.20, .12, -.05, .05, 1, -14, -4, -.04, -.03), (.33, -.03, -.03, .27, .02, .85, .40, -6, -13, -.06, .0), (.42, .0, -.24, .22, .0, -.50, .80, 0, 4, .12, -.05),
                (.50, .0, -.43, -.02, .0, -1, .06, 4, 20, .24, -.11), (.58, .0, -.35, -.34, .0, -.86, -.5, 6, 31, .28, -.17), (.76, .0, -.34, -.35, .0, -.87, -.48, 4, 29, .27, -.16), (1, *GUARD, -14, 4, 0, -.05)]}
SHEATHE = [(0, -.14, -.34, -.24, .0, -.55, .83), (.25, -.32, -.20, .10, -.2, .05, 1), (.50, -.25, -.02, .30, .25, .55, .30), (.70, -.20, .03, .20, .42, .10, -.9), (1, -.26, -.05, -.40, .42, .10, -.9)]

def torso(yaw, lean, side=0):
    """Distribui giro e inclinação pela coluna; a cabeça continua olhando para a frente."""
    turn_bone('pelvis', 'Z', yaw * .3)
    for n, k in (('spine_01', .2), ('spine_02', .25), ('spine_03', .25)):
        turn_bone(n, 'Z', yaw * k); turn_bone(n, 'X', lean * .33); turn_bone(n, 'Y', side * .33)
    turn_bone('head', 'Z', -yaw * .85); turn_bone('head', 'X', -lean * .6)

def stance(step, drop, sway=0):
    """Base de combate: pé esquerdo à frente, direito atrás e virado para fora."""
    bpy.context.view_layer.update(); pb = rig.pose.bones['pelvis']
    pb.matrix = Matrix.Translation(Vector((sway, -.04 - step * .55, drop))) @ pb.matrix
    return leg('l', 1, 0, (.20 + step, 0, 0, .11, 8)), leg('r', -1, 0, (-.20, .0 + max(0, step) * .12, max(0, step) * 70, .13, 38))

def pose(anim, i):
    t = i / FRAMES[anim]; u = i / (FRAMES[anim] - 1)
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()
    rig.location = (0, 0, 0); rig.rotation_euler.x = 0
    armed = not anim.startswith('calm') and anim != 'emote' and not (anim == 'sheathe' and u > .72)
    for o in held: o.hide_render = not armed
    for o in sheathed: o.hide_render = armed
    swing = {'l': 0.0, 'r': 0.0}; w = math.tau * t
    if anim == 'calm_idle':
        # à vontade: peso numa perna, mão esquerda no cinto, olhar que passeia devagar
        breath, late = math.sin(w), math.sin(w - .8)
        pb = rig.pose.bones['pelvis']; pb.matrix = Matrix.Translation(Vector((-.030 - .004 * late, 0, -.012))) @ pb.matrix
        turn_bone('pelvis', 'Y', -4)
        turn_bone('spine_01', 'Y', 3); turn_bone('spine_02', 'X', 1.5 * breath - 1); turn_bone('spine_03', 'Y', 2.5 + .6 * late); turn_bone('spine_03', 'X', 1.0 * breath)
        turn_bone('head', 'Z', 7 * late + 3); turn_bone('head', 'X', -1.2 * breath + 1)
        swing['l'] = leg('l', 1, 0, (.07, 0, 0, .12, 20)); swing['r'] = leg('r', -1, 0, (-.02, 0, 0, .085, 12))
        aim('upperarm_r', (-.22 - .01 * breath, .05, -.97)); aim('lowerarm_r', (-.10, -.20 - .03 * late, -.97))
        F = chest_frame(0); reach('l', F @ Vector((.235, -.085, -.40 + .006 * breath)), Vector((1, .55, -.1)))
        curl('r', .35); curl('l', .55)
        cloth(swing['l'] * .5, swing['r'] * .5, (.03 + .012 * late, w))
    elif anim == 'emote':
        # saudação: mão direita ao coração e uma reverência curta
        k = math.sin(math.pi * u) ** .55; bow = spline([(0, 0), (.30, 3), (.52, 17), (.66, 17), (1, 0)], u)[0]
        torso(0, bow); turn_bone('head', 'X', bow * .9)
        swing['l'] = leg('l', 1, 0, (.05, 0, 0, .10, 16)); swing['r'] = leg('r', -1, 0, (-.03, 0, 0, .09, 14))
        F = chest_frame(0); rest = F @ Vector((-.27, -.06, -.47)); heart = F @ Vector((.05, -.205, -.13)) 
        reach('r', rest.lerp(heart, k), Vector((-1, .1, -.5)))
        aim('upperarm_l', (.24, .08, -.96)); aim('lowerarm_l', (.12, -.12, -.97)); curl('r', .3); curl('l', .35)
        cloth(0, 0, (.03 + bow * .007, w))
    elif anim == 'idle':
        # guarda: joelhos flexionados, espada à frente nas duas mãos, balanço de quem está pronto
        b, late = math.sin(w), math.sin(w - .7)
        swing['l'], swing['r'] = stance(0, -.055 - .010 * b, .008 * late)
        torso(-14 + 1.5 * late, 5 + 1.2 * b)
        x, y, z, bx, by, bz = GUARD
        hold(chest_frame(-14), (x, y, z + .010 * late), (bx + .03 * late, by, bz + .03 * b))
        curl('r', 1); curl('l', .95)
        cloth(swing['l'] * .7, swing['r'] * .7, (.05 + .015 * late, w))
    elif anim in STRIKES:
        x, y, z, bx, by, bz, yaw, lean, step, drop = spline(STRIKES[anim], u)
        swing['l'], swing['r'] = stance(step, drop); torso(yaw, lean)
        hold(chest_frame(yaw), (x, y, z), (bx, by, bz)); curl('r', 1); curl('l', .95)
        cloth(swing['l'] * .8, swing['r'] * .8, (.06 + abs(step) * .7 + abs(yaw) * .002, 5 + u * 7))
    elif anim == 'sheathe':
        k = 1 - u; swing['l'], swing['r'] = stance(-.10 * u, -.05 * k); torso(-14 * k - 10 * math.sin(math.pi * u), 3 * k)
        x, y, z, bx, by, bz = spline(SHEATHE, u)
        hold(chest_frame(-14 * k - 10 * math.sin(math.pi * u)), (x, y, z), (bx, by, bz), False)
        aim('upperarm_l', (.26, -.12, -.95)); aim('lowerarm_l', (.05, -.35, -.93)); curl('r', 1 - .6 * max(0, u - .75) * 4); curl('l', .35)
        cloth(swing['l'] * .6, swing['r'] * .6, (.04, w))
    elif anim == 'death':
        # joelhos cedem, o corpo tomba de costas e assenta; gira em torno do quadril para caber no quadro
        fall, knee_, thigh_, arms, slide, rise = spline([(0, 0, 14, -10, 0, 0, 0), (.28, 14, 58, -34, .35, .10, -.16), (.62, 68, 46, -38, .9, .62, .02), (.80, 88, 20, -16, 1, .80, .115), (.90, 85, 24, -20, .95, .80, .125), (1, 88, 20, -16, 1, .80, .115)], u)
        torso(-10 * (1 - u), -6 * math.sin(math.pi * u)); turn_bone('head', 'Z', 24 * u); turn_bone('head', 'X', -8 * math.sin(math.pi * u))
        for s, sx, k in (('l', 1, 1), ('r', -1, .55)):
            turn_bone('thigh_' + s, 'X', thigh_ * k); turn_bone('thigh_' + s, 'Y', -sx * 7 * u); turn_bone('calf_' + s, 'X', knee_ * k); swing[s] = thigh_ * k
            aim('upperarm_' + s, (sx * (.3 + .6 * arms), -.25 * (1 - u), -.95 + .55 * arms)); aim('lowerarm_' + s, (sx * (.2 + .55 * arms), -.30 * (1 - u), -.9 + .3 * arms))
        curl('r', .9); curl('l', .4)
        cloth(swing['l'] * .5, swing['r'] * .5, (.12 * math.sin(math.pi * u), u * 5), u)
        hair(t, .1); bpy.context.view_layer.update()
        rig.rotation_euler.x = math.radians(-fall)
        rig.location = (0, -slide, rise)               # antes do giro da direção; ver o laço de quadros
        return
    else:
        # corrida leve. Fase 0 = pé esquerdo toca o chão; .5 = pé direito
        drop = -.038 - .022 * math.cos(2 * w - 2 * math.tau * STANCE * .62)   # desce ao receber o peso, sobe no impulso
        side = .022 * math.sin(w + .35)                                       # o peso passa para a perna de apoio
        bpy.context.view_layer.update()
        pb = rig.pose.bones['pelvis']
        pb.matrix = Matrix.Translation(Vector((side, 0, drop))) @ pb.matrix
        turn_bone('pelvis', 'X', 5 + 1.5 * math.sin(2 * w))
        turn_bone('pelvis', 'Z', -9 * math.cos(w - .1))                       # quadril avança com a perna da frente
        turn_bone('pelvis', 'Y', 4.5 * math.sin(w + .5))
        # a torção sobe pela coluna com atraso: quadril, cintura, peito, ombros
        for n, twist, roll, late in (('spine_01', 5, -2, .15), ('spine_02', 7, -2.5, .3), ('spine_03', 8, -2, .45)):
            turn_bone(n, 'Z', twist * math.cos(w - late))
            turn_bone(n, 'Y', roll * math.sin(w + .5 - late))
            turn_bone(n, 'X', 2 + 1.3 * math.sin(2 * w - late * 2))
        turn_bone('neck_01', 'X', -3 - 1.5 * math.sin(2 * w - 1.1))
        turn_bone('head', 'X', -4 - 1.5 * math.sin(2 * w - 1.4))
        turn_bone('head', 'Z', -9 * math.cos(w - .35))                        # o rosto continua apontado para a frente
        turn_bone('head', 'Y', 2 * math.sin(w - .2))
        for s, sx, ph in (('l', 1, 0), ('r', -1, .5)):
            swing[s] = leg(s, sx, t + ph)
            k = math.cos(w + math.tau * ph - .25)                             # braço oposto à perna
            a = math.radians(8 + 34 * k)                                      # + = para trás
            lag = math.cos(w + math.tau * ph - .75)                           # antebraço e mão chegam depois
            b = a - math.radians(74 - 20 * lag)
            turn_bone('clavicle_' + s, 'Z', 5 * k * sx)
            aim('upperarm_' + s, (sx * (.24 + .05 * k), math.sin(a), -math.cos(a)))
            aim('lowerarm_' + s, (sx * (-.16 + .20 * lag), math.sin(b), -math.cos(b)))
            if armed and s == 'r': continue
            turn_bone('hand_' + s, 'X', 10 * lag); curl(s, .5)
        if armed:
            # espada baixa, apontada para trás, acompanhando o passo
            k = math.cos(w - .6)
            hold(chest_frame(20 * math.cos(w - .3)), (-.27 - .02 * k, .05 - .05 * k, -.33 + .015 * math.sin(2 * w)), (-.30, .90, -.20 + .06 * math.sin(2 * w - .5)), False); curl('r', 1)
        cloth(swing['l'], swing['r'], (.25 + .03 * math.sin(2 * w - 1), 2 * w))
    bpy.context.view_layer.update()
    turn_bone('head', 'X', -6)                     # câmera do alto: rosto um pouco erguido
    hair(t, 1 if anim.endswith('run') else .12 if 'idle' in anim else .35)

sc, cam = scene(lo, H)
sc.cycles.samples = 40
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL'):           # placa de vídeo, se houver; senão, processador
    try: prefs.compute_device_type = kind
    except TypeError: continue
    prefs.get_devices(); cards = [d for d in prefs.devices if d.type == kind]
    if cards:
        for d in prefs.devices: d.use = d.type == kind
        sc.cycles.device = 'GPU'; break
sc.render.use_persistent_data = True
e = math.radians(ELEV)
target = Vector((0, 0, lo + (FEET_Y - CELL / 2) / PX_M / math.cos(e)))
cam.location = target + Vector((0, -math.cos(e) * 8, math.sin(e) * 8))
cam.rotation_euler = (math.radians(90) - e, 0, 0)
cam.data.ortho_scale = CELL / PX_M
sc.render.resolution_x = sc.render.resolution_y = CELL
os.makedirs(DEST, exist_ok=True)
ONLY = ARGS[2] if len(ARGS) > 2 else None
ONE_DIR = ARGS[3] if len(ARGS) > 3 else None
STEP = int(ARGS[4]) if len(ARGS) > 4 else 1
for anim, n in FRAMES.items():
    if ONLY and anim not in ONLY.split(','): continue
    for i in range(0, n, STEP):
        pose(anim, i); place = tuple(rig.location)
        for dname, turn in DIRS:
            if ONE_DIR and dname != ONE_DIR: continue
            a = math.radians(turn); rig.rotation_euler.z = a
            x, y, z = place; rig.location = (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)
            sc.render.filepath = os.path.join(DEST, f'{anim}_{dname}_{i:02d}.png')
            bpy.ops.render.render(write_still=True)
        rig.rotation_euler.z = 0
    print('PRONTO', anim)
