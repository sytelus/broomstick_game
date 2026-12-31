"""Author the courier mesh, deformation rig and clips; tested in Blender 4.3.2.

Run from any directory:
    blender --background --python tools/build-rider.py

No external images, models, add-ons or reference video are needed. Coordinates in
the authoring functions use the game's Y-up, forward -Z convention; conversion to
Blender Z-up happens only at the mesh/armature boundary. See the asset README.
"""

import bpy
import math
import json
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/models/rider"
OUT.mkdir(parents=True, exist_ok=True)
TAU = math.tau

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version = 0
for block in list(bpy.data.materials):
    bpy.data.materials.remove(block)


def point(p):
    return Vector((p[0], -p[2], p[1]))


def game(p):
    return (p.x, p.z, -p.y)


def mix(a, b, t):
    return tuple(x * (1 - t) + y * t for x, y in zip(a, b))


def clamp(x, low=0, high=1):
    return min(high, max(low, x))


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def material(name, color):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 1
    shader.inputs["Specular IOR Level"].default_value = 0.12
    # The runtime's soft toon material also uses this vertex-color attribute.
    attr = m.node_tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Paint"
    m.node_tree.links.new(attr.outputs["Color"], shader.inputs["Base Color"])
    return m


COLORS = {
    "Navy cloth": (0.036, 0.076, 0.225),
    "Warm skin": (0.82, 0.57, 0.36),
    "Chestnut hair": (0.052, 0.029, 0.022),
    "Scarlet ribbon": (0.56, 0.027, 0.034),
    "Canvas": (0.59, 0.345, 0.15),
    "Canvas piping": (0.27, 0.135, 0.055),
    "Painted details": (0.018, 0.012, 0.017),
    "Shoes": (0.32, 0.043, 0.05),
}
MATERIALS = {name: material(name, color) for name, color in COLORS.items()}
objects = []


