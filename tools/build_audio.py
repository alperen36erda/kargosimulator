"""Oyunun BÜTÜN sesleri burada sıfırdan sentezlenir (hazır kayıt / örnek yok). numpy + scipy + ffmpeg.
Kullanım: python build_audio.py <çıktı_klasörü>"""
import numpy as np, sys, os, subprocess, json
from scipy.signal import butter, sosfilt, fftconvolve, lfilter
from concurrent.futures import ThreadPoolExecutor
SR=44100; OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True)
rng=np.random.default_rng(34794)
T=lambda d:np.arange(int(d*SR))/SR
nz=lambda n:rng.standard_normal(int(n))
def bp(x,a,b,o=2): return sosfilt(butter(o,[a,b],'band',fs=SR,output='sos'),x,axis=0)
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x,axis=0)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0)
def norm(x,p=.9): return x/(np.abs(x).max()+1e-9)*p
def put(buf,x,t,g=1.):
    i=int(t*SR); 
    if i<0: x=x[-i:]; i=0
    n=min(len(x),len(buf)-i)
    if n>0: buf[i:i+n]+=x[:n]*g
def putc(buf,x,t,g=1.):       # dairesel (kusursuz döngü için)
    i=int(t*SR)%len(buf); idx=(i+np.arange(len(x)))%len(buf); np.add.at(buf,idx,x*g)
def pan(x,p): return np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)],1)
def fade(x,a=.003,b=.01):
    n,m=int(a*SR),int(b*SR); e=np.ones(len(x)); e[:n]=np.linspace(0,1,n); e[-m:]*=np.linspace(1,0,m)
    return x*(e if x.ndim==1 else e[:,None])
def circ(x,fn):               # periyodik işarette frekans bölgesi süzgeci
    X=np.fft.rfft(x,axis=0); f=np.fft.rfftfreq(len(x),1/SR); H=fn(f); return np.fft.irfft(X*(H if x.ndim==1 else H[:,None]),len(x),axis=0)
def peak(f,f0,q,g=1.): return g/np.sqrt(1+(q*(f/f0-f0/np.maximum(f,1e-3)))**2)
def lps(f,fc,o=2): return 1/np.sqrt(1+(f/fc)**(2*o))
def hps(f,fc,o=2): return 1/np.sqrt(1+(fc/np.maximum(f,1e-3))**(2*o))
def ir(d,dec,bright=5000,pre=.0):
    t=T(d); e=np.exp(-t/dec); a=np.stack([lp(nz(len(t)),bright),lp(nz(len(t)),bright)],1)*e[:,None]
    if pre: a=np.vstack([np.zeros((int(pre*SR),2)),a])
    return a/np.sqrt((a**2).sum(0))
def rev(x,I,wet=.25):
    if x.ndim==1: x=np.stack([x,x],1)
    y=np.stack([fftconvolve(x[:,c],I[:,c]) for c in(0,1)],1); y[:len(x)]=y[:len(x)]*wet+x; y[len(x):]*=wet; return y
ROOM=ir(.5,.09,4500); HALL=ir(1.6,.38,3800,.01); OUTD=ir(.9,.13,2600,.03)
modes=lambda fs,ds,gs,d:sum(g*np.sin(2*np.pi*f*T(d)+rng.uniform(0,6))*np.exp(-T(d)/k) for f,k,g in zip(fs,ds,gs))
S={}; LOOP={}
def save(n,x,peakv=.9,kb=64): S[n]=(norm(x,peakv),kb)
def loop(n,x,peakv=.8,kb=64):  # periyodik işareti pay bırakarak yaz; oyunda [0.1, 0.1+T] aralığı döner
    L=len(x); x=norm(x,peakv); LOOP[n]=L/SR; k=int(.35*SR); r=int(np.ceil((L+k)/L)); y=np.concatenate([x]*r,0)[:L+k]; S[n]=(y,kb)
def noise_loop(d,fn,ch=1):
    n=int(d*SR); x=nz(n) if ch==1 else np.stack([nz(n),nz(n)],1); return circ(x,fn)
