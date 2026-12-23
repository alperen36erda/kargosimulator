"""Gerçek Nişantepe verisini (Overture Maps / OpenStreetMap + AWS Terrain Tiles) oyun haritasına çevirir.
Kullanım: python build_map.py <pkl_klasörü> <çıktı.json>"""
import pickle, sys, math, json, base64
import numpy as np
import shapely, shapely.wkb
from shapely.geometry import LineString, Polygon, Point, box, MultiLineString
from shapely.ops import unary_union, linemerge
from shapely.strtree import STRtree
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image
D = sys.argv[1]; OUT = sys.argv[2]
seg = pickle.load(open(D+'/seg.pkl','rb')); bld = pickle.load(open(D+'/bld.pkl','rb'))
land = pickle.load(open(D+'/land.pkl','rb')); land2 = pickle.load(open(D+'/land2.pkl','rb'))
LON0, LAT0 = 29.2631, 41.0386
KX = 111320*math.cos(math.radians(LAT0)); KZ = 111050
X0, X1, Z0, Z1 = -830, 810, -690, 720       # oyun alanı (m)
def P(c): return ((c[0]-LON0)*KX, -(c[1]-LAT0)*KZ)
def G(w):
    return shapely.transform(shapely.wkb.loads(w), lambda a: np.c_[(a[:,0]-LON0)*KX, -(a[:,1]-LAT0)*KZ])
bounds = box(X0, Z0, X1, Z1)
DRV = {'primary':10.5,'secondary':8.0,'tertiary':8.0,'residential':6.4,'unclassified':6.4,'living_street':5.6,'service':5.0,'unknown':5.0}
RANK = {'primary':0,'secondary':1,'tertiary':2,'residential':3,'unclassified':3,'living_street':3,'service':4,'unknown':4}
lines = []
for s in seg:
    if s['subtype']!='road' or s['class'] not in DRV: continue
    g = G(s['geometry'])
    if g.geom_type!='LineString' or not g.intersects(bounds): continue
    ow = 0
    for r in (s.get('access_restrictions') or []):
        w = r.get('when') or {}
        if r.get('access_type')=='denied' and w.get('heading')=='backward' and not w.get('mode') and not r.get('between'): ow = 1
        if r.get('access_type')=='denied' and w.get('heading')=='forward' and not w.get('mode') and not r.get('between'): ow = -1
    c = [tuple(np.round(p,2)) for p in g.coords]
    if ow==-1: c = c[::-1]; ow = 1
    lines.append(dict(c=c, cls=s['class'], name=(s['names'] or {}).get('primary'), ow=ow))
# ortak köşelerden böl
from collections import Counter, defaultdict
cnt = Counter()
for l in lines:
    for i,p in enumerate(l['c']): cnt[p] += 2 if i in (0,len(l['c'])-1) else 1
edges = []
for l in lines:
    cur=[l['c'][0]]
    for i,p in enumerate(l['c'][1:],1):
        cur.append(p)
        if cnt[p]>1 or i==len(l['c'])-1:
            if len(cur)>1: edges.append(dict(c=cur, cls=l['cls'], name=l['name'], ow=l['ow']))
            cur=[p]
# sınırda kırp
inner = box(X0+25, Z0+25, X1-25, Z1-25)
cl=[]
for e in edges:
    g=LineString(e['c']).intersection(inner)
    for q in getattr(g,'geoms',[g]):
        if q.geom_type=='LineString' and q.length>1:
            cl.append({**e,'c':[tuple(np.round(p,2)) for p in q.coords]})
edges=cl
def comps(edges):
    par={}
    def f(a):
        while par.setdefault(a,a)!=a: par[a]=par[par[a]]; a=par[a]
        return a
    for e in edges: par[f(e['c'][0])]=f(e['c'][-1])
    c=defaultdict(list)
    for e in edges: c[f(e['c'][0])].append(e)
    return sorted(c.values(), key=lambda v:-sum(LineString(e['c']).length for e in v))
cc=comps(edges); print('bileşenler',[round(sum(LineString(e['c']).length for e in c)) for c in cc[:6]])
edges=cc[0]
# kısa çıkmaz servis yollarını at, 2 dereceli düğümleri birleştir
for _ in range(3):
    deg=Counter(); 
    for e in edges: deg[e['c'][0]]+=1; deg[e['c'][-1]]+=1
    edges=[e for e in edges if not (LineString(e['c']).length<18 and min(deg[e['c'][0]],deg[e['c'][-1]])==1)]
