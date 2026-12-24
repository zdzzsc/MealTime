let batch=null,visibleIds=[],wall=false
const stockItem=id=>db.stock.find(s=>s.id===id)
const offsetDay=(k,n)=>date(new Date(k+'T12:00:00'),n)
function libraryTools(){
 if(batch)return `<div class="wrap">${chip('完成','batch=null;library()',true)}${chip('全选当前','visibleIds.forEach(id=>batch.add(id));syncBatch()')}${chip('清空','batch.clear();syncBatch()')}<button class="chip" onclick="batchActions()" id="batchCount">管理已选 ${batch.size}</button></div>`
 return `<div class="wrap">${chip('堂食店铺','places()',true)}${chip('我的冰箱','fridge()') }${chip('批量管理','batch=new Set();library()')}${chip('回收站 '+db.trash.length,'recycle()')}</div>`
}
function syncBatch(){catalog();$('#batchCount').textContent='管理已选 '+batch.size}
function toggleBatch(id){if(batch.has(id))batch.delete(id);else batch.add(id);syncBatch()}
function batchActions(){
 if(!batch.size)return info('先选择菜品')
 box(`<h3>管理 ${batch.size} 道菜</h3><div class="wrap">${chip('收藏','applyBatch(true)')}${chip('取消收藏','applyBatch(false)')}</div>
 <h3>修改分类</h3><div class="wrap">${['',...db.categories].map((c,i)=>chip(esc(c||'未分类'),'applyBatch('+i+')')).join('')}</div>
 <button class="danger" onclick="confirmBatch()">移到回收站</button><button onclick="closeBox()">取消</button>`)
}
function applyBatch(value){
 for(const d of db.dishes)if(batch.has(d.id)){
  if(typeof value==='boolean')d.fav=value
  else d.cat=['',...db.categories][value]
 }
 refreshPlans(true);if(save())go(1)
}
function confirmBatch(){ask('移除所选 '+batch.size+' 道菜和未吃的菜单项？可在回收站恢复菜品。',()=>trashDishes([...batch]))}
function trashDishes(ids){
 db.trash.unshift(...db.dishes.filter(d=>ids.includes(d.id)))
 db.dishes=db.dishes.filter(d=>!ids.includes(d.id));updateMenu()
}
function recycle(){
 box(`<div class="row"><h2>回收站</h2><button onclick="closeBox()">关闭</button></div><p>保留至手动删除。恢复菜品不会覆盖已调整的菜单。</p>
 ${db.trash.map(d=>`<div class="row set"><b>${esc(d.name)}</b><button onclick="restoreDish(${d.id})">恢复</button><button class="danger" onclick="purgeDish(${d.id})">永久删除</button></div>`).join('')||'暂无菜品'}`)
}
function restoreDish(id){
 const d=db.trash.find(x=>x.id===id)
 const name=d.name
 let n=1
 while(db.dishes.some(x=>x.name===d.name))d.name=name.slice(0,26)+'（恢复'+n+++'）'
 db.dishes.unshift(d);db.trash=db.trash.filter(x=>x.id!==id)
 if(save()){library();recycle()}
}
function purgeDish(id){
 ask('永久删除该菜品？此操作无法撤销。打卡记录仍会保留。',()=>{
  db.trash=db.trash.filter(d=>d.id!==id)
  db.groups=db.groups.map(g=>({...g,ids:g.ids.filter(x=>x!==id)})).filter(g=>g.ids.length)
  if(save()){library();recycle()}
 })
}
function recipeEditor(){
 return `<section><label class="row"><b>自制菜品</b><input type="checkbox" ${draft.homemade?'checked':''} onchange="draft.homemade=this.checked;if(this.checked)delete draft.placeId;editor()"></label>
 ${draft.homemade?`<p>按上方默认食用量填写整份配料。打卡时按实际用量扣减。</p>
 ${(draft.ingredients||[]).map((a,i)=>`<div class="row ingredient"><b>${esc(stockItem(a.id).name)}</b><input type="number" min="0" step="any" value="${a.amount||''}" oninput="draft.ingredients[${i}].amount=this.valueAsNumber"><span>${esc(stockItem(a.id).unit)}</span><button onclick="draft.ingredients.splice(${i},1);editor()">移除</button></div>`).join('')}
 ${chip('＋ 查找冰箱食材','fridge(true)')}<p>制作步骤</p><textarea maxlength="8000" placeholder="记录备料、火候和做法" oninput="draft.steps=this.value">${esc(draft.steps||'')}</textarea>`:''}
 <p>推荐频率</p><div class="wrap">${[.5,1,2,3].map(n=>chip(n+' 倍','draft.priority='+n+';editor()',(draft.priority??1)===n)).join('')}</div></section>`
}
function venueEditor(){
 return `<section><h3>堂食店铺与版本信息</h3><p>同一道菜可以关联多家店铺。每家店可单独填写热量和价格，留空表示未知。</p>
 ${(draft.venues||[]).map((v,i)=>{const p=db.places.find(x=>x.id===v.placeId);return `<div class="row set"><div><b>${esc(p?.name||'店铺已删除')}</b><br><small>${esc(p?.address||'缺少地址')}</small></div>
 <label>每份千卡<input type="number" min="0" step="0.1" value="${v.calories??''}" oninput="draft.venues[${i}].calories=this.value===''?null:this.valueAsNumber"></label>
 <label>价格<input type="number" min="0" step="0.01" value="${v.price??''}" oninput="draft.venues[${i}].price=this.value===''?null:this.valueAsNumber"></label>
 <button onclick="draft.venues.splice(${i},1);editor()">移除</button></div>`}).join('')}
 ${chip('＋ 关联堂食店铺','places(true,true)')}</section>`
}
function showRecipe(id){
 const d=dish(id)
 box(`<div class="row"><h2>${esc(d.name)}</h2><button onclick="closeBox()">关闭</button></div>
 ${ingredientsOf(d).map(a=>{const s=stockItem(a.id);return `<p>${esc(s.name)} · ${a.amount}${esc(s.unit)}（库存 ${s.amount}）</p>`}).join('')}
 ${shopping([[item(d)]],key)}<p style="white-space:pre-wrap">${esc(d.steps||'未填写制作步骤')}</p>`)
}
function fridge(link=false){
 box(`<div class="row"><h2>${link?'选择食材':'我的冰箱'}</h2><button onclick="closeBox()">关闭</button></div>
 <input type="search" id="stockQuery" placeholder="搜索食材" oninput="stockRows(${link})">${chip('＋ 新食材','stockForm(0,'+link+')',true)}
 <div id="stockRows"></div>`)
 stockRows(link)
}
function stockRows(link){
 const q=$('#stockQuery').value.trim()
 $('#stockRows').innerHTML=db.stock.filter(s=>s.name.includes(q)).sort((a,b)=>(a.expiry||'9999').localeCompare(b.expiry||'9999')).map(s=>{
  const status=!s.expiry?'':s.expiry<key?'已过期':s.expiry<=offsetDay(key,3)?'即将到期':''
  return `<div class="row set"><div><b>${esc(s.name)} · ${s.amount}${esc(s.unit)}</b><br><small>${s.expiry} ${status}</small></div>
  ${link?chip(draft.ingredients?.some(a=>a.id===s.id)?'已选':'加入','linkStock('+s.id+')'):chip('调整库存','stockForm('+s.id+')')}</div>`
 }).join('')||'<p>暂无匹配食材，可先新增并填写库存，缺货时填 0。</p>'
}
function linkStock(id){
 draft.ingredients??=[]
 if(!draft.ingredients.some(a=>a.id===id))draft.ingredients.push({id,amount:1})
 closeBox();editor()
}
function stockForm(id=0,link=false){
 const s=stockItem(id)||{name:'',amount:0,unit:'克',expiry:''}
 box(`<h3>${id?'调整库存':'新增食材'}</h3>
 <label>食材名称<input id="stockName" maxlength="32" value="${esc(s.name)}"></label>
 <div class="row"><label>现有数量<input id="stockAmount" type="number" step="any" min="0" value="${s.amount}"></label>
 <label>单位<input id="stockUnit" maxlength="8" ${id?'readonly':''} value="${esc(s.unit)}"></label></div>
 <label>到期日期（可选）<input id="stockExpiry" type="date" value="${s.expiry}"></label>
 <button class="primary" id="stockSave">${link?'保存并加入菜谱':'保存'}</button>
 <button onclick="fridge(${link})">返回</button>${id?chip('删除','deleteStock('+id+')'):''}`)
 $('#stockSave').onclick=()=>{
  const name=$('#stockName').value.trim(),unit=$('#stockUnit').value.trim(),amount=$('#stockAmount').valueAsNumber
  if(!name||!unit||!Number.isFinite(amount)||amount<0||amount>1e9||db.stock.some(x=>x.id!==id&&x.name===name&&x.unit===unit))return info('请核对名称、单位和数量，避免重复')
  Object.assign(s,{id:id||Date.now(),name,unit,amount:qty(amount),expiry:$('#stockExpiry').value})
  if(!id)db.stock.push(s)
  if(save())link?linkStock(s.id):fridge()
 }
}
function deleteStock(id){
 if(db.dishes.concat(db.trash).some(d=>d.ingredients?.some(a=>a.id===id))||today().flat().some(r=>r.usage?.some(a=>a.id===id)))return info('食材仍有关联，请将库存设为 0')
 ask('确定删除这项库存？',()=>{db.stock=db.stock.filter(s=>s.id!==id);save();fridge()})
}
function usedShortage(day){
 const missed=new Map()
 for(const r of day.flat())if(r.ate)for(const a of r.usage||[]){
  if(a.taken<a.required&&stockItem(a.id))missed.set(a.id,qty((missed.get(a.id)||0)+a.required-a.taken))
 }
 return missed.size?`<section class="shopping"><b>今日打卡时库存不足</b><p>${Array.from(missed,([id,n])=>{const s=stockItem(id);return esc(s.name)+' '+n+esc(s.unit)}).join('、')}</p><small>仅扣除当时可用的库存，补货后不会重复扣减。</small></section>`:''
}
function shopping(day,k){
 const list=shortages(db,day.filter(m=>!complete(m)).flat(),k)
 return list.length?`<section class="shopping"><b>缺失食材 · ${list.length} 项</b><p>${list.map(s=>esc(s.name)+' '+s.missing+esc(s.unit)).join('、')}</p><small>按未吃菜品汇总，过期库存不计入。</small></section>`:''
}
function smartSettings(){
 return `<section><label class="row"><b>智能推荐权重</b><input type="checkbox" ${db.smart?'checked':''} onchange="db.smart=this.checked;save();settings()"></label>
 <p>结合收藏、防重复和菜品频率，优先推荐食材齐全的自制菜。三天内到期再加倍。缺料菜和今天反复换掉的推荐菜降低权重。</p>
 <label>食材齐全加权 · ${db.freshBoost} 倍<input type="range" min="1" max="5" value="${db.freshBoost}" onchange="db.freshBoost=+this.value;save();settings()"></label></section>`
}

