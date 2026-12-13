"""Build the original Chow Kit miniature set. Run with npm run models.
Coordinates below use metres, Y up and +Z toward the street/viewer.
"""
import bpy, math, random, os
import sys, site
try: import numpy
except ImportError: sys.path.append(site.getusersitepackages())
from mathutils import Vector, Euler
from math import sin, cos, pi, tau
R=random.Random(2099)
out=os.path.abspath(os.path.join(os.path.dirname(__file__),'../public/models'))
os.makedirs(out,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
palette={}
v=[]; faces=[]; inks=[]; curved=[]
objects=[]
def ink(col):
    if col not in palette:
        m=bpy.data.materials.new(col)
        m.use_nodes=True
        bs=m.node_tree.nodes.get("Principled BSDF")
        rgb=[(int(col[-6:][i:i+2],16)/255)**2.2 for i in range(0,6,2)]
        m.diffuse_color=(*rgb,1)
        bs.inputs["Base Color"].default_value=(*rgb,1)
        bs.inputs["Roughness"].default_value=.33
        if col.startswith('lit'):
            bs.inputs["Emission"].default_value=(*rgb,1)
        palette[col]=m
    return palette[col]
def add(pts,fs,c,smooth=False):
    n=len(v)
    v.extend((x,-z,y) for x,y,z in pts)
    for f in fs:
        faces.append([n+i for i in f]); inks.append(c); curved.append(smooth)
def node(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],faces)
    cols=list(dict.fromkeys(inks))
    for col in cols: mesh.materials.append(ink(col))
    for p,c,s in zip(mesh.polygons,inks,curved):
        p.material_index=cols.index(c)
        p.use_smooth=s
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    v.clear();faces.clear();inks.clear();curved.clear()
    objects.append(obj)
def export(name):
    if v:node(name)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out,name+'.glb'),export_format='GLB',export_yup=True,export_texcoords=False,export_cameras=False,export_lights=False)
    for obj in objects:bpy.data.objects.remove(obj,do_unlink=True)
    objects.clear()
def box(x,y,z,w,h,d,c,rot=(0,0,0)):
    a=Euler(rot).to_matrix()
    add([a@Vector((u*w*.5,b*h*.5,l*d*.5))+Vector((x,y,z)) for l in (-1,1) for b in (-1,1) for u in (-1,1)],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(1,3,7,5),(0,4,6,2)],c)
def tube(p,q,r,c,n=10,r2=None):
    r2=r if r2 is None else r2
    p,q=Vector(p),Vector(q)
    w=(q-p).normalized()
    u=w.orthogonal().normalized(); b=w.cross(u)
    add([o+rr*(cos(i*tau/n)*u+sin(i*tau/n)*b) for o,rr in ((p,r),(q,r2)) for i in range(n)], [tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],c)
def loft(rows,c,n=10,smooth=False,phase=0,jitter=0):
    # y, half width/depth, center offsets
    pts=[]
    for row in rows:
        y,rx,rz,*rest=row
        dx,dz=rest or (0,0)
        for i in range(n):
            t=tau*i/n+phase
            pts.append((dx+rx*sin(t),y+R.uniform(-jitter,jitter),dz+rz*cos(t)))
    k=(len(rows)-1)*n
    fs=[tuple(reversed(range(n))),tuple(range(k,k+n))]
    for j in range(0,k,n):
        for i in range(n):
            a,b=j+i,j+(i+1)%n
            fs.append((a,b,b+n,a+n))
    add(pts,fs,c,smooth)
def ball(x,y,z,w,h,d,c,n=8):
    loft([(y-h*cos(i*pi/6),w*max(.01,sin(i*pi/6)),d*max(.01,sin(i*pi/6)),x,z) for i in range(7)],c,n,True)
