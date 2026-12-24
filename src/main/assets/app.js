const $=s=>document.querySelector(s),main=$('main'),nav=$('nav'),modal=$('aside')
const raw=window.Device?Device.load():localStorage.menu
let db=upgrade(raw?JSON.parse(raw):fresh()),key=date(),page=0,tag=-1,filter=-1,selected=key,draft,timer
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const dish=id=>db.dishes.find(d=>d.id===id),today=()=>db.history[key]
function info(msg){clearTimeout(timer);$('output').textContent=msg;$('output').hidden=false;timer=setTimeout(()=>$('output').hidden=true,2400)}
function save(){
 try{
 if(window.Device)for(let d of db.dishes.concat(db.trash)){
  if(typeof d.pic==='string'&&d.pic.startsWith('data:')){
   const name=Device.storePhoto(d.pic.split(',')[1])
   if(!name)throw Error()
   d.pic=name
  }
 }
 let data=JSON.stringify(db)
 if(window.Device){if(!Device.save(data))throw Error()}else localStorage.menu=data
 return true
 }catch(e){db=upgrade(JSON.parse((window.Device?Device.load():localStorage.menu)||"null")||fresh());if(window.Device)Device.discard();info('保存失败，请检查可用空间与容量上限');return false}
}
function closeBox(){cancelFix();if(restoring){restoring=false;if(window.Device)Device.discard()}clearTimeout(drawTimer);modal.hidden=true;modal.innerHTML=''}
function box(html){cancelFix();clearUndo();modal.innerHTML='<section>'+html+'</section>';modal.hidden=false;modal.scrollTop=0}
modal.onclick=e=>{if(e.target===modal)closeBox()}
function ask(message,fn,option=""){
 box(`<h3>${esc(message)}</h3>${option?`<label class="row">${esc(option)}<input id="skipPrompt" type="checkbox"></label>`:""}<div class="row"><button onclick="closeBox()">取消</button><button class="danger" id="yes">确认</button></div>`)
 $('#yes').onclick=()=>{const pending=restoring,skip=option&&$("#skipPrompt").checked;restoring=false;closeBox();fn(skip);if(pending&&window.Device)Device.discard()}
}
function back(){if($("dialog[open]"))$("dialog[open]").close();else if(!modal.hidden)closeBox();else if(page===4)go(originPage);else if(page)go(0);else return false;return true}
let lastPoll=Date.now()
function tick(){
 const clock=document.querySelector('#clock'); if(clock){const n=new Date();clock.textContent=n.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})+' '+n.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
 if(date()===key){if(window.Device&&document.visibilityState==="visible"&&Date.now()-lastPoll>3600000){lastPoll=Date.now();Device.check(false)}return}
 selected=key=date();preferences.fill(-1);clearUndo();onlyFav=false;tag=-1;closeBox();startDay(db,key);save()
 if(page!==4)render()
}
function go(n){batch=null;if(n!==0&&n!==2)clearUndo();if(page===4&&window.Device)Device.cancelPhoto();closeBox();page=n;render();window.scrollTo(0,0)}
const icons=['M3 11L12 3L21 11V21H15V14H9V21H3Z','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21','M3 5H21V21H3ZM7 3V8M17 3V8M3 11H21M8 16H12','M7 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M3 22q0 -8 9 -8t9 8']
icons[5]='M3 3V21H22M8 17V11M13 17V5M18 17V8'
function render(){
 nav.hidden=page===4;nav.style.display=page===4?'none':'flex'
 nav.innerHTML=[0,1,2,5,3].map(i=>`<button class="${page===i?'active':''}" onclick="go(${i})"><svg viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${["首页","菜谱库","日历","我的","","统计"][i]}</button>`).join('')
 ;[home,library,calendar,settings,editor,statistics][page]()
}
function photo(d,view='square'){
 if(!d||d.pic===null)return '🍲'
 if(typeof d.pic==='string'){
  const src=esc(d.pic.startsWith('data:')?d.pic:'https://photos.local/'+d.pic)
  if(view!=='original'&&d.crop)return cropTag(src,frameFor(d.crop,view))
  return `<img draggable="false" src="${src}">`
 }
 let i=d.pic
 return `<img class="tile" src="food.png" style="left:${151-101*(i%3)}%;top:50%;margin-top:${101-101*Math.floor(i/3)}%">`
}
const chip=(s,fn,on=false)=>`<button class="chip ${on?'on':''}" onclick="${fn}">${s}</button>`
function library(){
 main.innerHTML=`<header><h1>菜谱库 ❧</h1>${chip('＋ 添加','edit(0)',true)}</header>${libraryTools()}<input type="search" placeholder="搜索菜名或备注" oninput="catalog()"><div class="wrap">${['全部',...meals,'♡ 收藏'].map((s,i)=>chip(s,'filter='+(i-1)+';library()',filter===i-1)).join('')}</div><div class="grid"></div>`
 catalog()
}
function catalog(){
 const q=$('input').value.trim()
 const shown=db.dishes.filter(d=>(filter===-1||(filter===3?d.fav:d.slots.includes(filter)))&&(d.name+d.note).includes(q)).sort((a,b)=>Number(b.fav)-Number(a.fav))
 visibleIds=shown.map(d=>d.id)
 $('.grid').innerHTML=shown.map(d=>`<div class="card" onclick="${batch?'toggleBatch':'edit'}(${d.id})"><div class="photo">${photo(d)}${batch?`<span class="heart">${batch.has(d.id)?'☑':'☐'}</span>`:`<button class="heart"  onclick="event.stopPropagation();favorite(${d.id})">${d.fav?'♥':'♡'}</button>`}</div><div class="name">${d.homemade?'自制 · ':d.placeId?'堂食 · ':''}${esc(d.name)}</div></div>`).join('')||'<p>暂无匹配菜品</p>'
}
function favorite(id){let d=dish(id);d.fav=!d.fav;save();page===0?home():catalog()}
function edit(id,i=filter){
 originPage=page;draft=id?JSON.parse(JSON.stringify(dish(id))):{id:Date.now(),name:'',cat:'',pic:null,slots:i>=0&&i<3?[i]:[],tags:[],note:'',fav:false}
 Object.assign(draft,serving(draft))
 go(4)
}
function editor(){
 main.innerHTML=`<header><button onclick="go(originPage)">← 返回</button><h2>${dish(draft.id)?'编辑':'添加'}菜品</h2><button class="danger" onclick="removeDish()">${dish(draft.id)?'删除':''}</button></header>
 <div class="photo" style="height:210px;border-radius:18px" onclick="pendingPhoto=draft.id;window.Device?Device.selectOriginal():$('#file').click()">${photo(draft)}<span class="badge">📷 选择图片</span></div><input hidden id="file" type="file" accept="image/*" onchange="picture(this.files[0])">
 ${typeof draft.pic==="string"?chip("调整裁剪","openCrop()")+chip("查看原图","viewPhoto()"):""} ${dish(draft.id)?detail(draft.id):""}<label>菜品名称</label><input maxlength="36" value="${esc(draft.name)}" oninput="draft.name=this.value" placeholder="例如 番茄炒蛋">
 ${foodFields(draft)}
 <label>适用餐次（可多选）</label><div class="wrap">${meals.map((s,i)=>chip(s,"mark('slots',"+i+",this)",draft.slots.includes(i))).join('')}</div>
 <label>菜品分类</label><div class="wrap">${["",...db.categories].map((c,i)=>chip(esc(c||"未分类"),"draft.cat=['',...db.categories]["+i+"];editor()",draft.cat===c)).join("")}${chip("＋ 分类","categoryBox()")}</div><label>偏好标签</label><div class="wrap">${db.labels.map((s,i)=>chip(esc(s),"mark('tags',"+i+",this)",draft.tags.includes(i))).join('')}${chip('＋ 标签','labelBox()')}</div>
 ${placeEditor()}${recipeEditor()}${venueEditor()}
 <label>备注</label><textarea maxlength="2000" oninput="draft.note=this.value">${esc(draft.note)}</textarea><button class="primary" id="submit" onclick="submitDish()">保存菜品</button>`
}
function mark(k,i,el){let a=draft[k];if(a.includes(i))a.splice(a.indexOf(i),1);else a.push(i);el.classList.toggle('on')}
async function picture(file){
 if(!file)return
 const obj=draft,url=URL.createObjectURL(file),btn=$('#submit');btn.disabled=true
 try{
 let img=new Image();img.src=url;await img.decode()
 const reader=new FileReader();const name=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})
 if(page===4&&draft===obj)newPicture(name)
 }catch(e){info('图片无法读取，请更换图片')}finally{btn.disabled=false;URL.revokeObjectURL(url)}
}
function updateMenu(){
 clearUndo()
 refreshPlans()
 today().forEach((m,i)=>{
  today()[i]=m.filter(r=>{
   if(r.ate||done(m))return true
   const d=dish(r.id)
   if(!d?.slots.includes(i))return false
   r.food=serving(d);r.name=d.name;r.cat=d.cat;return true
  })
  if(!today()[i].length)roll(db,key,i,pref(i))
 })
 if(save()){filter=-1;go(page===4?originPage:1)}
}
function submitDish(){
 if(!validServing(draft))return info('请检查热量和份量，份量须大于 0，数值上限为 10000')
 if(!draft.homemade)draft.ingredients=[]
 if(!Array.isArray(draft.venues))draft.venues=[]
 if(draft.homemade&&draft.ingredients?.some(a=>!Number.isFinite(a.amount)||a.amount<=0||a.amount>1000000))return info('请填写有效的食材用量')
 draft.name=draft.name.trim()
 if(!draft.name||!draft.slots.length)return info('请填写菜名并选择餐次')
 if(db.dishes.some(d=>d.name===draft.name&&d.id!==draft.id))return info('已有同名菜品')
 db.dishes=db.dishes.filter(d=>d.id!==draft.id);db.dishes.unshift(draft);updateMenu()
}
function removeDish(){ask('移到回收站？未吃的菜单项会移除，历史打卡保留。',()=>trashDishes([draft.id]))}
function calendar(){
 let d=new Date(selected+'T12:00:00'),y=d.getFullYear(),m=d.getMonth()
 let cells='<span></span>'.repeat(new Date(y,m,1).getDay())
 for(let n=1;n<=new Date(y,m+1,0).getDate();n++){
 let k=date(new Date(y,m,n))
 cells+=`<button class="${selected===k?'on':k===key?'active':''}" onclick="selected='${k}';calendar()">${n}${dayTile(k)}</button>`
 }
 main.innerHTML=`<header><h1>饮食日历</h1>${chip('今天','selected=key;calendar()')}</header><section>
 <div class="row"><button onclick="month(-1)">‹ 上月</button><b>${y} 年 ${m+1} 月</b><button onclick="month(1)">下月 ›</button></div>
 <div class="cal">${[...'日一二三四五六'].map(s=>'<small>'+s+'</small>').join('')}${cells}</div><p class="muted">从左到右为早、午、晚。橙色为部分打卡，绿色为已完成。</p></section>
 ${calendarTools()}<h3>${selected}</h3>${wallPhotos()}${selected>key?futureMeals():calendarMeals()}`
}
function month(n){let d=new Date(selected+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+n);selected=date(d);calendar()}
function settings(){
 main.innerHTML=`<header><h1>我的食光</h1><div class="toast">• ◡ •</div></header>
 ${authorCard()}${smartSettings()}${goalPanel()}
 <section><h3>三餐搭配</h3><label class="row">完成餐次自动折叠<input type="checkbox" ${db.autoFold?"checked":""} onchange="changeAutoFold(this.checked)"></label><button onclick="groups(0)">管理套餐 ›</button><button onclick="planBox(0)">配置每日搭配 ›</button><label class="row">全部换一换前确认<input type="checkbox" ${db.rerollConfirm?'checked':''} onchange="db.rerollConfirm=this.checked;if(!save())settings()"></label></section>
 <section><h3>菜品分类</h3><div class="wrap">${db.categories.map((c,i)=>chip(esc(c),'categoryBox('+i+')')).join('')}${chip('＋ 分类','categoryBox()')}</div></section>${controls()}${storagePanel()}<section><h3>智能防重复</h3><p>尽量避开当天其他餐和近期菜单。菜品不足时，从最早的一天开始放宽。</p><div class="wrap">${[0,3,5,7].map(n=>chip(n?n+' 天':'仅当天','db.days='+n+';save();settings()',db.days===n)).join('')}</div></section>
 <section><h3>备份与恢复</h3><p>${db.dishes.length} 道菜 · ${Object.keys(db.history).length} 天记录</p><p>ZIP 包含照片、菜谱、日历与设置。请妥善保存，卸载前先备份。</p>
 <button class="primary" onclick="Device.backup(false)">导出 ZIP 备份</button><button style="width:100%" onclick="Device.backup(true)">从 ZIP 恢复</button></section>
 ${about()}`
 const list=$('.changes')
 list.style.height=list.offsetHeight+'px'
 list.classList.add('pending')
}
function clearSample(){ask('移除未修改的示例菜品？',()=>{
 const samples=upgrade(fresh()).dishes
 db.dishes=db.dishes.filter(d=>!samples.some(s=>JSON.stringify(s)===JSON.stringify(d)));updateMenu()
})}
function restore(raw){
 try{
 let data=JSON.parse(raw)
 if(!valid(data))throw Error()
 restoring=true;ask('此操作会覆盖现有菜谱、图片和全部打卡记录，无法撤销。确认用备份中的 '+data.dishes.length+' 道菜和全部记录覆盖本机数据？',()=>{
 db=data;startDay(db,key)
 if(save()){preferences.fill(-1);clearUndo();onlyFav=false;tag=filter=-1;go(0);info('恢复成功')}
 })
 }catch(e){if(window.Device)Device.discard();info('备份内容无效，未修改本机数据')}
}

startDay(db,key);save();render();setInterval(tick,1000);if(window.Device)Device.check(false)
let lastAction='',lastTime=0
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const action=b.getAttribute('onclick')||b.id
 if(!action||!/(checkItem|mealAction|lockItem|randomOne|reroll|submitDish|removeItem|removeDish|draw$|saveSet|apply$|backup|reopen|useGroup|takeCard|foldMeal|Device.check|yes$)/.test(action))return
 const now=performance.now()
 if(action===lastAction&&now-lastTime<450){e.preventDefault();e.stopImmediatePropagation();return}
 lastTime=now;lastAction=action
},true)
