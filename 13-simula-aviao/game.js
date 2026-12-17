const $ = id => document.getElementById(id)
const models = [
  ['Pipoca', 'Turboélice', 24],
  ['Sabiá', 'Jato regional', 90],
  ['Jumbolão', 'Jumbo', 320]
]
let passengers, luggage, limit, excess, drops = [], rounds
function screen(id) {
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== id)
  window.scrollTo(0,0)
}
$('again').onclick = $('reset').onclick = () => {
  stopCries()
  drops = []
  screen('hangar')
}

models.forEach(([name,type,seats], i) => {
  const art = '<div class="plane" style="--y:'+i*50+'%"></div>'
  const card = document.createElement('button')
  card.className = 'card'
  card.innerHTML = '<small>0'+(i+1)+' / '+type.toUpperCase()+'</small>'+art+
    '<b>'+name+'</b><span>Até '+seats+' passageiros</span><em>Escolher →</em>'
  $('fleet').append(card)
  card.onclick = () => {
    $('model').textContent = name
    $('preview').innerHTML = $('jet').innerHTML = art
    $('count').max = $('count').value = seats
    $('hint').textContent = 'De 1 a '+seats+'. Cada pessoa leva uma mala surpresa.'
    screen('boarding')
  }
})
document.querySelector('form').onsubmit = e => {
  e.preventDefault()
  passengers = luggage = Number($('count').value)
  // O desafio é fictício e se adapta ao tamanho do grupo.
  limit = passengers*100 - 20*Math.ceil(passengers*.75)
  rounds = 0
  screen('flight')
  update()
}
function update() {
  excess = passengers*80 + luggage*20 - limit
  $('manifest').textContent = passengers+' A BORDO • '+luggage+' MALA(S)'
  $('controls').hidden = excess <= 0
  $('again').hidden = excess > 0
  $('people').max = passengers
  $('bags').max = luggage
  $('people').value = $('bags').value = 0
  $('status').textContent = excess>0 ? 'Excesso de '+excess+' kg' :
    excess===0 ? 'Na medida! 🏆' : 'Voo equilibrado!'
  if(excess>0) {
    $('message').textContent = rounds ? 'Ainda falta um pouco. Quem vai saltar agora?' : 'Quem trouxe uma coleção de tijolos?'
    estimate()
  } else {
    const score = Math.max(0,100+excess/2-5*(rounds-1))
    $('message').textContent = score+' / 100 pontos • '+rounds+' rodada(s). Até as malas curtiram a vista!'
  }
}
function estimate() {
  const a = $('people'), b = $('bags')
  const kg = 80*a.valueAsNumber + 20*b.valueAsNumber
  const ok = [a,b].every(el => el.validity.valid && el.value !== '') && kg>0
  $('jump').disabled = !ok
  $('jump').textContent = ok ? 'Saltar • '+kg+' kg ↓' : 'Escolha a quantidade'
  $('weights').textContent = '80 kg por pessoa • 20 kg por mala. '+(ok ?
    kg===excess ? 'Peso exato!' : kg<excess ? 'Faltarão '+(excess-kg)+' kg.' : 'Sobrarão '+(kg-excess)+' kg de capacidade.'
    : 'Disponíveis até '+passengers+' pessoas e '+luggage+' malas.')
}
$('people').oninput = $('bags').oninput = estimate
$('jump').onclick = () => {
  const a = +$('people').value, b = +$('bags').value
  if (a) enableAudio()
  passengers -= a
  luggage -= b
  rounds++
  $('controls').hidden = true
  $('status').textContent = 'Iúúúpi!'
  $('message').textContent = 'Saltando agora • '+a+' pessoa(s) e '+b+' mala(s)'
  const start = performance.now()
  for(let i=0;i<a+b;i++) {
    drops.push({time:start+i*Math.min(340,5500/(a+b)),bag:i>=a,
      lane:Math.random(), person:i%4})
  }
}

const canvas = $('sky'), ctx = canvas.getContext('2d')
function resize(){
  canvas.width = innerWidth
  canvas.height = innerHeight
}
resize()
window.addEventListener('resize',resize)
// Nuvens desenhadas uma vez e reutilizadas em diferentes distâncias.
const cloud = document.createElement('canvas')
cloud.width=500
cloud.height=220
const brush=cloud.getContext('2d')
for(let i=0;i<100;i++){
  const x=65+Math.random()*370
  const y=150-Math.sin((x-65)/370*Math.PI)*Math.random()*85
  const g=brush.createRadialGradient(x,y,0,x,y,60)
  g.addColorStop(0,'#ffffffbb')
  g.addColorStop(1,'#ffffff00')
  brush.fillStyle=g
  brush.fillRect(x-60,y-60,120,120)
}
const travelers = new Image()
travelers.src = 'passageiros.png'
const fallDuration = 2100
function drawDrop(d,t,box){
  if (!d.bag && !d.heard) {
    d.heard = true
    if (t < 200) cry(d.person)
  }
  const u=t/fallDuration
  // A saída fica sob a fuselagem, perto da cauda.
  const startX=box.left+box.width*.21
  const startY=box.top+box.height*.69
  const drift=1-(1-u)**5
  const x=startX+(innerWidth*(.05+d.lane*.13)-startX)*drift
  const y=startY+(innerHeight+40-startY)*(.12*u+.88*u*u)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate((d.lane>.5?1:-1)*u*Math.PI*(d.bag?4:2))
  ctx.scale(Math.min(1,.25+u*6),Math.min(1,.25+u*6))
  if(d.bag){
    ctx.font='30px Segoe UI Emoji'
    ctx.textAlign='center'
    ctx.fillText('🧳',0,13)
  } else if(travelers.naturalWidth){
    const w=travelers.naturalWidth/2, h=travelers.naturalHeight/2
    const size=Math.min(72, Math.max(42,box.width*.12))
    ctx.drawImage(travelers, d.person%2*w, Math.floor(d.person/2)*h,
      w,h,-size/2,-size/2,size,size)
  }
  ctx.restore()
}
function animate(now){
  ctx.clearRect(0,0,innerWidth,innerHeight)
  for(let i=0;i<16;i++){
    const size=170+(i%5)*85
    ctx.globalAlpha=.22+i%4*.16
    ctx.drawImage(cloud,innerWidth-((i*331+now*(.012+i%4*.01))%(innerWidth+size)),
      innerHeight*(.14+(i*17%78)/100),size,size*.44)
  }
  ctx.globalAlpha=1
  if(drops.length){
    const box=$('jet').getBoundingClientRect()
    drops=drops.filter(d=>now-d.time<fallDuration)
    for(const d of drops) if(now>=d.time) drawDrop(d,now-d.time,box)
    if(!drops.length) update()
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