black='10141d'; tire='18191e'; dark='293440'; iron='526171'; steel='9aa8ac'; cement='827b79'; white='ded9c9'; glass='143344'; red='bc343c'; orange='fb6926'; mint='lit43fff9'; pink='litff164d'; warm='litffba68'; ice='litbdfaff'
# Straits shophouse. Arcades, shutters, aircon condensers, balconies, awnings.
for variant,paint in enumerate(['b2aa95','839693','97716b']):
    levels=[3,2,4][variant]
    top=3.9+levels*3.12
    box(0,top/2,-3.3,7.46,top,6.6,paint)
    box(0,1.6,.065,6.95,3.15,.14,dark)
    for i in range(24):box(0,.1+i*.12,.153,6.65,.029,.04,iron)
    for i in [-1,1]:
        x=i*3.46
        box(x,top/2,.15,.47,top,.34,cement)
        box(x,1.66,1.65,.35,3.32,.36,paint)
        box(x,.32,1.65,.47,.64,.47,iron)
        for y in [3.13,3.27,top-.3]:box(x,y,1.65 if y<4 else .17,.61,.115,.54,white)
        tube((x-i*.36,0,.24),(x-i*.36,top,.24),.056,iron)
    box(0,3.35,.92,7.5,.22,2.62,iron)
    box(0,3.46,1.08,7.5,.12,2.6,paint)
    box(0,3.14,1.27,3.4,.05,.08,ice)
    box(0,3.86,1.99,7.36,.97,.29,black)
    for l in range(levels):
        y=5.9+l*3.12
        for j in [-1,0,1]:
            x=j*2.1
            box(x,y,.055,1.7,2.34,.15,cement)
            box(x,y,.15,1.48,2.08,.086,black)
            for i in [-1,1]:
                box(x+i*.36,y,.203,.65,1.91,.04,R.choice([glass,glass,glass,'lit9d6738','lit367374']))
            for dy in [-.76,.53,.77]:box(x,y+dy,.24,1.49,.045,.05,iron)
            for dy in [-1.12,1.12]:box(x,y+dy,.24,1.88,.13,.26,paint)
            if (j+l+variant)%4==0:
                box(x,y-.87,.53,1.2,.62,.59,steel)
                box(x+.39,y-.87,.835,.25,.57,.05,iron)
                tube((x-.19,y-.86,.825),(x-.19,y-.86,.862),.27,black,14)
                for s in range(-3,4):box(x-.19,y-.86+.07*s,.875,.52,.014,.03,steel)
            if variant==1:
                for i in [-1,1]:
                    box(x+.58*i,y,.34,.38,2,.14,'42615c')
                    for s in range(12):box(x+.58*i,y-.88+s*.155,.43,.37,.056,.063,dark)
        box(0,y-1.41,.34,7.5,.18,.95,white)
        if (l+variant)%2==0:
            for dy in [-1,-.54]:box(0,y+dy,.83,7,.045,.045,iron)
            for j in range(32):box(j*.22-3.41,y-.94,.83,.025,.85,.03,iron)
    for dy,w in [(-.28,.67),(.03,.95),(.28,.7)]:box(0,top+dy,.19,7.48,.21,w,white)
    tube((1,top,-.12),(1,top+3.5,-.12),.032,black)
    for j in range(5):box(1,top+3-j*.22,-.12,1.6-j*.2,.04,.04,dark)
    export('shophouse'+str(variant))
# Charred compact hatchback
body='bcbdbb'
box(0,.45,0,1.72,.49,3.72,dark)
loft([(.46,.92,1.96),(.84,.93,1.98),(.99,.9,1.91),(1.13,.87,1.35,0,-.36)],body,8,False,pi/8)
loft([(.94,.9,1.51,0,-.28),(1.54,.73,.99,0,-.57)],glass,8,False,pi/8)
box(0,1.553,-.52,1.32,.066,1.8,iron,(.03,0,0))
box(0,1.58,-1.43,1.44,.066,.26,black)
for s in [-1,1]:
    for z in [1.24,-1.21]:
        def rim(a,b,r,c): tube((s*a,.405,z),(s*b,.405,z),r,c,18)
        rim(.68,.955,.398,tire);rim(.95,.969,.265,iron);rim(.97,.982,.225,black);rim(.98,.99,.082,steel)
        for i in range(5):box(s*.99,.405,z,.015,.49,.038,steel,(i*pi/5,0,0))
        box(s*.52,.81,z*1.48,.47,.165,.14,'litff4e29' if z<0 else ice,(0,s*.29,0))
    for z,zt in [(1.14,.28),(-.21,-.31),(-1.58,-1.37)]:tube((s*.812,.91,z),(s*.656,1.55,zt),.059,iron,6)
    box(s*.865,.75,-.07,.08,.46,1.56,iron)
    box(s*.9,.84,-.61,.04,.05,.21,steel)
    box(s*.985,1.02,.87,.25,.158,.21,dark)
    box(0,.51,s*1.868,1.67,.21,.14,black)
    box(0,.55,s*1.95,.46,.115,.035,steel)
