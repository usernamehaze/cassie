"""The Labs' Animal bodies 3D: the outsides of nine animals, made in Blender (python3 animals.py [kind ...] with the
bpy module). Original models, built the way creature artists block out an animal: a skeleton of points with a
thickness at each (Blender's Skin modifier), so the legs, neck, head and tail grow out of the body in one smooth piece,
then subdivided and relaxed. Colours are painted on the mesh (belly and back, patches, stripes, scales) and fine detail
(fur, scales) is added in the app with a bump texture on world sized UVs. Eyes, hooves, horns, fins, feathers, ears,
whiskers and hair are separate pieces.
The organs are not here: the app draws them from web/labs/animals.js, in the same coordinates (Cassie's: x toward the
head, y up, z to the animal's left). Material names tell the app how to show each piece: 'skin ...' is the see-through
skin, 'fin ...' a thin see-through fin or feather, anything else is solid.
Writes web/models/animal-<kind>.glb (then pack them with pack.mjs)."""
import math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector, Matrix, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'web', 'models')

def sm(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def mixc(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def lin(c):
    return tuple(((v / 255 + 0.055) / 1.055) ** 2.4 if v / 255 > 0.04045 else v / 255 / 12.92 for v in c)
def fbm(p, oct=4):
    s, a, f = 0.0, 0.5, 1.0
    for _ in range(oct):
        s += a * noise.noise(Vector((p[0] * f, p[1] * f, p[2] * f))); a *= 0.5; f *= 2.0
    return s
def lerp3(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def add3(a, b, k=1.0):
    return tuple(a[i] + b[i] * k for i in range(3))

def vcmat(name, roughness=0.6, coat=0.0, sheen=0.0):
    """A material whose colour is the mesh's painted colours."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes.get("Principled BSDF")
    ca = nt.nodes.new("ShaderNodeVertexColor"); ca.layer_name = "Col"
    nt.links.new(ca.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = roughness
    if coat: b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.3
    if sheen: b.inputs["Sheen Weight"].default_value = sheen
    return m

def bake(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)
    for p in me.polygons: p.use_smooth = True
    for n in ("sharp_edge", "sharp_face"):
        if n in me.attributes: me.attributes.remove(me.attributes[n])
    for e in me.edges: e.use_seam = False
    return ob

def paint(ob, f, blur=2):
    """f(P, N) -> sRGB 0..255, with P and N in Cassie's coordinates."""
    me = ob.data
    if "Col" not in me.color_attributes: me.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT')
    col = me.color_attributes["Col"]
    C = []
    for v in me.vertices:
        P = (v.co.x, v.co.z, -v.co.y); N = (v.normal.x, v.normal.z, -v.normal.y)
        C.append(lin(f(P, N)))
    # a light blur across neighbours, so colour edges are soft instead of following the mesh's steps
    nb = [[] for _ in C]
    for e in me.edges:
        i, j = e.vertices; nb[i].append(j); nb[j].append(i)
    for _ in range(blur):
        C = [tuple((C[i][k] * 2 + sum(C[j][k] for j in nb[i])) / (2 + len(nb[i])) for k in range(3)) if nb[i] else C[i] for i in range(len(C))]
    for i, c in enumerate(C): col.data[i].color = (*c, 1.0)

def uv_world(ob):
    """UVs at world scale (one UV unit = one model unit), so a tiling detail texture is the same size everywhere."""
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data; uv = me.uv_layers.active.data
    a3 = sum(p.area for p in me.polygons); au = 0.0
    for p in me.polygons:
        pts = [uv[i].uv for i in p.loop_indices]
        au += abs(sum(pts[i].x * pts[(i + 1) % len(pts)].y - pts[(i + 1) % len(pts)].x * pts[i].y for i in range(len(pts)))) / 2
    k = math.sqrt(a3 / au) if au > 0 else 1
    for d in uv: d.uv = d.uv * k
    ob.select_set(False)

def densify(chain, step):
    """More points along a chain (a smooth curve through it), so long bodies bend and taper smoothly."""
    if len(chain) < 2: return chain
    P = [c[0] for c in chain]; R = [c[1] if isinstance(c[1], tuple) else (c[1], c[1]) for c in chain]
    out = []
    for i in range(len(chain) - 1):
        a, b = P[i], P[i + 1]; n = max(1, int(math.dist(a, b) / step))
        p0, p3 = P[max(0, i - 1)], P[min(len(P) - 1, i + 2)]
        for k in range(n):
            t = k / n
            pt = tuple(0.5 * (2 * a[j] + (-p0[j] + b[j]) * t + (2 * p0[j] - 5 * a[j] + 4 * b[j] - p3[j]) * t * t + (-p0[j] + 3 * a[j] - 3 * b[j] + p3[j]) * t ** 3) for j in range(3))
            rr = tuple(R[i][j] + (R[i + 1][j] - R[i][j]) * (t * t * (3 - 2 * t)) for j in range(2))
            out.append((pt if k else a, rr if k else chain[i][1]))
    out.append(chain[-1])
    return out

def metabody(name, chains, step, res=None, faces=70000):
    """One smooth body from chains of (Cassie point, radius or (side, up)), built from metaballs, so legs,
    necks and tails grow out of the body with soft, seamless joints (like flesh), then thinned to `faces`."""
    chains = [densify(c, step) if len(c) > 2 else c for c in chains]
    mb = bpy.data.metaballs.new(name); mb.threshold = 0.6
    ob = bpy.data.objects.new(name, mb); bpy.context.collection.objects.link(ob)
    rmin = 9.0
    def put(p, d, r):
        nonlocal rmin
        ref = (0.0, 1.0, 0.0) if abs(d[1]) < 0.9 else (1.0, 0.0, 0.0)
        k = sum(ref[i] * d[i] for i in range(3)); up = norm(tuple(ref[i] - d[i] * k for i in range(3))); side = cross(d, up)
        m = Matrix((T(*d), T(*side), T(*up))).transposed()
        e = mb.elements.new(type='ELLIPSOID'); e.co = Vector(T(*p)); e.rotation = m.to_quaternion()
        a = min(r); e.radius = 1 / 0.785; e.size_x = a; e.size_y = r[0]; e.size_z = r[1]; e.stiffness = 4.0
        rmin = min(rmin, a)
    for chain in chains:
        P = [c[0] for c in chain]; R = [c[1] if isinstance(c[1], tuple) else (c[1], c[1]) for c in chain]
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]; L = math.dist(a, b)
            if L < 1e-6: continue
            d = tuple((b[j] - a[j]) / L for j in range(3)); t = 0.0
            while t < L:
                u = t / L; r = tuple(R[i][j] + (R[i + 1][j] - R[i][j]) * u for j in range(2))
                put(tuple(a[j] + d[j] * t for j in range(3)), d, r); t += 0.35 * min(r)
            put(b, d, R[i + 1])
    mb.resolution = res or max(rmin * 0.55, 0.006)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.view_layer.objects.active; ob.name = name
    me = ob.data
    if len(me.polygons) > faces:
        dm = ob.modifiers.new("thin", "DECIMATE"); dm.ratio = faces / len(me.polygons)
    sm_ = ob.modifiers.new("relax", "SMOOTH"); sm_.factor = 0.5; sm_.iterations = 2
    bake(ob)
    print(name, "faces", len(ob.data.polygons), "res", round(mb.resolution, 4))
    return ob

def skinmesh(name, chains, mat, painter, sub=2, relax=(0.5, 6), extra=1, uv=True, step=0.14, vox=0, meta=True, faces=70000):
    """chains: lists of (Cassie point, radius or (side, up)); chains that share a point are joined smoothly."""
    if meta:
        ob = metabody(name, chains, step, faces=faces); ob.data.materials.append(mat)
        if uv: uv_world(ob)
        paint(ob, painter)
        return ob
    verts, edges, radii, index = [], [], [], {}
    chains = [densify(c, step) if len(c) > 2 and step else c for c in chains]
    for chain in chains:
        prev = None
        for (p, r) in chain:
            key = tuple(round(x, 4) for x in p)
            if key in index: i = index[key]
            else:
                i = len(verts); verts.append(T(*p)); radii.append(r); index[key] = i
            if prev is not None and prev != i: edges.append((prev, i))
            prev = i
    me = bpy.data.meshes.new(name); me.from_pydata(verts, edges, []); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    sk = ob.modifiers.new("skin", "SKIN"); sk.use_smooth_shade = True; sk.branch_smoothing = 0.6
    for i, r in enumerate(radii):
        me.skin_vertices[0].data[i].radius = r if isinstance(r, tuple) else (r, r)
    # every separate piece needs a root, or the skin modifier leaves it out
    comp = list(range(len(verts)))
    def fd(i):
        while comp[i] != i: comp[i] = comp[comp[i]]; i = comp[i]
        return i
    for a, b in edges: comp[fd(a)] = fd(b)
    roots = {}
    for i in range(len(verts)): roots.setdefault(fd(i), i)
    for i in roots.values(): me.skin_vertices[0].data[i].use_root = True
    if len(roots) > 1: print(name, "has", len(roots), "separate pieces")
    s1 = ob.modifiers.new("sub", "SUBSURF"); s1.levels = sub; s1.render_levels = sub
    if vox:
        # rebuild the surface as one even skin, so the joints where legs meet the body leave no seam
        rm = ob.modifiers.new("remesh", "REMESH"); rm.mode = 'VOXEL'; rm.voxel_size = vox; rm.use_smooth_shade = True
        relax = (0.6, 8); extra = 0
    if relax:
        sm_ = ob.modifiers.new("relax", "SMOOTH"); sm_.factor = relax[0]; sm_.iterations = relax[1]
    if extra:
        s2 = ob.modifiers.new("sub2", "SUBSURF"); s2.levels = extra; s2.render_levels = extra
    bake(ob); ob.data.materials.append(mat)
    if uv: uv_world(ob)
    paint(ob, painter)
    return ob

def solid(name, hexc, rough=0.4, coat=0.0, coat_rough=0.1, metallic=0.0):
    return material(name, srgb(hexc), metallic, rough, coat=coat, coat_rough=coat_rough)

def cone(name, base, tip, r, mat, seg=12, r_tip=0.002, bulge=0.55):
    d = sub3(T(*tip), T(*base)); L = length(d)
    return lathe(name, [(0, r), (L * bulge, r * 0.62 + r_tip), (L, r_tip)], T(*base), norm(d), mat, None, seg=seg)

def ball2(name, centre, r, mat, seg=24):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=1.0); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat)
    ob.location = centre; ob.scale = (r, r, r)
    return ob

