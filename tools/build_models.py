"""Tüm 3D modeller (araçlar, insan, kedi/köpek) burada işaretli uzaklık alanlarından (SDF) üretilir.
Kullanım: python build_models.py <çıktı_klasörü>"""
import numpy as np, sys, json, os, time
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.interpolate import PchipInterpolator
import fast_simplification as fs
from concurrent.futures import ProcessPoolExecutor
F4=np.float32
def smax(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k; return np.maximum(a,b)+h*h*k*.25
def smin(a,b,k): return -smax(-a,-b,k)
def pc(x,y): f=PchipInterpolator(x,y); return lambda v:f(np.clip(v,x[0],x[-1])).astype(F4)
def chaikin(p,n=4):
    p=np.array(p,float)
    for _ in range(n): q=np.roll(p,-1,0); p=np.stack([p*.75+q*.25,p*.25+q*.75],1).reshape(-1,2)
    return p
def polysdf(poly,A,B):
    x=A.ravel().astype(F4); y=B.ravel().astype(F4); d2=np.full(len(x),1e9,F4); ins=np.zeros(len(x),bool); q=np.roll(poly,-1,0)
    for (ax,ay),(bx,by) in zip(poly,q):
        ex,ey=bx-ax,by-ay; l=ex*ex+ey*ey
        if l<1e-12: continue
        wx,wy=x-ax,y-ay; t=np.clip((wx*ex+wy*ey)/l,0,1); d2=np.minimum(d2,(wx-t*ex)**2+(wy-t*ey)**2)
        if ay!=by: c=(ay>y)!=(by>y); ins^=c&(x<ex*(y-ay)/ey+ax)
    return (np.where(ins,-1,1)*np.sqrt(d2)).reshape(A.shape).astype(F4)
class Grid:
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,float); s.h=h; s.ax=[np.arange(int(round((b-a)/h))+1,dtype=F4)*h+a for a,b in zip(lo,hi)]
        s.X,s.Y,s.Z=s.ax[0][:,None,None],s.ax[1][None,:,None],s.ax[2][None,None,:]
def mirror(f): return np.concatenate([f[:0:-1],f],0)
def sample(f,g,v,mir=False):
    c=(v-g.lo)/g.h
    if mir: c=c.copy(); c[:,0]=np.abs(v[:,0])/g.h
    return map_coordinates(f,c.T,order=1,mode='nearest')
def grad(f,g,v,mir=False,e=1.):
    n=np.zeros_like(v)
    for i in range(3): d=np.zeros(3); d[i]=g.h*e; n[:,i]=sample(f,g,v+d,mir)-sample(f,g,v-d,mir)
    return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-9)
def mc(f,g,mir=False):
    F_=mirror(f) if mir else f; v,fa,_,_=marching_cubes(F_,0.,spacing=(g.h,)*3); lo=g.lo.copy()
    if mir: lo[0]=-(f.shape[0]-1)*g.h
    v=v+lo; a,b,c=v[fa[:,0]],v[fa[:,1]],v[fa[:,2]]
    if np.einsum('ij,ij->i',a,np.cross(b,c)).sum()<0: fa=fa[:,::-1]
    return v,fa
def simp(v,f,n):
    if len(f)<=n: return v,f
    a,b=fs.simplify(v.astype(F4),f.astype(np.int32),target_reduction=1-n/len(f),agg=4); return a.astype(float),b
def clip(v,f,s):   # s<0 tarafını tut, sınırı düzgün kes
    k=s<0; c=k[f].sum(1); keep=[f[c==3]]; V=[v]; n=len(v)
    for t in f[(c==1)|(c==2)]:
        i=[k[a] for a in t]; one=(sum(i)==1); r=i.index(one); a,b,d=t[r],t[(r+1)%3],t[(r+2)%3]
        p=v[a]+(v[b]-v[a])*(s[a]/(s[a]-s[b])); q=v[a]+(v[d]-v[a])*(s[a]/(s[a]-s[d])); V.append(np.stack([p,q]))
        keep.append(np.array([[a,n,n+1]] if one else [[n,b,d],[n,d,n+1]])); n+=2
    V=np.concatenate(V); f=np.concatenate(keep); u,inv=np.unique(f,return_inverse=True); return V[u],inv.reshape(-1,3)
def rc(X,Y,Z,a,b,r1,r2):  # yuvarlak koni
    a=np.array(a,float); b=np.array(b,float); e=b-a; l=e@e; px,py,pz=X-a[0],Y-a[1],Z-a[2]; t=np.clip((px*e[0]+py*e[1]+pz*e[2])/l,0,1).astype(F4)
    return np.sqrt((px-t*e[0])**2+(py-t*e[1])**2+(pz-t*e[2])**2)-(r1+(r2-r1)*t)
def el(X,Y,Z,c,r):
    q=np.sqrt(((X-c[0])/r[0])**2+((Y-c[1])/r[1])**2+((Z-c[2])/r[2])**2); p=np.sqrt(((X-c[0])/r[0]**2)**2+((Y-c[1])/r[1]**2)**2+((Z-c[2])/r[2]**2)**2); return q*(q-1)/(p+1e-6)
