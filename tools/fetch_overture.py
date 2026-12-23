import requests, re, io, sys, struct, json, time
from concurrent.futures import ThreadPoolExecutor
import pyarrow.parquet as pq, pyarrow as pa
B="https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
REL="release/2026-12-16.0/"
S=requests.Session()
from requests.adapters import HTTPAdapter
S.mount('https://',HTTPAdapter(pool_connections=64,pool_maxsize=64,max_retries=3))
def ls(prefix):
    out=[];tok=None
    while True:
        p={'list-type':'2','prefix':prefix}
        if tok:p['continuation-token']=tok
        t=S.get(B,params=p).text
        out+=[(k,int(s)) for k,s in re.findall(r'<Key>(.*?)</Key>.*?<Size>(\d+)</Size>',t,re.S)]
        m=re.search(r'<NextContinuationToken>(.*?)</NextContinuationToken>',t)
        if not m:break
        tok=m.group(1)
    return out
class RF(io.RawIOBase):
    def __init__(s,key,size): s.k=key;s.size=size;s.p=0;s.cache=[]
    def seekable(s):return True
    def readable(s):return True
    def seek(s,o,w=0): s.p=o if w==0 else (s.p+o if w==1 else s.size+o); return s.p
    def tell(s):return s.p
    def read(s,n=-1):
        if n<0:n=s.size-s.p
        if n==0:return b''
        for a,b in s.cache:
            if a<=s.p and s.p+n<=a+len(b):
                r=b[s.p-a:s.p-a+n]; s.p+=n; return r
        r=S.get(B+s.k,headers={'Range':f'bytes={s.p}-{s.p+n-1}'}).content
        s.p+=len(r); return r
    def readinto(s,b):
        d=s.read(len(b)); b[:len(d)]=d; return len(d)
def footer(ks):
    k,size=ks
    f=RF(k,size)
    tail=S.get(B+k,headers={'Range':f'bytes={size-65536}-{size-1}'}).content
    n=struct.unpack('<I',tail[-8:-4])[0]
    if n+8>len(tail): tail=S.get(B+k,headers={'Range':f'bytes={size-n-8}-{size-1}'}).content
    f.cache.append((size-len(tail),tail))
    return f,pq.ParquetFile(f)
def overlaps(pf,bb):
    md=pf.metadata; r=[]
    names=None
    for g in range(md.num_row_groups):
        rg=md.row_group(g)
        if names is None:
            names={rg.column(c).path_in_schema:c for c in range(rg.num_columns)}
        try:
            xmin=rg.column(names['bbox.xmin']).statistics.min; xmax=rg.column(names['bbox.xmax']).statistics.max
            ymin=rg.column(names['bbox.ymin']).statistics.min; ymax=rg.column(names['bbox.ymax']).statistics.max
        except Exception as e:
            r.append(g); continue
        if xmin<=bb[2] and xmax>=bb[0] and ymin<=bb[3] and ymax>=bb[1]: r.append(g)
    return r
def fetch(theme,typ,bb,cols,out):
    t=time.time()
    files=ls(f'{REL}theme={theme}/type={typ}/')
    print(theme,typ,len(files),'files',sum(s for _,s in files)/1e9,'GB',flush=True)
    hits=[]
    with ThreadPoolExecutor(24) as ex:
        for (k,s),(f,pf) in zip(files,ex.map(footer,files)):
            o=overlaps(pf,bb)
            if o:hits.append((k,s,f,pf,o))
    print('hit files',len(hits),[len(h[4]) for h in hits],time.time()-t,flush=True)
    def rd(h):
        k,s,f,pf,o=h; res=[]
        av=[c for c in cols if c in pf.schema_arrow.names]
        for g in o:
            f2=RF(k,s); f2.cache=f.cache
            p2=pq.ParquetFile(f2)
            res.append(p2.read_row_group(g,columns=av+['bbox']))
        return res
    tabs=[]
    with ThreadPoolExecutor(8) as ex:
        for r in ex.map(rd,hits): tabs+=r
    rows=[]
    for t_ in tabs:
        bbx=t_['bbox'].combine_chunks()
        import pyarrow.compute as pc
        x0=pc.struct_field(bbx,'xmin');x1=pc.struct_field(bbx,'xmax');y0=pc.struct_field(bbx,'ymin');y1=pc.struct_field(bbx,'ymax')
        m=pc.and_(pc.and_(pc.less_equal(x0,bb[2]),pc.greater_equal(x1,bb[0])),pc.and_(pc.less_equal(y0,bb[3]),pc.greater_equal(y1,bb[1])))
        rows+=t_.filter(m).to_pylist()
    import pickle
    pickle.dump(rows,open(out,'wb'))
    print(typ,len(rows),'rows',time.time()-t,flush=True)
bb=(29.235,41.015,29.285,41.050)
job=sys.argv[1]
if job=='seg': fetch('transportation','segment',bb,['id','geometry','subtype','class','subclass','names','road_surface','width_rules','access_restrictions'],'seg.pkl')
if job=='bld': fetch('buildings','building',bb,['id','geometry','height','num_floors','class','subtype','names','roof_shape'],'bld.pkl')
if job=='land': fetch('base','land_use',bb,['id','geometry','class','subtype','names'],'land.pkl')
if job=='land2': fetch('base','land',bb,['id','geometry','class','subtype','names'],'land2.pkl')
if job=='div': fetch('divisions','division_area',bb,['id','geometry','class','subtype','names'],'div.pkl')
