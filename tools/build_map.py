"""Build the Italian quarter from the plan in images/map1.tiff.

Run from the project root:
  blender -b -t 6 --python tools/build_map.py
Set MAP_RENDER=1 to also render the presentation views.
All geometry and materials are generated locally; no external assets are used.
"""
import bpy
import math
import random
import os
import json
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT = Path(__file__).resolve().parents[1]
RNG = random.Random(1042)
TAU = math.tau
SCALE = 0.065
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if collection.name != "Collection":
        bpy.data.collections.remove(collection)
base = bpy.data.collections.get("Collection")
base.name = "Italian quarter"
bpy.context.preferences.filepaths.save_version = 0

def collection(name, parent=base):
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c

def linear(c):
    return c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4

MATS = []
def material(name, hexcolor, rough=.75, metal=0, bump=0):
    rgb = [linear(int(hexcolor[i:i+2], 16)/255) for i in (0, 2, 4)]
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    p = nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if bump:
        geo = nodes.new("ShaderNodeNewGeometry")
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 6.5
        noise.inputs["Detail"].default_value = 3
        b = nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = .22
        b.inputs["Distance"].default_value = bump
        m.node_tree.links.new(geo.outputs["Position"], noise.inputs["Vector"])
        m.node_tree.links.new(noise.outputs["Fac"], b.inputs["Height"])
        m.node_tree.links.new(b.outputs["Normal"], p.inputs["Normal"])
    MATS.append(m)
    return len(MATS)-1

PLASTER = [material(n,c,bump=.045) for n,c in [
    ("Plaster | Venetian coral","D95A48"), ("Plaster | Saffron","E7A93F"),
    ("Plaster | Rose","DC8068"), ("Plaster | Ochre","CC883D"),
    ("Plaster | Sunwashed peach","E9AC82"), ("Plaster | Vermilion","BD463A"),
    ("Plaster | Cream","E9C797"), ("Plaster | Terracotta pink","CB6A57")]]
STONE = material("Limestone | pale cut stone","E1CBA5",bump=.025)
STONE2 = material("Limestone | aged edges","B79E7B",bump=.03)
MORTAR = material("Paving | mortar","867760",bump=.03)
PAVERS = [material("Paving | limestone %02d"%i,c,bump=.018) for i,c in enumerate(
    ["C9B694","D1BE9E","C2AE8D","D8C5A5","C7B193","BBA88A"])]
COURT = [material("Courtyard | paving %02d"%i,c,bump=.015) for i,c in enumerate(
    ["D9C6A3","D3BF9E","DFCDAB","CDB997"])]
ROOFS = [material("Roof tile | fired clay %02d"%i,c,bump=.018) for i,c in enumerate(
    ["A8492C","B85532","C2643C","AD4E30","C66C43","974329"])]
ROOF_BASE = ROOFS[0]
SHUTTERS = [material(n,c,bump=.012) for n,c in [
    ("Shutters | bottle green","27634C"), ("Shutters | faded teal","35766C"),
    ("Shutters | oxblood","843C32"), ("Shutters | olive","62704B")]]
WOOD = material("Joinery | walnut","6F402A",bump=.014)
DARK = material("Recesses | shadow","302B23")
GLASS = material("Windows | blue green glass","315459",rough=.23,metal=.28)
IRON = material("Ironwork | charcoal","343D37",rough=.43,metal=.65)
BRASS = material("Brass | fittings","BD8945",rough=.3,metal=.68)
BRICK = material("Masonry | brick","A7543A",bump=.028)
WATER = material("Fountain | turquoise water","4A9290",rough=.16,metal=.24)
WATER_LIGHT = material("Fountain | water highlights","A2D1C5",rough=.2,metal=.12)
SOIL = material("Planters | earth","574832",bump=.04)
GRASS = material("Planters | ground cover","677E3E",bump=.035)
BARK = material("Trees | bark","72543A",bump=.06)
LEAVES = [material("Foliage | %02d"%i,c,rough=.87,bump=.025) for i,c in enumerate(
    ["42602D","52723A","688448","78934E","355327"])]
CANVAS = [material("Awning | %s"%n,c,bump=.012) for n,c in [
    ("ivory","E9D7AE"),("coral","C94D3B"),("green","407455")]]

