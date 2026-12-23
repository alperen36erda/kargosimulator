"""2. aşama: kapılar, adresler, kat sayıları, ağaçlar, direkler, park etmiş araçlar -> data/map.json"""
import pickle, sys, math, json, base64, random
import numpy as np, shapely
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import unary_union, nearest_points, substring
from shapely.strtree import STRtree
from shapely import prepared
from collections import defaultdict, Counter
D=sys.argv[1]; OUT=sys.argv[2]
s=pickle.load(open(D+'/stage1.pkl','rb')); lu=pickle.load(open(D+'/lu.pkl','rb'))
edges,B,H,road=s['edges'],s['B'],s['H'].copy(),s['road']; GX0,GZ0,ST,NX,NZ=s['grid']; X0,X1,Z0,Z1=s['bounds']
R=random.Random(34794)
# --- depo ve benzinlik arsaları
DEPOT=dict(x=-26.0,z=-10.0,w=20.0,l=34.0,h=8.0)     # x derinlik, z uzunluk; kapı batıya (-x) bakar
FUEL=dict(x=128.0,z=212.0)
depot_lot=box(-70,-46,2,28); fuel_lot=box(98,188,160,232)
def bspl(x,z):
    u=(x-GX0)/ST; v=(z-GZ0)/ST; i=int(math.floor(u)); j=int(math.floor(v)); fu=u-i; fv=v-j
    b=lambda t:((1-t)**3/6,(3*t**3-6*t*t+4)/6,(-3*t**3+3*t*t+3*t+1)/6,t**3/6)
    bu=b(fu); bv=b(fv); r=0
    for a in range(4):
        for c in range(4): r+=bv[a]*bu[c]*H[min(max(j-1+a,0),NZ-1),min(max(i-1+c,0),NX-1)]
    return r
def flatten(x0,x1,z0,z1,h):
    for j in range(NZ):
        for i in range(NX):
            x=GX0+i*ST; z=GZ0+j*ST
            dx=max(x0-x,0,x-x1); dz=max(z0-z,0,z-z1); d=math.hypot(dx,dz)
            if d<1: H[j,i]=h
            elif d<30: t=d/30; t=t*t*(3-2*t); H[j,i]=h*(1-t)+H[j,i]*t
flatten(-62,6,-50,34,bspl(-78,-8)); flatten(92,164,190,236,bspl(128,176))
gr=[]
for e in edges:
    g=e['g']; n=max(2,int(g.length/8)); q=[g.interpolate(i/n,normalized=True).coords[0] for i in range(n+1)]
    hs=[bspl(*p) for p in q]
    gr.append(max(abs(hs[i+1]-hs[i])/(g.length/n) for i in range(n)))
