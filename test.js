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
