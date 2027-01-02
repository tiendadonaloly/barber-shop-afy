const $=id=>document.getElementById(id);
const keys=['palette','mode','text','density','contrast','sound','soundType','vibration','motion','time','date','language'];
const defaults={palette:'negro_oro',mode:'dark',text:'medium',density:'comfortable',contrast:'normal',sound:false,soundType:'pop',vibration:false,motion:true,time:'12',date:'dmy',language:'es'};
let prefs={...defaults};
let lastScreen=new URLSearchParams(location.search).has('barber')?'shop-view':'directory';
function readPrefs(){try{const saved=JSON.parse(localStorage.getItem('barber-afy-preferences')||'{}');prefs={...defaults,...saved}}catch{prefs={...defaults}}}
function applyPrefs(){
 document.body.dataset.palette=prefs.palette;
 document.body.dataset.mode=prefs.mode;
 document.body.dataset.text=prefs.text;
 document.body.dataset.density=prefs.density;
 document.body.dataset.contrast=prefs.contrast;
 document.body.dataset.motion=prefs.motion?'on':'off';
}
function savePrefs(){localStorage.setItem('barber-afy-preferences',JSON.stringify(prefs));applyPrefs()}
function fillControls(){
 const map={palette:'pref-palette',mode:'pref-mode',text:'pref-text',density:'pref-density',contrast:'pref-contrast',sound:'pref-sound',soundType:'pref-sound-type',vibration:'pref-vibration',motion:'pref-motion',time:'pref-time',date:'pref-date',language:'pref-language'};
 for(const [key,id] of Object.entries(map)){const el=$(id);if(el)el.type==='checkbox'?el.checked=!!prefs[key]:el.value=prefs[key]}
}
function setScreen(name){
 const ids=['directory','shop-view','admin-view','settings-view'];
 for(const id of ids){const el=$(id);if(el)el.hidden=id!==name}
 document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',(name==='settings-view'?b.dataset.tab==='settings':name==='admin-view'?b.dataset.tab==='owner':b.dataset.tab==='home')));
}
function toast(message){
 const el=$('owner-hint');if(!el)return;el.textContent=message;el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,4200);
}
function playTap(){
 if(!prefs.sound)return;
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const ctx=new C(),o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.setValueAtTime(prefs.soundType==='tap'?520:680,ctx.currentTime);o.frequency.exponentialRampToValueAtTime(prefs.soundType==='tap'?420:360,ctx.currentTime+.055);g.gain.setValueAtTime(.0001,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.055,ctx.currentTime+.008);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.075);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+.08);o.onended=()=>ctx.close()}catch{}
}
let deferredInstallPrompt=null;
let appWasInstalled=false;
const installButton=$('install-app-button');
const installHelp=$('install-app-help');
const isStandalone=()=>window.matchMedia?.('(display-mode: standalone)').matches||window.navigator.standalone===true;
function showInstallButton(){
 if(!installButton)return;
 installButton.hidden=isStandalone();
}
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();
 deferredInstallPrompt=event;
 showInstallButton();
});
window.addEventListener('appinstalled',()=>{
 appWasInstalled=true;
 deferredInstallPrompt=null;
 if(installButton)installButton.hidden=true;
 if(installHelp){installHelp.hidden=false;installHelp.textContent='Chrome confirmó la instalación. Busca el icono de ACA BARBER SHOP en la pantalla de inicio o en el cajón de aplicaciones.'}
});
document.addEventListener('DOMContentLoaded',()=>{
 readPrefs();applyPrefs();fillControls();
 showInstallButton();
 installButton?.addEventListener('click',async()=>{
  if(isStandalone()){installButton.hidden=true;return}
  if(deferredInstallPrompt){
   const promptEvent=deferredInstallPrompt;
   deferredInstallPrompt=null;
   try{
    await promptEvent.prompt();
    const choice=await promptEvent.userChoice;
    if(choice?.outcome==='accepted'){
     installHelp.hidden=false;
     if(!appWasInstalled)installHelp.textContent='Solicitud aceptada. Esperando la confirmación de Chrome; todavía no podemos dar la instalación por terminada.';
    }else{
     installHelp.hidden=false;
     installHelp.textContent='No se completó la instalación. Puedes intentarlo de nuevo desde este botón o desde el menú de Chrome.';
     showInstallButton();
    }
   }catch(error){
    installHelp.hidden=false;
    installHelp.textContent='Chrome no pudo completar la instalación. Comprueba que la página esté actualizada y vuelve a intentarlo.';
    showInstallButton();
   }
   return;
  }
  installHelp.hidden=false;
  const ua=navigator.userAgent||'';
  const isIOS=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(isIOS){
   installHelp.textContent='En Safari: toca Compartir y después “Añadir a pantalla de inicio”.';
  }else{
   installHelp.textContent='En Chrome: abre el menú ⋮ y elige “Instalar aplicación” o “Añadir a pantalla principal”. Si no aparece, vuelve a intentarlo cuando la página termine de cargar.';
  }
 });
 document.querySelectorAll('.nav-item').forEach(button=>button.addEventListener('click',async()=>{
  const tab=button.dataset.tab;
  if(tab==='settings'){
   for(const id of ['directory','shop-view','admin-view'])if(!$(id).hidden)lastScreen=id;
   setScreen('settings-view');return;
  }
  if(tab==='home'){
   if(!$('settings-view').hidden){setScreen(lastScreen);return}
   if(!$('admin-view').hidden){$('admin-back').click();setScreen('shop-view');return}
   setScreen($('shop-view').hidden?'directory':'shop-view');return;
  }
  if(tab==='owner'){
   if(!$('settings-view').hidden)setScreen(lastScreen);
   if(!$('admin-view').hidden)return;
   const opened=await window.afyOpenOwnerPanel?.();
   if(opened){setScreen('admin-view');return}
   toast('Para abrir el panel privado, utiliza el enlace directo de la barbería que administras. No se mostrará una lista pública de barberías.');
  }
 }));
 const map={palette:'palette',mode:'mode',text:'text',density:'density',contrast:'contrast',sound:'sound',soundType:'soundType',vibration:'vibration',motion:'motion',time:'time',date:'date',language:'language'};
 for(const [id,key] of Object.entries(map)){
  const el=$('pref-'+id);if(!el)continue;
  el.addEventListener('change',()=>{prefs[key]=el.type==='checkbox'?el.checked:el.value;savePrefs();$('settings-message').textContent='Preferencia guardada en este dispositivo.';if(key==='sound'&&prefs.sound)playTap()});
 }
 $('settings-reset')?.addEventListener('click',()=>{prefs={...defaults};savePrefs();fillControls();$('settings-message').textContent='Se restauraron los ajustes originales.'});
 $('pref-notifications')?.addEventListener('change',async e=>{
  const status=$('notification-status');
  if(!e.target.checked){status.textContent='Las notificaciones no están activadas en este dispositivo.';return}
  if(!('Notification'in window)){e.target.checked=false;status.textContent='Este navegador no admite notificaciones web.';return}
  try{const result=await Notification.requestPermission();status.textContent=result==='granted'?'Permiso concedido. El envío automático de recordatorios se conectará en la fase funcional.': 'No se concedió el permiso. Puedes activarlo desde los ajustes del navegador.';if(result!=='granted')e.target.checked=false}catch{e.target.checked=false;status.textContent='No se pudo solicitar el permiso.'}
 });
 document.addEventListener('click',e=>{if(e.target.closest('button')){playTap();if(prefs.vibration&&navigator.vibrate)navigator.vibrate(12)}});
});
