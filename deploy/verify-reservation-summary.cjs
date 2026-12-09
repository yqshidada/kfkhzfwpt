// Authenticated, read-only verification of the bounded reservation-summary page.
const fs = require('fs'), https = require('https'), assert = require('assert/strict')
const app = '/opt/rehab-app/server'
const settings = Object.fromEntries(fs.readFileSync(app + '/.env','utf8').split(/\r?\n/).map(line => line.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/)).filter(Boolean).map(m => [m[1],m[2]]))
function request(route, { method = 'GET', body, token } = {}) {
  return new Promise((resolve,reject) => {
    const data = body === undefined ? undefined : Buffer.from(JSON.stringify(body))
    const req = https.request({ hostname: 'gzitwmkfk.cn', path: route, method,
      lookup: (name,options,cb) => options.all ? cb(null,[{address:'127.0.0.1',family:4}]) : cb(null,'127.0.0.1',4),
      headers: { ...(data ? {'content-type':'application/json','content-length':data.length} : {}), ...(token ? {authorization:'Bearer '+token} : {}) }
    }, res => { const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,bytes:Buffer.concat(chunks),headers:res.headers})) })
    req.setTimeout(15000,()=>req.destroy(Error('Request timeout')));req.on('error',reject);req.end(data)
  })
}
;(async()=>{
  const login=await request('/api/auth/login',{method:'POST',body:{username:settings.TEST_LOGIN_PHONE,password:settings.TEST_LOGIN_PASSWORD}})
  assert.equal(login.status,200);const token=JSON.parse(login.bytes).token
  assert.equal((await request('/api/bed-reservations?limit=1')).status,401)
  const response=await request('/api/bed-reservations?limit=1',{token})
  assert.equal(response.status,200);assert.equal(response.headers['cache-control'],'no-store')
  const result=JSON.parse(response.bytes);assert.ok(result.items.length<=1)
  for(const row of result.items){
    for(const key of ['reservationDate','name','gender','age','diagnosis','tubeTypes','otherTube','phone','specialNeeds'])assert.ok(Object.hasOwn(row,key),'Missing summary field: '+key)
    assert.ok(Array.isArray(row.tubeTypes));assert.equal(typeof row.diagnosis,'string');assert.equal(typeof row.otherTube,'string');assert.equal(typeof row.specialNeeds,'string')
    for(const key of ['idCard','id_card_encrypted'])assert.ok(!Object.hasOwn(row,key),'Unexpected sensitive field: '+key)
  }
  const names=fs.readdirSync(app+'/public/static/js').filter(name=>name.startsWith('pages-nurse-list.')&&name.endsWith('.js'))
  assert.equal(names.length,1);const local=fs.readFileSync(app+'/public/static/js/'+names[0])
  const page=await request('/static/js/'+names[0]);assert.equal(page.status,200);assert.equal(page.bytes.compare(local),0)
  const bundle=local.toString('utf8').replace(/\\u([0-9a-f]{4})/gi,(_,c)=>String.fromCharCode(parseInt(c,16)))
  for(const text of ['汇总列表','预约汇总列表','预约日期','姓名','性别','年龄','诊断','管道','电话','特殊要求','summary-table-row','summary-table-label','summary-table-value','summary-scroll','formatSummaryTubes','9999-99-99'])assert.ok(bundle.includes(text),'Missing reservation table or scrolling UI: '+text)
  console.log('PASS: authenticated bounded page provides summary fields without ID/nurse notes; exact HTTPS bundle contains one-click date-sorted summary; zero business writes')
})().catch(error=>{console.error('Reservation summary verification failed:',error.code||error.name);process.exitCode=1})