def mesh(name, vertices, faces, mat, weights, subdivision=0, paint=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata([point(v) for v in vertices], [], faces)
    data.update()
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    if subdivision:
        modifier = ob.modifiers.new("Authored smooth surface", "SUBSURF")
        modifier.levels = subdivision
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    # Recalculate orientation once, in the authoring step, never each game frame.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    ob.data.materials.append(MATERIALS[mat])
    for polygon in ob.data.polygons:
        polygon.use_smooth = True
    # Adding the first deform layer may reallocate Blender's mesh storage. Work
    # from plain coordinates, then create colors after all vertex groups exist.
    positions = [game(vertex.co) for vertex in ob.data.vertices]
    for index, p in enumerate(positions):
        w = weights(p) if callable(weights) else {weights: 1}
        total = sum(w.values()) or 1
        for bone, value in sorted(w.items(), key=lambda item: -item[1])[:4]:
            if value < 0.001:
                continue
            group = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
            group.add([index], value / total, "REPLACE")
    color = ob.data.color_attributes.new(name="Paint", type="FLOAT_COLOR", domain="POINT")
    for index, p in enumerate(positions):
        rgb = paint(p) if paint else COLORS[mat]
        color.data[index].color = (*rgb, 1)
    ob.select_set(False)
    objects.append(ob)
    return ob


def surface(name, rows, sides, fn, mat, weights, subdivision=0, paint=None, cap=False):
    vertices = [fn(row / rows, side / sides * TAU)
                for row in range(rows + 1) for side in range(sides)]
    faces = []
    for row in range(rows):
        for side in range(sides):
            a = row * sides + side
            b = row * sides + (side + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    if cap:
        faces.extend([tuple(reversed(range(sides))), tuple(rows * sides + i for i in range(sides))])
    return mesh(name, vertices, faces, mat, weights, subdivision, paint)


def ellipsoid(name, center, radius, mat, bone, paint=None, shape=None):
    def fn(v, a):
        latitude = 0.003 + v * (math.pi - 0.006)
        p = (math.sin(latitude) * math.cos(a), math.cos(latitude), math.sin(latitude) * math.sin(a))
        if shape:
            p = shape(p)
        return tuple(center[i] + radius[i] * p[i] for i in range(3))
    return surface(name, 12, 24, fn, mat, bone, 1 if name == "Shaped head" else 0, paint, cap=True)


def tube(name, points, radius, mat, weights, sides=6):
    vectors = [Vector(p) for p in points]
    vertices = []
    for i, p in enumerate(vectors):
        tangent = (vectors[min(i + 1, len(vectors) - 1)] - vectors[max(0, i - 1)]).normalized()
        normal = tangent.cross(Vector((0, 0, 1)))
        if normal.length < 0.01:
            normal = tangent.cross(Vector((0, 1, 0)))
        normal.normalize()
        bitangent = tangent.cross(normal).normalized()
        for j in range(sides):
            a = j / sides * TAU
            vertices.append(p + radius * (normal * math.cos(a) + bitangent * math.sin(a)))
    faces = [(i * sides + j, i * sides + (j + 1) % sides,
              (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j)
             for i in range(len(points) - 1) for j in range(sides)]
    return mesh(name, vertices, faces, mat, weights, 1)


# The dress is a single connected surface, including the sleeve openings. Its
# shape is fitted around a seated pelvis, rather than a standing dress bent later.
RINGS = [
    (-0.53, .53, .38, .31), (-.45, .55, .40, .29), (-.28, .54, .39, .23),
    (-.06, .52, .39, .17), (.17, .49, .39, .10), (.39, .44, .36, .05),
    (.60, .37, .30, .01), (.78, .305, .245, -.02),
    (.94, .29, .235, -.065), (1.10, .30, .24, -.105),
    (1.23, .32, .245, -.15), (1.35, .32, .235, -.20),
    (1.45, .28, .22, -.235), (1.53, .21, .18, -.25),
    (1.58, .145, .135, -.255),
]
SIDES = 48
vertices = []
for row, (y, rx, rz, z) in enumerate(RINGS):
    skirt = 1 - smooth(.45, .95, y)
    hem = 1 - smooth(-.50, .15, y)
    for side in range(SIDES):
        a = side / SIDES * TAU
        back = max(0, math.sin(a))
        fold = (math.sin(a * 5 + y * 2.1) * .052 + math.sin(a * 9 - y) * .011) * skirt
        lift = (back ** 8 * .28 + .15 * math.sin(a * 2 + .65) + .07 * math.sin(a * 3 - .5)) * hem
        vertices.append((math.cos(a) * (rx + fold) + skirt * .025 - hem * .09,
                         y + lift + .35 * (1 - smooth(-.3, .3, y)),
                         z + math.sin(a) * (rz + fold) + hem * .10))
faces = []
for row in range(len(RINGS) - 1):
    for side in range(SIDES):
        # Four columns, three rows on either side become real armholes.
        hole = 9 <= row < 12 and ((side + 2) % SIDES < 4 or 22 <= side < 26)
        if not hole:
            a = row * SIDES + side
            b = row * SIDES + (side + 1) % SIDES
            faces.append((a, b, b + SIDES, a + SIDES))

for sign, center_col in [(1, 0), (-1, 24)]:
    lo, hi = center_col - 2, center_col + 2
    coords = [(9, c) for c in range(lo, hi + 1)]
    coords += [(r, hi) for r in range(10, 13)]
    coords += [(12, c) for c in range(hi - 1, lo - 1, -1)]
    coords += [(r, lo) for r in range(11, 9, -1)]
    boundary = [r * SIDES + c % SIDES for r, c in coords]
    start = [Vector(vertices[i]) for i in boundary]
    center = sum(start, Vector()) / len(start)
    cuff = Vector((sign * .42, 1.00, -.52))
    axis = (cuff - center).normalized()
    u = axis.cross(Vector((0, 1, 0))).normalized()
    v = axis.cross(u).normalized()
    previous = boundary
    for step in range(1, 5):
        t = step / 4
        ring = []
        for i, p in enumerate(start):
            # Preserve ordering of the irregular armhole in the elliptical cuff.
            a = math.atan2((p - center).dot(v), (p - center).dot(u))
            target = cuff + u * (.145 * math.cos(a)) + v * (.145 * math.sin(a))
            q = p.lerp(target, t)
            q += (u * math.cos(a) + v * math.sin(a)) * math.sin(t * math.pi) * .018
            ring.append(len(vertices))
            vertices.append(tuple(q))
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            faces.append((previous[i], previous[j], ring[j], ring[i]))
        previous = ring


def dress_weights(p):
    x, y, z = p
    if abs(x) > .29 and y > .91 and z < -.20:
        side = "L" if x > 0 else "R"
        blend = smooth(.27, .41, abs(x))
        return {"Chest": 1 - blend, "UpperArm." + side: blend}
    if y > .81:
        blend = smooth(.82, 1.3, y)
        return {"Pelvis": 1 - blend, "Chest": blend}
    a = (math.atan2(z - .09, x) % TAU) / TAU * 8
    i = int(a) % 8
    f = a % 1
    hem = 1 - smooth(-.22, .78, y)
    return {"Pelvis": 1 - hem, f"Hem.{i}": hem * (1 - f), f"Hem.{(i + 1) % 8}": hem * f}


def cloth_paint(p):
    x, y, z = p
    a = math.atan2(z - .03, x)
    broad = .91 + .11 * math.sin(a * 3 + y * 1.1) + .035 * math.sin(a * 6 - y)
    # Slight blue lift at exposed fold ridges, not baked white specular glints.
    return tuple(c * broad for c in COLORS["Navy cloth"])


dress = mesh("Continuous dress and sleeves", vertices, faces, "Navy cloth", dress_weights, 1, cloth_paint)

# Neck and head have a narrower jaw, gently flattened face and a shaped chin.
ellipsoid("Neck", (0, 1.61, -.25), (.115, .20, .105), "Warm skin", "Head")


def face_shape(p):
    x, y, z = p
    jaw = 1 - .25 * smooth(.1, .9, -y)
    z = z * (.89 if z < 0 else 1)
    return (x * jaw, y, z)


def skin_paint(p):
    x, y, z = p
    blush = math.exp(-((abs(x) - .21) ** 2 / .006 + (y - 1.89) ** 2 / .004))
    return (0.84 + blush * .035, .61 - blush * .045, .415 - blush * .015)


ellipsoid("Shaped head", (0, 1.99, -.28), (.33, .37, .295), "Warm skin", "Head", skin_paint, face_shape)
for sign in [-1, 1]:
    ellipsoid("Ear", (sign * .315, 1.94, -.265), (.045, .071, .043), "Warm skin", "Head")
    ellipsoid("Eye white", (sign * .116, 1.99, -.541), (.046, .058, .014), "Warm skin", "Head", lambda p: (.94, .91, .84))
    ellipsoid("Eye iris", (sign * .116, 1.985, -.555), (.028, .044, .007), "Painted details", "Head")
    ellipsoid("Eye glint", (sign * .116 - .008, 2.005, -.562), (.006, .009, .002), "Painted details", "Head", lambda p: (.98, .96, .90))
    tube("Upper lash", [(sign * (.075 + i * .014), 2.039 + .008 * math.sin(i / 5 * math.pi), -.537) for i in range(6)], .006, "Painted details", "Head")
    tube("Soft eyebrow", [(sign * (.079 + i * .014), 2.083 + .012 * math.sin(i / 5 * math.pi), -.526) for i in range(6)], .0045, "Chestnut hair", "Head")
ellipsoid("Small nose", (0, 1.93, -.546), (.025, .033, .032), "Warm skin", "Head")
tube("Mouth", [(-.033, 1.855, -.509), (0, 1.85, -.52), (.033, 1.855, -.509)], .004, "Canvas piping", "Head")


def hair_shape(v, a):
    front = max(0, -math.sin(a))
    crown = math.sin(min(v / .65, 1) * math.pi / 2)
    taper = smooth(.68, 1, v)
    radius = crown * (.445 - .047 * taper)
    radius += (math.sin(a * 7 + v) * .012 + math.sin(a * 3) * .008) * v * v
    # The source bob is wide and shallow, with uneven short tips at the nape.
    # A long vertical skirt of hair made the old silhouette read as a box.
    y = 2.385 - .27 * (1 - math.cos(v * math.pi * .60))
    y += -.025 * v ** 4 * (1 - front ** 4) - .20 * v ** 6 * (1 - front ** 4) + .12 * v ** 6 * front ** 5
    y += (math.sin(a * 9 + .6) * .023 + math.sin(a * 4) * .012) * v ** 8
    return (math.cos(a) * radius - .018 * math.sin(v * math.pi), y,
            -.25 + math.sin(a) * radius * .83 + .025 * taper)


def hair_paint(p):
    x, y, z = p
    sheen = math.exp(-((y - 2.24) / .16) ** 2) * (.5 + .5 * math.sin(x * 5 + .8))
    return (.048 + .018 * sheen, .026 + .012 * sheen, .019 + .008 * sheen)


def hair_weights(p):
    x, y, z = p
    sway = .5 * (1 - smooth(1.85, 2.20, y))
    return {"Head": 1 - sway, "Hair.L" if x > 0 else "Hair.R": sway}


surface("Swept bob", 18, 48, hair_shape, "Chestnut hair", hair_weights, 1, hair_paint)

# Broad tapered fringe panels follow the forehead; no bead-like separate locks.
for i in range(7):
    x = (i - 3) * .09
    verts, polys = [], []
    for row in range(9):
        t = row / 8
        for col in range(5):
            u = col / 4 * 2 - 1
            verts.append((x * (.55 + t * .45) - t * t * .025 + u * .059 * (1 - t ** 3),
                          2.32 - t * (.28 - abs(x) * .17),
                          -.34 - math.sin(t * math.pi / 2) * .215 - (1 - u * u) * .013))
            if row < 8 and col < 4:
                n = row * 5 + col
                polys.append((n, n + 1, n + 6, n + 5))
    mesh("Swept fringe", verts, polys, "Chestnut hair", "Head", 1, hair_paint)

# Ribbon loops are thin folded fabric patches, broad across the head, not ears.
for sign in [-1, 1]:
    h = .36 if sign < 0 else .28
    outline = [(0, 0), (.08, h * .77), (.12, h * 1.10), (.23, h * .93),
               (.36, h * .45), (.30, .035), (.20, -.018), (.07, -.025)]
    center = Vector((sign * .17, 2.39 + h * .33, -.225))
    verts = [tuple(center)]
    for k in range(1, 4):
        t = k / 3
        for x, y in outline:
            target = Vector((sign * x, 2.39 + y, -.23 + .018 * math.sin(x * 13) - .08 * y))
            p = center.lerp(target, t)
            p.z += math.sin(t * math.pi) * .012
            verts.append(tuple(p))
    polys = [(0, 1 + i, 1 + (i + 1) % 8) for i in range(8)]
    for k in range(2):
        for i in range(8):
            a = 1 + k * 8 + i
            b = 1 + k * 8 + (i + 1) % 8
            polys.append((a, b, b + 8, a + 8))
    mesh("Folded ribbon loop", verts, polys, "Scarlet ribbon", "Bow.L" if sign > 0 else "Bow.R", 1)
    tube("Ribbon fold line", [(sign * .05, 2.40, -.20), (sign * .17, 2.45, -.20), (sign * .25, 2.39 + h * .62, -.22)], .004, "Canvas piping", "Bow.L" if sign > 0 else "Bow.R")
ellipsoid("Ribbon knot", (0, 2.41, -.215), (.075, .058, .03), "Scarlet ribbon", "Head")

# A soft canvas satchel uses a pillowed superellipse, with small asymmetric dents.
def bag_surface(v, a):
    latitude = .003 + v * (math.pi - .006)
    r = math.sin(latitude) ** .48
    y = 1.13 + .405 * math.copysign(abs(math.cos(latitude)) ** .72, math.cos(latitude))
    x = math.copysign(abs(math.cos(a)) ** .65, math.cos(a)) * .424 * r
    z = .295 + math.copysign(abs(math.sin(a)) ** .73, math.sin(a)) * .19 * r
    x *= 1 - .11 * smooth(1.2, 1.55, y)
    z += max(0, math.sin(a)) * .015 * math.sin(y * 14 + x * 4)
    return (x, y - .014 * math.sin(x * 7), z)


def canvas_paint(p):
    x, y, z = p
    broad = .95 + .05 * math.sin(y * 4 + x * 3) + .018 * math.sin(x * 24 + y * 17)
    return tuple(c * broad for c in COLORS["Canvas"])


surface("Soft canvas satchel", 14, 32, bag_surface, "Canvas", "Bag", 1, canvas_paint, cap=True)


def canvas_patch(name, center, rx, ry, depth, bone="Bag"):
    """Tailored, shallow canvas patch with a rounded rectangular stitched rim.

    Spherical pocket volumes looked like two circular pads on the old bag.
    Concentric rounded-rectangle contours keep broad front panels and real seams.
    """
    vertices = [tuple((center[0], center[1], center[2] + depth))]
    rings, sides = 5, 40
    for ring in range(1, rings + 1):
        r = ring / rings
        for side in range(sides):
            a = side / sides * TAU
            x = math.copysign(abs(math.cos(a)) ** .28, math.cos(a)) * rx * r
            y = math.copysign(abs(math.sin(a)) ** .28, math.sin(a)) * ry * r
            z = center[2] + depth * (1 - r ** 5)
            z += .004 * math.sin(x * 31 + y * 21) * r * (1 - r)
            vertices.append((center[0] + x, center[1] + y, z))
    faces = [(0, 1 + i, 1 + (i + 1) % sides) for i in range(sides)]
    for ring in range(rings - 1):
        for i in range(sides):
            a = 1 + ring * sides + i
            b = 1 + ring * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    return mesh(name, vertices, faces, "Canvas", bone, 1, canvas_paint)


for sign in [-1, 1]:
    cy = 1.19 + (.012 if sign < 0 else 0)
    canvas_patch("Tailored patch pocket", (sign * .178, cy, .484), .15, .105, .022)
    canvas_patch("Folded pocket flap", (sign * .178, cy + .068, .508), .155, .041, .008)
    tube("Pocket flap seam", [(sign * .178 + x, cy + .045 - .008 * math.cos(x * 9), .521) for x in [-.13, -.07, 0, .07, .13]], .0035, "Canvas piping", "Bag")
    ellipsoid("Small flap snap", (sign * .178, cy + .044, .526), (.009, .009, .003), "Canvas piping", "Bag")
canvas_patch("Lower canvas compartment", (0, .91, .466), .347, .105, .024)
tube("Lower pocket seam", [(x, .98 - .012 * math.cos(x * 5), .495) for x in [-.31, -.2, 0, .2, .31]], .004, "Canvas piping", "Bag")
outline = []
for i in range(41):
    a = i / 40 * TAU
    outline.append((.39 * math.copysign(abs(math.cos(a)) ** .55, math.cos(a)),
                    1.13 + .365 * math.copysign(abs(math.sin(a)) ** .7, math.sin(a)), .443))
tube("Satchel edge piping", outline, .0045, "Canvas piping", "Bag")
tube("Top flap seam", [(x, 1.34 - .045 * math.cos(x * 4), .493) for x in [-.34, -.22, -.1, 0, .1, .22, .34]], .004, "Canvas piping", "Bag")
tube("Bag carrying loop", [(-.10, 1.52, .28), (-.10, 1.61, .28), (0, 1.63, .28), (.10, 1.61, .28), (.10, 1.52, .28)], .016, "Canvas piping", "Bag")
for sign in [-1, 1]:
    strap = [(sign * .23, .86, .22), (sign * .32, .92, -.045),
             (sign * .255, 1.04, -.315), (sign * .25, 1.38, -.375),
             (sign * .20, 1.53, -.19), (sign * .21, 1.48, .17)]
    vertices = [(x + side * .031, y, z) for x, y, z in strap for side in [-1, 1]]
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(strap) - 1)]
    mesh("Woven shoulder strap", vertices, faces, "Canvas", "Chest", 2, canvas_paint)
    for edge in [-1, 1]:
        tube("Strap edge stitching", [(x + edge * .027, y, z - .003) for x, y, z in strap], .0025, "Canvas piping", "Chest", sides=4)

# Connected forearm meshes with a taper at the wrist, and small clasped hands.
for sign, side in [(1, "L"), (-1, "R")]:
    elbow = (sign * .415, 1.025, -.52)
    wrist = (sign * .11, .515, -1.01)
    axis = (Vector(wrist) - Vector(elbow)).normalized()
    u = axis.cross(Vector((0, 0, 1))).normalized()
    v = axis.cross(u).normalized()
    def arm_shape(t, a, elbow=elbow, wrist=wrist, u=u, v=v):
        center = Vector(mix(elbow, wrist, t))
        radius = .072 - .015 * t + .014 * math.sin(t * math.pi)
        return center + radius * (u * math.cos(a) + v * math.sin(a))
    surface("Forearm." + side, 10, 16, arm_shape, "Warm skin", "Forearm." + side, 1, cap=True)
    ellipsoid("Clasped hand." + side, (sign * .095, .49, -1.02), (.077, .067, .10), "Warm skin", "Hand." + side)
    for i in range(4):
        x = sign * .095 - .046 + i * .03
        tube("Curled finger", [(x, .5, -1.074), (x, .462, -1.083), (x, .451, -1.036)], .012, "Warm skin", "Hand." + side)
    # Bent shins and simple red slippers stay visible through the asymmetric hem.
    knee = (sign * .34, .22, -.39)
    ankle = (sign * .355, -.40, .19)
    u = Vector((1, 0, 0))
    axis = (Vector(ankle) - Vector(knee)).normalized()
    v = axis.cross(u).normalized()
    def shin_shape(t, a, knee=knee, ankle=ankle, v=v):
        radius = .064 + .012 * math.sin(t * math.pi) - .011 * t
        return Vector(mix(knee, ankle, t)) + radius * (Vector((1, 0, 0)) * math.cos(a) + v * math.sin(a))
    surface("Shin." + side, 10, 16, shin_shape, "Warm skin", "Shin." + side, 1, cap=True)
    ellipsoid("Slipper." + side, (sign * .355, -.43, .08), (.098, .082, .18), "Shoes", "Foot." + side)

# Compact deform-only rig. The seated rest pose already has hands on the broom.
armature = bpy.data.armatures.new("Courier deformation rig")
rig = bpy.data.objects.new("CourierRig", armature)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, head, tail, parent=None):
    b = armature.edit_bones.new(name)
    b.head, b.tail = point(head), point(tail)
    if parent:
        b.parent = armature.edit_bones[parent]
    return b