class Mesh:
    def __init__(self):
        self.v, self.f, self.m, self.s = [], [], [], []
    def add(self, vertices, faces, mat, smooth=False):
        off = len(self.v)
        self.v.extend(tuple(v) for v in vertices)
        self.f.extend(tuple(off+i for i in face) for face in faces)
        self.m.extend([mat]*len(faces))
        self.s.extend([smooth]*len(faces))
    def quad(self, a,b,c,d,mat):
        self.add([a,b,c,d], [(0,1,2,3)], mat)
    def box(self, center, size, mat, angle=0):
        x,y,z = center
        a,b,c = (n/2 for n in size)
        co,si = math.cos(angle), math.sin(angle)
        vs = []
        for zz in (-c,c):
            for xx,yy in [(-a,-b),(a,-b),(a,b),(-a,b)]:
                vs.append((x+xx*co-yy*si,y+xx*si+yy*co,z+zz))
        self.add(vs, [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], mat)
    def prism(self, poly, bottom, top, mat):
        n = len(poly)
        vs = [(x,y,z) for z in (bottom,top) for x,y in poly]
        fs = [tuple(reversed(range(n))), tuple(range(n,2*n))]
        fs += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        self.add(vs,fs,mat)
    def tube(self, a, b, r1, r2, mat, segments=8, smooth=False):
        a,b = Vector(a),Vector(b)
        axis = b-a
        if axis.length < .00001: return
        axis.normalize()
        ref = Vector((0,0,1)) if abs(axis.z)<.9 else Vector((1,0,0))
        u = axis.cross(ref).normalized()
        v = axis.cross(u).normalized()
        vs = []
        for p,r in ((a,r1),(b,r2)):
            vs += [p + r*(u*math.cos(TAU*i/segments)+v*math.sin(TAU*i/segments)) for i in range(segments)]
        fs = [tuple(reversed(range(segments))),tuple(range(segments,2*segments))]
        fs += [(i,(i+1)%segments,(i+1)%segments+segments,i+segments) for i in range(segments)]
        self.add(vs,fs,mat,smooth)
    def commit(self, name, col):
        if not self.f: return
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.v, [], self.f)
        data.update()
        used = sorted(set(self.m))
        remap = {m:i for i,m in enumerate(used)}
        for m in used: data.materials.append(MATS[m])
        for p,m,s in zip(data.polygons,self.m,self.s):
            p.material_index = remap[m]
            p.use_smooth = s
        obj = bpy.data.objects.new(name,data)
        col.objects.link(obj)
        return obj

def xy(p):
    return ((p[0]-725)*SCALE, (535-p[1])*SCALE)
def area(poly):
    return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(poly,poly[1:]+poly[:1]))/2
def polygon(points):
    p = [xy(v) for v in points]
    return p if area(p)>0 else p[::-1]
def inside(x,y,poly):
    result = False
    j = len(poly)-1
    for i,(xi,yi) in enumerate(poly):
        xj,yj = poly[j]
        if (yi>y)!=(yj>y) and x < (xj-xi)*(y-yi)/(yj-yi)+xi:
            result = not result
        j=i
    return result
def distance(x,y,poly):
    best = 1e9
    for a,b in zip(poly,poly[1:]+poly[:1]):
        dx,dy = b[0]-a[0],b[1]-a[1]
        t = max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)))
        d = (x-a[0]-t*dx)**2+(y-a[1]-t*dy)**2
        if d < best: best = d
    return math.sqrt(best)
def edges(poly):
    for a,b in zip(poly,poly[1:]+poly[:1]):
        dx,dy = b[0]-a[0],b[1]-a[1]
        length = math.hypot(dx,dy)
        if length < .01: continue
        t=(dx/length,dy/length)
        n=(t[1],-t[0])
        yield a,t,n,length
def pos(a,t,n,u,out,z):
    return (a[0]+t[0]*u+n[0]*out,a[1]+t[1]*u+n[1]*out,z)
def fbox(mesh,a,t,n,u,out,z,w,d,h,mat):
    mesh.box(pos(a,t,n,u,out,z),(w,d,h),mat,math.atan2(t[1],t[0]))

