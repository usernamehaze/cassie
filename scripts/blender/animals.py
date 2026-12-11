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
        a = min(r); e.radius = 1 / 0.81; e.size_x = a; e.size_y = r[0]; e.size_z = r[1]; e.stiffness = 4.0
        rmin = min(rmin, a)
    for chain in chains:
        P = [c[0] for c in chain]; R = [c[1] if isinstance(c[1], tuple) else (c[1], c[1]) for c in chain]
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]; L = math.dist(a, b)
            if L < 1e-6: continue
            d = tuple((b[j] - a[j]) / L for j in range(3)); t = 0.0
            while t < L:
                u = t / L; r = tuple(R[i][j] + (R[i + 1][j] - R[i][j]) * u for j in range(2))
                put(tuple(a[j] + d[j] * t for j in range(3)), d, r); t += 0.25 * min(r)
            put(b, d, R[i + 1])
    mb.resolution = res or max(rmin * 0.35, 0.005)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target='MESH'); ob = bpy.context.view_layer.objects.active; ob.name = name
    me = ob.data
    if len(me.polygons) > faces:
        dm = ob.modifiers.new("thin", "DECIMATE"); dm.ratio = faces / len(me.polygons)
    sm_ = ob.modifiers.new("relax", "SMOOTH"); sm_.factor = 0.5; sm_.iterations = 10
    bake(ob)
    print(name, "faces", len(ob.data.polygons), "res", round(mb.resolution, 4))
    return ob

def skinmesh(name, chains, mat, painter, sub=2, relax=(0.5, 6), extra=1, uv=True, step=0.14, vox=0, meta=True, faces=70000, bump=None):
    """chains: lists of (Cassie point, radius or (side, up)); chains that share a point are joined smoothly."""
    if meta:
        ob = metabody(name, chains, step, faces=faces); ob.data.materials.append(mat)
        if bump:
            # push the surface in or out (a fleece's curls), along each point's normal
            for v in ob.data.vertices:
                P = (v.co.x, v.co.z, -v.co.y); N = (v.normal.x, v.normal.z, -v.normal.y); k = bump(P, N)
                if k: v.co += v.normal * k
            ob.data.update()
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

def ear(name, base, tip, width, side, mat, inner, outer, cup=0.25, shape='leaf', droop=(0, 0, 0)):
    """An ear: a cupped sheet from base to tip, `width` across along `side`; leaf shaped or pointed; droop bends the tip."""
    ax = sub3(tip, base); nrm = norm(cross(ax, side)); rows = []
    for k in range(9):
        t = k / 8
        w = width * (math.sin(math.pi * (0.12 + 0.88 * t)) ** 0.7 if shape == 'leaf' else max(0.02, (1 - t) ** 0.85))
        c = add3(lerp3(base, tip, t), droop, t * t)
        rows.append([add3(add3(c, side, (j / 6 - 0.5) * w), nrm, cup * w * ((j / 6 - 0.5) * 2) ** 2) for j in range(7)])
    return sheet(name, rows, mat, lambda t, u, p: mixc(inner, outer, sm(0.25, 0.5, abs(u - 0.5)) * 0.8 + 0.2 * t))

