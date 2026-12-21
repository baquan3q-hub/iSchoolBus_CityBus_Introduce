# City SchoolBus street kit: low-poly people, vehicles, trees, street furniture and facade bits for the web scene.
# Flat colours, no text, no logos. One mesh per asset, every asset at the origin, 1 unit = 1 m.
#
#   blender -b --factory-startup --python-exit-code 1 -P build_street_kit.py -- --out <street.glb> [--preview <png>]
#
# Vertex colour (COLOR_0, RGBA, linear):
#   rgb   the flat colour
#   alpha code / 15, code = part * 2 + tint
#         tint 1: multiply by the instance colour in the web (shirt, car paint, foliage shade)
#         part 0 static, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 lamp (warm white glow), 6 tail / red lamp
# Facing (glTF / three.js frame): people, benches and street furniture face +Z (Blender -Y); vehicles face +X.
# People carry extras hip / shoulder (pivot heights for the walk swing) and kind.
import bpy, bmesh, math, sys, json, os
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(k, d=None):
    return argv[argv.index(k) + 1] if k in argv else d
OUT = arg('--out')
PREVIEW = arg('--preview')

def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def col(h):
    return (lin(((h >> 16) & 255) / 255), lin(((h >> 8) & 255) / 255), lin((h & 255) / 255))

# part codes
STATIC, LEG_L, LEG_R, ARM_L, ARM_R, LAMP, TAIL = 0, 1, 2, 3, 4, 5, 6


class Asset:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.cl = self.bm.loops.layers.float_color.new('Color')
        self.extras = {}

    def _paint(self, verts, color, part, tint):
        faces = set()
        for v in verts:
            faces.update(v.link_faces)
        rgba = (*col(color), (part * 2 + (1 if tint else 0)) / 15.0)
        for f in faces:
            for l in f.loops:
                l[self.cl] = rgba

    @staticmethod
    def _mat(at, rot):
        M = Matrix.Translation(Vector(at))
        if rot:
            for axis, deg in rot:
                M = M @ Matrix.Rotation(math.radians(deg), 4, axis)
        return M

    def box(self, size, at, color, part=STATIC, tint=False, taper=None, rot=None):
        """size (x, y, z), centre at; taper (sx, sy) scales the top face."""
        r = bmesh.ops.create_cube(self.bm, size=1.0)
        vs = r['verts']
        for v in vs:
            x, y, z = v.co
            if taper and z > 0:
                x *= taper[0]; y *= taper[1]
            v.co = Vector((x * size[0], y * size[1], z * size[2]))
        bmesh.ops.transform(self.bm, matrix=self._mat(at, rot), verts=vs)
        self._paint(vs, color, part, tint)

    def cyl(self, r1, r2, depth, at, color, segs=10, axis='Z', part=STATIC, tint=False, rot=None):
        rot = list(rot or [])
        if axis == 'X':
            rot.insert(0, ('Y', 90))
        elif axis == 'Y':
            rot.insert(0, ('X', 90))
        r = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth,
                                  matrix=self._mat(at, rot))
        self._paint(r['verts'], color, part, tint)

    def blob(self, r, at, color, scale=(1, 1, 1), part=STATIC, tint=False, subdiv=1, rot=None):
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=subdiv, radius=r)
        vs = res['verts']
        for v in vs:
            v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        bmesh.ops.transform(self.bm, matrix=self._mat(at, rot), verts=vs)
        self._paint(vs, color, part, tint)

    def ball(self, r, at, color, scale=(1, 1, 1), part=STATIC, tint=False, segs=8, rings=6):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=r)
        vs = res['verts']
        for v in vs:
            v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(at)), verts=vs)
        self._paint(vs, color, part, tint)

    def build(self):
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for p in me.polygons:
            p.use_smooth = False
        try:
            me.color_attributes.active_color = me.color_attributes['Color']
            me.color_attributes.render_color_index = me.color_attributes.active_color_index
        except Exception:
            pass
        ob = bpy.data.objects.new(self.name, me)
        for k, v in self.extras.items():
            ob[k] = v
        bpy.context.scene.collection.objects.link(ob)
        return ob


