const views=['base','square','wide','small']
const cropNames=['统一裁剪','菜品库','首页大图','首页小图']
const initialCrop=()=>({x:.5,y:.5,z:1,turn:0,flip:false})
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
function validCrop(c){
 return !!c&&Object.getPrototypeOf(c)===Object.prototype&&Object.entries(c).every(([k,v])=>
  views.includes(k)&&v&&[v.x,v.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&
  Number.isFinite(v.z)&&v.z>=1&&v.z<=6&&[0,1,2,3].includes(v.turn)&&typeof v.flip==='boolean')
}
// Store the center in oriented image coordinates, independent of device width.
function geometry(w,h,iw,ih,f){
 const sideways=f.turn%2
 const scale=f.z*Math.max(w/(sideways?ih:iw),h/(sideways?iw:ih))
 const width=iw*scale,height=ih*scale
 const W=sideways?height:width,H=sideways?width:height
 const x=clamp(f.x,w/(2*W),1-w/(2*W)),y=clamp(f.y,h/(2*H),1-h/(2*H))
 return {width,height,W,H,x,y,left:w/2+(0.5-x)*W,top:h/2+(0.5-y)*H}
}
function paintCrop(img,f){
 const box=img.parentElement
 if(!img.naturalWidth||!box?.clientWidth||!box.clientHeight)return
 const g=geometry(box.clientWidth,box.clientHeight,img.naturalWidth,img.naturalHeight,f)
 Object.assign(img.style,{width:g.width+'px',height:g.height+'px',left:g.left+'px',top:g.top+'px',
  transform:`translate(-50%,-50%) scaleX(${f.flip?-1:1}) rotate(${90*f.turn}deg)`})
 return g
}
function frameFor(c,k){return c?.[k]||c?.base||initialCrop()}
function cropTag(src,f){
 return `<img draggable="false" loading="lazy" src="${src}" data-frame="${esc(JSON.stringify(f))}" onload="paintCrop(this,JSON.parse(this.dataset.frame))">`
}
function rotateFrame(f){
 const {x,y}=f
 f.x=1-y;f.y=x;f.turn=(f.turn+(f.flip?3:1))%4
}
if(typeof module!=='undefined')module.exports={geometry,initialCrop,validCrop,frameFor,rotateFrame}
if(typeof document!=='undefined'){
 document.addEventListener('contextmenu',e=>{
  if(!e.target.closest('input,textarea,[contenteditable=true]'))e.preventDefault()
 })
 window.addEventListener('resize',()=>document.querySelectorAll('img[data-frame]').forEach(img=>paintCrop(img,JSON.parse(img.dataset.frame))))
}
function newPicture(name){
 draft.pic=name;delete draft.crop;editor();openCrop(true)
}
function openCrop(fresh=false){
 document.querySelectorAll('.cropDialog:not([open])').forEach(old=>old.remove())
 const obj=draft,c=JSON.parse(JSON.stringify(obj.crop||{}))
 let active='base',last
 const points=new Map(),dlg=document.createElement('dialog')
 dlg.className='cropDialog'
 dlg.innerHTML=`<div class="row"><h2>调整裁剪</h2><button id="leaveCrop">${fresh?'跳过':'取消'}</button></div>
 <div class="cropTabs">${views.map((k,i)=>`<button data-view="${k}">${cropNames[i]}</button>`).join('')}</div>
 <div class="photo cropStage">${photo(obj,'original')}</div>
 <div class="row"><small>缩放</small><input type="range" min="1" max="6" step=".01" aria-label="缩放"><b id="factor"></b></div>
 <div class="row cropTools"><button id="turnPic">旋转 90°</button><button id="mirrorPic">水平镜像</button><button id="resetPic">重置</button></div>
 <div class="row"><small id="cropState"></small><button id="followCrop">恢复统一裁剪</button></div>
 <div class="cropPreviews">${views.slice(1).map((k,i)=>`<button data-view="${k}"><span class="photo">${photo(obj,'original')}</span>${cropNames[i+1]}</button>`).join('')}</div>
 <button class="primary" id="confirmCrop">完成裁剪</button>`
 document.body.append(dlg)
 const q=sel=>dlg.querySelector(sel),stage=q('.cropStage'),img=q('.cropStage img'),slider=q('input')
 dlg.querySelectorAll('img').forEach(el=>{el.loading='eager';el.draggable=false})
 const current=()=>frameFor(c,active)
 const mutable=()=>c[active]??={...current()}
 function draw(){
  const f=current()
  paintCrop(img,f)
  slider.value=f.z;q('#factor').textContent=f.z.toFixed(2)+'×'
  q('#followCrop').hidden=active==='base'||!c[active]
  q('#cropState').textContent=active==='base'?'拖动或双指缩放 · 同步未单独调整的位置':c[active]?'独立构图':'跟随统一裁剪'
  dlg.querySelectorAll('[data-view]').forEach(btn=>{
   const k=btn.dataset.view
   btn.setAttribute('aria-pressed',String(k===active))
   if(btn.querySelector('img'))paintCrop(btn.querySelector('img'),frameFor(c,k))
  })
 }
 function layout(){
  const w=main.clientWidth-56
  const ratios={base:1,square:1,wide:w/145,small:(w-10)/212}
  const ratio=ratios[active]
  stage.style.width='min(100%, '+window.innerHeight*.36*ratio+'px)'
  stage.style.aspectRatio=ratio
  dlg.querySelectorAll('.cropPreviews .photo').forEach(el=>el.style.aspectRatio=ratios[el.parentElement.dataset.view])
  draw()
 }
 dlg.querySelectorAll('[data-view]').forEach(btn=>btn.onclick=()=>{active=btn.dataset.view;layout()})
 function update(fn){
  const f=mutable();fn(f)
  const g=paintCrop(img,f)
  if(g){f.x=g.x;f.y=g.y}
  draw()
 }
 slider.oninput=()=>update(f=>f.z=+slider.value)
 q('#turnPic').onclick=()=>update(rotateFrame)
 q('#mirrorPic').onclick=()=>update(f=>{f.flip=!f.flip;f.x=1-f.x})
 q('#resetPic').onclick=()=>{c[active]=initialCrop();draw()}
 q('#followCrop').onclick=()=>{delete c[active];draw()}
 q('#leaveCrop').onclick=()=>dlg.close()
 q('#confirmCrop').onclick=()=>{
  obj.crop=c;dlg.close()
  if(page===4&&draft===obj)editor()
 }
 function gesture(){
  const [a,b=a]=points.values()
  if(!a)return null
  const rect=stage.getBoundingClientRect()
  return {x:(a.x+b.x-rect.left-rect.right)/2,y:(a.y+b.y-rect.top-rect.bottom)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
 }
 stage.onpointerdown=e=>{
  if(points.size>=2)return
  stage.setPointerCapture(e.pointerId);points.set(e.pointerId,e);last=gesture()
 }
 stage.onpointermove=e=>{
  if(!points.has(e.pointerId))return
  points.set(e.pointerId,e)
  const next=gesture(),g=paintCrop(img,current())
  if(g&&last)update(f=>{
   const z=clamp(f.z*(last.d>1?next.d/last.d:1),1,6)
   f.x=g.x+(last.x-next.x*f.z/z)/g.W
   f.y=g.y+(last.y-next.y*f.z/z)/g.H
   f.z=z
  })
  last=next
 }
 stage.onpointercancel=stage.onpointerup=stage.onlostpointercapture=e=>{points.delete(e.pointerId);last=gesture()}
 dlg.onclose=()=>{window.removeEventListener('resize',layout);dlg.remove()}
 dlg.querySelectorAll('img').forEach(el=>el.onload=draw)
 img.onerror=()=>{dlg.close();info('无法加载原图，请重新选择')}
 window.addEventListener('resize',layout)
 dlg.showModal();layout()
}