merged=True
while merged:
    merged=False
    inc=defaultdict(list)
    for i,e in enumerate(edges): inc[e['c'][0]].append(i); inc[e['c'][-1]].append(i)
    dead=set()
    for p,l in inc.items():
        if len(l)==2 and l[0]!=l[1] and not (set(l)&dead):
            a,b=edges[l[0]],edges[l[1]]
            if a['name']!=b['name'] or a['ow']!=b['ow'] or RANK[a['cls']]!=RANK[b['cls']]: continue
            if a['ow']:
                if a['c'][-1]==p and b['c'][0]==p: c=a['c']+b['c'][1:]
                elif b['c'][-1]==p and a['c'][0]==p: c=b['c']+a['c'][1:]
                else: continue
            else:
                ca=a['c'] if a['c'][-1]==p else a['c'][::-1]; cb=b['c'] if b['c'][0]==p else b['c'][::-1]; c=ca+cb[1:]
            if c[0]==c[-1]: continue
            edges[l[0]]={**a,'c':c}; dead.add(l[1]); merged=True
            dead.add(l[0]) # bu turda tekrar dokunma
            edges[l[1]]=None
    edges=[e for e in edges if e]
# yumuşat
def smooth(c):
    if len(c)<3: return c
    a=np.array(c)
    for _ in range(2):
        q=a[:-1]*.75+a[1:]*.25; r=a[:-1]*.25+a[1:]*.75
        a=np.vstack([a[:1],np.stack([q,r],1).reshape(-1,2)[1:-1],a[-1:]])
    g=LineString(a).simplify(0.12); return [tuple(p) for p in g.coords]
for e in edges: e['g']=LineString(smooth(e['c']))
# yükseklik
z,tx,ty=map(int,open(D+'/terr.txt').read().split()); im=np.asarray(Image.open(D+'/terr.png')).astype(float)
hh=im[...,0]*256+im[...,1]+im[...,2]/256-32768
STEP=12.0; NX=int((X1-X0+240)/STEP)+1; NZ=int((Z1-Z0+240)/STEP)+1; GX0=X0-120; GZ0=Z0-120
gx=GX0+np.arange(NX)*STEP; gz=GZ0+np.arange(NZ)*STEP
lon=gx/KX+LON0; lat=-gz/KZ+LAT0; n=2**z
px=((lon+180)/360*n-tx)*256-.5; py=((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n-ty)*256-.5
hh=gaussian_filter(hh,4.2)
H=map_coordinates(hh,np.meshgrid(py,px,indexing='ij'),order=1); H-=np.median(H)
def height(x,zv):
    return map_coordinates(H,[[ (zv-GZ0)/STEP ],[ (x-GX0)/STEP ]],order=1)[0]
# binalar
B=[]
for b in bld:
    g=G(b['geometry'])
    for q in getattr(g,'geoms',[g]):
        if not q.centroid.within(box(X0+12,Z0+12,X1-12,Z1-12)): continue
        q=Polygon(q.exterior).simplify(0.45)
        if not q.is_valid: q=q.buffer(0)
        if q.is_empty or q.area<28: continue
        B.append(dict(g=q,cls=b['class'],fl=b['num_floors'],name=(b['names'] or {}).get('primary')))
print('bina',len(B),'kenar',len(edges),'yol km',sum(e['g'].length for e in edges)/1000)
bt=STRtree([b['g'] for b in B])
for e in edges:
    w=DRV[e['cls']]
    if e['ow'] and e['cls'] in('primary','secondary'): w=7.4
    # bina mesafesine göre daralt
    s=e['g']; inn=s if s.length<30 else shapely.ops.substring(s,6,s.length-6)
    i=bt.query_nearest(inn); d=min((B[k]['g'].distance(inn) for k in i),default=99)
    w=max(min(w,2*(d-1.35)),4.6); e['w']=round(w,2)
road=unary_union([e['g'].buffer(e['w']/2) for e in edges])
walk=unary_union([e['g'].buffer(e['w']/2+0.9) for e in edges])
K=[]
for b in B:
    q=b['g']
    if q.intersects(walk):
        q=q.difference(walk)
        if q.geom_type!='Polygon': q=max(getattr(q,'geoms',[q]),key=lambda a:a.area)
        q=q.simplify(0.4)
        if q.geom_type!='Polygon' or q.is_empty or q.area<28: continue
    if q.exterior.is_ccw: q=Polygon(list(q.exterior.coords)[::-1])
    b['g']=Polygon(q.exterior); K.append(b)
# üst üste binenleri at
K.sort(key=lambda b:-b['g'].area); tr=STRtree([b['g'] for b in K]); drop=set()
for i,b in enumerate(K):
    if i in drop: continue
    for j in tr.query(b['g']):
        if j>i and b['g'].intersection(K[j]['g']).area>0.25*K[j]['g'].area: drop.add(int(j))
B=[b for i,b in enumerate(K) if i not in drop]; print('kalan bina',len(B))
pickle.dump(dict(edges=edges,B=B,H=H,road=road,grid=(GX0,GZ0,STEP,NX,NZ),bounds=(X0,X1,Z0,Z1)),open(D+'/stage1.pkl','wb'))
lu=[]
for l in land+land2:
    g=G(l['geometry'])
    if not g.intersects(bounds): continue
    lu.append((l['class'],l['subtype'],(l['names'] or {}).get('primary'),g.intersection(bounds)))
pickle.dump(lu,open(D+'/lu.pkl','wb')); print(Counter((a,b) for a,b,_,_ in lu))
print('yükseklik',H.min(),H.max())
