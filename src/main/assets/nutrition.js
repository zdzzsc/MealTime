const kcal=n=>Number(n.toFixed(2))+' 千卡'
let portionDraft
function foodFields(f,record=false){
 const ref=record?'portionDraft':'draft'
 return `<div class="foodFields"><div class="row"><b>热量</b>
 <div>${['每份','每 100 克'].map((label,i)=>chip(label,'changeUnit('+!!i+','+record+')',f.grams===!!i)).join('')}</div></div>
 <div class="row"><label>${f.grams?'每 100 克':'每份'}（千卡）
 <input type="number" min="0" max="10000" step="any" inputmode="decimal" placeholder="选填" value="${f.calories??''}" oninput="${ref}.calories=this.value===''?null:this.valueAsNumber;previewFood(${ref})"></label>
 <label>${record?'本次':'默认'}用量（${f.grams?'克':'份'}）
 <input type="number" min="0.01" step="any" inputmode="decimal" value="${f.amount}" oninput="${ref}.amount=this.valueAsNumber;previewFood(${ref})"></label></div>
 <small class="foodPreview">${foodPreview(f)}</small></div>`
}
function foodPreview(f){
 if(!validServing(f))return '请检查热量和用量'
 return energy(f)===null?'未填写热量': '合计 '+kcal(energy(f))
}
function previewFood(f){$('.foodPreview').textContent=foodPreview(f)}
function changeUnit(grams,record){
 const f=record?portionDraft:draft
 if(f.grams===grams)return
 f.grams=grams;f.amount=grams?100:1
 $('.foodFields').outerHTML=foodFields(f,record)
}
function portionButton(r,i,j,cal){
 const f=r.food
 return `<button class="portion" onclick="editPortion(${i},${j},${cal})">${f?f.amount+(f.grams?' 克':' 份')+' · ':''}${energy(f)===null?'热量未填':kcal(energy(f))} · ${r.ate?'修改':'调整并打卡'} ›</button>`
}
function editPortion(i,j,cal){
 const day=cal?selected:key,r=db.history[day][i][j]
 const linked=day===key&&(r.usage?.length||ingredientsOf(dish(r.id)).length)
 portionDraft=serving(r.food)
 box(`<h3>${esc(r.name)} · ${day}</h3><p>仅修改这次记录，菜谱保持不变。</p>
 ${linked?'<p>配料按实际用量扣减。份和克无法自动换算，请沿用菜谱单位。</p>':day!==key?'<p>历史补录不改变当前库存。</p>':''}
 ${foodFields(portionDraft,true)}${r.source==='dining'?`<label>本餐整单实付金额<input id="paid" type="number" min="0" step="0.01" value="${r.paid??r.price??''}"></label>`:''}
 <button class="primary" id="savePortion">${r.ate?'保存本次记录':'保存并打卡'}</button><button onclick="closeBox()">取消</button>`)
 $('#savePortion').onclick=()=>{
  if(linked&&portionDraft.grams!==(r.usage?.[0]?.grams??dish(r.id)?.grams))return info('请沿用菜谱的份量单位')
  if(!validServing(portionDraft))return info('请检查热量和用量，数值上限为 10000')
  changeDay(day,()=>{
   r.food=serving(portionDraft);r.ate=true;if(r.source==='dining')r.paid=$('#paid')?.valueAsNumber??r.paid
   if(!done(db.history[day][i]))db.history[day][i].forEach(x=>{x.editing=false;x.done=false})
  },'已保存本次食用量')
 }
}
function mealEnergy(m,i,k){
 if(!m.length)return ''
 const goal=db.goals[k],target=goal?.target*goal?.ratios[i]/100
 const planned=k===key&&!done(m)
 const rows=planned?m:m.filter(r=>r.ate)
 if(!rows.length)return ''
 const v=intake(rows)
 const note=v.missing?'数据不完整 · '+v.missing+' 道未填':target&&(planned||done(m))?statusOf(v.total,target,goal.tolerance):''
 const diff=note&&target&&!v.missing&&note!=='达标'?' '+kcal(Math.abs(v.total-target)):''
 return `<div class="mealEnergy">${planned?'预计':'已吃'}${v.missing?'已知':''} ${kcal(v.total)}${target?' / 目标 '+kcal(target):''}<br><small>${note}${diff}</small></div>`
}
function goalPanel(){
 return `<section><h3>每日热量目标</h3><p>用于三餐推荐和达标统计。保存后可在首页换一组，已有打卡保持不变。</p>
 <label>每日目标（千卡）<input type="number" min="0" max="10000" id="dailyGoal" value="${db.calorieTarget}" oninput="goalPreview()"></label>
 <small>设为 0 关闭热量目标，仍可记录摄入。</small>
 <div class="row">${meals.map((m,i)=>`<label>${m} %<input type="number" min="0" max="100" class="ratio" value="${db.ratios[i]}" oninput="goalPreview()"></label>`).join('')}</div>
 <small id="goalHint">${ratioHint(db.ratios,db.calorieTarget)}</small>
 <label class="row">允许偏差 ±<b id="tolValue">${db.calorieTolerance}%</b><input type="range" id="tol" min="0" max="100" value="${db.calorieTolerance}" oninput="$('#tolValue').textContent=this.value+'%'"></label>
 <button class="primary" onclick="applyGoal()">保存热量设置</button></section>`
}
function ratioHint(a,n){
 if(!validRatio(a))return '三餐比例须为非负整数，合计 100%'
 return a.map((x,i)=>meals[i]+' '+kcal(n*x/100)).join(' · ')
}
const ratiosInput=()=>Array.from(document.querySelectorAll('.ratio'),e=>e.valueAsNumber)
function goalPreview(){
 $('#goalHint').textContent=ratioHint(ratiosInput(),+$('#dailyGoal').value)
}
function applyGoal(){
 const n=$('#dailyGoal').valueAsNumber,a=ratiosInput()
 if(!Number.isInteger(n)||n<0||n>10000)return info('目标请输入 0 至 10000 的整数')
 if(!validRatio(a))return info(ratioHint(a,n))
 db.calorieTarget=n;db.ratios=a;db.calorieTolerance=+$('#tol').value
 saveGoal(db,key)
 if(save())info('已保存热量设置')
 settings()
}

