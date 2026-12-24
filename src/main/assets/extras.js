let originPage=0,onlyFav=false,period=30,restoring=false
function controls(){
 return `<section><h3>收藏优先推荐</h3><p>在符合防重复和偏好的候选中，每道收藏菜的抽取权重是普通菜的 ${db.weight} 倍。换菜和抽卡同步生效。</p>
 <input type="range" min="1" max="10" value="${db.weight}" oninput="$('#weight').textContent=this.value+' 倍'" onchange="db.weight=+this.value;save();settings()"><b id="weight">${db.weight} 倍</b></section>
 <section><div class="row"><h3>偏好标签</h3>${chip('＋ 新增','labelBox()')}</div><p>点击标签修改或删除</p><div class="wrap">${db.labels.map((t,i)=>chip(esc(t),'labelBox('+i+')')).join('')}</div></section>
 `
}
function labelBox(i=-1){
 box(`<h3>${i<0?'新增':'编辑'}标签</h3><input maxlength="20" id="labelName" placeholder="例如 减脂餐" value="${esc(db.labels[i]||'')}"><div class="row"><button onclick="closeBox()">取消</button>${i<0?'':'<button class="danger" onclick="deleteLabel('+i+')">删除</button>'}${chip('保存','setLabel('+i+')',true)}</div>`)
 $('#labelName').focus()
}
function setLabel(i){
 const s=$('#labelName').value.trim()
 if(!s||db.labels.some((t,j)=>t===s&&i!==j))return info('请填写不重复的标签名')
 if(i<0)db.labels.push(s);else db.labels[i]=s
 if(save()&&page===4&&i<0)draft.tags.push(db.labels.length-1)
 closeBox();render()
}
function deleteLabel(i){
 ask('将从所有菜品移除此标签，确认删除？',()=>{
 db.labels.splice(i,1)
 for(let d of db.dishes.concat(db.trash))d.tags=d.tags.filter(x=>x!==i).map(x=>x>i?x-1:x)
 tag=-1;preferences.fill(-1);save();settings()
 })
}
function summary(db,key,days,id){
 const dates=Object.keys(db.history).filter(k=>k<=key&&(!days||k>=date(new Date(key+'T12:00:00'),1-days))).sort()
 let completed=0,mealCount=0,recommended=0,matched=0,categories=new Map(),total=0,scheduled=0,full=0,streak=0,longest=0,slots=[0,0,0],week=Array(7).fill(0),rank=new Map(),active=[]
 for(let k of dates){
  let count=0,finished=0
  db.history[k].forEach((m,i)=>{
   let eaten=false
   m.forEach(r=>{
   if(!r||(id&&id!==r.id))return
   scheduled++;if(r.auto){recommended++;if(r.ate)matched++}
   if(!r.ate)return
   total++;eaten=true
   categories.set(r.cat||'未分类',(categories.get(r.cat||'未分类')||0)+1)
   let row=rank.get(r.id)||{id:r.id,n:0}
   row.name=r.name;row.n++;rank.set(r.id,row)
   })
   if(eaten&&!m.some(r=>r.editing)&&(m.every(r=>r.ate)||m.some(r=>r.done))){completed++;finished++}
   if(eaten){mealCount++;count++;slots[i]++;week[new Date(k+"T12:00:00").getDay()]++}
  })
  if(finished===3)full++
  if(count){
   streak=active.at(-1)===date(new Date(k+'T12:00:00'),-1)?streak+1:1
   longest=Math.max(streak,longest);active.push(k)
  }
 }
 return {completed,mealCount,categories,recommended,matched,total,scheduled,full,slots,week,active,longest,rank:[...rank.values()].sort((a,b)=>b.n-a.n)}
}
function bars(labels,values){
 return labels.map((s,i)=>`<div class="row meter"><span>${s}</span><progress value="${values[i]}" max="${Math.max(1,...values)}"></progress><b>${values[i]}</b></div>`).join('')
}
function detail(id){
 let s=summary(db,key,0,id),recent=summary(db,key,30,id)
 return `<section><h3>这道菜的饮食记录</h3><p>累计吃过 ${s.total} 次 · 近 30 天 ${recent.total} 次</p><p>入选每日菜单 ${s.scheduled} 餐 · 共吃过 ${s.active.length} 天</p>${bars(meals,s.slots)}<p>最近吃过　${s.active.slice(-5).reverse().join('、')||'尚未打卡'}</p></section>`
}
function statistics(){
 const s=summary(db,key,period)
 const metrics=[[s.completed,'已完成餐数'],[s.mealCount-s.completed,'进行中餐数'],[s.total,'已吃菜品次数'],[s.mealCount?(s.total/s.mealCount).toFixed(1):0,'平均每餐道数'],[s.recommended?Math.round(s.matched*100/s.recommended)+'%':'—','推荐食用率'],[s.active.length,'打卡天数'],[s.rank.length,'吃过的菜'],[s.full,'三餐完成天数'],[s.longest,'最长连续天数'],[s.scheduled?Math.round(s.total*100/s.scheduled)+'%':'—','菜单打卡率']]
 main.innerHTML=`<header><h1>饮食统计</h1></header><div class="wrap">${[7,30,90,0].map(n=>chip(n?'近 '+n+' 天':'全部','period='+n+';statistics()',period===n)).join('')}</div>
 ${reportTools()}${nutritionPanel()}
 <section><div class="metrics">${metrics.map(([v,t])=>`<div><h2>${v}</h2><small>${t}</small></div>`).join('')}</div><p class="muted">打卡率按保留的 ${s.scheduled} 道菜计算。推荐食用率仅统计其中 ${s.recommended} 道随机推荐。</p></section>
 <section><h3>三餐分布</h3>${bars(meals,s.slots)}</section>
 <section><h3>分类占比</h3>${bars([...s.categories].map(([c,n])=>esc(c)+" "+Math.round(100*n/s.total)+"%"),[...s.categories.values()])}</section><section><h3>常吃榜</h3>${s.rank.map((r,j)=>`<div class="row"><button onclick="edit(${r.id})" ${dish(r.id)?'':'disabled'}>${j+1}　${esc(dish(r.id)?.name||r.name)}</button><b>${r.n} 次</b></div>`).join('')||'<p>打卡后即可查看常吃的菜</p>'}</section>
 <section><h3>一周各日打卡餐数</h3>${bars([...'日一二三四五六'].map(x=>'周'+x),s.week)}</section>`
}
if(typeof module!=='undefined')module.exports={summary}