# ---------------------------------------------------------------- people (face Blender -Y)
SKIN, SKIN2 = 0xe7bf9c, 0xd9a882
HAIR, HAIR2 = 0x2a2522, 0x3d2f27
SHOE = 0x2b2d31

def person(name, kid=False, trousers=0x34405a, hair='short', hat=False, skirt=False, shorts=False, bag=None, skin=SKIN):
    a = Asset(name)
    s = 0.78 if kid else 1.0                       # width scale
    hip, sho = (0.62, 1.06) if kid else (0.84, 1.46)
    hc, hr = (1.205, 0.108) if kid else (1.625, 0.116)
    lw, ld = 0.13 * s, 0.15 * s                    # leg box
    lx = 0.09 * s
    for side, part in ((1, LEG_L), (-1, LEG_R)):
        x = side * lx
        a.box((lw + 0.01, 0.24 * s, 0.07), (x, -0.03, 0.035), SHOE, part)
        if shorts:
            low = hip * 0.55
            a.box((lw * 0.9, ld * 0.9, low - 0.07), (x, 0, 0.07 + (low - 0.07) / 2), skin, part)
            a.box((lw, ld, hip - low), (x, 0, low + (hip - low) / 2), trousers, part)
        elif skirt:
            a.box((lw * 0.85, ld * 0.85, hip - 0.07), (x, 0, 0.07 + (hip - 0.07) / 2), skin, part)
        else:
            a.box((lw, ld, hip - 0.07), (x, 0, 0.07 + (hip - 0.07) / 2), trousers, part)
    if skirt:
        a.cyl(0.25 * s, 0.17 * s, (hip - 0.07) * 0.5, (0, 0, hip - (hip - 0.07) * 0.22), trousers, segs=10)
    else:
        a.box((0.36 * s, 0.2 * s, 0.14), (0, 0, hip + 0.02), trousers)
    tor = sho - hip
    a.box((0.34 * s, 0.21 * s, tor), (0, 0, hip + tor / 2 + 0.03), 0xffffff, tint=True, taper=(1.2, 1.05))
    a.box((0.1 * s, 0.1 * s, 0.09), (0, 0, sho + 0.04), skin)
    a.ball(hr, (0, 0, hc), skin)
    # hair
    if hair == 'short':
        a.ball(hr * 1.06, (0, 0.012, hc + hr * 0.28), HAIR, scale=(1, 1, 0.62))
    elif hair == 'long':
        a.ball(hr * 1.08, (0, 0.016, hc + hr * 0.22), HAIR2, scale=(1, 1, 0.7))
        a.box((hr * 1.7, 0.07, hr * 2.0), (0, hr * 0.78, hc - hr * 0.55), HAIR2)
    elif hair == 'pony':
        a.ball(hr * 1.06, (0, 0.012, hc + hr * 0.26), HAIR, scale=(1, 1, 0.66))
        a.ball(hr * 0.42, (0, hr * 1.05, hc - hr * 0.1), HAIR, scale=(0.8, 0.8, 1.4))
    if hat:
        a.cyl(0.27, 0.01, 0.17, (0, 0, hc + hr * 0.75), 0xe6d4a4, segs=12)
    # arms: sleeve (tinted) + forearm, pivot at the shoulder
    ax = 0.235 * s + 0.01
    ua = tor * 0.5
    for side, part in ((1, ARM_L), (-1, ARM_R)):
        x = side * ax
        a.box((0.095 * s, 0.11 * s, ua), (x, 0, sho - ua / 2), 0xffffff, part, tint=True)
        fa = tor * 0.5
        a.box((0.08 * s, 0.095 * s, fa), (x, 0, sho - ua - fa / 2), skin, part)
        a.box((0.075 * s, 0.09 * s, 0.09), (x, 0, sho - ua - fa - 0.045), skin, part)
    if bag:
        a.box((0.27 * s / 0.78 * 0.78, 0.13, tor * 0.62), (0, 0.105 * s + 0.07, sho - tor * 0.42), bag)
        a.box((0.2, 0.04, 0.08), (0, 0.105 * s + 0.15, sho - tor * 0.72), bag)
    a.extras = {'kind': 'person', 'hip': hip, 'shoulder': sho, 'kid': 1 if kid else 0}
    return a.build()


