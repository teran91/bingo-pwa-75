import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase, ref, get, set, update, onValue, onDisconnect, runTransaction } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const letters = ["B","I","N","G","O"] ;
const ADMIN_EMAIL = "teran91_2000@hotmail.com";
const params = new URLSearchParams(location.search);
const role = params.get("role"), roomFromUrl = (params.get("room")||"").toUpperCase();
const adminPageFile = location.pathname.toLowerCase().endsWith("admin-movil.html") ? "admin-movil.html" : "admin.html";
const isAdminPage = location.pathname.toLowerCase().endsWith("admin.html") || location.pathname.toLowerCase().endsWith("admin-movil.html");
const configured = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("REEMPLAZAR") && firebaseConfig.databaseURL && !firebaseConfig.databaseURL.includes("REEMPLAZAR");
let app, auth, db, uid, currentRoom, isAdmin=false, state={}, players={}, presence={}, autoTimer=null, voiceOn=true, cardsForPlayer=[], playerClaims=[], adminRequests={}, presenceListener=null;
let databaseConnected=false, firebaseConnected=false, browserOnline=navigator.onLine, drawInProgress=false, backups={};
let rouletteNames=[], rouletteAngle=0, rouletteBusy=false, rouletteBinguitoCandidates=null; let pendingPlayersInitialized=false, previousPendingPlayers=new Set();
const claimLocks = new Set();
let playerNotificationSequence=0;
function showPlayerNewGameIntro(gameNumber){
  let overlay=document.getElementById("playerNewGameIntro");
  if(!overlay){
    const style=document.createElement("style");
    style.id="playerNewGameIntroStyles";
    style.textContent=`
      #playerNewGameIntro{position:fixed;inset:0;z-index:20000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(14px,3vh,28px);padding:24px;text-align:center;color:#fff;overflow:hidden;background:radial-gradient(ellipse at 50% 18%,#1d4ed8 0%,#102b50 42%,#020817 100%);opacity:0;animation:newGameIntroIn .55s ease-out forwards}
      #playerNewGameIntro:before,#playerNewGameIntro:after{content:"";position:absolute;width:min(90vw,720px);aspect-ratio:1;border:1px solid #facc1533;border-radius:50%;pointer-events:none;animation:newGameRings 7s ease-out infinite}
      #playerNewGameIntro:after{width:min(68vw,520px);animation-delay:1s}
      #playerNewGameIntro .new-game-kicker{position:relative;color:#fde68a;font-weight:1000;letter-spacing:.25em;font-size:clamp(.75rem,2vw,1rem);text-transform:uppercase}
      #playerNewGameIntro .new-game-letters{position:relative;display:flex;justify-content:center;gap:clamp(5px,2vw,16px);width:100%;max-width:820px}
      #playerNewGameIntro .new-game-letters span{display:grid;place-items:center;flex:1;max-width:145px;aspect-ratio:1;border:2px solid #fff1a8;border-radius:clamp(12px,3vw,26px);font-size:clamp(2.5rem,12vw,7rem);font-weight:1000;color:#fff5bf;background:linear-gradient(145deg,#2563eb,#102b50 65%,#071426);box-shadow:0 0 0 5px #facc1515,0 0 32px #facc1544,inset 0 2px 12px #ffffff35;text-shadow:0 0 22px #facc15;opacity:0;transform:translateY(38px) scale(.65);animation:newGameLetterIn .65s cubic-bezier(.2,.9,.2,1) forwards,newGameLetterGlow 1.8s ease-in-out 1s infinite alternate}
      #playerNewGameIntro .new-game-letters span:nth-child(2){animation-delay:.12s,1.12s}
      #playerNewGameIntro .new-game-letters span:nth-child(3){animation-delay:.24s,1.24s}
      #playerNewGameIntro .new-game-letters span:nth-child(4){animation-delay:.36s,1.36s}
      #playerNewGameIntro .new-game-letters span:nth-child(5){animation-delay:.48s,1.48s}
      #playerNewGameIntro h1{position:relative;margin:0;color:#fff;font-size:clamp(1.7rem,6vw,3.8rem);font-weight:1000;text-shadow:0 5px 24px #0009;animation:newGameTextIn .7s .45s both}
      #playerNewGameIntro .new-game-luck{position:relative;margin:0;color:#fde68a;font-size:clamp(1.2rem,4vw,2rem);font-weight:950;text-shadow:0 0 20px #f59e0b66;animation:newGameTextIn .7s .65s both}
      #playerNewGameIntro .new-game-number{position:relative;color:#bfdbfe;font-weight:800;letter-spacing:.12em;font-size:.9rem;animation:newGameTextIn .7s .8s both}
      #playerNewGameIntro.new-game-out{animation:newGameIntroOut .65s ease-in forwards}
      @keyframes newGameIntroIn{to{opacity:1}}@keyframes newGameIntroOut{to{opacity:0;visibility:hidden}}
      @keyframes newGameLetterIn{to{opacity:1;transform:translateY(0) scale(1)}}@keyframes newGameLetterGlow{from{filter:brightness(1)}to{filter:brightness(1.35);box-shadow:0 0 0 7px #facc1522,0 0 48px #facc1588,inset 0 2px 12px #ffffff55}}
      @keyframes newGameTextIn{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
      @keyframes newGameRings{0%{transform:scale(.65);opacity:0}35%{opacity:.6}100%{transform:scale(1.2);opacity:0}}
      @media(max-width:480px){#playerNewGameIntro{gap:18px;padding:16px}#playerNewGameIntro .new-game-letters{gap:5px}#playerNewGameIntro .new-game-letters span{border-radius:10px;border-width:1px}}
      @media(prefers-reduced-motion:reduce){#playerNewGameIntro,#playerNewGameIntro *{animation:none!important;opacity:1!important;transform:none!important}}
    `;
    document.head.append(style);
    overlay=document.createElement("section");
    overlay.id="playerNewGameIntro";
    overlay.setAttribute("role","status");
    overlay.setAttribute("aria-live","polite");
    document.body.append(overlay);
  }
  clearTimeout(window.playerNewGameIntroTimer);
  overlay.classList.remove("new-game-out");
  overlay.innerHTML='<div class="new-game-kicker">BINGO 75 · NUEVA PARTIDA</div><div class="new-game-letters" aria-label="BINGO"><span>B</span><span>I</span><span>N</span><span>G</span><span>O</span></div><h1>¡COMIENZA UN NUEVO JUEGO!</h1><p class="new-game-luck">¡Mucha suerte a todos!</p><div class="new-game-number">PARTIDA #'+Number(gameNumber||1)+'</div>';
  overlay.style.display="flex";
  window.playerNewGameIntroTimer=setTimeout(()=>{
    overlay.classList.add("new-game-out");
    setTimeout(()=>{if(overlay)overlay.style.display="none";},700);
  },6500);
}
function addPlayerNotification(title,message,options={}){
  const toastMs=10000;
  const stack=$("playerToastStack"),history=$("playerNotificationHistory");
  if(!stack||!history)return;
  const toast=document.createElement("div");
  toast.className="player-toast player-toast-big";
  const icon=options.big?"🏆":"🔔";
  const heading=document.createElement("strong");heading.textContent=icon+" "+title;
  const body=document.createElement("span");body.textContent=message;
  toast.append(heading,body);stack.append(toast);
  const item=document.createElement("div");item.className="player-notification-item";
  const itemTitle=document.createElement("strong");itemTitle.textContent=icon+" "+title;
  const itemText=document.createElement("span");itemText.textContent=message;
  item.append(itemTitle,itemText);history.prepend(item);
  const notificationButton=$("playerNotificationsButton");
  if(notificationButton)notificationButton.textContent="🔔 Notificaciones ("+history.querySelectorAll(".player-notification-item").length+")";
  setTimeout(()=>{toast.classList.add("notification-leave");setTimeout(()=>toast.remove(),350);},toastMs);
  setTimeout(()=>{item.classList.add("notification-leave");setTimeout(()=>{item.remove();const button=$("playerNotificationsButton");if(button)button.textContent="🔔 Notificaciones ("+history.querySelectorAll(".player-notification-item").length+")";},350);},30000);
}
const statusHome = msg => { $("homeStatus").textContent=msg; $("homeStatus").classList.remove("hidden"); };
const roomRef = (room, path="") => ref(db, `rooms/${room}${path ? "/"+path : ""}`);
function updateDatabaseConnection(connected){
  if(typeof connected==="boolean")firebaseConnected=connected;
  databaseConnected=firebaseConnected&&browserOnline&&navigator.onLine;
  if(!databaseConnected&&autoTimer)stopAuto();
  const label=databaseConnected?"Conectado":"Sin conexión · reconectando…";
  const adminConnection=$("connection");
  if(adminConnection)adminConnection.textContent=label;
  const playerConnection=$("playerStatus");
  if(playerConnection)playerConnection.textContent=label;
}
window.addEventListener("offline",()=>{browserOnline=false;updateDatabaseConnection(false);});
window.addEventListener("online",()=>{browserOnline=true;updateDatabaseConnection();});
const safeRoom = s => s.replace(/[^A-Z0-9]/g,"").slice(0,8);
function show(section){["home","admin","player"].forEach(id=>$(id).classList.toggle("hidden",id!==section));}
function showAdminHome(loggedIn){
  const loginPanel=$("adminLoginPanel"),actions=$("adminHomeActions");
  if(loginPanel)loginPanel.classList.toggle("hidden",!!loggedIn);
  if(actions)actions.classList.toggle("hidden",!loggedIn);
  const lastCode=(()=>{try{return localStorage.getItem("bingo75_last_admin_room")||"";}catch{return "";}})();
  const lastPanel=$("lastRoomPanel"),lastLabel=$("lastRoomCode");
  if(lastPanel)lastPanel.classList.toggle("hidden",!loggedIn||!lastCode);
  if(lastLabel)lastLabel.textContent=lastCode||"";
  const status=$("loginStatus");if(status&&loggedIn){status.classList.add("hidden");status.textContent="";}
}
async function continueLastAdminRoom(){
  let code="";try{code=localStorage.getItem("bingo75_last_admin_room")||"";}catch{}
  if(!code){showAdminHome(true);return;}
  const snap=await get(roomRef(code,"meta"));
  if(!snap.exists()){
    try{localStorage.removeItem("bingo75_last_admin_room");}catch{}
    showAdminHome(true);
    statusHome("La última sala ya no está disponible. Puedes crear una sala nueva.");
    return;
  }
  currentRoom=code;
  history.replaceState({},"",`./${adminPageFile}?role=admin&room=${code}`);
  await openAdmin();
}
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
  const participantTotal=Object.keys(players).length;
  const cardTotal=Object.values(players).reduce((sum,p)=>sum+(Array.isArray(p.cards)?p.cards.length:0),0);
  const onlineTotal=Object.values(presence).filter(connections=>connections&&Object.values(connections).some(connection=>connection&&connection.online===true)).length;
  $("playerCount").textContent=participantTotal;
  if($("liveParticipants"))$("liveParticipants").textContent=participantTotal;
  if($("liveOnline"))$("liveOnline").textContent=onlineTotal;
  if($("liveCards"))$("liveCards").textContent=cardTotal;
  if($("liveCalled"))$("liveCalled").textContent=`${called.length} / 75`;
  if($("liveRemaining"))$("liveRemaining").textContent=75-called.length;
  renderClaims();
  renderWinners();
  renderGameResults();
  renderParticipantAssignments();
  renderDeliveredCards();
  renderBinguitoPanel();
  renderFreeGamePanel();
  renderRouletteClaimOptions();
}
function updateAdminListLimit(list){
  if(!list||!["participantAssignments","winners","gameResults","backupList"].includes(list.id))return;
  const rows=[...list.children].filter(row=>row.classList?.contains("item"));
  const expanded=list.dataset.expanded==="true";
  rows.forEach((row,index)=>row.classList.toggle("admin-list-limit-hidden",!expanded&&index>=5));
  list.querySelector("[data-limit-toggle]")?.remove();
  if(rows.length<=5){list.dataset.expanded="false";return;}
  const toggle=document.createElement("button");
  toggle.type="button";
  toggle.className="blue";
  toggle.dataset.limitToggle="true";
  toggle.style.cssText="display:block;width:100%;margin:12px 0;padding:12px;font-weight:800";
  toggle.textContent=expanded?"Mostrar menos":`Mostrar todos (${rows.length})`;
  toggle.addEventListener("click",()=>{
    list.dataset.expanded=expanded?"false":"true";
    updateAdminListLimit(list);
  });
  list.append(toggle);
}

function renderDeliveredCards(){
  const list=$("deliveredCardsList");
  if(!list)return;
  const entries=Object.entries(players).filter(([,player])=>Array.isArray(player.cards)&&player.cards.length);
  if(!entries.length){list.innerHTML='<p class="muted">Todavía no hay cartones entregados.</p>';return;}
  list.innerHTML="";
  entries.forEach(([playerId,player])=>{
    const row=document.createElement("div");row.className="item";
    const left=document.createElement("div");
    left.innerHTML='<b>'+escapeHtml(player.name||"Jugador")+'</b><div class="muted">'+player.cards.length+' cartón(es) entregado(s)</div>';
    const view=document.createElement("button");view.type="button";view.className="blue";view.textContent="Ver cartones";
    view.addEventListener("click",()=>showDeliveredPlayerCards(playerId));
    row.append(left,view);list.append(row);
  });
}
function showDeliveredPlayerCards(playerId){
  const player=players[playerId];
  const cards=Array.isArray(player?.cards)?player.cards:[];
  if(!cards.length){alert("Este jugador no tiene cartones asignados.");return;}
  let modal=document.getElementById("deliveredCardsModal");
  if(!modal){
    const style=document.createElement("style");
    style.id="deliveredCardsModalStyles";
    style.textContent=`
      #deliveredCardsModal{position:fixed;inset:0;z-index:20001;display:none;align-items:center;justify-content:center;padding:12px;background:#020817eF;backdrop-filter:blur(8px)}
      #deliveredCardsModal.show{display:flex}
      #deliveredCardsModal .delivered-wrap{width:min(760px,100%);max-height:94vh;overflow:auto;padding:clamp(14px,3vw,24px);border:2px solid #60a5fa;border-radius:20px;background:linear-gradient(145deg,#102b4a,#071426 75%);color:#f8fafc;box-shadow:0 20px 70px #000c}
      #deliveredCardsModal .delivered-top{display:flex;justify-content:space-between;align-items:center;gap:12px;position:sticky;top:0;background:#102b4a;padding-bottom:12px;z-index:1}
      #deliveredCardsModal h2{margin:0;color:#bfdbfe;font-size:clamp(1.1rem,4vw,1.45rem)}
      #deliveredCardsModal .delivered-card{padding:12px;margin:12px 0;border:1px solid #365575;border-radius:14px;background:#0b1c32}
      #deliveredCardsModal .delivered-card-title{font-weight:900;color:#fde68a;margin-bottom:9px}
      #deliveredCardsModal .delivered-head,#deliveredCardsModal .delivered-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
      #deliveredCardsModal .delivered-head span{display:grid;place-items:center;padding:5px 2px;border-radius:7px;background:#1d4ed8;color:white;font-weight:900}
      #deliveredCardsModal .delivered-grid{margin-top:5px}
      #deliveredCardsModal .delivered-cell{aspect-ratio:1;display:grid;place-items:center;border-radius:7px;background:#e2e8f0;color:#0f172a;font-weight:900;font-size:clamp(.85rem,3.5vw,1.15rem)}
      #deliveredCardsModal .delivered-cell.free{background:#1d4ed8;color:white;border:1px solid #facc15;font-size:clamp(.55rem,2.4vw,.75rem)}
      @media(max-width:420px){#deliveredCardsModal{padding:6px}#deliveredCardsModal .delivered-wrap{padding:10px}#deliveredCardsModal .delivered-card{padding:8px}#deliveredCardsModal .delivered-head,#deliveredCardsModal .delivered-grid{gap:3px}}
    `;
    document.head.append(style);
    modal=document.createElement("div");
    modal.id="deliveredCardsModal";
    modal.setAttribute("role","dialog");
    modal.setAttribute("aria-modal","true");
    modal.innerHTML='<div class="delivered-wrap"><div class="delivered-top"><h2 id="deliveredCardsTitle"></h2><button type="button" class="danger" id="deliveredCardsClose">✕ Cerrar</button></div><div id="deliveredCardsContent"></div></div>';
    document.body.append(modal);
    const close=()=>modal.classList.remove("show");
    modal.querySelector("#deliveredCardsClose").addEventListener("click",close);
    modal.addEventListener("click",event=>{if(event.target===modal)close();});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&modal.classList.contains("show"))close();});
  }
  modal.querySelector("#deliveredCardsTitle").textContent="Cartones de "+(player.name||"Jugador")+" · "+cards.length;
  const content=modal.querySelector("#deliveredCardsContent");
  content.innerHTML="";
  cards.forEach((card,index)=>{
    const section=document.createElement("section");section.className="delivered-card";
    const heading=document.createElement("div");heading.className="delivered-card-title";heading.textContent="Cartón "+(card.id??(index+1));
    section.append(heading);
    if(!Array.isArray(card.numbers)){const note=document.createElement("p");note.className="muted";note.textContent="No se pudo leer la numeración de este cartón.";section.append(note);content.append(section);return;}
    const head=document.createElement("div");head.className="delivered-head";
    ["B","I","N","G","O"].forEach(letter=>{const cell=document.createElement("span");cell.textContent=letter;head.append(cell);});
    const grid=document.createElement("div");grid.className="delivered-grid";
    card.numbers.forEach(row=>row.forEach(number=>{const cell=document.createElement("div");cell.className="delivered-cell"+(Number(number)===0?" free":"");cell.textContent=Number(number)===0?"LIBRE":String(number);grid.append(cell);}));
    section.append(head,grid);content.append(section);
  });
  modal.classList.add("show");
}

