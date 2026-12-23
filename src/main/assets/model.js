const meals=['早餐','午餐','晚餐'], tags=['清淡','香辣','快手','外食','家常','甜口']
function date(d=new Date(),offset=0){
 let t=new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset,12)
 return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')
}
function fresh(){
 return {version:1,days:3,history:{},dishes:'鸡蛋三明治 蓝莓酸奶 葱花蛋饼 番茄牛腩饭 照烧鸡腿饭 麻婆豆腐 清炒虾仁 南瓜浓汤 番茄炒蛋'.split(' ').map((name,i)=>({
 id:i+1,name,pic:i,slots:[[0],[0],[0],[1],[1,2],[1,2],[1,2],[0,2],[1,2]][i],
 tags:[[2],[0,2,5],[2,4],[4],[3],[1,4],[0],[0,5],[2,4]][i],note:'',calories:0,fav:false}))}
}

const defaults=['主食','荤菜','素菜','汤类','饮品','水果','小吃','套餐']
function upgrade(o){
 o.labels??=tags.slice()
 o.weight??=2
 o.capacity??=1024
 o.dataCap??=1024
 o.mode??=0
 o.autoCustom??=false
 o.autoFold??=true
 o.rerollConfirm??=true
 o.calorieTarget??=0
 o.calorieTolerance??=15
 if(!Array.isArray(o.folds))o.folds=[]
 o.groups??=[]
 o.randomSets??=[false,false,false]
 o.categories??=defaults.slice()
 o.plans??=[[''],[''],['']]
 if(o.version===1){
  for(const d of o.dishes)d.calories??=0
  for(const d of o.dishes)d.cat??=['主食','小吃','主食','套餐','套餐','素菜','荤菜','汤类','素菜'][d.id-1]||''
  for(const [k,day] of Object.entries(o.history))o.history[k]=day.map(r=>r?[{...r,cat:o.dishes.find(d=>d.id===r.id)?.cat||'',auto:true}]:[])
  o.version=2
 }
 return o
}
function pick(pool,weight,random=Math.random){
 let ticket=random()*pool.reduce((n,d)=>n+(d.fav?weight:1),0)
 return pool.find(d=>(ticket-=d.fav?weight:1)<0)
}
function item(d,auto=false,slot=''){
 return {id:d.id,name:d.name,cat:d.cat||'',lock:false,ate:false,auto,slot}
}
function options(db,key,i,{tag=-1,fav=false,cat='',avoid=true,exclude=[],skip=[],allowExisting=false,calorieTarget=0,calorieTolerance=15}={}){
 const day=db.history[key]||[[],[],[]]
 let pool=db.dishes.filter(d=>(!calorieTarget||!d.calories||Math.abs(d.calories-calorieTarget)<=calorieTarget*calorieTolerance/100)&&(!fav||d.fav)&&(i<0||d.slots.includes(i))&&(tag<0||d.tags.includes(tag))&&(!cat||d.cat===cat)&&!exclude.includes(d.id)&&(allowExisting||!day[i]?.some(r=>r.id===d.id)))
 function prefer(fn){const next=pool.filter(fn);if(next.length)pool=next}
 if(!avoid)return pool
 prefer(d=>!day.flat().some(r=>r.id===d.id))
 prefer(d=>!skip.includes(d.id))
 for(let n=1;n<=db.days;n++){
  const old=db.history[date(new Date(key+'T12:00:00'),-n)]
  if(old)prefer(d=>!old.flat().some(r=>r.id===d.id))
 }
 return pool
}
function roll(db,key,i,pref={},plan=db.plans[i]){
 const day=db.history[key],old=day[i]
 if(complete(old))return 0
 const keep=old.filter(r=>r.ate||r.lock),unused=plan.slice()
 day[i]=keep
 for(const r of keep){
  let j=unused.indexOf(r.cat)
  if(j<0)j=unused.indexOf('')
  if(j>=0)unused.splice(j,1)
 }
 const skip=old.map(r=>r.id)
 let missed=0
 for(const cat of unused.sort((a,b)=>Number(!a)-Number(!b))){
  const d=pick(options(db,key,i,{...pref,skip,cat}),db.weight)
  if(d)keep.push(item(d,true,cat))
  else{
   missed++
   const fallback=old.find(r=>(!cat||r.cat===cat)&&!keep.some(k=>k.id===r.id))
   if(fallback)keep.push(fallback)
  }
 }
 return missed
}
function complete(m){
 return m.length>0&&!m.some(r=>r.editing)&&m.some(r=>r.ate)&&(m.every(r=>r.ate)||m.some(r=>r.done))
}
function setCandidates(db,key,i,{fav=false,tag=-1}={}){
 const byId=new Map(db.dishes.map(d=>[d.id,d]))
 const eligible=db.groups.filter(g=>g.i===i&&g.ids.length&&g.ids.every(id=>{
  const d=byId.get(id)
  return d?.slots.includes(i)&&(!fav||d.fav)&&(tag<0||d.tags.includes(tag))
 }))
 let candidates=eligible
 for(let n=0;n<=db.days;n++){
  const m=db.history[date(new Date(key+'T12:00:00'),-n)]?.[i]
  if(!m)continue
  const next=candidates.filter(g=>!g.ids.every(id=>m.some(r=>r.id===id)))
  if(next.length)candidates=next
 }
 return candidates.map(g=>({...g,fav:g.ids.every(id=>byId.get(id).fav)}))
}
function applySet(db,key,g,auto){
 const m=db.history[key][g.i]
 const dishes=g.ids.map(id=>db.dishes.find(d=>d.id===id))
 if(!dishes.length||complete(m)||dishes.some(d=>!d?.slots.includes(g.i)))return false
 const kept=m.filter(r=>r.ate||r.lock)
 for(const d of dishes)if(!kept.some(r=>r.id===d.id))kept.push({...item(d,auto),setName:g.name})
 db.history[key][g.i]=kept
 return true
}
function recommend(db,key,i,pref={},plan=db.plans[i]){
 if(db.randomSets[i]){
  const g=pick(setCandidates(db,key,i,pref),db.weight)
  if(g&&applySet(db,key,g,true))return 0
 }
 return roll(db,key,i,pref,plan)
}
function startDay(db,key){
 if(db.history[key])return
 db.history[key]=[[],[],[]]
 if(!db.mode||db.autoCustom)meals.forEach((_,i)=>recommend(db,key,i))
}
function valid(o){
 const id=Number.isSafeInteger,str=x=>typeof x==='string',bool=x=>typeof x==='boolean'
 const list=(a,n)=>Array.isArray(a)&&a.every(i=>id(i)&&i>=0&&i<n)
 const arr=(a,f)=>Array.isArray(a)&&a.every(f)
 const cap=n=>id(n)&&n>=0&&n<=65536
 if(!o||![1,2].includes(o.version))return false
 upgrade(o)
 return arr(o.labels,t=>str(t)&&t.trim()&&t.length<=40)&&cap(o.capacity)&&cap(o.dataCap)&&id(o.weight)&&o.weight>=1&&o.weight<=10&&id(o.calorieTarget)&&o.calorieTarget>=0&&o.calorieTarget<=10000&&id(o.calorieTolerance)&&o.calorieTolerance<=100&&
 [0,1].includes(o.mode)&&bool(o.autoCustom)&&bool(o.autoFold)&&arr(o.folds,x=>x===null||bool(x))&&arr(o.categories,str)&&arr(o.plans,a=>arr(a,str)&&a.length<=100)&&o.plans.length===3&&
 arr(o.randomSets,bool)&&o.randomSets.length===3&&arr(o.groups,g=>str(g.name)&&[0,1,2].includes(g.i)&&arr(g.ids,id))&&[0,3,5,7].includes(o.days)&&Array.isArray(o.dishes)&&
 new Set(o.dishes.map(d=>d.id)).size===o.dishes.length&&o.dishes.every(d=>id(d.id)&&d.id>0&&str(d.name)&&d.name.trim()&&str(d.note)&&str(d.cat)&&id(d.calories)&&d.calories>=0&&d.calories<=10000&&bool(d.fav)&&list(d.slots,3)&&d.slots.length&&list(d.tags,o.labels.length)&&
 (d.pic===null||(id(d.pic)&&d.pic>=0&&d.pic<9)||(str(d.pic)&&(/^[a-f0-9]{64}[.]jpg$/.test(d.pic)||/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(d.pic)))))&&
 o.history&&Object.getPrototypeOf(o.history)===Object.prototype&&Object.entries(o.history).every(([k,a])=>/^\d{4}-\d\d-\d\d$/.test(k)&&Array.isArray(a)&&a.length===3&&a.every(m=>arr(m,r=>id(r.id)&&str(r.name)&&str(r.cat)&&bool(r.ate)&&bool(r.lock))))
}
if(typeof module!=='undefined')module.exports={complete,setCandidates,applySet,recommend,upgrade,pick,fresh,date,options,item,roll,startDay,valid}