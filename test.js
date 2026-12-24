const assert=require('node:assert/strict')
const {upgrade,fresh,pick,options,item,roll,startDay,date,valid}=require('./src/main/assets/model')
global.date=date
const {summary}=require('./src/main/assets/extras')
const k='2026-01-01',db=upgrade(fresh())
assert.equal(db.dishes.length,0)
for(let i=0;i<11;i++)db.dishes.push({id:i+1,name:'菜'+i,pic:null,slots:[i%3],tags:[0],note:'',cat:i<3?'主食':i<6?'小吃':'',calories:100,fav:false})
assert.equal(db.capacity,1024)
assert.equal(db.dataCap,1024)
assert.equal(date(new Date(2026,0,1),-1),'2025-12-31')
assert(valid(db))
const old=fresh()
old.history[k]=[{id:1,ate:true,lock:true,name:'原菜单'},null,null]
assert(valid(old))
assert.equal(old.history[k][0][0].name,'原菜单')
assert.equal(old.history[k][0][0].ate,true)
db.plans[0]=['主食','主食','']
startDay(db,k)
const day=db.history[k]
assert.equal(new Set(day[0].map(r=>r.id)).size,2)
assert.equal(day[0].filter(r=>r.cat==='主食').length,1)
day[0][0].lock=true
day[0][1].ate=true
const ids=day[0].map(r=>r.id)
roll(db,k,0)
assert(day[0].some(r=>r.id===ids[0]&&r.lock))
assert(day[0].some(r=>r.id===ids[1]&&r.ate))
day[0][0].ate=true
const s=summary(db,k,7)
assert.equal(s.total,2)
assert.equal(s.mealCount,1)
assert.equal(s.full,0)
assert.equal(s.slots[0],1)
assert.equal(s.matched,2)
db.mode=1
startDay(db,'2026-01-02')
assert(db.history['2026-01-02'].some(m=>m.length))
db.history['2026-01-02']=[[],[],[]]
db.dishes[0].fav=true
assert.deepEqual(options(db,'2026-01-02',0,{fav:true}).map(d=>d.id),[1])
assert.equal(pick(db.dishes.slice(0,2),2,()=>0.66).id,1)
assert.equal(pick(db.dishes.slice(0,2),2,()=>0.67).id,2)
assert(valid(JSON.parse(JSON.stringify(db))))
assert(!valid({...db,days:9}))
assert(!valid({...db,dishes:[{...db.dishes[0],pic:'invalid'}]}))
console.log('Migration, planning, check-ins and recommendation tests passed')
const {applySet,complete,setCandidates}=require('./src/main/assets/model')
const test=upgrade(fresh());test.dishes=db.dishes.map(d=>({...d,slots:[0,1,2]}))
test.mode=1;test.autoCustom=true
test.groups=[{i:1,name:'五道菜',ids:[4,5,6,7,9]}]
test.randomSets[1]=true
startDay(test,k)
const lunch=test.history[k][1]
assert.equal(lunch.length,5)
assert.equal(complete(lunch),false)
lunch[0].ate=true
assert.equal(complete(lunch),false)
assert.equal(summary(test,k,7).completed,0)
lunch.forEach(r=>r.done=true)
assert(complete(lunch))
assert.equal(summary(test,k,7).total,1)
assert.equal(summary(test,k,7).completed,1)
assert.equal(applySet(test,k,test.groups[0],true),false)
lunch.forEach(r=>{r.done=false;r.ate=true})
assert(complete(lunch))
assert.equal(setCandidates(test,k,1,{fav:true}).length,0)
assert.equal(setCandidates(test,k,0).length,0)
assert.equal(applySet(test,k,{i:1,ids:[4,999]},false),false)
assert(valid(JSON.parse(JSON.stringify(test))))
console.log('Set menu and partial check-in tests passed')
const locked=JSON.stringify(lunch)
roll(test,k,1)
assert.equal(JSON.stringify(test.history[k][1]),locked)
assert.equal(test.autoFold,true)
lunch.forEach(r=>r.editing=true)
assert.equal(complete(lunch),false)
lunch.forEach(r=>r.editing=false)
test.folds=[true,null,false]
test.foldDate=k
assert(valid(JSON.parse(JSON.stringify(test))))
console.log('Completed meal protection and fold state passed')
{
const {energy,energyStats,saveGoal,statusOf,setEaten,selectDish,recommend}=require('./src/main/assets/model')
const oldData=JSON.parse(JSON.stringify(test))
delete oldData.energyVersion
delete oldData.dishes[0].calories
oldData.dishes[1].calories=0
assert(valid(oldData))
assert.equal(oldData.dishes[0].calories,null)
assert.equal(oldData.dishes[1].calories,null)
assert.equal(energy({grams:true,amount:150,calories:116}),174)
assert.equal(energy({grams:false,amount:1.5,calories:70}),105)
assert.equal(statusOf(1801,1800,0),'超出目标')
assert.equal(statusOf(1620,1800,10),'达标')
assert.equal(statusOf(1980,1800,10),'达标')
const diet=upgrade(fresh())
diet.calorieTarget=1800;diet.calorieTolerance=0
diet.dishes=[200,520,540,null,0].map((calories,i)=>({...test.dishes[i],id:i+1,calories,grams:false,amount:1,cat:''}))
diet.plans[1]=['','']
startDay(diet,k)
const day=diet.history[k]
assert.deepEqual(day[1].map(r=>r.id).sort(),[1,2])
assert.equal(day[0][0].id,3)
assert.equal(selectDish(diet,1,diet.dishes,[item(diet.dishes[0])]).id,2)
day[1][0].lock=true
const kept=day[1][0]
recommend(diet,k,1)
assert(day[1].includes(kept))
for(const r of day.flat())setEaten(r,true,diet.dishes[r.id-1])
diet.dishes[0].calories=900
diet.calorieTarget=1000
startDay(diet,'2026-01-02')
let report=energyStats(diet,'2026-01-02',7)
assert.equal(report.hits,1)
assert.equal(report.average,1800)
assert.deepEqual(report.slots,[540,720,540])
assert.equal(report.rank[0].total,1080)
delete kept.food
report=energyStats(diet,k,7)
assert.equal(report.missing,1)
assert.equal(report.full,0)
assert.equal(report.eligible,0)
assert.equal(report.average,null)
kept.food={calories:0,amount:1,grams:false}
assert.equal(energyStats(diet,k,7).missing,0)
assert(valid(JSON.parse(JSON.stringify(diet))))
assert(!valid({...diet,ratios:[0,30,30]}))
assert.equal(diet.goals[k].target,1800)
console.log('Energy migration, meal targets, portions and historical statistics passed')
}