print('eğim: ort %.3f  p95 %.3f  max %.3f'%(np.mean(gr),np.percentile(gr,95),max(gr)))
# --- arsa üstündeki binaları kaldır
B=[b for b in B if not b['g'].intersects(depot_lot) and not b['g'].intersects(fuel_lot)]
polys=[b['g'] for b in B]; bt=STRtree(polys)
et=STRtree([e['g'] for e in edges])
zone=defaultdict(list)
for c,t,n,g in lu: zone[c].append(g)
zu={k:prepared.prep(unary_union(v)) for k,v in zone.items()}
def inz(k,p): return k in zu and zu[k].contains(p)
names=sorted({e['name'] or 'Ara Sokak' for e in edges}); ni={n:i for i,n in enumerate(names)}
W=[]
CLS={'primary':0,'secondary':1,'tertiary':2,'residential':3,'unclassified':3,'living_street':3,'service':4,'unknown':4}
for bi,b in enumerate(B):
    g=b['g']; c=g.centroid; A=g.area; cls=b['cls']; co=list(g.exterior.coords)[:-1]; n=len(co)
    # tür
    if cls=='mosque': typ='mosque'
    elif cls in('university','dormitory'): typ='uni'
    elif cls in('school','kindergarten') or ((inz('school',c)) and A>250): typ='school'
    elif cls=='industrial' or (inz('industrial',c) and A>120) or (A>650 and c.x<-150 and c.y<-180) or A>1500: typ='ind'
    elif c.x>370 and c.y<-255 and A>200: typ='site'
    elif c.y>235 and c.x>-190 and A>170: typ='villa' if A<420 else 'site'
    elif A<75: typ='ev'
    elif A<150: typ='ev' if R.random()<.45 else 'apt'
    else: typ='apt'
    fl={'mosque':2,'uni':R.choice([4,5]),'school':3,'ind':1,'site':R.choice([4,5,5]),'villa':R.choice([2,3]),
        'ev':1 if (A<60 and R.random()<.6) else R.choice([1,2,2]),'apt':R.choice([3,3,4]) if A<200 else R.choice([3,4,4,5])}[typ]
    if b['fl'] and typ not in('ind','mosque'): fl=max(1,min(7,int(b['fl'])))
    # kapı duvarı
    best=None
    for i in range(n):
        p,q=co[i],co[(i+1)%n]; L=math.dist(p,q)
        if L<2.6: continue
        nx,nz=(q[1]-p[1])/L,-(q[0]-p[0])/L   # dış normal (saat yönü -> kontrol)
        m=((p[0]+q[0])/2,(p[1]+q[1])/2)
        if g.contains(Point(m[0]+nx*.3,m[1]+nz*.3)): nx,nz=-nx,-nz
        f=Point(m[0]+nx*1.3,m[1]+nz*1.3)
        for k in et.query(f.buffer(45)):
            e=edges[k]
            rp=e['g'].interpolate(e['g'].project(f)); d=rp.distance(f)-e['w']/2
            if d>42: continue
            vx,vz=rp.x-f.x,rp.y-f.y; vl=math.hypot(vx,vz)+1e-6; dot=(vx*nx+vz*nz)/vl
            cost=d+(1-dot)*9+(6 if not e['name'] else 0)-min(L,8)*.25+(0 if dot>.1 else 14)
            if best is None or cost<best[0]: best=(cost,i,m,(nx,nz),k,d,rp,L,f)
    if best is None: b['door']=None; b['typ']=typ; b['fl']=fl; continue
    cost,i,m,nn,k,d,rp,L,f=best
    ray=LineString([f,rp]); blocked=any(polys[j].intersects(ray) for j in bt.query(ray) if j!=bi)
    b.update(typ=typ,fl=fl,door=(m[0],m[1],nn[0],nn[1]),wall=i,edge=int(k),sd=d,ok=not blocked and d<34 and typ!='mosque',L=L)
    b['shop']=bool(typ in('apt','ev') and CLS[edges[k]['cls']]<=2 and d<14 and L>5.5 and R.random()<.8) or bool(typ=='apt' and d<7 and L>7 and R.random()<.13)
# adres numaraları
byname=defaultdict(list)
for b in B:
    if b.get('door'): byname[edges[b['edge']]['name'] or 'Ara Sokak'].append(b)
for nme,l in byname.items():
    pts=np.array([p for e in edges if (e['name'] or 'Ara Sokak')==nme for p in e['g'].coords]); c=pts.mean(0)
    u=np.linalg.svd(pts-c,full_matrices=False)[2][0]
    if u[0]+u[1]<0: u=-u
    sides={0:[],1:[]}
    for b in l:
        e=edges[b['edge']]['g']; P0=Point(b['door'][0],b['door'][1]); t=e.project(P0); a=np.array(e.interpolate(max(t-1,0)).coords[0]); q=np.array(e.interpolate(min(t+1,e.length)).coords[0]); dr=q-a
        if dr@u<0: dr=-dr
        v=np.array(b['door'][:2])-a; sides[0 if dr[0]*v[1]-dr[1]*v[0]>0 else 1].append((float((np.array(b['door'][:2])-c)@u),b))
    for sd,ls in sides.items():
        for j,(t,b) in enumerate(sorted(ls,key=lambda a:a[0])): b['no']=2*j+1+sd
print(Counter(b['typ'] for b in B),'teslim edilebilir',sum(1 for b in B if b.get('ok')),'dükkan',sum(1 for b in B if b.get('shop')))
# --- yol kenarı: direkler, park etmiş araçlar, konteyner, kasis
nodes={}; deg=Counter()
def nid(p):
    p=(round(p[0],1),round(p[1],1)); return nodes.setdefault(p,len(nodes))
for e in edges:
    c=list(e['g'].coords); e['a']=nid(c[0]); e['b']=nid(c[-1]); deg[e['a']]+=1; deg[e['b']]+=1
