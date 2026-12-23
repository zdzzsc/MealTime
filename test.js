const assert=require('node:assert/strict')
const {date,fresh,fill,valid,options}=require('./src/main/assets/model')
const db=fresh(),k='2026-01-01'
assert.equal(date(new Date(2026,0,1),-1),'2025-12-31')
assert.equal(fill(db,k),3)
const day=db.history[k]
assert.equal(new Set(day.map(r=>r.id)).size,3)
day[0].ate=true;day[1].lock=true
const old=day.slice()
assert.equal(fill(db,k),1)
assert.equal(day[0],old[0]);assert.equal(day[1],old[1]);assert.notEqual(day[2].id,old[2].id)
fill(db,k,1,2);assert.equal(day[2].id,6)
assert(valid(JSON.parse(JSON.stringify(db))))
assert(!valid({...db,days:9}))
assert(!valid({...db,dishes:[{...db.dishes[0],pic:'invalid'}]}))
fill(db,'2026-01-02')
assert.notEqual(db.history['2026-01-02'][0].id,day[0].id)
assert.equal(options(db,k,0,1).length,0)
db.dishes=[]
assert.equal(fill(db,k),0)
console.log('Meal tests passed')

const {pick,upgrade}=require('./src/main/assets/model')
const oldMenu=upgrade(fresh())
assert.equal(oldMenu.capacity,1024)
assert.equal(oldMenu.weight,2)
const pair=[{fav:true},{fav:false}]
assert.equal(pick(pair,2,()=>0.66),pair[0])
assert.equal(pick(pair,2,()=>0.67),pair[1])
assert.equal(pick(pair,1,()=>0.55),pair[1])
fill(oldMenu,k)
assert.deepEqual(options(oldMenu,k,0,-1,true),[])
oldMenu.dishes[0].fav=true
assert.equal(options(oldMenu,k,0,-1,true)[0].id,1)
oldMenu.labels.push('自定义')
oldMenu.dishes[0].tags.push(6)
assert(valid(oldMenu))
global.date=date
const {summary}=require('./src/main/assets/extras')
for(let i=0;i<8;i++){
 const key=date(new Date(2026,0,1),i)
 fill(oldMenu,key)
 oldMenu.history[key][1].ate=true
}
const stats=summary(oldMenu,'2026-01-08',7)
assert.equal(stats.total,7)
assert.equal(stats.longest,7)
assert.deepEqual(stats.slots,[0,7,0])
assert.equal(stats.scheduled,21)
assert.equal(summary(oldMenu,'2026-01-08',0).total,8)
console.log('Preferences and statistics passed')