# ---------------------------------------------------------------- vehicles (front Blender +X)
GLASS, DARK, TYRE, HUB, CHROME = 0x26303b, 0x3a3f46, 0x15171b, 0xaab1b9, 0xc9ced4
HEAD, TAILC = 0xf4f1e6, 0x9b2a24

def wheels(a, xs, y, r, w=0.22):
    for x in xs:
        for sy in (1, -1):
            a.cyl(r, r, w, (x, sy * y, r), TYRE, segs=10, axis='Y')
            a.cyl(r * 0.5, r * 0.5, w + 0.01, (x, sy * y, r), HUB, segs=8, axis='Y')

def lamps(a, xf, xr, y, z, hw=0.3):
    for sy in (1, -1):
        a.box((0.05, hw, 0.12), (xf, sy * y, z), HEAD, LAMP)
        a.box((0.05, hw + 0.04, 0.12), (xr, sy * y, z + 0.02), TAILC, TAIL)

def sedan(name, taxi=False):
    a = Asset(name)
    a.box((4.3, 1.78, 0.55), (0, 0, 0.6), 0xffffff, tint=True)
    a.box((1.0, 1.7, 0.08), (1.55, 0, 0.9), 0xffffff, tint=True, taper=(0.9, 1))     # bonnet lip
    a.box((2.3, 1.62, 0.52), (-0.3, 0, 1.13), GLASS, taper=(0.7, 0.9))
    a.box((1.58, 1.44, 0.07), (-0.36, 0, 1.425), 0xffffff, tint=True)
    for x in (2.17, -2.17):
        a.box((0.12, 1.72, 0.22), (x, 0, 0.42), DARK)
    for sy in (1, -1):
        a.box((0.12, 0.16, 0.08), (0.62, sy * 0.92, 1.02), DARK)
    lamps(a, 2.16, -2.16, 0.6, 0.72)
    wheels(a, (1.35, -1.35), 0.82, 0.33)
    if taxi:
        a.box((0.52, 0.26, 0.15), (-0.36, 0, 1.535), 0xf6f6f2)
    return a.build()

def suv(name):
    a = Asset(name)
    a.box((4.5, 1.85, 0.72), (0, 0, 0.73), 0xffffff, tint=True)
    a.box((2.95, 1.72, 0.58), (-0.25, 0, 1.38), GLASS, taper=(0.86, 0.94))
    a.box((2.5, 1.6, 0.07), (-0.3, 0, 1.705), 0xffffff, tint=True)
    for sy in (1, -1):
        a.box((2.1, 0.05, 0.05), (-0.35, sy * 0.66, 1.77), DARK)
        a.box((0.12, 0.16, 0.09), (0.95, sy * 0.96, 1.2), DARK)
    for x in (2.27, -2.27):
        a.box((0.14, 1.8, 0.28), (x, 0, 0.47), DARK)
    lamps(a, 2.26, -2.26, 0.64, 0.92)
    wheels(a, (1.45, -1.45), 0.86, 0.38, 0.26)
    return a.build()

def van(name):
    a = Asset(name)
    a.box((1.55, 1.78, 0.62), (1.47, 0, 0.66), 0xffffff, tint=True)
    a.box((1.35, 1.72, 0.82), (1.4, 0, 1.38), GLASS, taper=(0.72, 0.95))
    a.box((0.95, 1.62, 0.07), (1.25, 0, 1.82), 0xffffff, tint=True)
    a.box((3.05, 1.86, 1.78), (-0.8, 0, 1.31), 0xe9ecef)
    a.box((3.05, 1.9, 0.08), (-0.8, 0, 0.45), DARK)
    a.box((0.12, 1.74, 0.24), (2.26, 0, 0.44), DARK)
    lamps(a, 2.25, -2.34, 0.62, 0.74)
    wheels(a, (1.5, -1.45), 0.83, 0.34)
    return a.build()

