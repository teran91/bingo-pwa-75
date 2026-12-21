import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase, ref, get, set, update, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const letters = ["B","I","N","G","O"];
const params = new URLSearchParams(location.search);
const role = params.get("role"), roomFromUrl = (params.get("room")||"").toUpperCase();
const configured = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("REEMPLAZAR") && firebaseConfig.databaseURL && !firebaseConfig.databaseURL.includes("REEMPLAZAR");
let app, auth, db, uid, currentRoom, isAdmin=false, state={}, players={}, autoTimer=null, voiceOn=true, cardsForPlayer=[];
const statusHome = msg => { $("homeStatus").textContent=msg; $("homeStatus").classList.remove("hidden"); };
const roomRef = (room, path="") => ref(db, `rooms/${room}${path ? "/"+path : ""}`);
const safeRoom = s => s.replace(/[^A-Z0-9]/g,"").slice(0,8);
function show(section){["home","admin","player"].forEach(id=>$(id).classList.toggle("hidden",id!==section));}
function makeRoomCode(){return Math.random().toString(36).slice(2,8).toUpperCase();}
function randomCard(){
  const cols=[[],[],[],[],[]];
  for(let c=0;c<5;c++){
    const min=c*15+1, pool=Array.from({length:15},(_,i)=>min+i);
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
    cols[c]=pool.slice(0,5).sort((a,b)=>a-b);
  }
  const rows=Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>cols[c][r]));
  rows[2][2]=0;
  return {id:crypto.randomUUID().slice(0,8).toUpperCase(),numbers:rows};
}
function ballLabel(n){return n ? `${letters[Math.floor((n-1)/15)]} ${n}` : "--";}
function speak(n){if(!voiceOn||!window.speechSynthesis)return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(`${letters[Math.floor((n-1)/15)]}, ${n}`);u.lang="es-ES";u.rate=.95;window.speechSynthesis.speak(u);}
function drawBoard(){
  const el=$("board");el.innerHTML="";
  for(let r=0;r<5;r++){
    const h=document.createElement("div");h.className="cell head";h.textContent=letters[r];el.append(h);
    for(let c=1;c<=15;c++){const n=r*15+c,d=document.createElement("div");d.className="cell";d.id=`ball-${n}`;d.textContent=n;el.append(d);}
  }
}
function renderAdmin(){
  const called=state.called||[];
  $("count").textContent=`${called.length} / 75`;
  $("lastBall").textContent=ballLabel(called.at(-1));
  $("history").innerHTML=called.slice(-15).reverse().map(n=>`<span class="chip">${ballLabel(n)}</span>`).join("")||'<span class="muted">Aún no han salido bolitas</span>';
  for(let n=1;n<=75;n++)$(`ball-${n}`)?.classList.toggle("called",called.includes(n));
  $("playerCount").textContent=Object.keys(players).length;
  renderClaims();
}
function renderClaims(){
  const list=$("claims"), entries=[];
  Object.entries(players).forEach(([id,p])=>(p.claims||[]).forEach((c,i)=>entries.push({id,p,c,i})));
  if(!entries.length){list.innerHTML='<p class="muted">Aún no hay solicitudes.</p>';return;}
  list.innerHTML="";
  entries.forEach(({id,p,c,i})=>{
    const row=document.createElement("div");row.className="item";
    const left=document.createElement("div");left.innerHTML=`<b>${escapeHtml(p.name||"Jugador")}</b><div class="muted">Cartón ${escapeHtml(c.cardId||"")} · ${escapeHtml(c.mode||"")}</div>`;
    const right=document.createElement("div");right.className="actions";
    const tag=document.createElement("span");tag.className="tag "+(c.status==="approved"?"ok":"pending");tag.textContent=c.status==="approved"?"Validado":c.status==="rejected"?"Rechazado":"Pendiente";
    right.append(tag);
    if(c.status==="pending"){
      const yes=document.createElement("button");yes.className="primary";yes.textContent="Validar";yes.onclick=()=>reviewClaim(id,i,"approved");
      const no=document.createElement("button");no.className="danger";no.textContent="Rechazar";no.onclick=()=>reviewClaim(id,i,"rejected");right.append(yes,no);
    }
    row.append(left,right);list.append(row);
  });
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
async function reviewClaim(playerId,index,status){
  const p=players[playerId], claims=[...(p.claims||[])];claims[index]={...claims[index],status,reviewedAt:Date.now()};
  await update(roomRef(currentRoom,`players/${playerId}`),{claims});
}
async function createRoom(){
  const code=makeRoomCode();currentRoom=code;isAdmin=true;
  await set(roomRef(code),{meta:{adminUid:uid,createdAt:Date.now(),status:"waiting"},state:{called:[],history:[],mode:"Cartón Lleno (Bingo)",game:1,updatedAt:Date.now()},players:{}});
  history.replaceState({}, "", `?role=admin&room=${code}`);
  await openAdmin();
}
async function openAdmin(){
  isAdmin=true;show("admin");$("adminRoomLabel").textContent=currentRoom;
  drawBoard();
  const snap=await get(roomRef(currentRoom,"meta"));
  if(!snap.exists())throw new Error("La sala no existe.");
  if(snap.val().adminUid!==uid){$("connection").textContent="Acceso no autorizado en este dispositivo";$("draw").disabled=true;return;}
  $("connection").textContent="Conectado";
  const origin=location.href.split("?")[0];
  const playerUrl=`${origin}?role=player&room=${currentRoom}`;
  const adminUrl=`${origin}?role=admin&room=${currentRoom}`;
  $("copyPlayerLink").onclick=()=>navigator.clipboard.writeText(playerUrl);
  qr($("playerQR"),playerUrl);qr($("adminQR"),adminUrl);
  onValue(roomRef(currentRoom,"state"),snap=>{state=snap.val()||{called:[]};renderAdmin();});
  onValue(roomRef(currentRoom,"players"),snap=>{players=snap.val()||{};renderAdmin();});
  $("draw").onclick=drawOne;
  $("auto").onclick=()=>{if(autoTimer){clearInterval(autoTimer);autoTimer=null;$("auto").textContent="▶ Automático";}else{drawOne();autoTimer=setInterval(drawOne,5000);$("auto").textContent="⏸ Pausar automático";}};
  $("voice").onclick=()=>{voiceOn=!voiceOn;$("voice").textContent=voiceOn?"🔊 Voz activada":"🔇 Voz desactivada";};
  $("mode").value=state.mode||"Cartón Lleno (Bingo)";
  $("mode").onchange=()=>update(roomRef(currentRoom,"state"),{mode:$("mode").value,updatedAt:Date.now()});
  $("reset").onclick=async()=>{if(!confirm("¿Iniciar un nuevo juego y borrar las bolitas sorteadas?"))return;if(autoTimer){clearInterval(autoTimer);autoTimer=null;}$("auto").textContent="▶ Automático";await update(roomRef(currentRoom,"state"),{called:[],history:[],game:(state.game||1)+1,updatedAt:Date.now()});};
}
async function drawOne(){
  if(!isAdmin||!currentRoom)return;
  const current=[...(state.called||[])];const left=Array.from({length:75},(_,i)=>i+1).filter(n=>!current.includes(n));
  if(!left.length){if(autoTimer){clearInterval(autoTimer);autoTimer=null;}$("auto").textContent="▶ Automático";return;}
  const n=left[Math.floor(Math.random()*left.length)];
  const next=[...current,n];
  await update(roomRef(currentRoom,"state"),{called:next,history:next,updatedAt:Date.now()});
  speak(n);
}
function qr(img,url){img.src=`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}`;}
function patternWon(card,called,mode){
  const a=card.numbers, has=(r,c)=>a[r][c]===0||called.includes(a[r][c]);
  const line=(cells)=>cells.every(([r,c])=>has(r,c));
  if(mode==="Cartón Lleno (Bingo)")return a.every((row,r)=>row.every((_,c)=>has(r,c)));
  if(mode==="Línea Horizontal")return a.some((_,r)=>line(Array.from({length:5},(_,c)=>[r,c])));
  if(mode==="Línea Vertical")return Array.from({length:5},(_,c)=>line(Array.from({length:5},(_,r)=>[r,c]))).some(Boolean);
  if(mode==="Diagonal")return line([[0,0],[1,1],[2,2],[3,3],[4,4]])||line([[0,4],[1,3],[2,2],[3,1],[4,0]]);
  if(mode==="Cuatro Esquinas")return line([[0,0],[0,4],[4,0],[4,4]]);
  if(mode==="Letra X")return line([[0,0],[1,1],[2,2],[3,3],[4,4]])&&line([[0,4],[1,3],[2,2],[3,1],[4,0]]);
  if(mode==="Marco / Orilla")return [[0,0],[0,1],[0,2],[0,3],[0,4],[1,0],[2,0],[3,0],[4,0],[1,4],[2,4],[3,4],[4,4],[4,1],[4,2],[4,3]].every(([r,c])=>has(r,c));
  return false;
}
function renderPlayer(){
  const called=state.called||[];
  $("playerLast").textContent=ballLabel(called.at(-1));
  $("playerCountCalled").textContent=`${called.length} / 75`;
  $("playerMode").textContent=state.mode||"Bingo";
  $("playerHistory").innerHTML=called.slice(-10).reverse().map(n=>`<span class="chip">${ballLabel(n)}</span>`).join("");
  const area=$("myCards");area.innerHTML="";
  cardsForPlayer.forEach((card,index)=>{
    const wrap=document.createElement("article");wrap.className="bcard";
    const title=document.createElement("div");title.innerHTML=`<b>Cartón ${index+1}</b> <span style="float:right;color:#64748b">N.º ${card.id}</span>`;
    const lettersEl=document.createElement("div");lettersEl.className="btitle";lettersEl.innerHTML=letters.map(x=>`<span>${x}</span>`).join("");
    const grid=document.createElement("div");grid.className="numbers";
    card.numbers.flat().forEach((n,i)=>{
      const el=document.createElement("div");el.className="num"+(n===0?" free":"")+(n===0||called.includes(n)?" marked":"");el.textContent=n===0?"LIBRE":n;
      grid.append(el);
    });
    const claim=document.createElement("button");claim.className="gold claim";claim.textContent="¡CANTAR BINGO!";
    claim.onclick=()=>sendClaim(card);
    wrap.append(title,lettersEl,grid,claim);area.append(wrap);
  });
}
async function sendClaim(card){
  const won=patternWon(card,state.called||[],state.mode||"Cartón Lleno (Bingo)");
  const message=$("playerMessage");message.classList.remove("hidden","ok","warn");
  if(!won){message.textContent="Todavía no se cumple la modalidad seleccionada en este cartón. Revisa tus números.";message.classList.add("warn");return;}
  const snap=await get(roomRef(currentRoom,`players/${uid}`));const p=snap.val()||{};
  const claims=[...(p.claims||[])];claims.push({cardId:card.id,mode:state.mode,status:"pending",createdAt:Date.now()});
  await update(roomRef(currentRoom,`players/${uid}`),{claims});
  message.textContent="¡Solicitud enviada! El administrador revisará tu cartón.";message.classList.add("ok");
}
async function joinAsPlayer(){
  currentRoom=roomFromUrl||safeRoom($("roomCode").value.toUpperCase());
  if(!currentRoom){statusHome("Escribe el código de la sala.");return;}
  const snap=await get(roomRef(currentRoom,"meta"));if(!snap.exists()){statusHome("No encontramos esa sala. Revisa el código.");return;}
  isAdmin=false;history.replaceState({}, "", `?role=player&room=${currentRoom}`);show("player");$("playerRoomLabel").textContent=currentRoom;
  $("getCards").onclick=async()=>{
    const name=$("playerName").value.trim();if(!name){$("playerMessage").textContent="Escribe tu nombre para continuar.";$("playerMessage").classList.remove("hidden");return;}
    const qty=Number($("cardQty").value);cardsForPlayer=Array.from({length:qty},randomCard);
    await set(roomRef(currentRoom,`players/${uid}`),{name,cards:cardsForPlayer,claims:[],joinedAt:Date.now()});
    $("playerGame").classList.remove("hidden");$("playerStatus").textContent="Conectado";
    onValue(roomRef(currentRoom,"state"),s=>{state=s.val()||{called:[]};renderPlayer();});
    onValue(roomRef(currentRoom,`players/${uid}`),s=>{const p=s.val();if(p?.cards){cardsForPlayer=p.cards;renderPlayer();}});
    renderPlayer();$("getCards").disabled=true;$("getCards").textContent="Cartones asignados";
  };
}
async function boot(){
  if(!configured){show("home");statusHome("Antes de jugar online, configura Firebase en firebase-config.js y publica el proyecto en un hosting HTTPS. Revisa el archivo LEEME.");return;}
  app=initializeApp(firebaseConfig);auth=getAuth(app);db=getDatabase(app);
  await signInAnonymously(auth);
  onAuthStateChanged(auth,async user=>{
    if(!user)return;uid=user.uid;
    try{
      if(role==="admin"&&roomFromUrl){currentRoom=roomFromUrl;await openAdmin();}
      else if(role==="player"&&roomFromUrl){await joinAsPlayer();}
      else show("home");
    }catch(e){show("home");statusHome(e.message||"No se pudo abrir la sala.");}
  });
}
$("createRoom").addEventListener("click",async()=>{if(!configured)return;try{await createRoom();}catch(e){statusHome(e.message);}});
$("joinRoom").addEventListener("click",async()=>{if(!configured)return;try{await joinAsPlayer();}catch(e){statusHome(e.message);}});
boot();
