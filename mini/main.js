import {geoOrthographic,geoPath,geoGraticule10,geoDistance} from 'd3-geo'
import {feature} from 'topojson-client'
import atlas from '../apps/web/public/countries-110m.json'
import {SEED_COUNTRIES as seeds} from '@conflict-game/shared-types'
import {runTick} from '@conflict-game/game-engine'
import {InMemoryTransport} from '../apps/web/src/lib/transport/in-memory'

const $ = id => document.getElementById(id)
const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d')
const land = feature(atlas,atlas.objects.countries).features
const names = new Intl.DisplayNames(['ru'],{type:'region'})
const country = code => seeds.find(c=>c.code===code)
const label = code => country(code).flag+' '+names.of(code)
const key = 'world-conflict-mini-v1'
let game, home='FR', target='DE', tab=0, notice='', saved=true, rotation, drag, points=[]
try {
  const data = JSON.parse(localStorage.getItem(key))
  if(data?.gameState?.countries[data.playerCountryCode] && country(data.playerCountryCode)){
    game=data
    home=data.playerCountryCode
  }
} catch { saved=false }
if(target===home) target='FR'
const state=()=>game.gameState
const focus=()=>game && tab===1 ? target : home
function center(){
  const c=country(focus())
  rotation=[-c.longitude,-c.latitude]
  draw()
}
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight,r=h*.45,d=Math.min(devicePixelRatio,3)
  canvas.width=w*d; canvas.height=h*d; ctx.scale(d,d)
  const proj=geoOrthographic().scale(r).translate([w/2,h/2]).rotate(rotation)
  const path=geoPath(proj,ctx)
  function paint(shape,fill,line,width=.6){
    ctx.beginPath();path(shape)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke()
  }
  const sea=ctx.createRadialGradient(w*.4,h*.3,0,w/2,h/2,r)
  sea.addColorStop(0,'#1b4960');sea.addColorStop(1,'#071522')
  ctx.shadowColor='#36c8e9';ctx.shadowBlur=15*d
  paint({type:'Sphere'},sea,'#6cc6d9',1.2);ctx.shadowBlur=0
  paint(geoGraticule10(),null,'#326078',.4)
  for(const f of land){
    const c=seeds.find(s=>(s.code==='US'?'United States of America':s.name)===f.properties.name)
    const active=c?.code===focus()
    paint(f,active?'#60eac6':c?'#38667a':'#26475b',active?'#b8ffdf':'#0d2533')
  }
  points=[]
  for(const c of seeds){
    const loc=[c.longitude,c.latitude]
    if(geoDistance(loc,rotation.map(x=>-x))>1.54)continue
    const [x,y]=proj(loc)
    points.push({x,y,code:c.code})
    ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fillStyle='#b9daeb';ctx.fill()
  }
  ctx.beginPath();ctx.arc(w/2,h/2,7,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke()
  ctx.fillStyle='#8db4c4';ctx.font='11px monospace'
  ctx.fillText('N ↑',4,18);ctx.fillText('◉ '+focus(),w-36,h-8)
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.offsetX,e.offsetY,...rotation]}
canvas.onpointermove=e=>{
  if(!drag)return
  rotation=[drag[2]+(e.offsetX-drag[0])*.55,Math.max(-85,Math.min(85,drag[3]-(e.offsetY-drag[1])*.55))]
  draw()
}
canvas.onpointerup=e=>{
  if(drag && Math.hypot(e.offsetX-drag[0],e.offsetY-drag[1])<7 && (!game || tab===1)){
    const dist=p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY)
    const near=points.sort((a,b)=>dist(a)-dist(b))[0]
    if(near && dist(near)<18 && (!game||near.code!==home)){
      if(game)target=near.code
      else home=near.code
      render()
    }
  }
  drag=null
}
canvas.onpointercancel=()=>drag=null
new ResizeObserver(draw).observe(canvas)
function save(){
  try{localStorage.setItem(key,JSON.stringify(game));saved=true}catch{saved=false}
}
async function start(){
  const t=new InMemoryTransport()
  const {sessionId,playerId}=await t.createSession('Mini','Player')
  await t.selectCountry(sessionId,playerId,home)
  await t.startGame(sessionId,playerId)
  game=JSON.parse(JSON.stringify(t.captureSnapshot()))
  state().session.settings.sessionDurationTicks=12
  state().session.settings.victoryConditions=['survival']
  target=home==='DE'?'FR':'DE'
  save();render()
}
function turn(action,title){
  const s=state()
  if(s.session.status==='finished'||s.session.currentTick>=12)return
  const aiStates=new Map(Object.entries(game.aiStates))
  const previous=s.countries[home].economy.budget
  const result=runTick({state:s,sessionId:s.session.id,aiStates,rng:Math.random,
    queuedActions:action?[{action,sessionId:s.session.id,playerId:game.playerId,countryCode:home,timestamp:Date.now()}]:[]})
  game.aiStates=Object.fromEntries(aiStates)
  const diff=s.countries[home].economy.budget-previous
  notice=(result.actionResults[0]?.result.success===false?'Решение отклонено':!action?'Месяц завершён':action.type==='propose_alliance'?'Предложение отправлено':action.type==='accept_proposal'?'Предложение принято':title)+' · Бюджет '+(diff>=0?'+':'')+diff.toFixed(1)+' млрд $'
  window.Telegram?.WebApp?.HapticFeedback?.selectionChanged()
  save();render()
}
function render(){
  const s=game?.gameState,c=s?.countries[home]??country(home).startingState
  const tick=s?.session.currentTick??0,done=tick>=12
  const ranks=s?Object.keys(s.countries).sort((a,b)=>s.countries[b].indexOfPower-s.countries[a].indexOfPower):[]
  const pick=()=>'<select aria-label="Страна" id="choice">'+seeds.filter(a=>!game||a.code!==home).map(a=>'<option value="'+a.code+'" '+(a.code===focus()?'selected':'')+'>'+label(a.code)+'</option>').join('')+'</select>'
  const stat=(name,value)=>'<div><span>'+name+'</span>'+value+'</div>'
  const stats='<div class="stats">'+stat('ВВП, млрд $',Math.round(c.economy.gdp).toLocaleString('ru'))+stat('Бюджет, млрд $',c.economy.budget.toFixed(1))+stat('Стабильность',Math.round(c.stability)+'%')+'</div>'
  document.body.classList.toggle('play',!!game)
  $('phase').textContent=game?(done?'ИТОГИ ГОДА':'МЕСЯЦ '+(tick+1)+' / 12'):'30 СТРАН  /  12 ХОДОВ'
  const actions=[]
  function button(title,detail,action,disabled=false){
    actions.push(()=>turn(action,title))
    return '<button data-id="'+(actions.length-1)+'" '+(disabled?'disabled':'')+'>'+title+'<em>'+detail+'</em></button>'
  }
  let html=''
  if(!game){
    html='<small>ОДИНОЧНАЯ ИГРА · 29 СОПЕРНИКОВ</small><h1>Возглавьте страну</h1><p>Обойдите соперников по индексу силы за год. Каждый месяц вы принимаете одно решение.</p><div class="row"><button id="prev" aria-label="Предыдущая">‹</button>'+pick()+'<button id="next" aria-label="Следующая">›</button></div>'+stats+'<button class="primary" id="start">Начать игру →</button>'
  }else{
    html='<div class="row"><h1>'+label(home)+'</h1><button id="reset">Новая игра</button></div><em>Место '+(ranks.indexOf(home)+1)+' из 30 · Сила '+c.indexOfPower.toFixed(1)+'</em>'+stats
    const inbox=s.relations.filter(r=>r.toCountry===home&&r.status==='proposed')
    if(done)html+='<h1>'+(ranks[0]===home?'Победа!':'Лидер · '+label(ranks[0]))+'</h1>'
    else html+='<nav>'+['Экономика','Дипломатия'+(inbox.length?' · '+inbox.length:''),'Рейтинг'].map((name,i)=>'<button data-tab="'+i+'" class="'+(tab===i?'active':'')+'">'+name+'</button>').join('')+'</nav><p>'+(notice||'Выберите решение на месяц')+'</p>'
    html+='<div class="list">'
    if(done||tab===2){
      html+=ranks.map((a,i)=>'<div class="line '+(a===home?'active':'')+'">'+(i+1)+'. '+label(a)+'<em>'+s.countries[a].indexOfPower.toFixed(1)+'</em></div>').join('')
    }else if(tab===0){
      for(const [category,title,detail] of [['economy','Инфраструктура','Рост ВВП'],['social','Соцподдержка','Стабильность'],['technology','Наука','Технологии']]){
        html+=button(title,detail+' · $5 млрд',{type:'allocate_budget',category,amount:5},c.economy.budget<5||category==='technology'&&c.techLevel>=10)
      }
      const rate=Math.round(c.economy.taxRate*100)
      html+=button('Налоги '+rate+'%', 'Поднять до '+(rate+5)+'%',{type:'set_tax_rate',rate:(rate+5)/100},rate>=95)
      html+=button('Налоги '+rate+'%', 'Снизить до '+(rate-5)+'%',{type:'set_tax_rate',rate:(rate-5)/100},rate<=5)
    }else{
      for(const r of inbox){
        html+=button('Принять · '+label(r.fromCountry),({alliance:'Союз',trade_agreement:'Торговля',peace:'Мир'})[r.type]||'Договор',{type:'accept_proposal',relationId:r.id})
      }
      const rel=s.relations.find(r=>r.type==='alliance'&&[r.fromCountry,r.toCountry].includes(home)&&[r.fromCountry,r.toCountry].includes(target)&&['proposed','active'].includes(r.status))
      html+=pick()+button('Предложить союз',rel?(rel.status==='active'?'Союз заключён':'На рассмотрении'):'→',{type:'propose_alliance',targetCountry:target},!!rel)
    }
    html+='</div>'
    if(!done&&tab!==2)html+=button('Пропустить месяц','→',null).replace('<button','<button class="primary"')
  }
  $('panel').innerHTML=html+'<footer>'+(saved?'Прогресс сохраняется на этом устройстве':'Сохранение недоступно')+'</footer>'
  if($('choice'))$('choice').onchange=e=>{if(game)target=e.target.value;else home=e.target.value;render()}
  if(!game){
    $('start').onclick=start
    for(const [id,step] of [['prev',-1],['next',1]])$(id).onclick=()=>{home=seeds[(seeds.indexOf(country(home))+step+seeds.length)%seeds.length].code;render()}
  }else{
    $('reset').onclick=()=>{
      if(!done&&!confirm('Завершить текущую партию?'))return
      game=null;tab=0;notice='';save();render();window.scrollTo(0,0)
    }
    document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=Number(b.dataset.tab);render()})
    document.querySelectorAll('[data-id]').forEach(b=>b.onclick=actions[b.dataset.id])
  }
  center()
}
window.render_game_to_text=()=>JSON.stringify({home,tab,tick:game?.gameState.session.currentTick,screen:$('panel').innerText})
render()
