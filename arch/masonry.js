// Scene-space material library for the inspection camera and the playable campus.
export async function loadBuildings(T,renderer,{game=false}={}){
 const dir='./arch/',loader=new T.TextureLoader(),load=async n=>{const t=await loader.loadAsync(dir+n);t.colorSpace=T.SRGBColorSpace;return t}
 const [meta,response,sky,badge]=await Promise.all([fetch(dir+'campus.json?r=3').then(r=>r.json()),fetch(dir+'campus.bin?r=3'),load('sky.webp'),load('seal.jpg')])
 if(!response.ok||meta.format!==2)throw Error('建筑数据未更新，请刷新页面')
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 sky.mapping=T.EquirectangularReflectionMapping
 const pm=new T.PMREMGenerator(renderer),env=pm.fromEquirectangular(sky).texture
 pm.dispose()
 const group=new T.Group(),materials=[],opaque=[],panels=[],maps=new Map()
 const U={nightLight:{value:0},rainFilm:{value:0},snowDepth:{value:0},lightTime:{value:0},blueHour:{value:0}}
 let seed=37191
 function rand(){return (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296}
 const tiles={'乳白方砖':[10,10,1.02,1.02,1.5],'公寓墙砖':[6,11,.9,.902,1.48],'烧面地砖':[3,5,2.37,2.45,1.05],'大厅抛光砖':[3,3,2.4,2.4,.8]}
 function grain(k){
  if(maps.has(k))return maps.get(k)
  const dim=512,c=document.createElement('canvas');c.width=c.height=dim
  const ct=c.getContext('2d'),img=ct.createImageData(dim,dim)
  const [a,b,,,gap]=tiles[k]||[1,1,0,0,0],values=Array.from({length:a*b},()=>.97+rand()*.056)
  for(let j=0;j<dim;j++)for(let i=0;i<dim;i++){
   let x=i*a/dim,y=j*b/dim,f=Math.min(Math.abs(x-Math.round(x))/a,Math.abs(y-Math.round(y))/b)*dim
   const wood=k==='wood',v=wood?215+17*Math.sin(137*x+5*Math.sin(6.283*y+Math.sin(62.83*x)))+rand()*16:((tiles[k]?242:227)+(rand()-.5)*(tiles[k]?13:37))*values[Math.floor(y)*a+Math.floor(x)]
   const h=(4*(j*dim+i)),g=gap&&f<gap?v*(.51+.45*f/gap):v
   img.data.set([g,g,g,255],h)
  }
  ct.putImageData(img,0,0)
  const tex=new T.CanvasTexture(c);tex.wrapT=tex.wrapS=T.RepeatWrapping;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());maps.set(k,tex);return tex
 }
 function makeMat(k,z){
  const glass=['glass','entry','透明条帘'].includes(k),inside=[4,5,6,14].includes(z),metal=k==='metal',gold=k==='gold',paint=k==='vermillion',sign=k==='校徽',glow=k==='lights'
  const ground=['granite','烧面地砖','水泥','沥青','清水混凝土','塑胶','grass','limestone'].includes(k)
  const textured=tiles[k]||ground||['wood','乳胶漆','parapet','fired clay','景石'].includes(k)
  const key=glass?'glass':gold?'gold':paint?'red':glow?'lamp':metal?'metal':inside?'room':ground?'path':'wall'
  const m=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:!sign&&!gold&&!paint,roughness:glass?.085:metal?.33:gold?.266:paint?.23:k==='大厅抛光砖'?.255:ground?.77:.64,metalness:glass?.46:metal?.55:gold?.74:paint?.25:.018,
   color:gold?0xffc969:paint?0xd32318:glass?0x8fb4c7:0xffffff,envMap:env,envMapIntensity:.36})
  if(textured){m.map=grain(tiles[k]||k==='wood'?k:'stone');m.bumpMap=m.map;m.bumpScale=tiles[k]?.0024:.0018}
  if(sign)m.map=badge
  if(glass){m.transparent=true;m.depthWrite=false;m.opacity=k==='entry'?.17:k==='glass'?.68:.45;m.forceSinglePass=true}
  if(glow)m.emissive.set(0xffebcd)
  const room=inside?1:0,win=k==='glass'&&![14,5,6].includes(z)
  m.customProgramCacheKey=()=>key+'-'+room+'-'+win+'-'+ground
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,U)
   s.vertexShader='attribute float occ; varying float ambientAccess; varying vec3 siteP,siteN;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   siteP=(modelMatrix*vec4(position,1.)).xyz;
   siteN=normalize(mat3(modelMatrix)*normal);ambientAccess=occ;`)
   s.fragmentShader='uniform float nightLight,rainFilm,snowDepth,lightTime,blueHour; varying float ambientAccess;varying vec3 siteP,siteN;\n'+s.fragmentShader
   s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float yFacing=max(0.,siteN.y);
    vec3 site=siteP-vec3(${game?'126.':'0.'},0.,0.);
    float sheltered=0.;
    if((abs(site.x-1.)<10.2&&abs(site.z+36.)<6.4&&site.y<7.8)||
       (abs(site.x-1.)<4.15&&abs(site.z+76.9)<1.93&&site.y<4.4)||
       (site.x> -8.1&&site.x<3.6&&site.z< -78.51&&site.z> -90.9&&site.y<3.25)||
       (site.x>22.&&site.x<42.&&site.z> -29.&&site.z<12.&&site.y<4.15&&length(site.xz)>26.))sheltered=1.;
    yFacing*=1.-sheltered;
    float aperture=smoothstep(.40,.99,ambientAccess);
    float surfaceWet=rainFilm*(.25+.75*aperture)*yFacing;
    ${ground?`
    vec2 cells=site.xz*1.8;
    vec2 drip=fract(cells)-.5;
    float clock=fract(dot(sin(floor(cells)*vec2(1.48,1.23)),vec2(19.117,28.456))+lightTime*1.26);
    float ripple=smoothstep(0.,.13,clock)*(1.-smoothstep(.58,.94,clock))*(1.-smoothstep(.004,.036,abs(length(drip)-clock*.46)));
    float puddle=.54+.23*sin(site.x*1.53+cos(site.z*1.23))+.15*sin(dot(site.xz,vec2(.89,1.88)))+.07*sin(site.x*5.+site.z*4.81);
    surfaceWet*=.28+.72*smoothstep(.2,.78,puddle);
    diffuseColor.rgb+=ripple*surfaceWet*.084;`:''}
    ${!glass&&!room&&!sign&&!glow?`
     float drift=.72+.14*sin(siteP.x*3.+siteP.z*1.9)+.12*cos(siteP.z*4.4-siteP.x*.45);
     diffuseColor.rgb*=1.-surfaceWet*.28;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.934,.96),snowDepth*smoothstep(.35,.81,yFacing)*smoothstep(.12,.77,drift)*(.48+.52*aperture));`:''}
   `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   ${ground?'roughnessFactor=mix(roughnessFactor,.125,surfaceWet*.89);':''}
   `).replace('#include <opaque_fragment>',`
    float access=clamp(ambientAccess,.28,1.);
    outgoingLight*=(.32+.68*access);
    ${k==='vermillion'?'outgoingLight+=nightLight*vec3(.29,.015,.003);':''}
    ${win?`
     vec3 nR=reflect(normalize(siteP-cameraPosition),normalize(siteN));
     float hazeF=smoothstep(-.35,.22,nR.y);
     float vertical=smoothstep(.64,.87,1.-abs(siteN.y));
     outgoingLight=mix(outgoingLight,vec3(.023,.046,.062)+vec3(.12,.194,.238)*hazeF,.47*vertical*(1.-nightLight));
    `:''}
    ${room&&!glass?`
      float ceilingGlow=.7+.3*max(0.,-siteN.y);
      if(site.z< -78.48&&site.z> -89.55&&site.y<3.6){
        vec2 floorUV=site.xz-vec2(1.,-78.5);
        float spill=exp(-.38*length(floorUV*vec2(1.1,.62)))+.84*exp(-.43*length((floorUV+vec2(2.73,11.))*vec2(1.2,.76)))+exp(-.46*length((floorUV+vec2(6.71,10.25))*vec2(1.1,.88)));
        outgoingLight+=diffuseColor.rgb*spill*vec3(.45,.389,.274)*(1.-nightLight)*(.86-.5*rainFilm);
        float floorSky=smoothstep(.0,.14,site.y-.48);
        vec2 df=abs(floorUV-vec2(-.125,-4.34))-vec2(1.02,.412);
        float contact=1.-smoothstep(.0,.43,length(max(df,vec2(0.))));
        outgoingLight*=1.-.29*contact*(1.-floorSky);
      }
      outgoingLight+=diffuseColor.rgb*vec3(1.,.869,.739)*ceilingGlow*access*(.26+.42*nightLight);`:''}
    ${win?`
     vec2 cell=floor(vec2((siteP.x+siteP.z)*.31,(siteP.y-.35)/3.13));
     float litWindow=fract(sin(dot(cell,vec2(41.63,73.21)))*3742.5);
     float glow=nightLight*smoothstep(.45,.58,litWindow)*smoothstep(.8,1.2,siteP.y)*(1.-abs(siteN.y));
     outgoingLight+=glow*mix(vec3(1.25,.556,.209),vec3(.82,.762,.529),litWindow);
     diffuseColor.a=mix(diffuseColor.a,.91,glow);`:''}
    ${glass?`outgoingLight+=vec3(.048,.088,.131)*(1.-nightLight)*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);`:''}
    #include <opaque_fragment>
   `)
  }
  materials.push([m,glass?1.45:gold||metal||paint?.97:inside?.24:.32,glow])
  return m
 }
 const lut=Array.from({length:256},(_,i)=>new T.Color(i/255,i/255,i/255).convertSRGBToLinear().r)
 let offset=0,waterGeometry
 for(const [zone,k,n,lo,span] of meta.chunks){
  const start=offset;offset+=24*n
  if(game&&(zone>15||zone===8||zone===1&&k!=='vermillion'))continue
  const v=new Float32Array(n*9),col=new Uint8Array(n*9),a=new Uint16Array(bytes,start,9*n),b=new Uint8Array(bytes,start+n*18,n*3),ao=new Uint8Array(bytes,start+n*21,n*3)
  for(let j=0;j<n*9;j++){let axis=j%3;v[j]=a[j]/65535*span[axis]+lo[axis];col[j]=Math.round(255*lut[b[3*Math.floor(j/9)+axis]])}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(v,3));g.setAttribute('color',new T.BufferAttribute(col,3,true));g.setAttribute('occ',new T.BufferAttribute(ao,1,true));g.computeVertexNormals()
  if(k==='water'){waterGeometry=g;continue}
  const m=makeMat(k,zone)
  if(m.map){
   const uv=new Float32Array(n*6),norm=g.attributes.normal.array,[,,sx,sy]=tiles[k]||[1,1,1.33,1.33]
   for(let j=0;j<n*3;j++){
    const i=j*3,x=v[i],y=v[i+1],z=v[i+2]
    if(k==='校徽'){uv[2*j]=Math.abs(norm[i])>.5?(z-lo[2])/span[2]:(x-lo[0])/span[0];uv[2*j+1]=(y-lo[1])/span[1]}
    else if(Math.abs(norm[i+1])>.7){uv[2*j]=x/sx;uv[2*j+1]=z/sy}
    else{uv[2*j]=(x*norm[i+2]-z*norm[i])/sx;uv[2*j+1]=y/sy}
   }
   g.setAttribute('uv',new T.BufferAttribute(uv,2))
  }
  const mesh=new T.Mesh(g,m);mesh.name=zone+' '+k;mesh.userData.zone=zone
  mesh.castShadow=!m.transparent&&k!=='lights'&&zone!==16
  mesh.receiveShadow=!m.transparent;mesh.layers.enable(1)
  group.add(mesh);if(!m.transparent)opaque.push(mesh);else panels.push(mesh)
 }
 if(offset!==bytes.byteLength)throw Error('模型不完整')
 if(game){
  const p=[],cols=[]
  for(const [kind,x,y,z,w,a,h] of meta.plants){
   if(kind!==3||!(z< -78&&z> -90&&x>-10&&x<10||x>22&&x<42&&z<17&&z> -24))continue
   for(let i=0;i<196;i++){
    const ang=i*2.39996,dx=Math.cos(ang),dz=Math.sin(ang),stem=h*(.13+.67*rand()),b=h*(.071+.31*rand()),r=h*(.038+.048*rand())
    const mx=x+dx*b,my=y+stem,mz=z+dz*b
    p.push(x,y+stem*.34,z,mx-dz*r,my,mz+dx*r,mx+dx*h*.19,my+h*.044,mz+dz*h*.19,x,y+stem*.34,z,mx+dx*h*.19,my+h*.044,mz+dz*h*.19,mx+dz*r,my,mz-dx*r)
    const c=new T.Color().setHSL(.21+rand()*.08,.53,.19+rand()*.21,T.SRGBColorSpace)
    for(let j=0;j<6;j++)cols.push(c.r,c.g,c.b)
   }
  }
  const leafG=new T.BufferGeometry()
  leafG.setAttribute('position',new T.Float32BufferAttribute(p,3));leafG.setAttribute('color',new T.Float32BufferAttribute(cols,3));leafG.computeVertexNormals()
  const leaves=new T.Mesh(leafG,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  leaves.receiveShadow=true;group.add(leaves)
 }
 if(game)group.position.x=126
 function update(night,wet,snow,time,dusk=0){
  if(U.nightLight.value!==night||U.blueHour.value!==dusk||!update.ready){
   for(const [m,strength,lamp] of materials){
    m.envMapIntensity=strength*(1-.88*night-.38*dusk)
    if(lamp)m.emissiveIntensity=.83+1.34*night
   }
   update.ready=true
  }
  U.nightLight.value=night;U.rainFilm.value=wet;U.snowDepth.value=snow;U.lightTime.value=time;U.blueHour.value=dusk
 }
 update(0,0,0,0)
 return {group,meta,sky,waterGeometry,update}
}