bigb=unary_union([p.buffer(.05) for p in polys]); pb=prepared.prep(unary_union([p.buffer(1.0) for p in polys]))
proad=prepared.prep(road); doors=[Point(b['door'][0]+b['door'][2]*2,b['door'][1]+b['door'][3]*2) for b in B if b.get('door')]; dt=STRtree(doors)
def at(g,t): 
    p=g.interpolate(t); q=g.interpolate(min(t+.5,g.length)); a=g.interpolate(max(t-.5,0)); dx,dz=q.x-a.x,q.y-a.y; l=math.hypot(dx,dz) or 1; return p.x,p.y,dx/l,dz/l
poles=[];parked=[];bins=[];bumps=[];placed=[]
lots=unary_union([depot_lot,fuel_lot,box(-86,-24,-60,8)]); plots=prepared.prep(lots)
for ei,e in enumerate(edges):
    g=e['g'];L=g.length;w=e['w'];cl=CLS[e['cls']]
    if L>26 and cl<4:
        side=1 if R.random()<.5 else -1; k=max(1,round(L/34)); row=[]
        for i in range(k+1):
            t=min(max(7,i*L/k),L-7); x,z,dx,dz=at(g,t); o=w/2+.75; q=(x-dz*o*side,z+dx*o*side); pq=Point(q)
            if pb.contains(pq) or proad.contains(pq.buffer(.35)) or plots.contains(pq): row.append(None); continue
            if row and row[-1] and math.dist(row[-1][:2],q)<14: continue
            row.append((q[0],q[1],math.atan2(-(-dz*side),-(dx*side))))
        poles.append([r for r in row])
    if cl in(3,4) and L>40 and w>=5.6 and not e['ow']:
        side=1 if R.random()<.5 else -1; t=14+R.random()*8
        while t<L-14:
            x,z,dx,dz=at(g,t); o=w/2+.15; q=(x-dz*o*side,z+dx*o*side); foot=LineString([(q[0]-dx*2.4,q[1]-dz*2.4),(q[0]+dx*2.4,q[1]+dz*2.4)]).buffer(1.0)
            if R.random()<.36 and not pb.intersects(foot) and not plots.intersects(foot) and not len(dt.query(foot.buffer(1.4),predicate='intersects')) and all(math.dist(q,p)>5.8 for p in placed[-40:]) :
                h=math.atan2(dx,dz)*1.0
                if side<0: h+=math.pi
                if R.random()<.12: h+=math.pi
                ok=all(ei2==ei or edges[ei2]['g'].distance(Point(q))>edges[ei2]['w']/2+1.4 for ei2 in et.query(Point(q).buffer(9)))
                if ok: parked.append((q[0],q[1],h)); placed.append(q)
            t+=5.6+R.random()*7
    if cl==3 and L>90 and R.random()<.5: x,z,dx,dz=at(g,L*(.4+.2*R.random())); bumps.append((x,z,math.atan2(dx,dz),w))
    if cl in(2,3) and L>60 and R.random()<.33:
        x,z,dx,dz=at(g,L*(.25+.5*R.random())); side=R.choice([1,-1]); o=w/2+1.05; q=(x-dz*o*side,z+dx*o*side)
        if not pb.contains(Point(q)) and not proad.contains(Point(q).buffer(.6)) and all(math.dist(q,p)>4 for p in placed): bins.append((q[0],q[1],math.atan2(dx,dz)))