{
 const {recommend,energyStats}=require('./src/main/assets/model')
 const menu=upgrade(fresh())
 menu.calorieTarget=1800
 menu.dishes=[540,550,null].map((calories,n)=>({...test.dishes[n],calories,amount:1,grams:false}))
 startDay(menu,k)
 const previous=menu.history[k][0][0]
 recommend(menu,k,0)
 assert.notEqual(menu.history[k][0][0].id,previous.id)
 assert.notEqual(menu.history[k][0][0].food.calories,null)
 menu.calorieTolerance=0
 recommend(menu,k,0)
 assert.equal(menu.history[k][0][0].food.calories,540)
 menu.plans[0]=['','','']
 recommend(menu,k,0)
 assert.equal(menu.history[k][0].length,3)
 menu.history[k][0].forEach(r=>r.ate=true)
 assert.equal(energyStats(menu,k,7).missing,1)
 menu.history[k][0][2].ate=false
 menu.history[k][0].forEach(r=>r.done=true)
 assert(complete(menu.history[k][0]))
 const g={i:1,name:'套餐',ids:[menu.dishes[2].id]}
 menu.groups=[g];menu.randomSets[1]=true
 recommend(menu,k,1)
 assert.equal(menu.history[k][1][0].food.calories,550)
 console.log('Target tolerance, fallback and set selection passed')
}

{
 const {geometry,initialCrop,frameFor,validCrop,rotateFrame}=require('./src/main/assets/crop')
 const c={base:initialCrop(),wide:{...initialCrop(),z:2,x:.25}}
 assert.equal(frameFor(c,'square'),c.base)
 assert.equal(frameFor(c,'wide').z,2)
 assert(validCrop(c))
 assert(!validCrop({base:{...c.base,z:0}}))
 for(const turn of [0,1,2,3])for(const x of [0,.5,1])for(const [w,h] of [[300,145],[106,106],[125,106]]){
  const g=geometry(w,h,500,900,{...c.base,turn,x,y:x})
  assert(g.left-g.W/2<.001&&g.top-g.H/2<.001)
  assert(g.left+g.W/2>=w-.001&&g.top+g.H/2>=h-.001)
 }
 const f={...c.wide,flip:true}
 for(let i=0;i<4;i++)rotateFrame(f)
 assert.deepEqual(f,{...c.wide,flip:true})
 const copy=JSON.parse(JSON.stringify(db))
 copy.dishes[0].crop=c
 assert(valid(copy))
 copy.dishes[0].crop.wide.turn=99
 assert(!valid(copy))
 console.log('Crop geometry, rotation, inheritance and backup validation passed')
}