bone("Root", (0, 0, 0), (0, .2, 0))
bone("Pelvis", (0, .65, 0), (0, 1.05, -.10), "Root")
bone("Chest", (0, 1.05, -.10), (0, 1.53, -.25), "Pelvis")
bone("Head", (0, 1.60, -.25), (0, 2.2, -.25), "Chest")
bone("Bag", (0, 1.40, .26), (0, 1.10, .28), "Chest")
for sign, side in [(1, "L"), (-1, "R")]:
    bone("UpperArm." + side, (sign * .25, 1.40, -.20), (sign * .415, 1.025, -.52), "Chest")
    bone("Forearm." + side, (sign * .415, 1.025, -.52), (sign * .11, .515, -1.01), "UpperArm." + side)
    bone("Hand." + side, (sign * .11, .515, -1.01), (sign * .11, .46, -1.12), "Forearm." + side)
    bone("Thigh." + side, (sign * .24, .70, .04), (sign * .34, .22, -.39), "Pelvis")
    bone("Shin." + side, (sign * .34, .22, -.39), (sign * .355, -.40, .19), "Thigh." + side)
    bone("Foot." + side, (sign * .355, -.40, .19), (sign * .355, -.43, -.08), "Shin." + side)
    bone("Hair." + side, (sign * .29, 2.12, -.18), (sign * .34, 1.86, -.14), "Head")
    bone("Bow." + side, (0, 2.43, -.23), (sign * .29, 2.64, -.23), "Head")