# ===================================================================== ARAÇLAR
def body(g,out,plan,tum,W2,wheels,wr,k=.09,crease=None):
    X,Y,Z=g.X,g.Y,g.Z; ZZ,YY=np.meshgrid(g.ax[2],g.ax[1]); prof=polysdf(chaikin(out),ZZ,YY)
    w=(W2*pc(*plan)(g.ax[2])[None,:]*pc(*tum)(g.ax[1])[:,None]).astype(F4)
    if crease: w=w-crease[1]*(1/(1+np.exp(-(YY-crease[0])/.012)))
    d=smax(prof[None],(X-w[None])*.96,k); d=gaussian_filter(d,1.3)
    for zc in wheels:
        r=np.sqrt((ZZ-zc)**2+(YY-wr)**2); R=wr+.075
        fl=np.maximum(np.maximum(np.abs(r-R-.022)-.022,.30-YY)[None],np.maximum(X-(w[None]+.012),(w[None]-.05)-X)); d=smin(d,fl,.03)
        d=smax(d,-np.maximum((r-R)[None],W2*.62-X),.014)
    return d,w,ZZ,YY
def rbox(a,b,ca,cb,ra,rb,r): qa=np.abs(a-ca)-ra+r; qb=np.abs(b-cb)-rb+r; return np.sqrt(np.maximum(qa,0)**2+np.maximum(qb,0)**2)+np.minimum(np.maximum(qa,qb),0)-r
def van():
    g=Grid((0,.12,-2.34),(1.106,2.01,2.38),.014); X,Y,Z=g.X,g.Y,g.Z
    out=[(-2.175,.55),(-2.18,1.0),(-2.175,1.5),(-2.165,1.72),(-2.12,1.845),(-1.9,1.885),(-1.3,1.905),(-.5,1.905),(0,1.885),(.28,1.84),(.5,1.735),(.8,1.51),(1.08,1.29),(1.22,1.185),(1.36,1.145),(1.7,1.07),(1.95,.985),(2.1,.885),(2.19,.76),(2.225,.62),(2.23,.45),(2.21,.3),(2.1,.215),(1.7,.2),(0,.2),(-1.7,.215),(-2.05,.24),(-2.16,.34)]
    plan=([-2.3,-2.17,-2.0,-1.5,0,1.0,1.5,1.8,2.0,2.12,2.24,2.4],[.94,.955,.985,.998,1,.997,.98,.945,.885,.80,.66,.55]); tum=([.1,.25,.45,.7,.95,1.12,1.5,1.85,2.1],[.94,.965,.99,1,.994,.975,.915,.855,.82])
    d,w,ZZ,YY=body(g,out,plan,tum,.925,(1.36,-1.36),.33,.085,(.985,.012)); sol=d.copy(); XY=lambda f:f[:,:,None]
    XX,Y2=np.meshgrid(g.ax[0],g.ax[1],indexing='ij')
    d=smax(d,-np.maximum(XY(rbox(XX,Y2,0,.43,.56,.075,.03)),2.165-Z),.012); d=smax(d,-np.maximum(XY(rbox(XX,Y2,0,.735,.40,.06,.03)),2.13-Z),.012); d=smax(d,-np.maximum(XY(rbox(XX,Y2,0,.62,.29,.075,.02)),Z+2.155),.01)
    cav=np.maximum(np.maximum(sol+.05,.43-Y),Z-1.24)
    for zc in(1.36,-1.36): r=np.sqrt((ZZ-zc)**2+(YY-.33)**2)[None]; cav=np.maximum(cav,-np.maximum(r-.46,.52-X))
    cav=np.maximum(cav,-(np.abs(Z+.42)-.02)); sh=smax(d,-cav,.01)
    sw=polysdf(chaikin([(1.03,1.155),(1.0,1.215),(.56,1.60),(.44,1.70),(.30,1.735),(-.08,1.75),(-.155,1.735),(-.165,1.6),(-.165,1.25),(-.15,1.165),(-.05,1.15),(.8,1.145)],3),ZZ,YY)[None]; wS=np.maximum(sw,.5-X)
    hw=np.interp(Y2,[1.2,1.78],[.815,.685]); ws=smax(XX-hw,smax(1.232-Y2,Y2-1.775,.05),.1); wF=np.maximum(XY(ws),.25-Z); wR=np.maximum(XY(rbox(XX,Y2,.40,1.41,.285,.225,.06)),Z+2.0)
    for q in(wS,wF,wR): sh=smax(sh,-q,.012)
    D=polysdf(chaikin([(.885,.36),(.90,.6),(.95,.74),(1.06,.84),(1.13,.95),(1.13,1.1),(1.07,1.21),(.58,1.655),(.46,1.755),(.3,1.80),(-.12,1.815),(-.225,1.79),(-.24,1.6),(-.24,.42),(-.2,.35),(.7,.345)],3),ZZ,YY)[None]; dl=np.maximum(D,.5-X)
    rd=XY(smax(XX-np.interp(Y2,[.45,1.0,1.8],[.80,.80,.725]),np.maximum(.475-Y2,Y2-1.80),.06)); rdv=np.maximum(rd,Z+2.05); full=sh; bodyR=smax(full,-rdv,.004); bodyL=smax(bodyR,-dl,.004)
    parts={}
    F_=np.concatenate([bodyR[:0:-1],bodyL],0); g2=Grid((-1.106,.12,-2.34),(1.106,2.01,2.38),.014); v,f=mc(F_,g2); v,f=simp(v,f,30000)
    ds=gaussian_filter(d,.9)
    def fin(v,f,fld,gg):
        o=np.abs(sample(d,g,v,True)); e=(o<.010)&(sample(cav,g,v,True)>.02); n=grad(fld,gg,v)
        if e.any():
            m=grad(ds,g,np.c_[np.abs(v[:,0]),v[:,1:]],True); m[:,0]*=np.where(v[:,0]<0,-1,1); n[e]=m[e]
        return v,f,n,(~e).astype(np.uint8)
    parts['van_body']=fin(v,f,F_,g2)
    q=np.maximum(np.maximum(full,D+.0045),.5-X); v,f=mc(q,g); v,f=simp(v,f,5200); parts['van_doorL']=fin(v,f,q,g)
    q=np.maximum(np.maximum(full,rdv+.0045),.0035-X); v,f=mc(q,g); v,f=simp(v,f,4200); parts['van_doorR']=fin(v,f,q,g)
    gv,gf=mc(sol+.016,g,True)
    def glass(name,vol,n):
        s=vol(gv); a,b=clip(gv,gf,s); a,b=simp(a,b,n); m=grad(ds,g,np.c_[np.abs(a[:,0]),a[:,1:]],True); m[:,0]*=np.where(a[:,0]<0,-1,1); parts[name]=(a,b,m,np.zeros(len(a),np.uint8))
    S_=lambda f_:(lambda v:sample(f_,g,v,True)); wSf=np.broadcast_to(wS,sol.shape); wFf=np.broadcast_to(wF,sol.shape); wRf=np.broadcast_to(wR,sol.shape)
    glass('van_gF',lambda v:S_(wFf)(v)-.008,900); glass('van_gL',lambda v:np.where(v[:,0]>0,S_(wSf)(v)-.008,1),300); glass('van_gR',lambda v:np.where(v[:,0]<0,S_(wSf)(v)-.008,1),300); glass('van_gB',lambda v:np.where(v[:,0]>0,S_(wRf)(v)-.008,1),160)
    return parts
