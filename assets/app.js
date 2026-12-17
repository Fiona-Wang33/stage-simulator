const T=window.THREE;
const $=id=>document.getElementById(id),D=window.VENUE,art=window.ART,view=$('scene'),flat=$('flat'),map=$('map');
const V=(...a)=>new T.Vector3(...a),rad=Math.PI/180,clamp=T.MathUtils.clamp;
const len=D.path.at(-1)[2],sy=D.bounds[1]-D.bounds[0],[width,height]=D.pixels;
const midY=(D.bounds[0]+D.bounds[1])/2, focusY=D.bounds[0]+sy*.42, span=Math.max(len,sy), depth=Math.max(...D.seats.map(s=>s.z)), lateral=Math.max(span/2,...D.seats.map(s=>Math.abs(s.x))),farClip=6*(depth+span+20);
const seatX=D.seats.map(s=>s.x),seatZ=D.seats.map(s=>s.z), xMin=Math.min(...seatX),xMax=Math.max(...seatX),zMin=Math.min(...seatZ),zMax=Math.max(...seatZ);
$('distance').min=.1;$('distance').max=Math.max(depth*1.25,span,10);$('offset').min=-lateral;$('offset').max=lateral;$('eye').value=D.eye;document.documentElement.style.setProperty('--ratio',width/height);
let renderer;
try{renderer=new T.WebGLRenderer({canvas:view,antialias:true,preserveDrawingBuffer:true})}
catch(e){$('error').textContent='当前浏览器未启用 WebGL 2，请用 Chrome 或 Edge 打开此页并启用图形加速。';throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene(),persp=new T.PerspectiveCamera(42,1,.035,350),ortho=new T.OrthographicCamera(-50,50,25,-25,.1,300);
scene.background=new T.Color(0x111217);
const hemi=new T.HemisphereLight(0xffead3,0x807992,1.75);scene.add(hemi);
const key=new T.DirectionalLight(0xffe3bd,2.1);key.position.set(12,32,20);scene.add(key);
const rim=new T.DirectionalLight(0xffba83,1.15);rim.position.set(-20,16,-12);scene.add(rim);
function unpack(s,type){let b=atob(s),arr=new Uint8Array(b.length);for(let i=0;i<b.length;i++)arr[i]=b.charCodeAt(i);return new type(arr.buffer)}
function geometry(d){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(unpack(d.v,Float32Array),3));g.setIndex(new T.BufferAttribute(unpack(d.i,Uint32Array),1));
 if(d.uv)g.setAttribute('uv',new T.BufferAttribute(unpack(d.uv,Float32Array),2));g.computeVertexNormals();return g;
}
const groups={},names={stageOn:'舞台与台阶',rigOn:'平台与围挡',person:'台上人物',sail:'合拢帆幕',dinner:'桌椅',beam:'主梁',scope:'望远镜'};
for(let k in names){groups[k]=new T.Group();groups[k].name=names[k];scene.add(groups[k])}
function mat(color){return new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.76,metalness:.16,flatShading:true})}
const colors={stairs:0x766353,stage:0x363138,hull:0x443f3d,rails:0xbda17e,person:0xeadecb,sail:0xaaa6a3,strip:0xffd49e,beam:0x34333a,scope:0x967454};
const materials=Object.fromEntries(Object.entries(colors).map(([k,c])=>[k,k==='strip'?new T.MeshBasicMaterial({color:c,side:T.DoubleSide}):mat(c)]));
for(const d of D.parts){
 let k=d.group,owner=k==='stage'?'rigOn':groups[k]?k:'stageOn';
 const m=new T.Mesh(geometry(d),materials[k]);m.geometry.computeBoundingBox();m.userData.aft=m.geometry.boundingBox.min.z>depth*.68;groups[owner].add(m);
}
const floor=new T.Mesh(new T.PlaneGeometry(lateral*3,depth*2+span),mat(0x1d1d23));floor.rotation.x=-Math.PI/2;floor.position.set(0,-.07,depth*.5);scene.add(floor);
const tableMat=mat(0x25232d);
for(const d of D.tables)groups.dinner.add(new T.Mesh(geometry(d),tableMat));
const chairs=new T.InstancedMesh(D.chair?geometry(D.chair):new T.BoxGeometry(.43,.78,.43),mat(0x594335),D.seats.length);
D.seats.forEach((s,i)=>chairs.setMatrixAt(i,s.matrix?new T.Matrix4().fromArray(s.matrix):new T.Matrix4().makeTranslation(s.x,(s.floor||0)+.39,s.z)));chairs.instanceMatrix.needsUpdate=true;groups.dinner.add(chairs);
const tex=document.createElement('canvas');tex.width=Math.round(Math.min(renderer.capabilities.maxTextureSize,5200,renderer.capabilities.maxTextureSize*width/height));tex.height=Math.round(tex.width*height/width);
const tc=tex.getContext('2d'),texture=new T.CanvasTexture(tex);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
const screen=new T.Mesh(geometry(D.screen),new T.MeshBasicMaterial({side:T.DoubleSide,map:texture}));scene.add(screen);
const safeSpan=Math.min(.5,D.safeWidth/2/len);
for(const k of Object.keys(groups)){const el=$(k);el.parentElement.hidden=!groups[k].children.length;el.checked=!D.off.includes(k);if(D.labels[k]){names[k]=D.labels[k];groups[k].name=names[k];el.nextSibling.textContent=D.labels[k]}}
const home=D.home, homeRadius=Math.max(span*.86,depth*.9,10);
persp.far=ortho.far=farClip;
let seat=home,mode='seat',pan=0,tilt=0,az=-.39,el=.48,radius=homeRadius,zoom=1,artwork=null,selected='2',generation=0,probe=[.5,.38],cam,drag;
const state=()=>({x:seat===null?+$('offset').value:D.seats[seat].x,z:seat===null?+$('distance').value:D.seats[seat].z,y:+$('eye').value+(seat===null?0:D.seats[seat].floor||0)});
function coord(u,v){
 const s=clamp(u,0,1)*len,a=D.path;let i=1;while(i<a.length-1&&a[i][2]<s)i++;
 const p=a[i-1],q=a[i],k=(s-p[2])/(q[2]-p[2]);return V(p[0]+k*(q[0]-p[0]),D.bounds[1]-v*sy,p[1]+k*(q[1]-p[1]));
}
const outline=document.createElement('canvas');outline.width=Math.min(1584,Math.round(1200*width/height));outline.height=Math.round(outline.width*height/width);
{const c=outline.getContext('2d'),g=screen.geometry,uv=g.attributes.uv.array,idx=g.index.array;
 c.beginPath();for(let i=0;i<idx.length;i+=3){for(let j=0;j<3;j++){let p=2*idx[i+j];c[j?'lineTo':'moveTo'](uv[p]*outline.width,(1-uv[p+1])*outline.height)}c.closePath()}c.fillStyle='white';c.fill()}
