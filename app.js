import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm';

const SUPABASE_URL='https://tngocmiobomxsdwisvfd.supabase.co';
const SUPABASE_KEY='sb_publishable_AQCEkdZ6lIxxWnOFRC76Og_hzoTIkF5';
const TURNSTILE_SITE_KEY='0x4AAAAAAHMth-2tSAPvfFVP';
const supabase=createClient(SUPABASE_URL,SUPABASE_KEY);
const $=id=>document.getElementById(id);
let shops=[],shop=null,chosenDay=null,chosenSlot=null,slots=[],turnstileToken='',turnstileWidget=null,turnstileTimer=null;

const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=t=>String(t??'').slice(0,5);
const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dateLabel=d=>new Intl.DateTimeFormat('es',{weekday:'short',day:'numeric',month:'short'}).format(new Date(d+'T12:00:00'));
function show(section){$('directory').hidden=section!=='directory';$('shop-view').hidden=section!=='shop';$('admin-view').hidden=section!=='admin'}
function setMessage(id,text){$(id).textContent=text}
async function loadShops(){
 const list=$('shop-list');list.innerHTML='<p class="muted">Cargando barberías…</p>';
 const {data,error}=await supabase.from('barbershops').select('id,shop_name,slug,barbershop_profiles(display_name,description,address,contact_phone)').order('created_at');
 if(error){list.innerHTML='<p class="message">No se pudieron cargar las barberías. Revisa la conexión e inténtalo de nuevo.</p>';return}
 shops=data||[];$('shop-count').textContent=shops.length+' registradas';
 list.innerHTML=shops.length?shops.map(s=>{const p=Array.isArray(s.barbershop_profiles)?s.barbershop_profiles[0]:s.barbershop_profiles;return '<article class="shop-card"><span class="pill">BARBER SHOP · AFY</span><h3>'+escapeHTML(p?.display_name||s.shop_name)+'</h3><p>'+escapeHTML(p?.description||'Consulta los horarios y reserva tu turno.')+'</p><p>'+escapeHTML(p?.address||'')+'</p><button class="btn" data-shop="'+escapeHTML(s.slug)+'">Ver horarios</button></article>'}).join(''):'<p class="muted">Todavía no hay barberías publicadas.</p>';
 list.querySelectorAll('[data-shop]').forEach(b=>b.addEventListener('click',()=>openShop(b.dataset.shop)));
}
async function openShop(slug){
 shop=shops.find(s=>s.slug===slug);if(!shop){await loadShops();shop=shops.find(s=>s.slug===slug)}if(!shop)return;
 const p=Array.isArray(shop.barbershop_profiles)?shop.barbershop_profiles[0]:shop.barbershop_profiles;
 $('shop-name').textContent=p?.display_name||shop.shop_name;$('shop-info').textContent=[p?.description,p?.address,p?.contact_phone].filter(Boolean).join(' · ')||'Elige el día y el horario que prefieras.';
 chosenSlot=null;$('booking').hidden=true;show('shop');renderDates();await loadSlots();history.replaceState({},'',location.pathname+'?barber='+encodeURIComponent(slug));
}
function renderDates(){
 const today=new Date();const dates=Array.from({length:14},(_,i)=>{const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()+i);return localDate(d)});
 if(!chosenDay||!dates.includes(chosenDay))chosenDay=dates[0];
 $('dates').innerHTML=dates.map(d=>'<button class="date-btn '+(d===chosenDay?'active':'')+'" data-day="'+d+'"><small>'+escapeHTML(new Intl.DateTimeFormat('es',{weekday:'short'}).format(new Date(d+'T12:00:00')) )+'</small><strong>'+d.slice(8,10)+'</strong><small>'+escapeHTML(new Intl.DateTimeFormat('es',{month:'short'}).format(new Date(d+'T12:00:00')) )+'</small></button>').join('');
 $('dates').querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',async()=>{chosenDay=b.dataset.day;chosenSlot=null;$('booking').hidden=true;renderDates();await loadSlots()}));
}
async function loadSlots(){
 $('date-label').textContent=dateLabel(chosenDay);$('slots').innerHTML='<p class="muted">Consultando horarios…</p>';
 const {data,error}=await supabase.from('booking_slots').select('id,slot_date,start_time,end_time,status').eq('barbershop_id',shop.id).eq('slot_date',chosenDay).order('start_time');
 if(error){$('slots').textContent='No se pudieron consultar los horarios.';return}
 slots=data||[];$('slots').innerHTML=slots.length?slots.map(s=>'<button class="slot" data-slot="'+s.id+'" '+(s.status!=='available'?'disabled':'')+'>'+time(s.start_time)+(s.end_time?' – '+time(s.end_time):'')+'<br><small>'+(s.status==='available'?'Disponible':s.status==='booked'?'Ocupado':'No disponible')+'</small></button>').join(''):'<p class="muted">No hay horarios publicados para este día.</p>';
 $('slots').querySelectorAll('[data-slot]').forEach(b=>b.addEventListener('click',()=>selectSlot(b.dataset.slot)));
}
function selectSlot(id){
 if(turnstileTimer)clearInterval(turnstileTimer);chosenSlot=slots.find(s=>s.id===id);$('selected-time').textContent='Horario: '+time(chosenSlot.start_time);$('booking').hidden=false;$('booking-message').textContent='';$('confirm').disabled=true;turnstileToken='';$('turnstile').innerHTML='';turnstileWidget=null;renderTurnstile();
}
function renderTurnstile(){
 if(turnstileTimer)clearInterval(turnstileTimer);let count=0;turnstileTimer=setInterval(()=>{if(window.turnstile&&chosenSlot){clearInterval(turnstileTimer);turnstileTimer=null;turnstileWidget=window.turnstile.render($('turnstile'),{sitekey:TURNSTILE_SITE_KEY,callback:token=>{turnstileToken=token;$('confirm').disabled=false},'expired-callback':()=>{turnstileToken='';$('confirm').disabled=true},'error-callback':()=>{turnstileToken='';$('confirm').disabled=true;setMessage('booking-message','No se pudo cargar la verificación de seguridad.')}})}else if(++count>40){clearInterval(turnstileTimer);turnstileTimer=null;setMessage('booking-message','No se pudo cargar la verificación. Comprueba la conexión VPN y vuelve a seleccionar el horario.')}},250);
}
$('confirm').addEventListener('click',async()=>{
 const name=$('customer-name').value.trim(),phone=$('customer-phone').value.trim();
 if(!chosenSlot||name.length<2||phone.length<5||!turnstileToken){setMessage('booking-message','Completa tus datos y la verificación de seguridad.');return}
 $('confirm').disabled=true;$('confirm').textContent='Enviando…';
 try{
  const response=await fetch(SUPABASE_URL+'/functions/v1/secure-booking',{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':'Bearer '+SUPABASE_KEY},body:JSON.stringify({slot_id:chosenSlot.id,customer_name:name,customer_phone:phone,turnstile_token:turnstileToken})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'No se pudo completar la reserva.');
  setMessage('booking-message','¡Turno reservado correctamente!');$('customer-name').value='';$('customer-phone').value='';chosenSlot=null;
  setTimeout(()=>{$('booking').hidden=true;loadSlots()},1800);
 }catch(error){setMessage('booking-message',error.message);$('confirm').disabled=false}
 finally{$('confirm').textContent='Confirmar turno'}
});
$('back').addEventListener('click',()=>{show('directory');history.replaceState({},'',location.pathname)});
$('admin-open').addEventListener('click',()=>{show('admin');$('login').hidden=false;$('admin-panel').hidden=true});
$('admin-back').addEventListener('click',()=>show('shop'));
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();const {data,error}=await supabase.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
 if(error){setMessage('login-message','No se pudo iniciar sesión. Comprueba tus datos.');return}
 const {data:member,error:memberError}=await supabase.from('barbershop_members').select('member_role').eq('barbershop_id',shop.id).eq('user_id',data.user.id).maybeSingle();
 if(memberError||!member||member.member_role!=='owner'){await supabase.auth.signOut();setMessage('login-message','Esta cuenta no es propietaria de esta barbería.');return}
 $('login').hidden=true;$('admin-panel').hidden=false;await loadAdminSlots();
});
async function loadAdminSlots(){
 const {data,error}=await supabase.from('booking_slots').select('id,slot_date,start_time,status').eq('barbershop_id',shop.id).gte('slot_date',localDate(new Date())).order('slot_date').order('start_time');
 if(error){$('admin-slots').textContent='No se pudo cargar la agenda.';return}
 $('admin-slots').innerHTML=data?.length?data.map(s=>'<div class="admin-row"><span>'+dateLabel(s.slot_date)+' · '+time(s.start_time)+' · '+escapeHTML(s.status)+'</span><span>'+(s.status==='available'?'<button class="btn ghost" data-status="blocked" data-id="'+s.id+'">Bloquear</button>':'')+(s.status==='blocked'?'<button class="btn ghost" data-status="available" data-id="'+s.id+'">Habilitar</button>':'')+'</span></div>').join(''):'<p class="muted">No hay horarios futuros.</p>';
 $('admin-slots').querySelectorAll('[data-status]').forEach(b=>b.addEventListener('click',async()=>{const {error}=await supabase.from('booking_slots').update({status:b.dataset.status}).eq('id',b.dataset.id);if(error)alert('No se pudo actualizar el horario.');await loadAdminSlots()}));
}
$('slot-date').min=localDate(new Date());
$('slot-form').addEventListener('submit',async e=>{e.preventDefault();const {error}=await supabase.from('booking_slots').insert({barbershop_id:shop.id,slot_date:$('slot-date').value,start_time:$('slot-time').value,status:'available'});if(error){setMessage('slot-message','No se pudo agregar el horario. Comprueba que no exista ya.');return}setMessage('slot-message','Horario agregado.');await loadAdminSlots()});
$('logout').addEventListener('click',async()=>{await supabase.auth.signOut();$('admin-panel').hidden=true;$('login').hidden=false});
await loadShops();
const initialSlug=new URLSearchParams(location.search).get('barber');if(initialSlug)await openShop(initialSlug);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