function renderParticipantAssignments(){
  const list=$("participantAssignments");
  const entries=Object.entries(players);
  const pending=entries.filter(([,p])=>!Array.isArray(p.cards)||p.cards.length===0);
  const notice=$("cartonNotice");
  if(notice){
    if(pending.length){
      notice.classList.remove("hidden");
      notice.style.setProperty("display","block","important");
      notice.style.setProperty("position","fixed","important");
      notice.style.setProperty("z-index","10010","important");
      notice.style.setProperty("left",window.innerWidth<=600?"8px":"auto","important");
      notice.style.setProperty("right",window.innerWidth<=600?"8px":"16px","important");
      notice.style.setProperty("width",window.innerWidth<=600?"calc(100vw - 16px)":"min(520px,calc(100vw - 32px))","important");
      const winnerNotice=$("bingoWinNotice");
      const winnerBottom=winnerNotice&&!winnerNotice.classList.contains("is-minimized")?winnerNotice.getBoundingClientRect().bottom:0;
      const top=winnerBottom>0?Math.min(window.innerHeight-150,winnerBottom+12):16;
      notice.style.setProperty("top",Math.max(8,top)+"px","important");
      const names=pending.slice(0,3).map(([,p])=>p.name||"Jugador").join(", ");
      const text=$("cartonNoticeText");
      if(text)text.textContent=pending.length+" persona(s) esperan la asignación de sus cartones: "+names+(pending.length>3?" y más":"")+"."; 
    }else{
      notice.classList.add("hidden");
      notice.style.setProperty("display","none","important");
    }
  }
  if(!entries.length){list.innerHTML='<p class="muted">Esperando participantes…</p>';return;}
  list.innerHTML="";
  entries.forEach(([id,p])=>{
    const row=document.createElement("div");row.className="item";
    const left=document.createElement("div");
    const count=(p.cards||[]).length;
    left.innerHTML=`<b>${escapeHtml(p.name||"Jugador")}</b><div class="muted">${count?count+" cartón(es) asignado(s)":"Pendiente de asignación"}</div>`;
    const right=document.createElement("div");right.className="actions";
    const select=document.createElement("select");select.setAttribute("aria-label",`Cantidad de cartones para ${p.name||"jugador"}`);select.style.maxWidth="110px";select.style.background="#071426";select.style.color="white";select.style.padding="9px";select.style.borderRadius="9px";select.style.border="1px solid #29415f";
    for(let n=1;n<=10;n++){const opt=document.createElement("option");opt.value=String(n);opt.textContent=`${n} cartón${n>1?"es":""}`;select.append(opt);}
    select.value=String(Math.max(1,Math.min(10,count||1)));
    const assign=document.createElement("button");assign.className="primary";assign.textContent=count?"Actualizar":"Asignar";
    assign.onclick=async()=>{assign.disabled=true;assign.textContent="Guardando…";try{const qty=Number(select.value);const cards=Array.from({length:qty},randomCard);await update(roomRef(currentRoom,`players/${id}`),{cards,assignedAt:Date.now()});}catch(e){alert("No se pudieron asignar los cartones: "+e.message);}finally{assign.disabled=false;assign.textContent=count?"Actualizar":"Asignar";}};
    right.append(select,assign);row.append(left,right);list.append(row);
  });
  updateAdminListLimit(list);
}
function renderAdminRequests(){
  const list=$("adminRequests");if(!list)return;
  const entries=Object.entries(adminRequests||{});
  if(!entries.length){list.innerHTML="";return;}
  list.innerHTML='<h3>Solicitudes para administrar desde otro dispositivo</h3>';
  entries.forEach(([requestUid,req])=>{
    const row=document.createElement("div");row.className="item";
    const label=document.createElement("div");label.innerHTML=`<b>Nuevo dispositivo</b><div class="muted">Solicitud recibida ${new Date(req.createdAt||Date.now()).toLocaleString()}</div>`;
    const actions=document.createElement("div");actions.className="actions";
    const approve=document.createElement("button");approve.className="primary";approve.textContent="Autorizar";approve.onclick=async()=>{approve.disabled=true;try{await set(roomRef(currentRoom,`meta/admins/${requestUid}`),true);await set(roomRef(currentRoom,`meta/adminRequests/${requestUid}`),null);}catch(e){alert("No se pudo autorizar: "+e.message);}finally{approve.disabled=false;}};
    const reject=document.createElement("button");reject.className="danger";reject.textContent="Rechazar";reject.onclick=()=>set(roomRef(currentRoom,`meta/adminRequests/${requestUid}`),null);
    actions.append(approve,reject);row.append(label,actions);list.append(row);
  });
}
function ensureBingoNoticeStyles(){
  if(document.getElementById("bingoWinNoticeStyles"))return;
  const style=document.createElement("style");style.id="bingoWinNoticeStyles";
  style.textContent=`.bingo-win-notice{position:fixed;z-index:10000;top:24px;right:16px;width:min(540px,calc(100vw - 32px));padding:16px;border:2px solid #facc15;border-radius:16px;background:linear-gradient(135deg,#102b4a,#071426 68%,#422006);color:#fff7cc;box-shadow:0 16px 44px #000b;animation:bingoWinPop .35s ease both}.bingo-win-heading{font-weight:1000;font-size:1.05rem;color:#fde68a;letter-spacing:.02em}.bingo-win-detail{margin:7px 0 12px;line-height:1.45}.bingo-win-actions{display:flex;gap:8px;flex-wrap:wrap}.bingo-win-actions button{flex:1 1 auto;min-height:42px}.claim-highlight{outline:3px solid #facc15!important;box-shadow:0 0 0 5px #facc1544,0 12px 28px #0008!important;animation:claimHighlight .65s ease-in-out 3}@keyframes bingoWinPop{from{opacity:0;transform:translateY(-12px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}@keyframes claimHighlight{50%{background:#59430d}}@media(max-width:760px){.bingo-win-notice{top:92px;left:8px;right:8px;width:auto;padding:13px}.bingo-win-notice.is-minimized{display:none}.bingo-win-heading{font-size:.94rem}.bingo-win-actions{display:grid;grid-template-columns:1fr 1fr}.bingo-win-actions button:last-child{grid-column:1/-1}.bingo-win-restore{position:fixed;z-index:19999;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:calc(100vw - 24px);padding:11px 15px;border:1px solid #facc15;border-radius:999px;background:linear-gradient(110deg,#713f12,#422006);color:#fff7cc;font-weight:900;box-shadow:0 8px 28px #000b}.bingo-win-restore[hidden]{display:none}}@media(prefers-reduced-motion:reduce){.bingo-win-notice,.claim-highlight{animation:none!important}}`;
  document.head.append(style);
}
function minimizeBingoNotice(){
  const notice=$("bingoWinNotice");
  if(!notice||window.innerWidth>760)return;
  notice.classList.add("is-minimized");
  let restore=$("bingoWinRestore");
  if(!restore){
    restore=document.createElement("button");
    restore.type="button";restore.id="bingoWinRestore";restore.className="bingo-win-restore";restore.style.zIndex="10030";
    restore.textContent="🏆 Ganador pendiente · Mostrar aviso";
    restore.onclick=()=>{notice.classList.remove("is-minimized");restore.hidden=true;};
    document.body.append(restore);
  }
  restore.hidden=false;
}
function removeBingoRestore(){
  const restore=$("bingoWinRestore");
  if(restore)restore.remove();
}
function focusClaimsSection(){
  const fold=$("mobileClaims"),list=$("claims");
  if(fold)fold.open=true;
  const target=fold||list;
  if(target)setTimeout(()=>target.scrollIntoView({behavior:"smooth",block:"start"}),fold?120:0);
  if(list){
    list.style.transition="box-shadow .25s ease";
    list.style.boxShadow="0 0 0 3px #facc15,0 0 24px #facc1588";
    setTimeout(()=>list.style.boxShadow="",1800);
  }
}
function focusBingoClaim(playerId,index){
  focusClaimsSection();
  const row=document.getElementById(`claim-${playerId}-${index}`);
  if(row)setTimeout(()=>{
    row.scrollIntoView({behavior:"smooth",block:"center"});
    row.classList.remove("claim-highlight");void row.offsetWidth;row.classList.add("claim-highlight");
    setTimeout(()=>row.classList.remove("claim-highlight"),2600);
  },160);
}
async function continueBingoClaim(playerId,index){
  const p=players[playerId];if(!p)throw new Error("No se encontró al jugador.");
  const claims=[...(p.claims||[])],claim=claims[index];if(!claim||claim.status!=="pending"||claim.continuedAt)return;
  claims[index]={...claim,continuedAt:Date.now()};
  await update(roomRef(currentRoom,`players/${playerId}`),{claims});
  players[playerId]={...p,claims};renderAdmin();
}
function showClaimCard(playerId,cardId,claim){
  // En móvil, ocultar siempre el aviso flotante al abrir cualquier revisión de cartón.
  minimizeBingoNotice();
  const player=players[playerId];
  const card=(player?.cards||[]).find(item=>String(item.id)===String(cardId));
  if(!card||!Array.isArray(card.numbers)){
    alert("No se encontró el cartón asignado a este jugador. Actualiza el panel e inténtalo nuevamente.");
    return;
  }
  let modal=document.getElementById("claimCardReviewModal");
  if(!modal){
    const style=document.createElement("style");
    style.id="claimCardReviewStyles";
    style.textContent=`
      #claimCardReviewModal{position:fixed;inset:0;z-index:20000;display:none;align-items:center;justify-content:center;padding:14px;background:#020817eF;backdrop-filter:blur(9px)}
      #claimCardReviewModal.show{display:flex}
      #claimCardReviewModal .review-card{width:min(620px,100%);max-height:94vh;overflow:auto;padding:clamp(16px,3vw,26px);border:2px solid #facc15;border-radius:22px;background:linear-gradient(145deg,#102b4a,#071426 75%);color:#f8fafc;box-shadow:0 20px 70px #000c}
      #claimCardReviewModal .review-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px}
      #claimCardReviewModal .review-top h2{margin:0;color:#fde68a;font-size:clamp(1.15rem,4vw,1.55rem)}
      #claimCardReviewModal .review-meta{color:#bfdbfe;font-weight:700;line-height:1.55;margin:8px 0 16px}
      #claimCardReviewModal .review-bingo-head,#claimCardReviewModal .review-bingo-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}
      #claimCardReviewModal .review-bingo-head span{display:grid;place-items:center;padding:8px 2px;border-radius:9px;background:linear-gradient(145deg,#2563eb,#1e3a8a);color:#fff;font-size:clamp(1.1rem,5vw,1.55rem);font-weight:1000}
      #claimCardReviewModal .review-bingo-grid{margin-top:7px}
      #claimCardReviewModal .review-bingo-cell{aspect-ratio:1;display:grid;place-items:center;border:2px solid #ffffff18;border-radius:10px;background:#e2e8f0;color:#0f172a;font-size:clamp(1rem,4vw,1.35rem);font-weight:1000}
      #claimCardReviewModal .review-bingo-cell.called{background:linear-gradient(145deg,#fde047,#f59e0b 60%,#ea5808);border-color:#fff2a8;box-shadow:0 0 12px #facc1580}#claimCardReviewModal .review-bingo-cell.winning{background:linear-gradient(145deg,#fef08a,#facc15 55%,#d97706);border:3px solid #fff7ae;box-shadow:0 0 0 2px #f59e0b66,0 0 16px #facc15aa;color:#422006}
      #claimCardReviewModal .review-bingo-cell.free{background:#1d4ed8;color:#fff;border-color:#facc15;font-size:clamp(.62rem,2.8vw,.8rem)}
      #claimCardReviewModal .review-legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:14px;color:#dbeafe;font-size:.85rem}
      #claimCardReviewModal .review-dot{display:inline-block;width:12px;height:12px;border-radius:4px;vertical-align:-1px;margin-right:5px}
      #claimCardReviewModal .review-close{white-space:nowrap}
      @media(max-width:420px){#claimCardReviewModal{padding:8px}#claimCardReviewModal .review-card{padding:13px;border-radius:16px}#claimCardReviewModal .review-bingo-head,#claimCardReviewModal .review-bingo-grid{gap:4px}#claimCardReviewModal .review-bingo-cell{border-radius:7px;border-width:1px}}
      @media(prefers-reduced-motion:no-preference){#claimCardReviewModal.show .review-card{animation:claimCardPop .25s ease-out}}
      @keyframes claimCardPop{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
    `;
    document.head.append(style);
    modal=document.createElement("div");
    modal.id="claimCardReviewModal";
    modal.setAttribute("role","dialog");
    modal.setAttribute("aria-modal","true");
    modal.setAttribute("aria-labelledby","claimCardReviewTitle");
    modal.innerHTML='<div class="review-card"><div class="review-top"><div><h2 id="claimCardReviewTitle">🔎 Verificación de cartón</h2><div class="review-meta" id="claimCardReviewMeta"></div></div><button type="button" class="danger review-close" id="claimCardReviewClose">✕ Cerrar</button></div><div class="review-bingo-head"><span>B</span><span>I</span><span>N</span><span>G</span><span>O</span></div><div class="review-bingo-grid" id="claimCardReviewGrid"></div><div class="review-legend"><span><i class="review-dot" style="background:#facc15"></i>Número sorteado</span><span><i class="review-dot" style="background:#e2e8f0"></i>No sorteado</span><span><i class="review-dot" style="background:#1d4ed8;border:1px solid #facc15"></i>Casilla libre</span></div><p class="muted" id="claimCardReviewCount" style="margin:14px 0 0"></p></div>';
    document.body.append(modal);
    const close=()=>modal.classList.remove("show");
    modal.querySelector("#claimCardReviewClose").addEventListener("click",close);
    modal.addEventListener("click",event=>{if(event.target===modal)close();});
    modal._closeReview=close;
  }
  const called=new Set(state.called||[]);
  const winningIndices=new Set(winningPatternIndices(card,claim?.mode||state.mode||"Cartón Lleno (Bingo)"));
  const grid=modal.querySelector("#claimCardReviewGrid");
  grid.innerHTML="";
  let marked=0,total=0;
  card.numbers.forEach((row,rowIndex)=>row.forEach((number,colIndex)=>{
    const cell=document.createElement("div");
    const free=Number(number)===0;
    const hit=!free&&called.has(Number(number));
    cell.className="review-bingo-cell"+(free?" free":hit?" called":"")+(winningIndices.has(rowIndex*5+colIndex)?" winning":"");
    cell.textContent=free?"LIBRE":String(number);
    cell.title=free?"Casilla libre":hit?"Número sorteado":"Número aún no sorteado";
    if(hit)marked++;
    if(!free)total++;
    grid.append(cell);
  }));
  const mode=claim?.mode||"Cartón Lleno (Bingo)";
  const game=Number(claim?.game||state.game||1);
  modal.querySelector("#claimCardReviewMeta").textContent=(player.name||"Jugador")+" · Cartón "+card.id+" · Partida #"+game+" · "+mode;
  modal.querySelector("#claimCardReviewCount").textContent=marked+" de "+total+" números del cartón ya fueron sorteados. Revisa el patrón correspondiente antes de confirmar el premio.";
  modal.classList.add("show");
}
function renderClaims(){
  const list=$("claims"),entries=[];
  Object.entries(players).forEach(([id,p])=>(p.claims||[]).forEach((c,i)=>entries.push({id,p,c,i})));
  const cfg=state.binguitos||{},current=(cfg.patterns||[])[Number(cfg.currentIndex)||0];
  const stageClaims=cfg.enabled&&cfg.status==="active"?entries.filter(({c})=>c.status==="pending"&&c.mode===current?.mode&&(!c.binguitoStageId||c.binguitoStageId===current?.id)&&Number(c.game||1)===Number(state.game||1)):[];
  let notice=$("binguitoClaimNotice");
  if(stageClaims.length){
    if(!notice){notice=document.createElement("div");notice.id="binguitoClaimNotice";notice.className="notice warn";notice.style.cssText="margin:0 0 12px;padding:14px;border:1px solid #facc15;background:linear-gradient(110deg,#713f12,#422006);color:#fff7cc;border-radius:12px";list.parentElement.insertBefore(notice,list);}
    notice.innerHTML="<b>🔔 ¡Solicitud de Binguito recibida!</b><div style='margin:5px 0 10px'>"+stageClaims.length+" reclamo(s) pendiente(s) para "+escapeHtml(current?.mode||"Binguito")+".</div><button type='button' class='gold' id='resolveBinguitoNotice'>Resolver Binguito</button>";
    notice.querySelector("#resolveBinguitoNotice").onclick=()=>{focusClaimsSection();setTimeout(()=>resolveBinguitoClaims(),160);};
  }else if(notice){notice.remove();}

  const normalizeClaimMode=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
  const resolutionClaims=entries.filter(({c})=>{
    const status=String(c.status||"pending").trim().toLowerCase();
    // Toda solicitud que no esté aprobada o rechazada requiere atención, sin depender del texto de la modalidad.
    return !["approved","rejected"].includes(status);
  });
  const bingoClaims=resolutionClaims.filter(({c})=>{
    const mode=normalizeClaimMode(c.mode);
    return mode.includes("bingo")||mode.includes("carton lleno");
  });
  // Identificador estable para no repetir la notificación en cada actualización de Firebase.
  const reviewId=resolutionClaims.map(({id,c})=>id+":"+String(c.claimId||c.cardId||"")+":"+Number(c.game||1)+":"+String(c.mode||"")).sort().join("|");
  // Notificación emergente independiente para el administrador (PC y móvil).
  // Se mantiene en la capa de avisos; la ventana de revisión conserva su z-index superior.
  const reviewActive=resolutionClaims.length>0;
  let winnerToast=document.getElementById("winnerClaimToast");
  if(reviewActive){
    if(!document.getElementById("winnerClaimToastStyles")){
      const toastStyle=document.createElement("style");
      toastStyle.id="winnerClaimToastStyles";
      toastStyle.textContent=`#winnerClaimToast{position:fixed!important;z-index:10040!important;left:auto;right:18px;bottom:18px;width:min(430px,calc(100vw - 36px));padding:15px 16px;border:2px solid #facc15;border-radius:15px;background:linear-gradient(135deg,#713f12,#422006 72%,#1c1917);color:#fff7cc;box-shadow:0 16px 42px #000c;display:flex;align-items:center;gap:12px;animation:winnerClaimToastIn .3s ease-out}#winnerClaimToast .toast-copy{flex:1;min-width:0}#winnerClaimToast strong{display:block;color:#fde68a;font-size:1rem;margin-bottom:4px}#winnerClaimToast span{display:block;line-height:1.35;font-size:.92rem}#winnerClaimToast .toast-actions{display:flex;gap:6px;flex-shrink:0}#winnerClaimToast button{border:1px solid #fde68a;border-radius:9px;padding:9px 10px;background:#facc15;color:#422006;font-weight:900;cursor:pointer}#winnerClaimToast button.toast-close{background:#ffffff18;color:#fff7cc;border-color:#ffffff55;padding:8px 10px}@keyframes winnerClaimToastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}@media(max-width:600px){#winnerClaimToast{left:8px;right:8px;bottom:12px;width:auto;gap:8px;padding:12px}#winnerClaimToast .toast-actions{flex-direction:column}#winnerClaimToast button{padding:8px}}`;
      document.head.append(toastStyle);
    }
    if(window.winnerClaimToastDismissedId!==reviewId){
      if(!winnerToast){
        winnerToast=document.createElement("div");
        winnerToast.id="winnerClaimToast";
        winnerToast.setAttribute("role","alert");
        winnerToast.setAttribute("aria-live","assertive");
        document.body.append(winnerToast);
      }
      const firstPending=resolutionClaims[0];
      const pendingNames=resolutionClaims.slice(0,2).map(({p})=>p.name||"Jugador").join(" y ");
      const detail=resolutionClaims.length>1
        ? resolutionClaims.length+" solicitudes pendientes. "+pendingNames+(resolutionClaims.length>2?" y otros participantes.":".")
        : (firstPending.p.name||"Jugador")+" completó "+(firstPending.c.mode||"una modalidad")+" y solicita revisión.";
      winnerToast.innerHTML="";
      const copy=document.createElement("div");copy.className="toast-copy";
      const heading=document.createElement("strong");heading.textContent="🏆 ¡Hay un ganador por revisar!";
      const message=document.createElement("span");message.textContent=detail;
      copy.append(heading,message);
      const actions=document.createElement("div");actions.className="toast-actions";
      const view=document.createElement("button");view.type="button";view.textContent="Ver solicitud";
      view.addEventListener("click",()=>{focusBingoClaim(firstPending.id,firstPending.i);});
      const close=document.createElement("button");close.type="button";close.className="toast-close";close.setAttribute("aria-label","Cerrar notificación");close.textContent="✕";
      close.addEventListener("click",()=>{window.winnerClaimToastDismissedId=reviewId;winnerToast?.remove();});
      actions.append(view,close);winnerToast.append(copy,actions);
    }else if(winnerToast){winnerToast.remove();}
  }else{
    winnerToast?.remove();
    window.winnerClaimToastDismissedId="";
  }
  // Publicar el estado de revisión para que la pantalla pública y todos los jugadores
  // sepan cuándo hay una solicitud pendiente.
  const currentReview=state.claimReview||{};
  if(Boolean(currentReview.active)!==reviewActive||String(currentReview.id||"")!==reviewId){
    const nextReview=reviewActive?{active:true,id:reviewId,count:resolutionClaims.length,mode:resolutionClaims[0].c.mode||"Bingo",updatedAt:Date.now()}:{active:false,id:"",count:0,mode:"",updatedAt:Date.now()};
    state.claimReview=nextReview;
    set(roomRef(currentRoom,"state/claimReview"),nextReview).catch(error=>console.warn("No se pudo publicar el estado de revisión:",error));
  }
  // Pausar el automático ante cualquier solicitud de premio que requiera revisión.
  if(resolutionClaims.length)stopAuto();
  // La pantalla pública cambia a «Estamos definiendo al ganador» mientras exista
  // cualquier solicitud pendiente, sin importar la modalidad del premio.
  if(resolutionClaims.length&&state.displayMode!=="bingo-pending"){
    state.displayMode="bingo-pending";
    set(roomRef(currentRoom,"state/displayMode"),"bingo-pending").catch(error=>console.warn("No se pudo activar la pantalla de revisión del ganador:",error));
  }
  // No restaurar el tablero desde renderClaims cuando la lista llega vacía:
  // los listeners de state y players pueden ejecutarse en distinto orden y provocar
  // un ciclo game/bingo-pending que hace parpadear la pantalla pública. La salida
  // de la pantalla de espera se gestiona al resolver explícitamente el último reclamo.
  // El aviso y el desempate agrupan solo reclamos pendientes de la misma partida y modalidad.
  const standardClaims=resolutionClaims.filter(({c})=>{
    const mode=normalizeClaimMode(c.mode);
    return String(c.status||"pending").trim().toLowerCase()==="pending"&&(mode.includes("bingo")||mode==="juego libre");
  });
  const firstStandard=standardClaims[0];
  const noticeClaims=firstStandard?standardClaims.filter(({c})=>
    normalizeClaimMode(c.mode)===normalizeClaimMode(firstStandard.c.mode)&&Number(c.game||1)===Number(firstStandard.c.game||1)&&String(c.binguitoStageId||"")===String(firstStandard.c.binguitoStageId||"")
  ):[];
  // Acción explícita para reunir varios reclamos de Juego Libre en la ruleta.
  // Se filtra por modalidad y partida para no mezclar premios distintos.
  // Usar los mismos criterios visuales de pendientes: cualquier reclamo no
  // aprobado ni rechazado sigue requiriendo revisión, aunque su estado tenga
  // una variante de texto. La modalidad se normaliza para tolerar diferencias.
  // Para la ruleta, usar el mismo criterio que la etiqueta visible:
  // solo los estados exactos approved/rejected dejan de mostrarse como pendientes.
  // Así no se descartan reclamos que el panel todavía presenta como "Pendiente".
  const pendingFreeGameClaims=entries.filter(({c})=>
    c.status!=="approved"&&c.status!=="rejected"&&
    normalizeClaimMode(c.mode).includes("juego libre")
  );
  // Agrupar primero por partida para no mezclar rondas distintas.
  const freeGameClaimsByGame=new Map();
  pendingFreeGameClaims.forEach(entry=>{
    const game=Number(entry.c.game||1);
    if(!freeGameClaimsByGame.has(game))freeGameClaimsByGame.set(game,[]);
    freeGameClaimsByGame.get(game).push(entry);
  });
  const currentFreeGameGroup=freeGameClaimsByGame.get(Number(state.game||1))||[];
  const sameGameGroup=[...freeGameClaimsByGame.values()].find(group=>group.length>1)||[];
  // Respaldo: si los reclamos llegaron con números de partida inconsistentes,
  // permitir el desempate cuando hay varios reclamos pendientes de Juego Libre.
  const freeGameRouletteClaims=currentFreeGameGroup.length>1
    ?currentFreeGameGroup
    :(sameGameGroup.length>1?sameGameGroup:(pendingFreeGameClaims.length>1?pendingFreeGameClaims:[]));
  // Reunir exclusivamente los reclamos de la etapa activa de Binguito y la partida actual.
  const activeBinguitoStage=(state.binguitos?.patterns||[])[Number(state.binguitos?.currentIndex)||0];
  const binguitoRouletteClaims=state.binguitos?.enabled&&state.binguitos?.status==="active"&&activeBinguitoStage
    ?entries.filter(({c})=>c.status==="pending"&&c.mode===activeBinguitoStage.mode&&(!c.binguitoStageId||c.binguitoStageId===activeBinguitoStage.id)&&Number(c.game||1)===Number(state.game||1))
    :[];
  // Mantener el aviso mientras exista un reclamo de Bingo o Juego Libre pendiente.
  let bingoNotice=$("bingoWinNotice");
  if(noticeClaims.length){
    ensureBingoNoticeStyles();
    const first=firstStandard,playerName=first.p.name||"Jugador";
    if(!bingoNotice){bingoNotice=document.createElement("div");bingoNotice.id="bingoWinNotice";bingoNotice.className="bingo-win-notice";document.body.append(bingoNotice);}
    // Mantener oculto el aviso mientras se revisa el cartón en el panel móvil.
    const reviewModalOpen=document.getElementById("claimCardReviewModal")?.classList.contains("show");
    bingoNotice.style.setProperty("position","fixed","important");
    bingoNotice.style.setProperty("z-index","10020","important");
    if(reviewModalOpen&&window.innerWidth<=760){
      bingoNotice.classList.add("is-minimized");
      bingoNotice.style.setProperty("display","none","important");
      minimizeBingoNotice();
    }else{
      bingoNotice.classList.remove("is-minimized");
      bingoNotice.style.setProperty("display","block","important");
      const restoreButton=$("bingoWinRestore");
      if(restoreButton)restoreButton.remove();
    }
    const namesSummary=noticeClaims.slice(0,5).map(x=>escapeHtml(x.p.name||"Jugador")+" · Cartón "+escapeHtml(x.c.cardId||"")).join("<br>");
    const freshClaims=noticeClaims.filter(({c})=>!c.continuedAt);
    const freeMode=normalizeClaimMode(first.c.mode)==="juego libre";
    const claimCount=noticeClaims.length;
    const continueButton=freshClaims.length?'<button type="button" class="gold" id="continueBingoDraw">▶ Continuar sorteo</button>':"";
    bingoNotice.innerHTML=`<div class="bingo-win-heading">🏆 ${freeMode?"¡FIGURA DE JUEGO LIBRE COMPLETADA!":"¡ALGUIEN COMPLETÓ EL BINGO!"}</div><div class="bingo-win-detail">${claimCount>1?`<b>Hay ${claimCount} solicitudes pendientes de ${freeMode?"Juego Libre":"Cartón Lleno"}.</b><div style="margin-top:6px">${namesSummary}${claimCount>5?"<br>y más participantes…":""}</div>`:`<b>${escapeHtml(playerName)}</b> · Cartón ${escapeHtml(first.c.cardId||"")}`} · ${escapeHtml(first.c.mode||"")} · Juego #${Number(first.c.game||1)}</div><div class="bingo-win-actions"><button type="button" class="blue" id="viewBingoPlayer">👁 Ver cartón</button>${continueButton}${claimCount>1?'<button type="button" class="purple" id="rouletteBingoClaims">🎡 Elegir ganador con ruleta</button>':""}<button type="button" class="primary" id="confirmBingoWinner">🏆 Confirmar ganador</button></div>`;
    bingoNotice.querySelector("#viewBingoPlayer").onclick=()=>{minimizeBingoNotice();showClaimCard(first.id,first.c.cardId,first.c);};
    const continueBtn=bingoNotice.querySelector("#continueBingoDraw");
    if(continueBtn)continueBtn.onclick=async e=>{e.currentTarget.disabled=true;try{await continueBingoClaim(first.id,first.i);}catch(error){alert("No se pudo continuar el sorteo: "+error.message);e.currentTarget.disabled=false;}};
    bingoNotice.querySelector("#confirmBingoWinner").onclick=async e=>{e.currentTarget.disabled=true;try{await reviewClaim(first.id,first.i,"approved");}catch(error){alert("No se pudo confirmar al ganador: "+error.message);e.currentTarget.disabled=false;}};
    const rouletteButton=bingoNotice.querySelector("#rouletteBingoClaims");
    if(rouletteButton)rouletteButton.onclick=()=>resolveBingoClaimsWithRoulette(noticeClaims);
  }else if(bingoNotice){bingoNotice.remove();removeBingoRestore();}

  if(!entries.length){list.innerHTML='<p class="muted">Aún no hay solicitudes.</p>';return;}
  list.innerHTML="";
  entries.forEach(({id,p,c,i})=>{
    const row=document.createElement("div");row.className="item";row.id=`claim-${id}-${i}`;
    const isFullCard=c.mode==="Cartón Lleno (Bingo)";
    const isFreeGame=c.mode==="Juego Libre";
    const isBinguito=!!c.binguitoStageId||(state.binguitos?.patterns||[]).some(pattern=>pattern.mode===c.mode);
    const left=document.createElement("div");
    left.innerHTML=`<b>${escapeHtml(p.name||"Jugador")}</b><div class="muted">Cartón ${escapeHtml(c.cardId||"")} · ${escapeHtml(c.mode||"")} · Juego #${Number(c.game||1)}</div>${c.automatic?'<div class="muted">Detección automática</div>':""}${isFullCard&&c.continuedAt?'<div class="muted">El sorteo continúa · solicitud pendiente</div>':""}`;
    const right=document.createElement("div");right.className="actions";
    if(isFullCard||isFreeGame||isBinguito){const viewCard=document.createElement("button");viewCard.type="button";viewCard.className="blue";viewCard.textContent="👁 Ver cartón";viewCard.onclick=()=>showClaimCard(id,c.cardId,c);right.append(viewCard);}
    const tag=document.createElement("span");tag.className="tag "+(c.status==="approved"?"ok":c.status==="rejected"?"rejected":"");tag.textContent=c.status==="approved"?"Validado":c.status==="rejected"?"Rechazado":isFullCard&&c.continuedAt?"Sorteo continúa":"Pendiente";right.append(tag);
    const activeBinguito=state.binguitos?.enabled&&["active","between"].includes(state.binguitos?.status)&&c.mode===state.mode&&Number(c.game||1)===Number(state.game||1);
    if(c.status==="pending"&&!activeBinguito){
      if(isFullCard||isFreeGame){
        const yes=document.createElement("button");yes.className="primary";yes.textContent="🏆 Dar ganador";yes.onclick=async()=>{yes.disabled=true;try{await reviewClaim(id,i,"approved");}catch(e){alert("No se pudo confirmar el ganador: "+e.message);yes.disabled=false;}};right.append(yes);
        if(!c.continuedAt){const next=document.createElement("button");next.className="gold";next.textContent="▶ Continuar";next.onclick=async()=>{next.disabled=true;try{await continueBingoClaim(id,i);}catch(e){alert("No se pudo continuar: "+e.message);next.disabled=false;}};right.append(next);}
      }else{
        const yes=document.createElement("button");yes.className="primary";yes.textContent="Confirmar ganador";yes.onclick=async()=>{yes.disabled=true;try{await reviewClaim(id,i,"approved");}catch(e){alert("No se pudo confirmar el ganador: "+e.message);yes.disabled=false;}};
        const no=document.createElement("button");no.className="danger";no.textContent="Rechazar";no.onclick=async()=>{no.disabled=true;try{await reviewClaim(id,i,"rejected");}catch(e){alert("No se pudo rechazar la solicitud: "+e.message);no.disabled=false;}};right.append(yes,no);
      }
    }
    row.append(left,right);list.append(row);
  });
  // Insertar la acción después de dibujar todas las solicitudes para evitar
  // que cualquier render posterior de las filas la reemplace.
  if(freeGameRouletteClaims.length>1){
    const rouletteNotice=document.createElement("div");
    rouletteNotice.id="freeGameRouletteAction";
    rouletteNotice.className="notice";
    rouletteNotice.style.cssText="display:block!important;visibility:visible!important;position:relative;z-index:5;margin:12px 0;padding:14px;border:2px solid #a78bfa;border-radius:12px;background:linear-gradient(110deg,#312e81,#1e1b4b);color:#fff";
    const rouletteTitle=document.createElement("b");
    rouletteTitle.textContent="🎯 Varios ganadores de Juego Libre";
    const rouletteDetail=document.createElement("div");
    rouletteDetail.style.margin="5px 0 10px";
    rouletteDetail.textContent=freeGameRouletteClaims.length+" solicitudes pendientes para esta partida.";
    const rouletteButton=document.createElement("button");
    rouletteButton.type="button";
    rouletteButton.className="purple";
    rouletteButton.textContent="🎡 Agregar ganadores a la ruleta";
    rouletteButton.addEventListener("click",()=>resolveBingoClaimsWithRoulette(freeGameRouletteClaims));
    rouletteNotice.append(rouletteTitle,rouletteDetail,rouletteButton);
    list.append(rouletteNotice);
  }
  if(binguitoRouletteClaims.length>1){
    const rouletteNotice=document.createElement("div");
    rouletteNotice.id="binguitoRouletteAction";
    rouletteNotice.className="notice";
    rouletteNotice.style.cssText="display:block!important;visibility:visible!important;position:relative;z-index:5;margin:12px 0;padding:14px;border:2px solid #a78bfa;border-radius:12px;background:linear-gradient(110deg,#312e81,#1e1b4b);color:#fff";
    const rouletteTitle=document.createElement("b");
    rouletteTitle.textContent="🎯 Varios ganadores de Binguito";
    const rouletteDetail=document.createElement("div");
    rouletteDetail.style.margin="5px 0 10px";
    rouletteDetail.textContent=binguitoRouletteClaims.length+" solicitudes pendientes para "+(activeBinguitoStage.mode||"esta etapa")+" en la partida actual.";
    const rouletteButton=document.createElement("button");
    rouletteButton.type="button";
    rouletteButton.className="purple";
    rouletteButton.textContent="🎡 Agregar ganadores a la ruleta";
    rouletteButton.addEventListener("click",()=>resolveBingoClaimsWithRoulette(binguitoRouletteClaims));
    rouletteNotice.append(rouletteTitle,rouletteDetail,rouletteButton);
    list.append(rouletteNotice);
  }
}
function setBinguitoPanelVisibility(show,animate=true){
 const panel=$("binguitoPanel"),button=$("toggleBinguitoPanel");if(!panel||!button)return;
 panel.classList.remove("binguito-enter","binguito-exit");
 if(show){
   panel.style.display="block";
   if(animate){void panel.offsetWidth;panel.classList.add("binguito-enter");}
   button.setAttribute("aria-expanded","true");
   button.textContent="✕ Ocultar modalidad de Binguitos";
 }else{
   button.setAttribute("aria-expanded","false");
   button.textContent="🎯 Mostrar modalidad de Binguitos";
   if(animate&&panel.style.display!=="none"){
     panel.classList.add("binguito-exit");
     panel.addEventListener("animationend",()=>{panel.style.display="none";panel.classList.remove("binguito-exit");},{once:true});
   }else panel.style.display="none";
 }
}
function renderBinguitoPanel(){
 const panel=$("binguitoPanel"),cfgNow=state.binguitos||{};
 // El panel de Binguitos permanece cerrado por defecto; el administrador lo abre manualmente.

 const cfg=state.binguitos||{enabled:false,patterns:[],currentIndex:0,status:"inactive"},patterns=Array.isArray((state.binguitos||{}).patterns)?state.binguitos.patterns:[],active=cfg.status==="active"||cfg.status==="between";
 const enabled=$("binguitoEnabled"),list=$("binguitoList"),status=$("binguitoStatus");if(!enabled||!list||!status)return;enabled.checked=!!cfg.enabled;
 const current=patterns[Number(cfg.currentIndex)||0];const modeSelect=$("mode");if(modeSelect){modeSelect.value=state.mode||"Cartón Lleno (Bingo)";modeSelect.disabled=active||cfg.status==="fullcard"||state.juegoLibre?.status==="active";}
 if(!patterns.length)list.innerHTML='<p class="muted">Todavía no hay Binguitos configurados.</p>';else{list.innerHTML="";patterns.forEach((x,i)=>{const row=document.createElement("div");row.className="item";const info=document.createElement("div");info.innerHTML="<b>"+(i+1)+". "+escapeHtml(x.mode)+"</b><div class=\"muted\">"+escapeHtml(x.prize||"Premio rápido")+"</div>";if(i===Number(cfg.currentIndex||0)&&active){const tag=document.createElement("span");tag.className="tag ok";tag.textContent=cfg.status==="between"?"Ganador confirmado":"En juego";info.append(tag);}const del=document.createElement("button");del.className="danger";del.textContent="Quitar";del.disabled=active;del.onclick=async()=>update(roomRef(currentRoom,"state"),{binguitos:{...cfg,patterns:patterns.filter((_,j)=>j!==i),currentIndex:0,status:"inactive"}});row.append(info,del);list.append(row);});}
 if(!cfg.enabled)status.textContent="Binguitos desactivados. El Bingo tradicional sigue funcionando normalmente.";else if(cfg.status==="active"&&current)status.textContent="EN JUEGO: Binguito "+(Number(cfg.currentIndex)+1)+"/"+patterns.length+" · "+current.mode+" · "+(current.prize||"Premio rápido");else if(cfg.status==="between"&&current)status.textContent="Ganador confirmado para "+current.mode+". Pulsa Siguiente Binguito / Cartón completo.";else if(cfg.status==="fullcard")status.textContent="Binguitos terminados. Continúa la partida por CARTÓN COMPLETO.";else status.textContent=patterns.length+" Binguito(s) configurado(s).";
 $("startBinguitos").disabled=!cfg.enabled||!patterns.length||active||cfg.status==="fullcard";$("resolveBinguito").disabled=cfg.status!=="active";$("nextBinguito").disabled=cfg.status!=="between";$("binguitoPattern").disabled=active;$("binguitoPrize").disabled=active;$("addBinguito").disabled=active;
}
async function addBinguitoPattern(){const cfg=state.binguitos||{patterns:[],currentIndex:0,status:"inactive"},mode=$("binguitoPattern").value,prize=$("binguitoPrize").value.trim(),patterns=[...(cfg.patterns||[])];if(cfg.status==="active"||cfg.status==="between")return;if(patterns.some(x=>x.mode===mode)){alert("Ese patrón ya está agregado.");return;}patterns.push({id:crypto.randomUUID(),mode,prize});await update(roomRef(currentRoom,"state"),{binguitos:{...cfg,enabled:true,patterns,currentIndex:0,status:"inactive"}});$("binguitoPrize").value="";}
async function startBinguitoSequence(){const cfg=state.binguitos||{},patterns=cfg.patterns||[];if(!patterns.length){alert("Agrega al menos un Binguito.");return;}if(!confirm("¿Comenzar Binguitos? Se conservarán los cartones y los números sorteados."))return;stopAuto();await update(roomRef(currentRoom,"state"),{binguitos:{...cfg,enabled:true,currentIndex:0,status:"active",startedAt:Date.now()},mode:patterns[0].mode,displayMode:"game",updatedAt:Date.now()});}
function resolveBingoClaimsWithRoulette(claimEntries){
  if(!isAdmin||!Array.isArray(claimEntries)||claimEntries.length<2)return;
  rouletteBinguitoCandidates=claimEntries.map(({id,p,c})=>({playerId:id,claimId:c.claimId,playerName:p.name||"Jugador",cardId:c.cardId||"",mode:c.mode||"",game:Number(c.game||1),binguitoStageId:c.binguitoStageId||""}));
  rouletteNames=rouletteBinguitoCandidates.map(x=>x.playerName+" · Cartón "+x.cardId);
  $("rouletteResult").classList.add("hidden");
  openRoulette();
  renderRoulette();
}
async function resolveBinguitoClaims(){const cfg=state.binguitos||{},current=(cfg.patterns||[])[Number(cfg.currentIndex)||0];if(cfg.status!=="active"){alert("No hay un Binguito activo.");return;}const candidates=[];Object.entries(players).forEach(([playerId,p])=>(p.claims||[]).forEach((claim,index)=>{if(claim.status==="pending"&&claim.mode===current?.mode&&(!claim.binguitoStageId||claim.binguitoStageId===current?.id)&&Number(claim.game||1)===Number(state.game||1))candidates.push({playerId,index,claimId:claim.claimId,playerName:p.name||"Jugador",cardId:claim.cardId||"",mode:claim.mode||current?.mode||"Binguito",game:Number(claim.game||1),binguitoStageId:claim.binguitoStageId||current?.id||""});}));if(!candidates.length){alert("Aún no hay reclamos pendientes para este Binguito.");return;}if(candidates.length===1){await reviewClaim(candidates[0].playerId,candidates[0].index,"approved");return;}rouletteBinguitoCandidates=candidates;rouletteNames=candidates.map(x=>x.playerName+" · Cartón "+x.cardId);$("rouletteResult").classList.add("hidden");openRoulette();renderRoulette();}
async function advanceBinguito(){const cfg=state.binguitos||{},patterns=cfg.patterns||[];if(cfg.status!=="between")return;const next=Number(cfg.currentIndex||0)+1;if(next<patterns.length)await update(roomRef(currentRoom,"state"),{binguitos:{...cfg,currentIndex:next,status:"active"},mode:patterns[next].mode,updatedAt:Date.now()});else await update(roomRef(currentRoom,"state"),{binguitos:{...cfg,currentIndex:next,status:"fullcard",completedAt:Date.now()},mode:"Cartón Lleno (Bingo)",displayMode:"game",updatedAt:Date.now()});}