function paint(){
 const w=tex.width,h=tex.height;
 tc.fillStyle='#090909';tc.fillRect(0,0,w,h);if(artwork)tc.drawImage(artwork,0,0,w,h);
 if($('typeOn').checked&&$('message').value){
  const text=$('message').value;tc.textBaseline='alphabetic';tc.textAlign='center';tc.font='500 120px Microsoft YaHei, sans-serif';
  let m=tc.measureText(text),size=120*(+$('height').value/1000)*h/sy/Math.max(1,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent);
  tc.font='500 '+size+'px Microsoft YaHei, sans-serif';m=tc.measureText(text);tc.fillStyle='#ffdf9d';
  tc.fillText(text,probe[0]*w,probe[1]*h+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
 }
 if($('safe').checked){tc.fillStyle='#7de4c4';for(const sign of [-1,1])tc.fillRect(w*(.5+sign*safeSpan)-1,0,3,h)}
 texture.needsUpdate=true;draw();
}
function drawFlat(){
 flat.width=outline.width;flat.height=outline.height;const c=flat.getContext('2d'),w=flat.width,h=flat.height;
 c.drawImage(tex,0,0,w,h);c.drawImage(blocked,0,0,w,h);c.globalCompositeOperation='destination-in';c.drawImage(outline,0,0);
 c.globalCompositeOperation='destination-over';c.strokeStyle='#a35d51';c.lineWidth=1.6;
 c.beginPath();for(let i=-h;i<w;i+=14){c.moveTo(i,h);c.lineTo(i+h,0)}c.stroke();c.fillStyle='#302222';c.fillRect(0,0,w,h);
 c.globalCompositeOperation='source-over';c.strokeStyle='#6bedc4';c.lineWidth=2;for(const sign of [-1,1]){let x=w*(.5+sign*safeSpan);c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
 c.beginPath();c.arc(probe[0]*w,probe[1]*h,10,0,Math.PI*2);c.strokeStyle='#000';c.lineWidth=6;c.stroke();c.strokeStyle='#fff';c.lineWidth=3;c.stroke();
}
// Render sight lines from the seat with the normal depth buffer. Reproject the
// visible/hidden result into the flat artwork, independent of the current zoom.
const blocked=document.createElement('canvas');blocked.width=Math.round(outline.width*.75);blocked.height=Math.round(outline.height*.75);
const depthView=new T.PerspectiveCamera(75,1,.03,farClip),rt=new T.WebGLRenderTarget(1920,720),
 buf=new Uint8Array(rt.width*rt.height*4),white=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide}),
 black=new T.MeshBasicMaterial({color:0,side:T.DoubleSide}),projection=new T.Matrix4();
