const express=require('express'),http=require('http'),{Server}=require('socket.io'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const app=express(),server=http.createServer(app),io=new Server(server,{maxHttpBufferSize:1e5});
app.get('/intro_pixel_art.png',(req,res)=>{const f=path.join(__dirname,'public','intro_pixel_art.png');res.sendFile(fs.existsSync(f)?f:path.join(__dirname,'intro_pixel_art.png'))});
app.use(express.static(path.join(__dirname,'public'),{maxAge:'1d',etag:true}));

app.get('/health',(req,res)=>{
  res.json({
    ok:true,
    game:'RIFT ARENA',
    players:[...players.values()].filter(p=>p.authenticated).length,
    maxPlayers:20
  });
});
const PORT=process.env.PORT||3000,MAX=20,SPEED=127,W=2400,H=1800,DATA=path.join(process.env.DATA_DIR||__dirname,'accounts.json');
let accounts={};try{accounts=JSON.parse(fs.readFileSync(DATA,'utf8'))}catch{}
function saveAccounts(){try{const tmp=DATA+'.tmp';fs.writeFileSync(tmp,JSON.stringify(accounts,null,2),{encoding:'utf8',mode:0o600});fs.renameSync(tmp,DATA);return true}catch(e){console.error('계정 저장 실패',e);return false}}
function passHash(password,salt){return new Promise((res,rej)=>crypto.scrypt(password,salt,64,(e,k)=>e?rej(e):res(k.toString('hex'))))}
function safeName(n){return String(n||'').trim().replace(/[<>]/g,'').slice(0,14)}
const MAPS=['초원의 결투장','모래 유적','거대한 나무','잊힌 성채','얼음 협곡','화산 회랑'];
const COSTS={Fist:0,Gravity:10,Soap:15,Earthquake:20,Storm:30,'Bot Summon':35,Mecha:40,Poseidon:45,Alchemist:50,Character:55,Thor:60,'Blood God':70,Bone:80,Static:90,Lava:100,'Soul Harvester':105,Plant:110,Spider:130,'The World':200};
const SKILLS={
 Fist:[['주먹 연타',100,22,38,'melee'],['강타',125,34,75,'dash']],Gravity:[['중력장',180,20,90,'pull'],['중력 반전',150,30,105,'lift']],Soap:[['미끄럼 돌진',160,28,100,'dash'],['비눗방울 폭발',145,32,65,'push']],Earthquake:[['지면 강타',190,34,110,'push'],['균열 파동',260,24,65,'line']],Storm:[['돌풍',210,26,100,'push'],['폭풍 소용돌이',190,20,110,'pull']], 'Bot Summon':[['호위병 소환',0,0,0,'summon'],['돌격 명령',210,25,90,'push']],Mecha:[['레이저 포격',280,35,0,'line'],['강철 해머',145,45,120,'push']],Poseidon:[['삼지창 투척',300,38,0,'line'],['해일 소환',220,34,110,'push']],Alchemist:[['산성 물약',190,30,45,'poison'],['회복 비약',0,0,0,'heal']],Character:[['검사의 회전베기',155,32,90,'push'],['마법사의 별빛',230,36,45,'line']],Thor:[['묠니르 투척',300,40,0,'line'],['천둥 강림',190,48,120,'push']], 'Blood God':[['핏빛 촉수',210,30,75,'pull'],['생명 흡수',155,25,35,'drain']],Bone:[['푸른 뼈 장벽',180,28,70,'slow'],['주황 뼈 폭발',175,35,95,'push']],Static:[['연쇄 번개',250,26,45,'chain'],['과부하',165,42,90,'stun']],Lava:[['용암 웅덩이',190,25,30,'lava'],['화산 분출',220,40,120,'push']], 'Soul Harvester':[['영혼 사슬',210,32,70,'pull'],['수확자의 일격',145,48,100,'drain']],Plant:[['덩굴 속박',220,25,35,'root'],['가시 폭발',170,34,90,'push']],Spider:[['거미줄 발사',260,24,45,'root'],['웹 스윙',180,38,120,'dash']], 'The World':[['시간 정지',220,0,0,'freeze'],['시간 해방',240,45,120,'push']]};
const players=new Map(),bots=[];let botSerial=0,mapIndex=0,mapChanged=Date.now(),lastBroadcast=0;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),now=()=>Date.now();
function makeBot(x,y,kind='enemy',owner=null){return {id:'bot'+(++botSerial),name:kind==='ally'?'소환된 수호병':['숲의 도적','돌 갑옷병','황야 사냥꾼','검은 기사'][botSerial%4],x,y,hp:100,maxHp:100,bot:true,kind,owner,respawn:0,face:0,slowUntil:0}}
for(let i=0;i<5;i++)bots.push(makeBot(180+i*470,250+(i%2)*900));
const r1=n=>Math.round(n*10)/10;
function pub(p){return {id:p.id,name:p.name,x:r1(p.x),y:r1(p.y),hp:p.hp,maxHp:p.maxHp,kills:p.kills,deaths:p.deaths,ability:p.ability,face:Math.round(p.face*100)/100,stunned:p.stunned>now()}}
function state(){return {players:[...players.values()].filter(p=>p.authenticated).map(pub),bots:bots.filter(b=>b.hp>0).map(b=>({id:b.id,name:b.name,x:r1(b.x),y:r1(b.y),hp:b.hp,maxHp:b.maxHp,kind:b.kind})),map:MAPS[mapIndex],seconds:Math.max(0,300-Math.floor((now()-mapChanged)/1000)),spd:SPEED}}
function emit(){io.emit('state',state())}
function respawn(p){p.deadAt=now();p.respawnAt=now()+1800}
function persist(p){if(!p?.accountKey||!accounts[p.accountKey])return;Object.assign(accounts[p.accountKey],{kills:p.kills,deaths:p.deaths,owned:p.owned,ability:p.ability});saveAccounts()}
function kill(attacker,target){if(target.hp>0)return;attacker.kills++;persist(attacker);if(target.bot){target.hp=0;target.respawn=now()+1800}else{target.deaths++;persist(target);respawn(target)}io.emit('feed',{text:`${attacker.name} 처치!`})}
function targetsFor(p){return [...players.values()].filter(t=>t.authenticated&&t.id!==p.id&&t.hp>0&&t.respawnAt<=now()).concat(bots.filter(b=>b.hp>0&&!(b.kind==='ally'&&b.owner===p.id)))}
function damage(p,t,amount,knock=0,mode='push'){t.hp-=amount;if(knock){let dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy)||1;if(mode==='pull'){dx=-dx;dy=-dy}t.x=clamp(t.x+dx/d*knock,34,W-34);t.y=clamp(t.y+dy/d*knock,42,H-34)}if(t.hp<=0)kill(p,t)}
function useSkill(p,slot){const nowMs=now(),idx=slot===2?1:0,defs=SKILLS[p.ability]||SKILLS.Fist,sk=defs[idx];if(nowMs-p.skillAt<3200){return}if(p.hp<=0||p.respawnAt>nowMs)return;p.skillAt=nowMs;
 const [label,range,dmg,kb,type]=sk;let hit=0;
 if(type==='heal'){p.hp=Math.min(100,p.hp+45);io.emit('effect',{x:p.x,y:p.y,type:'heal',label});p.socket.emit('notice','회복 비약으로 체력을 회복했어.');emit();return}
 if(type==='summon'){let owned=bots.filter(b=>b.kind==='ally'&&b.owner===p.id).length;if(owned>=2){p.socket.emit('notice','수호병은 최대 2명까지 소환할 수 있어.');return}let a=Math.random()*Math.PI*2;bots.push(makeBot(p.x+Math.cos(a)*40,p.y+Math.sin(a)*40,'ally',p.id));io.emit('effect',{x:p.x,y:p.y,type:'summon',label});emit();return}
 if(type==='dash'){let a=p.face||0;p.x=clamp(p.x+Math.cos(a)*105,34,W-34);p.y=clamp(p.y+Math.sin(a)*105,42,H-34)}
 const list=targetsFor(p).filter(t=>dist(t,p)<=range);
 for(const t of list){if(type==='line'){let a=p.face||0,dx=t.x-p.x,dy=t.y-p.y,along=dx*Math.cos(a)+dy*Math.sin(a),side=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a));if(along<0||along>range||side>48)continue}
 if(type==='chain'&&hit>=3)continue;
 if(type==='freeze'){if(t.bot){t.slowUntil=nowMs+2300}else t.stunned=nowMs+2300;hit++;continue}
 if(type==='root'||type==='slow'||type==='stun'||type==='poison'||type==='lava'){t.slowUntil=nowMs+(type==='stun'?1500:2200);if(type==='poison')t.poisonUntil=nowMs+2400;if(type==='lava')t.lavaUntil=nowMs+3000}
 damage(p,t,dmg,kb,type==='pull'?'pull':'push');hit++;
 if(type==='drain')p.hp=Math.min(100,p.hp+Math.ceil(dmg*.35));
 }
 io.emit('effect',{x:p.x,y:p.y,type,label,range,face:p.face});p.socket.emit('notice',`${label} 발동 · ${hit}명 적중`);emit();}
