function reportTools(){
 return `<div class="wrap">${chip('饮食周报','periodReport(false)')}${chip('饮食月报','periodReport(true)')}${chip('导出统计 CSV','exportPeriod()',true)}</div>`
}
function periodReport(month,shift=0){
 const t=new Date(key+'T12:00:00')
 const from=month?date(new Date(t.getFullYear(),t.getMonth()+shift,1)):offsetDay(key,shift*7-(t.getDay()+6)%7)
 const until=month?date(new Date(t.getFullYear(),t.getMonth()+shift+1,0)):offsetDay(from,6)
 const end=until>key?key:until,days=1+(Date.parse(end)-Date.parse(from))/86400000
 const r=summary(db,end,days),s=energyStats(db,end,days)
 const title=month?'饮食月报':'饮食周报'
 const rows=[
  ['打卡天数',r.active.length+' 天'],['完整三餐',r.full+' 天'],['吃过菜品',r.rank.length+' 种'],
  ['已知摄入',kcal(s.total)],['完整日均',s.full?kcal(s.average):'—'],['目标达成',s.eligible?s.hits+' / '+s.eligible+' 天':'—'],
  ['最长连续',r.longest+' 天'],['未填热量',s.missing+' 道'],['堂食消费','¥'+moneyTotal(s.rows)]
 ]
 const names=r.rank.slice(0,3).map(a=>a.name+' × '+a.n)
 box(`<div class="row"><h2>${title}</h2><button onclick="closeBox()">关闭</button></div>
 <div class="row"><button onclick="periodReport(${month},${shift-1})">‹</button><b>${from} — ${end}</b><button ${disabled(!shift)} onclick="periodReport(${month},${shift+1})">›</button></div>
 <div class="metrics energyMetrics reportGrid">${rows.map(([label,v])=>`<div><b>${v}</b><br><small>${label}</small></div>`).join('')}</div>
 <h3>常吃的菜</h3><p>${names.map(esc).join('、')||'暂无打卡'}</p>
 <h3>三餐热量</h3>${splitChart(s)}
 <p>日均仅计三餐完成、热量完整的 ${s.full} 天。达标还需当日有目标。</p>
 <button id="saveReport" class="primary">保存报告图片</button><button id="saveCsv">导出这段时间的 CSV</button>`)
 $('#saveCsv').onclick=()=>exportPeriod(end,days)
 $('#saveReport').onclick=()=>reportImage(title,from,end,rows,names,s)
}
function exportFile(data,type){
 if(window.Device)return Device.exportStats(data,type)
 const a=document.createElement('a')
 a.href=type==='png'?data:URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}))
 a.download='今日食光-'+key+'.'+type;a.click()
 if(type==='csv')setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function reportImage(title,from,end,rows,names,s){
 const canvas=document.createElement('canvas')
 canvas.width=1000;canvas.height=1420
 const ctx=canvas.getContext('2d')
 function label(text,x,y,size,width,color='#304929'){
  ctx.fillStyle=color;ctx.font='bold '+size+'px sans-serif';ctx.fillText(text,x,y,width)
 }
 ctx.fillStyle='#fcf7ec';ctx.fillRect(0,0,1000,1420)
 ctx.fillStyle='#405d35';ctx.fillRect(0,0,1000,265)
 label('今日食光  /  '+title,65,122,60,880,'white')
 label(from+'  —  '+end,65,207,36,880,'#e8edcf')
 rows.forEach(([name,v],i)=>{
  const x=65+465*(i%2),y=350+144*Math.floor(i/2)
  label(name,x,y,30,415,'#766751');label(v,x,y+62,44,410)
 })
 label('三餐已知热量',65,950,36,800)
 let left=65
 s.slots.forEach((n,i)=>{
  const w=s.total?870*n/s.total:0
  ctx.fillStyle=['#db9235','#537945','#799bb1'][i];ctx.fillRect(left,985,w,26);left+=w
  label(meals[i]+' '+kcal(n),65+i*300,1070,28,267)
 })
 label('常吃的菜',65,1170,36,800)
 label(names.join('   ·   ')||'暂无打卡',65,1245,36,870)
 label('日均仅统计三餐完成且热量完整的日期',65,1350,26,880,'#766751')
 exportFile(canvas.toDataURL('image/png'),'png')
}
function csvField(v){
 let t=String(v??'')
 if(/^[\s]*[=+@\-]/.test(t))t="'"+t
 return '"'+t.replaceAll('"','""')+'"'
}
function moneyTotal(rows){return rows.reduce((n,v)=>n+db.history[v.k].flat().filter(r=>r.ate&&r.source==='dining').reduce((x,r)=>x+(Number(r.paid)||0),0),0)}
function exportPeriod(end=key,days=period){
 const stats=energyStats(db,end,days)
 const rows=[['日期','餐次','菜品','分类','来源','店铺','实付金额','用量','单位','摄入千卡','当日已知千卡','未填热量道数','当日目标','达标情况']]
 for(const v of stats.rows){
  const target=v.goal?.target
  const status=!v.ready?'记录不完整':target?statusOf(v.total,target,v.goal.tolerance):'无目标记录'
  db.history[v.k].forEach((m,i)=>m.filter(r=>r.ate).forEach(r=>rows.push([v.k,meals[i],r.name,r.cat,r.source||'',r.placeId?(db.places.find(p=>p.id===r.placeId)?.name||''):'',r.paid??'',r.food?.amount,r.food?(r.food.grams?'克':'份'):'',energy(r.food),v.total,v.missing,target||'',status])))
 }
 if(rows.length===1)return info('所选时段没有打卡记录')
 rows.push([],['累计已知千卡','完整天数','日均千卡','达标天数','有目标的完整天数','缺失道数'],[qty(stats.total),stats.full,stats.full?qty(stats.average):'',stats.hits,stats.eligible,stats.missing])
 exportFile('\uFEFF'+rows.map(row=>row.map(csvField).join(',')).join('\r\n'),'csv')
}