def eye(name, at, r, look, iris, pupil=(0.5, 0.5), pupil_hex='#050505'):
    """A glossy eyeball looking along `look` (Cassie), with a pupil on its surface."""
    ball2(name, T(*at), r, solid(f"eye {name}", iris, 0.15, coat=1.0, coat_rough=0.03))
    d = norm(look); c = add3(at, d, r * 0.78)
    pu = ball2(name + " pupil", T(*c), 1.0, solid("pupil", pupil_hex, 0.1, coat=1.0, coat_rough=0.02))
    # flatten the pupil along the look direction, stretch it across
    pu.rotation_mode = 'QUATERNION'
    pu.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(T(*d)))
    pu.scale = (r * pupil[0], r * pupil[1], r * 0.28)
    return pu

def sheet(name, rows, mat, painter=None):
    """A thin surface from rows of points (each row a list of Cassie points, all rows the same length)."""
    nr, nc = len(rows), len(rows[0])
    verts = [T(*p) for row in rows for p in row]
    faces = [(i * nc + j, i * nc + j + 1, (i + 1) * nc + j + 1, (i + 1) * nc + j) for i in range(nr - 1) for j in range(nc - 1)]
    ob = mesh_obj(name, verts, faces, mat, None)
    if painter:
        me = ob.data
        me.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); col = me.color_attributes["Col"]
        for i in range(nr):
            for j in range(nc):
                col.data[i * nc + j].color = (*lin(painter(i / (nr - 1), j / (nc - 1), rows[i][j])), 1.0)
    return ob

