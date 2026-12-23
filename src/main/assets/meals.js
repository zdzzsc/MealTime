let undo=null,preferences=[-1,-1,-1],pendingPhoto='',drawTimer
const pref=i=>({tag:preferences[i]>=0?preferences[i]:tag,fav:onlyFav})
const count=m=>m.filter(r=>r.ate).length
const done=m=>m.some(r=>r.done)
const disabled=b=>b?'disabled':''
const chips=(items,fn,active)=>items.map((s,i)=>chip(esc(s),fn+'('+i+')',active===i)).join('')
function setMode(n){db.mode=n;save();home()}
function home(){
 main.innerHTML=`<header><div><h1>今日食光 ❧</h1><p>${new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})}</p></div><div class="toast">• ◡ •</div></header>
 <div class="switch">${chips(['随机推荐','自定义'],'setMode',db.mode)}</div>
 <div class="row tools">${chip(onlyFav?'♥ 只看收藏':'临时偏好','prefs()',tag>=0||onlyFav||preferences.some(t=>t>=0))}${chip('搭配方案','planBox(0)')}${chip('⚄ 抽一张','drawBox()',true)}</div>
 ${undo?'<button onclick="undoMenu()">↶ 撤销上次换菜</button>':''}
 ${today().map((m,i)=>`<section class="meal">
 <div class="row"><h3>${['☀','☼','☾'][i]} ${meals[i]} <small>${count(m)}/${m.length}</small></h3>
 <button onclick="groups(${i})">组合</button>
 <button onclick="reroll(${i})" ${disabled(done(m))}>↻ 换一组</button></div>
 <div class="plates ${m.length===1?'single':m.length>4?'strip':''}">${m.map((r,j)=>plate(r,i,j)).join('')}</div>
 ${!m.length?`<button class="empty" onclick="choose(${i})">＋ 选择${meals[i]}菜品</button>`:''}
 <div class="row actions">${done(m)?'':`<button onclick="choose(${i})">＋ 添加</button><button onclick="randomOne(${i})">随机加菜</button>`}${mealChecks(m,i,false)}</div>
 </section>`).join('')}
 ${db.mode?'':'<button class="primary" onclick="reroll(-1)">全部换一换</button>'}`
}
function plate(r,i,j){
 const d=dish(r.id),frozen=r.ate||r.lock||done(today()[i])
 return `<article><div class="photo" onclick="${d?'edit('+r.id+')':''}">${photo(d)}
 ${d?`<button class="heart" onclick="event.stopPropagation();favorite(${r.id})">${d.fav?'♥':'♡'}</button>`:''}</div>
 <div class="row"><b>${esc(r.name)}</b><button class="${r.ate?'active':''}" onclick="checkItem(${i},${j},false)">${r.ate?'✓ 已吃':'打卡'}</button></div>
 <div class="row mini"><button onclick="lockItem(${i},${j})">${r.lock?'解锁':'锁定'}</button>
 <button ${disabled(frozen)} onclick="${db.mode?'choose':'randomOne'}(${i},${j})">换菜</button>
 <button aria-label="移除" ${disabled(frozen)} onclick="removeItem(${i},${j})">×</button></div></article>`
}
function mealChecks(m,i,cal){
 if(!m.length)return ''
 return `<button class="chip" onclick="mealAction(${i},${cal},false)">${count(m)===m.length?'取消全选':'全部打卡'}</button>
 ${count(m)?`<button class="chip on" onclick="mealAction(${i},${cal},true)">${done(m)?'已完成 ✓':'完成本餐'}</button>`:''}`
}
function mealAction(i,cal,finish){
 let m=db.history[cal?selected:key][i],all=count(m)===m.length,closed=done(m)
 m.forEach(r=>{if(!finish)r.ate=!all;r.done=finish&&!closed})
 undo=null;save();render()
}
function checkItem(i,j,cal){
 const m=db.history[cal?selected:key][i]
 m[j].ate=!m[j].ate;m.forEach(r=>r.done=false)
 undo=null;save();render()
}
function lockItem(i,j){let r=today()[i][j];r.lock=!r.lock;undo=null;save();home()}
function mutate(fn){
 const before=JSON.stringify(today())
 fn()
 if(before!==JSON.stringify(today()))undo=before
 closeBox();save();render()
}
function removeItem(i,j){mutate(()=>today()[i].splice(j,1))}
function undoMenu(){db.history[key]=JSON.parse(undo);undo=null;save();home()}
function reroll(which){
 let missed=0
 mutate(()=>today().forEach((m,i)=>{
  if(which!==-1&&which!==i)return
  const plan=db.plans[i].slice()
  while(plan.length<m.length)plan.push('')
  missed+=roll(db,key,i,pref(i),plan)
 }))
 if(missed)info('有 '+missed+' 个位置缺少匹配菜品，已尽量保留原菜')
}
function randomOne(i,j=-1){
 const m=today()[i],cat=m[j]?.slot||''
 const d=pick(options(db,key,i,{...pref(i),cat}),db.weight)
 if(!d)return info('没有其他匹配菜品，试试更改偏好或手动添加')
 mutate(()=>m.splice(j<0?m.length:j,1,item(d,true,cat)))
}
function choose(i,j=-1){
 let chosen=new Set()
 box(`<div class="row"><h2>选择${meals[i]}</h2><button onclick="edit(0,${i})">新建菜品</button></div>
 <input id="query" placeholder="搜索菜名"><div id="list"></div><button class="primary" id="apply">确定添加</button>`)
 const candidates=db.dishes.filter(d=>d.slots.includes(i)&&!today()[i].some(r=>r.id===d.id)).sort((a,b)=>b.fav-a.fav)
 const show=()=>{
 $('#list').innerHTML=candidates.filter(d=>d.name.includes($('#query').value)).map(d=>`<button class="pickrow ${chosen.has(d.id)?'active':''}" data-id="${d.id}"><span class="photo">${photo(d)}</span>${esc(d.name)} ${d.fav?'♥':''} ${chosen.has(d.id)?'✓':''}</button>`).join('')||'<p>暂无其他匹配菜品，可先新建。</p>'
 }
 $('#list').onclick=e=>{
  const id=Number(e.target.closest('button')?.dataset.id);if(!id)return
  if(j>=0)chosen.clear()
  if(chosen.has(id))chosen.delete(id);else chosen.add(id)
  show()
 }
 $('#query').oninput=show;show()
 $('#apply').onclick=()=>{
  if(!chosen.size)return info('请先选菜')
  mutate(()=>today()[i].splice(j<0?today()[i].length:j,j<0?0:1,...[...chosen].map(id=>item(dish(id)))))
 }
}
function groups(i){
 box(`<h2>${meals[i]}常用组合</h2>${db.groups.map((g,n)=>g.i===i?`<div class="row"><button onclick="useGroup(${n})">${esc(g.name)}<p>${g.ids.map(id=>esc(dish(id)?.name||'已删除')).join(' · ')}</p></button><button onclick="db.groups.splice(${n},1);save();groups(${i})">删除</button></div>`:'').join('')}
 <input id="group" placeholder="例如 上班早餐" maxlength="32"><button class="primary" onclick="saveGroup(${i})">将当前餐保存为组合</button>`)
}
function saveGroup(i){
 const name=$('#group').value.trim(),ids=today()[i].map(r=>r.id).filter(dish)
 if(!name||!ids.length)return info('请填写组合名并先添加菜品')
 db.groups.push({name,i,ids});save();groups(i)
}
function useGroup(n){
 let {i,ids}=db.groups[n],m=today()[i]
 if(done(m))return info('请先取消完成本餐')
 let list=ids.map(dish).filter(d=>d?.slots.includes(i))
 if(!list.length)return info('组合菜品已失效')
 mutate(()=>{today()[i]=m.filter(r=>r.ate||r.lock);for(const d of list)if(!today()[i].some(r=>r.id===d.id))today()[i].push(item(d))})
}
function prefs(i=-1){
 box(`<h2>临时偏好</h2><div class="wrap">${['全局',...meals].map((s,n)=>chip(s,'prefs('+(n-1)+')',i===n-1)).join('')}</div>
 <p>餐次优先，凌晨清空。影响随机换菜和抽卡。</p><div class="wrap">${[i<0?'不限':'跟随全局',...db.labels].map((s,n)=>chip(esc(s),'setPref('+i+','+(n-1)+')',(i<0?tag:preferences[i])===n-1)).join('')}</div>
 ${chip('♥ 只看收藏','onlyFav=!onlyFav;prefs('+i+')',onlyFav)} ${chip('完成','go(0)',true)}`)
}
function setPref(i,n){if(i<0)tag=n;else preferences[i]=n;prefs(i)}
function planBox(i){
 box(`<h2>每日搭配</h2><div class="wrap">${chips(meals,'planBox',i)}</div><p>按分类设置数量，或只增加不限分类的道数。默认每餐一道。</p>
 ${['',...db.categories].map((c,j)=>`<div class="row"><b>${esc(c||'不限分类')}</b><div><button onclick="planStep(${i},${j},-1)">−</button> ${db.plans[i].filter(x=>x===c).length} <button onclick="planStep(${i},${j},1)">＋</button></div></div>`).join('')}
 <button onclick="closeBox()">仅保存方案</button><button class="on" onclick="applyPlan(${i})">应用到今天</button>`)
}
function planStep(i,j,n){
 const cat=['',...db.categories][j],p=db.plans[i],idx=p.indexOf(cat)
 if(n>0&&p.length<100)p.push(cat)
 else if(n<0&&idx>=0)p.splice(idx,1)
 save();planBox(i)
}
function applyPlan(i){if(done(today()[i]))return info('请先取消完成本餐');mutate(()=>{if(roll(db,key,i,pref(i)))info('部分分类没有可用菜品')})}