for i in range(8):
    a = i / 8 * TAU
    bone(f"Hem.{i}", (.29 * math.cos(a), .75, .02 + .23 * math.sin(a)),
         (.50 * math.cos(a), -.4, .26 + .37 * math.sin(a)), "Pelvis")
bpy.ops.object.mode_set(mode="OBJECT")
rig.select_set(False)

for ob in objects:
    mod = ob.modifiers.new("Courier skin", "ARMATURE")
    mod.object = rig
    ob.parent = rig

# Bake arm IK into exported actions, so the browser needs neither constraints nor
# an IK solver and hands do not slide when the shoulders breathe and lean.
targets = []
for sign, side in [(1, "L"), (-1, "R")]:
    target = bpy.data.objects.new("Hand target." + side, None)
    bpy.context.collection.objects.link(target)
    target.location = point((sign * .11, .515, -1.01))
    targets.append(target)
    ik = rig.pose.bones["Forearm." + side].constraints.new("IK")
    ik.target = target
    ik.chain_count = 2
    ik.use_stretch = False

scene = bpy.context.scene
scene.render.fps = 30
rig.animation_data_create()
clips = [("Hover", 90, .3), ("Cruise", 60, .7), ("Boost", 45, 1.0)]
for name, frames, energy in clips:
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    for frame in range(1, frames + 2, 3):
        frame = min(frame, frames + 1)
        phase = (frame - 1) / frames * TAU
        for b in rig.pose.bones:
            b.rotation_mode = "XYZ"
            b.rotation_euler = (0, 0, 0)
            b.location = (0, 0, 0)
        rig.pose.bones["Pelvis"].rotation_euler.x = -.012 * math.sin(phase)
        rig.pose.bones["Chest"].rotation_euler.x = .045 * energy + .018 * math.sin(phase)
        rig.pose.bones["Head"].rotation_euler.x = -.035 * energy - .012 * math.sin(phase - .4)
        rig.pose.bones["Head"].rotation_euler.y = .023 * math.sin(phase * 1)
        rig.pose.bones["Bag"].rotation_euler.x = .024 * math.sin(phase - .8) * energy
        for sign, side in [(1, "L"), (-1, "R")]:
            rig.pose.bones["Shin." + side].rotation_euler.x = .025 * math.sin(phase + sign * .6) * energy
            rig.pose.bones["Foot." + side].rotation_euler.x = -.018 * math.sin(phase + sign * .6)
            rig.pose.bones["Hair." + side].rotation_euler.z = .035 * math.sin(phase * 2 + sign) * energy
            rig.pose.bones["Bow." + side].rotation_euler.x = .055 * math.sin(phase * 2 + sign * .7) * energy
        for i in range(8):
            b = rig.pose.bones[f"Hem.{i}"]
            b.rotation_euler.x = .055 * math.sin(phase * 2 - i * .75) * energy
            b.rotation_euler.z = .07 * math.sin(phase - i * .55) * energy
        for b in rig.pose.bones:
            b.keyframe_insert("rotation_euler", frame=frame, group=b.name)
    # NLA tracks make clip names explicit for Blender's glTF exporter.
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 1, action)
    track.mute = True