let maskKey='';
function obstruction(){
 const s=state(),key=JSON.stringify([s,...Object.values(groups).map(g=>g.visible)]);
 if(maskKey===key)return;maskKey=key;
 const w=rt.width,h=rt.height,c=depthView;
 c.position.set(s.x,s.y,s.z);c.lookAt(0,focusY,0);c.updateMatrixWorld();c.aspect=w/h;
 const pos=screen.geometry.attributes.position,q=V();let edge=.01;
 for(let i=0;i<pos.count;i++){q.fromBufferAttribute(pos,i).applyMatrix4(c.matrixWorldInverse);
 if(q.z<-.01)edge=Math.max(edge,Math.abs(q.x/q.z)/c.aspect,Math.abs(q.y/q.z))}
 c.fov=2*Math.atan(edge*1.03)/rad;c.updateProjectionMatrix();projection.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
 const saved=[];scene.traverse(o=>{if(o.isMesh){saved.push([o,o.material]);o.material=o===screen?white:black}});
 const bg=scene.background;scene.background=new T.Color(0xffffff);
 try{renderer.setRenderTarget(rt);renderer.render(scene,c);renderer.readRenderTargetPixels(rt,0,0,w,h,buf)}
 finally{renderer.setRenderTarget(null);scene.background=bg;for(const [o,m] of saved)o.material=m}
 const g=blocked.getContext('2d'),W=blocked.width,H=blocked.height,im=g.createImageData(W,H);
 for(let x=0;x<W;x++){const p=coord((x+.5)/W,0);
 for(let y=0;y<H;y++){
 q.set(p.x,D.bounds[1]-(y+.5)*sy/H,p.z).applyMatrix4(projection);
 const u=Math.floor((q.x+1)*w/2),v=Math.floor((q.y+1)*h/2);
 if(u<0||u>=w||v<0||v>=h||q.z>1||buf[4*(v*w+u)]>127)continue;
 const j=(y*W+x)*4;im.data[j]=255;im.data[j+1]=77;im.data[j+2]=49;im.data[j+3]=159;
 }}
 g.putImageData(im,0,0);
}
function setArt(src,name,id){
 const token=++generation,im=new Image();im.onload=()=>{if(token!==generation)return;artwork=im;selected=id;$('artName').textContent=name+'　'+im.width+' × '+im.height+(Math.abs(im.width/im.height*height/width-1)>.005?'　比例与画布不同，按全屏缩放':'');
 document.querySelectorAll('#shots button').forEach(b=>b.classList.toggle('active',b.dataset.id===id));paint()};
 im.onerror=()=>{$('artName').textContent='图片读取失败，请重新选择'};im.src=src;
}
for(let n of D.order){const b=document.createElement('button');b.textContent=n;b.dataset.id=n;b.onclick=()=>setArt(art[n],n,n);$('shots').append(b)}
$('file').onchange=e=>{const f=e.target.files[0];if(f){const reader=new FileReader();reader.onload=()=>setArt(reader.result,f.name,'local');reader.readAsDataURL(f)}};
const bands=new Map();
D.seats.forEach((s,i)=>{if(!bands.has(s.band))bands.set(s.band,[]);bands.get(s.band).push(i)});
for(const b of bands.keys())$('column').add(new Option(b,b));
function select(i){seat=i;const s=D.seats[i];$('column').value=s.band;$('row').replaceChildren();for(const j of bands.get(s.band))$('row').add(new Option(D.seats[j].label,j));$('row').value=i;$('distance').value=s.z;$('offset').value=s.x;change('seat')}
$('column').onchange=()=>{const ids=bands.get($('column').value);select(ids[Math.min(ids.length-1,Math.max(0,$('row').selectedIndex))])};
$('row').onchange=()=>select(+$('row').value);
for(const [key,r] of [['near',0],['mid',.5],['far',1]])$(key).onclick=()=>{const current=state(),target=zMin+(zMax-zMin)*r;
 let best=Infinity,i=0;D.seats.forEach((s,j)=>{const d=Math.abs(s.z-target)*10+Math.abs(s.x-current.x);if(d<best){best=d;i=j}});select(i)};