def hooves(name, xs, y, z, r, mat):
    for s in (1, -1):
        for x in xs:
            lathe(f"{name} {x} {s}", [(0, r * 0.75), (r * 0.6, r * 0.85), (r * 1.0, r * 0.72), (r * 1.05, 0.001)], T(x, y, z * s), (0, 0, -1), mat, None, seg=20)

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
    """A Holstein: boxy, straight backed, hip and pin bones showing, a long broad face, ears out sideways, no horns."""
    spine = [((-2.0, 2.95, 0), (0.22, 0.2)), ((-1.75, 2.8, 0), (0.5, 0.44)), ((-1.3, 2.55, 0), (0.68, 0.72)), ((-0.4, 2.35, 0), (0.82, 0.92)), ((0.5, 2.42, 0), (0.74, 0.85)), ((1.1, 2.5, 0), (0.55, 0.78)), ((1.65, 2.65, 0), (0.36, 0.46)), ((2.1, 2.85, 0), (0.34, 0.37)), ((2.32, 2.62, 0), (0.33, 0.35)), ((2.48, 2.36, 0), (0.29, 0.29)), ((2.6, 2.18, 0), (0.27, 0.25)), ((2.66, 2.1, 0), (0.25, 0.21))]
    jaw = [((2.1, 2.85, 0), 0.3), ((2.22, 2.48, 0), (0.27, 0.25)), ((2.42, 2.2, 0), (0.21, 0.17))]
    brisket = [((1.1, 2.5, 0), 0.5), ((1.35, 1.98, 0), (0.3, 0.3))]
    tail = [((-2.0, 2.95, 0), 0.08), ((-2.12, 2.85, 0), 0.07), ((-2.16, 2.2, 0.01), 0.045), ((-2.18, 1.3, 0.02), 0.035), ((-2.18, 1.05, 0.02), 0.09), ((-2.18, 0.8, 0.02), 0.05)]
    udder = [((-0.4, 2.35, 0), 0.5), ((-0.9, 1.6, 0), (0.36, 0.3)), ((-1.0, 1.32, 0), (0.38, 0.25))]
    ch = [spine, jaw, brisket, tail, udder]
    for xt in (-1.15, -0.85):
        for s in (1, -1): ch.append([((-1.0, 1.32, 0), 0.2), ((xt, 1.05, 0.15 * s), 0.045), ((xt, 0.9, 0.15 * s), 0.032)])
    for s in (1, -1):
        ch.append(mirror([((-1.3, 2.55, 0), 0.4), ((-1.25, 3.0, 0.48), 0.17)], s))  # hook bone
        ch.append(mirror([((-1.75, 2.8, 0), 0.3), ((-1.95, 2.86, 0.2), 0.13)], s))  # pin bone
        ch.append(mirror([((1.1, 2.5, 0), 0.5), ((1.15, 1.75, 0.42), (0.24, 0.28)), ((1.18, 1.05, 0.4), 0.12), ((1.18, 0.55, 0.4), 0.09), ((1.2, 0.32, 0.4), 0.1), ((1.24, 0.17, 0.4), 0.09)], s))
        ch.append(mirror([((-1.3, 2.55, 0), 0.5), ((-1.35, 1.95, 0.48), (0.34, 0.42)), ((-1.55, 1.3, 0.44), 0.17), ((-1.72, 0.95, 0.42), 0.11), ((-1.56, 0.5, 0.4), 0.085), ((-1.5, 0.32, 0.4), 0.1), ((-1.48, 0.17, 0.4), 0.085)], s))
    def pf(P, N):
        x, y, z = P
        black, white = (24, 24, 26), (246, 245, 240)
        if -1.35 < x < -0.6 and y < 1.5 and abs(z) < 0.45: return (232, 170, 160)  # the udder
        if x < -2.05 and y < 1.15: return black  # the switch
        if x > 2.64: return mixc((90, 72, 74), (40, 34, 36), sm(0.2, 0.6, fbm((x * 14, y * 14, z * 14), 2) + 0.5))
        if x > 1.85:  # a black head with a white blaze down the face
            blaze = abs(z) < 0.05 + 0.05 * max(0.0, 2.6 - y) and N[0] > -0.1 and y < 2.95
            return white if blaze else black
        if y < 0.95: return white
        k = fbm((x * 0.75 + 4.2, y * 0.75 + 1.3, z * 0.75 + (2.0 if z > 0 else -2.0)), 3) - 0.16
        c = mixc(white, black, sm(-0.006, 0.006, k))
        return tuple(v * (0.95 + 0.08 * (fbm((x * 6, y * 6, z * 6), 2) + 0.5)) for v in c)
    skinmesh("cow body", ch, SKIN("cow", roughness=0.55, sheen=0.5), pf)
    hooves("hoof", (1.24, -1.48), 0.17, 0.4, 0.12, solid("hoof", '#2b2420', 0.35, coat=0.4))
    em = FIN("cow ears", roughness=0.7, sheen=0.4)
    for s in (1, -1):
        ear(f"ear {s}", (2.1, 2.86, 0.3 * s), (2.04, 2.82, 0.76 * s), 0.3, (1, 0, 0), em, (60, 50, 50), (24, 24, 26), cup=0.3, droop=(0, -0.05, 0))
        eye(f"cow eye {s}", (2.3, 2.74, 0.31 * s), 0.07, (0.35, 0.1, s), '#1a120c', (0.7, 0.55))
        ball2(f"nostril {s}", T(2.89, 2.1, 0.1 * s), 0.038, solid("nostril", '#1a1414', 0.5))

