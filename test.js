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