rig.animation_data.action = None
scene.frame_set(1)

# Join by material to share skin draw calls while keeping named bones and source
# mesh boundaries. Joining preserves weights and the Paint attribute.
joined = []
material_parts = {mat.name: [ob for ob in objects if ob.data.materials[0] == mat]
                  for mat in MATERIALS.values()}
for mat in MATERIALS.values():
    parts = material_parts[mat.name]
    if not parts:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    parts[0].name = mat.name
    joined.append(parts[0])

for ob in joined:
    ob.select_set(False)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
rig.show_in_front = True
scene.world.color = (.15, .18, .20)

bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "courier.blend"), compress=True)
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
for ob in joined:
    ob.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(OUT / "courier.glb"), export_format="GLB", use_selection=True,
    export_yup=True, export_animations=True, export_animation_mode="ACTIONS",
    export_force_sampling=True, export_frame_range=False,
    export_skins=True, export_def_bones=True, export_all_influences=False,
    export_materials="EXPORT", export_cameras=False,
    export_lights=False, export_apply=False,
)
statistics = {"authoring": "Blender " + bpy.app.version_string,
              "bones": len(armature.bones), "materials": len(joined),
              "vertices": sum(len(ob.data.vertices) for ob in joined),
              "triangles": sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in joined),
              "clips": [name for name, _, _ in clips]}
(OUT / "build-info.json").write_text(json.dumps(statistics, indent=2) + "\n")
print("Courier export:", json.dumps(statistics))