def horse(kind='horse'):
    """A bay (red brown, black mane, tail and lower legs): body about as long as the horse is tall, a long neck rising steeply, the head carried high."""
    spine = [((-1.55, 2.95, 0), (0.3, 0.3)), ((-1.3, 2.55, 0), (0.5, 0.65)), ((-0.6, 2.45, 0), (0.52, 0.72)), ((0.2, 2.45, 0), (0.5, 0.74)), ((0.75, 2.55, 0), (0.44, 0.68)), ((1.1, 2.85, 0), (0.36, 0.55)), ((1.45, 3.25, 0), (0.26, 0.4)), ((1.75, 3.62, 0), (0.2, 0.29)), ((1.95, 3.9, 0), (0.19, 0.2)), ((2.15, 3.78, 0), (0.2, 0.25)), ((2.4, 3.45, 0), (0.16, 0.19)), ((2.58, 3.2, 0), (0.15, 0.16)), ((2.63, 3.12, 0), (0.13, 0.12))]
    jaw = [((2.15, 3.78, 0), 0.22), ((2.05, 3.55, 0), (0.19, 0.17)), ((2.3, 3.3, 0), (0.12, 0.11))]
    ch = [spine, jaw]
    for s in (1, -1):
        ch.append(mirror([((0.75, 2.55, 0), 0.36), ((0.85, 1.95, 0.36), (0.2, 0.26)), ((0.9, 1.3, 0.36), 0.12), ((0.92, 1.08, 0.36), 0.11), ((0.92, 0.55, 0.36), 0.075), ((0.93, 0.4, 0.36), 0.085), ((1.0, 0.2, 0.36), 0.07)], s))
        ch.append(mirror([((-1.3, 2.55, 0), 0.36), ((-1.25, 2.05, 0.4), (0.3, 0.36)), ((-1.4, 1.55, 0.38), 0.16), ((-1.6, 1.15, 0.36), 0.1), ((-1.52, 0.55, 0.36), 0.075), ((-1.5, 0.4, 0.36), 0.085), ((-1.44, 0.2, 0.36), 0.07)], s))
        ch.append(mirror([((1.95, 3.9, 0), 0.15), ((1.93, 4.14, 0.1), 0.06), ((1.92, 4.3, 0.1), 0.015)], s))  # ears
    def pf(P, N):
        x, y, z = P
        c = mixc((118, 62, 34), (84, 40, 20), sm(-0.2, 0.7, N[1]))  # a bay: a deep red brown coat, darker along the back
        if y < 1.35: c = mixc(c, (26, 20, 18), sm(1.35, 1.0, y))  # black points: the lower legs
        if x > 2.4: c = mixc(c, (40, 30, 28), sm(2.4, 2.62, x))  # a dark muzzle
        if math.hypot(x - 2.22, y - 3.88) < 0.06 and N[0] > 0.2: c = (236, 230, 220)  # a small star
        return tuple(v * (0.93 + 0.12 * (fbm((x * 2.5, y * 2.5, z * 2.5), 3) + 0.5)) for v in c)
    def zf(P, N):  # a plains zebra: black stripes on white, upright on the body and neck, bending back over the rump, across the legs
        x, y, z = P
        white, black = (238, 234, 226), (22, 20, 20)
        if x > 2.45: return mixc((60, 52, 50), black, sm(2.45, 2.6, x))  # the dark muzzle
        w = fbm((x * 1.2, y * 1.2, z * 1.2), 2) * 0.6
        if y < 1.9 and abs(x - 0.9) < 0.3 or y < 1.9 and abs(x + 1.45) < 0.35: v = math.sin(y * 26 + w * 3)  # across the legs
        elif x < -0.8: v = math.sin((x * 0.55 - y * 0.85) * 16 + w * 4)  # the rump, sloping back
        elif x > 1.0: v = math.sin((x * 0.8 + y * 0.5) * 18 + w * 3)  # the neck and head
        else: v = math.sin(x * 15 + w * 4)  # the body, upright
        c = mixc(white, black, sm(-0.05, 0.25, v))
        return tuple(q * (0.95 + 0.08 * (fbm((x * 4, y * 4, z * 4), 2) + 0.5)) for q in c)
    zebra = kind == 'zebra'
    skinmesh(f"{kind} body", ch, SKIN(kind, roughness=0.5 if zebra else 0.4, sheen=0.4, coat=0.15 if zebra else 0.35), zf if zebra else pf)
    hoof = solid("hoof", '#2c2826', 0.45, coat=0.3)
    hm = FIN("horse hair", roughness=0.6, sheen=0.6)
    for s in (1, -1):
        for x in (1.04, -1.42):
            lathe(f"hoof {x} {s}", [(0, 0.085), (0.1, 0.1), (0.16, 0.11), (0.17, 0.001)], T(x, 0.17, 0.36 * s), (0, 0, -1), hoof, None, seg=20)
        eye(f"horse eye {s}", (2.2, 3.84, 0.19 * s), 0.06, (0.3, 0.05, s), '#1a100a', (0.7, 0.5))
        ball2(f"nostril {s}", T(2.72, 3.15, 0.07 * s), 0.035, solid("nostril", '#1e1612', 0.5))
    mane = []
    if zebra:  # a short stiff mane that stands up, striped like the neck
        for k in range(200):
            t = k / 199; zz = 0.025 * ((k % 3) - 1); p = (1.88 - t * 0.94, 4.02 - t * 0.8, zz); mane.append((p, (-0.25, 1.0, zz * 4)))
        strands("mane", mane, hm, (30, 26, 24), lambda k: 0.16 + 0.02 * math.sin(k * 2.3), r=0.03)
        tl = []
        for k in range(40):
            a = k * 2.39996; rr = 0.05 * math.sqrt((k + 0.5) / 40); tl.append(((-1.62 + rr * math.cos(a), 2.2, rr * math.sin(a)), (-0.1 + 0.6 * rr * math.cos(a), -1.0, rr * math.sin(a))))
        cone("tail", (-1.55, 2.95, 0), (-1.62, 2.15, 0), 0.05, solid("zebra tail", '#e8e4dc', 0.6), seg=10, bulge=0.3)
        strands("tail tuft", tl, hm, (22, 20, 20), lambda k: 0.55, r=0.04, seed=3)
        return
    for k in range(260):  # the mane lies flat down one side of the neck, as a real one does
        t = k / 259; zz = 0.03 * ((k % 3) - 1); p = (1.86 - t * 0.92, 4.06 - t * 0.78, zz); mane.append((p, (-0.3 + 0.1 * ((k % 5) - 2), -0.6, 0.75)))
    strands("mane", mane, hm, (22, 16, 14), lambda k: 0.34 + 0.08 * math.sin(k * 2.3), r=0.04)
    strands("forelock", [((1.98 + k * 0.01, 4.04, (k - 4) * 0.02), (0.7, -0.7, (k - 4) * 0.05)) for k in range(9)], hm, (22, 16, 14), lambda k: 0.28, r=0.035, seed=5)
    tl = []
    for k in range(120):
        a = k * 2.39996; rr = 0.1 * math.sqrt((k + 0.5) / 120); tl.append(((-1.6 + rr * math.cos(a), 2.9, rr * math.sin(a)), (-0.3 + 0.9 * rr * math.cos(a), -1.0, 1.6 * rr * math.sin(a))))
    strands("tail", tl, hm, (22, 16, 14), lambda k: 1.75 + 0.15 * math.sin(k * 1.7), r=0.08, seed=3)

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

# (v398) the domestic animals. Each body's measurements match its organs in web/labs/animals.js (MORE: F).
def whiskers(at, s, n=5, L=0.5, col='#eeeae4'):
    wm = solid("whisker", col, 0.4)
    for k in range(n):
        dy = (k - (n - 1) / 2) * 0.1
        cone(f"whisker {s} {k}", at, (at[0] - 0.12 - abs(dy) * 0.3, at[1] + dy, at[2] + L * s), 0.005, wm, seg=5, bulge=0.3)