CARS=dict(
 sedan=dict(out=[(-2.27,.55),(-2.285,.85),(-2.24,1.0),(-2.1,1.055),(-1.72,1.075),(-1.5,1.12),(-1.08,1.335),(-.75,1.425),(-.2,1.465),(.15,1.445),(.42,1.37),(.8,1.165),(1.05,1.02),(1.2,.965),(1.6,.90),(1.95,.80),(2.14,.70),(2.22,.58),(2.225,.42),(2.19,.28),(2.05,.205),(0,.2),(-2.0,.22),(-2.22,.34)],L=(-2.4,2.36),H=1.58,wb=(1.36,-1.30),W=.905,belt=.94,top=1.47),
 hatch=dict(out=[(-1.97,.55),(-2.0,.85),(-1.98,1.0),(-1.9,1.12),(-1.72,1.32),(-1.5,1.42),(-.9,1.475),(-.2,1.485),(.12,1.46),(.4,1.38),(.78,1.175),(1.0,1.03),(1.16,.975),(1.5,.915),(1.8,.82),(1.98,.71),(2.04,.58),(2.045,.42),(2.01,.28),(1.88,.205),(0,.2),(-1.75,.22),(-1.93,.34)],L=(-2.12,2.18),H=1.6,wb=(1.27,-1.27),W=.88,belt=.95,top=1.48),
 suv=dict(out=[(-2.16,.6),(-2.2,.95),(-2.17,1.1),(-2.06,1.3),(-1.88,1.53),(-1.62,1.625),(-.9,1.675),(-.2,1.68),(.15,1.655),(.42,1.575),(.82,1.33),(1.04,1.165),(1.2,1.11),(1.6,1.05),(1.95,.955),(2.12,.84),(2.19,.68),(2.195,.48),(2.15,.34),(2.0,.26),(0,.25),(-1.9,.27),(-2.12,.4)],L=(-2.32,2.32),H=1.8,wb=(1.34,-1.31),W=.93,belt=1.08,top=1.67),
 minibus=dict(out=[(-2.93,.55),(-2.96,1.4),(-2.95,2.3),(-2.88,2.52),(-2.6,2.585),(-1.0,2.615),(.8,2.61),(1.4,2.57),(1.68,2.46),(1.95,2.14),(2.25,1.66),(2.42,1.40),(2.58,1.30),(2.82,1.18),(2.94,1.0),(2.98,.75),(2.975,.48),(2.93,.34),(2.75,.27),(0,.26),(-2.7,.28),(-2.88,.36)],L=(-3.1,3.12),H=2.75,wb=(1.95,-1.72),W=1.0,belt=1.32,top=2.6))