let freePatternDraft=Array(25).fill(false),freePatternRoom="",freePatternTouched=false;
function freePatternHtml(pattern){const a=Array.isArray(pattern)?pattern:Array(25).fill(false);return '<div class="free-pattern-grid">'+Array.from({length:25},(_,i)=>{const f=i===12,s=f||!!a[i];return '<span class="free-pattern-cell'+(s?' selected':'')+(f?' free':'')+'">'+(f?'LIBRE':s?'●':'')+'</span>';}).join("")+'</div>';}
function ensureFreeGameStyles(){if(document.getElementById("freeGameStyles"))return;const st=document.createElement("style");st.id="freeGameStyles";st.textContent='.free-pattern-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;width:min(100%,330px);margin:12px auto}.free-pattern-cell{display:grid;place-items:center;aspect-ratio:1;border:1px solid #456080;border-radius:8px;background:#dbeafe;color:#10233d;font-size:clamp(.65rem,2vw,.9rem);font-weight:1000}.free-pattern-cell.selected{background:linear-gradient(145deg,#fde047,#f59e0b);border:2px solid #fff2a8;color:#422006;box-shadow:0 0 10px #facc1566}.free-pattern-cell.free{background:linear-gradient(145deg,#1d4ed8,#10264a);border-color:#facc15;color:#fde68a;font-size:.55rem}#freePatternEditor .free-pattern-cell{cursor:pointer;user-select:none}.free-game-panel{border:1px solid #d4a72c!important;background:linear-gradient(145deg,#102b50,#071426 80%)!important}.free-game-player-notice{position:fixed;inset:0;z-index:2147482000;display:none;align-items:center;justify-content:center;padding:18px;background:radial-gradient(circle at 50% 25%,#1e4b80,#0b1b39 58%,#020817);color:#fff;text-align:center}.free-game-player-notice.show{display:flex}.free-game-player-card{width:min(620px,96vw);padding:clamp(18px,4vw,38px);border:3px solid #facc15;border-radius:24px;background:linear-gradient(145deg,#102b50,#071426);box-shadow:0 0 50px #facc1555}.free-game-player-card h2{color:#fde68a;font-size:clamp(1.5rem,5vw,2.6rem)}.free-game-player-card p{color:#dbeafe;font-weight:700}.free-game-player-card .free-pattern-grid{width:min(68vw,340px)}.free-game-player-active{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:12px 0;padding:12px 16px;border:2px solid #facc15;border-radius:16px;background:linear-gradient(145deg,#102b50,#071426);box-shadow:0 0 18px #facc1533;color:#fff}.free-game-player-active>div:first-child{display:flex;flex-direction:column;gap:5px}.free-game-player-active strong{color:#fde68a;font-size:.92rem}.free-game-player-active span{color:#dbeafe;font-weight:800}.free-game-player-active .free-pattern-grid{flex:0 0 min(42vw,230px);width:min(42vw,230px);margin:0;gap:3px}.free-game-player-active .free-pattern-cell{border-radius:5px;font-size:clamp(.48rem,1.5vw,.7rem)}@media(max-width:520px){.free-game-player-active{align-items:flex-start;flex-direction:column}.free-game-player-active .free-pattern-grid{width:min(100%,250px);flex-basis:auto;align-self:center}}';document.head.append(st);}
function renderFreePatternEditor(){const el=$("freePatternEditor");if(!el)return;el.innerHTML=Array.from({length:25},(_,i)=>{const f=i===12,s=f||!!freePatternDraft[i];return '<button type="button" class="free-pattern-cell'+(s?' selected':'')+(f?' free':'')+'" data-free-cell="'+i+'" '+(f?'disabled':'')+'>'+(f?'LIBRE':s?'✓':'')+'</button>';}).join("");el.querySelectorAll("[data-free-cell]").forEach(b=>b.onclick=()=>{const i=Number(b.dataset.freeCell);freePatternDraft[i]=!freePatternDraft[i];freePatternTouched=true;renderFreePatternEditor();$("freePatternPreview").innerHTML=freePatternHtml(freePatternDraft);});}
function renderFreeGamePanel(){const cfg=state.juegoLibre||{status:"inactive",pattern:[]},status=$("freeGameStatus"),preview=$("freePatternPreview");if(!status||!preview)return;if(freePatternRoom!==currentRoom){freePatternRoom=currentRoom;freePatternDraft=Array.isArray(cfg.pattern)?[...cfg.pattern]:Array(25).fill(false);freePatternTouched=false;}if(!freePatternTouched&&Array.isArray(cfg.pattern)&&cfg.pattern.length===25)freePatternDraft=[...cfg.pattern];preview.innerHTML=freePatternHtml(freePatternDraft);renderFreePatternEditor();const active=cfg.status==="active",between=cfg.status==="between",pendingFreeClaims=Object.values(players||{}).reduce((n,p)=>n+(p.claims||[]).filter(c=>c.status==="pending"&&c.mode==="Juego Libre"&&Number(c.game||1)===Number(state.game||1)).length,0),continueBtn=$("continueFreeToFullCard");status.textContent=active?"JUEGO LIBRE EN CURSO · La figura está activa para todos.":between?(pendingFreeClaims?"Figura completada. Revisa los otros "+pendingFreeClaims+" reclamo(s) pendiente(s) antes de continuar.":"🏆 Figura confirmada. Ya puedes continuar el sorteo hasta CARTÓN LLENO.") :cfg.status==="fullcard"?"Figura completada. El sorteo continúa en modalidad CARTÓN LLENO.":cfg.status==="ready"?"Figura preparada y visible en TV y celulares. Pulsa «Iniciar juego libre» cuando quieras comenzar.":"Selecciona las casillas de la figura ganadora. El centro LIBRE viene incluido.";if(continueBtn){continueBtn.style.display=between?"inline-flex":"none";continueBtn.disabled=!between||pendingFreeClaims>0;}if($("saveFreePattern"))$("saveFreePattern").disabled=active||between;if($("startFreeGame"))$("startFreeGame").disabled=active||between||cfg.status!=="ready";if($("clearFreePattern"))$("clearFreePattern").disabled=active||between;const editorEl=$("freePatternEditor");if(editorEl)editorEl.querySelectorAll("button").forEach(b=>{if(b.dataset.freeCell!==undefined)b.disabled=active||between;});}
async function continueFreeGameToFullCard(){const snap=await get(roomRef(currentRoom,"state")),latest=snap.val()||state,cfg=latest.juegoLibre||{};if(cfg.status!=="between"){alert("Primero debes confirmar al ganador de la figura de Juego Libre.");return;}const pending=Object.values(players||{}).reduce((n,p)=>n+(p.claims||[]).filter(c=>c.status==="pending"&&c.mode==="Juego Libre"&&Number(c.game||1)===Number(latest.game||1)).length,0);if(pending){alert("Todavía hay "+pending+" reclamo(s) de Juego Libre pendiente(s). Resuélvelos antes de continuar.");return;}if(!confirm("¿Continuar el sorteo hasta CARTÓN LLENO? Se conservarán las bolitas que ya salieron, los cartones y el ganador de la figura."))return;stopAuto();await update(roomRef(currentRoom,"state"),{mode:"Cartón Lleno (Bingo)",juegoLibre:{...cfg,status:"fullcard",completedAt:Date.now()},displayMode:"game",updatedAt:Date.now()});}
async function saveFreePattern(){const pattern=freePatternDraft.map((v,i)=>i===12||!!v);if(pattern.filter(Boolean).length<2){alert("Marca al menos una casilla además del centro LIBRE.");return;}const name=$("freePatternName")?.value.trim()||"Figura personalizada";const savedPattern={status:"ready",pattern,name,preparedAt:Date.now()};await update(roomRef(currentRoom,"state"),{juegoLibre:savedPattern,displayMode:"free-preview",updatedAt:Date.now()});state.juegoLibre=savedPattern;state.displayMode="free-preview";freePatternTouched=false;renderFreeGamePanel();}
async function startFreeGame(){const latestSnap=await get(roomRef(currentRoom,"state"));const latestState=latestSnap.val()||state;const cfg=latestState.juegoLibre||{};if(cfg.status!=="ready"||!Array.isArray(cfg.pattern)||cfg.pattern.length!==25){alert("Primero prepara y muestra una figura.");return;}if(!confirm("¿Iniciar el Juego Libre desde cero? Se limpiarán las bolitas y comenzará una nueva partida."))return;stopAuto();const oldGame=Number(latestState.game||1),allWinners=Array.isArray(latestState.winners)?latestState.winners:[],gameWinners=allWinners.filter(w=>Number(w.game||1)===oldGame),results=Array.isArray(latestState.results)?[...latestState.results]:[];if(!results.some(r=>Number(r.game)===oldGame)&&(latestState.called||[]).length)results.push({game:oldGame,playerCount:Object.keys(players||{}).length,calledCount:(latestState.called||[]).length,winners:gameWinners,finishedAt:Date.now()});const binguitos=latestState.binguitos||{patterns:[]};await update(roomRef(currentRoom,"state"),{results,called:[],history:[],game:oldGame+1,mode:"Juego Libre",binguitos:{...binguitos,enabled:false,currentIndex:0,status:"inactive",winnerClaimId:null},juegoLibre:{...cfg,status:"active",startedAt:Date.now()},displayMode:"game",updatedAt:Date.now()});}
async function clearFreePattern(){if(state.juegoLibre?.status==="active"){alert("No puedes cambiar la figura mientras el Juego Libre está en curso.");return;}freePatternDraft=Array(25).fill(false);freePatternTouched=true;await update(roomRef(currentRoom,"state"),{juegoLibre:{status:"inactive",pattern:[],name:"",updatedAt:Date.now()},displayMode:"game",updatedAt:Date.now()});renderFreeGamePanel();}
function renderFreeGamePlayerNotice(){const cfg=state.juegoLibre||{},preview=cfg.status==="ready"&&state.displayMode==="free-preview";let overlay=document.getElementById("freeGamePlayerNotice"),banner=document.getElementById("freeGamePlayerActiveFigure");banner?.remove();if(!preview){if(overlay)overlay.classList.remove("show");return;}ensureFreeGameStyles();if(!overlay){overlay=document.createElement("section");overlay.id="freeGamePlayerNotice";overlay.className="free-game-player-notice";document.body.append(overlay);}overlay.innerHTML='<div class="free-game-player-card"><div>🎯 MODALIDAD JUEGO LIBRE</div><h2>'+escapeHtml(cfg.name||"FIGURA GANADORA")+'</h2>'+freePatternHtml(cfg.pattern)+'<p>Esta es la figura que deberán completar. Espera el inicio del administrador.</p></div>';overlay.classList.add("show");}