print('direk',sum(len([r for r in p if r]) for p in poles),'park',len(parked),'çöp',len(bins),'kasis',len(bumps),'düğüm',len(nodes))
# --- ağaçlar
trees=[]; cell=defaultdict(list)
broad=prepared.prep(road.buffer(1.7)); bb2=prepared.prep(unary_union([p.buffer(2.2) for p in polys])); rd=STRtree([e['g'] for e in edges])
rays=STRtree([LineString([(b['door'][0]+b['door'][2]*.5,b['door'][1]+b['door'][3]*.5),(b['door'][0]+b['door'][2]*9,b['door'][1]+b['door'][3]*9)]).buffer(1.6) for b in B if b.get('door')])
def tryt(x,z,sp,kind,sc):
    c=(int(x//8),int(z//8))
    for i in(-1,0,1):
        for j in(-1,0,1):
            for t in cell[(c[0]+i,c[1]+j)]:
                if math.dist(t[:2],(x,z))<sp: return False
    p=Point(x,z)
    if broad.contains(p) or bb2.contains(p) or plots.contains(p) or len(rays.query(p,predicate='intersects')): return False
    t=(x,z,kind,sc); cell[c].append(t); trees.append(t); return True
forest=unary_union([g for c,t,n,g in lu if c in('forest',)]); pf=prepared.prep(forest)
hood=prepared.prep(unary_union([p.buffer(24) for p in polys]))
def near(x,z,r): return len(rd.query(Point(x,z).buffer(r),predicate='intersects'))>0
for _ in range(60000):
    x=R.uniform(X0-60,X1+60); z=R.uniform(Z0-60,Z1+60); p=Point(x,z)
    out=x<X0+20 or x>X1-20 or z<Z0+20 or z>Z1-20
    isf=pf.contains(p) or out
    if isf:
        if near(x,z,42) or (out and R.random()<.5): tryt(x,z,5.2,0 if R.random()<.45 else 1,R.uniform(.85,1.35))
        elif R.random()<.10: tryt(x,z,9,0 if R.random()<.5 else 1,R.uniform(1.0,1.5))
    elif hood.contains(p):
        if R.random()<.10: tryt(x,z,7.5,R.choice([1,1,2,2,3]),R.uniform(.55,.95))
    elif R.random()<.055: tryt(x,z,8,R.choice([0,1,1,2]),R.uniform(.7,1.2))
print('ağaç',len(trees),Counter(t[2] for t in trees))
# --- çıktı
def b64(a,t): return base64.b64encode(np.asarray(a,dtype=t).tobytes()).decode()
q=lambda v:int(round(v*10))
out=dict(b=[X0,X1,Z0,Z1],h=dict(x0=GX0,z0=GZ0,s=ST,nx=NX,nz=NZ,d=b64(np.round(H*100).ravel(),'<i2')),names=names,
 nodes=[[q(p[0]),q(p[1])] for p in nodes],
 edges=[[e['a'],e['b'],q(e['w']),CLS[e['cls']],ni[e['name'] or 'Ara Sokak'],e['ow'],[v for p in list(e['g'].coords)[1:-1] for v in(q(p[0]),q(p[1]))]] for e in edges],
 bld=[],trees=b64([[q(t[0]),q(t[1]),t[2]*1000+int(t[3]*100)] for t in trees],'<i2'),
 poles=[[[q(r[0]),q(r[1]),round(r[2],2)] if r else 0 for r in p] for p in poles if any(p)],
 parked=[[q(p[0]),q(p[1]),round(p[2],2)] for p in parked],bins=[[q(p[0]),q(p[1]),round(p[2],2)] for p in bins],bumps=[[q(p[0]),q(p[1]),round(p[2],2),q(p[3])] for p in bumps],
 depot=DEPOT,fuel=FUEL,zones=[])
T=['ev','apt','site','villa','ind','school','uni','mosque']
for b in B:
    co=list(b['g'].exterior.coords)[:-1]
    r=[T.index(b['typ']),b['fl'],[q(v) for p in co for v in p]]
    if b.get('door'): r+=[b['wall'],b['edge'],b['no'],(1 if b['ok'] else 0)|(2 if b['shop'] else 0),round(b['door'][2],3),round(b['door'][3],3)]
    out['bld'].append(r)
Z={'forest':0,'park':1,'grass':1,'pitch':2,'cemetery':1,'school':3,'industrial':3,'university':4,'construction':5,'scrub':0,'playground':2,'residential':6}
for c,t,n,g in lu:
    if c not in Z: continue
    for p in getattr(g,'geoms',[g]):
        if p.geom_type=='Polygon' and p.area>80:
            p=p.simplify(1.2); out['zones'].append([Z[c],[q(v) for a in list(p.exterior.coords)[:-1] for v in a]])
out['zones'].sort(key=lambda z:{6:0,0:1,3:2,4:3,5:4,1:5,2:6}[z[0]])
json.dump(out,open(OUT,'w'),ensure_ascii=False,separators=(',',':'))
import os; print('json KB',os.path.getsize(OUT)//1024)