def car(k):
    c=CARS[k]; h=.022 if k!='minibus' else .028; g=Grid((0,.12,c['L'][0]),(round(1.14/h)*h,c['H'],c['L'][1]),h); a,b=c['L']; o=np.array(c['out']); z0,z1=o[:,0].min(),o[:,0].max()
    pl=([z0-.1,z0,z0+.18,z0+.6,0,z1-1.0,z1-.55,z1-.28,z1-.1,z1,z1+.1],[.80,.86,.95,.99,1,.99,.965,.91,.80,.68,.5]); B_=c['belt']; T_=c['top']; tp=.70 if k!='minibus' else .885
    tu=([.1,.25,.45,.68,B_-.06,B_+.03,(B_+T_)/2,T_,T_+.2],[.93,.96,.985,1,.985,.95,.95-(.95-tp)*.45,tp,tp-.08])
    d,w,_,_=body(g,c['out'],pl,tu,c['W'],c['wb'],.32 if k!='minibus' else .36,.10,(B_-.16,.014)); v,f=mc(d,g,True); v,f=simp(v,f,6400); ds=gaussian_filter(d,.8); n=grad(ds,g,np.c_[np.abs(v[:,0]),v[:,1:]],True); n[:,0]*=np.where(v[:,0]<0,-1,1); vl,fl=simp(v,f,1300); nl=grad(ds,g,np.c_[np.abs(vl[:,0]),vl[:,1:]],True); nl[:,0]*=np.where(vl[:,0]<0,-1,1); return {'car_'+k:(v,f,n,np.zeros(len(v),np.uint8)),'carl_'+k:(vl,fl,nl,np.zeros(len(vl),np.uint8))}
# ===================================================================== İNSAN
J=dict(hips=(0,.95,0),spine=(0,1.08,-.005),chest=(0,1.27,-.01),neck=(0,1.475,-.02),head=(0,1.555,-.01),armL=(.185,1.42,-.015),foreL=(.335,1.175,-.02),handL=(.44,.945,.02),legL=(.095,.92,0),shinL=(.105,.50,.012),footL=(.112,.09,-.025))
BN=['hips','spine','chest','neck','head','armL','foreL','handL','armR','foreR','handR','legL','shinL','footL','legR','shinR','footR']
END=dict(hips=(0,1.08,-.005),spine=(0,1.27,-.01),chest=(0,1.475,-.02),neck=(0,1.555,-.01),head=(0,1.75,0),armL=J['foreL'],foreL=J['handL'],handL=(.49,.80,.045),legL=J['shinL'],shinL=J['footL'],footL=(.125,.03,.15))
RAD=dict(hips=.15,spine=.14,chest=.15,neck=.055,head=.09,armL=.06,foreL=.047,handL=.03,legL=.09,shinL=.062,footL=.05)
def skin(v,reg):
    W=np.zeros((len(v),len(BN)))
    for i,b in enumerate(BN):
        k=b if not b.endswith('R') else b[:-1]+'L'; a,e=np.array(J[k]),np.array(END[k])
        if b.endswith('R'): a,e=a*[-1,1,1],e*[-1,1,1]
        l=(e-a)@(e-a); t=np.clip((v-a)@(e-a)/l,0,1); W[:,i]=np.linalg.norm(v-a-t[:,None]*(e-a),axis=1)-RAD[k]
    s=np.sign(v[:,0])
    for i,b in enumerate(BN):
        if b.endswith('L'): W[v[:,0]<-.004,i]=9
        if b.endswith('R'): W[v[:,0]>.004,i]=9
        if b[:3] in('leg','shi','foo'): W[v[:,1]>1.02,i]=9
        if b[:3] in('arm','for','han'): W[np.abs(v[:,0])<.13,i]=9
        if b in('hips','spine','chest'): W[(np.abs(v[:,0])>.235)&(v[:,1]>.8),i]+=.05
        if b in('neck','head'): W[v[:,1]<1.44,i]=9
        if b=='chest': W[v[:,1]>1.56,i]=9
    if reg=='head': W[:]=9; W[:,3]=np.where(v[:,1]<1.555,.0,9); W[:,4]=np.clip((1.585-v[:,1])*1.2,0,9)
    if reg=='hand': W[:]=9; W[:,7]=np.where(v[:,0]>0,0,9); W[:,10]=np.where(v[:,0]<0,0,9)
    m=W.min(1,keepdims=True); w=np.clip(1-(W-m)/.055,0,1)**1.6; o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); q=np.round(ww*255).astype(int); q[:,0]+=255-q.sum(1); o[q==0]=0; return o.astype(np.uint8),q.astype(np.uint8)