def pig():
    """A Yorkshire pig: short and deep, short legs, big upright pointed ears, a flat round snout, a curly tail."""
    spine = [((-1.2, 1.55, 0), (0.28, 0.28)), ((-0.95, 1.45, 0), (0.56, 0.64)), ((-0.35, 1.42, 0), (0.63, 0.72)), ((0.35, 1.42, 0), (0.61, 0.7)), ((0.75, 1.47, 0), (0.53, 0.64)), ((1.1, 1.42, 0), (0.44, 0.52)), ((1.4, 1.4, 0), (0.39, 0.41)), ((1.66, 1.28, 0), (0.31, 0.31)), ((1.84, 1.17, 0), (0.21, 0.2)), ((1.9, 1.14, 0), (0.18, 0.17))]
    jowl = [((1.1, 1.42, 0), 0.4), ((1.3, 1.12, 0), (0.36, 0.28))]
    tail = [((-1.2, 1.55, 0), 0.05), ((-1.38, 1.64, 0), 0.04), ((-1.48, 1.74, 0.06), 0.032), ((-1.42, 1.84, 0.12), 0.03), ((-1.34, 1.76, 0.1), 0.028), ((-1.4, 1.68, 0.04), 0.025), ((-1.5, 1.66, 0.0), 0.02)]
    ch = [spine, jowl, tail]
    for s in (1, -1):
        ch.append(mirror([((0.6, 1.44, 0), 0.4), ((0.65, 0.85, 0.32), (0.2, 0.22)), ((0.68, 0.45, 0.32), 0.11), ((0.7, 0.2, 0.32), 0.09)], s))
        ch.append(mirror([((-0.85, 1.45, 0), 0.4), ((-0.9, 0.95, 0.34), (0.26, 0.32)), ((-0.95, 0.5, 0.34), 0.11), ((-0.88, 0.2, 0.34), 0.09)], s))
    def pf(P, N):
        x, y, z = P
        if x > 1.96 and N[0] > 0.5: return (222, 128, 128)  # the snout's flat end
        c = mixc((246, 204, 194), (236, 176, 166), sm(0.2, 0.9, N[1]))
        if y < 0.35: c = mixc(c, (210, 150, 140), 0.5)
        if 1.3 < x < 2.1 and y < 1.3: c = mixc(c, (232, 160, 152), 0.4)
        return tuple(v * (0.95 + 0.08 * (fbm((x * 5, y * 5, z * 5), 3) + 0.5)) for v in c)
    skinmesh("pig body", ch, SKIN("pig", roughness=0.6, sheen=0.5), pf)
    hoof = solid("hoof", '#6a5450', 0.4, coat=0.3)
    for s in (1, -1):
        for x in (0.72, -0.86):
            for t in (1, -1):  # cloven: two toes, and two small dew claws behind
                cone(f"toe {x} {s} {t}", (x + 0.02, 0.16, 0.32 * s + t * 0.045), (x + 0.14, 0.0, 0.32 * s + t * 0.05), 0.055, hoof, seg=12, bulge=0.5)
                ball2(f"dew {x} {s} {t}", T(x - 0.08, 0.2, 0.32 * s + t * 0.06), 0.025, hoof)
    em = FIN("pig ears", roughness=0.6, sheen=0.4)
    for s in (1, -1):
        ear(f"ear {s}", (1.36, 1.74, 0.19 * s), (1.54, 2.2, 0.35 * s), 0.34, norm((1, 0, -0.25 * s)), em, (236, 160, 150), (246, 196, 186), cup=0.35, shape='point', droop=(0.08, 0, 0))
        eye(f"pig eye {s}", (1.62, 1.52, 0.305 * s), 0.045, (0.4, 0.15, s), '#3a2416', (0.7, 0.7))
        ball2(f"nostril {s}", T(2.075, 1.15, 0.065 * s), 0.035, solid("nostril", '#6a3030', 0.5))
    lathe("snout disc", [(0, 0.17), (0.03, 0.19), (0.06, 0.185), (0.085, 0.15)], T(1.98, 1.14, 0), (1, 0, 0), solid("snout", '#e2948e', 0.45, coat=0.2), None, seg=32)

def dog():
    spine = [((-1.62, 2.02, 0), (0.24, 0.24)), ((-1.35, 2.0, 0), (0.42, 0.46)), ((-0.7, 1.98, 0), (0.4, 0.44)), ((0.1, 1.98, 0), (0.46, 0.56)), ((0.65, 2.0, 0), (0.46, 0.6)), ((1.05, 2.22, 0), (0.38, 0.46)), ((1.4, 2.6, 0), (0.29, 0.33)), ((1.64, 2.9, 0), (0.25, 0.27)), ((1.86, 2.92, 0), (0.24, 0.25)), ((2.08, 2.82, 0), (0.17, 0.17)), ((2.34, 2.74, 0), (0.14, 0.13)), ((2.46, 2.72, 0), (0.11, 0.1))]
    jaw = [((1.86, 2.92, 0), 0.22), ((1.95, 2.72, 0), (0.17, 0.13)), ((2.3, 2.63, 0), (0.1, 0.07))]
    tail = [((-1.62, 2.02, 0), 0.1), ((-1.9, 2.08, 0), 0.08), ((-2.3, 1.9, 0.0), 0.065), ((-2.6, 1.55, 0.02), 0.045), ((-2.72, 1.28, 0.03), 0.025)]
    ch = [spine, jaw, tail]
    for s in (1, -1):
        ch.append(mirror([((0.65, 2.0, 0), 0.3), ((0.75, 1.55, 0.3), (0.18, 0.22)), ((0.72, 0.95, 0.3), 0.105), ((0.74, 0.3, 0.3), 0.078), ((0.8, 0.12, 0.3), 0.08), ((0.92, 0.06, 0.3), (0.1, 0.065))], s))
        ch.append(mirror([((-1.35, 2.0, 0), 0.3), ((-1.3, 1.55, 0.32), (0.23, 0.28)), ((-1.08, 1.05, 0.32), 0.13), ((-1.45, 0.6, 0.32), 0.08), ((-1.4, 0.16, 0.32), 0.075), ((-1.28, 0.06, 0.32), (0.1, 0.065))], s))
    def pf(P, N):
        x, y, z = P
        c = mixc((236, 206, 150), (204, 150, 82), sm(-0.3, 0.5, N[1] + (y - 1.9) * 0.6))
        return tuple(v * (0.93 + 0.12 * (fbm((x * 3, y * 3, z * 3), 3) + 0.5)) for v in c)
    skinmesh("dog body", ch, SKIN("dog", roughness=0.8, sheen=0.7), pf)
    em = FIN("dog ears", roughness=0.8, sheen=0.6)
    for s in (1, -1):
        ear(f"ear {s}", (1.66, 3.1, 0.27 * s), (1.8, 2.64, 0.4 * s), 0.34, norm((1, 0, 0)), em, (176, 122, 62), (160, 108, 52), cup=0.15)
        eye(f"dog eye {s}", (2.04, 2.98, 0.15 * s), 0.05, (0.8, 0.1, 0.45 * s), '#3a2210', (0.72, 0.72))
        for k in range(4):
            ball2(f"toe {s} {k}", T(1.03, 0.03, 0.3 * s + (k - 1.5) * 0.045), 0.02, solid("claw", '#2a2420', 0.4))
    ball2("dog nose", T(2.55, 2.74, 0), 0.085, solid("dog nose", '#1c1816', 0.3, coat=0.8))