# Footprints traced from the supplied top-down plan, in image coordinates.
BUILDINGS = [
 ("North palazzo", [(540,62),(743,62),(743,103),(920,103),(920,303),(745,303),(745,355),(678,355),(678,377),(625,377),(625,270),(540,270)], 4, 0),
 ("Northwest house", [(407,101),(528,101),(528,213),(407,213)], 3, 1),
 ("West palazzo", [(184,430),(271,345),(480,345),(480,436),(497,436),(497,506),(474,506),(474,639),(326,639),(326,706),(287,706),(287,823),(184,823)], 4, 2),
 ("Northeast house", [(998,255),(1230,255),(1230,415),(1260,415),(1260,535),(1062,535),(1062,504),(995,504),(995,407),(978,407),(978,332),(998,332)], 3, 1),
 ("Southeast house", [(1006,628),(1092,628),(1092,612),(1218,612),(1218,909),(1000,909),(1000,818),(985,818),(985,745),(1006,745)], 4, 5),
 ("South palazzo", [(431,787),(441,787),(441,745),(520,745),(520,786),(756,786),(756,771),(874,771),(874,869),(916,869),(916,980),(635,980),(635,1009),(431,1009)], 3, 3),
]
FOOTPRINTS = [polygon(b[1]) for b in BUILDINGS]
GROUND = polygon([(184,430),(271,345),(342,345),(342,244),(407,244),(407,101),
 (528,101),(528,62),(743,62),(743,103),(920,103),(920,158),(1010,158),
 (1010,255),(1230,255),(1230,415),(1260,415),(1260,535),(1218,535),
 (1218,909),(996,909),(996,937),(916,937),(916,980),(635,980),(635,1009),
 (431,1009),(431,823),(184,823)])