function refreshPlans(includeToday=false){
 for(const [k,day] of Object.entries(db.history)){
  if(k<key||(!includeToday&&k===key))continue
  day.forEach((m,i)=>day[i]=m.filter(r=>{
   if(r.ate||done(m))return true
   const d=dish(r.id)
   if(!d?.slots.includes(i))return false
   Object.assign(r,{name:d.name,cat:d.cat,food:serving(d)})
   return true
  }))
 }
}
function calendarTools(){
 return `<div class="wrap">${chip(wall?'普通日历':'照片墙','wall=!wall;calendar()',wall)}
 ${chip('明天',"selected=offsetDay(key,1);calendar()")}
 ${chip('生成未来七天','planWeek()')}${chip('七天缺料清单','weekList()')}${chip('复制当天菜单','copyDay()')}</div>`
}
function dayTile(k){
 const day=db.history[k]
 if(k>key)return day?.flat().length?'<small class="planned">已排</small>':''
 if(!wall)return miniProgress(k)
 const r=day?.flat().find(x=>x.ate&&archivedDish(x.id)?.pic!=null)
 return r?`<span class="photo tileDay">${photo(archivedDish(r.id))}</span>`:miniProgress(k)
}
function archivedDish(id){return dish(id)||db.trash.find(d=>d.id===id)}
function wallPhotos(){
 const rows=db.history[selected]?.flat().filter(r=>r.ate)||[]
 return wall&&rows.length?`<div class="grid">${rows.map(r=>`<div class="card"><div class="photo">${photo(archivedDish(r.id))}</div><div class="name">${esc(r.name)}</div></div>`).join('')}</div>`:''
}
function weekList(){
 const available=new Map(db.stock.map(s=>[s.id,s.amount])),gaps=new Map()
 for(let n=1;n<=7;n++){
  const k=offsetDay(key,n)
  const needs=needsFor(db,(db.history[k]||[]).flat())
  for(const [id,amount] of needs){
   const s=stockItem(id)
   const used=s.expiry&&s.expiry<k?0:Math.min(available.get(id),amount)
   available.set(id,qty(available.get(id)-used))
   if(amount>used)gaps.set(id,qty((gaps.get(id)||0)+amount-used))
  }
 }
 box(`<h3>未来七天缺失食材</h3><p>${offsetDay(key,1)} 至 ${offsetDay(key,7)} · 按现有库存和已安排的自制菜估算，不扣库存。</p>
 ${Array.from(gaps,([id,n])=>{const s=stockItem(id);return `<div class="row set"><b>${esc(s.name)}</b>缺 ${n}${esc(s.unit)}</div>`}).join('')||'当前安排暂无缺口'}
 <button class="primary" onclick="closeBox()">关闭</button>`)
}
function planWeek(){
 ask('从明天开始生成七天菜单，保留已安排的餐次。只排菜单，不扣库存。',()=>{
  for(let n=1;n<=7;n++){
   const k=offsetDay(key,n)
   db.history[k]??=[[],[],[]]
   meals.forEach((_,i)=>{if(!db.history[k][i].length)recommend(db,k,i)})
  }
  if(save()){selected=offsetDay(key,1);calendar();info('已生成菜单，菜品不足的餐次可手动添加')}
 })
}
function copyDay(){
 const src=db.history[selected]
 if(!src?.flat().length)return info('当天没有可复制的菜品')
 box(`<h3>复制 ${selected} 的菜单</h3><p>仅复制仍在菜谱库且餐次匹配的菜品，保留目标日期已安排的餐次。</p>
 <input id="copyDate" type="date" min="${offsetDay(key,1)}" value="${offsetDay(selected>key?selected:key,1)}">
 <button class="primary" id="copyNow">复制到所选日期</button><button onclick="closeBox()">取消</button>`)
 $('#copyNow').onclick=()=>{
  const k=$('#copyDate').value
  if(k<=key||k.length!==10)return info('请选择未来日期')
  const dest=db.history[k]||[[],[],[]]
  let added=0
  src.forEach((m,i)=>{
   if(dest[i].length)return
   for(const r of m){
    const d=dish(r.id)
    if(d?.slots.includes(i)){dest[i].push(item(d));added++}
   }
  })
  if(!added)return info('没有可复制到空餐次的菜品')
  db.history[k]=dest
  if(save()){selected=k;closeBox();calendar()}
 }
}
function futureMeals(){
 const day=db.history[selected]||[[],[],[]]
 return `<p>提前安排 · 当天自动沿用，打卡才扣库存</p>${shopping(day,selected)}
 ${day.map((m,i)=>`<section><div class="row"><h3>${meals[i]}</h3>${chip('指定菜品','planChoose('+i+')')}${chip('换一组','planEdit('+i+')')}</div>
 ${m.map((r,j)=>`<div class="row set"><b>${esc(r.name)}</b>${chip(r.lock?'解锁':'锁定','planEdit('+i+','+j+')',r.lock)}${r.lock?'':chip('移除','planEdit('+i+','+j+',true)')}</div>`).join('')||'<p>尚未安排</p>'}</section>`).join('')}`
}
function planEdit(i,j=-1,remove=false){
 if(selected<=key)return
 db.history[selected]??=[[],[],[]]
 const m=db.history[selected][i]
 if(j<0)recommend(db,selected,i,{},db.plans[i].concat(Array(Math.max(0,m.length-db.plans[i].length)).fill('')))
 else if(remove)m.splice(j,1)
 else m[j].lock=!m[j].lock
 if(save())calendar()
}
function planChoose(i){
 const m=db.history[selected]?.[i]||[]
 const pool=db.dishes.filter(d=>d.slots.includes(i)&&!m.some(r=>r.id===d.id))
 box(`<h3>安排 ${selected} 的${meals[i]}</h3><div id="list">${pool.map(d=>`<label class="row">${esc(d.name)}<input type="checkbox" value="${d.id}"></label>`).join('')||'暂无其他可选菜品'}</div>
 <button id="addPlan" class="primary">添加所选菜品</button><button onclick="closeBox()">取消</button>`)
 $('#addPlan').onclick=()=>{
  if(selected<=key)return closeBox()
  const rows=Array.from(modal.querySelectorAll('input:checked'),e=>item(dish(+e.value)))
  if(!rows.length)return info('请先选择菜品')
  db.history[selected]??=[[],[],[]]
  db.history[selected][i].push(...rows)
  if(save()){closeBox();calendar()}
 }
}
