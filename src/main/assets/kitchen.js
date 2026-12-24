// Ingredient quantities are expressed in the stock item's unit per default plate.
const qty=n=>Math.round(n*1000)/1000
function ingredientsOf(d){return d?.homemade?d.ingredients||[]:[]}
function needsFor(o,records){
 const needs=new Map()
 for(const r of records){
  if(r.ate)continue
  const d=o.dishes.find(x=>x.id===r.id)
  for(const a of ingredientsOf(d))needs.set(a.id,qty((needs.get(a.id)||0)+a.amount))
 }
 return needs
}
function shortages(o,records,k){
 const needs=needsFor(o,records)
 return o.stock.map(s=>({...s,missing:qty((needs.get(s.id)||0)-(s.expiry&&s.expiry<k?0:s.amount))})).filter(s=>s.missing>0)
}
function applyStock(o,k,previous){
 const missing=[]
 for(const [i,meal] of o.history[k].entries()){
  for(const r of meal){
   const old=previous[i].find(x=>x.id===r.id)
   if(!r.ate&&!old?.ate)continue
   if(r.ate&&old?.ate&&r.food?.amount===old.food?.amount&&r.food?.grams===old.food?.grams)continue
   const d=o.dishes.find(x=>x.id===r.id)
   const list=old?.usage||ingredientsOf(d).map(a=>({...a,base:d.amount,grams:d.grams,taken:0}))
   delete r.usage
   if(!list.length)continue
   if(r.ate)r.usage=[]
   for(const a of list){
    const s=o.stock.find(x=>x.id===a.id)
    if(!s)continue
    const need=r.ate?qty(a.amount*(r.food?.grams===a.grams?r.food.amount/a.base:1)):0
    // Decreases refund only previously deducted units. Repeated edits never consume a prior shortage.
    const delta=qty(need-(a.required||0))
    const change=delta>0?Math.min(delta,s.expiry&&s.expiry<k?0:s.amount):Math.max(0,Math.min(a.taken,need))-a.taken
    const taken=qty(a.taken+change)
    s.amount=qty(s.amount-change)
    if(r.ate){
     r.usage.push({...a,required:need,taken})
     if(need>taken)missing.push(s.name+' 缺 '+qty(need-taken)+s.unit)
    }
   }
  }
 }
 return missing
}
function trackSwaps(o,k,previous){
 if(!o.smart)return
 if(o.skips?.day!==k)o.skips={day:k,counts:{}}
 for(const [i,m] of previous.entries())for(const r of m){
  if(!r.ate&&!r.lock&&r.auto&&!o.history[k][i].some(x=>x.id===r.id))
   o.skips.counts[r.id]=(o.skips.counts[r.id]||0)+1
 }
}
function smartWeight(o,k,d){
 let n=d.fav?o.weight:1
 if(!o.smart)return n
 if(o.skips?.day===k)n/=1+Math.min(8,o.skips.counts[d.id]||0)
 n*=d.priority??1
 const list=ingredientsOf(d)
 if(list.length){
  let soon=false
  for(const a of list){
   const s=o.stock.find(x=>x.id===a.id)
   if(!s||s.amount<a.amount||s.expiry&&s.expiry<k)return n*.35
   if(s.expiry&&Date.parse(s.expiry)-Date.parse(k)<=259200000)soon=true
  }
  n*=soon?o.freshBoost*2:o.freshBoost
 }
 return n
}
function smartPick(o,k,pool){
 const weights=pool.map(d=>d.ids?d.ids.reduce((v,id)=>v+smartWeight(o,k,o.dishes.find(x=>x.id===id)),0)/d.ids.length:smartWeight(o,k,d))
 let ticket=Math.random()*weights.reduce((a,b)=>a+b,0)
 return pool.find((d,i)=>(ticket-=weights[i])<0)
}
function validKitchen(o){
 const id=n=>Number.isSafeInteger(n)&&n>0,amount=n=>Number.isFinite(n)&&n>=0&&n<=1e12
 const lines=(a,used=false)=>Array.isArray(a)&&a.every(x=>x&&id(x.id)&&amount(x.amount)&&x.amount>0&&
  (!used||(amount(x.taken)&&amount(x.required)&&x.taken<=x.required&&amount(x.base)&&x.base>0&&typeof x.grams==='boolean')))
 if(o.skips&&(!o.skips.counts||typeof o.skips.counts!=='object'||!Object.values(o.skips.counts).every(n=>Number.isSafeInteger(n)&&n>=0)))return false
 return typeof o.smart==='boolean'&&[1,2,3,4,5].includes(o.freshBoost)&&Array.isArray(o.stock)&&
  o.stock.every(s=>s&&id(s.id)&&typeof s.name==='string'&&typeof s.unit==='string'&&amount(s.amount)&&typeof s.expiry==='string'&&(!s.expiry||/^\d{4}-\d\d-\d\d$/.test(s.expiry)))&&
  new Set(o.stock.map(s=>s.id)).size===o.stock.length&&
  o.dishes.every(d=>(d.priority===undefined||[.5,1,2,3].includes(d.priority))&&(d.steps===undefined||typeof d.steps==='string')&&
   (!d.ingredients||lines(d.ingredients)&&d.ingredients.every(a=>o.stock.some(s=>s.id===a.id))))&&
  Object.values(o.history).every(day=>day.flat().every(r=>!r.usage||lines(r.usage,true)))
}
if(typeof module!=='undefined')module.exports={trackSwaps,applyStock,smartPick,smartWeight,validKitchen,shortages,needsFor}