function trend(rows){
 if(!rows.some(r=>r.has))return '<p>记录热量后即可查看趋势</p>'
 const max=rows.reduce((n,r)=>Math.max(n,r.total,r.goal?.target||0),1)
 const origin=Date.parse(rows[0].k),span=Math.max(1,(Date.parse(key)-origin)/86400000)
 const x=r=>rows.length===1?150:10+280*(Date.parse(r.k)-origin)/86400000/span
 const y=n=>106-94*n/max
 function line(value,color,dash=''){
  let prev,path=''
  for(const r of rows){
   const n=value(r)
   if(n==null){prev=null;continue}
   const join=prev&&Date.parse(r.k)-Date.parse(prev.k)===86400000
   path+=(join?'L':'M')+x(r)+','+y(n)+'h0.1'
   prev=r
  }
  return `<path d="${path}" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash||'none'}"/>`
 }
 return `<small>最高刻度 ${kcal(max)}</small>
 <svg class="energyPlot" viewBox="0 0 300 118" role="img" aria-label="每日摄入与目标趋势">
 <path d="M8 12H292M8 59H292M8 106H292" stroke="#eee8db" stroke-width="1"/>
 ${line(r=>r.goal?.target||null,'#c58634','5 4')}
 ${line(r=>r.has?r.total:null,'#547949')}
 ${rows.map(r=>r.has?`<circle cx="${x(r)}" cy="${y(r.total)}" r="${rows.length>60?1.5:3}" fill="${r.ready?'#547949':'#fff'}"><title>${r.k} · ${kcal(r.total)}</title></circle>`:'').join('')}
 </svg><div class="row"><small>${rows[0].k}</small><small>${key}</small></div>
 <small>● 已知摄入　○ 记录不完整　<span style="color:#a46317">┄ 当日目标</span></small>
 <details><summary>每日明细</summary><div class="energyDays">${rows.slice().reverse().map(r=>{
  const target=r.goal?.target
  const status=r.missing?'数据不完整 · '+r.missing+' 道未填':!r.ready?'三餐未完成':!target?'无目标记录':statusOf(r.total,target,r.goal.tolerance)
  return `<p>${r.k}　${r.has?kcal(r.total):'—'}<br><small>${target?'目标 '+target+' ±'+r.goal.tolerance+'% · ':''}${status}</small></p>`
 }).join('')}</div></details>`
}
function splitChart(s){
 if(!s.total)return '<p>暂无可计算的三餐占比</p>'
 const pct=s.slots.map(n=>100*n/s.total),colors=['#dc932f','#587948','#7797ad']
 return `<div class="row"><div class="energyRing" style="background:conic-gradient(${colors[0]} ${pct[0]}%,${colors[1]} 0 ${pct[0]+pct[1]}%,${colors[2]} 0)"></div>
 <div>${meals.map((m,i)=>`<p><span style="color:${colors[i]}">●</span> ${m} ${pct[i].toFixed(1)}% · ${kcal(s.slots[i])}</p>`).join('')}</div></div>`
}
function nutritionPanel(){
 const s=energyStats(db,key,period),now=s.rows.at(-1)
 const target=now.goal?.target,remaining=target-now.total
 const hint=now.missing?'数据不完整 · '+now.missing+' 道未填':!target?'未设每日目标':
 (remaining<0?'超出 ':'剩余 ')+kcal(Math.abs(remaining))+(now.ready?' · '+statusOf(now.total,target,now.goal.tolerance):'')
 return `<section><h3>今日摄入</h3><h2>${now.missing?'已知 ':''}${now.missing&&!now.has?'—':kcal(now.total)}${target?' / '+target:''}</h2><p>${hint}</p>
 <div class="metrics energyMetrics">${[[Number(s.total.toFixed(2)),'累计千卡'],[s.full?Number(s.average.toFixed(2)):'—','日均千卡'],[s.eligible?Math.round(100*s.hits/s.eligible)+'%':'—','达成率']].map(([n,t])=>`<div><b>${n}</b><br><small>${t}</small></div>`).join('')}</div>
 <p>完整记录 ${s.full} 天 · 有目标 ${s.eligible} 天 · 达标 ${s.hits} 天</p>
 ${s.missing?`<p>数据不完整 · 共 ${s.missing} 道未填热量，可在日历中补录。</p>`:''}
 <small>累计、占比和排行汇总已知摄入。日均仅计三餐完成且热量完整的日期，达成率还需当天有目标。</small></section>
 <section><h3>每日热量趋势</h3>${trend(s.rows)}</section>
 <section><h3>三餐热量占比</h3>${splitChart(s)}</section>
 <section><h3>累计热量排行</h3><div class="energyDays">${s.rank.map((r,i)=>`<div class="row"><p>${i+1}　${esc(r.name)}</p><b>${kcal(r.total)}</b></div>`).join('')||'<p>暂无已知摄入记录</p>'}</div></section>`
}