box(.01,1.12,1.47,1.54,.12,.89,dark,(-.28,.035,-.09))
box(.02,1.04,1.68,1.14,.12,.67,black,(-.125,0,.12))
export('myvi')
# City bus with livery, destination box, broken panes and roof vents
box(0,1.58,0,2.54,2.41,10.4,white)
box(0,.63,0,2.62,.65,10.48,'1854a1')
box(0,.985,0,2.63,.09,10.5,red)
box(0,2.16,0,2.62,1.46,10.51,black)
box(0,3,0,2.6,.22,10.46,red)
box(0,3.24,-.6,2.1,.33,5,cement)
for s in [-1,1]:
    for i in range(8):
        z=i*1.22-4.29
        box(1.316*s,2.17,z,.025,1.24,1.15,R.choice([glass,glass,dark,'lit65432e']))
        box(1.34*s,2.52,z,.032,.038,1.16,iron)
        if i in [3,6,2]:box(1.36*s,2.16,z,.03,.042,1.47,steel,(.75,0,0))
    for z in [-3.25,3.14]:
        tube((.86*s,.51,z),(1.36*s,.51,z),.5,tire,20)
        tube((1.36*s,.51,z),(1.39*s,.51,z),.31,steel,16)
        tube((1.39*s,.51,z),(1.41*s,.51,z),.204,dark,16)
    box(.6*s,2.04,5.266,1.15,1.29,.046,glass)
    box(.88*s,.87,5.26,.54,.18,.065,warm)
    box(1.55*s,2.24,4.92,.22,.38,.15,black)
    box(1.39*s,2.48,4.91,.58,.075,.085,iron)
box(0,1.2,5.23,2.56,.24,.07,red)
for i in range(6):box(0,.45+i*.077,5.26,1.1,.04,.03,dark)
box(0,2.853,5.28,2.48,.36,.098,black)
for i in [0,1]:box(1.345,1.58,4.04+i*.65,.047,2.25,.55,black)
export('rapidkl')
# Street furniture
tube((0,0,0),(0,6.74,0),.11,iron,12,.059)
tube((0,0,0),(0,1.12,0),.16,dark)
tube((0,6.74,0),(0,7.37,1),.067,iron)
tube((0,7.37,1),(0,7.5,2.25),.058,iron)
box(0,7.48,2.3,.46,.16,1.16,dark)
box(0,7.385,2.29,.41,.055,1.03,ice)
for i in range(5):tube((0,1.1+i*.22,0),(0,1.21+i*.22,0),.119,orange)
export('lamp')
for s in [-1,1]:
    for z in [-.64,.64]:tube((1.39*s,0,z),(1.39*s,2.34,z),.038,steel)
    box(0,2.49,.43*s,3.32,.063,.98,red,(s*.41,0,0))
    for j in range(8):
        box(0,2.29,.91*s,2.95,.1,.08,red)
        box(j*.414-1.45,2.19,.88*s,.408,.265,.05,red if j%2 else white)
box(0,1.98,0,1.7,.08,.08,warm)
box(0,.52,0,2.85,1,.95,'257474')
box(0,1.04,0,3.03,.065,1.06,steel)
for x in [-1,-.45,.1]:
    tube((x,1.08,0),(x,1.4,0),.212,steel)
    tube((x,1.4,0),(x,1.44,0),.236,iron)
    ball(x,1.46,0,.058,.045,.056,black)
for i in range(5):tube((.4+i*.16,1.06,.26),(.4+i*.16,1.29,.26),.063,orange if i%2 else red)
export('mamak')
for s in [-1,1]:
    for j in [-1,1]:box(.88*s,.59,.193*j,.12,1.23,.137,iron,(.34*j,0,0))
