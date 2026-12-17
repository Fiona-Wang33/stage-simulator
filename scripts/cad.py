"""Inspect or cache a Z-up ASCII DXF. Read only the entity types relevant to sight lines."""
import argparse,json,math,sys
from collections import Counter
from pathlib import Path
from ezdxf.addons import iterdxf
from build import mesh,save,dump
def vertices(e):
    if e.dxftype()=='MESH':return e.vertices,e.faces
    v=[e.dxf.get('vtx'+str(i)) for i in range(4)]
    if v[3] is None or v[2]==v[3]:v.pop()
    return v,[list(range(len(v)))]
def inspect(src):
    counts=Counter();big=[]; units=None
    with src.open('rb') as f:
        lines=f.read(65536).splitlines()
        for i,a in enumerate(lines[:-2]):
            if a.strip()==b'$INSUNITS':units=lines[i+2].strip().decode()
    d=iterdxf.opendxf(str(src))
    for e in d.modelspace():
        k=e.dxftype();l=e.dxf.get('layer','0');counts[l,k,e.dxf.name if k=='INSERT' else '']+=1
        if k=='MESH' and len(e.vertices):
            lo,hi=map(list,(map(min,zip(*e.vertices)),map(max,zip(*e.vertices))))
            big.append((sum((a-b)**2 for a,b in zip(lo,hi)),e.dxf.handle,l,[round(float(t),2) for t in lo+hi]))
    print('INSUNITS',units,'| 4=mm 5=cm 6=m')
    for key,n in counts.most_common(45):print(*key,n)
    for _,h,l,b in sorted(big,reverse=True)[:20]:print(h,l,b)
def extract(src,project):
    conf=json.loads((project/'stage.json').read_text(encoding='utf-8-sig'));c=conf['cad']
    unit=c['meters_per_unit'];x0,y0,z0=c['origin'];a=math.radians(c['right_deg']);cs,sn=math.cos(a),math.sin(a)
    def world(v):
        x,y,h=v;x-=x0;y-=y0
        return [(x*cs+y*sn)*unit,(h-z0)*unit,(x*sn-y*cs)*unit]
    vv=[];ff=[];parts=[];seats=[];unsupported=Counter()
    d=iterdxf.opendxf(str(src))
    for e in d.modelspace():
        k=e.dxftype();l=e.dxf.get('layer','0');handle=e.dxf.get('handle','')
        if k=='INSERT' and l in c.get('seat_layers',[]):
            x,y,z=world(e.ocs().to_wcs(e.dxf.insert))
            seats.append(dict(x=x,z=z,floor=c.get('seat_floor',0),label=handle,band=l))
            continue
        group=c.get('handles',{}).get(handle,c.get('layers',{}).get(l))
        if not group or group=='skip':continue
        if k not in ('MESH','3DFACE'):unsupported[l,k]+=1;continue
        v,f=vertices(e);v=[world(pt) for pt in v]
        if group=='screen':
            n=len(vv);vv.extend(v);ff.extend([[i+n for i in face] for face in f])
        else:parts.append(dict(group=group,**mesh(v,[i for face in f for j in range(1,len(face)-1) for i in (face[0],face[j],face[j+1])])))
    if unsupported:sys.exit('选中图层含未展开的实体，需按句柄筛选或另行转换 '+str(unsupported))
    if not vv or not ff:sys.exit('未提取到主屏表面，请检查句柄和图层。')
    import numpy as np
    v=np.array(vv);x,y,z=v.T
    if min(np.ptp(x),np.ptp(y))<.001:sys.exit('屏幕方向或单位异常')
    # A vertical display with a single-valued depth as a function of X.
    grid=np.linspace(x.min(),x.max(),501);bins=np.round((x-x.min())/np.ptp(x)*500).astype(int)
    samples={}
    for i,depth in zip(bins,z):samples.setdefault(i,[]).append(depth)
    ids=sorted(samples)
    if max(np.ptp(samples[i]) for i in ids)>max(.15,np.ptp(x)*.012):
        sys.exit('网格可能含背板、折返或水平面，请单独选取朝向观众的显示面。')
    depth=np.interp(np.arange(501),ids,[np.median(samples[i]) for i in ids])
    arc=np.r_[0,np.cumsum(np.hypot(np.diff(grid),np.diff(depth)))]
    uv=np.c_[np.interp(x,grid,arc)/arc[-1],(y-y.min())/np.ptp(y)]
    idx=[i for face in ff for j in range(1,len(face)-1) for i in (face[0],face[j],face[j+1])]
    seats.sort(key=lambda s:(s['z'],s['x']))
    data=dict(screen=mesh(vv,idx,uv.ravel().tolist()),path=np.c_[grid,depth,arc].tolist(),bounds=[float(y.min()),float(y.max())],seats=seats,parts=parts,tables=[])
    out=project/'cad-venue.json';save(out,dump(data).encode())
    print(out,'| 展开',round(arc[-1],3),'m | 上下沿',data['bounds'],'| 座位',len(seats),'| 结构',len(parts))
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('action',choices=['scan','extract']);ap.add_argument('dxf',type=Path);ap.add_argument('project',type=Path,nargs='?');args=ap.parse_args()
    if args.action=='scan':inspect(args.dxf)
    elif args.project:extract(args.dxf,args.project)
    else:ap.error('extract needs project directory')