function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
function exportWinners(){
  const winners=Array.isArray(state.winners)?state.winners:Object.values(state.winners||{});
  if(!winners.length){alert("Todavía no hay ganadores para exportar.");return;}
  const headers=["Jugador","Cartón","Modalidad","Premio","Número de juego","Fecha de confirmación"];
  const rows=[headers,...winners.map(w=>[
    w.playerName||"Jugador",
    w.cardId||"",
    w.mode||"",
    w.prize||"",
    Number(w.game||1),
    w.confirmedAt?new Date(w.confirmedAt).toLocaleString("es-CL"):""
  ])];
  const csv="\uFEFF"+rows.map(row=>row.map(value=>'"'+String(value??"").replace(/"/g,'""')+'"').join(";")).join("\r\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download="historial-ganadores-"+(currentRoom||"bingo")+"-"+new Date().toISOString().slice(0,10)+".csv";
  document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
}
function renderWinners(){
  const list=$("winners");
  if(!list)return;
  const winners=Array.isArray(state.winners)?state.winners:Object.values(state.winners||{});
  if(!winners.length){list.innerHTML='<p class="muted">Todavía no hay ganadores confirmados.</p>';return;}
  list.innerHTML="";
  [...winners].reverse().forEach(w=>{
    const row=document.createElement("div");row.className="item";
    const when=w.confirmedAt?new Date(w.confirmedAt).toLocaleString():"";
    const left=document.createElement("div");
    left.innerHTML=`<b>🏆 ${escapeHtml(w.playerName||"Jugador")}</b><div class="muted">${escapeHtml(w.mode||"")}${w.prize?" · "+escapeHtml(w.prize):""} · Cartón ${escapeHtml(w.cardId||"")} · Juego #${Number(w.game||1)}</div><div class="muted">${escapeHtml(when)}</div>`;
    row.append(left);list.append(row);
  });
  updateAdminListLimit(list);
}
function renderGameResults(){
  const list=$("gameResults");
  if(!list)return;
  const results=Array.isArray(state.results)?state.results:[];
  if(!results.length){list.innerHTML='<p class="muted">Todavía no hay partidas finalizadas.</p>';return;}
  list.innerHTML="";
  [...results].reverse().forEach(result=>{
    const card=document.createElement("div");
    card.className="item";
    card.style.display="block";
    const winners=Array.isArray(result.winners)?result.winners:[];
    const heading=document.createElement("div");
    heading.innerHTML=`<b>Partida #${Number(result.game||1)}</b><div class="muted">${Number(result.playerCount||0)} participante(s) · ${Number(result.calledCount||0)} bolitas sorteadas · ${new Date(result.finishedAt||Date.now()).toLocaleString()}</div>`;
    const toggle=document.createElement("button");
    toggle.className="blue";
    toggle.style.marginTop="10px";
    toggle.textContent="Ver detalle";
    const details=document.createElement("div");
    details.className="hidden";
    details.style.cssText="margin-top:12px;padding:12px;background:#10233d;border:1px solid var(--line);border-radius:10px";
    const winnerTitle=document.createElement("b");
    winnerTitle.textContent="🏆 Ganadores confirmados";
    details.append(winnerTitle);
    if(winners.length){
      winners.forEach(w=>{
        const row=document.createElement("div");
        row.className="muted";
        row.style.marginTop="7px";
        row.textContent=`🏆 ${w.mode||"Premio"}${w.prize?" · "+w.prize:""} · ${w.playerName||"Jugador"} · Cartón ${w.cardId||"—"}`;
        details.append(row);
      });
    }else{
      const empty=document.createElement("div");
      empty.className="muted";
      empty.style.marginTop="7px";
      empty.textContent="Esta partida no registró ganadores confirmados.";
      details.append(empty);
    }
    toggle.addEventListener("click",()=>{
      const opening=details.classList.contains("hidden");
      details.classList.toggle("hidden",!opening);
      toggle.textContent=opening?"Ocultar detalle":"Ver detalle";
    });
    card.append(heading,toggle,details);
    list.append(card);
  });
  updateAdminListLimit(list);
}
async function saveGameBackup(reason, snapshotState){
  if(!isAdmin||!currentRoom)throw new Error("Solo el administrador puede guardar respaldos.");
  const gameNumber=Number(snapshotState?.game||state.game||1);
  const backupId="game_"+String(gameNumber).padStart(6,"0");
  const backupRef=roomRef(currentRoom,"backups/"+backupId);
  const existing=await get(backupRef);
  if(existing.exists())return {created:false,id:backupId};
  const playersSnap=await get(roomRef(currentRoom,"players"));
  const savedState=snapshotState||state;
  const savedPlayers=playersSnap.val()||players||{};
  const backup={
    id:backupId,room:currentRoom,game:gameNumber,createdAt:Date.now(),reason,
    summary:{playerCount:Object.keys(savedPlayers).length,cardCount:Object.values(savedPlayers).reduce((n,p)=>n+(Array.isArray(p?.cards)?p.cards.length:0),0),calledCount:(savedState.called||[]).length,winnerCount:(savedState.winners||[]).filter(w=>Number(w.game||1)===gameNumber).length},
    state:savedState,players:savedPlayers
  };
  await set(backupRef,backup);
  return {created:true,id:backupId};
}
function downloadGameBackup(backupId){
  const backup=backups?.[backupId];if(!backup)return alert("No se encontró ese respaldo.");
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="bingo75_"+String(currentRoom||"sala")+"_"+String(backup.game||"partida")+".json";
  document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
async function restoreGameBackup(backupId){
  const backup=backups?.[backupId];if(!backup)return alert("No se encontró ese respaldo.");
  const when=new Date(backup.createdAt||Date.now()).toLocaleString();
  const confirmText="¿Restaurar la partida #"+Number(backup.game||1)+" respaldada el "+when+"?\n\nSe recuperarán las balotas, modalidad, ganadores y configuración de esa partida. Los participantes y cartones que están actualmente en la sala NO se modificarán.";
  if(!confirm(confirmText))return;
  stopAuto();
  const restored={...(backup.state||{}),displayMode:backup.state?.displayMode==="finished"?"finished":"game",updatedAt:Date.now(),restoredFromBackup:backup.id,restoredAt:Date.now()};
  await set(roomRef(currentRoom,"state"),restored);
  alert("Partida restaurada. Los participantes y cartones actuales se conservaron.");
}
function renderBackups(){
  const list=$("backupList");if(!list)return;
  const entries=Object.entries(backups||{}).filter(([,b])=>b&&b.state).sort((a,b)=>Number(b[1].createdAt||0)-Number(a[1].createdAt||0));
  if(!entries.length){list.innerHTML='<p class="muted">Todavía no hay respaldos. Se creará uno al finalizar una partida o antes de iniciar la siguiente.</p>';return;}
  list.innerHTML="";
  entries.forEach(([id,backup])=>{
    const card=document.createElement("div");card.className="item";card.style.display="block";
    const heading=document.createElement("div");
    heading.innerHTML="<b>Respaldo · Partida #"+Number(backup.game||1)+"</b><div class='muted'>"+new Date(backup.createdAt||Date.now()).toLocaleString()+" · "+Number(backup.summary?.playerCount||0)+" participantes · "+Number(backup.summary?.calledCount||0)+" bolitas · "+Number(backup.summary?.winnerCount||0)+" ganadores</div><div class='muted'>"+(backup.reason==="finish"?"Partida finalizada":"Guardado antes de iniciar una nueva partida")+"</div>";
    const actions=document.createElement("div");actions.className="actions";actions.style.marginTop="10px";
    const restore=document.createElement("button");restore.className="primary";restore.textContent="↩ Restaurar partida";restore.onclick=()=>restoreGameBackup(id).catch(e=>alert("No se pudo restaurar: "+e.message));
    const download=document.createElement("button");download.className="blue";download.textContent="⬇ Descargar JSON";download.onclick=()=>downloadGameBackup(id);
    actions.append(restore,download);card.append(heading,actions);list.append(card);
  });
  updateAdminListLimit(list);
}
async function reviewClaim(playerId,index,status){
  if(!isAdmin)throw new Error("Solo el administrador puede revisar premios.");
  const p=players[playerId];
  if(!p)throw new Error("No se encontró al jugador.");
  const claims=[...(p.claims||[])], claim=claims[index];
  if(!claim)throw new Error("La solicitud ya no está disponible.");
  if(claim.status!=="pending")return;
  claims[index]={...claim,status,reviewedAt:Date.now()};
  await update(roomRef(currentRoom,`players/${playerId}`),{claims});
  players[playerId]={...p,claims};

  // Registrar primero al ganador para que la pantalla pública active su animación
  // mientras la pantalla «Estamos definiendo al ganador» permanece detrás.
  if(status==="approved"){
    const stagePattern=(state.binguitos?.patterns||[]).find(x=>x.mode===claim.mode);
    const winner={claimId:claim.claimId||`${playerId}_${claim.cardId}_${claim.game||1}_${claim.mode}`,playerId,playerName:p.name||"Jugador",cardId:claim.cardId||"",mode:claim.mode||"",prize:stagePattern?.prize||"",game:Number(claim.game||1),confirmedAt:Date.now()};
    await runTransaction(roomRef(currentRoom,"state/winners"),current=>{
      const list=Array.isArray(current)?current:[];
      if(list.some(item=>item&&item.claimId===winner.claimId))return list;
      return [...list,winner];
    });
    const cfg=state.binguitos||{},current=(cfg.patterns||[])[Number(cfg.currentIndex)||0];
    if(cfg.enabled&&cfg.status==="active"&&current&&claim.mode===current.mode)await update(roomRef(currentRoom,"state"),{binguitos:{...cfg,status:"between",winnerClaimId:winner.claimId,winnerAt:Date.now()},updatedAt:Date.now()});
    if(claim.mode==="Juego Libre"&&state.juegoLibre?.status==="active")await update(roomRef(currentRoom,"state"),{juegoLibre:{...state.juegoLibre,status:"between",winnerClaimId:winner.claimId,winnerAt:Date.now()},updatedAt:Date.now()});
  }

  // Comprobar el estado real de todos los jugadores después de guardar la decisión.
  const latestPlayersSnap=await get(roomRef(currentRoom,"players"));
  const latestPlayers=latestPlayersSnap.val()||{};
  const remainingClaims=Object.values(latestPlayers).some(player=>(player.claims||[]).some(item=>!["approved","rejected"].includes(String(item.status||"pending").trim().toLowerCase())));
  if(!remainingClaims){
    // Si se confirmó un ganador, darle tiempo a la pantalla pública para mostrar
    // su animación completa antes de volver a los tableros.
    if(status==="approved")await new Promise(resolve=>setTimeout(resolve,12500));
    state.claimReview={active:false,id:"",count:0,mode:"",updatedAt:Date.now()};
    await set(roomRef(currentRoom,"state/claimReview"),state.claimReview);
    if(state.displayMode==="bingo-pending"){
      state.displayMode="game";
      await set(roomRef(currentRoom,"state/displayMode"),"game");
    }
  }
}
function emptyRoomData(){
  return {meta:{adminUid:uid,createdAt:Date.now(),status:"waiting"},state:{called:[],history:[],mode:"Cartón Lleno (Bingo)",game:1,displayMode:"waiting",binguitos:{enabled:false,patterns:[],currentIndex:0,status:"inactive"},updatedAt:Date.now()},players:{}};
}
async function createRoomWithCode(code){
  if(!auth.currentUser || auth.currentUser.email?.toLowerCase()!==ADMIN_EMAIL){throw new Error("Inicia sesión con la cuenta autorizada de administración.");}
  // La transacción en /rooms/{code} exige permiso de lectura en todo el nodo.
  // Consultamos el meta como hace la apertura de sala y creamos con set(), igual que el flujo original.
  const existing=await get(roomRef(code,"meta"));
  if(existing.exists())throw new Error("Ese código ya está ocupado. Elige otro código para la sala.");
  currentRoom=code;isAdmin=true;
  await set(roomRef(code),emptyRoomData());
  history.replaceState({}, "", `./${adminPageFile}?role=admin&room=${code}`);
  await openAdmin();
}
async function createRoom(){await createRoomWithCode(makeRoomCode());}
async function createManualRoom(){
  const field=$("manualRoomCode"),code=(field?.value||"").trim().toUpperCase();
  if(!/^[A-Z0-9]{4,8}$/.test(code)){statusHome("El código debe tener entre 4 y 8 caracteres y contener solo letras y números.");field?.focus();return;}
  await createRoomWithCode(code);
}

let visualBingoTimer=null;
function closeVisualBingo(){
 if(visualBingoTimer){clearTimeout(visualBingoTimer);visualBingoTimer=null;}
 $("visualBingoModal")?.classList.remove("open");
 if(currentRoom&&isAdmin)set(roomRef(currentRoom,"state/visualBingo"),{visible:false,updatedAt:Date.now()}).catch(error=>console.warn("No se pudo ocultar la animación en pantalla:",error));
}
function startVisualBingo(){
 if(visualBingoTimer){clearTimeout(visualBingoTimer);visualBingoTimer=null;}
 const status=$("visualBingoStatus"),result=$("visualBingoResult"),number=$("visualBingoNumber"),stage=$("visualBingoModal")?.querySelector(".visual-stage");
 if(!status||!result||!number)return;
 result.classList.remove("show");stage?.classList.remove("finished");number.textContent="--";
 status.textContent="Las bolitas están girando… espera 8 segundos.";
 const eventId=String(Date.now())+"-"+Math.random().toString(36).slice(2,8),startedAt=Date.now();
 if(currentRoom&&isAdmin)set(roomRef(currentRoom,"state/visualBingo"),{id:eventId,at:startedAt,visible:true}).catch(error=>console.warn("No se pudo mostrar la animación en TV:",error));
 visualBingoTimer=setTimeout(()=>{
   const picked=Math.floor(Math.random()*75)+1;
   number.textContent=String(picked);
   status.textContent="La bolita seleccionada al azar es:";
   result.classList.add("show");stage?.classList.add("finished");
   if(currentRoom&&isAdmin)set(roomRef(currentRoom,"state/visualBingo"),{id:eventId,at:startedAt,visible:true,number:picked}).catch(error=>console.warn("No se pudo enviar el número a TV:",error));
   visualBingoTimer=null;
 },8000);
}
function openVisualBingo(){
 const modal=$("visualBingoModal");if(!modal)return;
 modal.classList.add("open");startVisualBingo();
}

async function openAdmin(){
  isAdmin=true;show("admin");$("adminRoomLabel").textContent=currentRoom;drawBoard();
  const snap=await get(roomRef(currentRoom,"meta"));
  if(!snap.exists())throw new Error("La sala no existe.");
  const meta=snap.val()||{};
  // El acceso se valida por la cuenta de Firebase, no por el UID del dispositivo.
  // Así la misma cuenta administradora puede abrir la sala desde varios equipos.
  const authorized=auth.currentUser?.email?.toLowerCase()===ADMIN_EMAIL;
  if(!authorized){
    show("home");
    const msg=$("loginStatus");
    msg.classList.remove("hidden");
    msg.textContent="Esta sala solo puede administrarse con la cuenta autorizada.";
    return;
  }
  try{localStorage.setItem("bingo75_last_admin_room",currentRoom);}catch{}
  $("adminAccessNotice").classList.add("hidden");$("connection").textContent=databaseConnected?"Conectado":"Sin conexión · reconectando…";
  const baseUrl=new URL("./",location.href).href;
  const playerUrl=`${baseUrl}?role=player&room=${currentRoom}`;
  const adminUrl=`${baseUrl}admin-movil.html?role=admin&room=${currentRoom}`;
  $("copyPlayerLink").onclick=()=>navigator.clipboard.writeText(playerUrl);
  $("openScreen").onclick=()=>{const screenUrl=new URL("./pantalla.html",location.href);screenUrl.searchParams.set("room",currentRoom);const screenWindow=window.open(screenUrl.href,"_blank");if(!screenWindow){$("connection").textContent="El navegador bloqueó la nueva pestaña. Permite ventanas emergentes para este sitio.";return;}screenWindow.opener=null;};
  const changeScreenMode=async(mode,label)=>{
    try{
      await set(roomRef(currentRoom,"state/displayMode"),mode);
      $("connection").textContent=label+" · enviado";
    }catch(error){
      $("connection").textContent="Error al cambiar pantalla: "+error.message;
    }
  };
  $("showWaiting").onclick=()=>changeScreenMode("waiting","Pantalla de espera");
  $("showGame").onclick=()=>changeScreenMode("game","Tablero");

  $("finishBingo").onclick=async()=>{
    if(!confirm("¿Mostrar la pantalla de bingo finalizado en el televisor?"))return;
    stopAuto();
    const gameNumber=Number(state.game||1);
    const allWinners=Array.isArray(state.winners)?state.winners:[];
    const gameWinners=allWinners.filter(w=>Number(w.game||1)===gameNumber);
    const result={game:gameNumber,playerCount:Object.keys(players).length,calledCount:(state.called||[]).length,winners:gameWinners,finishedAt:Date.now()};
    const results=Array.isArray(state.results)?state.results:[];
    const savedResults=results.some(r=>Number(r.game)===gameNumber)?results:[...results,result];
    const uniqueResults=[...new Map(savedResults.map(item=>[Number(item.game),item])).values()].sort((a,b)=>Number(a.game)-Number(b.game));
    const roomStats={
      gameCount:uniqueResults.length,
      participantCount:Object.keys(players).length,
      calledCount:uniqueResults.reduce((sum,item)=>sum+Number(item.calledCount||0),0)
    };
    const finishedState={...state,results:uniqueResults,roomStats,displayMode:"finished",updatedAt:Date.now()};
    await saveGameBackup("finish",finishedState);
    await update(roomRef(currentRoom,"state"),{results:uniqueResults,roomStats,displayMode:"finished",updatedAt:Date.now()});
  };
  qr($("playerQR"),playerUrl);if($("adminQR"))qr($("adminQR"),adminUrl);
  const qrContent=$("qrAccessContent"),qrToggle=$("toggleQrAccess");
  let qrHideTimer=null;
  const hideQrPanel=()=>{
    if(!qrContent||!qrToggle||qrContent.style.display==="none")return;
    qrContent.classList.remove("qr-access-show");qrContent.classList.add("qr-access-hide");
    setTimeout(()=>{qrContent.style.display="none";qrContent.classList.remove("qr-access-hide");},260);
    qrToggle.textContent="👁️ Mostrar accesos QR";qrToggle.setAttribute("aria-expanded","false");
  };
  const showQrPanel=()=>{
    if(!qrContent||!qrToggle)return;
    clearTimeout(qrHideTimer);qrContent.style.display="block";qrContent.classList.remove("qr-access-hide");void qrContent.offsetWidth;qrContent.classList.add("qr-access-show");
    qrToggle.textContent="🙈 Ocultar accesos QR";qrToggle.setAttribute("aria-expanded","true");
    qrHideTimer=setTimeout(hideQrPanel,45000);
  };
  qrToggle.onclick=()=>{if(qrContent.style.display==="none")showQrPanel();else{clearTimeout(qrHideTimer);hideQrPanel();}};
  showQrPanel();
  $("goAssignCards").onclick=()=>{
    const mobilePlayers=$("mobilePlayers");
    const assignments=$("participantAssignments");
    if(mobilePlayers)mobilePlayers.open=true;
    const target=mobilePlayers||assignments;
    if(target)setTimeout(()=>target.scrollIntoView({behavior:"smooth",block:"start"}),mobilePlayers?120:0);
    if(assignments){
      assignments.style.transition="box-shadow .25s ease";
      assignments.style.boxShadow="0 0 0 3px #facc15,0 0 24px #facc1588";
      setTimeout(()=>assignments.style.boxShadow="",1800);
    }
  };
  onValue(roomRef(currentRoom,"state"),snap=>{state=snap.val()||{called:[]};renderAdmin();});
  onValue(roomRef(currentRoom,"state/autoDraw"),snap=>{state.autoDraw=snap.val()||{active:false};if(state.autoDraw.active!==true&&autoTimer)stopAuto(false);const autoBtn=$("auto");if(autoBtn)autoBtn.textContent=state.autoDraw.active===true?"⏸ Pausar automático":"▶ Automático";});
  onValue(roomRef(currentRoom,"players"),snap=>{
    const nextPlayers=snap.val()||{};
    const pendingNow=new Set(Object.entries(nextPlayers).filter(([,p])=>!Array.isArray(p.cards)||p.cards.length===0).map(([id])=>id));
    const newPending=[...pendingNow].filter(id=>!previousPendingPlayers.has(id));
    const firstSnapshot=!pendingPlayersInitialized;
    players=nextPlayers;
    // Activar la pantalla pública desde el listener de participantes, sin depender
    // de renderClaims() ni del nombre de la modalidad.
    const pendingReviewEntries=Object.entries(nextPlayers).flatMap(([playerId,player])=>(player.claims||[])
      .filter(claim=>!["approved","rejected"].includes(String(claim.status||"pending").trim().toLowerCase()))
      .map(claim=>({playerId,claim})));
    if(pendingReviewEntries.length){
      const pendingReviewId=pendingReviewEntries.map(({playerId,claim})=>playerId+":"+String(claim.claimId||claim.cardId||"")+":"+Number(claim.game||1)+":"+String(claim.mode||"")).sort().join("|");
      const currentReview=state.claimReview||{};
      if(currentReview.active!==true||String(currentReview.id||"")!==pendingReviewId||state.displayMode!=="bingo-pending"){
        const nextReview={active:true,id:pendingReviewId,count:pendingReviewEntries.length,mode:pendingReviewEntries[0].claim.mode||"Premio",updatedAt:Date.now()};
        state.claimReview=nextReview;
        state.displayMode="bingo-pending";
        update(roomRef(currentRoom,"state"),{claimReview:nextReview,displayMode:"bingo-pending",updatedAt:Date.now()})
          .catch(error=>console.warn("No se pudo activar la pantalla pública de revisión:",error));
      }
    }
    if(pendingNow.size&&(newPending.length||firstSnapshot)){
      const ids=newPending.length?newPending:[...pendingNow];
      const names=ids.slice(0,4).map(id=>players[id]?.name||"Nuevo jugador").join(", ");
      const notice=$("cartonNotice");
      if(notice){
        notice.classList.remove("hidden");
        notice.classList.add("carton-notice-new");
        $("cartonNoticeText").textContent=`${pendingNow.size} jugador(es) esperan cartones: ${names}${pendingNow.size>ids.length?" y más":""}. Asigna sus cartones.`;
        setTimeout(()=>notice.classList.remove("carton-notice-new"),2200);
      }
    }
    previousPendingPlayers=pendingNow;
    pendingPlayersInitialized=true;
    renderAdmin();
  });
  onValue(roomRef(currentRoom,"presence"),snap=>{presence=snap.val()||{};renderAdmin();});
  onValue(roomRef(currentRoom,"meta/adminRequests"),snap=>{adminRequests=snap.val()||{};renderAdminRequests();});
  onValue(roomRef(currentRoom,"backups"),snap=>{backups=snap.val()||{};renderBackups();});
  $("draw").onclick=drawOne;
  $("auto").onclick=toggleAuto;
  $("voice").onclick=toggleVoice;
  $("celebrate").onclick=triggerCelebration;
  $("rouletteOpen").onclick=()=>{rouletteBinguitoCandidates=null;openRoulette();};
  $("rouletteClose").onclick=closeRoulette;
  $("rouletteAddClaims").onclick=addRouletteClaims;
  $("rouletteAdd").onclick=addRouletteName;
  $("rouletteName").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();addRouletteName();}};
  $("rouletteSpin").onclick=spinRoulette;
  $("rouletteClear").onclick=()=>{if(rouletteBusy)return;rouletteNames=[];rouletteBinguitoCandidates=null;renderRoulette();};
  $("mode").value=state.mode||"Cartón Lleno (Bingo)";
  $("mode").onchange=()=>update(roomRef(currentRoom,"state"),{mode:$("mode").value,updatedAt:Date.now()});
  $("openVisualBingo")?.addEventListener("click",openVisualBingo);
  $("closeVisualBingo")?.addEventListener("click",closeVisualBingo);
  $("repeatVisualBingo")?.addEventListener("click",startVisualBingo);
  $("visualBingoModal")?.addEventListener("click",event=>{if(event.target===$("visualBingoModal"))closeVisualBingo();});
  $("toggleBinguitoPanel").onclick=()=>{
    const panel=$("binguitoPanel"),opening=panel.style.display==="none";
    setBinguitoPanelVisibility(opening,true);
  };
  if($("toggleFreeGamePanel"))$("toggleFreeGamePanel").onclick=()=>{const p=$("freeGamePanel"),opening=p.style.display==="none";p.style.display=opening?"block":"none";if(opening){ensureFreeGameStyles();renderFreeGamePanel();p.scrollIntoView({behavior:"smooth",block:"start"});}};
  if($("saveFreePattern"))$("saveFreePattern").onclick=()=>saveFreePattern().catch(e=>alert("No se pudo guardar la figura: "+e.message));
  if($("startFreeGame"))$("startFreeGame").onclick=()=>startFreeGame().catch(e=>alert("No se pudo iniciar el Juego Libre: "+e.message));
  if($("continueFreeToFullCard"))$("continueFreeToFullCard").onclick=()=>continueFreeGameToFullCard().catch(e=>alert("No se pudo continuar hasta Cartón Lleno: "+e.message));
  if($("clearFreePattern"))$("clearFreePattern").onclick=()=>clearFreePattern().catch(e=>alert("No se pudo limpiar la figura: "+e.message));
  $("binguitoEnabled").onchange=()=>{const cfg=state.binguitos||{patterns:[],currentIndex:0,status:"inactive"};if(cfg.status==="active"||cfg.status==="between"){alert("Termina la secuencia antes de desactivar.");$("binguitoEnabled").checked=true;return;}update(roomRef(currentRoom,"state"),{binguitos:{...cfg,enabled:$("binguitoEnabled").checked}});};
  $("addBinguito").onclick=()=>addBinguitoPattern().catch(e=>alert(e.message));$("startBinguitos").onclick=()=>startBinguitoSequence().catch(e=>alert(e.message));$("resolveBinguito").onclick=()=>resolveBinguitoClaims().catch(e=>alert(e.message));$("nextBinguito").onclick=()=>advanceBinguito().catch(e=>alert(e.message));
  $("exportWinners").onclick=exportWinners;
  $("reset").onclick=async()=>{
    if(!confirm("¿Finalizar esta partida, guardar sus resultados e iniciar un nuevo juego?"))return;
    stopAuto();
    const gameNumber=Number(state.game||1);
    const allWinners=Array.isArray(state.winners)?state.winners:[];
    const gameWinners=allWinners.filter(w=>Number(w.game||1)===gameNumber);
    const result={game:gameNumber,playerCount:Object.keys(players).length,calledCount:(state.called||[]).length,winners:gameWinners,finishedAt:Date.now()};
    const results=Array.isArray(state.results)?state.results:[];
    const savedResults=results.some(r=>Number(r.game)===gameNumber)?results:[...results,result];
    const uniqueResults=[...new Map(savedResults.map(item=>[Number(item.game),item])).values()].sort((a,b)=>Number(a.game)-Number(b.game));
    const backupState={...state,results:uniqueResults,displayMode:"finished",updatedAt:Date.now()};
    await saveGameBackup("new-game",backupState);
    if(!results.some(r=>Number(r.game)===gameNumber)){
      await update(roomRef(currentRoom,"state"),{results:uniqueResults});
    }
    const binguitoConfig=state.binguitos||{enabled:false,patterns:[]};
    const resetMode=state.juegoLibre?.status==="active"||state.mode==="Juego Libre"||["active","between","fullcard"].includes(binguitoConfig.status)?"Cartón Lleno (Bingo)":(state.mode||"Cartón Lleno (Bingo)");
    await update(roomRef(currentRoom,"state"),{called:[],history:[],game:gameNumber+1,mode:resetMode,binguitos:{...binguitoConfig,currentIndex:0,status:"inactive",winnerClaimId:null},juegoLibre:{...(state.juegoLibre||{}),status:"inactive",pattern:[],name:""},displayMode:"intro",introAt:Date.now(),updatedAt:Date.now()});
  };
}
function stopAuto(sync=true){if(autoTimer){clearInterval(autoTimer);autoTimer=null;}const btn=$("auto");if(btn)btn.textContent="▶ Automático";if(sync&&isAdmin&&currentRoom&&state.autoDraw?.active===true)update(roomRef(currentRoom,"state/autoDraw"),{active:false,stoppedAt:Date.now()}).catch(e=>console.warn("No se pudo sincronizar la pausa del automático:",e));}
function hasPendingBingoClaims(){
  const game=Number(state.game||1);
  // Pausar el sorteo automático ante cualquier solicitud de premio pendiente,
  // sin importar la modalidad (Bingo, Binguito, Juego Libre u otra).
  return Object.values(players||{}).some(player=>(player.claims||[]).some(claim=>
    String(claim.status||"pending").trim().toLowerCase()==="pending"&&Number(claim.game||1)===game
  ));
}
async function toggleAuto(){
  if(!isAdmin||!currentRoom)return;
  let remoteAutoDraw;
  try{const remoteSnap=await get(roomRef(currentRoom,"state/autoDraw"));remoteAutoDraw=remoteSnap.val()||{active:false};}
  catch(e){alert("No se pudo consultar el estado del automático: "+e.message);return;}
  state.autoDraw=remoteAutoDraw;
  if(remoteAutoDraw.active===true){try{await update(roomRef(currentRoom,"state/autoDraw"),{active:false,stoppedAt:Date.now()});stopAuto(false);}catch(e){alert("No se pudo detener el automático en todos los paneles: "+e.message);}return;}
  if(!databaseConnected){stopAuto();alert("No hay conexión con Firebase. Espera a que se restablezca antes de iniciar el sorteo.");return;}
  if(hasPendingBingoClaims()){
    stopAuto();
    alert("El sorteo automático está pausado porque hay uno o más reclamos de Cartón Lleno pendientes. Resuelve quién será el ganador final para poder reanudarlo.");
    return;
  }
  try{await update(roomRef(currentRoom,"state/autoDraw"),{active:true,startedAt:Date.now(),startedBy:uid||"admin"});state.autoDraw={...(state.autoDraw||{}),active:true};}catch(e){alert("No se pudo iniciar el automático: "+e.message);return;}
  drawOne();
  if((state.called||[]).length<75){
    autoTimer=setInterval(()=>{
      if(state.autoDraw?.active!==true){stopAuto(false);return;}
      if(hasPendingBingoClaims()){stopAuto();return;}
      if((state.called||[]).length>=75){stopAuto();return;}
      drawOne();
    },5000);
    const btn=$("auto");if(btn)btn.textContent="⏸ Pausar automático";
  }
}
function toggleVoice(){voiceOn=!voiceOn;$("voice").textContent=voiceOn?"🔊 Voz activada":"🔇 Voz desactivada";}
async function triggerCelebration(){if(!isAdmin||!currentRoom)return;stopAuto();await update(roomRef(currentRoom,"state"),{celebration:{id:crypto.randomUUID(),type:"bingo",game:Number(state.game||1),at:Date.now()}});}
function openRoulette(){if(!isAdmin)return;stopAuto();minimizeBingoNotice();const restore=$("bingoWinRestore");if(restore)restore.hidden=true;$("rouletteModal").classList.add("open");renderRoulette();}
function closeRoulette(){$("rouletteModal").classList.remove("open");const notice=$("bingoWinNotice"),restore=$("bingoWinRestore");if(notice?.classList.contains("is-minimized")&&restore)restore.hidden=false;}
function getRoulettePendingClaims(){const game=Number(state.game||1);return Object.entries(players||{}).flatMap(([playerId,p])=>(p.claims||[]).map(c=>({playerId,p,c}))).filter(({c})=>String(c.status||"pending").trim().toLowerCase()==="pending"&&Number(c.game||1)===game).map(({playerId,p,c})=>({playerId,claimId:c.claimId,playerName:p.name||"Jugador",cardId:c.cardId||"",mode:c.mode||"Bingo",game:Number(c.game||1),binguitoStageId:c.binguitoStageId||""}));}
function renderRouletteClaimOptions(){const section=$("rouletteClaimSection"),list=$("rouletteClaimOptions"),add=$("rouletteAddClaims");if(!section||!list||!add)return;const candidates=getRoulettePendingClaims();section.hidden=false;list.innerHTML="";if(!candidates.length){list.textContent="No hay reclamos pendientes en esta partida.";add.disabled=true;return;}candidates.forEach((candidate,index)=>{const row=document.createElement("label");row.className="item";row.style.cssText="display:flex;align-items:center;gap:10px;cursor:pointer";const check=document.createElement("input");check.type="checkbox";check.value=String(index);check.style.width="20px";check.style.height="20px";check.dataset.claimIndex=String(index);check.disabled=!!rouletteBinguitoCandidates||rouletteBusy;const copy=document.createElement("span");copy.textContent=`${candidate.playerName} · Cartón ${candidate.cardId} · ${candidate.mode} · Partida #${candidate.game}`;row.append(check,copy);list.append(row);});add.disabled=!!rouletteBinguitoCandidates||rouletteBusy;list.querySelectorAll("input[type=checkbox]").forEach(check=>check.addEventListener("change",()=>{add.disabled=!!rouletteBinguitoCandidates||list.querySelectorAll("input[type=checkbox]:checked").length<2||rouletteBusy;}));}
function addRouletteClaims(){if(rouletteBusy)return;const candidates=getRoulettePendingClaims(),list=$("rouletteClaimOptions"),selected=[...list.querySelectorAll("input[type=checkbox]:checked")].map(check=>candidates[Number(check.dataset.claimIndex)]).filter(Boolean);if(selected.length<2){alert("Selecciona al menos dos ganadores pendientes para realizar el desempate.");return;}rouletteBinguitoCandidates=selected;rouletteNames=selected.map(x=>x.playerName+" · Cartón "+x.cardId);$("rouletteResult").classList.add("hidden");renderRoulette();}
function renderRoulette(){const wheel=$("rouletteWheel"),editLocked=rouletteBusy||!!rouletteBinguitoCandidates;if(!rouletteBusy){wheel.style.transition="none";wheel.style.transform="rotate(0rad)";}const list=$("rouletteParticipants");list.innerHTML="";rouletteNames.forEach((name,i)=>{const row=document.createElement("div");row.className="item";const label=document.createElement("span");label.textContent=name;const del=document.createElement("button");del.className="danger";del.textContent="×";del.disabled=editLocked;del.onclick=()=>{rouletteNames.splice(i,1);renderRoulette();};row.append(label,del);list.append(row);});$("rouletteAdd").disabled=editLocked;$("rouletteName").disabled=editLocked;$("rouletteClear").disabled=rouletteBusy;$("rouletteSpin").disabled=rouletteBusy||rouletteNames.length<2;renderRouletteClaimOptions();drawRouletteWheel();}
function drawRouletteWheel(){const canvas=$("rouletteWheel");if(!canvas)return;const ctx=canvas.getContext("2d"),cx=canvas.width/2,cy=canvas.height/2,r=cx-5;ctx.clearRect(0,0,canvas.width,canvas.height);if(!rouletteNames.length){ctx.fillStyle="#1e293b";ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();ctx.fillStyle="#fff";ctx.font="bold 18px system-ui";ctx.textAlign="center";ctx.fillText("Agrega participantes",cx,cy);return;}const colors=["#2563eb","#e11d48","#16a34a","#d97706","#7c3aed","#0891b2","#db2777","#65a30d"];const arc=Math.PI*2/rouletteNames.length;rouletteNames.forEach((name,i)=>{const start=-Math.PI/2+i*arc,end=start+arc;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,start,end);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle="#ffffffaa";ctx.lineWidth=2;ctx.stroke();ctx.save();ctx.translate(cx,cy);ctx.rotate(start+arc/2);ctx.textAlign="right";ctx.fillStyle="#fff";ctx.font="bold 15px system-ui";ctx.fillText(name.length>15?name.slice(0,14)+"…":name,r-14,5);ctx.restore();});ctx.beginPath();ctx.arc(cx,cy,22,0,Math.PI*2);ctx.fillStyle="#facc15";ctx.fill();ctx.strokeStyle="#0f172a";ctx.lineWidth=3;ctx.stroke();}
function addRouletteName(){const input=$("rouletteName"),name=input.value.trim();if(!name||rouletteBusy)return;rouletteNames.push(name);input.value="";$("rouletteResult").classList.add("hidden");renderRoulette();input.focus();}
async function spinRoulette(){if(rouletteBusy||rouletteNames.length<2)return;rouletteBusy=true;const names=[...rouletteNames],winnerIndex=Math.floor(Math.random()*names.length),winner=names[winnerIndex];const claimCandidates=rouletteBinguitoCandidates?[...rouletteBinguitoCandidates]:null;const arc=Math.PI*2/names.length,center=-Math.PI/2+(winnerIndex+.5)*arc;const finalRotation=(Math.PI*2*5)-center-Math.PI/2;const rouletteEvent={id:crypto.randomUUID(),names,winner,winnerIndex,rotation:finalRotation,game:Number(state.game||1),mode:claimCandidates?.[0]?.mode||"",at:Date.now(),duration:4500,status:"spinning"};const canvas=$("rouletteWheel");canvas.style.transition="transform 4.5s cubic-bezier(.12,.78,.12,1)";canvas.style.transform="rotate("+finalRotation+"rad)";$("rouletteSpin").disabled=true;try{await update(roomRef(currentRoom,"state"),{roulette:rouletteEvent});}catch(e){rouletteBusy=false;renderRoulette();alert("No se pudo sincronizar la ruleta con la TV: "+e.message);return;}setTimeout(async()=>{rouletteBusy=false;$("rouletteResult").textContent="🏆 ¡Ganador: "+winner+"!";$("rouletteResult").classList.remove("hidden");try{await update(roomRef(currentRoom,"state/roulette"),{status:"completed",completedAt:Date.now()});}catch(e){console.warn("No se pudo cerrar el evento de ruleta:",e);}if(claimCandidates){const chosen=claimCandidates[winnerIndex];rouletteBinguitoCandidates=null;try{for(const candidate of claimCandidates){if(candidate===chosen)continue;const claims=players[candidate.playerId]?.claims||[];const index=claims.findIndex(item=>candidate.claimId?item.claimId===candidate.claimId:(item.cardId===candidate.cardId&&item.mode===candidate.mode&&Number(item.game||1)===Number(candidate.game||1)));if(index>=0)await reviewClaim(candidate.playerId,index,"rejected");}const winnerClaims=players[chosen.playerId]?.claims||[];const winnerIndexInClaims=winnerClaims.findIndex(item=>chosen.claimId?item.claimId===chosen.claimId:(item.cardId===chosen.cardId&&item.mode===chosen.mode&&Number(item.game||1)===Number(chosen.game||1)));if(winnerIndexInClaims<0)throw new Error("El reclamo del ganador ya no está disponible.");await reviewClaim(chosen.playerId,winnerIndexInClaims,"approved");const label=chosen.mode==="Juego Libre"?"Juego Libre":chosen.mode==="Cartón Lleno (Bingo)"?"Bingo":"Binguito";$("rouletteResult").textContent="🏆 "+label+" adjudicado a: "+winner;}catch(err){alert("No se pudo guardar el desempate: "+err.message);}}renderRoulette();},4600);}
document.addEventListener("keydown",e=>{if(!isAdmin||$("admin").classList.contains("hidden"))return;const tag=(e.target.tagName||"").toLowerCase();if(["input","textarea","select"].includes(tag)||e.ctrlKey||e.altKey||e.metaKey)return;const key=e.key.toLowerCase();if(e.code==="Space"){e.preventDefault();if(!$("rouletteModal").classList.contains("open"))drawOne();}else if(key==="a"){e.preventDefault();toggleAuto();}else if(key==="m"){e.preventDefault();toggleVoice();}else if(key==="b"){e.preventDefault();triggerCelebration();}else if(key==="r"){e.preventDefault();openRoulette();}else if(key==="n"){e.preventDefault();stopAuto();$("reset").click();}else if(key==="escape"){closeRoulette();}});
async function verifyFirebaseReachability(){
  if(!navigator.onLine||!databaseConnected)return false;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),3500);
  try{
    const base=String(firebaseConfig.databaseURL||"").replace(/\/$/,"");
    const response=await fetch(base+"/.json?shallow=true",{method:"GET",cache:"no-store",signal:controller.signal});
    return response.ok||response.status===401||response.status===403;
  }catch{return false;}
  finally{clearTimeout(timeout);}
}
async function drawOne(){
  if(!isAdmin||!currentRoom||drawInProgress)return;
  drawInProgress=true;
  try{
    if(!navigator.onLine||!databaseConnected){
      stopAuto();
      alert("Sin conexión con Firebase. No se pueden sacar nuevas balotas hasta recuperar la conexión.");
      return;
    }
    if(!await verifyFirebaseReachability()){
      firebaseConnected=false;
      updateDatabaseConnection(false);
      stopAuto();
      alert("No hay comunicación con Firebase. El sorteo quedó bloqueado y no se guardarán balotas pendientes.");
      return;
    }
    if(!databaseConnected){stopAuto();return;}
    const current=[...(state.called||[])];const left=Array.from({length:75},(_,i)=>i+1).filter(n=>!current.includes(n));
    if(!left.length){stopAuto();return;}
    const n=left[Math.floor(Math.random()*left.length)];
    const next=[...current,n];
    await update(roomRef(currentRoom,"state"),{called:next,history:next,displayMode:"game",updatedAt:Date.now()});
    speak(n);
  }catch(error){
    stopAuto();
    alert("No se pudo confirmar la balota con Firebase. El sorteo se detuvo: "+(error?.message||"error de conexión"));
  }finally{drawInProgress=false;}
}
function qr(img,url){img.src=`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}`;}
function patternWon(card,called,mode){
  const a=card.numbers, has=(r,c)=>a[r][c]===0||called.includes(a[r][c]);
  if(mode==="Juego Libre"){const p=state.juegoLibre?.pattern;return state.juegoLibre?.status==="active"&&Array.isArray(p)&&p.length===25&&p.every((v,i)=>!v||has(Math.floor(i/5),i%5));}
  const line=(cells)=>cells.every(([r,c])=>has(r,c));
  if(mode==="Cartón Lleno (Bingo)")return a.every((row,r)=>row.every((_,c)=>has(r,c)));
  if(mode==="Línea Horizontal")return a.some((_,r)=>line(Array.from({length:5},(_,c)=>[r,c])));
  if(mode==="Doble Línea Horizontal")return a.filter((_,r)=>line(Array.from({length:5},(_,c)=>[r,c]))).length>=2;
  if(mode==="Línea Vertical")return Array.from({length:5},(_,c)=>line(Array.from({length:5},(_,r)=>[r,c]))).some(Boolean);
  if(mode==="Diagonal")return line([[0,0],[1,1],[2,2],[3,3],[4,4]])||line([[0,4],[1,3],[2,2],[3,1],[4,0]]);
  if(mode==="Cuatro Esquinas")return line([[0,0],[0,4],[4,0],[4,4]]);
  if(mode==="Letra X")return line([[0,0],[1,1],[2,2],[3,3],[4,4]])&&line([[0,4],[1,3],[2,2],[3,1],[4,0]]);
  if(mode==="Marco / Orilla")return [[0,0],[0,1],[0,2],[0,3],[0,4],[1,0],[2,0],[3,0],[4,0],[1,4],[2,4],[3,4],[4,4],[4,1],[4,2],[4,3]].every(([r,c])=>has(r,c));
  return false;
}
function winningPatternIndices(card,mode){
  const a=card?.numbers||[],called=state.called||[],has=i=>a[Math.floor(i/5)]?.[i%5]===0||called.includes(a[Math.floor(i/5)]?.[i%5]);
  const row=r=>Array.from({length:5},(_,c)=>r*5+c),col=c=>Array.from({length:5},(_,r)=>r*5+c);
  const diagA=[0,6,12,18,24],diagB=[4,8,12,16,20],corners=[0,4,20,24];
  if(mode==="Juego Libre")return (state.juegoLibre?.pattern||[]).map((v,i)=>v?i:-1).filter(i=>i>=0);
  if(mode==="Cartón Lleno (Bingo)")return Array.from({length:25},(_,i)=>i);
  if(mode==="Línea Horizontal")return Array.from({length:5},(_,r)=>row(r)).find(cells=>cells.every(has))||[];
  if(mode==="Doble Línea Horizontal")return Array.from({length:5},(_,r)=>row(r)).filter(cells=>cells.every(has)).flat();
  if(mode==="Línea Vertical")return Array.from({length:5},(_,c)=>col(c)).find(cells=>cells.every(has))||[];
  if(mode==="Diagonal")return diagA.every(has)?diagA:diagB.every(has)?diagB:[];
  if(mode==="Cuatro Esquinas")return corners.every(has)?corners:[];
  if(mode==="Letra X")return [...new Set([...diagA,...diagB])];
  if(mode==="Marco / Orilla")return [0,1,2,3,4,5,9,10,14,15,19,20,21,22,23,24];
  return [];
}
function activePatternIndices(card,mode){
  const row=r=>Array.from({length:5},(_,col)=>r*5+col),col=c=>Array.from({length:5},(_,r)=>r*5+c);
  const diagA=[0,6,12,18,24],diagB=[4,8,12,16,20];
  if(mode==="Juego Libre")return (state.juegoLibre?.pattern||[]).map((v,i)=>v?i:-1).filter(i=>i>=0);
  if(mode==="Cartón Lleno (Bingo)")return Array.from({length:25},(_,i)=>i);
  if(mode==="Línea Horizontal"||mode==="Doble Línea Horizontal")return Array.from({length:5},(_,r)=>row(r)).flat();
  if(mode==="Línea Vertical")return Array.from({length:5},(_,c)=>col(c)).flat();
  if(mode==="Diagonal")return [...diagA,...diagB];
  if(mode==="Cuatro Esquinas")return [0,4,20,24];
  if(mode==="Letra X")return [...new Set([...diagA,...diagB])];
  if(mode==="Marco / Orilla")return [0,1,2,3,4,5,9,10,14,15,19,20,21,22,23,24];
  return [];
}
function renderPlayerReviewState(reviewActive,isClaimant,isWinner){
  let overlay=document.getElementById("playerReviewWaiting");
  if(!reviewActive||isClaimant||isWinner){overlay?.remove();return;}
  if(!overlay){
    ensurePlayerWinnerStyles();
    overlay=document.createElement("section");overlay.id="playerReviewWaiting";overlay.className="player-review-waiting";overlay.setAttribute("role","status");
    overlay.innerHTML='<div class="player-review-waiting-card"><div class="player-review-waiting-icon">⏳</div><div class="player-review-waiting-kicker">BINGO 75 · ATENCIÓN</div><h1>ESTAMOS DEFINIENDO AL GANADOR</h1><p>Un cartón completó la modalidad y el administrador está realizando la revisión.</p><strong>Por favor, mantente a la espera.</strong><div class="player-review-spinner"></div></div>';
    document.body.append(overlay);
  }
}
function ensurePlayerWinnerStyles(){
  if(document.getElementById("playerWinnerHighlightStyles"))return;
  const style=document.createElement("style");style.id="playerWinnerHighlightStyles";
  style.textContent=`.bcard .num.target-pattern{position:relative;outline:3px solid #dc2626;outline-offset:-3px;background-color:rgba(239,68,68,.22)!important;box-shadow:inset 0 0 0 2px #dc2626,0 0 7px rgba(220,38,38,.75)!important;z-index:2}.player-review-waiting{position:fixed;inset:0;z-index:2147482500;display:flex;align-items:center;justify-content:center;padding:18px;background:radial-gradient(ellipse at 50% 20%,#1e4777,#0b1b39 62%,#020817);color:#fff;text-align:center}.player-review-waiting-card{width:min(680px,96vw);padding:clamp(22px,5vw,48px) 18px;border:3px solid #facc15;border-radius:24px;background:linear-gradient(145deg,#102b50,#071426);box-shadow:0 0 42px #facc1544,0 20px 55px #0008}.player-review-waiting-icon{font-size:clamp(2.5rem,8vw,4.5rem)}.player-review-waiting-kicker{margin-top:8px;color:#fde68a;font-weight:900;letter-spacing:.12em}.player-review-waiting h1{margin:14px 0;color:#fde68a;font-size:clamp(1.65rem,5vw,3rem);line-height:1.12}.player-review-waiting p{color:#dbeafe;font-size:clamp(1rem,2.5vw,1.25rem);line-height:1.5}.player-review-waiting strong{display:block;margin-top:18px;color:#fff;font-size:1.1rem}.player-review-spinner{width:34px;height:34px;margin:22px auto 0;border:4px solid #ffffff35;border-top-color:#facc15;border-radius:50%;animation:playerReviewSpin .85s linear infinite}@keyframes playerReviewSpin{to{transform:rotate(360deg)}}.player-review-banner{margin:0 0 16px;padding:18px 14px;text-align:center;border:2px solid #facc15;border-radius:18px;background:linear-gradient(145deg,#713f12,#422006);color:#fff7cc;box-shadow:0 0 22px #f59e0b55}.player-review-banner-icon{font-size:2.2rem}.player-review-banner strong{display:block;color:#fde68a;font-size:1.05rem}.player-review-banner h2{margin:7px 0;font-size:clamp(1.3rem,4vw,2rem)}.player-review-banner p{margin:6px 0 0;color:#fff7cc}.bcard.player-pending-card{border:3px solid #facc15!important;box-shadow:0 0 0 4px #facc1530,0 0 24px #f59e0b77!important}.player-pending-ribbon{display:block;margin:8px 0;padding:9px 12px;border:1px solid #fde68a;border-radius:10px;background:linear-gradient(110deg,#713f12,#422006);color:#fff7cc;text-align:center;font-weight:1000;letter-spacing:.03em}.bcard.player-winner-card{position:relative;border:3px solid #facc15!important;box-shadow:0 0 0 5px #facc1533,0 0 30px #f59e0b99,0 16px 38px #0009!important;animation:playerWinnerCardGlow 1.8s ease-in-out infinite alternate}.player-winner-ribbon{display:block;margin:8px 0;padding:9px 12px;border:1px solid #fde68a;border-radius:10px;background:linear-gradient(110deg,#854d0e,#422006);color:#fff7cc;text-align:center;font-weight:1000;letter-spacing:.04em}.bcard .num.winning-pattern{position:relative;z-index:1;background:linear-gradient(145deg,#fef08a,#facc15 55%,#d97706)!important;color:#422006!important;border:2px solid #fff7ae!important;box-shadow:inset 0 0 0 2px #f59e0b66,0 0 14px #facc15aa!important;transform:scale(1.035)}.bcard .num.winning-pattern.free{background:linear-gradient(145deg,#fde68a,#f59e0b)!important;color:#422006!important}.bcard .num.winning-pattern:after{content:"✓";position:absolute;top:2px;right:5px;font-size:.7em;color:#422006}@keyframes playerWinnerCardGlow{from{filter:brightness(1)}to{filter:brightness(1.12);box-shadow:0 0 0 6px #facc1544,0 0 38px #f59e0bcc,0 16px 38px #0009!important}}@media(prefers-reduced-motion:reduce){.bcard.player-winner-card{animation:none!important}}`;
  document.head.append(style);
}
function startPlayerPresence(){
  if(presenceListener)presenceListener();
  const connectedRef=ref(db,".info/connected");
  const connectionId=crypto.randomUUID();
  const connectionRef=roomRef(currentRoom,`presence/${uid}/${connectionId}`);
  presenceListener=onValue(connectedRef,async snap=>{
    if(snap.val()!==true)return;
    try{
      await onDisconnect(connectionRef).remove();
      await set(connectionRef,{online:true,lastChanged:Date.now()});
    }catch(error){console.warn("No se pudo actualizar la presencia del jugador:",error);}
  });
}
function renderPlayerFinishedScreen(){
  const existing=document.getElementById("playerFinishedScreen");
  if(state.displayMode!=="finished"){
    existing?.remove();
    return;
  }
  const game=Number(state.game||1);
  const results=Array.isArray(state.results)?state.results:[];
  const result=results.find(r=>Number(r.game)===game)||{
    game,playerCount:0,calledCount:(state.called||[]).length,
    winners:(Array.isArray(state.winners)?state.winners:[]).filter(w=>Number(w.game||1)===game)
  };
  const stats=state.roomStats||{
    gameCount:results.length||game,
    participantCount:results.reduce((max,item)=>Math.max(max,Number(item.playerCount||0)),0),
    calledCount:results.reduce((sum,item)=>sum+Number(item.calledCount||0),0)+(results.some(item=>Number(item.game)===game)?0:Number(state.called?.length||0))
  };
  const allWinners=Array.isArray(state.winners)?state.winners:[];
  const winners=[...allWinners].sort((a,b)=>Number(a.game||1)-Number(b.game||1));
  let overlay=existing;
  if(!overlay){
    const style=document.createElement("style");
    style.id="playerFinishedScreenStyles";
    style.textContent=`
      #playerFinishedScreen{position:fixed;inset:0;z-index:25000;display:flex;align-items:center;justify-content:center;overflow:auto;padding:clamp(14px,4vw,34px);background:radial-gradient(ellipse at 50% 0%,#1e40af 0%,#102b50 48%,#020817 100%);color:#f8fafc;text-align:center;animation:playerFinishIn .55s ease-out both}
      #playerFinishedScreen .finish-card{width:min(920px,100%);max-height:94vh;overflow:auto;padding:clamp(20px,4vw,42px);border:2px solid #facc1588;border-radius:26px;background:linear-gradient(145deg,#0b1d35f2,#102b50f2);box-shadow:0 20px 70px #0009,0 0 50px #facc1522}
      #playerFinishedScreen .finish-bingo{display:flex;justify-content:center;gap:clamp(5px,1.5vw,13px);margin:0 auto 18px}
      #playerFinishedScreen .finish-bingo span{display:grid;place-items:center;width:clamp(48px,12vw,100px);aspect-ratio:1;border:2px solid #fde68a;border-radius:clamp(10px,2vw,20px);background:linear-gradient(145deg,#2563eb,#102b50 65%,#071426);color:#fff1a8;font-size:clamp(2rem,8vw,5rem);font-weight:1000;text-shadow:0 0 20px #facc15;box-shadow:0 0 24px #facc1544;animation:playerFinishLetter 2s ease-in-out infinite alternate}
      #playerFinishedScreen .finish-bingo span:nth-child(2){animation-delay:.12s}#playerFinishedScreen .finish-bingo span:nth-child(3){animation-delay:.24s}#playerFinishedScreen .finish-bingo span:nth-child(4){animation-delay:.36s}#playerFinishedScreen .finish-bingo span:nth-child(5){animation-delay:.48s}
      #playerFinishedScreen .finish-kicker{color:#fde68a;font-size:clamp(.78rem,2vw,1rem);font-weight:950;letter-spacing:.2em;text-transform:uppercase}
      #playerFinishedScreen h1{margin:10px 0;font-size:clamp(2rem,7vw,4.4rem);line-height:1.05;font-weight:1000;text-shadow:0 5px 24px #0009}
      #playerFinishedScreen .finish-copy{margin:12px auto 20px;color:#cbd5e1;font-size:clamp(1rem,2.5vw,1.45rem)}
      #playerFinishedScreen .finish-stats{display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin:20px 0}
      #playerFinishedScreen .finish-stat{min-width:clamp(105px,22vw,170px);padding:13px 17px;border:1px solid #60a5fa66;border-radius:15px;background:#102b4c}
      #playerFinishedScreen .finish-stat b{display:block;color:#fde047;font-size:clamp(1.8rem,5vw,3rem)}
      #playerFinishedScreen .finish-stat span{color:#cbd5e1;font-size:.78rem;font-weight:850;text-transform:uppercase}
      #playerFinishedScreen .finish-winners{height:clamp(130px,24vh,240px);overflow:hidden;position:relative;margin-top:14px;border:1px solid #4ade8066;border-radius:14px;background:#071a2b88}
      #playerFinishedScreen .finish-winners-track{display:flex;flex-direction:column;align-items:stretch;gap:9px;padding:10px;animation:playerWinnerScroll 22s linear infinite}
      #playerFinishedScreen .finish-winner{display:block;flex:0 0 auto;padding:10px 14px;border:1px solid #4ade80;border-radius:12px;background:#123322;color:#dcfce7;font-size:clamp(.95rem,2vw,1.2rem);font-weight:850}
      @keyframes playerWinnerScroll{from{transform:translateY(0)}to{transform:translateY(-50%)}}
      #playerFinishedScreen .finish-winners:hover .finish-winners-track{animation-play-state:paused}
      @keyframes playerFinishIn{from{opacity:0;transform:scale(1.025)}to{opacity:1;transform:scale(1)}}
      @keyframes playerFinishLetter{from{transform:translateY(0);filter:brightness(1)}to{transform:translateY(-5px);filter:brightness(1.35)}}
      @media(max-width:480px){#playerFinishedScreen .finish-card{padding:20px 13px;border-radius:19px}#playerFinishedScreen .finish-stats{gap:7px}#playerFinishedScreen .finish-stat{padding:10px 8px}}
      @media(prefers-reduced-motion:reduce){#playerFinishedScreen,#playerFinishedScreen *{animation:none!important}}
    `;
    document.head.append(style);
    overlay=document.createElement("section");
    overlay.id="playerFinishedScreen";
    overlay.setAttribute("role","status");
    overlay.setAttribute("aria-live","polite");
    document.body.append(overlay);
  }
  const winnerItems=winners.length?winners.map(w=>'<div class="finish-winner">🏆 Partida #'+Number(w.game||1)+' · '+escapeHtml(w.playerName||"Jugador")+' · '+escapeHtml(w.mode||"Premio")+'</div>').join(""):'<div class="finish-winner">¡Gracias a todos los participantes!</div>';
  const winnerTrack=winnerItems+winnerItems;
  overlay.innerHTML='<div class="finish-card"><div class="finish-bingo" aria-label="BINGO"><span>B</span><span>I</span><span>N</span><span>G</span><span>O</span></div><div class="finish-kicker">¡RESUMEN GENERAL DE LA SALA!</div><h1> BINGO FINALIZADO </h1><p class="finish-copy">Gracias por ser parte de este bingo.</p><div class="finish-stats"><div class="finish-stat"><b>'+Number(stats.gameCount||game)+'</b><span>Partidas realizadas</span></div><div class="finish-stat"><b>'+Number(stats.participantCount||0)+'</b><span>Participantes totales</span></div><div class="finish-stat"><b>'+Number(stats.calledCount||0)+'</b><span>Bolitas sorteadas</span></div></div><div class="finish-kicker">TODOS LOS GANADORES</div><div class="finish-winners"><div class="finish-winners-track">'+winnerTrack+'</div></div></div>';
}
function renderPlayer(){
  renderPlayerFinishedScreen();
  const called=state.called||[];
  const playerMessage=$("playerGameMessage");
  if(playerMessage){playerMessage.textContent="";playerMessage.classList.add("hidden");playerMessage.classList.remove("ok","warn");}
  $("playerLast").textContent=ballLabel(called.at(-1));
  $("playerCountCalled").textContent=`${called.length} / 75`;
  const playerStage=state.binguitos||{};const playerPatterns=playerStage.patterns||[];$("playerMode").textContent=state.mode==="Juego Libre"?"Juego Libre":playerStage.enabled&&playerStage.status==="active"?"Binguito "+(Number(playerStage.currentIndex||0)+1)+"/"+playerPatterns.length+" · "+(state.mode||""):playerStage.status==="fullcard"?"Cartón completo":state.mode||"Bingo";
  renderFreeGamePlayerNotice();
  $("playerHistory").innerHTML=called.slice(-10).reverse().map(n=>`<span class="chip">${ballLabel(n)}</span>`).join("");
  const area=$("myCards");area.innerHTML="";
  const currentGame=Number(state.game||1),currentMode=state.mode||"Cartón Lleno (Bingo)",activeBinguito=(state.binguitos?.enabled&&state.binguitos?.status==="active")?(state.binguitos.patterns||[])[Number(state.binguitos.currentIndex)||0]:null,activeTargetMode=state.juegoLibre?.status==="active"&&currentMode==="Juego Libre"?"Juego Libre":activeBinguito?.mode||null,confirmedWinners=(Array.isArray(state.winners)?state.winners:[]).filter(w=>String(w.playerId||"")===String(uid)&&Number(w.game||1)===currentGame&&String(w.mode||"")===currentMode);
  const pendingOwnClaims=playerClaims.filter(c=>String(c.status||"pending").toLowerCase()==="pending"&&Number(c.game||1)===currentGame);
  const reviewActive=!!state.claimReview?.active;
  const ownWinner=confirmedWinners.length>0;
  renderPlayerReviewState(reviewActive,pendingOwnClaims.length>0,ownWinner);
  if(reviewActive&&pendingOwnClaims.length){
    const banner=document.createElement("section");banner.className="player-review-banner";
    banner.innerHTML='<div class="player-review-banner-icon">🔎</div><strong>¡COMPLETASTE LA MODALIDAD!</strong><h2>TU CARTÓN ESTÁ EN REVISIÓN</h2><p>Mantén tu cartón visible. El administrador está comprobando los números sorteados.</p>';
    area.append(banner);
  }
  cardsForPlayer.forEach((card,index)=>{
    const cardWinners=confirmedWinners.filter(w=>String(w.cardId)===String(card.id));
    const pendingCardClaim=pendingOwnClaims.find(c=>String(c.cardId)===String(card.id));
    const winner=cardWinners[0]||null;
    const winningCells=new Set([...cardWinners.flatMap(w=>winningPatternIndices(card,w.mode)),...(pendingCardClaim?winningPatternIndices(card,pendingCardClaim.mode):[])]);const targetCells=new Set(activeTargetMode?activePatternIndices(card,activeTargetMode):[]);if(targetCells.size)ensurePlayerWinnerStyles();
    if(cardWinners.length||pendingCardClaim)ensurePlayerWinnerStyles();
    if(cardWinners.length)ensurePlayerWinnerStyles();
    const wrap=document.createElement("article");wrap.className="bcard"+(cardWinners.length?" player-winner-card":pendingCardClaim?" player-pending-card":"");
    const title=document.createElement("div");title.innerHTML=`<b>Cartón ${index+1}</b> <span style="float:right;color:#64748b">N.º ${card.id}</span>`;
    const lettersEl=document.createElement("div");lettersEl.className="btitle";lettersEl.innerHTML=letters.map(x=>`<span>${x}</span>`).join("");
    const grid=document.createElement("div");grid.className="numbers";
    card.numbers.flat().forEach((n,i)=>{
      const el=document.createElement("div");el.className="num"+(n===0?" free":"")+(n===0||called.includes(n)?" marked":"")+(winningCells.has(i)?" winning-pattern":"")+(targetCells.has(i)?" target-pattern":"");el.textContent=n===0?"LIBRE":n;
      grid.append(el);
    });
    const mode=state.mode||"Cartón Lleno (Bingo)", game=currentGame;
    const patternComplete=patternWon(card,called,mode);
    const activeStage=(state.binguitos?.enabled&&state.binguitos?.status==="active")?(state.binguitos.patterns||[])[Number(state.binguitos.currentIndex)||0]:null;
    const claimRecord=playerClaims.find(c=>c.cardId===card.id&&c.mode===mode&&Number(c.game||1)===game&&(!activeStage||c.binguitoStageId===activeStage.id));
    const binguitoClosed=state.binguitos?.enabled&&state.binguitos?.status==="between"&&mode!=="Cartón Lleno (Bingo)";
    const alreadyClaimed=!!claimRecord;
    const claim=document.createElement("button");claim.className="gold claim";
    claim.textContent=cardWinners.length?"🏆 GANADOR CONFIRMADO":!claimRecord?(patternComplete?"Reclamar premio":"BINGO EN JUEGO"):claimRecord.status==="approved"?"🏆 GANADOR CONFIRMADO":claimRecord.status==="rejected"?"Solicitud rechazada":"Solicitud enviada";
    claim.disabled=!patternComplete||alreadyClaimed||cardWinners.length>0||binguitoClosed;
    if(binguitoClosed)claim.textContent="Binguito finalizado";
    claim.onclick=()=>sendClaim(card,false);
    wrap.append(title,lettersEl,grid);
    if(cardWinners.length){const ribbon=document.createElement("div");ribbon.className="player-winner-ribbon";ribbon.textContent="🏆 CARTÓN GANADOR · "+[...new Set(cardWinners.map(w=>w.mode||"Premio"))].join(" · ");wrap.append(ribbon);}else if(pendingCardClaim){const ribbon=document.createElement("div");ribbon.className="player-pending-ribbon";ribbon.textContent="🔎 BINGO EN REVISIÓN · "+(pendingCardClaim.mode||"Premio");wrap.append(ribbon);}
    wrap.append(claim);area.append(wrap);
    if(!alreadyClaimed&&!cardWinners.length&&patternWon(card,called,mode))sendClaim(card,true).catch(e=>console.error("No se pudo enviar el reclamo automático:",e));
  });
}
async function sendClaim(card,automatic=false){
  const mode=state.mode||"Cartón Lleno (Bingo)", game=Number(state.game||1);
  const message=$("playerMessage");
  if(state.binguitos?.enabled&&state.binguitos?.status==="between"&&mode!=="Cartón Lleno (Bingo)")return;
  if(!patternWon(card,state.called||[],mode)){
    if(!automatic){message.classList.remove("hidden","ok");message.classList.add("warn");message.textContent="Todavía no se cumple la modalidad seleccionada en este cartón.";}
    return;
  }
  const lockKey=`${card.id}_${game}_${mode}`;
  if(claimLocks.has(lockKey))return;
  claimLocks.add(lockKey);
  try{
    const snap=await get(roomRef(currentRoom,`players/${uid}`));const p=snap.val()||{};
    const claims=[...(p.claims||[])];
    const exists=claims.some(c=>c.cardId===card.id&&c.mode===mode&&Number(c.game||1)===game);
    if(exists){playerClaims=claims;return;}
    const activeStage=(state.binguitos?.enabled&&state.binguitos?.status==="active")?(state.binguitos.patterns||[])[Number(state.binguitos.currentIndex)||0]:null;
    claims.push({claimId:crypto.randomUUID(),cardId:card.id,mode,game,binguitoStageId:activeStage?.mode===mode?activeStage.id:null,status:"pending",automatic,createdAt:Date.now()});
    await update(roomRef(currentRoom,`players/${uid}`),{claims});
    playerClaims=claims;
    message.classList.remove("hidden","warn");message.classList.add("ok");
    message.textContent=automatic?`¡Premio detectado! Tu solicitud de ${mode} fue enviada para revisión.`:"¡Solicitud enviada! El administrador revisará tu cartón.";
    renderPlayer();
  }finally{claimLocks.delete(lockKey);}
}
let qrStream=null, qrAnimationFrame=null, qrDetector=null, qrBusy=false;
function stopQrScanner(){
  if(qrAnimationFrame)cancelAnimationFrame(qrAnimationFrame);
  qrAnimationFrame=null;qrBusy=false;
  if(qrStream){qrStream.getTracks().forEach(track=>track.stop());qrStream=null;}
  const video=$("qrVideo");if(video){video.pause();video.srcObject=null;}
  $("qrScannerModal")?.classList.add("hidden");
}
function roomFromQr(raw){
  try{
    const url=new URL(raw,location.origin);
    const room=url.searchParams.get("room");
    if(room)return safeRoom(room.toUpperCase());
  }catch{}
  const code=String(raw||"").trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(code)?code:"";
}
async function scanQrFrame(){
  if(!qrStream||!qrDetector)return;
  const video=$("qrVideo");
  if(video.readyState>=2&&!qrBusy){
    qrBusy=true;
    try{
      const codes=await qrDetector.detect(video);
      if(codes.length){
        const room=roomFromQr(codes[0].rawValue);
        if(room){
          $("roomCode").value=room;
          stopQrScanner();
          $("homeStatus").classList.add("hidden");
          $("joinRoom").click();
          return;
        }
        $("qrScannerStatus").textContent="El QR no corresponde a un acceso de sala de Bingo.";
      }
    }catch(error){console.warn("No se pudo leer el QR:",error);}
    finally{qrBusy=false;}
  }
  if(qrStream)qrAnimationFrame=requestAnimationFrame(scanQrFrame);
}
async function startQrScanner(){
  const modal=$("qrScannerModal"),status=$("qrScannerStatus");
  if(!navigator.mediaDevices?.getUserMedia){status.textContent="Este navegador no permite acceder a la cámara. Ingresa el código de sala manualmente.";modal.classList.remove("hidden");return;}
  if(!("BarcodeDetector" in window)){status.textContent="El lector QR no está disponible en este navegador. Prueba con Chrome actualizado o ingresa el código manualmente.";modal.classList.remove("hidden");return;}
  try{
    qrDetector=new BarcodeDetector({formats:["qr_code"]});
    modal.classList.remove("hidden");status.textContent="Solicitando acceso a la cámara…";
    qrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
    const video=$("qrVideo");video.srcObject=qrStream;await video.play();
    status.textContent="Buscando código QR… Mantén el código dentro del recuadro.";
    scanQrFrame();
  }catch(error){
    stopQrScanner();modal.classList.remove("hidden");
    status.textContent=error.name==="NotAllowedError"?"Debes permitir el acceso a la cámara para escanear el QR.":(error.message||"No se pudo iniciar la cámara. Ingresa el código manualmente.");
  }
}
async function joinAsPlayer(){
  currentRoom=roomFromUrl||safeRoom($("roomCode").value.toUpperCase());
  if(!currentRoom){statusHome("Escribe el código de la sala.");return;}
  const snap=await get(roomRef(currentRoom,"meta"));if(!snap.exists()){statusHome("No encontramos esa sala. Revisa el código.");return;}
  isAdmin=false;history.replaceState({}, "", `?role=player&room=${currentRoom}`);show("player");$("playerRoomLabel").textContent=currentRoom;
  const existing=await get(roomRef(currentRoom,`players/${uid}`));
  if(existing.exists())$("playerName").value=existing.val().name||"";
  $("getCards").onclick=async()=>{
    const name=$("playerName").value.trim().replace(/\s+/g," ");
    if(name.split(" ").filter(Boolean).length<2){$("playerMessage").textContent="Escribe tu nombre y apellido para continuar.";$("playerMessage").classList.remove("hidden");$("playerMessage").classList.add("warn");$("playerName").focus();return;}
    const button=$("getCards"),message=$("playerMessage");
    button.disabled=true;button.textContent="Ingresando…";
    try{
      const previous=(await get(roomRef(currentRoom,`players/${uid}`))).val()||{};
      await update(roomRef(currentRoom,`players/${uid}`),{
        name,
        joinedAt:previous.joinedAt||Date.now()
      });
      startPlayerPresence();
      const entryCard=$("playerEntryCard"),gameView=$("playerGame");
      if(entryCard){entryCard.classList.add("hidden");entryCard.style.setProperty("display","none","important");}
      gameView.classList.remove("hidden");gameView.style.removeProperty("display");
      $("playerGameMessage").textContent="";$("playerGameMessage").classList.add("hidden");$("playerGameMessage").classList.remove("ok","warn");
      $("playerStatus").textContent=databaseConnected?"Conectado":"Sin conexión · reconectando…";
      cardsForPlayer=previous.cards||[];playerClaims=previous.claims||[];
      addPlayerNotification("¡Ya estás en la sala!","Te has conectado correctamente. Espera tus cartones y disfruta del Bingo.");
      function showPlayerLiveRoulette(event){
  if(!event?.id||!Array.isArray(event.names)||!event.names.length)return;
  const age=Math.max(0,Date.now()-Number(event.at||Date.now())),duration=Number(event.duration||4500);
  if(age>duration+12000)return;
  let style=document.getElementById("playerLiveRouletteStyles");
  if(!style){style=document.createElement("style");style.id="playerLiveRouletteStyles";style.textContent=`
    #playerLiveRoulette{position:fixed;inset:0;z-index:2147482600;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(2,8,23,.96);color:#fff;text-align:center}
    #playerLiveRoulette.show{display:flex;animation:playerRouletteIn .35s ease-out}
    #playerLiveRoulette .live-card{width:min(680px,96vw);max-height:94vh;overflow:auto;padding:clamp(18px,4vw,30px);border:3px solid #facc15;border-radius:24px;background:radial-gradient(circle at 50% 0%,#1e4777,#0b1b39 65%,#020817);box-shadow:0 0 38px #f59e0b66}
    #playerLiveRoulette .live-title{font-size:clamp(1.25rem,4vw,2rem);font-weight:1000;color:#fde68a;margin-bottom:16px}
    #playerLiveRoulette .wheel-wrap{position:relative;width:min(72vw, min(48vh,390px));aspect-ratio:1;margin:0 auto 14px}
    #playerLiveRoulette .pointer{position:absolute;z-index:2;top:-8px;left:50%;transform:translateX(-50%);border-left:16px solid transparent;border-right:16px solid transparent;border-top:30px solid #fde047;filter:drop-shadow(0 4px 6px #000)}
    #playerLiveRoulette canvas{width:100%;height:100%;border-radius:50%;box-shadow:0 0 0 5px #f59e0b,0 0 28px #000b;transform:rotate(0rad)}
    #playerLiveRoulette .names{display:flex;gap:7px;justify-content:center;flex-wrap:wrap;margin:12px auto;color:#e2e8f0;font-size:clamp(.8rem,2.5vw,1rem)}
    #playerLiveRoulette .name{padding:6px 11px;border:1px solid #a78bfa66;border-radius:999px;background:#312e8144}
    #playerLiveRoulette .result{font-size:clamp(1.7rem,6vw,2.8rem);font-weight:1000;color:#fde047;text-shadow:0 0 20px #f59e0b99;margin-top:14px}
    #playerLiveRoulette .result.hidden{display:none}
    @keyframes playerRouletteIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:scale(1)}}
  `;document.head.append(style);}
  let overlay=document.getElementById("playerLiveRoulette");
  if(!overlay){overlay=document.createElement("div");overlay.id="playerLiveRoulette";overlay.innerHTML='<div class="live-card"><div class="live-title">🎡 RULETA DE DESEMPATE</div><div class="wheel-wrap"><div class="pointer"></div><canvas width="600" height="600"></canvas></div><div class="names"></div><div class="result hidden"></div><p>Esperen el resultado de la selección.</p></div>';document.body.append(overlay);}
  const canvas=overlay.querySelector("canvas"),ctx=canvas.getContext("2d"),cx=300,cy=300,r=292,names=event.names;
  const colors=["#2563eb","#e11d48","#16a34a","#d97706","#7c3aed","#0891b2","#db2777","#65a30d"],arc=Math.PI*2/names.length;
  ctx.clearRect(0,0,600,600);
  names.forEach((name,i)=>{const start=-Math.PI/2+i*arc,end=start+arc;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,start,end);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.stroke();ctx.save();ctx.translate(cx,cy);ctx.rotate(start+arc/2);ctx.textAlign="right";ctx.fillStyle="#fff";ctx.font="bold 23px system-ui";const label=String(name).length>22?String(name).slice(0,21)+"…":String(name);ctx.fillText(label,r-22,8);ctx.restore();});
  ctx.beginPath();ctx.arc(cx,cy,34,0,Math.PI*2);ctx.fillStyle="#facc15";ctx.fill();ctx.lineWidth=4;ctx.strokeStyle="#111827";ctx.stroke();
  overlay.querySelector(".names").innerHTML=names.map(name=>'<span class="name">'+escapeHtml(name)+'</span>').join("");
  const result=overlay.querySelector(".result");result.classList.add("hidden");result.textContent="";overlay.classList.add("show");
  canvas.style.transition="none";canvas.style.transform="rotate(0rad)";void canvas.offsetWidth;
  const remaining=Math.max(0,duration-age);
  if(remaining>0){canvas.style.transition="transform "+remaining+"ms cubic-bezier(.12,.78,.12,1)";canvas.style.transform="rotate("+Number(event.rotation||0)+"rad)";}else canvas.style.transform="rotate("+Number(event.rotation||0)+"rad)";
  if(window.playerRouletteResultTimer)clearTimeout(window.playerRouletteResultTimer);
  if(window.playerRouletteHideTimer)clearTimeout(window.playerRouletteHideTimer);
  const reveal=()=>{result.textContent="🏆 ¡GANADOR: "+String(event.winner||"")+"!";result.classList.remove("hidden");window.playerRouletteHideTimer=setTimeout(()=>overlay.classList.remove("show"),12000);};
  if(remaining>0)window.playerRouletteResultTimer=setTimeout(reveal,remaining+150);else reveal();
}

let playerCelebrationSnapshotReady=false,lastPlayerCelebrationId=null,previousPlayerGame=null,lastPlayerReviewId=null,lastPlayerRouletteId=null;onValue(roomRef(currentRoom,"state"),s=>{state=s.val()||{called:[]};const roulette=state.roulette;if(roulette?.id&&roulette.id!==lastPlayerRouletteId){lastPlayerRouletteId=roulette.id;showPlayerLiveRoulette(roulette);}const currentGame=Number(state.game||1);if(previousPlayerGame!==null&&currentGame!==previousPlayerGame){showPlayerNewGameIntro(currentGame);}previousPlayerGame=currentGame;const celebration=state.celebration;if(!playerCelebrationSnapshotReady){lastPlayerCelebrationId=celebration?.id||null;playerCelebrationSnapshotReady=true;}else if(celebration?.id&&celebration.id!==lastPlayerCelebrationId&&celebration.type==="bingo"&&Number(celebration.game||1)===Number(state.game||1)){lastPlayerCelebrationId=celebration.id;addPlayerNotification("¡ATENCIÓN! ¡BINGO!","Se ha anunciado un Bingo. Todos los jugadores deben esperar las instrucciones del administrador para continuar.",{big:true});}const review=state.claimReview||{};if(review.active&&review.id&&review.id!==lastPlayerReviewId){lastPlayerReviewId=review.id;addPlayerNotification("GANADOR EN REVISIÓN","El administrador está revisando el cartón. Todos los jugadores deben esperar la confirmación oficial antes de continuar.",{big:true});}else if(!review.active){lastPlayerReviewId=null;}renderPlayer();});
      onValue(roomRef(currentRoom,"players/"+uid),s=>{
        const p=s.val();if(!p)return;
        const oldCards=cardsForPlayer.length,oldClaims=playerClaims;
        cardsForPlayer=p.cards||[];playerClaims=p.claims||[];
        if(oldCards===0&&cardsForPlayer.length>0)addPlayerNotification("¡Tus cartones están listos!","El administrador te asignó "+cardsForPlayer.length+" cartón(es). ¡Mucha suerte!");
        const previousById=new Map(oldClaims.map(c=>[c.claimId,c]));
        playerClaims.forEach(claim=>{
          const before=previousById.get(claim.claimId);
          if(claim.status==="approved"&&before?.status!=="approved")addPlayerNotification("¡FELICITACIONES, GANASTE EL BINGO!","El administrador confirmó tu premio: "+(claim.mode||"Cartón Lleno (Bingo)")+" · Cartón "+(claim.cardId||"")+".",{big:true,toastMs:10000});
        });
        renderPlayer();
      });
      renderPlayer();button.textContent="Ya estás en la sala";
    }catch(error){
      console.error("Error al ingresar a la sala:",error);
      message.classList.remove("hidden","ok");message.classList.add("warn");
      message.textContent=error.code==="PERMISSION_DENIED"?"Firebase bloqueó el ingreso del jugador (PERMISSION_DENIED).":(error.message||"No se pudo ingresar a la sala.");
      button.disabled=false;button.textContent="Ingresar a la sala";
    }
  };
}
async function adminLogin(){
  const email=$("adminEmail").value.trim().toLowerCase();
  const password=$("adminPassword").value;
  const msg=$("loginStatus");msg.classList.remove("hidden","ok","warn");
  if(email!==ADMIN_EMAIL){msg.textContent="Este correo no está autorizado para administrar el bingo.";msg.classList.add("warn");return;}
  if(!password){msg.textContent="Escribe tu contraseña.";msg.classList.add("warn");return;}
  const button=$("adminLogin");button.disabled=true;button.textContent="Ingresando…";
  try{
    const credential=await signInWithEmailAndPassword(auth,email,password);uid=credential.user.uid;
    msg.textContent="Sesión iniciada correctamente.";msg.classList.add("ok");
    if(adminPageFile==="admin-movil.html"&&role==="admin"&&roomFromUrl){currentRoom=roomFromUrl;await openAdmin();}
    else{history.replaceState({},"",`./${adminPageFile}`);show("home");showAdminHome(true);}
  }catch(e){msg.textContent=e.code==="auth/invalid-credential"?"Correo o contraseña incorrectos.":(e.message||"No se pudo iniciar sesión.");msg.classList.add("warn");}
  finally{button.disabled=false;button.textContent="Ingresar como administrador";}
}
async function boot(){
  if(!configured){show("home");statusHome("Antes de jugar online, configura Firebase en firebase-config.js y publica el proyecto en un hosting HTTPS. Revisa el archivo LEEME.");return;}
  app=initializeApp(firebaseConfig);auth=getAuth(app);db=getDatabase(app);
  // La autenticación de jugadores usa otra instancia Firebase para no compartir sesión con el panel admin.
  if(!isAdminPage&&roomFromUrl){const playerApp=initializeApp(firebaseConfig,"bingo-player-auth");auth=getAuth(playerApp);db=getDatabase(playerApp);await setPersistence(auth,browserSessionPersistence);}
  onValue(ref(db,".info/connected"),snap=>updateDatabaseConnection(snap.val()===true));
  onAuthStateChanged(auth,async user=>{
    uid=user?.uid||null;
    try{
      if(isAdminPage){
        if(role==="admin"&&roomFromUrl&&adminPageFile==="admin-movil.html"){
          if(user?.email?.toLowerCase()===ADMIN_EMAIL){currentRoom=roomFromUrl;await openAdmin();}
          else {show("home");$("loginStatus").classList.remove("hidden");$("loginStatus").textContent="Inicia sesión con la cuenta de administración para abrir esta sala.";}
        }else {show("home");showAdminHome(!!user&&user.email?.toLowerCase()===ADMIN_EMAIL);if(user?.email?.toLowerCase()===ADMIN_EMAIL)history.replaceState({},"",`./${adminPageFile}`);}
      }else{
        if(role==="admin"){location.replace(`./${adminPageFile}${location.search}`);return;}
        if(roomFromUrl && role!=="admin"){
          // Esta sesión pertenece exclusivamente a la instancia de autenticación de jugadores.
          if(!user || !user.isAnonymous){if(user)await signOut(auth);await signInAnonymously(auth);return;}
          await joinAsPlayer();
        }else show("home");
      }
    }catch(e){show("home");statusHome(e.message||"No se pudo abrir la sala.");}
  });
}
$("playerNotificationsButton")?.addEventListener("click",()=>{const drawer=$("playerNotificationHistory");if(!drawer)return;const opening=drawer.classList.contains("hidden");drawer.classList.toggle("hidden",!opening);$("playerNotificationsButton").setAttribute("aria-expanded",String(opening));});
$("closePlayerNotifications")?.addEventListener("click",()=>{$("playerNotificationHistory")?.classList.add("hidden");$("playerNotificationsButton")?.setAttribute("aria-expanded","false");});
if($("adminLogin"))$("adminLogin").addEventListener("click",adminLogin);
if($("adminPassword"))$("adminPassword").addEventListener("keydown",e=>{if(e.key==="Enter")adminLogin();});
if($("adminLogout"))$("adminLogout").addEventListener("click",async()=>{stopAuto();await signOut(auth);history.replaceState({},"",location.pathname);show("home");showAdminHome(false);});
$("continueLastRoom")?.addEventListener("click",async()=>{const b=$("continueLastRoom");b.disabled=true;b.textContent="Abriendo sala…";try{await continueLastAdminRoom();}catch(e){statusHome("No se pudo abrir la última sala: "+e.message);}finally{b.disabled=false;b.textContent="↩ Continuar con la última sala";}});
if($("createRoom"))$("createRoom").addEventListener("click",async()=>{
  if(!auth.currentUser||auth.currentUser.email?.toLowerCase()!==ADMIN_EMAIL){const m=$("loginStatus");m.classList.remove("hidden");m.textContent="Primero inicia sesión en Acceso de administración.";$("adminEmail").focus();return;}
  try{await createRoom();}catch(e){statusHome(e.message);}
});
if($("manualRoomCode"))$("manualRoomCode").addEventListener("input",e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,8);});
if($("createManualRoom"))$("createManualRoom").addEventListener("click",async()=>{
  if(!auth.currentUser||auth.currentUser.email?.toLowerCase()!==ADMIN_EMAIL){const m=$("loginStatus");m.classList.remove("hidden");m.textContent="Primero inicia sesión en Acceso de administración.";$("adminEmail").focus();return;}
  const b=$("createManualRoom");b.disabled=true;b.textContent="Creando sala…";
  try{await createManualRoom();}catch(e){statusHome(e.message);}finally{b.disabled=false;b.textContent="✍️ Crear sala con este código";}
});
if($("manualRoomCode"))$("manualRoomCode").addEventListener("keydown",e=>{if(e.key==="Enter")$("createManualRoom")?.click();});
$("openQrScanner")?.addEventListener("click",startQrScanner);
$("closeQrScanner")?.addEventListener("click",stopQrScanner);
$("qrScannerModal")?.addEventListener("click",event=>{if(event.target===$("qrScannerModal"))stopQrScanner();});
window.addEventListener("pagehide",stopQrScanner);
$("joinRoom")?.addEventListener("click",async()=>{if(!configured)return;try{if(!auth.currentUser)await signInAnonymously(auth);await joinAsPlayer();}catch(e){statusHome(e.message);}});
boot();