def moto(name):
    a = Asset(name)
    for x in (0.66, -0.66):
        a.cyl(0.29, 0.29, 0.1, (x, 0, 0.29), TYRE, segs=10, axis='Y')
        a.cyl(0.13, 0.13, 0.11, (x, 0, 0.29), HUB, segs=8, axis='Y')
    a.box((1.15, 0.34, 0.3), (-0.05, 0, 0.56), 0xffffff, tint=True, taper=(0.85, 0.8))
    a.box((0.42, 0.36, 0.26), (0.5, 0, 0.72), 0xffffff, tint=True, taper=(0.7, 0.8))
    a.box((0.64, 0.3, 0.08), (-0.22, 0, 0.76), DARK)
    a.box((0.07, 0.07, 0.42), (0.6, 0, 0.62), CHROME, rot=[('Y', -18)])
    a.box((0.06, 0.66, 0.04), (0.53, 0, 1.0), DARK)
    a.box((0.06, 0.16, 0.1), (0.75, 0, 0.88), HEAD, LAMP)
    a.box((0.05, 0.16, 0.08), (-0.73, 0, 0.66), TAILC, TAIL)
    # rider, seated
    jacket = 0x46566f
    for sy in (1, -1):
        a.box((0.42, 0.13, 0.13), (-0.02, sy * 0.13, 0.86), 0x2f3542)                # thigh
        a.box((0.12, 0.12, 0.42), (0.2, sy * 0.15, 0.62), 0x2f3542)                  # shin
        a.box((0.2, 0.11, 0.07), (0.25, sy * 0.15, 0.4), SHOE)
        a.box((0.42, 0.09, 0.09), (0.28, sy * 0.22, 1.18), jacket, rot=[('Y', 28)])  # arm to the bar
    a.box((0.24, 0.38, 0.55), (-0.18, 0, 1.17), jacket, taper=(0.9, 1.12), rot=[('Y', 8)])
    a.box((0.1, 0.1, 0.08), (-0.14, 0, 1.48), SKIN)
    a.ball(0.112, (-0.12, 0, 1.6), SKIN)
    a.ball(0.142, (-0.14, 0, 1.63), 0xffffff, scale=(1.05, 1, 0.92), tint=True)           # helmet, the paint colour
    a.box((0.04, 0.2, 0.06), (-0.02, 0, 1.6), 0x20252b)                                     # visor
    return a.build()


# ---------------------------------------------------------------- vegetation
BARK, BARK2 = 0x7a5a40, 0x9a8a72
LEAF, LEAF2, LEAF3 = 0x5f9a46, 0x6aa84f, 0x528c3d

def tree_round(name):
    a = Asset(name)
    a.cyl(0.17, 0.12, 2.7, (0, 0, 1.35), BARK, segs=7)
    a.blob(1.7, (0, 0, 3.75), LEAF, scale=(1, 1, 0.86), tint=True)
    a.blob(1.1, (0.95, 0.35, 3.2), LEAF2, tint=True)
    a.blob(1.0, (-0.8, -0.55, 3.35), LEAF3, tint=True)
    a.blob(0.9, (-0.2, 0.9, 4.4), LEAF2, tint=True)
    return a.build()

def tree_tall(name):
    a = Asset(name)
    a.cyl(0.15, 0.1, 3.4, (0, 0, 1.7), BARK, segs=7)
    a.blob(1.25, (0, 0, 5.2), 0x4e8a3e, scale=(1, 1, 2.0), tint=True)
    a.blob(0.8, (0.45, 0.3, 4.2), LEAF3, scale=(1, 1, 1.3), tint=True)
    return a.build()

