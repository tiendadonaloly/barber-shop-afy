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
const profileOf=s=>Array.isArray(s?.barbershop_profiles)?s.barbershop_profiles[0]:s?.barbershop_profiles;
const safeImageUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:''}catch{return ''}};
const paletteValues=['clasica','madera_oro','blanco_premium','negro_oro','cobre_cafe','tradicional'];
function applyPalette(value){let personal=null;try{personal=JSON.parse(localStorage.getItem('barber-afy-preferences')||'null')?.palette}catch{}document.body.dataset.palette=paletteValues.includes(personal)?personal:(paletteValues.includes(value)?value:'clasica')}
function show(section){$('directory').hidden=section!=='directory';$('shop-view').hidden=section!=='shop';$('admin-view').hidden=section!=='admin';const settings=$('settings-view');if(settings)settings.hidden=section!=='settings'}
function setMessage(id,text){$(id).textContent=text}
async function loadShops(){
 const list=$('shop-list');list.innerHTML='<p class="muted">Cargando barberías…</p>';
 const {data,error}=await supabase.from('barbershops').select('id,shop_name,slug,barbershop_profiles(display_name,description,address,contact_phone)').order('created_at');
 if(error){list.innerHTML='<p class="message">No se pudieron cargar las barberías. Revisa la conexión e inténtalo de nuevo.</p>';return}
 shops=data||[];$('shop-count').textContent=shops.length+' registradas';
 list.innerHTML=shops.length?shops.map(s=>{const p=profileOf(s);const logo=safeImageUrl(p?.business_logo_url);return '<article class="shop-card">'+(logo?'<img class="shop-logo" src="'+escapeHTML(logo)+'" alt="Logotipo de '+escapeHTML(p?.display_name||s.shop_name)+'" loading="lazy">':'')+'<span class="pill">BARBER SHOP · AFY</span><h3>'+escapeHTML(p?.display_name||s.shop_name)+'</h3><p>'+escapeHTML(p?.description||'Consulta los horarios y reserva tu turno.')+'</p><p>'+escapeHTML(p?.address||'')+'</p><button class="btn" data-shop="'+escapeHTML(s.slug)+'">Ver horarios</button></article>'}).join(''):'<p class="muted">Todavía no hay barberías publicadas.</p>';
 list.querySelectorAll('[data-shop]').forEach(b=>b.addEventListener('click',()=>openShop(b.dataset.shop)));
}
async function openShop(slug){
 shop=shops.find(s=>s.slug===slug);if(!shop){await loadShops();shop=shops.find(s=>s.slug===slug)}if(!shop)return;
 const p=profileOf(shop);const logo=safeImageUrl(p?.business_logo_url);const cover=safeImageUrl(p?.cover_url);
 $('shop-logo').hidden=!logo;if(logo)$('shop-logo').src=logo;$('shop-cover').hidden=!cover;if(cover)$('shop-cover').src=cover;applyPalette(p?.theme_palette);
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
 if(turnstileTimer)clearInterval(turnstileTimer);let count=0;turnstileTimer=setInterval(()=>{if(window.turnstile&&chosenSlot){clearInterval(turnstileTimer);turnstileTimer=null;turnstileWidget=window.turnstile.render($('turnstile'),{sitekey:TURNSTILE_SITE_KEY,action:'booking',callback:token=>{turnstileToken=token;$('confirm').disabled=false},'expired-callback':()=>{turnstileToken='';$('confirm').disabled=true},'error-callback':()=>{turnstileToken='';$('confirm').disabled=true;setMessage('booking-message','No se pudo cargar la verificación de seguridad.')}})}else if(++count>40){clearInterval(turnstileTimer);turnstileTimer=null;setMessage('booking-message','No se pudo cargar la verificación. Comprueba la conexión VPN y vuelve a seleccionar el horario.')}},250);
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
 }catch(error){setMessage('booking-message',error.message);turnstileToken='';$('confirm').disabled=true;if(window.turnstile&&turnstileWidget!==null)window.turnstile.reset(turnstileWidget)}
 finally{$('confirm').textContent='Confirmar turno'}
});
$('back').addEventListener('click',()=>{if(turnstileTimer)clearInterval(turnstileTimer);turnstileTimer=null;chosenSlot=null;turnstileToken='';if(window.turnstile&&turnstileWidget!==null)window.turnstile.remove(turnstileWidget);turnstileWidget=null;show('directory');applyPalette('clasica');history.replaceState({},'',location.pathname)});
$('admin-open').addEventListener('click',()=>{show('admin');$('login').hidden=false;$('admin-panel').hidden=true});
$('admin-back').addEventListener('click',()=>show('shop'));
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();const {data,error}=await supabase.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
 if(error){setMessage('login-message','No se pudo iniciar sesión. Comprueba tus datos.');return}
 const {data:member,error:memberError}=await supabase.from('barbershop_members').select('member_role').eq('barbershop_id',shop.id).eq('user_id',data.user.id).maybeSingle();
 if(memberError||!member||member.member_role!=='owner'){await supabase.auth.signOut();setMessage('login-message','Esta cuenta no es propietaria de esta barbería.');return}
 $('login').hidden=true;$('admin-panel').hidden=false;loadShopProfile();await loadAdminSlots();
});
function loadShopProfile(){
 const p=profileOf(shop)||{};
 $('profile-name').value=p.display_name||shop.shop_name||'';
 $('profile-description').value=p.description||'';
 $('profile-address').value=p.address||'';
 $('profile-phone').value=p.contact_phone||'';
 $('profile-logo').value=p.business_logo_url||'';
 $('profile-cover').value=p.cover_url||'';
 $('profile-palette').value=paletteValues.includes(p.theme_palette)?p.theme_palette:'clasica';
}
$('profile-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const display_name=$('profile-name').value.trim(),description=$('profile-description').value.trim(),address=$('profile-address').value.trim(),contact_phone=$('profile-phone').value.trim(),business_logo_url=$('profile-logo').value.trim()||null,cover_url=$('profile-cover').value.trim()||null,theme_palette=$('profile-palette').value;
 if(display_name.length<2||display_name.length>100){setMessage('profile-message','El nombre debe tener entre 2 y 100 caracteres.');return}
 if((business_logo_url&&!safeImageUrl(business_logo_url))||(cover_url&&!safeImageUrl(cover_url))){setMessage('profile-message','Los enlaces de imágenes deben comenzar con https://');return}
 const {error}=await supabase.from('barbershop_profiles').update({display_name,description,address,contact_phone,business_logo_url,cover_url,theme_palette,updated_at:new Date().toISOString()}).eq('barbershop_id',shop.id);
 if(error){setMessage('profile-message','No se pudieron guardar los datos. Comprueba los permisos.');return}
 const shopId=shop.id;await loadShops();shop=shops.find(s=>s.id===shopId)||shop;
 const p=profileOf(shop)||{};const logo=safeImageUrl(p.business_logo_url),cover=safeImageUrl(p.cover_url);
 $('shop-logo').hidden=!logo;if(logo)$('shop-logo').src=logo;$('shop-cover').hidden=!cover;if(cover)$('shop-cover').src=cover;
 $('shop-name').textContent=p.display_name||shop.shop_name;$('shop-info').textContent=[p.description,p.address,p.contact_phone].filter(Boolean).join(' · ')||'Elige el día y el horario que prefieras.';
 applyPalette(theme_palette);setMessage('profile-message','Datos de la barbería guardados correctamente.');
});
async function loadAdminSlots(){
 const {data,error}=await supabase.from('booking_slots').select('id,slot_date,start_time,status,bookings(id,customer_name,customer_phone,status)').eq('barbershop_id',shop.id).gte('slot_date',localDate(new Date())).order('slot_date').order('start_time');
 if(error){$('admin-slots').textContent='No se pudo cargar la agenda.';return}
 $('admin-slots').innerHTML=data?.length?data.map(s=>{const booking=Array.isArray(s.bookings)?s.bookings.find(b=>b.status==='confirmed'):null;const detail=booking?'<small class="booking-detail">Reserva: '+escapeHTML(booking.customer_name)+' · '+escapeHTML(booking.customer_phone)+'</small>':'';return '<div class="admin-row"><span>'+dateLabel(s.slot_date)+' · '+time(s.start_time)+' · '+escapeHTML(s.status)+detail+'</span><span>'+(booking?'<button class="btn ghost" data-cancel="'+booking.id+'">Cancelar reserva</button>':'')+(s.status==='available'?'<button class="btn ghost" data-status="blocked" data-id="'+s.id+'">Bloquear</button><button class="btn ghost" data-delete="'+s.id+'">Eliminar</button>':'')+(s.status==='blocked'?'<button class="btn ghost" data-status="available" data-id="'+s.id+'">Habilitar</button><button class="btn ghost" data-delete="'+s.id+'">Eliminar</button>':'')+'</span></div>'}).join(''):'<p class="muted">No hay horarios futuros.</p>';
 $('admin-slots').querySelectorAll('[data-status]').forEach(b=>b.addEventListener('click',async()=>{const {error}=await supabase.from('booking_slots').update({status:b.dataset.status}).eq('id',b.dataset.id);if(error)alert('No se pudo actualizar el horario.');await loadAdminSlots()}));
 $('admin-slots').querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('¿Eliminar este horario?'))return;const {error}=await supabase.from('booking_slots').delete().eq('id',b.dataset.delete);if(error)alert('No se pudo eliminar el horario.');await loadAdminSlots()}));
 $('admin-slots').querySelectorAll('[data-cancel]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('¿Cancelar esta reserva y liberar el horario?'))return;b.disabled=true;const {error}=await supabase.rpc('cancel_booking',{p_booking_id:b.dataset.cancel});if(error){alert('No se pudo cancelar la reserva. Comprueba que tu cuenta tenga permisos de propietaria.');b.disabled=false;return}await loadAdminSlots();await loadSlots()}));
}
$('slot-date').min=localDate(new Date());
$('slot-form').addEventListener('submit',async e=>{e.preventDefault();const slotDate=$('slot-date').value,slotTime=$('slot-time').value;const {data:existing,error:checkError}=await supabase.from('booking_slots').select('id').eq('barbershop_id',shop.id).eq('slot_date',slotDate).eq('start_time',slotTime).maybeSingle();if(checkError){setMessage('slot-message','No se pudo comprobar si el horario ya existe.');return}if(existing){setMessage('slot-message','Ya existe un horario a esa hora.');return}const {error}=await supabase.from('booking_slots').insert({barbershop_id:shop.id,slot_date:slotDate,start_time:slotTime,status:'available'});if(error){setMessage('slot-message','No se pudo agregar el horario. Comprueba los datos.');return}setMessage('slot-message','Horario agregado.');await loadAdminSlots()});
$('logout').addEventListener('click',async()=>{await supabase.auth.signOut();$('admin-panel').hidden=true;$('login').hidden=false});
await loadShops();
const initialSlug=new URLSearchParams(location.search).get('barber');if(initialSlug)await openShop(initialSlug);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