def human():
    parts={}; g=Grid((0,0,-.22),(.56,1.60,.26),.0105); X,Y,Z=g.X,g.Y,g.Z
    n3=lambda a,b,c,p:np.sin(X*a+p)*np.sin(Y*b+p*1.7)*np.sin(Z*c+p*.6)
    tor=el(X,Y,Z,(0,1.285,-.005),(.162,.205,.115)); tor=smin(tor,rc(X,Y,Z,(0,1.425,-.018),(.165,1.42,-.018),.066,.058),.07); tor=smin(tor,el(X,Y,Z,(0,1.075,.0),(.148,.17,.106)),.08); tor=smin(tor,el(X,Y,Z,(0,.945,-.006),(.168,.12,.122)),.07); tor=smin(tor,rc(X,Y,Z,(0,1.505,-.02),(.12,1.445,-.02),.05,.036),.04); tor=smin(tor,el(X,Y,Z,(.075,1.32,.06),(.075,.07,.05)),.05)
    arm=smin(rc(X,Y,Z,J['armL'],J['foreL'],.059,.046),rc(X,Y,Z,J['foreL'],(.437,.955,.018),.046,.037),.025)
    fold=.0035*np.sin(Y*85+X*30)*np.exp(-((Y-.97)/.07)**2)+.003*np.sin((Y-X)*120)*np.exp(-(((Y-1.18)/.07)**2+((X-.33)/.09)**2))+.002*n3(38,30,42,1.)
    top=smin(tor-.016,arm-.010,.045)+fold; top=smax(top,.885-Y,.012); hem=np.maximum(np.maximum(tor-.020,np.abs(Y-.905)-.018),0*X-1); top=smin(top,hem,.008); cuff=np.maximum(rc(X,Y,Z,(.40,1.03,.007),(.436,.957,.018),.043,.042),0*X-1); top=smin(top,cuff,.006); top=np.maximum(top,-(np.maximum(1.505-Y,0*X-1))) if False else top
    col=np.maximum(np.abs(np.sqrt((X/1.0)**2+((Z+.018)/1.0)**2)-.070)-.009,np.abs(Y-1.515-.10*(-Z-.02))-.024); top=smin(top,col,.014); top=np.maximum(top,Y-1.56)
    leg=smin(rc(X,Y,Z,J['legL'],J['shinL'],.092,.064),rc(X,Y,Z,J['shinL'],(.112,.11,-.02),.064,.056),.04); leg=smin(leg,el(X,Y,Z,(.108,.36,-.022),(.058,.13,.066)),.04); hipb=el(X,Y,Z,(0,.945,-.006),(.166,.12,.120)); pants=smin(hipb,leg,.05)-.006
    pants=pants+.0035*np.sin(Y*70+Z*40)*np.exp(-((Y-.14)/.07)**2)+.003*np.sin(Y*95)*np.exp(-((Y-.52)/.06)**2)*(Z<.02)+.002*n3(33,22,37,2.); pants=np.maximum(np.maximum(pants,.075-Y),Y-1.0)
    shoe=rc(X,Y,Z,(.112,.048,-.058),(.124,.040,.125),.046,.038); shoe=smin(shoe,rc(X,Y,Z,(.112,.075,-.045),(.115,.075,.02),.045,.036),.03); shoe=smax(shoe,.004-Y,.01); sole=np.maximum(rc(X,.02*0+Y*0,Z,(.112,0,-.058),(.124,0,.128),.051,.045),np.abs(Y-.014)-.012); shoe=smin(shoe,sole,.004)
    al=np.minimum(np.minimum(top,pants),shoe); v,f=mc(al,g,True); v,f=simp(v,f,9000); ds=gaussian_filter(al,.7); n=grad(ds,g,np.c_[np.abs(v[:,0]),v[:,1:]],True,.8); n[:,0]*=np.where(v[:,0]<0,-1,1)
    R=np.argmin(np.stack([sample(np.broadcast_to(q,al.shape).astype(F4),g,v,True) for q in(top,pants,shoe)]),0)+1; R[(R==3)&(v[:,1]<.026)]=4
    P=[(v,f,n,R.astype(np.uint8),'')]
    # eller
    g=Grid((.39,.755,-.05),(.555,.985,.115),.0036); X,Y,Z=g.X,g.Y,g.Z; dr=np.array([.30,-.93,.16]); dr/=np.linalg.norm(dr); wr=np.array(J['handL']); sd=np.array([.12,.10,.99]); sd-=dr*(sd@dr); sd/=np.linalg.norm(sd); pa=wr+dr*.055
    h=rc(X,Y,Z,wr-dr*.03,wr+dr*.02,.026,.024); palm=[rc(X,Y,Z,wr+dr*.02+sd*s*.012,wr+dr*.085+sd*s*.026,.015,.0125) for s in(-1,-.33,.33,1)]
    for q in palm: h=smin(h,q,.014)
    cur=np.cross(dr,sd); cur*=np.sign(-cur[0])
    for s,l in((-1,.055),(-.33,.066),(.33,.072),(1,.064)):
        a=wr+dr*.088+sd*s*.0275; b=a+dr*l*.5+cur*.006+sd*s*.002; c=b+dr*l*.48+cur*.016; h=smin(h,smin(rc(X,Y,Z,a,b,.0100,.0088),rc(X,Y,Z,b,c,.0088,.0072),.004),.007)
    a=wr+dr*.022+sd*.018; b=a+dr*.030+sd*.030+cur*.012; c=b+dr*.032+sd*.008+cur*.008; h=smin(h,smin(rc(X,Y,Z,a,b,.0135,.0105),rc(X,Y,Z,b,c,.0105,.0080),.006),.012)
    v,f=mc(h,g); v,f=simp(v,f,1300); n=grad(h,g,v)
    for sg in(1,-1): P.append((v*[sg,1,1],f if sg>0 else f[:,::-1],n*[sg,1,1],np.zeros(len(v),np.uint8),'hand'))
    # baş
    g=Grid((0,1.44,-.135),(.105,1.80,.135),.0034); X,Y,Z=g.X,g.Y,g.Z
    sk=el(X,Y,Z,(0,1.682,-.014),(.0755,.094,.094)); hd=smin(sk,el(X,Y,Z,(0,1.640,.022),(.0610,.080,.072)),.03); hd=smin(hd,el(X,Y,Z,(0,1.593,.024),(.0515,.040,.052)),.03); hd=smin(hd,el(X,Y,Z,(0,1.570,.062),(.022,.017,.018)),.022)
    hd=smin(hd,el(X,Y,Z,(.039,1.634,.056),(.023,.018,.019)),.024); hd=smin(hd,rc(X,Y,Z,(0,1.689,.083),(.034,1.688,.071),.0105,.0095),.016)
    hd=smax(hd,-el(X,Y,Z,(.0315,1.664,.099),(.0165,.0115,.018)),.012); eye=np.sqrt((X-.0312)**2+(Y-1.6635)**2+(Z-.0730)**2)-.0123; hd=smin(hd,eye,.0025)
    hd=smin(hd,rc(X,Y,Z,(0,1.672,.090),(0,1.636,.1115),.0078,.0112),.010); hd=smin(hd,el(X,Y,Z,(.0112,1.6315,.1005),(.0078,.0068,.0095)),.006); hd=smax(hd,-el(X,Y,Z,(.0065,1.6255,.1045),(.0036,.0030,.0050)),.003)
    hd=smin(hd,rc(X,Y,Z,(0,1.6035,.0905),(.0230,1.6000,.0800),.0052,.0030),.006); hd=smin(hd,rc(X,Y,Z,(0,1.5935,.0890),(.0195,1.5965,.0805),.0060,.0034),.006); hd=smax(hd,-rc(X,Y,Z,(0,1.5990,.0975),(.0245,1.5985,.0855),.0018,.0012),.003)
    ear=el(X,Y,Z,(.0790,1.6560,-.008),(.0085,.0310,.0185)); ear=smax(ear,-el(X,Y,Z,(.0860,1.6590,-.004),(.0065,.0200,.0110)),.006); hd=smin(hd,ear,.007); hd=smin(hd,rc(X,Y,Z,(0,1.44,-.022),(0,1.60,-.010),.0555,.0505),.022)
    v,f=mc(hd,g,True); v,f=simp(v,f,6200); n=grad(hd,g,np.c_[np.abs(v[:,0]),v[:,1:]],True); n[:,0]*=np.where(v[:,0]<0,-1,1); P.append((v,f,n,np.full(len(v),0,np.uint8),'head'))
    V=[];FF=[];NN=[];RR=[];SI=[];SW=[];o=0
    for v,f,n,r,k in P: a,b=skin(v,k); V.append(v);FF.append(f+o);NN.append(n);RR.append(r);SI.append(a);SW.append(b);o+=len(v)
    parts['human']=(np.concatenate(V),np.concatenate(FF),np.concatenate(NN),np.concatenate(RR),np.concatenate(SI),np.concatenate(SW))
    V=[];FF=[];NN=[];RR=[];SI=[];SW=[];o=0
    for (v,f,n,r,k),q in zip(P,(2600,260,260,1500)):
        a,b_=simp(v,f,q); from_=np.array([np.argmin(((v-x)**2).sum(1)) for x in a]); si,sw=skin(a,k); V.append(a);FF.append(b_+o);NN.append(n[from_]);RR.append(r[from_]);SI.append(si);SW.append(sw);o+=len(a)
    parts['humanl']=(np.concatenate(V),np.concatenate(FF),np.concatenate(NN),np.concatenate(RR),np.concatenate(SI),np.concatenate(SW))
    # saç, kep, başörtüsü
    g=Grid((0,1.30,-.26),(.27,1.86,.26),.0062); X,Y,Z=g.X,g.Y,g.Z; sk=el(X,Y,Z,(0,1.682,-.014),(.0755,.094,.094)); st=.0022*np.sin(X*260+Z*60)*np.sin(Z*210+Y*50)
    line=1.708-.55*np.maximum(-Z,-.02)*0; hl=np.interp(g.ax[2],[-.14,-.06,-.012,.02,.05,.085,.14],[1.595,1.60,1.655,1.690,1.712,1.728,1.735]).astype(F4)[None,None,:]
    def outp(nm,q,n_): v,f=mc(q.astype(F4),g,True); v,f=simp(v,f,n_); m=grad(gaussian_filter(q.astype(F4),.6),g,np.c_[np.abs(v[:,0]),v[:,1:]],True); m[:,0]*=np.where(v[:,0]<0,-1,1); parts[nm]=(v,f,m,np.zeros(len(v),np.uint8))
    outp('hair_short',smax(sk-.0125-st-.006*np.clip((Y-1.70)/.07,0,1),hl-Y,.012),1500); outp('hair_buzz',smax(sk-.0045,hl-Y,.004),900)
    lo=smin(sk-.017-st,rc(X,Y,Z,(.0,1.68,-.05),(.055,1.43,-.045),.092,.052),.05); lo=smin(lo,rc(X,Y,Z,(.072,1.68,-.005),(.092,1.44,.012),.026,.020),.03); face=np.maximum(np.sqrt((X/.066)**2+((Y-1.632)/.092)**2)-1,-.02-Z)*.06; lo=smax(lo,-face,.012); outp('hair_long',smax(lo,1.415-Y-.02*np.sin(X*70+Z*50),.02)+st,2400)
    sc=smin(sk-.0195,rc(X,Y,Z,(0,1.62,-.012),(0,1.50,-.012),.079,.094),.05); sc=smin(sc,el(X,Y,Z,(0,1.435,.004),(.165,.072,.130)),.05); fo=.0032*np.sin(Y*110+Z*70+X*55)*np.clip((1.66-Y)/.08,0,1); sc=sc+fo; face=(np.sqrt((X/.0565)**2+((Y-1.640)/.0785)**2)-1)*.055; sc=smax(sc,-np.maximum(face,.0-Z),.010); sc=smax(sc,1.375-Y,.02); outp('scarf',sc,2400)
    dome=smax(sk-.0165,1.715-Y-.0*Z,.008); dome=smin(dome,np.maximum(np.maximum(sk-.0205,np.abs(Y-1.722)-.011),0*X-1),.004); u=Z-.075; vis=np.maximum(np.maximum(np.sqrt((X/.078)**2+((Z-.066)/.092)**2)-1,0*X-1)*.08,np.abs(Y-1.722+.30*np.maximum(u,0)+3.2*X*X)-.0042); vis=np.maximum(vis,.062-Z); outp('cap',smin(dome,vis,.005),1800)
    return parts