def tree_flame(name):
    a = Asset(name)
    a.cyl(0.2, 0.13, 2.5, (0, 0, 1.25), BARK, segs=7)
    for ang in (0, 120, 240):
        x, y = math.cos(math.radians(ang)) * 0.55, math.sin(math.radians(ang)) * 0.55
        a.box((0.09, 0.09, 1.3), (x * 0.6, y * 0.6, 2.75), BARK, rot=[('Z', ang), ('Y', 30)])
    a.blob(2.4, (0, 0, 3.55), 0x5c9945, scale=(1, 1, 0.42), tint=True)
    for (x, y) in ((0.9, 0.5), (-1.0, 0.6), (0.2, -1.1), (-0.3, 0.2), (1.3, -0.7)):
        a.blob(0.72, (x, y, 4.02), 0xe0502e, scale=(1, 1, 0.48))
    return a.build()

def tree_palm(name):
    a = Asset(name)
    a.cyl(0.12, 0.08, 5.6, (0, 0, 2.8), BARK2, segs=7)
    a.cyl(0.13, 0.13, 0.5, (0, 0, 5.45), 0x6f8a4a, segs=7)
    for k in range(7):
        ang = k * 360 / 7 + 10
        M = Matrix.Translation((0, 0, 5.7)) @ Matrix.Rotation(math.radians(ang), 4, 'Z') @ Matrix.Translation((0.95, 0, 0)) @ Matrix.Rotation(math.radians(24 + (k % 3) * 8), 4, 'Y')
        r = bmesh.ops.create_cube(a.bm, size=1.0)
        for v in r['verts']:
            x, y, z = v.co
            w = 0.38 * (1 - 0.6 * (x + 0.5))
            v.co = Vector((x * 2.0, y * w * 2, z * 0.05))
        bmesh.ops.transform(a.bm, matrix=M, verts=r['verts'])
        a._paint(r['verts'], 0x4f8f3c, STATIC, True)
    return a.build()

def bush(name):
    a = Asset(name)
    a.blob(0.7, (0, 0, 0.45), 0x5a9446, scale=(1.2, 1.0, 0.7), tint=True)
    a.blob(0.5, (0.6, 0.25, 0.35), LEAF2, scale=(1, 1, 0.75), tint=True)
    a.blob(0.45, (-0.55, -0.2, 0.32), LEAF3, scale=(1, 1, 0.75), tint=True)
    return a.build()

def planter(name):
    a = Asset(name)
    a.box((1.4, 1.4, 0.5), (0, 0, 0.25), 0xc9c4b8)
    a.box((1.22, 1.22, 0.04), (0, 0, 0.5), 0x5b4636)
    a.blob(0.55, (0, 0, 0.86), 0x5e9b48, scale=(1, 1, 0.8), tint=True)
    a.blob(0.32, (0.35, -0.3, 0.68), 0xc8506e, scale=(1, 1, 0.7))
    return a.build()


# ---------------------------------------------------------------- street furniture (face Blender -Y = the road side)
STEEL, STEEL2 = 0x7a838e, 0x5c6470

def lamp_post(name):
    a = Asset(name)
    a.cyl(0.17, 0.15, 0.5, (0, 0, 0.25), STEEL2, segs=8)
    a.cyl(0.08, 0.06, 7.6, (0, 0, 4.1), STEEL, segs=8)
    a.box((0.06, 1.7, 0.06), (0, -0.82, 7.75), STEEL, rot=[('X', -6)])
    a.box((0.3, 0.62, 0.11), (0, -1.6, 7.62), 0xd8dde2)
    a.box((0.22, 0.5, 0.03), (0, -1.6, 7.555), 0xfff3d6, LAMP)
    return a.build()

def bench(name):
    a = Asset(name)
    WOOD = 0xa6774a
    for x in (0.72, -0.72):
        a.box((0.06, 0.46, 0.42), (x, 0, 0.21), 0x4a515a)
        a.box((0.06, 0.05, 0.5), (x, 0.22, 0.65), 0x4a515a)
    for y in (-0.16, 0, 0.16):
        a.box((1.72, 0.13, 0.045), (0, y, 0.445), WOOD)
    for z in (0.62, 0.8):
        a.box((1.72, 0.04, 0.12), (0, 0.245, z), WOOD)
    return a.build()

def bin_(name):
    a = Asset(name)
    a.cyl(0.23, 0.21, 0.85, (0, 0, 0.425), 0x4f7d5b, segs=10)
    a.cyl(0.25, 0.25, 0.06, (0, 0, 0.88), 0x3c4248, segs=10)
    return a.build()

