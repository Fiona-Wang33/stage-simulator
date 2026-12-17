"""Generate an offline stage viewer from a local project. Standard library only."""
import argparse,base64,csv,hashlib,html,json,math,mimetypes,os,re,struct,sys,tempfile,zipfile
from pathlib import Path
ASSETS=Path(__file__).resolve().parent.parent/'assets'
NAME='stage.json'
def encode(a,t):
    return base64.b64encode(struct.pack('<'+str(len(a))+t,*a)).decode()
def mesh(points,indices,uv=None):
    m={'v':encode([v for p in points for v in p],'f'),'i':encode(indices,'I')}
    if uv is not None:m['uv']=encode(uv,'f')
    return m
def box(b):
    x,y,z,w,h,d=b['box']
    if min(w,h,d)<=0:raise ValueError('结构尺寸需为正数')
    pts=[(x+w*(i%2-.5),y+h*(i//2%2),z+d*(i//4-.5)) for i in range(8)]
    return dict(group=b.get('group','stage'),**mesh(pts,[0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3]))
def layout(c,p):
    if c.get('seat_csv'):
        with (p/c['seat_csv']).open(encoding='utf-8-sig',newline='') as f:
            return [dict(band=r['band'],label=r['label'],x=float(r['x']),z=float(r['z']),floor=float(r.get('floor') or 0)) for r in csv.DictReader(f)]
    a=c['seating'];rows=a['rows'];cols=a['columns']
    if not 1<=rows*cols<=10000 or min(rows,cols,a['pitch'],a['spacing'],a['first'])<=0:raise ValueError('请检查座位参数')
    return [dict(band=f'第 {r+1} 排',label=f'{j+1} 号',x=(j-(cols-1)/2)*a['spacing'],z=a['first']+r*a['pitch'],floor=r*a.get('rise',0)) for r in range(rows) for j in range(cols)]
def param(c,p):
    a=c['screen']; w=a['straight'];h=a['height']; bottom=a['bottom']
    if min(w,h)<=0:raise ValueError('屏幕尺寸需为正数')
    if 'profile' in a:points=a['profile']
    else:
        angle=0; x=w/2;z=0; wing=[[x,z]]
        for length,turn in a.get('wing',[]):
            if length<=0:raise ValueError('翼段展开长度应大于零')
            steps=max(1,math.ceil(abs(turn)/1.5));delta=math.radians(turn)/steps
            for i in range(steps):
                x+=length/steps*math.cos(angle+delta/2);z+=length/steps*math.sin(angle+delta/2);angle+=delta
                wing.append([x,z])
        points=[[-x,z,bottom,bottom+h] for x,z in reversed(wing)]+[[x,z,bottom,bottom+h] for x,z in wing]
    if len(points)<2:raise ValueError('轮廓至少需要两个点')
    # Split long faces at the centre for reliable camera fit and near clipping.
    path=[];vs=[];indices=[];s=0
    for i,(x,z,lo,hi) in enumerate(points):
        if hi<=lo:raise ValueError('上下沿次序有误')
        if i:
            dx=x-path[-1][0]; dz=z-path[-1][1]
            if dx<0 or math.hypot(dx,dz)<1e-7:raise ValueError('屏幕路径须从左到右、相邻点不能重合')
            s+=math.hypot(dx,dz);j=i*2;indices.extend([j-2,j,j+1,j-2,j+1,j-1])
        path.append([x,z,s]);vs.extend([[x,lo,z],[x,hi,z]])
    low=min(v[1] for v in vs);high=max(v[1] for v in vs)
    uv=[t for i,v in enumerate(vs) for t in (path[i//2][2]/s,(v[1]-low)/(high-low))]
    return dict(screen=mesh(vs,indices,uv),path=path,bounds=[low,high],seats=layout(c,p),parts=[box(b) for b in c.get('obstacles',[])],tables=[])
def dump(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<',r'\u003c')
def save(path,content):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(content);tmp=Path(f.name)
    tmp.replace(path)
def init(p,title):
    p.mkdir(exist_ok=True,parents=True)
    if (p/NAME).exists():raise ValueError('已有 stage.json，保留原配置。使用 build 更新。')
    (p/'画面').mkdir(exist_ok=True)
    cfg=dict(name=title or p.name,source='尺寸示例 · 待校准',images='画面',pixels=[3840,1080],safe_width=20,eye=1.2,
        screen=dict(straight=24,height=8,bottom=1,wing=[[3,45],[2,0]]),
        seating=dict(rows=12,columns=20,first=12,pitch=1.1,spacing=.65,rise=0),
        obstacles=[dict(group='stage',box=[0,0,3,12,1,4])])
    save(p/NAME,json.dumps(cfg,indent=2,ensure_ascii=False).encode())
    launcher(p)
def launcher(p):
    # Local command never sends data and only rebuilds the two viewer outputs.
    path=p/'双击更新模拟器.cmd'
    cmd='@echo off\r\nchcp 65001 >nul\r\ncd /d "%~dp0"\r\npython -X utf8 "'+str(Path(__file__).resolve()).replace('%','%%')+'" build "."\r\nif errorlevel 1 (pause & exit /b 1)\r\nstart "" "主屏模拟器.html"\r\n'
    if not path.exists():save(path,cmd.encode())
def project(p):
    c=json.loads((p/NAME).read_text(encoding='utf-8-sig'))
    if c.get('venue'):
        d=json.loads((p/c['venue']).read_text(encoding='utf8'))
        if c.get('seat_csv') or c.get('seating'):
            d['seats']=layout(c,p);d.pop('chair',None)
        d['parts'].extend(box(o) for o in c.get('obstacles',[]))
    else:d=param(c,p)
    seats=d['seats']
    if not seats:raise ValueError('缺少座位坐标或座位参数')
    for i,s in enumerate(seats):
        s.setdefault('band','席位');s.setdefault('label',str(i+1));s['band']=str(s['band']);s['label']=str(s['label'])
        if s['z']<=0:raise ValueError('座位纵深 z 须为正数，请检查模型朝向')
    if len(set((s['band'],s['label']) for s in seats))!=len(seats):raise ValueError('座位标识重复')
    length=d['path'][-1][2];safe=c.get('safe_width',length)
    if not 0<safe<=length+.001:raise ValueError(f'安全区宽度应在 0 到 {length:.2f} m 之间')
    w,h=c['pixels']
    if not 0<w or not 0<h or not .2<=w/h<=40:raise ValueError('请检查画布像素和比例')
    centre=(min(s['z'] for s in seats)+max(s['z'] for s in seats))/2
    home=min(range(len(seats)),key=lambda i:math.hypot(seats[i]['x'],seats[i]['z']-centre))
    d.update(home=c.get('home',home),eye=c.get('eye',1.2),pixels=[w,h],safeWidth=safe,labels=c.get('labels',{}),off=c.get('off',['sail','scope']))
    if not 0<=d['home']<len(seats) or not .9<=d['eye']<=2.1:raise ValueError('请检查默认席位和眼高')
    if any(part['group'] not in ('stage','stairs','rails','hull','strip','person','beam','scope','sail') for part in d['parts']):raise ValueError('未知结构组')
    folder=p/c['images']
    if not folder.is_dir():raise ValueError('找不到画面目录 '+str(folder))
    art={}
    files=sorted((x for x in folder.iterdir() if x.is_file() and x.suffix.lower() in ['.jpg','.jpeg','.png','.webp']),key=lambda x:[(0,int(n)) if n.isdigit() else (1,n.casefold()) for n in re.split(r'(\d+)',x.name)])
    if 'include' in c:
        lookup={x.name:x for x in files}
        files=[lookup[n] for n in c['include']]
    for f in files:
        if f.name in c.get('exclude',[]):continue
        if f.stem in art:raise ValueError('画面文件名重复 '+f.stem)
        art[f.stem]='data:image/'+{'.jpg':'jpeg','.jpeg':'jpeg','.png':'png','.webp':'webp'}[f.suffix.lower()]+';base64,'+base64.b64encode(f.read_bytes()).decode()
    if not art and not c.get('allow_empty'):raise ValueError('画面目录为空。请放入 JPG、PNG 或 WebP，或设置 allow_empty 为 true')
    d['order']=list(art)
    def asset(n):return (ASSETS/n).read_text(encoding='utf8')
    page=asset('index.html')
    labels={'TITLE':c['name'],'COUNT':len(seats),'SOURCE':c['source'],'SEATS':c.get('seat_note','点选座位查看视角。座位位置按项目配置生成。'),'PX':f'{w:,} × {h:,}'}
    for k,v in labels.items():page=page.replace('{{'+k+'}}',html.escape(str(v)))
    js='window.VENUE='+dump(d)+';window.ART='+dump(art)+';\n'+asset('three.min.js')+'\n;(()=>{\n'+asset('app.js')+'\n})();'
    page=page.replace('<!--BUNDLE-->','<script>'+re.sub('</script',lambda m:r'<\/script',js,flags=re.I)+'</script>')+'\n<!-- '+asset('LICENSE').replace('--','—')+' -->'
    target=p/'主屏模拟器.html'
    if target.exists() and b'stage-simulator-v1' not in target.read_bytes()[:160]:raise ValueError('已有同名非工具文件，请另选项目文件夹')
    save(target,page.replace('<!doctype html>','<!doctype html><!--stage-simulator-v1-->').encode())
    import io
    z=io.BytesIO()
    with zipfile.ZipFile(z,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=3) as bundle:bundle.write(target,target.name)
    save(p/'主屏模拟器.zip',z.getvalue());launcher(p)
    print(f'{target} | {len(art)} 张 | {len(seats)} 席 | 展开 {length:.2f} m | {w} × {h} | {len(d["parts"])} 个结构网格')
if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('action',choices=['init','build']);ap.add_argument('project',type=Path);ap.add_argument('--name')
    args=ap.parse_args()
    try:
        if args.action=='init':init(args.project.resolve(),args.name)
        else:project(args.project.resolve())
    except (ValueError,OSError,KeyError,TypeError,IndexError) as err:sys.exit('请检查项目配置或素材：'+str(err))
