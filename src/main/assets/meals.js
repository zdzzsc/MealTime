let undo=null,preferences=[-1,-1,-1],pendingPhoto='',drawTimer
const pref=i=>({tag:preferences[i]>=0?preferences[i]:tag,fav:onlyFav,source:i<0?db.sourceMode:(db.mealSource[i]||0),maxDistance:i<0?0:(db.mealDistance[i]||0),origin:currentFix()?.lon!=null?currentFix():null})
const count=m=>m.filter(r=>r.ate).length

const disabled=b=>b?'disabled':''
const chips=(items,fn,active)=>items.map((s,i)=>chip(esc(s),fn+'('+i+')',active===i)).join('')
function home(){
 main.innerHTML=`<header><div><h1>今日食光 ❧</h1><p><span id="clock"></span></p></div><div class="toast">• ◡ •</div></header>
 <div class="row tools">${chip(onlyFav?'♥ 只看收藏':'临时偏好','prefs()',tag>=0||onlyFav||preferences.some(t=>t>=0))}${chip('搭配方案','planBox(0)')}${chip('⚄ 抽一张','drawBox()',true)}</div>
 ${shopping(today(),key)}${usedShortage(today())}
 ${today().every(done)?`<section class="dayDone"><h2>今天三餐已完成</h2><p>3 餐 · 实际吃了 ${today().reduce((sum,m)=>sum+count(m),0)} 道菜</p><progress max="3" value="3"></progress></section>`:''}
 ${today().map(mealPanel).join('')}
 ${today().every(done)?'':'<button class="primary" onclick="reroll(-1)">全部换一换</button>'}`
}
function plate(r,i,j){
 const d=dish(r.id),v=r.placeId&&db.places.find(x=>x.id===r.placeId),frozen=r.ate||r.lock||done(today()[i])
 return `<article><div class="photo" onclick="${d?'edit('+r.id+')':''}">${photo(d,today()[i].length===1?'wide':'small')}
 ${d?`<button class="heart" onclick="event.stopPropagation();favorite(${r.id})">${d.fav?'♥':'♡'}</button>`:''}</div>
 <div class="row"><b>${esc(r.name)}</b><button class="${r.ate?'active':''}" onclick="checkItem(${i},${j},false)">${r.ate?'✓ 已吃':'打卡'}</button></div>
 ${v?`<button class="portion" onclick="openMap(${v.id})">堂食 · ${esc(v.name)}${v.point?' · '+distanceLabel(v):''} ↗</button>`:placeBadge(d)}${d?.homemade?chip("看菜谱","showRecipe("+d.id+")"):""}
 ${portionButton(r,i,j,false)}
 <div class="row mini"><button onclick="lockItem(${i},${j})">${r.lock?'解锁':'锁定'}</button>
 <button ${disabled(frozen)} onclick="randomOne(${i},${j})">换菜</button>
 <button aria-label="移除" ${disabled(frozen)} onclick="removeItem(${i},${j})">×</button></div></article>`
}
let undoTimer
const done=m=>complete(m)&&!m.some(r=>r.editing)
function folded(i){
 return (db.foldDate===key?db.folds?.[i]:null)??(db.autoFold&&done(today()[i]))
}
function setFold(i,closed){
 if(db.foldDate!==key){db.foldDate=key;db.folds=[null,null,null]}
 db.folds[i]=closed
}
function foldMeal(i){
 const el=$('#meal'+i),body=el.querySelector('.mealBody'),closing=!folded(i)
 setFold(i,closing)
 if(!save())return home()
 el.classList.toggle('collapsed',closing)
 el.querySelector('.mealTitle').setAttribute('aria-expanded',String(!closing))
 body.inert=closing
}
function mealPanel(m,i){
 const closed=folded(i),protectedMeal=done(m)
 return `<section class="meal ${closed?'collapsed':''}" id="meal${i}">
  <div class="mealHeader" onclick="if(!event.target.closest('.mealTools'))foldMeal(${i})"><button class="mealTitle" aria-expanded="${!closed}"><b>${['☀','☼','☾'][i]} ${meals[i]}</b>
 <small>${db.randomSets[i]?'🎁 套餐优先':''} ${protectedMeal?'✓ 已完成':count(m)?'进行中':''} ${count(m)}/${m.length}</small></button>
  ${protectedMeal?'':`<div class="mealTools"><button onclick="groups(${i})">套餐</button><button onclick="reroll(${i})">↻ 换一组</button></div>`}</div>
 <div class="mealBody" ${closed?'inert':''}><div>${mealEnergy(m,i,key)}
 ${protectedMeal?readOnlyMeal(m,i,false):`<div class="plates ${m.length===1?'single':''}">${m.map((r,j)=>plate(r,i,j)).join('')}</div>
 ${!m.length?`<button class="empty" onclick="choose(${i})">＋ 选择${meals[i]}菜品</button>`:''}
 <div class="row actions"><button onclick="choose(${i})">＋ 添加</button><button onclick="randomOne(${i})">随机加菜</button>${mealChecks(m,i,false)}</div>`}
 </div></div></section>`
}
function readOnlyMeal(m,i,cal){
 return m.map((r,j)=>`<div class="row readonly"><b>${esc(r.name)}</b><small>${r.ate?'✓ 已吃':'未吃'}</small></div>${r.ate?portionButton(r,i,j,cal):''}`).join('')+
 `<div class="row"><small>本餐已锁定</small>${chip('重新编辑','reopen('+i+','+cal+')')}</div>`
}
function reopen(i,cal){
 const day=cal?selected:key
 ask('重新编辑'+meals[i]+'？已打卡的菜会保留，可以逐项调整。',()=>{
  changeDay(day,()=>db.history[day][i].forEach(r=>{r.done=false;r.editing=true}),'已解锁'+meals[i])
 })
}
function mealChecks(m,i,cal){
 if(!m.length)return ''
 const all=count(m)===m.length
 return `<button class="chip" onclick="mealAction(${i},${cal},false)">${all?'取消全部打卡':'全部打卡'}</button>
 ${count(m)?`<button class="chip on" onclick="mealAction(${i},${cal},true)">${all?'保存并完成':'完成本餐'}</button>`:''}`
}
function mealAction(i,cal,finish){
 const day=cal?selected:key,m=db.history[day][i],all=count(m)===m.length
 if(done(m))return
 const apply=()=>changeDay(day,()=>m.forEach(r=>{
  if(!finish)setEaten(r,!all,dish(r.id))
  r.done=finish;r.editing=false
 }),finish?'已完成'+meals[i]:all?'已取消全部打卡':'已全部打卡')
 if(finish&&!all)ask('只记录已吃的 '+count(m)+' 道，剩余 '+(m.length-count(m))+' 道不计入统计。完成'+meals[i]+'？',apply)
 else if(!finish&&all)ask('取消这餐所有菜品的打卡？',apply)
 else apply()
}
function checkItem(i,j,cal){
 const day=cal?selected:key,m=db.history[day][i]
 if(done(m))return
 changeDay(day,()=>{
  setEaten(m[j],!m[j].ate,dish(m[j].id))
  m.forEach(r=>{r.done=false;r.editing=false})
 },m[j].ate?'已取消打卡':'已打卡')
}
function lockItem(i,j){let r=today()[i][j];r.lock=!r.lock;clearUndo();save();home()}
function clearUndo(){
 clearInterval(undoTimer);undo=null
 $('#undoBar')?.remove()
}
function changeDay(day,fn,message,swap=false){
 const before=JSON.stringify(db.history[day]),was=db.history[day].map(done),folds=today().map((_,i)=>folded(i))
 const stockBefore=JSON.stringify(db.stock),skipsBefore=JSON.stringify(db.skips||null)
 fn()
 const missing=day===key?applyStock(db,day,JSON.parse(before)):[]
 closeBox()
 if(before===JSON.stringify(db.history[day]))return info('没有可更换的菜品')
 clearUndo()
 if(swap)trackSwaps(db,day,JSON.parse(before))
 if(day===key)today().forEach((m,i)=>{
  if(done(m)!==was[i])setFold(i,done(m)&&db.autoFold)
 })
 if(!save()){render();return}
 render()
 if(day===key&&page===0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  today().forEach((m,i)=>{
   if(done(m)&&!was[i]&&folded(i)){
    const el=$('#meal'+i+' .mealBody')
    el.animate([{gridTemplateRows:'1fr',opacity:1},{gridTemplateRows:'0fr',opacity:0}],{duration:260,easing:'ease-out'})
   }
  })
 }
 if(missing.length)info(missing.join("、"))
 undo={day,before,folds,stockBefore,skipsBefore,until:Date.now()+5000}
 const bar=document.createElement('div');bar.id='undoBar'
 bar.innerHTML=`<span>${esc(message)}</span><button onclick="undoMenu()">撤销 <b>5</b>s</button>`
 document.body.append(bar)
 undoTimer=setInterval(()=>{
  if(!undo||Date.now()>=undo.until)return clearUndo()
  bar.querySelector('b').textContent=Math.ceil((undo.until-Date.now())/1000)
 },200)
}
function mutate(fn,message='菜单已更新'){changeDay(key,fn,message)}
function removeItem(i,j){mutate(()=>today()[i].splice(j,1),'已移除 '+today()[i][j].name)}
function undoMenu(){
 if(!undo||Date.now()>=undo.until)return clearUndo()
 const {day,before,folds}=undo
 db.skips=JSON.parse(undo.skipsBefore)
 db.stock=JSON.parse(undo.stockBefore)
 db.history[day]=JSON.parse(before)
 if(day===key)folds.forEach((v,i)=>setFold(i,v))
 clearUndo();save();render()
}
function changeAutoFold(on){
 db.autoFold=on
 today().forEach((m,i)=>{if(done(m))setFold(i,on)})
 save();settings()
}
function reroll(which,confirmed=false){
 if(which===-1&&!confirmed&&db.rerollConfirm)return ask('重新推荐今天所有未完成的餐次？已吃和锁定的菜会保留。',skip=>{
  if(skip){
   db.rerollConfirm=false
   save()
  }
  reroll(-1,true)
 },'以后不再显示')
 let missed=0
 changeDay(key,()=>today().forEach((m,i)=>{
  if(done(m)||(which!==-1&&which!==i))return
  const plan=db.plans[i].slice()
  while(plan.length<m.length)plan.push('')
  const gaps=recommend(db,key,i,pref(i),plan);missed+=gaps;if(gaps&&today()[i].length<m.length)today()[i]=m
 }),"菜单已更新",true)
 if(missed)info('有 '+missed+' 个位置缺少匹配菜品，已尽量保留原菜')
}
function randomOne(i,j=-1){
 const m=today()[i],cat=m[j]?.slot||''
 const d=selectDish(db,i,options(db,key,i,{...pref(i),cat,avoid:!db.calorieTarget}),m.filter((_,n)=>n!==j))
 if(!d)return info('没有其他匹配菜品，试试更改偏好或手动添加')
 changeDay(key,()=>m.splice(j<0?m.length:j,1,item(d,true,cat)),'菜单已更新',j>=0)
}
function choose(i,j=-1){
 let chosen=new Set()
 box(`<div class="row"><h2>选择${meals[i]}</h2><button onclick="edit(0,${i})">新建菜品</button></div>
 <input id="query" placeholder="搜索菜名"><div id="list"></div><button class="primary" id="apply">确定添加</button>`)
 const candidates=db.dishes.filter(d=>d.slots.includes(i)&&!today()[i].some(r=>r.id===d.id)).sort((a,b)=>b.fav-a.fav)
 const show=()=>{
 $('#apply').textContent=j<0?'确定添加 · 已选 '+chosen.size+' 道':'确认换菜'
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
const explanations=[
 ['套餐怎么用','同一餐的多道菜可以保存成一份套餐。选用套餐会替换未锁定、未打卡的菜，保留已锁定和已吃的菜。随机套餐优先避开近期吃过的组合。开启优先随机套餐后，零点推荐和换一组都会先抽套餐，找不到时按搭配方案推荐。'],
 ['打卡进度','每道菜单独打卡。全部打卡后自动显示已完成。如果只吃了其中几道，也可以点「完成本餐」结束这餐，剩下的菜不会计入食用统计。点「重新编辑」并确认后可继续调整。'],
 ['搭配数量','每种分类分别设置数量，不限分类可以从任意分类抽取。同一餐不会重复选同一道菜。如果可选菜品不足，会在应用前提示。']
]
function helpButton(i){return `<button class="help" aria-label="解释${explanations[i][0]}" onclick="explain(${i})">?</button>`}
function explain(i){
 const sheet=document.createElement('dialog')
 sheet.innerHTML=`<h3>${explanations[i][0]}</h3><p>${explanations[i][1]}</p><button class="primary">知道了</button>`
 document.body.append(sheet);sheet.querySelector('button').onclick=()=>sheet.close()
 sheet.onclose=()=>sheet.remove();sheet.showModal()
}
function groups(i){
 const sets=db.groups.map((g,n)=>({g,n})).filter(({g})=>g.i===i)
 box(`<div class="row"><h2>我的套餐 ${helpButton(0)}</h2><button onclick="closeBox()">关闭</button></div>
 <div class="wrap">${chips(meals,'groups',i)}</div>
 <p class="hint">当前状态会显示在首页餐次标题旁，避免误以为没有菜品。</p><label class="row">推荐时优先随机套餐<input type="checkbox" ${db.randomSets[i]?'checked':''} onchange="db.randomSets[${i}]=this.checked;save();groups(${i})"></label>
 <div class="row"><button onclick="editSet(${i})">＋ 新建套餐</button><button onclick="editSet(${i},-1,true)">保存当前餐</button></div>
 <button class="primary" onclick="randomSet(${i})">⚄ 随机抽套餐</button>
 ${sets.map(({g,n})=>`<div class="set"><div class="row"><h3>${esc(g.name)}</h3><small>${g.ids.length} 道</small></div>
 <p>${g.ids.map(id=>esc(dish(id)?.name||'已删除')).join(' · ')}</p>
 <div class="row"><button onclick="editSet(${i},${n})">编辑</button><button class="danger" onclick="deleteSet(${n})">删除</button>${chip('使用套餐','useGroup('+n+')',true)}</div></div>`).join('')||'<p>可以从菜谱库勾选多道菜，也可以把当前餐存为套餐。</p>'}`)
}
function editSet(i,n=-1,current=false){
 const g=db.groups[n],ids=g?.ids||(current?today()[i].map(r=>r.id):[])
 const pool=db.dishes.filter(d=>d.slots.includes(i))
 box(`<div class="row"><h2>${meals[i]}套餐</h2><button onclick="groups(${i})">返回</button></div>
 <input id="setName" maxlength="32" placeholder="给套餐起个名字" value="${esc(g?.name||'')}">
 <div id="choices">${pool.map(d=>`<label class="checkrow"><span>${esc(d.name)}</span><input type="checkbox" value="${d.id}" ${ids.includes(d.id)?'checked':''}></label>`).join('')||'<p>请先在菜谱库添加菜品</p>'}</div>
 <button id="saveSet" class="primary"></button>`)
 const selectedIds=()=>Array.from(modal.querySelectorAll('#choices input:checked'),el=>Number(el.value))
 const update=()=>$('#saveSet').textContent='保存套餐 · 已选 '+selectedIds().length+' 道'
 $('#choices').onchange=update;update()
 $('#saveSet').onclick=()=>{
  const name=$('#setName').value.trim(),ids=selectedIds()
  if(!name||!ids.length)return info('请填写套餐名并选择菜品')
  if(db.groups.some((x,j)=>x.i===i&&j!==n&&x.name===name))return info('此餐次已有同名套餐')
  db.groups[n<0?db.groups.length:n]={i,name,ids}
  save();groups(i)
 }
}
function deleteSet(n){
 const g=db.groups[n]
 ask('删除套餐「'+g.name+'」？菜谱和日历将保留。',()=>{db.groups.splice(n,1);save();groups(g.i)})
}
function randomSet(i){
 const g=chooseGroup(db,key,i,pref(i))
 if(!g)return info('没有匹配的套餐，请检查餐次、偏好和菜品')
 const n=db.groups.findIndex(x=>x.ids===g.ids)
 box(`<div class="row"><h2>抽到的${meals[i]}套餐</h2><button onclick="groups(${i})">返回</button></div>
 <h3>${esc(g.name)}</h3><p>${g.ids.length} 道菜 · 将保留锁定和已打卡的菜</p>
 ${g.ids.map(id=>`<div class="pickrow"><div class="photo">${photo(dish(id))}</div>${esc(dish(id).name)}</div>`).join('')}
 <div class="row"><button onclick="randomSet(${i})">再抽一次</button>${chip('就吃这套','useGroup('+n+',true)',true)}</div>`)
}
function useGroup(n,auto=false,confirmed=false){
 const g=db.groups[n]
 if(done(today()[g.i]))return info('请先重新编辑本餐')
 if(!g.ids.length||g.ids.some(id=>!dish(id)?.slots.includes(g.i)))return info('有菜品已删除或餐次不符，请编辑套餐')
 if(!confirmed&&today()[g.i].some(r=>!r.lock&&!r.ate))return ask('用「'+g.name+'」替换当前'+meals[g.i]+'？已吃和锁定的菜会保留。',()=>useGroup(n,auto,true))
 mutate(()=>applySet(db,key,g,auto),'已选用 '+g.name);go(0)
}
function prefs(i=-1){
 box(`<h2>临时偏好</h2><div class="wrap">${['全局',...meals].map((s,n)=>chip(s,'prefs('+(n-1)+')',i===n-1)).join('')}</div>
 <p>餐次优先，凌晨清空。影响随机换菜和抽卡。</p><label>用餐方式</label><div class="wrap">${['不限','自制','堂食'].map((x,n)=>chip(x,'db.mealSource['+(i<0?0:i)+']='+n+';save();prefs('+i+')',(i<0?db.sourceMode:db.mealSource[i])===n)).join('')}</div><label>堂食距离上限（米，0 为不限）</label><input type="number" min="0" value="${db.mealDistance[i<0?0:i]||0}" onchange="db.mealDistance[i<0?0:i]=Math.max(0,+this.value||0);save()"><button onclick="go(3)">设置每日热量目标 ›</button><div class="wrap">${[i<0?'不限':'跟随全局',...db.labels].map((s,n)=>chip(esc(s),'setPref('+i+','+(n-1)+')',(i<0?tag:preferences[i])===n-1)).join('')}</div>
 ${chip('♥ 只看收藏','onlyFav=!onlyFav;prefs('+i+')',onlyFav)} ${chip('完成','go(0)',true)}`)
}
function setPref(i,n){if(i<0)tag=n;else preferences[i]=n;prefs(i)}
function planBox(i){
 box(`<h2>每日搭配 ${helpButton(2)}</h2><div class="wrap">${chips(meals,'planBox',i)}</div><p>按分类设置数量，或只增加不限分类的道数。默认每餐一道。</p>
 ${['',...db.categories].map((c,j)=>`<div class="row"><b>${esc(c||'不限分类')}</b><div><button onclick="planStep(${i},${j},-1)">−</button> ${db.plans[i].filter(x=>x===c).length} <button onclick="planStep(${i},${j},1)">＋</button></div></div>`).join('')}
 <button onclick="closeBox()">仅保存方案</button><button class="on" onclick="applyPlan(${i})">应用到今天</button>`)
}
function planStep(i,j,n){
 const cat=['',...db.categories][j],p=db.plans[i],idx=p.indexOf(cat)
 if(n>0&&p.length<100)p.push(cat)
 else if(n<0&&idx>=0)p.splice(idx,1)
 save();planBox(i)
}
function applyPlan(i){
 if(done(today()[i]))return info('请先重新编辑本餐')
 const before=today()[i]
 const missed=roll(db,key,i,pref(i))
 const next=today()[i]
 today()[i]=before
 const commit=()=>mutate(()=>{today()[i]=next})
 if(missed)ask('缺少 '+missed+' 道匹配菜品，应用后共 '+next.length+' 道。仍要应用吗？',commit)
 else commit()
}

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
  const winner=selectDish(db,i,list,today()[i]||[])
  $('#draw').disabled=true;$('#take').innerHTML='';$('aside details').open=false
  let n=0
  function step(){
   const d=n===16?winner:list[Math.floor(Math.random()*list.length)]
   $('#drawcard').innerHTML=`<div class="photo">${photo(d,'wide')}</div><h3>${esc(d.name)}</h3>`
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
  for(const m of today())for(const r of m){if(done(m))continue;if(r.slot===old)r.slot=name;if(!r.ate&&r.cat===old)r.cat=name}
 }
 if(save()&&page===4)draft.cat=name
 closeBox();render()
}
function miniProgress(k){
 return '<span class="daybars">'+meals.map((s,i)=>{
  const m=db.history[k]?.[i]||[],n=count(m)
  return `<i aria-label="${s} ${n}/${m.length}" class="${complete(m)?'full':''}"><em style="width:${complete(m)?100:n*100/(m.length||1)}%"></em></i>`
 }).join('')+'</span>'
}
function calendarMeals(){
 return db.history[selected]?.map((m,i)=>{
 const n=count(m)
 return `<section class="logmeal"><div class="row"><h3>${meals[i]} ${helpButton(1)}</h3><b>${done(m)?'已完成':n?'进行中':m.length?'未打卡':'未安排'} · ${n}/${m.length}</b></div>
 <progress aria-label="${meals[i]}打卡进度" value="${n}" max="${m.length||1}"></progress>
 ${mealEnergy(m,i,selected)}${done(m)?readOnlyMeal(m,i,true):`${m.map((r,j)=>`${portionButton(r,i,j,true)}<div class="checkrow"><b>${esc(r.name)}</b>${chip(r.ate?'✓ 已吃':'打卡','checkItem('+i+','+j+',true)',r.ate)}</div>`).join('')}
 <div class="row actions">${mealChecks(m,i,true)}</div>`}</section>`
 }).join('')||'<p>这一天还没有记录</p>'
}
function viewPhoto(){
 box(`<div class="row"><b>原图 · 双指缩放</b><button onclick="closeBox()">关闭</button></div><div class="zoom">${photo(draft,'original')}</div>`)
}
function originalReady(name){
 if(page===4&&pendingPhoto===draft.id){newPicture(name)}else Device.cancelPhoto()
}
const releases=[
 ['v1.5.0 · 菜单、冰箱与堂食','支持未来菜单、冰箱与自制菜谱、堂食店铺、智能推荐、照片墙、周月报及统计导出，新增批量管理和回收站。'],
 ['v1.4.0 · 图片裁剪与长按优化','支持统一裁剪、三种卡片独立构图、旋转和镜像，保留完整原图。非输入区域长按不再弹出复制菜单。'],
 ['v1.3.0 · 热量与饮食统计','支持按份或按克记录热量、调整食用量、设置三餐热量目标和补录历史。统计新增趋势、三餐占比和热量排行。'],
 ['v1.2.5 · 首页与设置','轻点餐次卡片顶部即可折叠或展开。用「添加」指定菜品，全部换一换可关闭确认提示。'],
 ['v1.2.4 · 首页时钟','应用打开时，首页时间持续刷新。'],
 ['v1.2.3 · 空菜谱与界面优化', '新安装默认不提供示例菜品，移除示例清理按钮，保留套餐、折叠和热量设置。'],
 ['v1.2.2 · 完成餐次保护', '完成后自动折叠，点餐次标题展开。可在「三餐搭配」关闭自动折叠。重新编辑和批量替换前会提示确认，菜单操作支持 5 秒撤销。'],
 ['v1.2.1 · 套餐与进度', '新增随机套餐、三餐打卡进度和操作说明，修复多道菜显示不全。'],
 ['v1.2.0 · 一餐多菜', '支持自定义搭配、独立抽卡、原图保存和在线更新。'],
 ]
function changeRows(start){
 return releases.slice(start,start+2).map(([title,body])=>`<div><h3>${title}</h3><p>${body}</p></div>`).join('')
}
function loadChanges(list){
 const start=list.children.length
 if(start>=releases.length||list.scrollTop<=0||list.scrollHeight-list.clientHeight-list.scrollTop>48)return
 list.classList.remove('pending')
 list.insertAdjacentHTML('beforeend',changeRows(start))
 if(list.children.length===releases.length)$('#moreChanges').hidden=true
}
function authorCard(){
 return `<section class="authorCard"><h2>作者信息</h2>
 <button class="row" onclick="Device.link(0)"><img class="avatar" src="avatar.png"><span>Chance Sun<br>@zdzzsc</span></button>
 <button onclick="Device.link(0)">GitHub 个人主页 ↗</button><button onclick="Device.link(2)">问题反馈 ↗</button>
 <button onclick="Device.link(1)">github.com/zdzzsc/MealTime ↗</button>
 </section>`
}
function about(){
 return `<section><h2>关于今日食光</h2><p>好好吃饭，好好生活。 · v1.5.0</p>
 ${window.Device?['自动检查更新','仅 Wi-Fi 下载'].map((s,i)=>`<label class="row">${s}<input type="checkbox" ${Device.setting(i)?'checked':''} onchange="Device.configure(${i},this.checked)"></label>`).join(''):''}
 <button class="primary" onclick="Device.check(true)">检查更新</button>
 <small>${window.Device&&Device.lastCheck()?'上次检查 '+new Date(Number(Device.lastCheck())).toLocaleString():'尚未检查'}</small>
 <div class="row changesTitle"><h3>更新内容</h3><small id="moreChanges">上滑查看更多</small></div>
 <div class="changes" tabindex="0" aria-label="更新内容" onscroll="loadChanges(this)">${changeRows(0)}</div>
 <p>饮食与店铺记录保存在本机。更新检查访问 GitHub。展开短链会访问高德分享网址，打开地图时会传递目的地。</p><small>© 2026 Chance Sun</small></section>`
}
function storagePanel(){
 return `<section><h3>存储空间</h3>${['capacity','dataCap'].map((k,i)=>{
 const mb=window.Device?Device.size(i)/1048576:0
 return `<label>${i?'菜谱与日历':'原始图片'} · ${mb.toFixed(2)} MB</label>
 <progress value="${mb}" max="${db[k]||Math.max(1,mb)}"></progress>
   <div class="row"><button onclick="editCapacity('${k}')">修改容量</button></div><div id="edit-${k}" hidden><input type="number" id="${k}" value="${db[k]}">MB<button style="flex:none" onclick="setCapacity('${k}')">保存</button><button onclick="document.getElementById('edit-${k}').hidden=true">取消</button></div>`
 }).join('')}<p>各默认 1024 MB，0 为不限额。照片原样保存，受手机剩余空间限制。</p>
 <button onclick="Device.clean()">清理临时缓存</button></section>`
}
 function editCapacity(k){document.getElementById('edit-'+k).hidden=false;document.getElementById(k).focus()}
 function setCapacity(k){
 const n=Number($('#'+k).value)
 if(!$('#'+k).value||!Number.isInteger(n)||n<0||n>65536)return info('请输入 0 到 65536 的整数')
 db[k]=n;if(save())info('容量已更新');settings()
}