def sign_round(name):
    a = Asset(name)
    a.cyl(0.04, 0.04, 2.7, (0, 0, 1.35), STEEL, segs=6)
    a.cyl(0.32, 0.32, 0.03, (0, -0.05, 2.45), 0xe9ecef, segs=16, axis='Y')
    a.cyl(0.28, 0.28, 0.035, (0, -0.055, 2.45), 0x2b5fb4, segs=16, axis='Y')
    return a.build()

def sign_tri(name):
    a = Asset(name)
    a.cyl(0.04, 0.04, 2.7, (0, 0, 1.35), STEEL, segs=6)
    a.cyl(0.46, 0.46, 0.03, (0, -0.05, 2.5), 0xc8302a, segs=3, axis='Y', rot=[('Z', 90)])
    a.cyl(0.3, 0.3, 0.035, (0, -0.055, 2.48), 0xf6f6f2, segs=3, axis='Y', rot=[('Z', 90)])
    return a.build()

def traffic_light(name):
    a = Asset(name)
    a.cyl(0.09, 0.08, 5.4, (0, 0, 2.7), STEEL2, segs=8)
    a.box((0.08, 3.3, 0.08), (0, -1.65, 5.25), STEEL2)
    a.box((0.32, 0.3, 0.95), (0, -3.1, 4.72), 0x23272d)
    for z, c, part in ((5.0, 0xd8332a, TAIL), (4.72, 0x8a6a1e, STATIC), (4.44, 0x2f8a4a, STATIC)):
        a.cyl(0.1, 0.1, 0.04, (0, -3.27, z), c, segs=10, axis='Y', part=part)
    # pedestrian head on the pole, facing the crossing
    a.box((0.26, 0.24, 0.5), (0, -0.2, 2.6), 0x23272d)
    a.cyl(0.08, 0.08, 0.03, (0, -0.33, 2.72), 0xd8332a, segs=8, axis='Y', part=TAIL)
    a.cyl(0.08, 0.08, 0.03, (0, -0.33, 2.48), 0x2f8a4a, segs=8, axis='Y')
    return a.build()


# ---------------------------------------------------------------- facade bits (back on the wall at y = 0, sticking out to -Y)
def awning(name):
    a = Asset(name)
    a.box((5.5, 1.35, 0.06), (0, -0.66, -0.17), 0xffffff, tint=True, rot=[('X', -14)])
    a.box((5.5, 0.04, 0.26), (0, -1.31, -0.45), 0xffffff, tint=True)
    for x in (-2.6, 2.6):
        a.box((0.04, 1.3, 0.04), (x, -0.66, -0.2), DARK, rot=[('X', -14)])
    return a.build()

def ac_unit(name):
    a = Asset(name)
    a.box((0.82, 0.3, 0.56), (0, -0.16, 0), 0xe6e8ea)
    a.cyl(0.19, 0.19, 0.02, (0.14, -0.315, 0), 0x6b7380, segs=12, axis='Y')
    a.box((0.04, 0.3, 0.04), (-0.3, -0.16, -0.3), DARK)
    a.box((0.04, 0.3, 0.04), (0.3, -0.16, -0.3), DARK)
    return a.build()

def shop_sign(name):
    a = Asset(name)
    a.box((4.9, 0.08, 1.0), (0, -0.04, 0), 0x39414b)
    a.box((4.7, 0.06, 0.82), (0, -0.1, 0), 0xffffff, tint=True)
    a.box((4.3, 0.02, 0.12), (0, -0.135, -0.22), 0xf6f6f2)                     # plain stripe, no text
    return a.build()

def plant_pot(name):
    a = Asset(name)
    a.box((0.55, 0.26, 0.22), (0, -0.13, 0.11), 0xb8643f, taper=(1.1, 1.1))
    a.blob(0.22, (-0.12, -0.13, 0.32), LEAF2, tint=True)
    a.blob(0.2, (0.13, -0.13, 0.3), LEAF, tint=True)
    return a.build()