function drawMap(){
 const c=map.getContext('2d'),w=map.clientWidth,h=map.clientHeight;map.width=w*2;map.height=h*2;c.scale(2,2);
 const x=v=>w/2+(v-(xMax+xMin)/2)*(w-40)/Math.max(.5,xMax-xMin),y=v=>zMax===zMin?h/2:28+(v-zMin)*(h-47)/(zMax-zMin);
 c.font='11px Microsoft YaHei';c.textAlign='center';c.fillStyle='#deb886';c.fillText('↑   主屏方向',w/2,14);
 for(const d of D.tables){const g=geometry(d);g.computeBoundingBox();const {min,max}=g.boundingBox;c.fillStyle='#393133';c.fillRect(x(min.x),y(min.z),x(max.x)-x(min.x),y(max.z)-y(min.z));g.dispose()}
 D.seats.forEach((s,i)=>{c.beginPath();c.arc(x(s.x),y(s.z),i===seat?4.7:2.35,0,2*Math.PI);c.fillStyle=i===seat?'#f8cd89':'#a09e9c';c.fill()});
 if(seat!==null){const s=D.seats[seat];c.strokeStyle='#f8cd89';c.beginPath();c.arc(x(s.x),y(s.z),6.2,0,Math.PI*2);c.stroke()}
 map.onclick=e=>{let i=0,min=Infinity;D.seats.forEach((s,j)=>{let d=Math.hypot(x(s.x)-e.offsetX,y(s.z)-e.offsetY);if(d<min){min=d;i=j}});if(min<20)select(i)};
}
function change(m){mode=m;pan=tilt=0;zoom=1;draw()}
function camera(){
 const w=view.clientWidth,h=view.clientHeight,aspect=w/h;
 if(!w||!h)return;renderer.setSize(w,h,false);
 const s=state(),target=V(0,9,0);
 if(mode==='front'){
  cam=ortho;const r=Math.max(len*.55,sy*.63*aspect)/zoom;cam.left=-r;cam.right=r;cam.top=r/aspect;cam.bottom=-cam.top;
  cam.position.set(0,midY,depth+span+5);cam.lookAt(0,midY,0);
 }else{
  cam=persp;cam.aspect=aspect;
  if(mode==='seat'){
   cam.position.set(s.x,s.y,s.z);
   const heading=Math.atan2(-s.x,s.z)+pan,up=Math.atan2(focusY-s.y,Math.hypot(s.x,s.z))+tilt;
   cam.lookAt(cam.position.clone().add(V(Math.sin(heading)*Math.cos(up),Math.sin(up),-Math.cos(heading)*Math.cos(up))));
   cam.updateMatrixWorld(true);
   let limit=.01,v=screen.geometry.attributes.position,pt=new T.Vector3();
   for(let i=0;i<v.count;i++){pt.fromBufferAttribute(v,i).applyMatrix4(cam.matrixWorldInverse);if(pt.z<-.01)limit=Math.max(limit,Math.abs(pt.x/pt.z)/aspect,Math.abs(pt.y/pt.z))}
   if(!pan&&!tilt)baseFov=clamp(2*Math.atan(limit*1.055)/rad,2,155);
   cam.fov=clamp(2*Math.atan(Math.tan(baseFov*rad/2)/zoom)/rad,5,150);
  }else{
   const look=V(0,midY*.6,depth*.35);cam.position.copy(look).add(V(radius*Math.cos(el)*Math.sin(az),radius*Math.sin(el),radius*Math.cos(el)*Math.cos(az)));cam.lookAt(look);cam.fov=48;
  }
 }
 cam.updateProjectionMatrix();cam.updateMatrixWorld();
}
let baseFov=52;
function readout(){
 const s=state(),p=coord(...probe),eye=V(s.x,s.y,s.z),d=eye.distanceTo(p),hd=Math.hypot(s.x-p.x,s.z-p.z),dy=p.y-s.y;
 const size=+$('height').value/1000;
 const angle=h=>(Math.atan2(dy+h/2,hd)-Math.atan2(dy-h/2,hd))*60/rad;
 function needed(min){let a=0,b=30;for(let i=0;i<24;i++){let h=(a+b)/2;if(angle(h)<min)a=h;else b=h}return Math.round(b*1000)}
 const inside=outline.getContext('2d').getImageData(Math.min(outline.width-1,Math.floor(probe[0]*outline.width)),Math.min(outline.height-1,Math.floor(probe[1]*outline.height)),1,1).data[3]>127;
 let status=inside?'测量点可见':'测量点在屏外';
 if(inside){const ray=new T.Raycaster(eye,p.clone().sub(eye).normalize(),.02,d-.08);
  const hit=ray.intersectObjects(Object.values(groups).filter(g=>g.visible),true)[0];
  if(hit)status='被'+hit.object.parent.name+'遮挡';
 }
 $('point').textContent='所选席位 · '+status+'　距地 '+p.y.toFixed(2)+' m　'+Math.round(width*probe[0])+' × '+Math.round(height*probe[1])+' px';
 $('point').className=inside&&status==='测量点可见'?'green':'red';
 $('metrics').innerHTML=[['席位至测量点',d.toFixed(1)+' m'],['样例字高视角',angle(size).toFixed(1)+'′'],['正文参考下限',needed(20)+' mm'],['标题参考起点',needed(60)+' mm']].map(([l,v])=>'<div><small>'+l+'</small><b>'+v+'</b></div>').join('');
 $('eyeLabel').textContent=(+$('eye').value).toFixed(2)+' m';$('heightLabel').textContent=$('height').value+' mm';
 $('offsetLabel').textContent=s.x.toFixed(2)+' m';$('distanceLabel').textContent=s.z.toFixed(2)+' m';
 $('readout').textContent=seat===null?'自定义':D.seats[seat].band+' · '+D.seats[seat].label;
}
function draw(quick=false){
 for(const k in groups)groups[k].visible=$(k).checked;
 camera();if(!cam)return;
 if(!quick){obstruction();drawFlat()}
 for(const o of groups.stageOn.children)if(o.userData.aft)o.visible=mode!=='front';
 groups.dinner.visible=mode!=='front'&&$('dinner').checked;
 groups.beam.visible=mode!=='front'&&$('beam').checked;
 groups.sail.visible=mode!=='front'&&$('sail').checked;
 renderer.render(scene,cam);
 for(const o of groups.stageOn.children)o.visible=true;
 for(const k of ['dinner','beam','sail'])groups[k].visible=$(k).checked;
 $('badge').textContent=mode==='seat'?($('readout').textContent+'　席位视角'):mode==='front'?'正立面 · 平行投影':'自由观察 · 拖动旋转';
 if(!quick){readout();drawMap();if(mode==='seat')$('badge').textContent=$('readout').textContent+'　席位视角';document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode))}
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>change(b.dataset.mode);
for(const id of ['safe','typeOn','height','message'])$(id).oninput=paint;
for(const id of [...Object.keys(groups),'eye'])$(id).oninput=()=>draw();
for(const id of ['distance','offset'])$(id).oninput=()=>{seat=null;change('seat')};
for(const [id,x] of [['left',.17],['center',.5],['right',.83]])$(id).onclick=()=>{probe=[x,.38];$('typeOn').checked=true;paint()};
flat.onclick=e=>{probe=[clamp(e.offsetX/flat.clientWidth,0,1),clamp(e.offsetY/flat.clientHeight,0,1)];paint()};
function magnify(f){if(mode==='orbit')radius=clamp(radius/f,1,homeRadius*3);else zoom=clamp(zoom*f,.65,9);draw(true)}
$('zoomout').onclick=()=>magnify(.8);$('zoomin').onclick=()=>magnify(1.25);
$('fit').onclick=()=>{az=-.39;el=.48;radius=homeRadius;change(mode)};
$('reset').onclick=()=>{for(let k in groups)$(k).checked=!D.off.includes(k);$('eye').value=D.eye;$('safe').checked=$('typeOn').checked=false;$('height').value=350;probe=[.5,.38];select(home);paint()};
view.onpointerdown=e=>{drag=[e.clientX,e.clientY];view.setPointerCapture(e.pointerId)};
view.onpointermove=e=>{if(!drag)return;let dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=[e.clientX,e.clientY];
 if(mode==='orbit'){az-=dx*.006;el=clamp(el+dy*.005,.03,1.52)}
 if(mode==='seat'){pan=clamp(pan-dx*.002/zoom,-1.45,1.45);tilt=clamp(tilt+dy*.002/zoom,-.7,.95)}draw(true)};
view.onpointerup=view.onpointercancel=()=>drag=null;view.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.001))};
$('save').onclick=()=>{const a=document.createElement('a');a.href=view.toDataURL('image/png');a.download='主屏-'+selected+'-'+mode+'-'+$('readout').textContent+'.png';a.click()};
select(seat);if(D.order.length)$('shots').querySelector('button').click();else{$('typeOn').checked=true;$('artName').textContent='请导入画面';paint()};new ResizeObserver(()=>draw()).observe($('viewport'));
