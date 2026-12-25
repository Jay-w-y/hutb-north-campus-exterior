import {loadBuildings} from './masonry.js?r=3'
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
 anchorSun();updateLink();dirty=true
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
 if(!dirty&&t-(animate.last||0)<(wet||snow?19:pond?72:187))return;weatherFrame(t)
 sky.position.copy(cam.position);renderer.render(scene,cam);dirty=false;animate.last=t
}
let campus,hemi,clock=0,weather=0,fall,flake,wet=0,snow=0,changeAt=0,automatic=false,lastLight=0
const suns=[[-68,45,40],[-75,20,13],[-40,55,32],[65,24,34]]
const hours=['午后','日落','夜晚','清晨'],fronts=['晴天','小雨','多云','薄雾','飘雪','大雨','大风','雷雨']
function updateLink(){
 const loc=views[idx].key
 $('walkGame').href='./play.html?v=north27&campus='+loc+'&period='+clock+'&weather='+weather
}
function refresh(){
 if(!campus)return
 const grey=[0,.76,.54,.65,.76,.96,.14,1][weather],night=clock===2
 const tint=(a,b)=>new T.Color(a).lerp(new T.Color(b),grey)
 const [tone,direct,amb,fog,ground,upper]=[
 [0xffdfb3,3.27,1.44,0xc8d7df,0xf5c69d,0xcfe2ff],
 [0xffb074,3.62,1.25,0xe4b497,0xffc19a,0xa3b1f5],
 [0x99b9ff,.43,.49,0x27365d,0x7686af,0x91abfb],
 [0xffd7b2,3.37,1.33,0xf0cabb,0xe4bca0,0xc8d6f7]][clock]
 scene.fog.density=[.0051,.011,.007,.032,.013,.017,.006,.02][weather]
 scene.fog.color.copy(tint(fog,night?0x23324a:weather===7?0x455169:0xacbecc))
 sun.color.copy(tint(tone,0xd5e5ff));sun.intensity=direct*(1-grey*.95)
 hemi.color.copy(tint(upper,night?0x687eb0:0xd6e1eb));hemi.groundColor.set(ground)
 hemi.intensity=amb*(weather===7?.58:weather===5?.85:1)
 const u=sky.material.uniforms
 u.fogTint.value.copy(scene.fog.color);u.grey.value=grey;u.period.value=clock;u.dir.value.fromArray(suns[clock]).normalize()
 u.sunset.value.set(tone)
 wet=weather===1?.49:weather===5||weather===7?1:0;snow=weather===4?.88:0
 fall.visible=wet>0;flake.visible=snow>0;fall.material.uniforms.rate.value=weather===1?.31:1
 campus.update(night?1:clock?.23:0,wet,snow,0,clock===1||clock===3?.8:0)
 $('climateBtn').textContent=hours[clock]+' · '+fronts[weather]
 for(const [id,n] of [['period',clock],['weather',weather]])Array.from($(id).children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===n)))
 updateLink();anchorSun();dirty=true
}
function anchorSun(){
 const {x,y,z}=cam.position;sun.target.position.set(x,Math.max(0,y-8),z);sun.position.fromArray(suns[clock]).add(sun.target.position);sun.target.updateMatrixWorld()
 renderer.shadowMap.needsUpdate=true
}
function atmosphere(){
 sky=new T.Mesh(new T.SphereGeometry(465,42,26),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{photoSky:{value:campus.sky},seconds:{value:0},grey:{value:0},period:{value:0},dir:{value:new T.Vector3()},sunset:{value:new T.Color()},fogTint:{value:new T.Color()}},
 vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D photoSky; uniform vec3 dir,sunset,fogTint; uniform float grey,period,seconds;varying vec3 ray;
 void main(){
 vec3 d=normalize(ray);float h=max(d.y,0.),s=max(dot(d,dir),0.);
 vec2 uv=vec2(fract(atan(d.z,d.x)*.15915494+.5+seconds*.00023),asin(d.y)*.31830989+.5);
 vec3 cloud=texture2D(photoSky,uv).rgb;
 float mass=dot(cloud,vec3(.24,.65,.11));
 vec3 base=cloud;
 if(period==2.)base=cloud*vec3(.018,.038,.122);
 else if(period>0.){
 vec3 grad=mix(period>2.?vec3(1.,.684,.52):vec3(.99,.492,.235),vec3(.125,.179,.35),smoothstep(.0,.77,h));
 base=grad*(.59+mass*.84)+vec3(.38,.12,.027)*pow(s,5.);
 }
 base=mix(base,fogTint*(.42+.83*mass),grey);
 base=mix(fogTint,base,smoothstep(.0,.19,h));
 base+=sunset*(.32*pow(s,8.)+.79*pow(s,105.)+5.*smoothstep(.9997,1.,s))*(1.-grey)*(period==2.?.046:1.);
 gl_FragColor=vec4(base,1.);
 #include <colorspace_fragment>
 }`}))
 sky.frustumCulled=false;scene.add(sky)
 function precipitation(isSnow){
  const geo=new T.BufferGeometry(),a=[]
  for(let i=0;i<(isSnow?2600:5200);i++)a.push(Math.random(),Math.random(),Math.random())
  geo.setAttribute('position',new T.Float32BufferAttribute(a,3))
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{sec:{value:0},rate:{value:1},light:{value:1}},vertexShader:`
  uniform float sec,rate;varying float fade;
  void main(){vec3 p=position;float t=sec;
  p.y=fract(p.y-t*${isSnow?'.053':'.83'});p.x=fract(p.x+t*.034+ ${isSnow?'.032*sin(t+position.z*86.)':'0.'});
  vec3 q=(p-.5)*vec3(30.,18.,30.)+cameraPosition;
  bool indoors=(q.x> -11.6&&q.x<37.6&&q.z< -78.48&&q.z> -89.55&&q.y<19.)||
  (abs(q.x-1.)<4.&&q.z< -74.52&&q.z> -78.5&&q.y<5.)||
  (abs(q.x-1.)<10.2&&abs(q.z+36.)<6.4&&q.y<14.)||
  (q.x>20.&&q.z<13.&&q.z> -31.&&length(q.xz)>28.&&length(q.xz)<42.1&&q.y<17.)||
  (q.x< -8.&&q.x> -56.&&q.z> -42.&&q.z< -21.&&q.y<18.);
  vec4 v=viewMatrix*vec4(q,1.);fade=indoors?0.:step(position.x,rate)*smoothstep(.55,2.1,-v.z)*(1.-smoothstep(11.,16.,-v.z));
  gl_Position=projectionMatrix*v;gl_PointSize=clamp(${isSnow?'18.':'104.'}/max(.7,-v.z),2.,${isSnow?'8.':'42.'});}`,
  fragmentShader:`varying float fade;uniform float light;
  void main(){vec2 p=gl_PointCoord-.5;${isSnow?'':'p.x=(p.x+.146*p.y)*12.;'}
  gl_FragColor=vec4(vec3(.86,.932,1.)*light,fade*(1.-smoothstep(.07,.52,length(p)))*${isSnow?'.92':'.52'});}`})
  const ob=new T.Points(geo,mat);ob.frustumCulled=false;scene.add(ob);return ob
 }
 fall=precipitation(false);flake=precipitation(true)
 $('climateBtn').onclick=()=>$('climate').showModal()
 for(const [id,choices] of [['period',hours],['weather',fronts]])choices.forEach((label,i)=>{
  const b=document.createElement('button');b.textContent=label;b.onclick=()=>{if(id==='period')clock=i;else weather=i;refresh();$('climate').close()};$(id).append(b)
 })
 $('auto').onchange=e=>{automatic=e.target.checked;changeAt=performance.now()+48000}
 refresh()
}
function weatherFrame(t){
 if(automatic&&t>changeAt){clock=(clock+1)%4;weather=(weather+1+Math.floor(Math.random()*7))%8;changeAt=t+48000;refresh()}
 if(Math.hypot(cam.position.x-sun.target.position.x,cam.position.z-sun.target.position.z)>15)anchorSun()
 sky.material.uniforms.seconds.value=t*.001
 for(const fx of [fall,flake])if(fx.visible){fx.material.uniforms.sec.value=t*.001;fx.material.uniforms.light.value=clock===2?.62:1}
 if(weather===7&&!matchMedia('(prefers-reduced-motion: reduce)').matches)hemi.intensity=(clock===2?.32:.84)+Math.max(0,1-t%9127/203)*2.8
}


async function build(){
 const [mod,reflect]=await Promise.all([import('three'),import('../three/Reflector.js')]);T=mod
 renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap
 scene=new T.Scene();scene.fog=new T.FogExp2(0xc2d4dc,.0068)
 cam=new T.PerspectiveCamera(51,1,.048,630)
 const tex=new T.TextureLoader()
 const [bundle,leaf0,leaf1]=await Promise.all([loadBuildings(T,renderer),...['tree0.webp','tree1.webp'].map(n=>tex.loadAsync(base+n))])
 campus=bundle;scene.add(campus.group)
 leaf0.colorSpace=leaf1.colorSpace=T.SRGBColorSpace
 const g=campus.waterGeometry
 g.translate(0,-.263,0);g.rotateX(Math.PI/2)
 const shader=reflect.Reflector.ReflectorShader
 const cfg={...shader,uniforms:{...shader.uniforms,time:{value:0}},fragmentShader:shader.fragmentShader.replace('uniform vec3 color;','uniform vec3 color; uniform float time;').replace('vec4 base = texture2DProj( tDiffuse, vUv );','vec2 u=vUv.xy/vUv.w;u+=vec2(.0018*sin(u.y*310.+time)+.001*sin(u.x*152.+time*1.2),.0014*cos(u.x*260.+time));vec4 base=texture2D(tDiffuse,u);').replace('blendOverlay( base.rgb, color )','mix(base.rgb,vec3(.08,.41,.44),.33)')}
 water=new reflect.Reflector(g,{textureWidth:856,textureHeight:480,multisample:0,clipBias:.003,shader:cfg});water.rotation.x=-Math.PI/2;water.position.y=.263;scene.add(water)
 sun=new T.DirectionalLight(0xffdfac,2.55);sun.castShadow=true
 sun.shadow.mapSize.setScalar(innerWidth<750?1536:3072)
 Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:1,far:210});sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00009;sun.shadow.normalBias=.022;sun.shadow.radius=2
 hemi=new T.HemisphereLight(0xd9ecff,0xe7c59d,1.72);scene.add(sun,sun.target,hemi)
 plants(campus.meta.plants,[leaf0,leaf1]);atmosphere()
 engine=true;reset();renderer.render(scene,cam);mode(true);status.hidden=true;$('mode').disabled=false;requestAnimationFrame(animate)
}
function plants(list,tex){
 let seed=557;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const dummy=new T.Object3D()
 for(let k=0;k<2;k++){
 const trees=list.filter(p=>p[0]===0)
 const mat=new T.MeshLambertMaterial({map:tex[k],alphaTest:.41,side:T.DoubleSide,color:0xe1dfcf})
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
 views=await fetch(base+'views.json?r=3').then(r=>r.json())
 for(const [i,v] of views.entries()){
  if(titles[i]){const h=document.createElement('h3');h.textContent=titles[i];gallery.append(h)}
  const el=document.createElement('button');el.innerHTML='<img loading="lazy" src="'+imageSrc(v,true)+'" alt=""><span>'+String(i+1).padStart(2,'0')+'</span>'+v.name
  el.onclick=()=>{select(i);pick.close()};gallery.append(el)
 }
 controls();select(Math.max(0,views.findIndex(v=>v.key===location.hash.slice(1))),false)
 await build()
}
init().catch(e=>{console.error(e);mode(false);$('mode').textContent='高清渲染';status.textContent='三维加载失败，当前可浏览高清图。请使用最新版 Chrome 或 Edge。';setTimeout(()=>status.hidden=true,7000)})