def cat(kind='cat'):
    big = kind in ('tiger', 'lion')
    spine = [((-1.45, 1.62, 0), (0.22, 0.22)), ((-1.25, 1.6, 0), (0.34, 0.38)), ((-0.5, 1.55, 0), (0.33, 0.37)), ((0.3, 1.56, 0), (0.35, 0.42)), ((0.75, 1.66, 0), (0.31, 0.38)), ((1.08, 1.94, 0), (0.22, 0.24)), ((1.3, 2.1, 0), (0.25, 0.24)), ((1.52, 2.1, 0), (0.23, 0.21)), ((1.7, 2.0, 0), (0.14, 0.12)), ((1.78, 1.98, 0), (0.09, 0.08))]
    cheeks = [((1.52, 2.1, 0), 0.2), ((1.56, 1.98, 0), (0.24, 0.13))]
    tail = [((-1.45, 1.62, 0), 0.07), ((-1.8, 1.7, 0), 0.07), ((-2.2, 1.9, 0), 0.065), ((-2.45, 2.3, 0), 0.06), ((-2.45, 2.7, 0), 0.055), ((-2.3, 2.95, 0), 0.045), ((-2.18, 3.0, 0), 0.035)]
    if big:  # a big cat carries its long tail low, curving up at the end
        tail = [((-1.45, 1.62, 0), 0.08), ((-1.8, 1.5, 0), 0.075), ((-2.15, 1.1, 0.02), 0.065), ((-2.35, 0.7, 0.04), 0.055), ((-2.6, 0.55, 0.05), 0.05), ((-2.85, 0.68, 0.05), 0.045)]
    ch = [spine, cheeks, tail]
    k1 = 1.3 if big else 1.0  # heavier legs and big paws
    th = lambda r: tuple(v * k1 for v in r) if isinstance(r, tuple) else r * k1
    for s in (1, -1):
        ch.append(mirror([(p, th(r)) for p, r in [((0.3, 1.56, 0), 0.25), ((0.45, 1.2, 0.24), (0.15, 0.17)), ((0.48, 0.6, 0.24), 0.08), ((0.5, 0.12, 0.24), 0.065), ((0.6, 0.05, 0.24), (0.075, 0.05))]], s))
        ch.append(mirror([(p, th(r)) for p, r in [((-1.25, 1.6, 0), 0.25), ((-1.15, 1.2, 0.26), (0.18, 0.23)), ((-0.86, 0.8, 0.26), 0.1), ((-1.25, 0.45, 0.26), 0.065), ((-1.2, 0.1, 0.26), 0.06), ((-1.08, 0.05, 0.26), (0.075, 0.05))]], s))
    def tf(P, N):  # a Bengal tiger: orange, white belly, cheeks and eye spots, narrow black stripes, a black ringed tail tip
        x, y, z = P
        sg = 1 if z > 0 else -1
        pale = 1 - sm(-0.6, -0.1, N[1]) if y > 0.95 else 1 - sm(-0.6, 0.0, N[2] * sg)  # the belly, and the inside of the legs
        c = mixc((214, 110, 34), (242, 236, 224), pale)
        if x > 1.72: return (196, 140, 130) if N[0] > 0.6 and y < 2.02 else (240, 234, 222)
        if x > 1.4 and (y < 2.0 or abs(z) > 0.17): c = mixc(c, (242, 236, 224), 0.8)  # white cheeks
        w = fbm((x * 1.6, y * 1.6, z * 1.6), 2)
        if x < -1.5: v = math.sin(math.hypot(x + 1.45, y - 1.6) * 22 + w * 2)  # rings down the tail
        elif x > 1.2: v = math.sin(y * 30 + abs(z) * 14 + w * 3)
        else: v = math.sin(x * 11 + w * 5 + abs(z) * 3)
        c = mixc(c, (20, 16, 14), sm(0.55, 0.8, v) * (1 - pale))
        if x < -2.7: c = (20, 16, 14)
        return tuple(q * (0.93 + 0.12 * (fbm((x * 5, y * 5, z * 5), 2) + 0.5)) for q in c)
    def lf(P, N):  # a lion: tawny, paler below, a black tip to the tail
        x, y, z = P
        sg = 1 if z > 0 else -1
        pale = 1 - sm(-0.6, -0.1, N[1]) if y > 0.95 else 1 - sm(-0.6, 0.0, N[2] * sg)
        c = mixc((190, 140, 80), (230, 206, 164), pale * 0.8)
        if x > 1.72: return (120, 80, 70) if N[0] > 0.6 and y < 2.02 else (232, 214, 182)
        if x < -2.7: c = (40, 28, 20)
        return tuple(q * (0.93 + 0.12 * (fbm((x * 4, y * 4, z * 4), 2) + 0.5)) for q in c)
    def pf(P, N):
        x, y, z = P
        c = mixc((236, 228, 214), (150, 132, 110), sm(-0.4, 0.3, N[1] + (y - 1.5) * 0.7))
        if x > 1.75: return (214, 150, 150)
        stripe = math.sin(x * 9 + 2.5 * fbm((x * 1.5, y * 1.5, z * 1.5), 2) * 3 + abs(z) * 2) if x < 1.2 else math.sin(y * 22 + abs(z) * 10)
        c = mixc(c, (60, 48, 38), 0.8 * sm(0.3, 0.75, stripe) * sm(-0.2, 0.3, N[1] + (y - 1.3) * 0.5))
        return tuple(v * (0.93 + 0.12 * (fbm((x * 5, y * 5, z * 5), 2) + 0.5)) for v in c)
    skinmesh(f"{kind} body", ch, SKIN(kind, roughness=0.8, sheen=0.7), {'tiger': tf, 'lion': lf}.get(kind, pf))
    em = FIN(f"{kind} ears", roughness=0.7, sheen=0.5)
    for s in (1, -1):
        if big:  # round ears (a tiger's black behind, with a white spot)
            ear(f"ear {s}", (1.3, 2.26, 0.17 * s), (1.3, 2.46, 0.25 * s), 0.2, norm((1, 0, -0.3 * s)), em, (236, 226, 212), (30, 24, 20) if kind == 'tiger' else (150, 104, 60), cup=0.35)
            eye(f"{kind} eye {s}", (1.63, 2.16, 0.115 * s), 0.05, (0.85, 0.08, 0.45 * s), '#c89030', (0.45, 0.45))
        else:
            ear(f"ear {s}", (1.32, 2.26, 0.15 * s), (1.36, 2.6, 0.22 * s), 0.22, norm((1, 0, -0.4 * s)), em, (226, 170, 160), (120, 104, 88), cup=0.3, shape='point')
            eye(f"cat eye {s}", (1.63, 2.16, 0.115 * s), 0.055, (0.85, 0.08, 0.45 * s), '#b8c040', (0.22, 0.85))
        whiskers((1.76, 1.97, 0.07 * s), s, n=4, L=0.45)
    if kind == 'lion':  # a male's mane: thick around the head, down the neck and chest
        hm = FIN("lion mane", roughness=0.85, sheen=0.6); roots = []
        random.seed(7)
        for k in range(900):  # it grows from around the face and down the neck, and falls back and down
            a = random.random() * math.pi * 2; t = random.random() ** 0.7
            cx, cy = 1.36 - t * 0.6, 2.12 - t * 0.38; r = 0.2 + 0.08 * t
            p = (cx, cy + r * math.cos(a) * 0.95, r * math.sin(a))
            roots.append((p, (-0.9, math.cos(a) * 0.45 - 0.35, math.sin(a) * 0.55)))
        strands("mane", roots, hm, (104, 64, 32), lambda k: 0.4 + 0.2 * ((k * 37) % 11) / 11, r=0.045, seed=7)

