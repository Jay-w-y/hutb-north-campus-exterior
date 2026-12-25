const $=id=>document.getElementById(id),body=document.body,canvas=$('world'),photo=$('still'),status=$('status'),pick=$('gallery'),keys=new Set()
let views=[],idx=0,active=false,engine=null,drag,dirty=true,prevTime=0,shift=0,scene,cam,renderer,sun,water,sky,T
const base='./arch/',imageSrc=(v,sm=false)=>base+'images/'+v.key+(sm?'-sm':'')+'.webp'
const gallery=$('shots'),titles={0:'中心花园与图书馆',8:'天井与笃行楼',12:'秋实广场与翠微公园',16:'铭德苑'}
function select(i,write=true){
 idx=(i+views.length)%views.length
 const v=views[idx];$('name').textContent=v.name;$('count').textContent=String(idx+1).padStart(2,'0')+'　/　22'
 if(write)history.replaceState(null,'','#'+v.key)
 photo.src=imageSrc(v);photo.alt=v.name+' · 高清渲染'
 gallery.querySelectorAll('button').forEach((b,j)=>b.classList.toggle('active',idx===j))
 if(engine)reset()
}
function reset(){
 const v=views[idx];cam.position.fromArray(v.pos);cam.rotation.order='YXZ';cam.lookAt(cam.position.clone().add(new T.Vector3().fromArray(v.dir)))
 cam.fov=v.fov;shift=v.shift;size()
 const {x,z}=cam.position;sun.position.set(x-62,72,z+37);sun.target.position.set(x,0,z);sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;dirty=true
}
function mode(live){
 active=live;photo.hidden=live;body.classList.toggle('live',live);$('kind').textContent=live?'自由视角':'高清渲染';$('mode').textContent=live?'看高清渲染':'进入三维';dirty=true;keys.clear()
}
function size(){
 if(!renderer)return
 renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(2600000/(innerWidth*innerHeight)),1.7));renderer.setSize(innerWidth,innerHeight,false)
 cam.aspect=innerWidth/innerHeight;cam.fov=views[idx].fov*Math.min(1.65,Math.max(1,1.45/cam.aspect));cam.updateProjectionMatrix();cam.projectionMatrix.elements[9]=shift*32/9;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();dirty=true
}
function controls(){
 $('prev').onclick=()=>select(idx-1);$('next').onclick=()=>select(idx+1);$('home').onclick=reset
 $('pick').onclick=()=>{pick.showModal();gallery.querySelector('.active')?.scrollIntoView({block:'center'})}
 $('help').onclick=()=>$('tips').showModal()
 document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close').onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()}})
 $('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}
 $('reveal').onclick=()=>body.classList.remove('clean')
 $('mode').onclick=()=>mode(!active)
 addEventListener('resize',size);addEventListener('blur',()=>{keys.clear();drag=null})
 addEventListener('hashchange',()=>{const i=views.findIndex(v=>v.key===location.hash.slice(1));if(i>=0)select(i,false)})
 addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return
 if(e.code==='KeyH'&&!e.repeat)body.classList.toggle('clean')
 if(e.code==='Escape')body.classList.remove('clean')
 if(e.code==='ArrowLeft')select(idx-1)
 if(e.code==='ArrowRight')select(idx+1)
 if(e.code==='KeyR'&&active)reset()
 if(active)keys.add(e.code)
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 document.querySelectorAll('#pad button').forEach(el=>{
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);keys.add(el.dataset.key)}
 el.onlostpointercapture=el.onpointercancel=el.onpointerup=()=>keys.delete(el.dataset.key)
 })
 canvas.onpointerdown=e=>{if(!active)return;canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
 canvas.onpointermove=e=>{if(!drag||!active)return
 cam.rotation.y-=(e.clientX-drag[0])*.0032;cam.rotation.x=Math.max(-1.54,Math.min(1.54,cam.rotation.x-(e.clientY-drag[1])*.0032));drag=[e.clientX,e.clientY];dirty=true}
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>drag=null
 canvas.onwheel=e=>{if(active){cam.translateZ(Math.sign(e.deltaY)*.8);dirty=true}}
}
function animate(t){
 requestAnimationFrame(animate)
 const dt=Math.min(.087,(t-prevTime)/1000);prevTime=t
 if(!active||document.hidden||document.querySelector('dialog[open]'))return
 const down=k=>+keys.has('Key'+k)
 if(keys.size){
 let speed=dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?11:3.6)
 cam.translateX((down('D')-down('A'))*speed);cam.translateZ((down('S')-down('W'))*speed);cam.position.y+=(down('E')-down('Q'))*speed
 cam.position.y=Math.max(-1.12,Math.min(180,cam.position.y));dirty=true
 }
 let pond=cam.position.x**2+cam.position.z**2<44**2&&cam.position.y>.265
 if(water){water.visible=pond;water.material.uniforms.time.value=t*.001}
 if(!dirty&&(!pond||t-(animate.last||0)<75))return
 sky.position.copy(cam.position);renderer.render(scene,cam);dirty=false;animate.last=t
}
function pattern(key){
 const can=document.createElement('canvas');can.width=can.height=512
 const ctx=can.getContext('2d');ctx.fillStyle='#aaa6a0';ctx.fillRect(0,0,512,512)
 const n=key==='乳白方砖'?10:key==='公寓墙砖'?8:3,h=512/n,w=key==='公寓墙砖'?128:h,b=n>=8?1.3:1
 for(let y=0;y<511;y+=h)for(let x=0;x<511;x+=w){let c=Math.round(238+Math.random()*16);ctx.fillStyle='rgb('+c+','+c+','+c+')';ctx.fillRect(x+b,y+b,w-b*2,h-b*2)}
 const tex=new T.CanvasTexture(can);tex.wrapT=tex.wrapS=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
}
async function build(){
 const [mod,reflect,meta,r]=await Promise.all([import('three'),import('../three/Reflector.js'),fetch(base+'campus.json').then(r=>r.json()),fetch(base+'campus.bin')])
 T=mod;if(!r.ok)throw Error('model '+r.status)
 const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap
 scene=new T.Scene();scene.background=new T.Color(0xb6d3ef);scene.fog=new T.FogExp2(0xc2d4dc,.0068)
 cam=new T.PerspectiveCamera(51,1,.048,630)
 let tex=new T.TextureLoader()
 const load=async k=>{let t=await tex.loadAsync(base+k);t.colorSpace=T.SRGBColorSpace;return t}
 const [cloud,leaf0,leaf1,seal]=await Promise.all(['sky.webp','tree0.webp','tree1.webp','seal.jpg'].map(load))
 cloud.mapping=T.EquirectangularReflectionMapping
 sky=new T.Mesh(new T.SphereGeometry(410,50,28),new T.MeshBasicMaterial({side:T.BackSide,map:cloud,fog:false,depthWrite:false}));sky.material.map=cloud.clone();sky.material.map.mapping=T.UVMapping;sky.material.map.needsUpdate=true;scene.add(sky)
 sun=new T.DirectionalLight(0xffdfac,2.55);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:.1,far:235});sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00017;sun.shadow.normalBias=.027;scene.add(sun,sun.target,new T.HemisphereLight(0xd9ecff,0xe7c59d,1.72))
 const lut=Array.from({length:256},(_,v)=>Math.round(255*T.ColorManagement.toWorkingColorSpace(new T.Color(v/255,v/255,v/255),T.SRGBColorSpace).r))
 let offset=0
 for(const [zone,cat,n,lo,span] of meta.chunks){
 const v=new Float32Array(n*9),col=new Uint8Array(n*9),a=new DataView(bytes,offset,n*18),b=new Uint8Array(bytes,offset+n*18,n*3)
 offset+=21*n
 for(let j=0;j<n*9;j++){
 let k=j%3
 v[j]=a.getUint16(j*2,true)/65535*span[k]+lo[k]
 col[j]=lut[b[3*Math.floor(j/9)+k]]
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(v,3));g.setAttribute('color',new T.BufferAttribute(col,3,true));g.computeVertexNormals()
 if(cat==='water'){
 g.translate(0,-.263,0);g.rotateX(Math.PI/2)
 const shader=reflect.Reflector.ReflectorShader
 const cfg={...shader,uniforms:{...shader.uniforms,time:{value:0}},fragmentShader:shader.fragmentShader.replace('uniform vec3 color;','uniform vec3 color; uniform float time;').replace('vec4 base = texture2DProj( tDiffuse, vUv );','vec2 u=vUv.xy/vUv.w;u+=vec2(.0018*sin(u.y*310.+time)+.001*sin(u.x*152.+time*1.2),.0014*cos(u.x*260.+time));vec4 base=texture2D(tDiffuse,u);').replace('blendOverlay( base.rgb, color )','mix(base.rgb,vec3(.08,.41,.44),.33)')}
 water=new reflect.Reflector(g,{textureWidth:856,textureHeight:480,multisample:0,clipBias:.003,shader:cfg});water.rotation.x=-Math.PI/2;water.position.y=.263;scene.add(water);continue
 }
 const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 if(['乳白方砖','公寓墙砖','烧面地砖','大厅抛光砖','校徽'].includes(cat)){
 const uv=new Float32Array(n*6);const normal=g.getAttribute('normal').array
 for(let j=0;j<n*3;j++){
 let i=j*3,x=v[i],y=v[i+1],z=v[i+2]
 if(cat==='校徽'){uv[2*j]=Math.abs(normal[i])>.5?.5+(z-lo[2]-span[2]/2)/span[2]:(x-lo[0])/span[0];uv[2*j+1]=(y-lo[1])/span[1]}
 else if(Math.abs(normal[i+1])>.75){uv[2*j]=x/2.1;uv[2*j+1]=z/2.1}
 else {uv[2*j]=x*normal[i+2]-z*normal[i];uv[2*j+1]=y}
 }
 g.setAttribute('uv',new T.BufferAttribute(uv,2));m.map=cat==='校徽'?seal:pattern(cat)
 }
 if(cat==='lights'){m.emissive.set(0xffeac5);m.emissiveIntensity=.65}
 if(cat==='glass'||cat==='透明条帘'){m.transparent=true;m.depthWrite=false;m.opacity=cat==='glass'?.34:.52;m.envMap=cloud;m.reflectivity=.56;m.color.set(0x7bbcdf)}
 let material=m
 if(cat==='vermillion'||cat==='gold'){material=new T.MeshPhongMaterial({color:cat==='gold'?0xfac261:0xcf2518,shininess:67,specular:0xc09774,envMap:cloud,combine:T.MixOperation,reflectivity:.105,side:T.DoubleSide})}
 const ob=new T.Mesh(g,material);ob.name=zone+' '+cat;ob.castShadow=!m.transparent&&cat!=='lights'&&zone!==16;ob.receiveShadow=!m.transparent;scene.add(ob)
 }
 if(offset!==bytes.byteLength)throw Error('geometry size')
 plants(meta.plants,[leaf0,leaf1])
 engine=true;reset();renderer.render(scene,cam);mode(true);status.hidden=true;$('mode').disabled=false;requestAnimationFrame(animate)
}
function plants(list,tex){
 let seed=557;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const dummy=new T.Object3D()
 for(let k=0;k<2;k++){
 const trees=list.filter(p=>p[0]===0)
 const mat=new T.MeshBasicMaterial({map:tex[k],alphaTest:.41,side:T.DoubleSide,color:0xfbfbe1})
 const m=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,trees.length)
 trees.forEach(([,x,y,z,w,a,h],j)=>{dummy.position.set(x,y+h*.488,z);dummy.scale.setScalar(h*1.21);dummy.rotation.set(0,a+k*1.571,0);dummy.updateMatrix();m.setMatrixAt(j,dummy.matrix);m.setColorAt(j,new T.Color().setScalar(.83+rand()*.29))})
 m.castShadow=true;scene.add(m)
 }
 for(let k of [1,2,3]){
 let P=[],C=[]
 for(let j=0;j<(k===2?480:330);j++){
 let a=rand()*6.283,c=Math.cos(a),s=Math.sin(a),r=rand()*1.49
 let x=.62*c*Math.sin(r),y=.56*Math.cos(r)-rand()*.081,z=.62*s*Math.sin(r)
 let w=.028+rand()*.044,h=.045+rand()*.101
 if(k===2){x=rand()-.5;y=0;z=rand()-.5;w=.008;h=.045+rand()*.101}
 P.push(x-w*s,y,z+w*c,x+w*s,y,z-w*c,x+w*c,y+h,z+w*s)
 let col=new T.Color().setHSL(.202+rand()*.046,.36+rand()*.23,.21+.18*rand(),T.SRGBColorSpace)
 for(let t=0;t<3;t++)C.push(col.r,col.g,col.b)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.computeVertexNormals()
 const shrubs=list.filter(p=>p[0]===k)
 const m=new T.InstancedMesh(g,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),shrubs.length)
 shrubs.forEach(([,x,y,z,w,a,h],j)=>{dummy.position.set(x,y,z);dummy.scale.setScalar(k===3?h*1.32:w);dummy.rotation.set(0,a,0);dummy.updateMatrix();m.setMatrixAt(j,dummy.matrix)})
 m.receiveShadow=true;scene.add(m)
 }
}
async function init(){
 views=await fetch(base+'views.json').then(r=>r.json())
 for(const [i,v] of views.entries()){
  if(titles[i]){const h=document.createElement('h3');h.textContent=titles[i];gallery.append(h)}
  const el=document.createElement('button');el.innerHTML='<img loading="lazy" src="'+imageSrc(v,true)+'" alt=""><span>'+String(i+1).padStart(2,'0')+'</span>'+v.name
  el.onclick=()=>{select(i);pick.close()};gallery.append(el)
 }
 controls();select(Math.max(0,views.findIndex(v=>v.key===location.hash.slice(1))),false)
 await build()
}
init().catch(e=>{console.error(e);mode(false);$('mode').textContent='高清渲染';status.textContent='三维加载失败，当前可浏览高清图。请使用最新版 Chrome 或 Edge。';setTimeout(()=>status.hidden=true,7000)})


