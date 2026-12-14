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
const PORT=process.env.PORT||3000,MAX=20,W=2400,H=1800,DATA=path.join(process.env.DATA_DIR||__dirname,'accounts.json');
let accounts={};try{accounts=JSON.parse(fs.readFileSync(DATA,'utf8'))}catch{}
function saveAccounts(){try{const tmp=DATA+'.tmp';fs.writeFileSync(tmp,JSON.stringify(accounts,null,2),{encoding:'utf8',mode:0o600});fs.renameSync(tmp,DATA);return true}catch(e){console.error('계정 저장 실패',e);return false}}
function passHash(password,salt){return new Promise((res,rej)=>crypto.scrypt(password,salt,64,(e,k)=>e?rej(e):res(k.toString('hex'))))}
function safeName(n){return String(n||'').trim().replace(/[<>]/g,'').slice(0,14)}
const MAPS=['초원의 결투장','모래 유적','거대한 나무','잊힌 성채','얼음 협곡','화산 회랑'];
const COSTS={Fist:0,Gravity:10,Soap:15,Earthquake:20,Storm:30,'Bot Summon':35,Mecha:40,Poseidon:45,Alchemist:50,Character:55,Thor:60,'Blood God':70,Bone:80,Static:90,Lava:100,'Soul Harvester':105,Plant:110,Spider:13
