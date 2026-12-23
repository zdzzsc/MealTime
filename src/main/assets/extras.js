let originPage=0,onlyFav=false,period=30,restoring=false
function controls(){
 const used=window.Device?Device.usage()/1048576:0
 return `<section><h3>收藏优先推荐</h3><p>在符合防重复和偏好的候选中，每道收藏菜的抽取权重是普通菜的 ${db.weight} 倍。换菜和转盘同步生效。</p>
 <input type="range" min="1" max="10" value="${db.weight}" oninput="$('#weight').textContent=this.value+' 倍'" onchange="db.weight=+this.value;save();settings()"><b id="weight">${db.weight} 倍</b></section>
 <section><div class="row"><h3>偏好标签</h3>${chip('＋ 新增','labelBox()')}</div><p>点击标签修改或删除</p><div class="wrap">${db.labels.map((t,i)=>chip(esc(t),'labelBox('+i+')')).join('')}</div></section>
 <section><h3>本地容量</h3><p>已用 ${used.toFixed(2)} MB / ${db.capacity} MB · 默认 1 GB</p><progress max="${db.capacity}" value="${used}"></progress><div class="row"><input type="number" min="1" max="65536" id="capacity" value="${db.capacity}"> MB <button style="flex:none" onclick="limitSize()">保存</button></div><small>1–65536 MB，受设备可用空间限制。菜谱文字和日历合计最多 40 MB。</small></section>`
}
function limitSize(){
 let n=Number($('#capacity').value)
 if(!Number.isInteger(n)||n<1||n>65536)return info('请输入 1 到 65536 的整数')
 db.capacity=n
 if(save())info('已更新容量')
 settings()
}
function about(){
 box(`<div class="row"><h2>关于今日食光</h2><button onclick="closeBox()">关闭</button></div><p>MealTime · 版本 1.1 · zdzzsc</p>
 <p>每天零点更新三餐，关闭后下次启动自动补换。菜谱、照片和打卡仅保存在本机，卸载前请先导出备份。</p>
 <p>GitHub 项目地址</p><button style="overflow-wrap:anywhere" onclick="window.Device?Device.github():window.open(this.textContent)">https://github.com/zdzzsc/MealTime</button>`)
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
 for(let d of db.dishes)d.tags=d.tags.filter(x=>x!==i).map(x=>x>i?x-1:x)
 tag=-1;save();settings()
 })
}
function summary(db,key,days,id){
 const dates=Object.keys(db.history).filter(k=>k<=key&&(!days||k>=date(new Date(key+'T12:00:00'),1-days))).sort()
 let total=0,scheduled=0,full=0,streak=0,longest=0,slots=[0,0,0],week=Array(7).fill(0),rank=new Map(),active=[]
 for(let k of dates){
  let count=0
  db.history[k].forEach((r,i)=>{
   if(!r||(id&&id!==r.id))return
   scheduled++
   if(!r.ate)return
   count++;total++;slots[i]++;week[new Date(k+'T12:00:00').getDay()]++
   let row=rank.get(r.id)||{id:r.id,n:0}
   row.name=r.name;row.n++;rank.set(r.id,row)
  })
  if(count===3)full++
  if(count){
   streak=active.at(-1)===date(new Date(k+'T12:00:00'),-1)?streak+1:1
   longest=Math.max(streak,longest);active.push(k)
  }
 }
 return {total,scheduled,full,slots,week,active,longest,rank:[...rank.values()].sort((a,b)=>b.n-a.n)}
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
 const metrics=[[s.total,'打卡餐数'],[s.active.length,'打卡天数'],[s.rank.length,'吃过的菜'],[s.full,'三餐齐全天数'],[s.longest,'最长连续天数'],[s.scheduled?Math.round(s.total*100/s.scheduled)+'%':'—','菜单打卡率']]
 main.innerHTML=`<header><h1>饮食统计</h1></header><div class="wrap">${[7,30,90,0].map(n=>chip(n?'近 '+n+' 天':'全部','period='+n+';statistics()',period===n)).join('')}</div>
 <section><div class="metrics">${metrics.map(([v,t])=>`<div><h2>${v}</h2><small>${t}</small></div>`).join('')}</div><p class="muted">按已打卡餐次统计。打卡率以所选时段保留的 ${s.scheduled} 份菜单为分母。</p></section>
 <section><h3>三餐分布</h3>${bars(meals,s.slots)}</section>
 <section><h3>常吃榜</h3>${s.rank.map((r,j)=>`<div class="row"><button onclick="edit(${r.id})" ${dish(r.id)?'':'disabled'}>${j+1}　${esc(dish(r.id)?.name||r.name)}</button><b>${r.n} 次</b></div>`).join('')||'<p>打卡后即可查看常吃的菜</p>'}</section>
 <section><h3>一周各日打卡餐数</h3>${bars([...'日一二三四五六'].map(x=>'周'+x),s.week)}</section>`
}
if(typeof module!=='undefined')module.exports={summary}