def fin(name, base_a, base_b, tips, mat, colour, edge, rays=True, corr=0.006, R=8):
    """A fin: rays from points along the base (base_a to base_b) out to each tip point, with a fold between rays."""
    n = len(tips); rows = []
    nb = norm(cross(sub3(base_b, base_a), sub3(tips[n // 2], lerp3(base_a, base_b, 0.5))))
    for j in range(R + 1):
        t = j / R; row = []
        for i in range(n):
            b = lerp3(base_a, base_b, i / (n - 1)); p = lerp3(b, tips[i], t)
            row.append(add3(p, nb, corr * (1 if i % 2 else -1) * (1 - 0.6 * t)))
        rows.append(row)
    def pf(t, s, p):
        c = mixc(colour, edge, sm(0.4, 1.0, t))
        return mixc(c, tuple(x * 0.72 for x in c), 1.0 if rays and round(s * (n - 1)) % 2 else 0.0)
    return sheet(name, rows, mat, pf)

def feather(name, root, tip, width, up, mat, cols, curl=0.0, n=10):
    """A feather: a vane either side of a shaft, root to tip, lying in the plane facing `up`."""
    ax = sub3(tip, root); side = norm(cross(ax, up)); rows = []
    for k in range(n + 1):
        t = k / n; c = lerp3(root, tip, t); w = width * (math.sin(math.pi * min(1.0, 0.15 + t * 0.95)) ** 0.5) * (1 - 0.35 * t)
        rows.append([add3(add3(c, side, -w), up, -curl * w), add3(c, up, 0.006), add3(add3(c, side, w), up, -curl * w)])
    dark, mid, pale = cols
    return sheet(name, rows, mat, lambda t, s, p: dark if s == 0.5 else mixc(mid, pale, sm(0.75, 1.0, t)))

def strands(name, roots, mat, colour, length_fn, r=0.025, seed=1):
    """Hair: clumps of thin tapering strands (a mane or a tail)."""
    random.seed(seed); obs = []
    for k, (p, d) in enumerate(roots):
        L = length_fn(k); tip = add3(p, norm(d), L)
        obs.append(cone(f"{name} {k}", p, tip, r * (0.7 + 0.6 * random.random()), mat, seg=6, bulge=0.35))
    for o in obs:
        me = o.data; me.color_attributes.new("Col", 'FLOAT_COLOR', 'POINT'); col = me.color_attributes["Col"]
        for v in me.vertices: col.data[v.index].color = (*lin(mixc(colour, tuple(x * 1.35 for x in colour), random.random() * 0.5)), 1.0)
    return obs

def mirror(ch, s):
    return [((p[0], p[1], p[2] * s), r) for (p, r) in ch]

SKIN = lambda n, **k: vcmat(f"skin {n}", **k)
FIN = lambda n, **k: vcmat(f"fin {n}", **k)

# ======================================================================================== the animals

def frog():
    spine = [((-1.4, 0.55, 0), (0.42, 0.3)), ((-0.95, 0.62, 0), (0.78, 0.48)), ((-0.2, 0.53, 0), (0.92, 0.5)), ((0.5, 0.53, 0), (0.86, 0.44)), ((1.05, 0.56, 0), (0.76, 0.38)), ((1.5, 0.58, 0), (0.6, 0.31)), ((1.85, 0.53, 0), (0.36, 0.2)), ((2.03, 0.5, 0), (0.12, 0.09))]
    ch = [spine]
    for s in (1, -1):
        ch.append(mirror([((-0.95, 0.62, 0), 0.3), ((-0.95, 0.42, 0.55), 0.22), ((-0.15, 0.2, 1.24), 0.13), ((-1.0, 0.07, 1.24), 0.08), ((-0.78, 0.0, 1.25), 0.055), ((-0.52, -0.02, 1.36), 0.045)], s))
        for a, L in ((-0.75, 0.3), (-0.38, 0.4), (0.0, 0.5), (0.36, 0.42), (0.7, 0.3)):
            ch.append(mirror([((-0.52, -0.02, 1.36), 0.04), ((-0.52 + math.cos(a) * L * 0.55, -0.03, 1.36 + math.sin(a) * L * 0.55), 0.026), ((-0.52 + math.cos(a) * L, -0.03, 1.36 + math.sin(a) * L), 0.03)], s))
        ch.append(mirror([((0.5, 0.53, 0), 0.25), ((0.75, 0.3, 0.55), 0.13), ((0.7, 0.08, 0.78), 0.085), ((0.98, -0.01, 0.84), 0.05)], s))
        for a in (-0.5, -0.15, 0.2, 0.55):
            ch.append(mirror([((0.98, -0.01, 0.84), 0.04), ((0.98 + math.cos(a) * 0.12, -0.02, 0.84 + math.sin(a) * 0.12), 0.022), ((0.98 + math.cos(a) * 0.22, -0.02, 0.84 + math.sin(a) * 0.22), 0.028)], s))
        ch.append(mirror([((1.5, 0.58, 0), 0.25), ((1.47, 0.86, 0.4), 0.16)], s))  # the bulge each eye sits in

    def pf(P, N):
        x, y, z = P
        back = (86, 138, 60); belly = (232, 226, 186)
        c = mixc(belly, back, sm(-0.35, 0.15, N[1] + (y - 0.4) * 0.6))
        c = tuple(v * (0.85 + 0.3 * (fbm((x * 3, y * 3, z * 3), 3) + 0.5)) for v in c)
        c = mixc(c, (36, 66, 30), 0.85 * sm(-0.35, -0.1, N[1]) * sm(0.1, 0.26, fbm((x * 2.2 + 7, y * 2.2, z * 2.2))))
        if y < 0.38 and abs(z) > 0.62 and N[1] > -0.1 and math.sin((x * 0.8 + abs(z) * 0.7) * 15) > 0.45: c = mixc(c, (40, 70, 34), 0.7)
        if abs(z) > 0.3 and math.hypot(x - 1.18, y - 0.76) < 0.1 and abs(N[1]) < 0.7: c = mixc((112, 96, 58), (70, 60, 36), sm(0.07, 0.1, math.hypot(x - 1.18, y - 0.76)))
        if x > 1.2 and abs(y - (0.46 + (2.0 - x) * 0.045)) < 0.013 and abs(N[1]) < 0.8: c = (52, 62, 40)
        ridge = 0.62 * max(0.0, 1 - ((x - 0.2) / 1.6) ** 2)
        if x > -1.0 and x < 1.4 and abs(abs(z) - ridge) < 0.025 and N[1] > 0.3: c = mixc(c, (214, 196, 120), 0.6)
        return c
    skinmesh("frog body", ch, SKIN("frog", roughness=0.35, coat=0.9), pf)
    # webbing between the back toes
    wm = FIN("frog web", roughness=0.4, coat=0.5)
    for s in (1, -1):
        b = (-0.52, -0.025, 1.36 * s); tips = [(-0.52 + math.cos(a) * L * 0.85, -0.03, (1.36 + math.sin(a) * L * 0.85)) for a, L in ((-0.75, 0.3), (-0.38, 0.4), (0.0, 0.5), (0.36, 0.42), (0.7, 0.3))]
        rows = [[b] * 5, [(t[0], t[1], t[2] * s) for t in tips]]
        rows = [[lerp3(rows[0][j], rows[1][j], k / 4) for j in range(5)] for k in range(5)]
        sheet(f"web {s}", rows, wm, lambda t, u, p: mixc((120, 150, 90), (90, 120, 70), t))
        eye(f"frog eye {s}", (1.47, 0.97, 0.43 * s), 0.15, (0.25, 0.55, 0.8 * s), '#b0802a', (0.62, 0.32))
        ball2(f"nostril {s}", T(1.92, 0.64, 0.09 * s), 0.018, solid("nostril", '#141410', 0.6))

def fish():
    spine = [((-2.05, 0.5, 0), (0.05, 0.13)), ((-1.7, 0.5, 0), (0.12, 0.28)), ((-1.0, 0.5, 0), (0.3, 0.6)), ((0.0, 0.5, 0), (0.45, 0.82)), ((1.0, 0.52, 0), (0.42, 0.75)), ((1.7, 0.55, 0), (0.34, 0.55)), ((2.15, 0.55, 0), (0.2, 0.3)), ((2.38, 0.52, 0), (0.06, 0.08))]
    def pf(P, N):
        x, y, z = P
        c = mixc((242, 244, 240), (190, 198, 202), sm(0.05, 0.42, y))
        c = mixc(c, (52, 80, 72), sm(0.68, 1.05, y + N[1] * 0.15))
        if x > 1.35: c = mixc(c, (214, 196, 150), 0.25 * sm(0.3, 0.8, y))
        c = mixc(c, (30, 40, 36), 0.8 * sm(0.66, 0.78, y) * sm(1.6, 1.4, x) * sm(0.24, 0.4, fbm((x * 7, y * 7, z * 7), 2)))
        if -1.9 < x < 1.45 and abs(y - (0.62 - 0.03 * x)) < 0.009: c = mixc(c, (60, 70, 66), 0.7)
        gc = 1.4 + 0.14 * ((y - 0.55) / 0.45) ** 2
        if abs(x - gc) < 0.012 and 0.1 < y < 0.98: c = mixc(c, (50, 60, 58), 0.8)
        if x > 2.22 and abs(y - 0.46) < 0.01: c = (60, 40, 40)
        return c
    skinmesh("fish body", [spine], SKIN("fish", roughness=0.3, coat=0.8), pf, relax=(0.3, 3))
    fm = FIN("fish fins", roughness=0.45)
    col, edge = (150, 160, 150), (90, 100, 96)
    fin("tail", (-1.95, 0.66, 0), (-1.95, 0.34, 0), [(-2.45, 0.98, 0), (-2.9, 1.32, 0), (-2.78, 1.02, 0), (-2.62, 0.72, 0), (-2.55, 0.5, 0), (-2.62, 0.28, 0), (-2.78, -0.02, 0), (-2.9, -0.32, 0), (-2.45, 0.02, 0)], fm, col, edge)
    fin("dorsal", (0.55, 1.24, 0), (-0.75, 1.1, 0), [(0.35, 1.62, 0), (0.12, 1.82, 0), (-0.1, 1.78, 0), (-0.3, 1.66, 0), (-0.48, 1.52, 0), (-0.65, 1.38, 0), (-0.8, 1.2, 0)], fm, col, edge)
    fin("anal", (-0.85, 0.06, 0), (-1.5, 0.22, 0), [(-1.05, -0.32, 0), (-1.22, -0.38, 0), (-1.38, -0.3, 0), (-1.52, 0.0, 0)], fm, col, edge)
    for s in (1, -1):
        fin(f"pectoral {s}", (1.32, 0.34, 0.36 * s), (1.3, 0.18, 0.36 * s), [(0.95, 0.42, 0.55 * s), (0.78, 0.34, 0.62 * s), (0.7, 0.24, 0.64 * s), (0.76, 0.12, 0.6 * s), (0.95, 0.06, 0.5 * s)], fm, col, edge)
        fin(f"pelvic {s}", (0.6, -0.12, 0.16 * s), (0.42, -0.12, 0.16 * s), [(0.3, -0.32, 0.3 * s), (0.18, -0.36, 0.32 * s), (0.12, -0.3, 0.28 * s), (0.2, -0.2, 0.2 * s)], fm, col, edge)
        eye(f"fish eye {s}", (1.86, 0.74, 0.22 * s), 0.12, (0.15, 0.05, s), '#d8cfa0', (0.6, 0.6))

def bird():
    spine = [((-0.98, 0.99, 0), (0.22, 0.16)), ((-0.6, 0.93, 0), (0.44, 0.42)), ((-0.1, 0.9, 0), (0.52, 0.6)), ((0.35, 0.98, 0), (0.48, 0.56)), ((0.72, 1.22, 0), 0.38), ((0.95, 1.58, 0), 0.3), ((1.12, 1.95, 0), (0.28, 0.3)), ((1.33, 2.0, 0), (0.2, 0.21)), ((1.46, 1.97, 0), (0.1, 0.09))]
    ch = [spine]
    for s in (1, -1):
        ch.append(mirror([((-0.1, 0.88, 0), 0.3), ((0.02, 0.5, 0.26), 0.2), ((0.12, 0.2, 0.25), 0.08), ((0.15, -0.1, 0.25), 0.045), ((0.16, -0.45, 0.25), 0.035)], s))
        for a, L in ((-0.4, 0.3), (0.0, 0.32), (0.4, 0.3), (math.pi, 0.18)):
            ch.append(mirror([((0.16, -0.45, 0.25), 0.03), ((0.16 + math.cos(a) * L, -0.49, 0.25 + math.sin(a) * L), 0.018)], s))
    def pf(P, N):
        x, y, z = P
        if y < 0.3: return (176, 128, 104)
        c = mixc((206, 200, 188), (150, 106, 64), sm(-0.1, 0.45, N[1]))
        if x > 0.95 and y > 1.97 and N[1] > 0.2: c = (122, 122, 128)
        if 0.95 < x < 1.32 and 1.9 < y < 2.06 and abs(z) > 0.14 and -0.3 < N[1] < 0.6: c = (138, 82, 42)
        if 1.02 < x < 1.38 and 1.76 < y < 1.9 and abs(z) > 0.1: c = (205, 204, 198)
        if x > 0.82 and 1.52 < y < 1.86 and N[0] > 0.15 and abs(z) < 0.2: c = (28, 24, 22)
        c = mixc(c, (56, 38, 24), 0.85 * sm(0.85, 0.65, x) * sm(0.2, 0.4, N[1]) * sm(0.35, 0.75, math.sin(z * 38 + fbm((x * 3, y * 3, z * 3)) * 6)))
        return tuple(v * (0.92 + 0.16 * (fbm((x * 8, y * 8, z * 8), 2) + 0.5)) for v in c)
    skinmesh("bird body", ch, SKIN("bird", roughness=0.85, sheen=0.6), pf)
    fm = FIN("bird feathers", roughness=0.8, sheen=0.4)
    for s in (1, -1):
        # the folded wing: rows of feathers lying along the side, primaries longest and darkest
        for k in range(9):
            r0 = (0.42 - k * 0.05, 1.22 - k * 0.012, (0.5 - k * 0.012) * s); tip = (-1.15 + k * 0.06, 1.02 + k * 0.01, (0.24 + k * 0.01) * s)
            feather(f"primary {s} {k}", r0, tip, 0.085, norm((0, 0.35, 1.0 * s)), fm, ((40, 28, 20), (70, 50, 34), (186, 160, 120)), curl=0.15)
        for k in range(8):
            r0 = (0.2 - k * 0.07, 1.3 - k * 0.02, 0.53 * s); tip = (-0.55 + k * 0.03, 0.95, 0.43 * s)
            feather(f"secondary {s} {k}", r0, tip, 0.1, norm((0, 0.3, 1.0 * s)), fm, ((60, 40, 24), (118, 78, 46), (200, 170, 120)), curl=0.12)
        for k in range(10):
            r0 = (0.55 - k * 0.07, 1.4 - k * 0.01, 0.48 * s); tip = (0.1 - k * 0.06, 1.2, 0.55 * s)
            feather(f"covert {s} {k}", r0, tip, 0.09, norm((0, 0.6, 1.0 * s)), fm, ((88, 56, 30), (140, 92, 52), (236, 226, 210) if k > 6 else (180, 130, 80)), curl=0.1, n=6)
        eye(f"bird eye {s}", (1.27, 2.05, 0.185 * s), 0.055, (0.2, 0.1, s), '#2a1a10', (0.72, 0.72))
    for k, a in enumerate((-0.3, -0.18, -0.06, 0.06, 0.18, 0.3)):
        feather(f"tail {k}", (-0.85, 1.02, a * 0.3), (-1.75, 1.08 + abs(a) * 0.1, a * 1.3), 0.085, (0, 1, 0), fm, ((40, 28, 20), (92, 62, 38), (170, 140, 100)), curl=0.05)
    bk = solid("beak", '#5a4a3a', 0.3, coat=0.6)
    cone("beak top", (1.43, 1.99, 0), (1.72, 1.96, 0), 0.085, bk, seg=20)
    cone("beak bottom", (1.42, 1.93, 0), (1.66, 1.92, 0), 0.06, bk, seg=20)

def worm():
    ch = []; prev = None; pts = []
    x = 3.0
    while x >= -3.0:
        r = 0.27
        if x > 2.55: r *= math.sqrt(max(0.02, (3.03 - x) / 0.48))
        if x < -2.5: r *= math.sqrt(max(0.04, (x + 3.03) / 0.53))
        r *= 1 + 0.03 * math.cos(x / 0.12 * math.pi * 2)
        r += 0.07 * sm(0.95, 1.1, x) * sm(1.65, 1.5, x)
        pts.append(((round(x, 3), 0.3 + 0.03 * math.sin(x * 1.3), 0), (r, r * 0.92)))
        x -= 0.06
    def pf(P, N):
        x, y, z = P
        c = mixc((214, 150, 146), (152, 84, 98), sm(-0.2, 0.7, N[1]))
        if N[1] > 0.85: c = mixc(c, (120, 50, 70), 0.35)
        cl = sm(0.95, 1.1, x) * sm(1.65, 1.5, x)
        c = mixc(c, (212, 128, 108), cl)
        f = ((x / 0.12) % 1 + 1) % 1
        if f < 0.1 or f > 0.95: c = mixc(c, tuple(v * 0.7 for v in c), 1 - cl)
        return c
    skinmesh("worm body", [pts], SKIN("worm", roughness=0.3, coat=1.0), pf, sub=1, relax=(0.2, 2), extra=1)

def rat():
    spine = [((-1.8, 0.5, 0), (0.1, 0.1)), ((-1.62, 0.56, 0), (0.36, 0.34)), ((-1.1, 0.62, 0), (0.66, 0.6)), ((-0.4, 0.63, 0), (0.6, 0.56)), ((0.4, 0.63, 0), (0.52, 0.5)), ((0.95, 0.68, 0), (0.38, 0.38)), ((1.35, 0.74, 0), (0.3, 0.3)), ((1.75, 0.68, 0), (0.19, 0.19)), ((2.1, 0.62, 0), (0.09, 0.09)), ((2.26, 0.6, 0), (0.035, 0.035))]
    tail = [((-1.8, 0.5, 0), 0.085), ((-1.95, 0.46, 0.02), 0.07), ((-2.4, 0.3, 0.15), 0.06), ((-2.9, 0.14, 0.6), 0.045), ((-3.2, 0.08, 1.1), 0.03), ((-3.3, 0.06, 1.6), 0.02), ((-3.28, 0.05, 1.9), 0.012)]
    ch = [spine, tail]
    for s in (1, -1):
        ch.append(mirror([((-1.1, 0.62, 0), 0.3), ((-1.0, 0.36, 0.45), 0.17), ((-0.8, 0.14, 0.5), 0.09), ((-1.05, 0.04, 0.5), 0.05), ((-0.78, 0.0, 0.52), 0.04), ((-0.63, -0.01, 0.52), 0.032)], s))
        for a in (-0.6, -0.3, 0.0, 0.3, 0.6):
            ch.append(mirror([((-0.63, -0.01, 0.52), 0.025), ((-0.63 + math.cos(a) * 0.13, -0.02, 0.52 + math.sin(a) * 0.13), 0.016)], s))
        ch.append(mirror([((0.4, 0.63, 0), 0.25), ((0.72, 0.33, 0.32), 0.11), ((0.86, 0.09, 0.36), 0.06), ((0.98, 0.02, 0.36), 0.035), ((1.08, 0.0, 0.37), 0.03)], s))
        for a in (-0.5, -0.15, 0.2, 0.55):
            ch.append(mirror([((1.08, 0.0, 0.37), 0.022), ((1.08 + math.cos(a) * 0.1, -0.01, 0.37 + math.sin(a) * 0.1), 0.014)], s))
    def pf(P, N):
        x, y, z = P
        if x < -1.98 or (x < -1.84 and y < 0.56 and abs(z) < 0.09): return mixc((196, 160, 150), (150, 118, 110), 0.5 + 0.5 * math.sin(x * 50))
        if y < 0.07: return (226, 172, 162)
        if x > 2.18: return (220, 150, 150)
        c = mixc((214, 204, 190), (122, 106, 90), sm(-0.35, 0.2, N[1] + (y - 0.6) * 0.8))
        return tuple(v * (0.86 + 0.26 * (fbm((x * 5, y * 5, z * 5), 3) + 0.5)) for v in c)
    skinmesh("rat body", ch, SKIN("rat", roughness=0.9, sheen=0.8), pf)
    em = FIN("rat ears", roughness=0.6, sheen=0.4)
    for s in (1, -1):
        rows = []
        for k in range(6):
            t = k / 5; h = 0.02 + 0.3 * math.sin(math.pi * min(1, t * 0.95 + 0.05)) ** 0.8
            row = []
            for j in range(5):
                u = j / 4 - 0.5; cup = 0.06 * (u * 2) ** 2
                w = 0.32 * max(0.12, math.sin(math.pi * (0.2 + 0.8 * t))) ** 0.6
                row.append((1.3 + u * w - cup, 0.93 + t * 0.28, (0.2 + t * 0.07 + cup * 0.6) * s))
            rows.append(row)
        sheet(f"ear {s}", rows, em, lambda t, u, p: mixc((200, 150, 140), (150, 120, 110), abs(u - 0.5) * 2))
        eye(f"rat eye {s}", (1.72, 0.81, 0.15 * s), 0.055, (0.35, 0.2, s), '#0a0606', (0.75, 0.75))
        wm = solid("whisker", '#eeeae4', 0.4)
        for dy, dx in ((0.25, 0.1), (0.12, 0.05), (0.0, 0.0), (-0.12, -0.04), (-0.25, -0.08)):
            cone(f"whisker {s} {dy}", (2.1, 0.57, 0.08 * s), (1.92 + dx, 0.55 + dy, 0.62 * s), 0.006, wm, seg=5, bulge=0.3)

def cow():
    spine = [((-1.95, 2.25, 0), (0.5, 0.55)), ((-1.4, 2.16, 0), (0.72, 0.82)), ((-0.3, 2.06, 0), (0.8, 0.9)), ((0.6, 2.1, 0), (0.75, 0.86)), ((1.15, 2.2, 0), (0.6, 0.8)), ((1.75, 2.42, 0), 0.42), ((2.15, 2.52, 0), 0.32), ((2.42, 2.55, 0), (0.27, 0.3)), ((2.72, 2.3, 0), 0.24), ((2.96, 1.98, 0), (0.2, 0.17)), ((3.06, 1.86, 0), (0.17, 0.13))]
    tail = [((-1.95, 2.25, 0), 0.08), ((-2.1, 2.3, 0.01), 0.06), ((-2.12, 2.1, 0.02), 0.05), ((-2.13, 1.6, 0.03), 0.04), ((-2.15, 1.15, 0.05), 0.035), ((-2.16, 1.0, 0.05), 0.09), ((-2.16, 0.82, 0.05), 0.05)]
    udder = [((-0.3, 2.06, 0), 0.4), ((-0.85, 1.6, 0), 0.32), ((-1.0, 1.32, 0), 0.3), ((-1.0, 1.18, 0), (0.32, 0.25))]
    ch = [spine, tail, udder]
    for xt in (-1.15, -0.85):
        for s in (1, -1): ch.append([((-1.0, 1.18, 0), 0.2), ((xt, 1.0, 0.14 * s), 0.045), ((xt, 0.82, 0.14 * s), 0.032)])
    for s in (1, -1):
        ch.append(mirror([((1.15, 2.2, 0), 0.5), ((1.15, 1.5, 0.42), 0.22), ((1.2, 0.88, 0.4), 0.12), ((1.21, 0.5, 0.4), 0.1), ((1.22, 0.3, 0.4), 0.11), ((1.24, 0.15, 0.4), 0.085)], s))
        ch.append(mirror([((-1.4, 2.16, 0), 0.5), ((-1.4, 1.75, 0.45), (0.34, 0.4)), ((-1.62, 1.15, 0.44), 0.18), ((-1.72, 0.82, 0.42), 0.1), ((-1.56, 0.4, 0.4), 0.085), ((-1.52, 0.3, 0.4), 0.1), ((-1.5, 0.15, 0.4), 0.08)], s))
    def pf(P, N):
        x, y, z = P
        if x < -2.0 and y < 1.12: return (30, 28, 28)
        if -1.5 < x < -0.5 and y < 1.38 and abs(z) < 0.5: return (232, 176, 166)
        if x > 2.92: return (214, 168, 162)
        c = (242, 238, 230)
        c = mixc(c, (30, 28, 28), sm(0.88, 1.0, y) * sm(0.0, 0.14, fbm((x * 0.55 + 3.1, y * 0.55, z * 0.55 + 1.7), 3)))
        return tuple(v * (0.92 + 0.12 * (fbm((x * 6, y * 6, z * 6), 2) + 0.5)) for v in c)
    skinmesh("cow body", ch, SKIN("cow", roughness=0.8, sheen=0.5), pf)
    hoof = solid("hoof", '#2b2420', 0.35, coat=0.4)
    em = FIN("cow ears", roughness=0.7, sheen=0.4)
    for s in (1, -1):
        for x in (1.24, -1.5):
            lathe(f"hoof {x} {s}", [(0, 0.11), (0.08, 0.12), (0.15, 0.1), (0.16, 0.001)], T(x, 0.16, 0.4 * s), (0, 0, -1), hoof, None, seg=20)
        rows = [[(2.34 + u * 0.16, 2.6 + (0.04 * (u * 2) ** 2), (0.2 + t * 0.32) * s + 0) for u in (-0.5, -0.25, 0, 0.25, 0.5)] for t in (0, 0.25, 0.5, 0.75, 1.0)]
        rows = [[(p[0] * (1 - 0.15 * (k / 4) * abs(u - 2) / 2) + 0.0, p[1] - 0.06 * (k / 4), p[2]) for u, p in enumerate(r)] for k, r in enumerate(rows)]
        sheet(f"ear {s}", rows, em, lambda t, u, p: (30, 28, 28) if t > 0.15 else (230, 220, 215))
        cone(f"horn {s}", (2.32, 2.72, 0.18 * s), (2.4, 2.92, 0.38 * s), 0.05, solid("horn", '#e6dcc0', 0.4, coat=0.3), seg=12, bulge=0.4)
        eye(f"cow eye {s}", (2.6, 2.42, 0.22 * s), 0.07, (0.3, 0.1, s), '#1a120c', (0.7, 0.55))
        ball2(f"nostril {s}", T(3.12, 1.9, 0.08 * s), 0.03, solid("nostril", '#3a2a2a', 0.5))

def horse():
    spine = [((-1.72, 2.48, 0), (0.42, 0.55)), ((-1.25, 2.38, 0), (0.5, 0.68)), ((-0.2, 2.32, 0), (0.52, 0.7)), ((0.7, 2.36, 0), (0.48, 0.72)), ((1.12, 2.42, 0), (0.42, 0.66)), ((1.5, 2.8, 0), (0.34, 0.56)), ((1.82, 3.2, 0), (0.25, 0.42)), ((2.08, 3.52, 0), (0.2, 0.24)), ((2.35, 3.42, 0), (0.2, 0.24)), ((2.7, 3.06, 0), (0.17, 0.19)), ((2.94, 2.82, 0), (0.15, 0.16)), ((3.02, 2.76, 0), (0.12, 0.12))]
    ch = [spine]
    for s in (1, -1):
        ch.append(mirror([((1.12, 2.42, 0), 0.36), ((1.05, 1.78, 0.34), 0.19), ((1.08, 1.06, 0.38), 0.1), ((1.09, 0.82, 0.38), 0.08), ((1.1, 0.38, 0.38), 0.075), ((1.18, 0.16, 0.38), 0.07)], s))
        ch.append(mirror([((-1.25, 2.38, 0), 0.36), ((-1.25, 1.95, 0.36), (0.28, 0.38)), ((-1.05, 1.55, 0.42), 0.2), ((-1.5, 1.08, 0.4), 0.11), ((-1.55, 0.9, 0.4), 0.08), ((-1.45, 0.38, 0.4), 0.075), ((-1.38, 0.16, 0.4), 0.07)], s))
        ch.append(mirror([((2.08, 3.52, 0), 0.15), ((2.02, 3.78, 0.14), 0.05), ((1.98, 3.9, 0.15), 0.015)], s))  # ears
    def pf(P, N):
        x, y, z = P
        c = (132, 72, 38)
        if y < 1.05 or (y < 1.3 and abs(z) > 0.25): c = mixc(c, (36, 28, 24), sm(1.25, 0.95, y))
        if x > 2.75: c = mixc(c, (64, 46, 40), 0.7)
        if math.hypot(x - 2.24, y - 3.46) < 0.07 and N[0] > 0.2: c = (238, 234, 226)
        if y > 3.8: c = (60, 36, 24)
        return tuple(v * (0.88 + 0.22 * (fbm((x * 2.5, y * 2.5, z * 2.5), 3) + 0.5)) for v in c)
    skinmesh("horse body", ch, SKIN("horse", roughness=0.55, sheen=0.5, coat=0.2), pf)
    hoof = solid("hoof", '#2a2420', 0.35, coat=0.4)
    hm = FIN("horse hair", roughness=0.7, sheen=0.6)
    for s in (1, -1):
        for x in (1.2, -1.36):
            lathe(f"hoof {x} {s}", [(0, 0.085), (0.1, 0.1), (0.16, 0.11), (0.17, 0.001)], T(x, 0.17, 0.38 * s), (0, 0, -1), hoof, None, seg=20)
        eye(f"horse eye {s}", (2.42, 3.4, 0.17 * s), 0.065, (0.25, 0.1, s), '#1a120c', (0.7, 0.5))
        ball2(f"nostril {s}", T(3.06, 2.8, 0.07 * s), 0.035, solid("nostril", '#1e1612', 0.5))
    # the mane, along the crest of the neck, falling to one side, and a forelock; the tail
    mane = []
    for k in range(80):
        t = k / 79; p = (2.02 - t * 0.95, 3.66 - t * 0.62, 0.0); mane.append((p, (0.1 - 0.2 * t, -0.25, 0.9)))
    strands("mane", mane, hm, (40, 28, 22), lambda k: 0.42 + 0.1 * math.sin(k * 2.3), r=0.05)
    tl = []
    for k in range(36):
        a = k / 36 * math.pi * 2; tl.append(((-1.75 + 0.03 * math.cos(a), 2.5, 0.06 * math.sin(a)), (-0.35 + 0.15 * math.cos(a), -1.0, 0.12 * math.sin(a))))
    strands("tail", tl, hm, (36, 26, 20), lambda k: 1.25 + 0.15 * math.sin(k * 1.7), r=0.04, seed=3)

def shark():
    spine = [((-2.4, 0.62, 0), (0.06, 0.12)), ((-1.8, 0.6, 0), (0.18, 0.3)), ((-0.8, 0.6, 0), (0.42, 0.6)), ((0.2, 0.6, 0), (0.5, 0.68)), ((1.2, 0.58, 0), (0.45, 0.58)), ((1.9, 0.56, 0), (0.33, 0.38)), ((2.4, 0.55, 0), (0.17, 0.18)), ((2.66, 0.54, 0), (0.04, 0.04))]
    def pf(P, N):
        x, y, z = P
        edge = -0.1 + 0.08 * fbm((x * 3, y * 3, z * 3), 2)
        c = mixc((240, 240, 236), (102, 116, 128), sm(edge - 0.04, edge + 0.04, N[1] + (y - 0.55) * 0.5))
        for i in range(5):
            gx = 1.32 + i * 0.09
            if abs(x - gx - (y - 0.55) * 0.12) < 0.012 and 0.32 < y < 0.8 and abs(z) > 0.2: c = (40, 44, 50)
        if 1.85 < x < 2.3 and N[1] < -0.55 and abs(x - (2.05 + 0.6 * z * z)) < 0.02: c = (50, 40, 44)
        return tuple(v * (0.94 + 0.1 * (fbm((x * 9, y * 9, z * 9), 2) + 0.5)) for v in c)
    skinmesh("shark body", [spine], SKIN("shark", roughness=0.45, coat=0.4), pf, relax=(0.3, 3))
    fm = FIN("shark fins", roughness=0.5)
    col, edge = (98, 110, 122), (70, 80, 90)
    fin("tail", (-2.35, 0.72, 0), (-2.35, 0.5, 0), [(-2.7, 1.0, 0), (-3.05, 1.38, 0), (-3.35, 1.7, 0), (-3.18, 1.3, 0), (-2.95, 0.85, 0), (-2.85, 0.55, 0), (-3.0, 0.25, 0), (-2.85, 0.15, 0), (-2.55, 0.4, 0)], fm, col, edge, rays=False)
    fin("dorsal 1", (0.35, 1.2, 0), (-0.55, 1.14, 0), [(0.15, 1.45, 0), (-0.05, 1.72, 0), (-0.25, 1.95, 0), (-0.4, 1.7, 0), (-0.5, 1.4, 0), (-0.6, 1.16, 0)], fm, col, edge, rays=False)
    fin("dorsal 2", (-1.45, 0.86, 0), (-1.75, 0.8, 0), [(-1.55, 1.02, 0), (-1.68, 1.08, 0), (-1.78, 0.84, 0)], fm, col, edge, rays=False)
    fin("anal", (-1.5, 0.36, 0), (-1.8, 0.4, 0), [(-1.62, 0.2, 0), (-1.75, 0.18, 0), (-1.85, 0.36, 0)], fm, col, edge, rays=False)
    for s in (1, -1):
        fin(f"pectoral {s}", (1.12, 0.18, 0.34 * s), (0.72, 0.15, 0.32 * s), [(0.95, 0.0, 0.62 * s), (0.6, -0.18, 0.95 * s), (0.35, -0.3, 1.18 * s), (0.5, -0.22, 0.85 * s), (0.62, 0.05, 0.42 * s)], fm, col, edge, rays=False)
        fin(f"pelvic {s}", (-0.75, 0.12, 0.2 * s), (-1.0, 0.14, 0.18 * s), [(-0.9, -0.05, 0.36 * s), (-1.12, -0.1, 0.38 * s), (-1.1, 0.06, 0.24 * s)], fm, col, edge, rays=False)
        eye(f"shark eye {s}", (2.15, 0.7, 0.245 * s), 0.05, (0.2, 0.05, s), '#121416', (0.8, 0.8))

def snake():
    pts = []; x = 3.68
    while x >= -3.5:
        if x > 3.05: r = (0.2 * sm(3.72, 3.3, x) + 0.03, 0.13 * sm(3.72, 3.4, x) + 0.02)
        elif x > 2.75: r = (0.15, 0.14)
        elif x > -1.4: r = (0.22, 0.18)
        else:
            k = (x + 3.5) / 2.1; r = (0.02 + 0.2 * k ** 0.8, 0.02 + 0.16 * k ** 0.8)
        z = 0.0 if x > -1.5 else 0.45 * math.sin((x + 1.5) * 1.6)
        pts.append(((round(x, 3), 0.21 if x > 3.05 else 0.2, round(z, 3)), r))
        x -= 0.08
    def pf(P, N):
        x, y, z = P
        if N[1] < -0.45:
            c = (232, 220, 186)
            if ((x / 0.07) % 1) < 0.14: c = (190, 176, 140)
            return c
        c = (192, 160, 100)
        b = fbm((x * 2.6, y * 2.6, z * 2.6 + 4), 3)
        if b > 0.12: c = (88, 58, 32)
        if 0.12 >= b > 0.04: c = (60, 40, 24)
        if x > 3.0 and N[1] > 0.4: c = (110, 80, 46)
        if x > 3.05 and abs(N[1]) < 0.5 and abs(y - 0.24 + (x - 3.3) * 0.05) < 0.02: c = (60, 40, 24)
        return tuple(v * (0.9 + 0.16 * (fbm((x * 12, y * 12, z * 12), 2) + 0.5)) for v in c)
    skinmesh("snake body", [pts], SKIN("snake", roughness=0.35, coat=0.7), pf, sub=1, relax=(0.3, 3), extra=1)
    for s in (1, -1):
        eye(f"snake eye {s}", (3.42, 0.27, 0.115 * s), 0.035, (0.2, 0.25, s), '#b89040', (0.45, 0.45))
    tg = solid("tongue", '#a02838', 0.3, coat=0.6)
    cone("tongue", (3.62, 0.18, 0), (3.85, 0.17, 0), 0.012, tg, seg=6, bulge=0.4)
    for s in (1, -1): cone(f"tongue tip {s}", (3.85, 0.17, 0), (3.94, 0.18, 0.04 * s), 0.008, tg, seg=6)

KINDS = {'frog': frog, 'fish': fish, 'bird': bird, 'worm': worm, 'rat': rat, 'cow': cow, 'horse': horse, 'shark': shark, 'snake': snake}
if __name__ == '__main__':
    todo = [a for a in sys.argv[1:] if a in KINDS] or list(KINDS)
    for k in todo:
        reset(); KINDS[k]()
        for o in bpy.data.objects: o.select_set(True)
        path = os.path.join(OUT, f'animal-{k}.glb'); export(path)
        print('wrote', path, os.path.getsize(path) // 1024, 'K')