# ===================================================================== KEDİ / KÖPEK
AB=['body','neck','head','tail1','tail2','fL','fL2','fR','fR2','bL','bL2','bR','bR2']
def quad(k):
    s=dict(dog=dict(H=.50,L=.265,br=.135,wr=.112,neck=.108,hr=.088,sn=(.085,.041),leg=.043,ear=1,tail=.30,h=.0098),cat=dict(H=.205,L=.150,br=.066,wr=.063,neck=.046,hr=.049,sn=(.022,.021),leg=.0195,ear=2,tail=.27,h=.0052))[k]; H,L=s['H'],s['L']; q=s['br']
    lo=(0,0,-L-s['tail']-.1); hi=(q*2.0,H*1.95,L+q*3.6); g=Grid(lo,hi,s['h']); X,Y,Z=g.X,g.Y,g.Z; dg=k=='dog'
    b=smin(el(X,Y,Z,(0,H-.01,L*.45),(q*.88,q*1.18,L*.78)),el(X,Y,Z,(0,H-.002,-L*.5),(s['wr'],s['wr']*1.05,L*.72)),q*.8)
    hc=np.array((0,H*(1.36 if dg else 1.36),L+q*(1.35 if dg else 1.15))); nb=np.array((0,H*1.06,L*.86)); b=smin(b,rc(X,Y,Z,nb,hc-[0,.01,.03 if dg else .012],s['neck'],s['neck']*.74),q*.45); hr=s['hr']; hd=el(X,Y,Z,hc,(hr*.95,hr*.92,hr*1.12)); hd=smin(hd,rc(X,Y,Z,hc+[0,-hr*.25,hr*.6],hc+[0,-hr*.42,hr*.6+s['sn'][0]],s['sn'][1]*1.25,s['sn'][1]*.86),hr*.35)
    if dg: ea=np.maximum(rc(X,Y,Z,hc+[hr*.72,hr*.72,-.01],hc+[hr*1.18,-hr*.25,.012],.026,.020),0*X-1); ea=smax(ea,np.abs((X-hc[0]-hr*.92))-.012,.008)
    else: ea=smax(rc(X,Y,Z,hc+[hr*.48,hr*.55,-.004],hc+[hr*.80,hr*1.55,-.008],.021,.0025),np.abs(Z-hc[2]+.006)-.0055,.005)
    hd=smin(hd,ea,.008); b=smin(b,hd,q*.18); r=s['leg']; LG={}
    for n,zz,x0,r0 in(('f',L*.74,q*.52,1.45),('b',-L*.80,s['wr']*.62,1.9)):
        a=np.array((x0,H*.86,zz)); m=np.array((x0*1.02,H*.46,zz+(-.012 if n=='f' else -L*.16))); e=np.array((x0*1.02,r*.95,zz+(.004 if n=='f' else -L*.07))); LG[n]=(a,m,e)
        if n=='b': kn=np.array((x0*1.06,H*.60,zz+L*.18)); lg=smin(rc(X,Y,Z,a,kn,r*r0,r*1.25),rc(X,Y,Z,kn,m,r*1.2,r*.80),r)
        else: lg=rc(X,Y,Z,a,m,r*r0,r*.92)
        lg=smin(lg,rc(X,Y,Z,m,e,r*.86,r*.78),r*.6); lg=smin(lg,el(X,Y,Z,e+[0,-r*.25,r*.75],(r*1.0,r*.72,r*1.45)),r*.5); b=smin(b,lg,q*.22)
    t0=np.array((0,H*1.04,-L*1.16)); t1=t0+[0,H*(.10 if dg else .30),-s['tail']*.5]; t2=t1+[0,H*(.26 if dg else .52),-s['tail']*.38]; tr=.034 if dg else .0165; b=smin(b,smin(rc(X,Y,Z,t0,t1,tr*1.25,tr),rc(X,Y,Z,t1,t2,tr,tr*.72),tr),q*.2); b=smax(b,.0-Y,.004)
    v,f=mc(b,g,True); v,f=simp(v,f,3600); n=grad(gaussian_filter(b,.6),g,np.c_[np.abs(v[:,0]),v[:,1:]],True); n[:,0]*=np.where(v[:,0]<0,-1,1)
    seg=dict(body=((0,H,-L),(0,H,L*.7),q),neck=(nb,hc-[0,0,hr*.6],s['neck']),head=(hc-[0,0,hr*.3],hc+[0,-hr*.3,hr],hr),tail1=(t0,t1,tr),tail2=(t1,t2,tr))
    for ln,(a,m,e) in LG.items():
        for S_,sg in(('L',1),('R',-1)): seg[ln+S_]=(a*[sg,1,1],m*[sg,1,1],r*1.3); seg[ln+S_+'2']=(m*[sg,1,1],e*[sg,1,1],r)
    W=np.zeros((len(v),len(AB)))
    for i,bn in enumerate(AB):
        a,e,rr=[np.array(t,float) for t in seg[bn]]; t=np.clip((v-a)@(e-a)/((e-a)@(e-a)),0,1); W[:,i]=np.linalg.norm(v-a-t[:,None]*(e-a),axis=1)-rr
        if bn[0] in'fb' and bn!='body': W[(v[:,0]*(1 if 'L' in bn else -1))<-.002,i]=9; W[v[:,1]>H*.92,i]+=.04
    m=W.min(1,keepdims=True); w=np.clip(1-(W-m)/(q*.42),0,1)**1.5; o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); qq=np.round(ww*255).astype(int); qq[:,0]+=255-qq.sum(1); o[qq==0]=0
    piv={bn:[round(float(t),4) for t in np.array(seg[bn][0],float)] for bn in AB}; piv['body']=[0,H,0]; piv['eye']=[round(float(t),4) for t in(hc+[hr*.52,hr*.16,hr*.80])]; piv['nose']=[round(float(t),4) for t in(hc+[0,-hr*.36,hr*.6+s['sn'][0]+s['sn'][1]*.8])]; piv['hr']=hr
    return {k:(v,f,n,np.zeros(len(v),np.uint8),o.astype(np.uint8),qq.astype(np.uint8)),'#'+k:piv}
