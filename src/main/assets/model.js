const kitchen=typeof module!=='undefined'?require('./kitchen'):{smartPick,smartWeight,validKitchen}
const placeTools=typeof module!=='undefined'?require('./places'):{validPlaces}
const meals=['早餐','午餐','晚餐'], tags=['清淡','香辣','快手','外食','家常','甜口']
function date(d=new Date(),offset=0){
 let t=new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset,12)
 return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')
}
function fresh(){
 return {version:1,days:3,history:{},dishes:[]}
}

const defaults=['主食','荤菜','素菜','汤类','饮品','水果','小吃','套餐']
function upgrade(o){
 o.places??=[]
 o.sourceMode??=0
 o.mealSource??=[0,0,0]
 o.mealDistance??=[0,0,0]
 o.locationPresets??=[]
 o.stock??=[]
 o.trash??=[]
 o.smart??=true
 o.freshBoost??=2
 o.labels??=tags.slice()
 o.weight??=2
 o.capacity??=1024
 o.dataCap??=1024
 delete o.mode
 delete o.autoCustom
 o.autoFold??=true
 o.rerollConfirm??=true
 o.ratios??=[30,40,30]
 o.goals??={}
 for(const d of o.dishes){
  if(!o.energyVersion&&d.calories===0)d.calories=null
  Object.assign(d,serving(d))
 }
 o.energyVersion=1
 o.calorieTarget??=0
 o.calorieTolerance??=15
 if(!Array.isArray(o.folds))o.folds=[]
 o.groups??=[]
 o.randomSets??=[false,false,false]
 o.categories??=defaults.slice()
 o.plans??=[[''],[''],['']]
 if(o.version===1){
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
function item(d,auto=false,slot='',variant=null){
 const v=variant||(d.venues||[]).find(x=>x.placeId===d.placeId)||null
 return {food:serving(v||d),id:d.id,name:d.name,cat:d.cat||'',lock:false,ate:false,auto,slot,source:v?'dining':'homemade',placeId:v?.placeId||null,price:v?.price??null,listedCalories:v?.calories??null}
}
function options(db,key,i,{tag=-1,fav=false,cat='',avoid=true,exclude=[],skip=[],allowExisting=false,source=0,maxDistance=0,origin=null}={}){
 const day=db.history[key]||[[],[],[]]
 let pool=db.dishes.filter(d=>(!fav||d.fav)&&(source!==0?((source===1&&d.homemade)||(source===2&&d.venues?.length)):true)&&(i<0||d.slots.includes(i))&&(tag<0||d.tags.includes(tag))&&(!cat||d.cat===cat)&&!(source===2&&maxDistance&&origin&&!(d.venues||[]).some(v=>{const p=db.places.find(x=>x.id===v.placeId);return p?.point&&straightDistance(origin,p.point)<=maxDistance}))&&!exclude.includes(d.id)&&(allowExisting||!day[i]?.some(r=>r.id===d.id)))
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
 if(db.calorieTarget)return fitPlan(db,key,i,pref,keep,unused.sort((a,b)=>Number(!a)-Number(!b)),old)
 const skip=old.map(r=>r.id)
 let missed=0
 for(const cat of unused.sort((a,b)=>Number(!a)-Number(!b))){
  const d=kitchen.smartPick(db,key,options(db,key,i,{...pref,skip,cat}))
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
  if(!m||db.calorieTarget)continue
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
  const g=chooseGroup(db,key,i,pref),old=db.history[key][i]
  if(g&&applySet(db,key,g,true)){
   const group=db.history[key][i],score=mealScore(group,targetFor(db,i))
   if(!db.calorieTarget||(!score[0]&&score[1]<=targetFor(db,i)*db.calorieTolerance/100))return 0
   db.history[key][i]=old
   const gaps=roll(db,key,i,pref,plan)
   if(gaps||compareScore(score,mealScore(db.history[key][i],targetFor(db,i)))<=0)db.history[key][i]=group
   return 0
  }
 }
 return roll(db,key,i,pref,plan)
}
function startDay(db,key){
 if(!db.goals[key])saveGoal(db,key)
 if(db.history[key]){
  const byId=new Map(db.dishes.map(d=>[d.id,d]))
  for(const r of db.history[key].flat())if(!r.ate&&!r.food)r.food=serving(byId.get(r.id))
  return
 }
 db.history[key]=[[],[],[]]
 meals.forEach((_,i)=>recommend(db,key,i))
}
function valid(o){
 const checkCrop=typeof module!=='undefined'?require('./crop').validCrop:validCrop
 const id=Number.isSafeInteger,str=x=>typeof x==='string',bool=x=>typeof x==='boolean'
 const list=(a,n)=>Array.isArray(a)&&a.every(i=>id(i)&&i>=0&&i<n)
 const arr=(a,f)=>Array.isArray(a)&&a.every(f)
 const cap=n=>id(n)&&n>=0&&n<=65536
 if(!o||![1,2].includes(o.version))return false
 upgrade(o)
 if(!Array.isArray(o.trash)||!Array.isArray(o.dishes)||!o.history)return false
 if(o.trash.length&&!valid({...o,trash:[],dishes:o.dishes.concat(o.trash)}))return false
 return placeTools.validPlaces(o)&&validGoals(o)&&arr(o.labels,t=>str(t)&&t.trim()&&t.length<=40)&&cap(o.capacity)&&cap(o.dataCap)&&id(o.weight)&&o.weight>=1&&o.weight<=10&&id(o.calorieTarget)&&o.calorieTarget>=0&&o.calorieTarget<=10000&&id(o.calorieTolerance)&&o.calorieTolerance<=100&&
 bool(o.rerollConfirm)&&bool(o.autoFold)&&arr(o.folds,x=>x===null||bool(x))&&arr(o.categories,str)&&arr(o.plans,a=>arr(a,str)&&a.length<=100)&&o.plans.length===3&&
 arr(o.randomSets,bool)&&o.randomSets.length===3&&arr(o.groups,g=>str(g.name)&&[0,1,2].includes(g.i)&&arr(g.ids,id))&&[0,3,5,7].includes(o.days)&&Array.isArray(o.dishes)&&
 new Set(o.dishes.map(d=>d.id)).size===o.dishes.length&&o.dishes.every(d=>id(d.id)&&d.id>0&&str(d.name)&&d.name.trim()&&str(d.note)&&str(d.cat)&&validServing(d)&&(d.crop===undefined||checkCrop(d.crop))&&bool(d.fav)&&list(d.slots,3)&&d.slots.length&&list(d.tags,o.labels.length)&&
 (d.pic===null||(id(d.pic)&&d.pic>=0&&d.pic<9)||(str(d.pic)&&(/^[a-f0-9]{64}[.]jpg$/.test(d.pic)||/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(d.pic)))))&&
 o.history&&Object.getPrototypeOf(o.history)===Object.prototype&&Object.entries(o.history).every(([k,a])=>/^\d{4}-\d\d-\d\d$/.test(k)&&Array.isArray(a)&&a.length===3&&a.every(m=>arr(m,r=>id(r.id)&&str(r.name)&&str(r.cat)&&bool(r.ate)&&bool(r.lock)&&(r.food===undefined||validServing(r.food)))))&&kitchen.validKitchen(o)&&(typeof module!=='undefined'?require('./places').validPlaces(o):validPlaces(o))
}
if(typeof module!=='undefined')module.exports={serving,energy,energyStats,saveGoal,statusOf,setEaten,selectDish,complete,setCandidates,applySet,recommend,upgrade,pick,fresh,date,options,item,roll,startDay,valid}
// Compare complete plates, including locked items and recorded portions.
function mealScore(records,target){
 const v=intake(records)
 return [v.missing,Math.abs(v.total-target)]
}
function compareScore(a,b){return a[0]-b[0]||a[1]-b[1]}
function closestChoices(pool,score){
 let best,result=[]
 for(const d of pool){
  const s=score(d),order=best?compareScore(s,best):-1
  if(order<0){result=[];best=s}
  if(order<=0)result.push(d)
 }
 return result
}
function excess(o,i,total){
 const target=targetFor(o,i),delta=Math.abs(Math.round((total-target)*100))
 return delta<=Math.round(target*o.calorieTolerance)?0:delta
}
function selectDish(o,i,pool,rest,k=date()){
 if(!o.calorieTarget||i<0)return kitchen.smartPick(o,k,pool)
 const base=intake(rest).total
 return kitchen.smartPick(o,k,closestChoices(pool,d=>[Number(d.calories==null),excess(o,i,base+(energy(serving(d))??0))]))
}
function chooseGroup(o,k,i,pref){
 let pool=setCandidates(o,k,i,pref)
 if(o.calorieTarget){
  const kept=o.history[k][i].filter(r=>r.ate||r.lock)
  const byId=new Map(o.dishes.map(d=>[d.id,d]))
  pool=closestChoices(pool,g=>{
   const added=g.ids.filter(id=>!kept.some(r=>r.id===id)).map(id=>item(byId.get(id)))
   const v=intake(kept.concat(added))
   return [v.missing,excess(o,i,v.total)]
  })
  for(let n=0;n<=o.days;n++){
   const previous=o.history[date(new Date(k+'T12:00:00'),-n)]?.[i]
   const fresh=pool.filter(g=>!g.ids.every(id=>previous?.some(r=>r.id===id)))
   if(fresh.length)pool=fresh
  }
 }
 return kitchen.smartPick(o,k,pool)
}
// Keep the search bounded for large recipe libraries.
function fitPlan(o,k,i,pref,keep,slots,old){
 const pools=new Map(),target=targetFor(o,i)
 const seen=new Set(old.map(r=>r.id))
 const recent=new Set(o.history[k].flat().map(r=>r.id))
 for(let n=1;n<=o.days;n++){
  const day=o.history[date(new Date(k+'T12:00:00'),-n)]
  day?.flat().forEach(r=>recent.add(r.id))
 }
 const base=intake(keep)
 let states=[{items:keep,total:base.total,unknown:base.missing,gaps:0,cost:0}]
 const width=slots.length>12?8:64
 slots.forEach((cat,index)=>{
  if(!pools.has(cat))pools.set(cat,options(o,k,i,{...pref,cat,avoid:false}).map(d=>({d,n:energy(serving(d)),weight:kitchen.smartWeight(o,k,d)})))
  const next=[],remaining=slots.length-index
  const compare=(a,b)=>a.gaps-b.gaps||a.unknown-b.unknown||
   (remaining===1?excess(o,i,a.total)-excess(o,i,b.total):(a.delta||0)-(b.delta||0))||a.cost-b.cost
  for(const state of states){
   const used=new Set(state.items.map(r=>r.id))
   const pool=pools.get(cat).filter(x=>!used.has(x.d.id))
   if(!pool.length){
    const r=old.find(r=>(!cat||cat===r.cat)&&!used.has(r.id))
    next.push({...state,gaps:state.gaps+1,items:r?state.items.concat(r):state.items,total:state.total+(energy(r?.food)||0),unknown:state.unknown+Number(!!r&&energy(r.food)===null)})
    continue
   }
   const share=(target-state.total)/remaining
   for(const {d,n,weight} of pool){
    const cost=state.cost+Number(seen.has(d.id))*4+Number(recent.has(d.id))*2+Math.random()/weight
    if(next.length>=2048){next.sort(compare);next.length=width}
    next.push({items:state.items.concat(item(d,true,cat)),total:state.total+(n??0),unknown:state.unknown+Number(n===null),gaps:state.gaps,cost,delta:Math.abs((n??0)-share)})
   }
  }
  next.sort(compare)
  states=next.slice(0,width)
 })
 o.history[k][i]=states[0].items
 return states[0].gaps
}

// A missing value is distinct from a recorded zero.
function serving(d={}){
 return {calories:d.calories??null,grams:d.grams??false,amount:d.amount??(d.grams?100:1)}
}
function validServing(f){
 return f && typeof f.grams==='boolean' && Number.isFinite(f.amount)&&f.amount>0&&f.amount<=10000 &&
 (f.calories===null||Number.isFinite(f.calories)&&f.calories>=0&&f.calories<=10000)
}
function energy(f){
 return f?.calories==null?null:Math.round(f.calories*f.amount*(f.grams?1:100))/100
}
function intake(records){
 let total=0,missing=0
 for(const r of records){
  const n=energy(r.food)
  if(n===null)missing++
  else total+=n
 }
 return {total:Math.round(total*100)/100,missing}
}
function setEaten(r,ate,d){
 if(ate&&!r.ate)r.food=serving(d)
 if(!ate)r.food=serving(d)
 r.ate=ate
}
function saveGoal(o,k){
 o.goals[k]={target:o.calorieTarget,tolerance:o.calorieTolerance,ratios:o.ratios.slice()}
}
function validRatio(a){
 return Array.isArray(a)&&a.length===3&&a.every(x=>Number.isInteger(x)&&x>=0)&&a.reduce((a,b)=>a+b,0)===100
}
function validGoals(o){
 return validRatio(o.ratios)&&o.goals&&Object.getPrototypeOf(o.goals)===Object.prototype&&
 Object.entries(o.goals).every(([k,g])=>/^\d{4}-\d\d-\d\d$/.test(k)&&g&&validRatio(g.ratios)&&Number.isInteger(g.target)&&g.target>=0&&g.target<=10000&&Number.isInteger(g.tolerance)&&g.tolerance>=0&&g.tolerance<=100)
}
function targetFor(o,i){
 return o.calorieTarget*o.ratios[i]/100
}
function statusOf(n,target,tolerance){
 if(!target)return '未设目标'
 const delta=Math.round((n-target)*100)
 return Math.abs(delta)<=Math.round(target*tolerance)?'达标':delta>0?'超出目标':'低于目标'
}
function energyStats(o,end,days){
 const begin=days?date(new Date(end+'T12:00:00'),1-days):''
 const rows=[],slots=[0,0,0],rank=new Map()
 let total=0,missing=0,full=0,sum=0,eligible=0,hits=0
 for(const k of Object.keys(o.history).sort()){
  if(k<begin||k>end)continue
  const day=o.history[k],goal=o.goals[k],eaten=day.flat().filter(r=>r.ate)
  const v=intake(eaten),ready=day.every(complete)&&!v.missing
  total+=v.total;missing+=v.missing
  if(ready){
   full++;sum+=v.total
   if(goal?.target){
    eligible++
    if(statusOf(v.total,goal.target,goal.tolerance)==='达标')hits++
   }
  }
  rows.push({k,...v,ready,goal,has:eaten.length>v.missing})
  day.forEach((meal,i)=>meal.forEach(r=>{
   if(!r.ate||energy(r.food)===null)return
   const n=energy(r.food),entry=rank.get(r.id)||{total:0}
   slots[i]+=n;entry.total+=n;entry.name=r.name;rank.set(r.id,entry)
  }))
 }
 return {rows,slots,total,missing,full,average:full?sum/full:null,eligible,hits,rank:[...rank.values()].sort((a,b)=>b.total-a.total)}
}