def slow(n,k,lo,hi):           # periyodik yavaş dalgalanma
    X=np.zeros(n//2+1,complex); X[1:k+1]=(nz(k)+1j*nz(k))/np.arange(1,k+1)**.5; y=np.fft.irfft(X,n); y=(y-y.min())/(np.ptp(y)); return lo+(hi-lo)*y
# ------------------------------------------------ MOTOR (4 silindir dizel, ateşleme darbelerinden)
def engine(rpm,sec=2.0):
    Tc=120/rpm; K=max(4,round(sec/Tc)); n=int(round(K*Tc*SR)); ex=np.zeros(n); kn=np.zeros(n); me=np.zeros(n)
    amp=[1,.88,.96,.83]; off=[0,.012,-.008,.006]; lt=T(.05)
    for c in range(K):
        for s in range(4):
            t=(c+(s+off[s]*1.0)/4)*Tc+rng.normal(0,.00018); a=amp[s]*(1+rng.normal(0,.07))
            tau=.0019+.9/rpm*.35; p=(lt/tau)*np.exp(1-lt/tau)-.55*(np.maximum(lt-tau*2.6,0)/(tau*2))*np.exp(1-np.maximum(lt-tau*2.6,0)/(tau*2))
            turb=nz(len(lt))*np.exp(-lt/.007)*.33
            putc(ex,(p+turb*p.clip(0)),t,a)
            k=sum(g*np.sin(2*np.pi*f*lt+rng.uniform(0,.6))*np.exp(-lt/d) for f,d,g in((1180,.0030,.8),(1720,.0022,1.),(2650,.0014,.6),(3900,.0009,.35)))
            putc(kn,k*(.75+.5*rng.random()),t+.0004,a)
        for v in range(16):
            click=nz(160)*np.exp(-np.arange(160)/26.); putc(me,click,(c+v/16+rng.normal(0,.002))*Tc,.5+.5*rng.random())
    fEx=lambda f:(.35+peak(f,46,2.2,1.5)+peak(f,92,3,1.3)+peak(f,155,3.4,.9)+peak(f,238,4,.75)+peak(f,410,3,.42)+peak(f,690,3,.22))*lps(f,620,1)*hps(f,26,2)
    x=circ(ex,fEx); x/=np.abs(x).max()
    k=circ(kn,lambda f:(peak(f,1250,2,1)+peak(f,2100,2.4,.8)+peak(f,3300,3,.35))*hps(f,700,2)*lps(f,5200,2)); k/=np.abs(k).max()
    m=circ(me,lambda f:(peak(f,2600,1.5,1)+peak(f,4700,2,.7))*hps(f,1200,2)*lps(f,8000,2)); m/=np.abs(m).max()
    ph=np.arange(n)/n; whine=np.sin(2*np.pi*round(K*11.0)*ph)*.012+np.sin(2*np.pi*round(K*23.0)*ph)*.007
    intake=circ(nz(n)*(1+.8*np.cos(2*np.pi*K*4*ph)),lambda f:peak(f,330,1.4,1)*lps(f,1500,2)); intake/=np.abs(intake).max()
    idle=np.clip((2200-rpm)/1500,0,1); y=x*1.0+k*(.085+.10*idle)+m*.035+whine+intake*(.05+.10*(1-idle))
    return np.tanh(y*1.25)
for r in(820,1350,2050,2900,3900): loop(f'eng{r}',engine(r),.85,72)
def varengine(rp):             # değişken devirli (marş sonrası tutuşma)
    n=len(rp); ph=np.cumsum(rp/120/SR)*4; k=np.floor(ph); hits=np.where(np.diff(k)>0)[0]; y=np.zeros(n+SR//4); lt=T(.05)
    for h in hits:
        tau=.0021+.3/rp[h]; p=(lt/tau)*np.exp(1-lt/tau)*(1+nz(len(lt))*.35); y[h:h+len(lt)]+=p*(.85+.3*rng.random())
        kk=sum(np.sin(2*np.pi*f*lt)*np.exp(-lt/d) for f,d in((1300,.003),(1850,.002)))*.14; y[h:h+len(lt)]+=kk
    y=y-lp(y,28); return lp(y,900,1)+hp(y,900)*.6
t=T(.95); crank=.55+.45*np.abs(np.sin(2*np.pi*4.3*t))**.7
st=(np.sign(np.sin(2*np.pi*np.cumsum(92*crank+20)/SR))*.25+bp(nz(len(t)),500,2600)*.5+np.sin(2*np.pi*np.cumsum(930*crank)/SR)*.25)*crank
st=lp(st,3800); n2=int(1.5*SR); q=np.linspace(0,1,n2); rp=np.interp(q,[0,.12,.3,.6,1],[260,900,1500,950,820])
v=varengine(rp); y=np.zeros(int(2.6*SR)); put(y,fade(norm(st,.5),.01,.06),0); put(y,norm(v,.95)*np.interp(np.arange(len(v))/len(v),[0,.05,.75,1],[0,1,.8,0]),.86); save('start',y,.85)
rp=np.interp(np.linspace(0,1,int(.7*SR)),[0,.4,1],[820,520,90]); v=varengine(rp); save('stop',fade(v*np.linspace(1,0,len(v))**.8,.005,.1),.55)
# ------------------------------------------------ yol / rüzgar / patinaj
loop('roll',noise_loop(3,lambda f:(1/np.maximum(f,40)**.75)*lps(f,900,1)*hps(f,45,2)+.004*peak(f,980,1.3))*(1+.12*np.sin(2*np.pi*21*np.arange(3*SR)/SR/1.0))[:],.7)
loop('wetroll',noise_loop(3,lambda f:hps(f,1100,1)*lps(f,6500,2)*(1/np.maximum(f,300)**.25)),.6)
n=int(5*SR); loop('wind',circ(nz(n),lambda f:peak(f,420,.8)*lps(f,1500,1)*hps(f,90,2))*slow(n,14,.35,1),.7)
n=int(1.6*SR); fm=slow(n,40,-1,1); ph=2*np.pi*np.cumsum(0*fm)/SR
def sq(f0): 
    k=round(f0*n/SR); return np.sin(2*np.pi*k*np.arange(n)/n+9*slow(n,60,-1,1))
skid=(sq(870)+.7*sq(1130)+.45*sq(1420)+.3*sq(1760)+.25*sq(2300))*slow(n,30,.55,1)+circ(nz(n),lambda f:peak(f,1200,1.1)*hps(f,500,2))*2.2/np.abs(circ(nz(n),lambda f:peak(f,1200,1.1)*hps(f,500,2))).max()*1.2
loop('skid',np.tanh(skid*.8),.75)
loop('dirt',noise_loop(2.5,lambda f:peak(f,700,.6)*lps(f,4500,1)*hps(f,120,1))*(slow(int(2.5*SR),400,.25,1)),.7)
# ------------------------------------------------ kapılar / mekanik
def click(d,f1,f2,g=1): x=bp(nz(d*4*SR),f1,f2); return x*np.exp(-np.arange(len(x))/SR/d)*g
def doorclose(low=88,big=1.):
    y=np.zeros(int(.7*SR)); put(y,modes([low,low*1.62,low*2.45,310,470],[.055,.042,.035,.03,.02],[1.5*big,.8,.5,.3,.2],.5),.028); put(y,click(.006,1400,5200,1.1),.016); put(y,click(.005,2200,7000,.7),.036)
    put(y,lp(nz(.25*SR),700)*np.exp(-T(.25)/.045)*.8,.026); put(y,click(.02,240,900,.5),.05); return y
save('doorclose',rev(doorclose(),ROOM,.18),.9); save('trunkclose',rev(doorclose(70,1.35),OUTD,.25),.95)
def dooropen(f=1.):
    y=np.zeros(int(.65*SR)); put(y,click(.004,1800,6000,1.),.01); put(y,click(.006,900,3500,.8),.045); put(y,modes([190*f,340*f],[.03,.02],[.5,.3],.2),.04)
    t=T(.38); cr=np.sin(2*np.pi*np.cumsum(330*f+90*np.sin(2*np.pi*3.1*t)+25*lp(nz(len(t)),60)*20)/SR)*np.sin(np.pi*t/.38)**2*.05*(np.sin(2*np.pi*46*t)>.1); put(y,lp(cr,2600),.16)
    put(y,bp(nz(.35*SR),180,800)*np.sin(np.pi*T(.35)/.35)**2*.16,.08); return y
save('dooropen',rev(dooropen(),ROOM,.12),.6); save('trunkopen',rev(dooropen(.72),OUTD,.2),.7)
y=np.zeros(int(.5*SR)); [put(y,click(.004,1500,6000,.5+.1*i),.035*i+.02) for i in range(8)]; save('handbrake',y,.5)
y=np.zeros(int(.12*SR)); put(y,click(.003,1800,5000),.0); put(y,modes([1450,2300],[.006,.004],[.5,.3],.05),0); save('tick',y,.4); y2=np.zeros(int(.12*SR)); put(y2,click(.003,1100,3600),0); put(y2,modes([980,1650],[.007,.004],[.5,.3],.05),0); save('tock',y2,.35)
t=T(.55); save('wiper',fade(bp(nz(len(t)),500,2600)*np.sin(np.pi*t/.55)**1.5+lp(nz(len(t)),180)*.8*np.exp(-t/.05),.01,.05),.35)
# korna (çift diskli) - döngü
n=int(SR*1.0); ph=np.arange(n)/n
def hornv(f,b): return sum(np.sin(2*np.pi*f*k*ph+k*k*.7)*(1/k**.55)*np.exp(-((k*f-1900)/1500)**2*.5) for k in range(1,14))*b
h=hornv(415,1)+hornv(502,.95); h=np.tanh(h*1.1)+circ(nz(n),lambda f:peak(f,2200,1.5))*.0003; loop('horn',h,.8)
n=int(SR*1.0); h2=np.tanh(sum(np.sin(2*np.pi*f*k*ph+k)*(1/k**.8) for f in(350,440) for k in range(1,9))); loop('horn2',circ(h2,lambda f:lps(f,2600,2)),.7)
# çarpışma
def crash(big):
    y=np.zeros(int(1.6*SR)); t=T(1.4); put(y,lp(nz(len(t)),420)*np.exp(-t/.09)*3.2*big,0); put(y,bp(nz(len(t)),350,3800)*np.exp(-t/.07)*1.3,0)
    fs=rng.uniform(180,2900,26); put(y,modes(fs,rng.uniform(.03,.22,26),rng.uniform(.05,.28,26)*big,1.2),.004); put(y,modes([62,97],[.09,.06],[2.2*big,1.2],.5),0)
    if big>.8:
        for _ in range(46): f=rng.uniform(3500,9500); put(y,modes([f,f*1.41],[.02,.012],[.12,.07],.12),.05+rng.exponential(.22),rng.uniform(.3,1))
        for _ in range(9): put(y,click(.012,500,3000,.4),.06+rng.exponential(.12))
    return rev(np.tanh(y*.9),OUTD,.22)
save('crash1',crash(1.),.98); save('crash2',crash(.95),.95); save('bump1',crash(.42)[:int(.8*SR)],.8); save('bump2',crash(.3)[:int(.7*SR)],.7)
t=T(.3); save('curb',modes([58,95,160],[.05,.04,.025],[1.4,.9,.4],.3)+lp(nz(len(t)),500)*np.exp(-t/.03)*.9,.8)
# ------------------------------------------------ ayak sesleri / paket
def step(kind):
    y=np.zeros(int(.34*SR)); a=rng.uniform(.8,1.15)
    if kind=='a':
        put(y,modes([72*a,118*a,205*a],[.018,.014,.01],[.9,.55,.35],.1),.004); put(y,click(.010,350,2400,1.),.002); put(y,click(.005,2200,7000,.35),.001); put(y,click(.022,900,5200,.32),.075+rng.uniform(0,.02))
    elif kind=='g':
        for _ in range(26): put(y,click(rng.uniform(.002,.008),1300,7800,rng.uniform(.1,.6)),rng.uniform(0,.13)**1.1)
        put(y,modes([64,100],[.02,.015],[.5,.3],.1),0)
    else:
        put(y,modes([95*a,210*a,390*a],[.02,.016,.012],[.8,.6,.4],.12),.003); put(y,click(.006,800,5200,1.),.002); put(y,click(.015,1500,6500,.25),.08); return rev(y,HALL,.3)
    return y
for k in'agi':
    for i in range(4): save(f'step_{k}{i}',step(k),.7,48)
def box(drop):
    y=np.zeros(int(.7*SR))
    if drop:
        put(y,modes([92,148,236,335],[.045,.035,.025,.02],[1.3,.8,.5,.3],.4),.01); put(y,bp(nz(.3*SR),260,1500)*np.exp(-T(.3)/.035)*1.1,.008); put(y,click(.02,900,4200,.4),.012); put(y,click(.03,350,1400,.4),.09)
    else:
        for _ in range(16): put(y,click(rng.uniform(.006,.03),600,4200,rng.uniform(.15,.5)),rng.uniform(0,.3))
        put(y,modes([170,260],[.025,.02],[.5,.35],.2),.02); put(y,modes([150,300],[.03,.02],[.6,.35],.2),.3)
    return rev(y,ROOM,.12)
save('boxup',box(0),.7); save('boxdown',box(1),.85); save('boxdown2',box(1),.8)
# ------------------------------------------------ ziller, telefon, arayüz
def chime(f,d=1.6): return modes([f,f*2.003,f*2.99,f*4.17,f*5.43],[d*.5,d*.28,d*.16,d*.08,d*.05],[1,.42,.25,.14,.08],d)
y=np.zeros(int(2.4*SR)); put(y,chime(659.3),.0); put(y,chime(523.3,1.9),.48); put(y,click(.003,2500,6000,.3),0); put(y,click(.003,2000,5000,.3),.48); save('bell_ding',rev(y,HALL,.16),.75)
y=np.zeros(int(1.6*SR))
for b in range(3):
    t=T(.34); f=2700+650*np.sin(2*np.pi*17*t)+500*np.sin(np.pi*t/.34); put(y,(np.sin(2*np.pi*np.cumsum(f)/SR)+.3*np.sin(4*np.pi*np.cumsum(f)/SR))*np.sin(np.pi*t/.34)**.5*(.6+.4*np.sin(2*np.pi*17*t)),b*.46)
save('bell_bird',rev(y,HALL,.18),.55)
t=T(.75); z=np.sign(np.sin(2*np.pi*50*t))*np.abs(np.sin(2*np.pi*100*t)); save('bell_buzz',rev(fade(bp(z+nz(len(t))*.12,300,3600)+modes([1240,1980],[.6,.4],[.12,.08],.75),.004,.04),HALL,.2),.6)
t=T(1.1); f=np.where((t*15).astype(int)%2,1318.5,1046.5); save('bell_dia',rev(fade(np.tanh(2*np.sin(2*np.pi*np.cumsum(f)/SR))*((t%.55)<.42),.004,.03),ROOM,.2),.5)
t=T(1.05); z=np.tanh(3*np.sin(2*np.pi*100*t)+1.2*np.sin(2*np.pi*200*t+.6)); y=bp(z+nz(len(t))*.25,140,2900); y=fade(y*(1+.15*nz(len(t))*.2),.005,.02); q=np.zeros(int(1.5*SR)); put(q,norm(y,.5),0); put(q,doorclose(120,.5)*.5,1.03); save('otomatik',rev(q,HALL,.2),.7)
y=np.zeros(int(1.1*SR)); [put(y,modes([165,288,455,700],[.03,.026,.018,.01],[1,.8,.5,.3],.2)+np.pad(click(.004,1200,4500,.35),(0,int(.2*SR)))[:int(.2*SR)],.02+.21*i) for i in range(3)]; save('knock',rev(y,HALL,.22),.8)
t=T(.10); save('scan',fade(np.sin(2*np.pi*2750*t)+.25*np.sin(2*np.pi*5500*t),.003,.012),.4,48)
y=np.zeros(int(.5*SR)); [put(y,fade(np.sin(2*np.pi*2100*T(.09)),.003,.01),.13*i) for i in range(2)]; save('pos',y,.4,48)
t=T(.35); save('error',fade(np.tanh(2*np.sin(2*np.pi*196*t))*((t%.17)<.12),.003,.02),.3,48)
mar=lambda f,d=.5:modes([f,f*3.93,f*9.2],[d*.35,d*.08,d*.03],[1,.3,.1],d)
y=np.zeros(int(1.0*SR)); [put(y,mar(f),i*.11) for i,f in enumerate((783.99,1046.5,1318.5))]; save('notify',rev(y,ROOM,.2),.5)
y=np.zeros(int(1.6*SR)); [put(y,mar(f,.8),i*.085) for i,f in enumerate((523.25,659.25,783.99,1046.5,1318.5))]; save('success',rev(y,HALL,.25),.6)
y=np.zeros(int(.12*SR)); put(y,modes([1900,3100],[.01,.006],[.6,.3],.08),0); save('ui',y,.3,48)
y=np.zeros(int(.9*SR)); [put(y,modes(rng.uniform(3200,8800,5),rng.uniform(.03,.14,5),rng.uniform(.3,1,5),.4),rng.uniform(0,.3)) for _ in range(9)]; save('coin',y,.5)
t=T(.25); y=np.zeros(int(.4*SR)); put(y,click(.006,1500,7000,1),0); put(y,click(.010,900,4000,.8),.07); put(y,bp(nz(.12*SR),2500,7000)*np.sin(np.pi*T(.12)/.12)*.3,.09); save('camera',y,.55)
def brass(f,d): t=T(d); e=np.minimum(t/.05,1)*np.exp(-t/(d*.7)); return sum(np.sin(2*np.pi*f*k*t+.02*np.sin(2*np.pi*5.2*t)*k)*(1/k**1.1)*np.minimum(1,t/(.012*k)) for k in range(1,12))*e
y=np.zeros(int(3.4*SR))
for t0,fs,d in((0,(261.6,329.6,392),.3),(.22,(261.6,329.6,392),.3),(.44,(349.2,440,523.3),.45),(.82,(392,493.9,587.3),.45),(1.2,(523.3,659.3,784,1046.5),1.9)):
    for f in fs: put(y,brass(f,d),t0,.3)
for t0 in(0,.22,.44,.82,1.2): put(y,modes([82,123],[.16,.08],[1.1,.5],.5),t0,.7)
save('rankup',rev(y,HALL,.3),.8,80)
t=T(1.3); save('spray',fade(bp(nz(len(t)),1500,9000)*np.minimum(t/.05,1),.01,.2),.4)
n=int(2*SR); loop('pump',circ(nz(n),lambda f:peak(f,900,1)*lps(f,3500,1))*.5/3+np.sin(2*np.pi*100*np.arange(n)/SR)*.25+np.sin(2*np.pi*200*np.arange(n)/SR)*.12+slow(n,300,-1,1)*.08,.45)
y=np.zeros(int(1.4*SR)); put(y,bp(nz(.5*SR),600,3200)*np.sin(np.pi*T(.5)/.5)*.35,0); [put(y,modes([rng.uniform(2300,2600),4100,6200],[.09,.05,.03],[1,.5,.3],.3),.62+.13*i,.6) for i in range(4)]; save('tea',rev(y,ROOM,.2),.55)
# ------------------------------------------------ hayvanlar
def voiced(f0,forms,env,br=.08):
    n=len(f0); ph=np.cumsum(f0)/SR; y=np.zeros(n)
    for k in range(1,34):
        fk=f0*k; a=sum(g*np.exp(-((fk-F)/bw)**2) for F,bw,g in forms); y+=np.sin(2*np.pi*ph*k+k*k*.3)*a*(fk<SR*.45)
    ns=nz(n); y+=br*bp(ns,500,4500)*np.abs(y).max(); return y*env
def bark(p):
    t=T(.19); x=t/.19; f0=p*np.interp(x,[0,.18,.5,1],[.72,1.18,1.0,.55])*(1+.05*lp(nz(len(t)),200)*3); e=np.interp(x,[0,.06,.3,.7,1],[0,1,.9,.35,0])
    return np.tanh(2.2*voiced(f0,[(620*p/300,210,1),(1180*p/300,300,.8),(2500,600,.35)],e,.35))
for i,p in enumerate((255,340)):
    y=np.zeros(int(1.5*SR)); [put(y,bark(p*rng.uniform(.94,1.06)),t0,g) for t0,g in((0,1),(.33,.9),(.82,.95))]; save(f'dog{i}',rev(y,OUTD,.28),.8)
t=T(.75); x=t/.75; f0=np.interp(x,[0,.2,.5,1],[520,760,700,430])*(1+.012*np.sin(2*np.pi*6*t)); save('meow',rev(voiced(f0,[(900+0*x+700*np.sin(np.pi*x),320,1),(2300,500,.5),(3600,700,.2)],np.interp(x,[0,.12,.6,1],[0,.8,1,0]),.05),OUTD,.2),.55)
n=int(1.6*SR); a=.5+.5*np.sign(np.sin(2*np.pi*25*np.arange(n)/SR)); loop('purr',circ(circ(nz(n),lambda f:peak(f,140,.9)+peak(f,420,1.4,.35))*circ(a,lambda f:lps(f,90,1)),lambda f:lps(f,1400,1)),.5)
# ------------------------------------------------ ortam
def dove():
    y=np.zeros(int(2.1*SR))
    for t0,d,f,g in((0,.32,480,.6),(.42,.62,540,1),(1.18,.36,470,.7)):
        t=T(d); x=t/d; fr=f*(1+.05*np.sin(np.pi*x)); p=2*np.pi*np.cumsum(fr)/SR; put(y,(np.sin(p)+.22*np.sin(2*p)+.05*np.sin(3*p))*np.sin(np.pi*x)**.7*(1+.12*np.sin(2*np.pi*28*t)),t0,g)
    return y
def sparrow():
    y=np.zeros(int(1.5*SR)); f=rng.uniform(3300,4700)
    for i in range(rng.integers(2,7)):
        d=rng.uniform(.05,.10); t=T(d); x=t/d; fr=f*(1.25-.45*x+.12*np.sin(2*np.pi*2*x)); put(y,np.sin(2*np.pi*np.cumsum(fr)/SR)*np.sin(np.pi*x)**.6,i*rng.uniform(.13,.2))
    return y
def blackbird():
    y=np.zeros(int(2.4*SR)); t0=0
    for i in range(rng.integers(4,8)):
        d=rng.uniform(.12,.3); t=T(d); x=t/d; a,b=rng.uniform(1700,2900,2); put(y,np.sin(2*np.pi*np.cumsum(a+(b-a)*x+rng.uniform(0,160)*np.sin(2*np.pi*rng.uniform(8,26)*t))/SR)*np.sin(np.pi*x)**.5,t0); t0+=d+rng.uniform(.02,.1)
    return y
def crow():
    y=np.zeros(int(1.6*SR))
    for i in range(rng.integers(2,4)):
        d=.3; t=T(d); x=t/d; put(y,np.tanh(3*voiced(np.interp(x,[0,.3,1],[430,520,400]),[(1100,300,1),(1700,350,.8),(2900,600,.3)],np.sin(np.pi*x)**.5,.5)),i*.45)
    return y
n=int(24*SR); amb=np.zeros((n,2)); city=noise_loop(24,lambda f:(1/np.maximum(f,40))*lps(f,420,1)*hps(f,35,1),2); city/=np.abs(city).max(); amb+=city*slow(n,18,.16,.34)[:,None]
leaf=noise_loop(24,lambda f:peak(f,3200,.6)*hps(f,900,1)*lps(f,7000,1),2); leaf/=np.abs(leaf).max(); amb+=leaf*slow(n,22,.02,.13)[:,None]
def pc(x,t,p,g,w):
    y=rev(pan(norm(x,1),p),OUTD if w<1 else HALL,.5*w if w<1 else .5); i=(int(t*SR)+np.arange(len(y)))%n; np.add.at(amb,i,y*g)
for t0 in np.arange(0,24,1.15): pc(sparrow(),t0+rng.uniform(0,1),rng.uniform(-1,1),rng.uniform(.03,.13),.6)
for t0 in(1.5,8,15,20.5): pc(blackbird(),t0+rng.uniform(0,2),rng.uniform(-.9,.9),rng.uniform(.06,.12),.9)
for t0,p in((3,-.5),(5.4,-.5),(13,.6),(15.4,.6),(17.8,.6)): pc(dove(),t0,p,.15,.8)
for t0,p in((10.5,.8),(22,-.8)): pc(crow(),t0,p,.05,1.)
loop('amb_day',amb,.6,112)
n=int(14*SR); am=np.zeros((n,2)); c2=noise_loop(14,lambda f:(1/np.maximum(f,40))*lps(f,300,1)*hps(f,35,1),2); am+=c2/np.abs(c2).max()*slow(n,12,.10,.2)[:,None]
for j in range(7):
    f=rng.uniform(3900,5200); per=14/round(14/rng.uniform(.42,.95)); p=rng.uniform(-1,1); g=rng.uniform(.02,.075); t=T(.17); ch=np.sin(2*np.pi*f*t)*(.5-.5*np.cos(2*np.pi*4*t/.17))**1.5; ch=pan(ch,p)
    for k in range(round(14/per)): i=(int((k*per+rng.normal(0,.01))*SR)+np.arange(len(ch)))%n; np.add.at(am,i,ch*g)
loop('amb_night',am,.5,96)
n=int(9*SR); r=np.stack([nz(n),nz(n)],1); r=circ(r,lambda f:hps(f,700,1)*lps(f,8200,1)*(1/np.maximum(f,200)**.35)); r/=np.abs(r).max(); dr=np.zeros((n,2))
for _ in range(5200): f=rng.uniform(1400,6800); d=rng.uniform(.002,.006); x=np.sin(2*np.pi*f*T(d*5))*np.exp(-T(d*5)/d); x=pan(x,rng.uniform(-1,1)); i=(rng.integers(n)+np.arange(len(x)))%n; np.add.at(dr,i,x*rng.random()**3)
loop('rain',r*.55+dr*.55/np.abs(dr).max()*1.6,.7,112)
n=int(6*SR); dr=np.zeros(n)
for _ in range(2600): f=rng.uniform(240,1500); d=rng.uniform(.004,.012); x=np.sin(2*np.pi*f*T(d*5))*np.exp(-T(d*5)/d); putc(dr,x,rng.uniform(0,6),rng.random()**2)
loop('rainroof',dr/np.abs(dr).max()+noise_loop(6,lambda f:peak(f,600,.7)*lps(f,2500,1))*.0,.6)
for i in range(2):
    t=T(6.5); e=sum(np.where(t>t0,np.exp(-(t-t0)/d),0)*g for t0,d,g in((0,.25,1.),(.3,.9,.8),(1.1+i*.4,1.2,.65),(2.3,1.6,.5))); b=np.cumsum(nz(len(t))); b=hp(b,28); y=lp(b,170)*1.6/np.abs(lp(b,170)).max()+bp(nz(len(t)),200,1400)*np.exp(-t/.13)*(.8 if i==0 else .2); save(f'thunder{i}',fade(np.tanh(y*e*1.6),.002,1.2),.95,72)
# ------------------------------------------------ RADYO (algoritmik beste)
def ks(f,d,b=.5,dec=.996,pick=.13):   # Karplus-Strong bağlama teli
    N=int(SR/f); x=nz(N); x=lfilter([1-b,b],[1],x); x=x-np.roll(x,int(N*pick)); y=np.zeros(int(d*SR)); y[:N]=x; a=np.zeros(N+2); a[0]=1; a[N]=-dec*.5; a[N+1]=-dec*.5; y=lfilter([1],a,y); return y
def saz(f,d,v=1): y=ks(f,d,.35,.9955)+.8*ks(f*1.0035,d,.4,.9955)+.35*ks(f*2.002,d,.3,.993); return fade(y,.001,.03)*v/3
A=lambda n:440*2**((n-69)/12)
dum=lambda:modes([78,122,190],[.12,.07,.04],[1.3,.5,.3],.4)+np.pad(click(.006,300,1500,.3),(0,int(.4*SR)))[:int(.4*SR)]
def tek(): x=modes([410,830,1390,2200],[.028,.02,.014,.01],[.5,.6,.5,.3],.16); c=click(.006,2000,8000,.7); x[:len(c)]+=c[:len(x)]; return x
ka=lambda:tek()*.45
def track_saz():
    bpm=104; b=60/bpm; bars=20; L=int(bars*4*b*SR); m=np.zeros((L,2)); sc=[57,58,61,62,64,65,68,69,70,73,74]    # la hicaz
    def add(x,t,p,g): i=(int(t*SR)+np.arange(len(x)))%L; np.add.at(m,i,pan(x,p)*g)
    ph=[[4,4,3,3,2,2,1,0],[7,6,5,4,5,4,3,2],[4,5,6,7,6,5,4,4],[3,2,1,2,1,0,1,0]]; ph2=[[7,8,7,6,7,6,5,4],[9,8,7,8,7,6,7,7],[5,6,5,4,5,4,3,2],[3,2,1,0,1,0,0,0]]
    for bar in range(bars):
        t0=bar*4*b; P_=(ph if (bar//4)%2==0 else ph2)[bar%4]
        for i,k in enumerate(P_):
            if bar<2 and i%2: continue
            t=t0+i*b/2+rng.normal(0,.006); f=A(sc[k]); add(saz(f,.95),t,-.15,.85)
            if rng.random()<.35 and bar>1: add(saz(A(sc[max(k-1,0)]),.12),t+b*.25,-.15,.4); add(saz(f,.4),t+b*.25+.05,-.15,.5)
        for i in range(8): add(saz(A(45) if i%4<2 else A(52),.5),t0+i*b/2,.3,.22)
        if bar>=2:
            for i,s_ in enumerate('D.TKD.T.' if bar%4<3 else 'D.TKDKTK'):
                if s_=='D': add(dum(),t0+i*b/2,.1,.75)
                if s_=='T': add(tek(),t0+i*b/2,.1,.42)
                if s_=='K': add(ka(),t0+i*b/2,.1,.4)
            if bar>=4:
                for i in range(16): add(hp(nz(700),6000)*np.exp(-np.arange(700)/130.),t0+i*b/4,.5,.045 if i%2 else .08)
    return m
def ep(f,d): t=T(d); return (np.sin(2*np.pi*f*t+1.1*np.exp(-t/.35)*np.sin(2*np.pi*f*t))+.35*np.exp(-t/.12)*np.sin(2*np.pi*f*7*t)*.3)*np.exp(-t/(d*.55))*np.minimum(t/.004,1)*(1+.12*np.sin(2*np.pi*4.6*t))
def track_lofi():
    bpm=78; b=60/bpm; bars=16; L=int(bars*4*b*SR); m=np.zeros((L,2)); ch=[(50,57,60,64,65),(43,53,59,62,64),(48,55,59,62,64),(45,55,60,61,64)]
    def add(x,t,p,g): i=(int(t*SR)+np.arange(len(x)))%L; np.add.at(m,i,pan(x,p)*g)
    kick=lambda:np.sin(2*np.pi*np.cumsum(48+90*np.exp(-T(.35)/.03))/SR)*np.exp(-T(.35)/.12); sn=lambda:bp(nz(.25*SR),700,5200)*np.exp(-T(.25)/.06)+modes([190,280],[.05,.03],[.6,.4],.25); hh=lambda d:hp(nz(d*SR),6500)*np.exp(-T(d)/(d*.25))
    mel=[76,74,72,69,72,74,76,79]
    for bar in range(bars):
        t0=bar*4*b; c=ch[bar%4]
        for k,nn in enumerate(c[1:]): add(ep(A(nn),4*b),t0+.012*k,-.4+.25*k,.16); add(ep(A(nn),1.6*b),t0+2.5*b+.01*k,-.4+.25*k,.09)
        t=T(3.6*b); add(np.tanh(1.5*np.sin(2*np.pi*A(c[0]-12)*t))*np.exp(-t/1.1),t0,0,.3)
        for s_ in(0,2.5): add(kick(),t0+s_*b,0,.75)
        for s_ in(1,3): add(sn(),t0+s_*b,.05,.3)
        for i in range(8): add(hh(.06 if i%4!=3 else .16),t0+(i*.5+(.08 if i%2 else 0))*b,.3,.09)
        if bar%4 in(1,2,3) and bar>3:
            for i in range(3): nn=mel[(bar*3+i*2)%8]; add(ep(A(nn),1.4*b),t0+(i*1.0+.5)*b,.35,.12)
    cr=np.zeros(L); [putc(cr,nz(30)*np.exp(-np.arange(30)/6.),rng.uniform(0,L/SR),rng.random()**3) for _ in range(500)]
    m=circ(m,lambda f:lps(f,5200,1)); m+=(cr*.10+circ(nz(L),lambda f:hps(f,1500,1)*lps(f,7000,1))*.004)[:,None]; return m
def track_pop():
    bpm=122; b=60/bpm; bars=24; L=int(bars*4*b*SR); m=np.zeros((L,2)); prog=[(57,60,64),(53,57,60),(55,59,62),(52,56,59)]
    def add(x,t,p,g): i=(int(t*SR)+np.arange(len(x)))%L; np.add.at(m,i,pan(x,p)*g)
    def strg(f,d):
        t=T(d); v=1+.006*np.sin(2*np.pi*5.6*t)*np.minimum(t/.25,1); e=np.minimum(t/.04,1)*np.minimum((d-t)/.06,1); y=0
        for det in(-.004,0,.0045): ph_=np.cumsum(f*(1+det)*v)/SR; y=y+2*(ph_%1)-1
        return lp(y,min(4200,f*7))*e/3
    kick=np.sin(2*np.pi*np.cumsum(50+140*np.exp(-T(.28)/.022))/SR)*np.exp(-T(.28)/.10); clap=bp(nz(.2*SR),900,5000)*np.exp(-T(.2)/.05); lead=[69,72,71,69,68,69,71,72,74,72,71,69,71,68,69,69]
    for bar in range(bars):
        t0=bar*4*b; c=prog[bar%4]
        for i in range(4): add(kick,t0+i*b,0,.8)
        for i in(1,3): add(clap,t0+i*b,.05,.3)
        for i in range(8): add(hp(nz(.05*SR),7000)*np.exp(-T(.05)/.012),t0+(i+.0)*b/2,.4,.10 if i%2 else .05); t=T(b*.45); add(np.tanh(2*np.sin(2*np.pi*A(c[0]-24+(12 if i%2 else 0))*t))*np.exp(-t/.2),t0+i*b/2,0,.3)
        for nn in c:
            for i in(.5,1.5,2.5,3.5): add(strg(A(nn),b*.35),t0+i*b,-.4,.13)
        if bar>=4 and bar%8<6:
            for i in range(4): nn=lead[(bar%4)*4+i]; add(strg(A(nn),b*.95),t0+i*b,.15,.34); 
            if bar>=12: [add(strg(A(lead[(bar%4)*4+i]+12),b*.95),t0+i*b,-.2,.13) for i in range(4)]
        for i,s_ in enumerate('D.TKD.T.'):
            if s_!='.': add({'D':dum,'T':tek,'K':ka}[s_](),t0+i*b/2,.3,.24)
    return m
def music(n,fn):
    m=fn(); I=HALL; L=len(m); w=np.zeros_like(m)
    for c in(0,1): y=fftconvolve(m[:,c],I[:,c]); np.add.at(w[:,c],np.arange(len(y))%L,y)
    loop(n,np.tanh((m+w*.16)/np.abs(m).max()*1.8),.85,80)
music('radio_saz',track_saz); music('radio_lofi',track_lofi); music('radio_pop',track_pop)
# ------------------------------------------------ yaz
def enc(k):
    x,kb=S[k]; x=np.clip(x,-1,1); ch=1 if x.ndim==1 else 2; pcm=(x*32767).astype('<i2').tobytes()
    if ch==2 and kb<100: kb=int(kb*1.0)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','s16le','-ar',str(SR),'-ac',str(ch),'-i','-','-c:a','libmp3lame','-b:a',f'{kb}k',f'{OUT}/{k}.mp3'],input=pcm,check=True)
with ThreadPoolExecutor(4) as ex: list(ex.map(enc,S))
json.dump({k:round(v,6) for k,v in LOOP.items()},open(OUT+'/loops.json','w'))
print(len(S),'ses',sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT))//1024,'KB')
