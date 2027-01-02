const SUPABASE_URL='https://tngocmiobomxsdwisvfd.supabase.co';
const SUPABASE_KEY='sb_publishable_AQCEkdZ6lIxxWnOFRC76Og_hzoTIkF5';
const PUSH_URL=SUPABASE_URL+'/functions/v1/push-subscriptions';
const $=id=>document.getElementById(id);
let cachedPublicKey=null;
const PENDING_BOOKINGS_KEY='afy-pending-push-bookings-v1';
function readPendingBookings(){try{const value=JSON.parse(localStorage.getItem(PENDING_BOOKINGS_KEY)||'[]');return Array.isArray(value)?value.filter(x=>x&&typeof x.bookingId==='string'&&typeof x.customerPhone==='string'):[]}catch{return []}}
function rememberPendingBooking(bookingId,customerPhone){if(!bookingId||!customerPhone)return;const items=readPendingBookings().filter(x=>x.bookingId!==bookingId);items.push({bookingId,customerPhone,createdAt:Date.now()});try{localStorage.setItem(PENDING_BOOKINGS_KEY,JSON.stringify(items.slice(-25)))}catch{}}
window.afyRememberBookingForPush=rememberPendingBooking;

function decodeBase64Url(value){
 const padded=value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4);
 const raw=atob(padded);const out=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
 return out;
}
async function getPublicKey(){
 if(cachedPublicKey)return cachedPublicKey;
 const response=await fetch(PUSH_URL,{headers:{'apikey':SUPABASE_KEY}});
 const data=await response.json();
 if(!response.ok||!data.publicKey)throw new Error(data.error||'No se pudo conectar con el servicio de avisos.');
 cachedPublicKey=data.publicKey;
 return cachedPublicKey;
}
async function getPushSubscription(){
 if(!('serviceWorker'in navigator)||!('PushManager'in window))throw new Error('Este navegador no admite notificaciones push. Actualiza Chrome o instala la aplicación desde un navegador compatible.');
 const registration=await navigator.serviceWorker.ready;
 let subscription=await registration.pushManager.getSubscription();
 if(!subscription){
  const publicKey=await getPublicKey();
  subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeBase64Url(publicKey)});
 }
 window.__afyPushSubscription=subscription;
 return subscription;
}
async function ensurePermission(){
 if(!('Notification'in window))throw new Error('Este navegador no admite notificaciones.');
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')throw new Error('No se concedió el permiso. Puedes activarlo desde los ajustes del navegador.');
}
async function attachCustomerBooking(bookingId,phone,subscription){
 if(!bookingId||!phone||!subscription)return {ok:false,reason:'missing_data'};
 const response=await fetch(PUSH_URL,{
  method:'POST',
  headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY},
  body:JSON.stringify({action:'customer',booking_id:bookingId,customer_phone:phone,subscription:subscription.toJSON()})
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'No se pudo vincular el recordatorio a la reserva.');
 return data;
}
window.afyAttachPushToBooking=async(bookingId,phone)=>{
 try{
  const registration=await navigator.serviceWorker.ready;
  const subscription=window.__afyPushSubscription||await registration.pushManager.getSubscription();
  if(!subscription)return {ok:false,reason:'not_subscribed'};
  const result=await attachCustomerBooking(bookingId,phone,subscription);
  return {ok:!!result.ok};
 }catch(error){console.warn('No se pudo vincular el aviso al turno.',error);return {ok:false,reason:'error'};}
};
window.afyEnablePush=async()=>{
 await ensurePermission();
 const subscription=await getPushSubscription();
 const last=window.__afyLastBookingForPush;
 if(last?.bookingId&&last?.customerPhone)rememberPendingBooking(last.bookingId,last.customerPhone);
 const pending=readPendingBookings();
 let linkedCount=0,failedCount=0;
 for(const booking of pending){
  try{const result=await attachCustomerBooking(booking.bookingId,booking.customerPhone,subscription);if(result?.ok)linkedCount++;else failedCount++;}
  catch(error){failedCount++;console.warn('No se pudo vincular un recordatorio pendiente.',error);}
 }
 let message='Avisos activados en este dispositivo. Las próximas reservas se vincularán automáticamente.';
 if(pending.length&&linkedCount)message=`Avisos activados y vinculados a ${linkedCount===1?'tu turno':linkedCount+' turnos'} confirmado(s).`;
 else if(pending.length&&failedCount)message='Avisos activados, pero no se pudo verificar una reserva pendiente. Comprueba el teléfono utilizado al reservar.';
 return {message,linkedCount,failedCount};
};
window.afyDisablePush=async()=>{
 if(!('serviceWorker'in navigator))return;
 const registration=await navigator.serviceWorker.ready;
 const subscription=await registration.pushManager.getSubscription();
 if(subscription)await subscription.unsubscribe();
 window.__afyPushSubscription=null;
};
window.afyRegisterOwnerPush=async()=>{
 const context=window.__afyPushContext;
 if(!context?.barbershopId||!context?.accessToken)throw new Error('Vuelve a iniciar sesión en el panel privado para activar los avisos.');
 await ensurePermission();
 const subscription=await getPushSubscription();
 const response=await fetch(PUSH_URL,{
  method:'POST',
  headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':'Bearer '+context.accessToken},
  body:JSON.stringify({action:'owner',barbershop_id:context.barbershopId,subscription:subscription.toJSON()})
 });
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'No se pudieron activar los avisos del barbero.');
 return data;
};

async function initPushControls(){
 const checkbox=$('pref-notifications');
 if(checkbox&&'Notification'in window&&Notification.permission==='granted'&&'serviceWorker'in navigator){
  try{const registration=await navigator.serviceWorker.ready;const subscription=await registration.pushManager.getSubscription();checkbox.checked=!!subscription;if(subscription)window.__afyPushSubscription=subscription}catch{}
 }
 const ownerButton=$('owner-push-enable');
 ownerButton?.addEventListener('click',async()=>{
  const status=$('owner-push-status');ownerButton.disabled=true;ownerButton.textContent='Activando…';
  try{const result=await window.afyRegisterOwnerPush();status.textContent=result.message||'Avisos del barbero activados en este dispositivo.';if(checkbox)checkbox.checked=true}
  catch(error){status.textContent=error?.message||'No se pudieron activar los avisos.'}
  finally{ownerButton.disabled=false;ownerButton.textContent='Activar avisos para el barbero'}
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initPushControls,{once:true});else initPushControls();