def sheep():
    spine = [((-1.6, 2.1, 0), (0.3, 0.3)), ((-1.35, 2.05, 0), (0.56, 0.62)), ((-0.4, 2.0, 0), (0.6, 0.66)), ((0.5, 2.02, 0), (0.58, 0.64)), ((0.95, 2.15, 0), (0.48, 0.55)), ((1.3, 2.5, 0), (0.3, 0.34)), ((1.55, 2.75, 0), (0.2, 0.24)), ((1.8, 2.6, 0), (0.15, 0.18)), ((1.96, 2.44, 0), (0.11, 0.12)), ((2.02, 2.4, 0), (0.09, 0.09))]
    tail = [((-1.6, 2.1, 0), 0.12), ((-1.85, 1.9, 0), 0.1), ((-1.9, 1.62, 0), 0.07)]
    ch = [spine, tail]
    for s in (1, -1):
        ch.append(mirror([((0.5, 2.02, 0), 0.4), ((0.6, 1.4, 0.3), (0.18, 0.2)), ((0.62, 0.9, 0.3), 0.07), ((0.63, 0.4, 0.3), 0.055), ((0.65, 0.12, 0.3), 0.05)], s))
        ch.append(mirror([((-1.35, 2.05, 0), 0.4), ((-1.3, 1.45, 0.32), (0.2, 0.24)), ((-1.15, 1.0, 0.32), 0.08), ((-1.4, 0.55, 0.32), 0.055), ((-1.35, 0.12, 0.32), 0.05)], s))
    wool = lambda P: P[0] < 1.3 and P[1] > 1.25
    def pf(P, N):
        x, y, z = P
        if not wool(P): return mixc((52, 44, 40), (36, 30, 28), sm(0.2, 0.9, y))
        c = (236, 228, 210)
        return tuple(v * (0.84 + 0.22 * (fbm((x * 9, y * 9, z * 9), 3) + 0.5)) for v in c)
    def wb(P, N):
        if not wool(P): return 0
        x, y, z = P
        return 0.05 * sm(1.22, 1.4, y) * sm(1.32, 1.1, x) * (0.6 + fbm((x * 11, y * 11, z * 11), 2) * 1.4)
    skinmesh("sheep body", ch, SKIN("sheep", roughness=0.95, sheen=0.8), pf, bump=wb)
    hooves("hoof", (0.65, -1.35), 0.12, 0.31, 0.07, solid("hoof", '#2a2420', 0.35, coat=0.3))
    em = FIN("sheep ears", roughness=0.7, sheen=0.4)
    for s in (1, -1):
        ear(f"ear {s}", (1.52, 2.86, 0.17 * s), (1.46, 2.82, 0.48 * s), 0.16, norm((1, 0, 0)), em, (90, 70, 66), (40, 34, 32), cup=0.25)
        eye(f"sheep eye {s}", (1.7, 2.78, 0.17 * s), 0.04, (0.4, 0.1, s), '#b88a30', (0.8, 0.3))

