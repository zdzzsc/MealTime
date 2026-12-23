const assert=require('node:assert/strict')
const {upgrade,fresh,pick,options,item,roll,startDay,date,valid}=require('./src/main/assets/model')
global.date=date
const {summary}=require('./src/main/assets/extras')
const k='2026-01-01',db=upgrade(fresh())
assert.equal(db.capacity,1024)
assert.equal(db.dataCap,1024)
assert.equal(date(new Date(2026,0,1),-1),'2025-12-31')
assert(valid(db))
const old=fresh()
old.history[k]=[{id:1,ate:true,lock:true,name:'原菜单'},null,null]
assert(valid(old))
assert.equal(old.history[k][0][0].name,'原菜单')
assert.equal(old.history[k][0][0].ate,true)
db.plans[0]=['主食','主食','小吃']
startDay(db,k)
const day=db.history[k]
assert.equal(new Set(day[0].map(r=>r.id)).size,3)
assert.equal(day[0].filter(r=>r.cat==='主食').length,2)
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
assert.deepEqual(db.history['2026-01-02'],[[],[],[]])
db.dishes[0].fav=true
assert.deepEqual(options(db,'2026-01-02',0,{fav:true}).map(d=>d.id),[1])
assert.equal(pick(db.dishes.slice(0,2),2,()=>0.66).id,1)
assert.equal(pick(db.dishes.slice(0,2),2,()=>0.67).id,2)
assert(valid(JSON.parse(JSON.stringify(db))))
assert(!valid({...db,days:9}))
assert(!valid({...db,dishes:[{...db.dishes[0],pic:'invalid'}]}))
console.log('Migration, planning, check-ins and recommendation tests passed')