function drawBox(i=-1,avoid=true){
 clearTimeout(drawTimer)
 box(`<div class="row"><h2>今天吃什么？</h2><button onclick="closeBox()">关闭</button></div>
 <div class="wrap">${['全部',...meals].map((s,j)=>chip(s,'drawBox('+(j-1)+','+avoid+')',i===j-1)).join('')}</div>
 <div class="row">${chip('只看收藏','onlyFav=!onlyFav;drawBox('+i+','+avoid+')',onlyFav)}${chip('智能防重复','drawBox('+i+','+!avoid+')',avoid)}</div>
 <details><summary>指定候选或临时输入</summary><input id="temp" ${disabled(onlyFav)} placeholder="${onlyFav?'仅从收藏抽取':'自定义选项，用逗号分隔'}"><div id="choices"></div></details>
 <div id="drawcard" class="center">⚄</div><p id="poolSize"></p><button id="draw" class="primary">开始抽取</button><div id="take"></div>`)
 const base=options(db,key,i,{...pref(i),avoid:false,allowExisting:true})
 $('#choices').innerHTML=base.map(d=>`<label><input type="checkbox" value="${d.id}">${esc(d.name)}</label>`).join('')
 const pool=()=>{
  const ids=[...modal.querySelectorAll('input:checked')].map(e=>+e.value)
  const tmp=onlyFav?[]:$('#temp').value.split(/[,，、]/).map(t=>t.trim()).filter(Boolean).map(name=>({name,pic:null}))
  const pool=options(db,key,i,{...pref(i),avoid,allowExisting:true,exclude:ids.length?base.filter(d=>!ids.includes(d.id)).map(d=>d.id):[]})
  return [...(ids.length||!tmp.length?pool:[]),...tmp]
 }
 function update(){ $('#poolSize').textContent=pool().length+' 个候选 · '+(db.labels[pref(i).tag]||'不限标签') }
 $('aside details').oninput=update;update()
 $('#draw').onclick=()=>{
  const list=pool()
  if(!list.length)return info('没有符合条件的候选')
  const winner=pick(list,db.weight)
  $('#draw').disabled=true;$('#take').innerHTML='';$('aside details').open=false
  let n=0
  function step(){
   const d=n===16?winner:list[Math.floor(Math.random()*list.length)]
   $('#drawcard').innerHTML=`<div class="photo">${photo(d)}</div><h3>${esc(d.name)}</h3>`
   if(n++<16){drawTimer=setTimeout(step,50+n*n);return}
   $('#draw').disabled=false;$('#draw').textContent='再抽一次'
   $('#take').innerHTML=d.id?d.slots.filter(s=>i<0||i===s).map(s=>chip('加入'+meals[s],'takeCard('+s+','+d.id+')')).join(''):chip('就选这个','closeBox()')
  }
  step()
 }
}
function takeCard(i,id){
 if(done(today()[i])||today()[i].some(r=>r.id===id))return info('本餐已完成或已包含这道菜')
 mutate(()=>today()[i].push(item(dish(id),true)));go(0)
}
function categoryBox(i=-1){
 box(`<h3>菜品分类</h3><input maxlength="24" id="cat" placeholder="分类名称" value="${esc(db.categories[i]||'')}">
 ${chip('保存','saveCategory('+i+')',true)} ${i>=0?chip('删除','saveCategory('+i+',true)'):''}`)
}
function saveCategory(i,remove=false){
 const old=db.categories[i],name=remove?'':$('#cat').value.trim()
 if(!remove&&(!name||db.categories.includes(name)))return info('请填写不同的分类名')
 if(i<0)db.categories.push(name)
 else{
  if(remove)db.categories.splice(i,1);else db.categories[i]=name
  for(const d of db.dishes)if(d.cat===old)d.cat=name
  db.plans=db.plans.map(p=>p.map(c=>c===old?name:c))
  for(const m of today())for(const r of m){if(r.slot===old)r.slot=name;if(!r.ate&&r.cat===old)r.cat=name}
 }
 if(save()&&page===4)draft.cat=name
 closeBox();render()
}
function calendarMeals(){
 return db.history[selected]?.map((m,i)=>`<section><h3>${meals[i]}　${count(m)}/${m.length}</h3>
 ${m.map((r,j)=>`<div class="row"><b>${esc(r.name)}</b>${chip(r.ate?'✓ 已吃':'打卡','checkItem('+i+','+j+',true)',r.ate)}</div>`).join('')}
 <div class="row actions">${mealChecks(m,i,true)}</div></section>`).join('')||'<p>这一天还没有记录</p>'
}
function viewPhoto(){
 box(`<div class="row"><b>原图 · 双指缩放</b><button onclick="closeBox()">关闭</button></div><div class="zoom">${photo(draft)}</div>`)
}
function originalReady(name){
 if(page===4&&pendingPhoto===draft.id){draft.pic=name;editor()}else Device.cancelPhoto()
}
function about(){
 return `<section><h2>关于今日食光</h2><p>好好吃饭，好好生活。 · v1.2.0</p>
 <button class="row" onclick="Device.link(0)"><img class="avatar" src="avatar.png"><span>Chance Sun<br>@zdzzsc</span></button>
 <button onclick="Device.link(0)">GitHub 个人主页 ↗</button><button onclick="Device.link(2)">问题反馈 ↗</button>
 <button onclick="Device.link(1)">github.com/zdzzsc/MealTime ↗</button>
 ${window.Device?['自动检查更新','仅 Wi-Fi 下载'].map((s,i)=>`<label class="row">${s}<input type="checkbox" ${Device.setting(i)?'checked':''} onchange="Device.configure(${i},this.checked)"></label>`).join(''):''}
 <button class="primary" onclick="Device.check(true)">检查更新</button>
 <small>${window.Device&&Device.lastCheck()?'上次检查 '+new Date(Number(Device.lastCheck())).toLocaleString():'尚未检查'}</small>
 <p>饮食数据仅存于本机。更新检查仅访问 GitHub。</p><small>© 2026 Chance Sun</small></section>`
}
function storagePanel(){
 return `<section><h3>存储空间</h3>${['capacity','dataCap'].map((k,i)=>{
 const mb=window.Device?Device.size(i)/1048576:0
 return `<label>${i?'菜谱与日历':'原始图片'} · ${mb.toFixed(2)} MB</label>
 <progress value="${mb}" max="${db[k]||Math.max(1,mb)}"></progress>
 <div class="row"><input type="number" id="${k}" value="${db[k]}">MB<button style="flex:none" onclick="setCapacity('${k}')">保存</button></div>`
 }).join('')}<p>各默认 1024 MB，0 为不限额。照片原样保存，受手机剩余空间限制。</p>
 <button onclick="Device.clean()">清理临时缓存</button></section>`
}
function setCapacity(k){
 const n=Number($('#'+k).value)
 if(!$('#'+k).value||!Number.isInteger(n)||n<0||n>65536)return info('请输入 0 到 65536 的整数')
 db[k]=n;if(save())info('容量已更新');settings()
}