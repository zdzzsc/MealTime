const $=s=>document.querySelector(s),main=$('main'),nav=$('nav'),modal=$('aside')
const raw=window.Device?Device.load():localStorage.menu
let db=upgrade(raw?JSON.parse(raw):fresh()),key=date(),page=0,tag=-1,filter=-1,selected=key,draft,timer,spinTimer
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const dish=id=>db.dishes.find(d=>d.id===id),today=()=>db.history[key]
function info(msg){clearTimeout(timer);$('output').textContent=msg;$('output').hidden=false;timer=setTimeout(()=>$('output').hidden=true,2400)}
function save(){
 try{
 if(window.Device)for(let d of db.dishes){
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
function closeBox(){if(restoring){restoring=false;if(window.Device)Device.discard()}clearTimeout(spinTimer);modal.hidden=true;modal.innerHTML=''}
function box(html){modal.innerHTML='<section>'+html+'</section>';modal.hidden=false;modal.scrollTop=0}
modal.onclick=e=>{if(e.target===modal)closeBox()}
function ask(message,fn){
 box(`<h3>${esc(message)}</h3><div class="row"><button onclick="closeBox()">取消</button><button class="danger" id="yes">确认</button></div>`)
 $('#yes').onclick=()=>{let pending=restoring;restoring=false;closeBox();fn();if(pending&&window.Device)Device.discard()}
}
function back(){if(!modal.hidden)closeBox();else if(page===4)go(originPage);else if(page)go(0);else return false;return true}
function tick(){
 if(date()===key)return
 selected=key=date();onlyFav=false;tag=-1;closeBox();fill(db,key,-1,-1,true);save()
 if(page!==4)render()
}
function go(n){closeBox();page=n;render();window.scrollTo(0,0)}
const icons=['M3 11L12 3L21 11V21H15V14H9V21H3Z','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21','M3 5H21V21H3ZM7 3V8M17 3V8M3 11H21M8 16H12','M7 8a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M3 22q0 -8 9 -8t9 8']
icons[5]='M3 3V21H22M8 17V11M13 17V5M18 17V8'
function render(){
 nav.hidden=page===4;nav.style.display=page===4?'none':'flex'
 nav.innerHTML=[0,1,2,5,3].map(i=>`<button class="${page===i?'active':''}" onclick="go(${i})"><svg viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${["首页","菜谱库","日历","我的","","统计"][i]}</button>`).join('')
 ;[home,library,calendar,settings,editor,statistics][page]()
}
function photo(d){
 if(!d||d.pic===null)return '🍲'
 if(typeof d.pic==='string')return `<img loading="lazy" src="${d.pic.startsWith("data:")?d.pic:"https://photos.local/"+d.pic}">`
 let i=d.pic
 return `<img class="tile" src="food.png" style="left:${151-101*(i%3)}%;top:50%;margin-top:${101-101*Math.floor(i/3)}%">`
}
const chip=(s,fn,on=false)=>`<button class="chip ${on?'on':''}" onclick="${fn}">${s}</button>`
function home(){
 main.innerHTML=`<header><div><h1>今日食光 <span style="color:#74904b">❧</span></h1><p>${new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}</p></div><div class="toast">• ◡ •</div></header>
 <div class="row" style="margin-bottom:13px">${chip('☷ '+(onlyFav?'♥ 只看收藏':esc(db.labels[tag]||'临时偏好')),'prefs()',tag>=0||onlyFav)}${chip('🎡 抽奖转盘','wheel(0)')}</div>
 ${today().map((r,i)=>`<div class="card"><div class="photo" onclick="${r&&dish(r.id)?'edit('+r.id+')':'edit(0,'+i+')'}">${photo(dish(r?.id))}${dish(r?.id)?`<button class="heart" onclick="event.stopPropagation();favorite(${r.id})">${dish(r.id).fav?"♥":"♡"}</button>`:""}<span class="badge">${['☀️','🌤️','🌙'][i]} ${meals[i]}</span></div>
 <div class="bar"><b>${esc(r?.name||'暂无菜品')}</b>${r?`<button onclick="toggle(${i},'ate')" class="${r.ate?'active':''}">${r.ate?'✓ 吃过':'打卡'}</button><button onclick="toggle(${i},'lock')">${r.lock?'解锁':'锁定'}</button><button onclick="change(${i})" ${r.lock||r.ate?'disabled':''}>↻ 换一道</button>`:chip('＋ 添加','edit(0,'+i+')')}</div></div>`).join('')}
 <button class="primary" onclick="change(-1)">⤨　全部换一换</button>`
}
function toggle(i,k){let r=today()[i];r[k]=!r[k];save();home()}
function change(i){
 const n=fill(db,key,tag,i,false,onlyFav);save();home()
 if(!n)info('没有其他匹配菜品，请检查偏好和锁定状态')
 else if(i<0)info('已更换 '+n+' 餐')
}
function prefs(){
 box(`<h2>临时偏好</h2><p>仅用于换菜和转盘，零点自动清除。没有匹配时保留原菜。</p><div class="wrap">${['不限',...db.labels].map((s,i)=>chip(esc(s),'tag='+(i-1)+';go(0)',tag===i-1)).join('')}</div>${chip("♥ 只看收藏","onlyFav=!onlyFav;prefs()",onlyFav)} ${chip("完成","go(0)",true)}`)
}
function library(){
 main.innerHTML=`<header><h1>菜谱库 ❧</h1>${chip('＋ 添加','edit(0)',true)}</header><input type="search" placeholder="搜索菜名或备注" oninput="catalog()"><div class="wrap">${['全部',...meals,'♡ 收藏'].map((s,i)=>chip(s,'filter='+(i-1)+';library()',filter===i-1)).join('')}</div><div class="grid"></div>`
 catalog()
}
function catalog(){
 const q=$('input').value.trim()
 $('.grid').innerHTML=db.dishes.filter(d=>(filter===-1||(filter===3?d.fav:d.slots.includes(filter)))&&(d.name+d.note).includes(q)).sort((a,b)=>Number(b.fav)-Number(a.fav)).map(d=>`<div class="card" onclick="edit(${d.id})"><div class="photo">${photo(d)}<button class="heart" onclick="event.stopPropagation();favorite(${d.id})">${d.fav?'♥':'♡'}</button></div><div class="name">${esc(d.name)}</div></div>`).join('')||'<p>暂无匹配菜品</p>'
}
function favorite(id){let d=dish(id);d.fav=!d.fav;save();page===0?home():catalog()}
function edit(id,i=filter){
 originPage=page;draft=id?JSON.parse(JSON.stringify(dish(id))):{id:Date.now(),name:'',pic:null,slots:i>=0&&i<3?[i]:[],tags:[],note:'',fav:false}
 go(4)
}
function editor(){
 main.innerHTML=`<header><button onclick="go(originPage)">← 返回</button><h2>${dish(draft.id)?'编辑':'添加'}菜品</h2><button class="danger" onclick="removeDish()">${dish(draft.id)?'删除':''}</button></header>
 <div class="photo" style="height:210px;border-radius:18px" onclick="$('#file').click()">${photo(draft)}<span class="badge">📷 选择图片</span></div><input hidden id="file" type="file" accept="image/*" onchange="picture(this.files[0])">
 ${dish(draft.id)?detail(draft.id):""}<label>菜品名称</label><input maxlength="36" value="${esc(draft.name)}" oninput="draft.name=this.value" placeholder="例如 番茄炒蛋">
 <label>适用餐次（可多选）</label><div class="wrap">${meals.map((s,i)=>chip(s,"mark('slots',"+i+",this)",draft.slots.includes(i))).join('')}</div>
 <label>偏好标签</label><div class="wrap">${db.labels.map((s,i)=>chip(esc(s),"mark('tags',"+i+",this)",draft.tags.includes(i))).join('')}${chip('＋ 标签','labelBox()')}</div>
 <label>备注</label><textarea maxlength="2000" oninput="draft.note=this.value">${esc(draft.note)}</textarea><button class="primary" id="submit" onclick="submitDish()">保存菜品</button>`
}
function mark(k,i,el){let a=draft[k];if(a.includes(i))a.splice(a.indexOf(i),1);else a.push(i);el.classList.toggle('on')}
async function picture(file){
 if(!file)return
 const obj=draft,url=URL.createObjectURL(file),btn=$('#submit');btn.disabled=true
 try{
 let img=new Image();img.src=url;await img.decode()
 let c=document.createElement('canvas'),ratio=Math.min(1,850/Math.max(img.width,img.height))
 c.width=Math.max(1,img.width*ratio);c.height=Math.max(1,img.height*ratio)
 c.getContext('2d').drawImage(img,0,0,c.width,c.height)
 obj.pic=c.toDataURL('image/jpeg',.78)
 if(page===4&&draft===obj)editor()
 }catch(e){info('图片无法读取，请更换图片')}finally{btn.disabled=false;URL.revokeObjectURL(url)}
}
function updateMenu(){
 today().forEach((r,i)=>{
 if(!r||r.ate)return
 const d=dish(r.id)
 if(!d?.slots.includes(i))today()[i]=null
 else r.name=d.name
 })
 fill(db,key,-1,-1,true)
 if(save()){filter=-1;go(page===4?originPage:1)}
}
function submitDish(){
 draft.name=draft.name.trim()
 if(!draft.name||!draft.slots.length)return info('请填写菜名并选择餐次')
 if(db.dishes.some(d=>d.name===draft.name&&d.id!==draft.id))return info('已有同名菜品')
 db.dishes=db.dishes.filter(d=>d.id!==draft.id);db.dishes.unshift(draft);updateMenu()
}
function removeDish(){ask('删除这道菜？历史记录将保留。',()=>{db.dishes=db.dishes.filter(d=>d.id!==draft.id);updateMenu()})}
function calendar(){
 let d=new Date(selected+'T12:00:00'),y=d.getFullYear(),m=d.getMonth()
 let cells='<span></span>'.repeat(new Date(y,m,1).getDay())
 for(let n=1;n<=new Date(y,m+1,0).getDate();n++){
 let k=date(new Date(y,m,n))
 cells+=`<button class="${selected===k?'on':k===key?'active':''}" onclick="selected='${k}';calendar()">${n}<span class="dots">${meals.map((_,i)=>'<i class="'+(db.history[k]?.[i]?.ate?'hit':'')+'"></i>').join('')}</span></button>`
 }
 main.innerHTML=`<header><h1>饮食日历</h1>${chip('今天','selected=key;calendar()')}</header><section>
 <div class="row"><button onclick="month(-1)">‹ 上月</button><b>${y} 年 ${m+1} 月</b><button onclick="month(1)">下月 ›</button></div>
 <div class="cal">${[...'日一二三四五六'].map(s=>'<small>'+s+'</small>').join('')}${cells}</div><p class="muted">从左到右为早餐、午餐、晚餐，彩色表示已打卡</p></section>
 <section><h3>${selected}</h3>${db.history[selected]?.map((r,i)=>`<div class="row" style="padding:13px 0"><small>${meals[i]}</small><b>${esc(r?.name||'—')}</b>${r?chip(r.ate?'✓ 已吃':'未打卡','checkMeal('+i+')',r.ate):''}</div>`).join('')||'<p>这一天还没有记录</p>'}</section>`
}
function month(n){let d=new Date(selected+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+n);selected=date(d);calendar()}
function checkMeal(i){let r=db.history[selected][i];r.ate=!r.ate;save();calendar()}
function settings(){
 main.innerHTML=`<header><h1>我的食光</h1><div class="toast">• ◡ •</div></header>
 ${controls()}<section><h3>智能防重复</h3><p>尽量避开当天其他餐和近期菜单。菜品不足时，从最早的一天开始放宽。</p><div class="wrap">${[0,3,5,7].map(n=>chip(n?n+' 天':'仅当天','db.days='+n+';save();settings()',db.days===n)).join('')}</div></section>
 <section><h3>备份与恢复</h3><p>${db.dishes.length} 道菜 · ${Object.keys(db.history).length} 天记录</p><p>ZIP 包含照片、菜谱、日历与设置。请妥善保存，卸载前先备份。</p>
 <button class="primary" onclick="Device.backup(false)">导出 ZIP 备份</button><button style="width:100%" onclick="Device.backup(true)">从 ZIP 恢复</button></section>
 <section><button onclick="about()">关于今日食光　›</button><br><button class="danger" onclick="clearSample()">清除未修改的示例菜品</button></section>`
}
function clearSample(){ask('移除未修改的示例菜品？',()=>{
 const samples=fresh().dishes
 db.dishes=db.dishes.filter(d=>!samples.some(s=>JSON.stringify(s)===JSON.stringify(d)));updateMenu()
})}
function restore(raw){
 try{
 let data=JSON.parse(raw)
 if(!valid(data))throw Error()
 restoring=true;ask('用备份中的 '+data.dishes.length+' 道菜和全部记录覆盖本机数据？',()=>{
 db=data;fill(db,key,-1,-1,true)
 if(save()){onlyFav=false;tag=filter=-1;go(0);info('恢复成功')}
 })
 }catch(e){if(window.Device)Device.discard();info('备份内容无效，未修改本机数据')}
}
function wheel(i,avoid=false){
 clearTimeout(spinTimer)
 let pool=avoid?options(db,key,i,tag,onlyFav):db.dishes.filter(d=>d.slots.includes(i)&&(!onlyFav||d.fav)&&(tag<0||d.tags.includes(tag)))
 for(let n=pool.length-1;n>0;n--){let j=Math.floor(Math.random()*(n+1));[pool[n],pool[j]]=[pool[j],pool[n]]}
 const all=pool;pool=all.slice(0,10)
 if(pool.length>1&&pool.length<5)pool=Array.from({length:pool.length*Math.ceil(6/pool.length)},(_,i)=>all[i%all.length])
 box(`<div class="row"><h2>今天吃什么</h2><button onclick="closeBox()">✕</button></div><div class="wrap">${meals.map((s,j)=>chip(s,'wheel('+j+','+avoid+')',i===j)).join('')}</div>
 <p>偏好 · ${esc(db.labels[tag]||'不限')+(onlyFav?' · 只看收藏':'')}　${all.length} 道候选 · 收藏 ×${db.weight}</p><div class="row">${chip("全部候选","wheel("+i+")",!avoid)}${chip("智能防重复","wheel("+i+",true)",avoid)}</div>
 ${pool.length?'<div class="pointer">▼</div><canvas width="640" height="640"></canvas><h3 class="center" id="result"></h3><button class="primary" id="spin">开始抽奖</button>':'<p>暂无匹配菜品，试试其他餐次或偏好。</p>'}`)
 if(!pool.length)return
 if(all.length===1){$("#result").textContent="只有一道匹配 · "+all[0].name}
 const canvas=$('canvas'),ctx=canvas.getContext('2d'),step=2*Math.PI/pool.length
 ctx.translate(320,320);ctx.rotate(-Math.PI/2-step/2)
 function draw(){ctx.save();pool.forEach((d,j)=>{
 ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,315,0,step);ctx.fillStyle=['#e6efc8','#ffdb99','#f9eddb','#bcd9b7'][j%4];ctx.fill()
 ctx.save();ctx.rotate(step/2);ctx.fillStyle='#344528';ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.fillText(d.name.slice(0,7),182,10,225);ctx.restore();ctx.rotate(step)
 })
 ctx.restore()
 ctx.save();ctx.beginPath();ctx.arc(0,0,310,0,Math.PI*2);ctx.lineWidth=9;ctx.strokeStyle='#567641';ctx.stroke()
 ctx.beginPath();ctx.arc(0,0,58,0,Math.PI*2);ctx.fillStyle='#fffaf0';ctx.fill();ctx.stroke()
 ctx.rotate(Math.PI/2+step/2);ctx.textAlign='center';ctx.fillStyle='#486739';ctx.font='bold 36px sans-serif';ctx.fillText(meals[i],0,12);ctx.restore()}
 draw();let angle=0
 $('#spin').onclick=()=>{
 const d=pick(all,db.weight)
 if(!pool.includes(d)){pool[Math.floor(Math.random()*pool.length)]=d;draw()}
 const hits=pool.map((v,j)=>v===d?j:-1).filter(j=>j>=0)
 const j=hits[Math.floor(Math.random()*hits.length)]
 angle=Math.ceil(angle/360)*360+1800-360*j/pool.length
 canvas.style.transform='rotate('+angle+'deg)'
 $('#spin').disabled=true;$('#result').textContent=''
 spinTimer=setTimeout(()=>{
 $('#spin').disabled=false;$('#spin').textContent='再抽一次'
 $('#result').textContent=d.name
 let r=today()[i]
 if(r?.ate||r?.lock)$('#result').append(' · 已打卡或锁定')
 else{
 const b=document.createElement('button');b.textContent='设为'+meals[i]
 b.onclick=()=>{assign(today(),i,d);save();go(0)}
 $('#result').append(b)
 }
 },3050)
 }
}
fill(db,key,-1,-1,true);save();render();setInterval(tick,1000)