def run(a): t=time.time(); r=dict(van=van,human=human,dog=lambda:quad('dog'),cat=lambda:quad('cat')).get(a,lambda:car(a))(); print(a,round(time.time()-t,1),'s',{k:len(v[1]) for k,v in r.items() if k[0]!='#'},flush=True); return r
if __name__=='__main__':
    OUT=sys.argv[1]; todo=sys.argv[2].split(',') if len(sys.argv)>2 else ['van','human','sedan','suv','minibus','hatch','dog','cat']
    with ProcessPoolExecutor(4) as ex: R={}; [R.update(r) for r in ex.map(run,todo)]
    man={'m':{},'joints':J,'bones':BN,'piv':{k[1:]:v for k,v in R.items() if k[0]=='#'},'abones':AB}; blob=b''
    def add(a):
        global blob
        o=len(blob); blob+=a.tobytes(); blob+=b'\0'*(-len(blob)%4); return o
    for k,r in R.items():
        if k[0]=='#': continue
        v,f,n,m=r[:4]; lo=v.min(0); sc=(v.max(0)-lo).max()/65535; e=dict(n=len(v),t=len(f),lo=[round(float(x),5) for x in lo],s=float(sc)); e['p']=add(np.c_[np.round((v-lo)/sc),np.zeros(len(v))].astype('<u2')); e['nn']=add(np.c_[np.round(n*127),m].astype('i1')); e['i']=add(f.astype('<u2').ravel())
        assert len(v)<65536
        if len(r)>4: e['si']=add(r[4]); e['sw']=add(r[5])
        man['m'][k]=e
    open(OUT+'/models.bin','wb').write(blob); json.dump(man,open(OUT+'/models.json','w'),separators=(',',':')); print('models.bin',len(blob)//1024,'KB')