print("Building ground and paving", flush=True)
groundcol = collection("01 • Streets and courtyard")
g = Mesh()
g.prism(GROUND,-.38,-.055,MORTAR)
g.commit("Street foundation",groundcol)
pave = Mesh()
xmin,xmax = min(p[0] for p in GROUND),max(p[0] for p in GROUND)
ymin,ymax = min(p[1] for p in GROUND),max(p[1] for p in GROUND)
# Individually modeled, staggered limestone setts with chamfered edges.
tw,th = .78,.43
for row in range(math.floor(ymin/th),math.ceil(ymax/th)):
    y = row*th
    for col in range(math.floor(xmin/tw)-1,math.ceil(xmax/tw)+1):
        x = (col+.5*(row%2))*tw
        cx,cy = x+tw/2,y+th/2
        corners=[(x+.015,y+.015),(x+tw-.015,y+.015),(x+tw-.015,y+th-.015),(x+.015,y+th-.015)]
        if not all(inside(a,b,GROUND) for a,b in corners): continue
        if any(inside(cx,cy,p) for p in FOOTPRINTS): continue
        px,py = cx/SCALE+725,535-cy/SCALE
        palette = COURT if 582<px<895 and 435<py<695 else PAVERS
        mat = RNG.choice(palette)
        z = RNG.uniform(-.006,.006)
        inset=.025
        outer=[(a,b,-.04) for a,b in corners]
        inner=[(x+.015+inset,y+.015+inset,z),(x+tw-.015-inset,y+.015+inset,z),
               (x+tw-.015-inset,y+th-.015-inset,z),(x+.015+inset,y+th-.015-inset,z)]
        pave.add(outer+inner,[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
pave.commit("Hand-laid limestone paving",groundcol)

def arch_panel(mesh,a,t,n,u,z,width,height,out):
    r=width/2
    spring=z+height-r
    coords=[(u-r,z),(u+r,z),(u+r,spring)]
    coords += [(u+r*math.cos(math.pi*i/12),spring+r*math.sin(math.pi*i/12)) for i in range(1,13)]
    mesh.add([pos(a,t,n,x,out,y) for x,y in coords],[tuple(range(len(coords)))],WOOD)
    for i in range(12):
        aa,bb=math.pi*i/12,math.pi*(i+1)/12
        r2=r+.16
        mesh.quad(pos(a,t,n,u+r*math.cos(aa),out+.06,spring+r*math.sin(aa)),
                  pos(a,t,n,u+r2*math.cos(aa),out+.06,spring+r2*math.sin(aa)),
                  pos(a,t,n,u+r2*math.cos(bb),out+.06,spring+r2*math.sin(bb)),
                  pos(a,t,n,u+r*math.cos(bb),out+.06,spring+r*math.sin(bb)),STONE)
    for side in (-1,1):
        fbox(mesh,a,t,n,u+side*(r+.08),out+.03,(z+spring)/2,.16,.2,spring-z,STONE)
    for k in range(1,6):
        xx=u-r+width*k/6
        fbox(mesh,a,t,n,xx,out+.015,z+(spring-z)/2,.018,.025,spring-z,DARK)
    fbox(mesh,a,t,n,u,out+.04,z+.45,width-.12,.035,.065,BRASS)
    p=pos(a,t,n,u+r*.48,out+.08,z+1.05)
    mesh.tube(p,(p[0]+n[0]*.08,p[1]+n[1]*.08,p[2]),.055,.055,BRASS,8)
    fbox(mesh,a,t,n,u,out+.12,z+.035,width+.38,.42,.07,STONE2)

def window(mesh,a,t,n,u,z,shutter,balcony=False):
    w,h=1.02,1.48
    fbox(mesh,a,t,n,u,.045,z,w+.22,.12,h+.2,DARK)
    fbox(mesh,a,t,n,u,.12,z,w,.08,h,GLASS)
    for dx in (-1,1):
        fbox(mesh,a,t,n,u+dx*(w/2+.065),.16,z,.13,.2,h+.22,STONE)
    for dz in (-1,1):
        fbox(mesh,a,t,n,u,.16,z+dz*(h/2+.06),w+.26,.21,.12,STONE)
    fbox(mesh,a,t,n,u,.22,z-h/2-.11,w+.42,.42,.13,STONE2)
    fbox(mesh,a,t,n,u,.18,z,.045,.08,h,WOOD)
    fbox(mesh,a,t,n,u,.18,z+.09,w,.08,.045,WOOD)
    for side in (-1,1):
        su=u+side*(w/2+.32)
        fbox(mesh,a,t,n,su,.17,z,.43,.16,h+.08,shutter)
        for j in range(7):
            fbox(mesh,a,t,n,su,.263,z-h/2+.14+j*.20,.34,.045,.045,shutter)
        for zz in (-.53,.53):
            fbox(mesh,a,t,n,su,.27,z+zz,.35,.055,.055,IRON)
    if balcony:
        floor=z-h/2-.2
        fbox(mesh,a,t,n,u,.5,floor,1.95,1.05,.18,STONE2)
        for du in (-.72,.72):
            p=pos(a,t,n,u+du,.08,floor-.62)
            q=pos(a,t,n,u+du,.83,floor-.12)
            mesh.tube(p,q,.052,.052,IRON,6)
        for j in range(9):
            du=-.9+1.8*j/8
            mesh.tube(pos(a,t,n,u+du,.97,floor+.1),pos(a,t,n,u+du,.97,floor+.96),.025,.025,IRON,6)
        mesh.tube(pos(a,t,n,u-.94,.97,floor+.96),pos(a,t,n,u+.94,.97,floor+.96),.045,.045,IRON,8)
        for du in (-.94,.94):
            mesh.tube(pos(a,t,n,u+du,.1,floor+.96),pos(a,t,n,u+du,.97,floor+.96),.04,.04,IRON,6)

def roof_height(x,y,poly,z):
    return z + min(1.9, distance(x,y,poly)*.43)

def roof_surface(poly,z):
    mesh=Mesh()
    tris=tessellate_polygon([[Vector((x,y,0)) for x,y in poly]])
    for tri in tris:
        a,b,c=[poly[i] for i in tri]
        length=max(math.dist(a,b),math.dist(b,c),math.dist(c,a))
        count=max(2,min(40,math.ceil(length/1.05)))
        verts=[]
        index={}
        for i in range(count+1):
            for j in range(count+1-i):
                x=a[0]+(b[0]-a[0])*i/count+(c[0]-a[0])*j/count
                y=a[1]+(b[1]-a[1])*i/count+(c[1]-a[1])*j/count
                index[(i,j)]=len(verts)
                verts.append((x,y,roof_height(x,y,poly,z)))
        faces=[]
        for i in range(count):
            for j in range(count-i):
                faces.append((index[(i,j)],index[(i+1,j)],index[(i,j+1)]))
                if j<count-i-1:
                    faces.append((index[(i+1,j)],index[(i+1,j+1)],index[(i,j+1)]))
        mesh.add(verts,faces,ROOF_BASE,True)
    return mesh

def roof_tiles(poly,z):
    mesh=Mesh()
    x0,x1=min(p[0] for p in poly),max(p[0] for p in poly)
    y0,y1=min(p[1] for p in poly),max(p[1] for p in poly)
    w,h=.42,.72
    for row in range(math.floor(y0/h),math.ceil(y1/h)):
        y=row*h
        for col in range(math.floor(x0/w)-1,math.ceil(x1/w)+1):
            x=(col+.5*(row%2))*w
            corners=[(x+.012,y+.012),(x+w-.012,y+.012),(x+w-.012,y+h-.012),(x+.012,y+h-.012)]
            if not all(inside(xx,yy,poly) for xx,yy in corners): continue
            if distance(x+w/2,y+h/2,poly)<.15: continue
            coords=[corners[0],(x+w/2,y+.012),corners[1],corners[3],(x+w/2,y+h-.012),corners[2]]
            vs=[(xx,yy,roof_height(xx,yy,poly,z)+(.09 if k in (1,4) else .042)) for k,(xx,yy) in enumerate(coords)]
            mesh.add(vs,[(0,1,4,3),(1,2,5,4)],RNG.choices(ROOFS,[2,5,3,3,1,1])[0])
    return mesh

for bi,((name,_,floors,paint),poly) in enumerate(zip(BUILDINGS,FOOTPRINTS)):
    print("Building",name,flush=True)
    col=collection("%02d • %s"%(bi+2,name))
    shell=Mesh()
    height=floors*3.05+.35
    shell.prism(poly,0,height,PLASTER[paint])
    shell.commit(name+" | plaster shell",col)
    detail=Mesh()
    for ei,(a,t,n,length) in enumerate(edges(poly)):
        mid=length/2
        fbox(detail,a,t,n,mid,.055,.22,length,.22,.42,STONE2)
        for level in range(1,floors):
            fbox(detail,a,t,n,mid,.055,level*3.05+.13,length,.20,.11,STONE)
        fbox(detail,a,t,n,mid,.12,height-.19,length+.12,.38,.26,STONE)
        fbox(detail,a,t,n,mid,.17,height+.04,length+.25,.48,.16,STONE2)
        detail.tube(pos(a,t,n,0,.34,height+.12),pos(a,t,n,length,.34,height+.12),.075,.075,IRON,8)
        if length<1.8: continue
        # Dressed corner stones and occasional exposed brick at street level.
        for u in (.19,length-.19):
            for course in range(int(height/.58)):
                fbox(detail,a,t,n,u,.035,.31+course*.58,.38,.13,.38,STONE if course%2==0 else STONE2)
        if (ei+bi)%3==0 and length>4:
            for row in range(3):
                count=int((min(length,4)-.3)/.48)
                for k in range(count):
                    u=.3+(k+.5)*.48+(row%2)*.12
                    fbox(detail,a,t,n,u,.035,.52+row*.20,.45,.08,.17,BRICK)
        count=max(1,int((length-.7)/2.45))
        spacing=length/(count+1)
        for j in range(count):
            u=spacing*(j+1)
            if u<.95 or length-u<.95: continue
            if j%3==0 and length>3.3:
                arch_panel(detail,a,t,n,u,.08,1.34,2.42,.115)
            else:
                window(detail,a,t,n,u,1.77,SHUTTERS[(bi+ei)%len(SHUTTERS)],False)
            for level in range(1,floors):
                window(detail,a,t,n,u,level*3.05+1.65,SHUTTERS[(bi+ei)%len(SHUTTERS)],
                       balcony=(level==1 and (j+ei+bi)%4==0 and length>5))
        # Rainwater downpipes at the ends of longer facades.
        if length>5:
            u=.55
            detail.tube(pos(a,t,n,u,.24,.18),pos(a,t,n,u,.24,height),.055,.055,IRON,8)
            for z in range(1,int(height),3):
                fbox(detail,a,t,n,u,.23,z,.18,.16,.06,IRON)
    detail.commit(name+" | windows, doors and masonry",col)
    rz=height+.16
    roof_surface(poly,rz).commit(name+" | hipped roof",col)
    roof_tiles(poly,rz).commit(name+" | clay roof tiles",col)
    chimneys=Mesh()
    x0,x1=min(p[0] for p in poly),max(p[0] for p in poly)
    y0,y1=min(p[1] for p in poly),max(p[1] for p in poly)
    placed=0
    for attempt in range(100):
        x,y=RNG.uniform(x0,x1),RNG.uniform(y0,y1)
        if inside(x,y,poly) and distance(x,y,poly)>2:
            z=roof_height(x,y,poly,rz)
            chimneys.box((x,y,z+.55),(.65,.65,1.25),BRICK)
            chimneys.box((x,y,z+1.17),(.91,.91,.15),STONE2)
            chimneys.box((x,y,z+1.28),(.50,.50,.10),DARK)
            placed+=1
            if placed>=max(1,int(abs(area(poly))/130)): break
    chimneys.commit(name+" | chimneys",col)

print("Building courtyard and street furniture",flush=True)
courtcol=collection("08 • Courtyard")
walls=Mesh()
COLLISION_WALLS=[]
COLLISION_WALL_HEIGHTS=[]
COLLISION_POSTS=[]
def wall(p,q,thickness,height,paint):
    a,b=xy(p),xy(q)
    height += len(COLLISION_WALLS)*.015  # Separate intersecting cap surfaces.
    COLLISION_WALL_HEIGHTS.append(height+.31)
    dx,dy=b[0]-a[0],b[1]-a[1]
    length=math.hypot(dx,dy)
    angle=math.atan2(dy,dx)
    nx,ny=-dy/length*thickness/2,dx/length*thickness/2
    COLLISION_WALLS.append([(a[0]+nx,a[1]+ny),(b[0]+nx,b[1]+ny),
                            (b[0]-nx,b[1]-ny),(a[0]-nx,a[1]-ny)])
    # The visible posts at each wall end are wider than the wall and extend
    # past its ends, so each one needs its own footprint in the layout.
    half=(thickness+.16)/2
    co,si=math.cos(angle),math.sin(angle)
    for x,y in (a,b):
        COLLISION_POSTS.append(([(x+hx*co-hy*si,y+hx*si+hy*co)
            for hx,hy in ((-half,-half),(half,-half),(half,half),(-half,half))],height+.31))
    cx,cy=(a[0]+b[0])/2,(a[1]+b[1])/2
    walls.box((cx,cy,height/2),(length,thickness,height),paint,angle)
    walls.box((cx,cy,.16),(length+.08,thickness+.13,.32),STONE2,angle)
    walls.box((cx,cy,height-.16),(length+.1,thickness+.12,.14),STONE,angle)
    walls.box((cx,cy,height+.015),(length+.18,thickness+.27,.19),STONE,angle)
    for x,y in (a,b):
        walls.box((x,y,height/2+.08),(thickness+.16,thickness+.16,height+.16),paint,angle)
        walls.box((x,y,height+.2),(thickness+.34,thickness+.34,.22),STONE,angle)
wall((568,430),(568,725),1.55,2.55,PLASTER[0])
wall((720,424),(910,424),1.45,2.55,PLASTER[0])
wall((908,415),(908,725),1.55,2.55,PLASTER[0])
wall((568,710),(683,710),1.45,2.55,PLASTER[0])
wall((758,710),(910,710),1.45,2.55,PLASTER[0])
# Low perimeter links visible in the plan.
wall((350,249),(407,249),.85,2.35,PLASTER[2])
wall((350,249),(350,345),.85,2.35,PLASTER[2])
wall((920,162),(1004,162),.85,2.35,PLASTER[1])
wall((1004,162),(1004,255),.85,2.35,PLASTER[1])
wall((1208,535),(1208,612),.85,2.35,PLASTER[2])
wall((916,926),(994,926),.85,2.35,PLASTER[2])
walls.commit("Courtyard and connecting walls",courtcol)

def ring(mesh,cx,cy,outer,inner,z0,z1,mat,n=8,phase=0):
    vs=[]
    for z,r in ((z0,outer),(z0,inner),(z1,outer),(z1,inner)):
        vs.extend((cx+r*math.cos(phase+TAU*i/n),cy+r*math.sin(phase+TAU*i/n),z) for i in range(n))
    fs=[]
    for i in range(n):
        j=(i+1)%n
        fs += [(i,j,2*n+j,2*n+i),(n+j,n+i,3*n+i,3*n+j),
               (2*n+i,2*n+j,3*n+j,3*n+i),(j,i,n+i,n+j)]
    mesh.add(vs,fs,mat)

fountain=Mesh()
cx,cy=xy((730,560))
fountain.tube((cx,cy,.015),(cx,cy,.22),3.35,3.35,STONE2,8)
fountain.tube((cx,cy,.22),(cx,cy,.38),3.18,3.18,STONE,8)
ring(fountain,cx,cy,3.08,2.66,.38,.82,STONE)
ring(fountain,cx,cy,3.17,2.59,.76,.91,STONE2)
fountain.tube((cx,cy,.4),(cx,cy,.67),2.66,2.66,WATER,8)
fountain.tube((cx,cy,.66),(cx,cy,.83),.82,.82,STONE2,12)
fountain.tube((cx,cy,.83),(cx,cy,1.92),.39,.26,STONE,12)
fountain.tube((cx,cy,1.7),(cx,cy,1.91),.45,.95,STONE,16)
fountain.tube((cx,cy,1.91),(cx,cy,2.04),1.08,1.08,STONE2,16)
fountain.tube((cx,cy,2.04),(cx,cy,2.06),.88,.88,WATER,16)
fountain.tube((cx,cy,2.04),(cx,cy,2.38),.24,.13,STONE,12)
fountain.tube((cx,cy,2.38),(cx,cy,2.46),.2,.15,STONE2,12)
for radius in (1.35,2.12):
    ring(fountain,cx,cy,radius,radius-.018,.674,.681,WATER_LIGHT,48,0)
for i in range(8):
    ang=TAU*i/8
    last=(cx+.18*math.cos(ang),cy+.18*math.sin(ang),2.4)
    for j in range(1,10):
        t=j/9
        p=(cx+(.18+1.35*t)*math.cos(ang),cy+(.18+1.35*t)*math.sin(ang),2.4+1.3*t-3*t*t)
        fountain.tube(last,p,.018,.018,WATER_LIGHT,5,True)
        last=p
fountain.commit("Octagonal stone fountain",courtcol)

# Icosahedral leaf clusters, subdivided once for rounded crowns.
def ico_template():
    g=(1+math.sqrt(5))/2
    v=[Vector(p).normalized() for p in [(-1,g,0),(1,g,0),(-1,-g,0),(1,-g,0),
        (0,-1,g),(0,1,g),(0,-1,-g),(0,1,-g),(g,0,-1),(g,0,1),(-g,0,-1),(-g,0,1)]]
    f=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),
       (10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),
       (2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    cache={}
    def mid(a,b):
        key=tuple(sorted((a,b)))
        if key not in cache:
            cache[key]=len(v)
            v.append((v[a]+v[b]).normalized())
        return cache[key]
    new=[]
    for a,b,c in f:
        ab,bc,ca=mid(a,b),mid(b,c),mid(c,a)
        new.extend([(a,ab,ca),(b,bc,ab),(c,ca,bc),(ab,bc,ca)])
    return v,new
ICO_V,ICO_F=ico_template()
def cluster(mesh,center,scale,mat):
    x,y,z=center
    mesh.add([(x+v.x*scale[0],y+v.y*scale[1],z+v.z*scale[2]) for v in ICO_V],ICO_F,mat,True)
for ti,point in enumerate([(630,480),(847,480),(634,660),(847,653)]):
    x,y=xy(point)
    tree=Mesh()
    tree.tube((x,y,.015),(x,y,.18),1.58,1.58,STONE2,8)
    ring(tree,x,y,1.5,1.29,.17,.43,STONE,8)
    tree.tube((x,y,.18),(x,y,.32),1.27,1.27,GRASS,8)
    tree.tube((x,y,.3),(x+.07,y,2.85),.27,.13,BARK,10,True)
    for j in range(7):
        a=TAU*j/7+ti*.6
        end=(x+1.07*math.cos(a),y+1.07*math.sin(a),3.65+RNG.uniform(-.25,.45))
        tree.tube((x+.04,y,1.65+RNG.random()*.65),end,.11,.045,BARK,8,True)
        cluster(tree,end,(.94,.94,.94),RNG.choice(LEAVES))
    for j in range(85):
        a=RNG.random()*TAU
        r=RNG.random()**.5*1.75
        z=4.1+RNG.uniform(-.65,.85)-.22*r
        sz=RNG.uniform(.27,.57)
        cluster(tree,(x+r*math.cos(a),y+r*math.sin(a),z),(sz,sz,sz*.83),RNG.choice(LEAVES))
    for j in range(30):
        a=RNG.random()*TAU
        r=RNG.uniform(.45,1.15)
        cluster(tree,(x+r*math.cos(a),y+r*math.sin(a),.39),(.12,.12,.13),RNG.choice(LEAVES))
    tree.commit("Courtyard tree %02d"%(ti+1),courtcol)

street=Mesh()
# Small wall-mounted lanterns and courtyard benches.
for p,q in [((568,445),(568,705)),((908,435),(908,705))]:
    a,b=xy(p),xy(q)
    side=1 if p[0]<700 else -1
    for t in (.18,.5,.82):
        x=a[0]+(b[0]-a[0])*t+side*.83
        y=a[1]+(b[1]-a[1])*t
        street.tube((x,y,2.12),(x+side*.38,y,2.12),.04,.04,IRON,8)
        xx=x+side*.36
        street.box((xx,y,1.91),(.22,.22,.34),STONE)
        street.box((xx,y,2.1),(.32,.32,.09),IRON)
        street.box((xx,y,1.72),(.26,.26,.07),IRON)
        for dx in (-.11,.11):
            for dy in (-.11,.11):
                street.tube((xx+dx,y+dy,1.74),(xx+dx,y+dy,2.09),.018,.018,IRON,5)
for p in [(610,555),(855,565),(700,455),(768,680)]:
    x,y=xy(p)
    for dx in (-.65,.65):
        street.box((x+dx,y,.27),(.13,.52,.54),IRON)
    for k in range(4):
        street.box((x,y-.22+k*.15,.57),(1.75,.12,.12),WOOD)
street.commit("Lanterns and timber benches",courtcol)

# Presentation cameras and lighting are excluded from the GLB.
studio=collection("09 • Presentation")
def aim(obj,point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()
sun_data=bpy.data.lights.new("Afternoon sun","SUN")
sun_data.energy=3.0
sun_data.angle=math.radians(18)
sun_data.color=(1.0,.86,.69)
sun=bpy.data.objects.new("Afternoon sun",sun_data)
studio.objects.link(sun)
sun.location=(-35,-25,60)
aim(sun,(0,0,0))
world=bpy.context.scene.world
world.use_nodes=True
world.node_tree.nodes.get("Background").inputs["Color"].default_value=(.62,.76,.86,1)
world.node_tree.nodes.get("Background").inputs["Strength"].default_value=.65

def camera(name,location,target,scale):
    data=bpy.data.cameras.new(name)
    obj=bpy.data.objects.new(name,data)
    studio.objects.link(obj)
    obj.location=location
    aim(obj,target)
    data.type='ORTHO'
    data.ortho_scale=scale
    return obj
aerial=camera("Aerial view",(77,-91,100),(0,0,1),105)
detailcam=camera("Courtyard view",(24,-32,31),(0,-1,1),42)
scene=bpy.context.scene
scene.camera=aerial
scene.render.engine='CYCLES'
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.render.resolution_x=1600
scene.render.resolution_y=1200
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.render.film_transparent=False
scene.render.filepath="//../../public/architecture/quarter-aerial.png"
# Open the file in a useful aerial view.
for screen in bpy.data.screens:
    for window_area in screen.areas:
        if window_area.type=='VIEW_3D':
            window_area.spaces.active.region_3d.view_perspective='CAMERA'

def to_three(poly):
    return [[x,-y] for x,y in poly]
def bench_footprint(point):
    x,y=xy(point)
    z=-y
    return {"polygon": [[x-.875,z-.34],[x+.875,z-.34],[x+.875,z+.34],[x-.875,z+.34]], "height": .63}

layout = {
    "ground": to_three(GROUND),
    "solids": [
        {"polygon": to_three(poly), "height": floors*3.05+.35}
        for poly, (_, _, floors, _) in zip(FOOTPRINTS, BUILDINGS)
    ] + [
        {"polygon": to_three(poly), "height": height}
        for poly,height in zip(COLLISION_WALLS,COLLISION_WALL_HEIGHTS)
    ] + [
        {"polygon": to_three(poly), "height": height}
        for poly, height in COLLISION_POSTS
    ] + [bench_footprint(p) for p in [(610,555),(855,565),(700,455),(768,680)]],
    "circles": [
        {"x":xy(p)[0],"z":-xy(p)[1],"radius":radius,"height":height}
        for p,radius,height in [
            ((730,560),3.35,.91),((730,560),.82,2.46),
            ((630,480),1.58,.43),((847,480),1.58,.43),
            ((634,660),1.58,.43),((847,653),1.58,.43),
            ((630,480),.27,3.2),((847,480),.27,3.2),
            ((634,660),.27,3.2),((847,653),.27,3.2),
        ]
    ],
    "spawn": {"x":xy((730,682))[0],"z":-xy((730,682))[1]},
}
layout_path=ROOT/"src/game/data/map-layout.json"
layout_path.parent.mkdir(parents=True,exist_ok=True)
layout_path.write_text(json.dumps(layout,separators=(",",":"))+"\n")

blend=ROOT/"assets/blender/italian-quarter.blend"
glb=ROOT/"public/models/italian-quarter.glb"
blend.parent.mkdir(parents=True,exist_ok=True)
glb.parent.mkdir(parents=True,exist_ok=True)
print("Saving",blend,flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
print("Exporting",glb,flush=True)
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_cameras=False,
    export_lights=False,export_apply=True,export_yup=True,export_materials='EXPORT')
if os.environ.get("MAP_RENDER")=="1":
    for cam,name in [(aerial,"quarter-aerial"),(detailcam,"courtyard-view")]:
        print("Rendering",name,flush=True)
        scene.camera=cam
        scene.render.filepath=str(ROOT/"public/architecture"/(name+".png"))
        bpy.ops.render.render(write_still=True)
print("Map build complete",flush=True)