def goat():
    spine = [((-1.5, 2.1, 0), (0.22, 0.22)), ((-1.3, 2.08, 0), (0.4, 0.48)), ((-0.4, 2.0, 0), (0.46, 0.55)), ((0.45, 2.02, 0), (0.44, 0.56)), ((0.9, 2.2, 0), (0.36, 0.44)), ((1.25, 2.6, 0), (0.24, 0.28)), ((1.48, 2.9, 0), (0.19, 0.22)), ((1.72, 2.75, 0), (0.15, 0.17)), ((1.9, 2.56, 0), (0.1, 0.11)), ((1.97, 2.5, 0), (0.085, 0.085))]
    tail = [((-1.5, 2.1, 0), 0.07), ((-1.65, 2.3, 0), 0.06), ((-1.7, 2.45, 0), 0.04)]
    ch = [spine, tail]
    for s in (1, -1):
        ch.append(mirror([((0.45, 2.02, 0), 0.3), ((0.55, 1.45, 0.27), (0.15, 0.18)), ((0.57, 0.95, 0.27), 0.065), ((0.58, 0.4, 0.27), 0.05), ((0.6, 0.12, 0.27), 0.045)], s))
        ch.append(mirror([((-1.3, 2.08, 0), 0.3), ((-1.25, 1.5, 0.28), (0.18, 0.22)), ((-1.1, 1.05, 0.28), 0.075), ((-1.35, 0.55, 0.28), 0.05), ((-1.3, 0.12, 0.28), 0.045)], s))
    def pf(P, N):
        x, y, z = P
        c = mixc((170, 118, 72), (120, 72, 38), sm(-0.3, 0.6, N[1]))
        if y < 0.95: c = mixc(c, (34, 28, 24), sm(0.95, 0.7, y))
        if abs(z) < 0.07 and N[1] > 0.6 and x < 1.2: c = mixc(c, (40, 30, 24), 0.8)
        if x > 1.5 and abs(z) > 0.06 and abs(z) < 0.12 and N[0] > -0.3: c = mixc(c, (40, 30, 24), 0.6)
        return tuple(v * (0.92 + 0.14 * (fbm((x * 4, y * 4, z * 4), 3) + 0.5)) for v in c)
    skinmesh("goat body", ch, SKIN("goat", roughness=0.75, sheen=0.6), pf)
    hooves("hoof", (0.6, -1.3), 0.12, 0.27, 0.065, solid("hoof", '#2a2420', 0.35, coat=0.3))
    em = FIN("goat ears", roughness=0.7, sheen=0.4)
    hm = FIN("goat hair", roughness=0.8, sheen=0.5)
    horn = solid("horn", '#6a5a48', 0.45, coat=0.2)
    for s in (1, -1):
        ear(f"ear {s}", (1.42, 2.98, 0.16 * s), (1.36, 2.88, 0.44 * s), 0.15, norm((1, 0, 0)), em, (200, 160, 130), (150, 100, 62), cup=0.3)
        eye(f"goat eye {s}", (1.62, 2.88, 0.16 * s), 0.042, (0.4, 0.1, s), '#c89a30', (0.85, 0.22))
        cone(f"horn {s}", (1.46, 3.06, 0.09 * s), (1.16, 3.38, 0.16 * s), 0.05, horn, seg=12, bulge=0.5)
    strands("beard", [((1.84 - (k % 4) * 0.03, 2.45, ((k // 4) - 2.5) * 0.018), (-0.15, -1.0, ((k // 4) - 2.5) * 0.04)) for k in range(24)], hm, (70, 52, 36), lambda k: 0.3 + 0.06 * math.sin(k * 1.7), r=0.014)

def rabbit():
    spine = [((-1.4, 1.28, 0), (0.18, 0.18)), ((-0.95, 1.15, 0), (0.6, 0.6)), ((-0.3, 1.24, 0), (0.54, 0.58)), ((0.3, 1.3, 0), (0.44, 0.5)), ((0.65, 1.55, 0), (0.32, 0.34)), ((0.95, 1.8, 0), (0.3, 0.3)), ((1.22, 1.75, 0), (0.25, 0.23)), ((1.42, 1.63, 0), (0.18, 0.16)), ((1.52, 1.58, 0), (0.1, 0.1))]
    ch = [spine]
    for s in (1, -1):
        ch.append(mirror([((-0.95, 1.15, 0), 0.5), ((-0.75, 0.72, 0.42), (0.27, 0.33)), ((-1.12, 0.3, 0.42), 0.1), ((-1.08, 0.1, 0.42), 0.085), ((-0.6, 0.07, 0.42), (0.1, 0.07)), ((-0.36, 0.06, 0.42), 0.065)], s))
        ch.append(mirror([((0.3, 1.3, 0), 0.3), ((0.45, 0.9, 0.24), 0.12), ((0.5, 0.4, 0.24), 0.07), ((0.55, 0.1, 0.24), 0.06), ((0.68, 0.06, 0.24), (0.08, 0.06))], s))
    def pf(P, N):
        x, y, z = P
        if x < -1.42: return (240, 236, 228)
        c = mixc((230, 216, 196), (140, 108, 76), sm(-0.4, 0.3, N[1] + (y - 1.0) * 0.7))
        if x > 1.5: return (196, 150, 140)
        return tuple(v * (0.9 + 0.16 * (fbm((x * 6, y * 6, z * 6), 3) + 0.5)) for v in c)
    skinmesh("rabbit body", ch, SKIN("rabbit", roughness=0.85, sheen=0.8), pf)
    ball2("tail", T(-1.55, 1.3, 0), 0.16, FIN("rabbit tail", roughness=0.9, sheen=0.8))
    em = FIN("rabbit ears", roughness=0.75, sheen=0.6)
    for s in (1, -1):
        ear(f"ear {s}", (0.9, 2.04, 0.12 * s), (0.66, 3.0, 0.22 * s), 0.3, norm((1, 0, 0.2 * s)), em, (220, 170, 160), (140, 108, 78), cup=0.35, droop=(-0.1, 0, 0.05 * s))
        eye(f"rabbit eye {s}", (1.14, 1.9, 0.235 * s), 0.07, (0.2, 0.15, s), '#2a1408', (0.8, 0.8))
        whiskers((1.5, 1.56, 0.08 * s), s, n=4, L=0.4)

def chicken():
    """A hen, the same size and placing as the sparrow (the bird's organs, in animals.js, fit both)."""
    spine = [((-0.95, 1.05, 0), (0.3, 0.26)), ((-0.6, 0.95, 0), (0.5, 0.5)), ((-0.1, 0.88, 0), (0.58, 0.66)), ((0.35, 0.98, 0), (0.52, 0.62)), ((0.72, 1.25, 0), 0.4), ((0.95, 1.6, 0), 0.3), ((1.1, 1.92, 0), (0.24, 0.26)), ((1.3, 1.98, 0), (0.17, 0.18)), ((1.4, 1.96, 0), (0.1, 0.09))]
    ch = [spine]
    for s in (1, -1):
        ch.append(mirror([((-0.1, 0.88, 0), 0.34), ((0.02, 0.5, 0.24), 0.24), ((0.12, 0.18, 0.24), 0.09), ((0.15, -0.1, 0.24), 0.06), ((0.16, -0.45, 0.24), 0.05)], s))
        for a, L in ((-0.45, 0.34), (0.0, 0.38), (0.45, 0.34), (math.pi, 0.2)):
            ch.append(mirror([((0.16, -0.45, 0.24), 0.045), ((0.16 + math.cos(a) * L, -0.49, 0.24 + math.sin(a) * L), 0.025)], s))
    def pf(P, N):
        x, y, z = P
        if y < 0.25: return (224, 182, 70)
        c = mixc((150, 84, 36), (186, 112, 50), sm(-0.2, 0.5, N[1]))
        if x > 0.8 and y > 1.3: c = mixc(c, (214, 150, 60), sm(1.3, 1.7, y))
        return tuple(v * (0.88 + 0.2 * (fbm((x * 8, y * 8, z * 8), 2) + 0.5)) for v in c)
    skinmesh("hen body", ch, SKIN("chicken", roughness=0.85, sheen=0.6), pf)
    fm = FIN("hen feathers", roughness=0.8, sheen=0.4)
    for s in (1, -1):
        for k in range(9):
            r0 = (0.45 - k * 0.06, 1.25 - k * 0.012, (0.64 - k * 0.01) * s); tip = (-0.9 + k * 0.05, 1.1, (0.44 + k * 0.01) * s)
            feather(f"wing {s} {k}", r0, tip, 0.11, norm((0, 0.4, 1.0 * s)), fm, ((70, 40, 20), (140, 80, 36), (180, 110, 50)), curl=0.12)
        eye(f"hen eye {s}", (1.24, 2.04, 0.16 * s), 0.045, (0.2, 0.1, s), '#c88a20', (0.6, 0.6))
        sheet(f"wattle {s}", [[(1.3, 1.82, 0.04 * s), (1.36, 1.82, 0.04 * s)], [(1.28, 1.64, 0.05 * s), (1.38, 1.66, 0.05 * s)]], FIN("hen comb", roughness=0.5, coat=0.3), lambda t, u, p: (200, 40, 36))
    # the comb: a row of rounded points along the top of the head
    cm = FIN("hen comb", roughness=0.5, coat=0.3)
    rows = [[(1.05 + j * 0.06, 2.12 + (0.0 if i == 0 else 0.1 + 0.05 * math.cos(j * math.pi)), 0) for j in range(7)] for i in range(2)]
    sheet("comb", rows, cm, lambda t, u, p: (206, 40, 36))
    for k, a in enumerate((-0.35, -0.2, -0.05, 0.1, 0.25, 0.4)):
        feather(f"tail {k}", (-0.85, 1.15, a * 0.3), (-1.3, 1.75 + abs(a) * 0.2, a * 0.9), 0.1, (0, 0, 1), fm, ((30, 30, 26), (40, 50, 40), (70, 60, 40)), curl=0.05)
    bk = solid("beak", '#e0b040', 0.3, coat=0.5)
    cone("beak top", (1.4, 1.98, 0), (1.6, 1.92, 0), 0.07, bk, seg=20)
    cone("beak bottom", (1.39, 1.93, 0), (1.54, 1.9, 0), 0.05, bk, seg=20)

KINDS = {'frog': frog, 'fish': fish, 'bird': bird, 'worm': worm, 'rat': rat, 'cow': cow, 'horse': horse, 'shark': shark, 'snake': snake,
         'pig': pig, 'dog': dog, 'cat': cat, 'sheep': sheep, 'goat': goat, 'rabbit': rabbit, 'chicken': chicken,
         'zebra': lambda: horse('zebra'), 'tiger': lambda: cat('tiger'), 'lion': lambda: cat('lion')}
if __name__ == '__main__':
    todo = [a for a in sys.argv[1:] if a in KINDS] or list(KINDS)
    for k in todo:
        reset(); KINDS[k]()
        for o in bpy.data.objects: o.select_set(True)
        path = os.path.join(OUT, f'animal-{k}.glb'); export(path)
        print('wrote', path, os.path.getsize(path) // 1024, 'K')