io.on('connection',s=>{
 if([...players.values()].filter(p=>p.authenticated).length>=MAX){s.emit('full');s.disconnect(true);return}
 const p={id:s.id,socket:s,name:'모험가',x:1200+Math.random()*100,y:850+Math.random()*100,hp:100,maxHp:100,kills:0,deaths:0,ability:'Fist',owned:['Fist'],face:0,input:{x:0,y:0},lastAttack:0,skillAt:0,respawnAt:0,stunned:0,authenticated:false,accountKey:null};players.set(s.id,p);
 s.on('auth',async d=>{
  if(p.authenticated||p.authBusy)return;p.authBusy=true;try{
  if([...players.values()].filter(x=>x.authenticated).length>=MAX){s.emit('authResult',{ok:false,message:'서버 인원이 가득 찼어.'});return}
  const name=safeName(d?.name),password=String(d?.password||''),mode=d?.mode;
  if(name.length<2||name.length>14){s.emit('authResult',{ok:false,message:'계정 이름은 2~14자로 입력해줘.'});return}
  if(password.length<4||password.length>64){s.emit('authResult',{ok:false,message:'비밀번호는 4~64자로 입력해줘.'});return}
  const key=name.toLocaleLowerCase('ko-KR');
  if([...players.values()].some(x=>x!==p&&x.authenticated&&x.accountKey===key)){s.emit('authResult',{ok:false,message:'이 계정은 이미 접속 중이야.'});return}
  if(mode==='register'){
   if(accounts[key]){s.emit('authResult',{ok:false,message:'이미 있는 계정 이름이야. 로그인해줘.'});return}
   const salt=crypto.randomBytes(16).toString('hex'),ph=await passHash(password,salt);
   if(accounts[key]){s.emit('authResult',{ok:false,message:'이미 있는 계정 이름이야. 로그인해줘.'});return}
   accounts[key]={name,salt,passwordHash:ph,kills:0,deaths:0,owned:['Fist'],ability:'Fist'};
   if(!saveAccounts()){delete accounts[key];s.emit('authResult',{ok:false,message:'계정을 저장하지 못했어. 서버 저장 공간을 확인해줘.'});return}
  }else if(mode==='login'){
   const a=accounts[key];
   if(!a||!a.salt||!a.passwordHash){s.emit('authResult',{ok:false,message:'계정을 찾을 수 없어. 먼저 새 계정을 만들어줘.'});return}
   const actual=Buffer.from(await passHash(password,a.salt),'hex'),expected=Buffer.from(a.passwordHash,'hex');
   if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected)){s.emit('authResult',{ok:false,message:'계정 이름 또는 비밀번호가 맞지 않아.'});return}
  }else{s.emit('authResult',{ok:false,message:'회원가입 또는 로그인을 선택해줘.'});return}
  if([...players.values()].some(x=>x!==p&&x.authenticated&&x.accountKey===key)){s.emit('authResult',{ok:false,message:'이 계정은 이미 접속 중이야.'});return}
  const a=accounts[key];p.authenticated=true;p.accountKey=key;p.name=a.name;p.kills=a.kills||0;p.deaths=a.deaths||0;
  p.owned=Array.isArray(a.owned)&&a.owned.includes('Fist')?a.owned:['Fist'];p.ability=p.owned.includes(a.ability)?a.ability:'Fist';
  p.x=1200+Math.random()*100;p.y=850+Math.random()*100;
  s.emit('authResult',{ok:true,id:s.id,message:mode==='register'?'회원가입 완료! 게임에 접속했어.':'로그인 성공! 저장된 기록을 불러왔어.',player:{kills:p.kills,deaths:p.deaths,owned:p.owned,ability:p.ability}});emit();
  }catch(e){console.error('auth 오류',e);s.emit('authResult',{ok:false,message:'서버 오류가 발생했어. 잠시 후 다시 시도해줘.'})}finally{p.authBusy=false}
 });
 s.on('move',d=>{if(!p.authenticated||!Number.isFinite(d?.x)||!Number.isFinite(d?.y))return;p.input.x=clamp(d.x,-1,1);p.input.y=clamp(d.y,-1,1);if(Number.isFinite(d.face))p.face=d.face});
 s.on('buy',name=>{if(!p.authenticated||!Object.hasOwn(COSTS,name))return;let price=COSTS[name];if(p.owned.includes(name)){s.emit('notice','이미 보유한 능력이야.');return}if(p.kills<price){s.emit('notice',`${price}킬이 필요해.`);return}p.owned.push(name);persist(p);s.emit('purchased',{name,owned:p.owned,kills:p.kills});emit()});
 s.on('select',name=>{if(p.authenticated&&p.owned.includes(name)){p.ability=name;persist(p);s.emit('selected',name);emit()}});
 s.on('attack',()=>{if(!p.authenticated)return;let t=now();if(t-p.lastAttack<420||p.hp<=0||p.respawnAt>t)return;p.lastAttack=t;let list=targetsFor(p).filter(x=>dist(x,p)<112).sort((a,b)=>dist(a,p)-dist(b,p)),v=list[0];if(!v){s.emit('notice','사거리 안에 적이 없어.');return}damage(p,v,24,32);io.emit('effect',{x:v.x,y:v.y,type:'hit'});emit()});
 s.on('revive',()=>{if(!p.authenticated||p.hp>0||now()-(p.deadAt||0)<700)return;p.respawnAt=0;p.hp=100;p.x=1150+Math.random()*100;p.y=850+Math.random()*100;s.emit('notice','전투에 복귀했어!');emit()});
 s.on('skill',slot=>{if(p.authenticated)useSkill(p,slot===2?2:1)});s.on('disconnect',()=>{persist(p);players.delete(s.id);for(let i=bots.length-1;i>=0;i--)if(bots[i].kind==='ally'&&bots[i].owner===p.id)bots.splice(i,1);emit()});
});
let lastTick=now(),tickN=0;
setInterval(()=>{let t=now(),dk=Math.min(3,Math.max(.5,(t-lastTick)/33)),dts=Math.min(.1,Math.max(0,(t-lastTick)/1000));lastTick=t;tickN++;for(const p of players.values()){if(!p.authenticated)continue;if(p.respawnAt&&t>=p.respawnAt){p.respawnAt=0;p.hp=100;p.x=1150+Math.random()*100;p.y=850+Math.random()*100;p.socket.emit('notice','전투에 복귀했어!')}if(p.hp<=0&&!p.respawnAt)respawn(p);if(p.hp>0&&p.respawnAt<=t&&p.stunned<=t){let n=Math.hypot(p.input.x,p.input.y)||1,speed=SPEED*dts;p.x=clamp(p.x+p.input.x/n*speed,34,W-34);p.y=clamp(p.y+p.input.y/n*speed,42,H-34)}if(p.hp>0&&p.poisonUntil>t&&Math.random()<.08)p.hp=Math.max(1,p.hp-1)}
 for(const b of bots){if(b.hp<=0){if(b.respawn&&t>=b.respawn){b.hp=100;b.x=100+Math.random()*(W-200);b.y=100+Math.random()*(H-200);b.respawn=0}continue}if(b.kind==='ally'){let owner=players.get(b.owner);if(!owner)continue;let enemy=targetsFor(owner).filter(x=>x!==b).sort((a,c)=>dist(a,b)-dist(c,b))[0];if(enemy){let d=dist(enemy,b);if(d>38){b.x=clamp(b.x+(enemy.x-b.x)/d*2.2*dk,34,W-34);b.y=clamp(b.y+(enemy.y-b.y)/d*2.2*dk,42,H-34)}else if(Math.random()<.08)damage(owner,enemy,8,15)}}else{let ts=[...players.values()].filter(x=>x.authenticated&&x.hp>0&&x.respawnAt<=t);if(ts.length){let target=ts.sort((a,c)=>dist(a,b)-dist(c,b))[0],d=dist(target,b);if(d>34&&b.slowUntil<t){b.x=clamp(b.x+(target.x-b.x)/d*.95*dk,34,W-34);b.y=clamp(b.y+(target.y-b.y)/d*.95*dk,42,H-34)}else if(d<=36&&Math.random()<.025){target.hp-=4;if(target.hp<=0){target.deaths++;persist(target);respawn(target)}}}}}
 if(t-mapChanged>=300000){mapIndex=Math.floor(Math.random()*MAPS.length);mapChanged=t;io.emit('notice',`전장이 ${MAPS[mapIndex]}(으)로 바뀌었어.`)}if(tickN%2===0){lastBroadcast=t;emit()}},33);
server.listen(PORT,'0.0.0.0',()=>console.log('Rift Arena listening on '+PORT));