for y in [.48,.9]:
    box(0,y,0,2.49,.32,.118,white)
    for i in range(7):box(-1.02+i*.346,y,0,.181,.35,.134,red,(0,0,-.49))
for s in [-1,1]:tube((s*.89,1.14,0),(s*.89,1.33,0),.09,'litff7924')
export('barricade')
# Fictional first-person props. Local -Z points into the scene.
for style in range(3):
    accent=[mint,'litff9c2b',pink][style]
    paint=['405268','784344','bd3434'][style]
    ball(0,-.115,.035,.08,.1,.117,black)
    for i in range(4):box(-.039,-.071-i*.03,-.037,.092,.027,.062,iron,(.05,0,.18))
    if style==2:
        tube((0,-.194,0),(0,.153,0),.067,paint,16)
        for y in [-.16,-.09,.12,.16,.18]:tube((0,y,0),(0,y+.012,0),.071,black,16)
        tube((0,.192,0),(0,.23,0),.049,accent)
        tube((0,.224,0),(.012,.302,0),.027,'litff9b2f',8,.003)
        for s in [-1,1]:box(0,.057,.069*s,.095,.035,.008,white)
    else:
        box(0,-.035,.02,.137,.148,.39,black)
        box(0,.008,-.075,.142,.107,.424,paint)
        box(0,.06,-.084,.106,.018,.414,iron)
        for j in range(19):box(0,.073,.103-j*.02,.093,.012,.011,dark)
        for s in [-1,1]:
            box(s*.074,.002,-.124,.012,.041,.267,black)
            for i in range(6):box(.081*s,.002,-.11-i*.023,.005,.026,.009,accent,(.28,0,0))
            box(.065*s,-.035,.062,.032,.05,.19,iron)
            for z in [-.02,.084]:tube((s*.077,-.04,z),(s*.084,-.04,z),.011,steel,6)
        box(0,.021,.14,.118,.088,.018,dark)
        box(0,.021,.15,.093,.048,.006,black)
        for s in [-1,1]:box(.052*s,.021,.153,.006,.038,.005,accent)
        if style==0:
            for s in [-1,1]:
                box(s*.048,.119,-.016,.014,.083,.069,black,(0,0,.14*s))
                box(s*.048,.12,.021,.006,.029,.004,accent)
            box(0,.164,-.016,.095,.013,.069,dark)
            box(0,.098,-.384,.013,.058,.022,black)
            box(0,.126,-.375,.007,.01,.009,accent)
        for j in range(1+style):
            y=.027-j*.067
            tube((0,y,-.22),(0,y,-.59),.035,iron,14)
            tube((0,y,-.559),(0,y,-.66),.044,dark,14)
            for i in range(3):tube((0,y,-.557-i*.019),(0,y,-.564-i*.019),.045,accent if i==1 else steel,14)
        box(0,-.047,-.354,.112,.112,.199,paint)
        for j in range(7):box(0,-.055,-.291-.022*j,.122,.099,.013,black)
        ball(-.049,-.117,-.34,.081,.077,.104,dark)
        for j in range(4):box(-.085,-.049,-.29-j*.034,.057,.107,.03,black,(-.13,0,-.1))
    export(['pulse','scatter','flare'][style])

# First-person sleeves meet the same gloves used by the full-body rig.
for name,p,q in [('left',(-.055,-.14,-.34),(-.3,-.43,-.01)),('right',(.03,-.148,.02),(.114,-.32,.45))]:
    a,b=Vector(p),Vector(q)
    for start,end,r,c in [(0,.22,.067,black),(.22,.34,.078,iron),(.34,.38,.078,mint),(.38,.43,.08,black),
                          (.43,.56,.09,'ffab15'),(.56,.66,.097,'b84312'),(.66,1,.101,'ffab15')]:
        tube(a.lerp(b,start),a.lerp(b,end),r,c,14,r+.007)
    node(name)
export('sleeves')
actors=os.path.join(os.path.dirname(__file__),'actors.py')
with open(actors) as source:exec(compile(source.read(),actors,'exec'))