# ---------------------------------------------------------------- build all
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes):
    bpy.data.meshes.remove(m)

ASSETS = [
    person('person_adult_a', trousers=0x34405a, hair='short'),
    person('person_adult_b', trousers=0x5a4a6a, hair='long', skirt=True, skin=SKIN),
    person('person_adult_c', trousers=0x4d4a44, hair='short', hat=True, skin=SKIN2),
    person('person_kid_a', kid=True, trousers=0x24345a, hair='short', shorts=True, bag=0x3b6fd8),
    person('person_kid_b', kid=True, trousers=0x24345a, hair='pony', skirt=True, bag=0xd8453b),
    sedan('car_sedan'), suv('car_suv'), sedan('car_taxi', taxi=True), van('car_van'), moto('car_moto'),
    tree_round('tree_round'), tree_tall('tree_tall'), tree_flame('tree_flame'), tree_palm('tree_palm'),
    bush('bush'), planter('planter'),
    lamp_post('lamp_post'), bench('bench'), bin_('bin'), sign_round('sign_round'), sign_tri('sign_tri'),
    traffic_light('traffic_light'),
    awning('awning'), ac_unit('ac_unit'), shop_sign('shop_sign'), plant_pot('plant_pot'),
]

report = {'objects': [], 'tris': 0}
for ob in ASSETS:
    me = ob.data
    me.calc_loop_triangles()
    t = len(me.loop_triangles)
    report['tris'] += t
    d = ob.dimensions
    report['objects'].append({'name': ob.name, 'tris': t, 'dims_m': [round(d.x, 2), round(d.y, 2), round(d.z, 2)],
                              'zmin': round(min(v.co.z for v in me.vertices), 3)})

if OUT:
    for ob in ASSETS:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format='GLB', use_selection=True, export_materials='NONE',
        export_vertex_color='ACTIVE', export_extras=True, export_yup=True, export_apply=False,
        export_normals=True, export_texcoords=False, export_tangents=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_color_quantization=10,
        export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
    report['out'] = OUT
    report['bytes'] = os.path.getsize(OUT)

# ---------------------------------------------------------------- preview sheet (Cycles CPU, laid out in rows)
if PREVIEW:
    mat = bpy.data.materials.new('preview_vc')
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Color'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.7
    rows = [[o for o in ASSETS if o.name.startswith('person')], [o for o in ASSETS if o.name.startswith('car')],
            [o for o in ASSETS if o.name.startswith(('tree', 'bush', 'planter'))],
            [o for o in ASSETS if o.name in ('lamp_post', 'bench', 'bin', 'sign_round', 'sign_tri', 'traffic_light')],
            [o for o in ASSETS if o.name in ('awning', 'ac_unit', 'shop_sign', 'plant_pot')]]
    gaps = [1.6, 5.4, 6.2, 4.0, 6.0]
    y = 0.0
    for row, gap in zip(rows, gaps):
        x = 0.0
        for ob in row:
            ob.data.materials.append(mat)
            ob.location = (x, y, 0.0 if not ob.name in ('awning', 'ac_unit', 'shop_sign') else 3.0)
            x += gap
        y += 7.5
    # ground
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=60)
    gme = bpy.data.meshes.new('ground'); bm.to_mesh(gme); bm.free()
    g = bpy.data.objects.new('ground', gme); bpy.context.scene.collection.objects.link(g); g.location = (14, 14, 0)
    gm = bpy.data.materials.new('ground'); gb = next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    gb.inputs['Base Color'].default_value = (0.55, 0.57, 0.6, 1); gme.materials.append(gm)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1800, 1100
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.75, 0.82, 0.9)
    wb = next((n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if wb: wb.inputs['Color'].default_value = (0.75, 0.82, 0.9, 1); wb.inputs['Strength'].default_value = 0.9
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.2
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(-35))
    cam = bpy.data.cameras.new('cam'); cam.lens = 42
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (14, -13, 34); co.rotation_euler = (math.radians(40), 0, 0); cam.lens = 30
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    report['preview'] = PREVIEW

print('@@JSON@@' + json.dumps(report))
