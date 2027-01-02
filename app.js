import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm';

const SUPABASE_URL='https://tngocmiobomxsdwisvfd.supabase.co';
const SUPABASE_KEY='sb_publishable_AQCEkdZ6lIxxWnOFRC76Og_hzoTIkF5';
const TURNSTILE_SITE_KEY='0x4AAAAAAHMth-2tSAPvfFVP';
const supabase=createClient(SUPABASE_URL,SUPABASE_KEY);
const $=id=>document.getElementById(id);
let shop=null,chosenDay=null,chosenSlot=null,slots=[],turnstileToken='',turnstileWidget=null,turnstileTimer=null,services=[],selectedServiceIds=new Set(),serviceAreas=[],selectedServiceAreaId='',serviceMode='salon';

const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=t=>{const value=String(t??'').slice(0,5);const match=value.match(/^(\d{1,2}):(\d{2})$/);if(!match)return value;const hour=Number(match[1]),minute=Number(match[2]);if(hour>23||minute>59)return value;const date=new Date(2000,0,1,hour,minute);return new Intl.DateTimeFormat('es',{hour:'numeric',minute:'2-digit',hour12:document.body.dataset.time!=='24'}).format(date).replace(/\s+/g,' ').replace(/a\. ?m\./i,'a. m.').replace(/p\. ?m\./i,'p. m.');};
const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dateLabel=d=>{const date=new Date(d+'T12:00:00');return document.body.dataset.date==='mdy'?new Intl.DateTimeFormat('es',{weekday:'short',month:'numeric',day:'numeric',year:'numeric'}).format(date):new Intl.DateTimeFormat('es',{weekday:'short',day:'numeric',month:'numeric',year:'numeric'}).format(date)};
const profileOf=s=>Array.isArray(s?.barbershop_profiles)?s.barbershop_profiles[0]:s?.barbershop_profiles;
function updateShopWhatsApp(){
 const profile=profileOf(shop)||{};
 const phone=String(profile.contact_phone||'').replace(/\D/g,'')||(shop?.slug==='barberia-principal'?'5355977605':'');
 const link=$('service-area-whatsapp');
 if(!link)return;
 if(phone){link.href='https://wa.me/'+phone+'?text='+encodeURIComponent('Hola, quisiera consultar disponibilidad y tarifa para un pelado a domicilio en una localidad que no aparece en la lista.');}
 else link.removeAttribute('href');
}
const safeImageUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:''}catch{return ''}};
const paletteValues=['clasica','madera_oro','blanco_premium','negro_oro','cobre_cafe','tradicional'];
function applyPalette(value){let personal=null;try{personal=JSON.parse(localStorage.getItem('barber-afy-preferences')||'null')?.palette}catch{}document.body.dataset.palette=paletteValues.includes(personal)?personal:(paletteValues.includes(value)?value:'clasica')}
function show(section){$('directory').hidden=section!=='directory';$('shop-view').hidden=section!=='shop';$('admin-view').hidden=section!=='admin';const settings=$('settings-view');if(settings)settings.hidden=section!=='settings'}
function setMessage(id,text){$(id).textContent=text}
async function loadShopBySlug(slug){
 const cleanSlug=String(slug||'').trim();
 if(!cleanSlug)return null;
 const {data,error}=await supabase
  .from('barbershops')
  .select('id,shop_name,slug,barbershop_profiles(display_name,description,address,contact_phone,business_logo_url,cover_url,theme_palette)')
  .eq('slug',cleanSlug)
  .maybeSingle();
 if(error){setMessage('directory-message','No se pudo cargar esta barbería. Comprueba la conexión e inténtalo de nuevo.');return null}
 if(!data){setMessage('directory-message','Este enlace de barbería no existe o ya no está disponible.');return null}
 shop=data;
 try{localStorage.setItem('afy-last-barber-slug',cleanSlug)}catch{}
 return shop;
}
async function openShop(slug){
 const loaded=await loadShopBySlug(slug);
 if(!loaded){show('directory');return}
 const p=profileOf(shop);updateShopWhatsApp();const logo=safeImageUrl(p?.business_logo_url);const cover=safeImageUrl(p?.cover_url);
 $('shop-logo').hidden=!logo;if(logo)$('shop-logo').src=logo;$('shop-cover').hidden=!cover;if(cover)$('shop-cover').src=cover;applyPalette(p?.theme_palette);
 $('shop-name').textContent=p?.display_name||shop.shop_name;$('shop-info').textContent=[p?.description,p?.address,p?.contact_phone].filter(Boolean).join(' · ')||'Elige el día y el horario que prefieras.';
 chosenSlot=null;chosenDay=localDate(new Date());selectedServiceIds.clear();selectedServiceAreaId='';serviceMode='salon';document.querySelectorAll('[name="service-mode"]').forEach(el=>el.checked=el.value==='salon');$('booking').hidden=true;show('shop');renderDates();updateServiceModeUI();await Promise.all([loadSlots(),loadServices(),loadServiceAreas()]);
 const current=new URL(location.href);current.searchParams.set('barber',shop.slug);history.replaceState({},'',current.pathname+current.search);
}
function renderDates(){
 const today=localDate(new Date());
 if(!chosenDay)chosenDay=today;
 const selected=new Date(chosenDay+'T12:00:00');
 const label=document.body.dataset.date==='mdy'?new Intl.DateTimeFormat('es',{weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(selected):new Intl.DateTimeFormat('es',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(selected);
 $('dates').innerHTML='<button class="date-step" id="day-prev" type="button" aria-label="Día anterior" '+(chosenDay<=today?'disabled':'')+'>‹</button><div class="date-current"><small>DÍA SELECCIONADO</small><strong>'+escapeHTML(label)+'</strong></div><button class="date-step" id="day-next" type="button" aria-label="Día siguiente">›</button>';
 const changeDay=async(delta)=>{
  const next=new Date(chosenDay+'T12:00:00');next.setDate(next.getDate()+delta);
  const nextDay=localDate(next);if(nextDay<today)return;
  chosenDay=nextDay;chosenSlot=null;$('booking').hidden=true;renderDates();await loadSlots();
 };
 $('day-prev').addEventListener('click',()=>changeDay(-1));
 $('day-next').addEventListener('click',()=>changeDay(1));
}
async function loadSlots(){
 $('date-label').textContent=dateLabel(chosenDay);$('slots').innerHTML='<p class="agenda-empty">Consultando horarios…</p>';
 const {data,error}=await supabase.from('booking_slots').select('id,slot_date,start_time,status').eq('barbershop_id',shop.id).eq('slot_date',chosenDay).order('start_time');
 if(error){$('slots').innerHTML='<p class="agenda-empty">No se pudieron consultar los horarios. Comprueba la conexión e inténtalo de nuevo.</p>';return}
 slots=data||[];
 $('slots').innerHTML=slots.length?slots.map(s=>'<button class="slot '+(s.status==='booked'?'slot-booked':s.status==='blocked'?'slot-blocked':'slot-available')+'" data-slot="'+s.id+'" '+(s.status!=='available'?'disabled':'')+'><span class="slot-time">'+time(s.start_time)+'</span>'+'<span class="slot-status '+(s.status==='booked'?'slot-status-booked':s.status==='blocked'?'slot-status-blocked':'slot-status-available')+'">'+(s.status==='available'?'Disponible':s.status==='booked'?'Ocupado':'No disponible')+'</span></button>').join(''):'<p class="agenda-empty">No hay turnos publicados para este día.</p>';
 $('slots').querySelectorAll('[data-slot]').forEach(b=>b.addEventListener('click',()=>selectSlot(b.dataset.slot)));
}
function selectSlot(id){
 if(!selectedServiceIds.size){setMessage('services-hint','Primero selecciona al menos un servicio para continuar.');$('customer-services').scrollIntoView({behavior:'smooth',block:'center'});return}if(serviceMode==='home'&&!selectedServiceAreaId){setMessage('services-hint','Selecciona una localidad disponible o consulta por WhatsApp.');$('service-area-picker').scrollIntoView({behavior:'smooth',block:'center'});return}
 if(turnstileTimer)clearInterval(turnstileTimer);chosenSlot=slots.find(s=>s.id===id);$('selected-time').textContent='Horario: '+time(chosenSlot.start_time);renderBookingServiceSummary();$('booking').hidden=false;$('booking-message').textContent='';$('confirm').disabled=true;turnstileToken='';$('turnstile').innerHTML='';turnstileWidget=null;renderTurnstile();
}
function loadTurnstileScript(){
 if(window.turnstile||window.__afyTurnstileScriptLoading)return;
 window.__afyTurnstileScriptLoading=true;
 const script=document.createElement('script');
 script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
 script.async=true;script.defer=true;
 script.onload=()=>{window.__afyTurnstileScriptLoading=false};
 script.onerror=()=>{window.__afyTurnstileScriptLoading=false;setMessage('booking-message','No se pudo conectar con la verificación de seguridad. Comprueba la conexión e inténtalo de nuevo.')};
 document.head.appendChild(script);
}
function renderTurnstile(){
 loadTurnstileScript();
 if(turnstileTimer)clearInterval(turnstileTimer);let count=0;turnstileTimer=setInterval(()=>{if(window.turnstile&&chosenSlot){clearInterval(turnstileTimer);turnstileTimer=null;turnstileWidget=window.turnstile.render($('turnstile'),{sitekey:TURNSTILE_SITE_KEY,action:'booking',callback:token=>{turnstileToken=token;$('confirm').disabled=false},'expired-callback':()=>{turnstileToken='';$('confirm').disabled=true},'error-callback':()=>{turnstileToken='';$('confirm').disabled=true;setMessage('booking-message','No se pudo cargar la verificación de seguridad.')}})}else if(++count>60){clearInterval(turnstileTimer);turnstileTimer=null;setMessage('booking-message','No se pudo cargar la verificación. Comprueba la conexión y vuelve a seleccionar el horario.')}},250);
}
$('confirm').addEventListener('click',async()=>{
 const name=$('customer-name').value.trim(),phone=$('customer-phone').value.trim();
 const homeStreet=$('home-street-address')?.value.trim()||'',homeBetween=$('home-between-streets')?.value.trim()||'',homeDetails=$('home-address-details')?.value.trim()||'';
 if(serviceMode==='home'&&homeStreet.length<4){setMessage('booking-message','Para el servicio a domicilio, escribe la calle y el número exactos.');$('home-street-address')?.focus();return}
 if(!chosenSlot||name.length<2||phone.length<5||!turnstileToken){setMessage('booking-message','Completa tus datos y la verificación de seguridad.');return}
 $('confirm').disabled=true;$('confirm').textContent='Enviando…';
 try{
  const response=await fetch(SUPABASE_URL+'/functions/v1/secure-booking',{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_KEY,'Authorization':'Bearer '+SUPABASE_KEY},body:JSON.stringify({slot_id:chosenSlot.id,customer_name:name,customer_phone:phone,service_ids:[...selectedServiceIds],service_area_id:serviceMode==='home'?selectedServiceAreaId:null,home_street_address:serviceMode==='home'?homeStreet:null,home_between_streets:serviceMode==='home'?homeBetween:null,home_address_details:serviceMode==='home'?homeDetails:null,turnstile_token:turnstileToken})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'No se pudo completar la reserva.');
  window.__afyLastBookingForPush={bookingId:result.booking_id,customerPhone:phone};
  window.afyRememberBookingForPush?.(result.booking_id,phone);
  setMessage('booking-message','¡Turno reservado correctamente! Preparando el recordatorio de este dispositivo…');
  if(window.afyEnablePush){
   try{const pushResult=await window.afyEnablePush();setMessage('booking-message','¡Turno reservado correctamente! '+(pushResult?.message||'Avisos configurados.'));}
   catch(pushError){setMessage('booking-message','¡Turno reservado correctamente! Para recibir el recordatorio, activa las notificaciones en Configuración.');console.warn('No se pudo activar el recordatorio automáticamente.',pushError);}
  }$('customer-name').value='';$('customer-phone').value='';if($('home-street-address'))$('home-street-address').value='';if($('home-between-streets'))$('home-between-streets').value='';if($('home-address-details'))$('home-address-details').value='';chosenSlot=null;selectedServiceIds.clear();selectedServiceAreaId='';serviceMode='salon';document.querySelectorAll('[name="service-mode"]').forEach(el=>el.checked=el.value==='salon');updateServiceModeUI();renderCustomerServices();
  setTimeout(()=>{$('booking').hidden=true;loadSlots()},3500);
 }catch(error){setMessage('booking-message',error.message);turnstileToken='';$('confirm').disabled=true;if(window.turnstile&&turnstileWidget!==null)window.turnstile.reset(turnstileWidget)}
 finally{$('confirm').textContent='Confirmar turno'}
});
$('admin-open').addEventListener('click',()=>{show('admin');$('login').hidden=false;$('admin-panel').hidden=true});
$('admin-back').addEventListener('click',()=>show('shop'));
$('login-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const button=$('login-form').querySelector('button[type="submit"],button:not([type])');
 button.disabled=true;button.textContent='Verificando…';setMessage('login-message','Conectando con el acceso seguro…');
 try{
  if(!shop?.id)throw new Error('No se ha identificado la barbería. Abre el enlace exclusivo de tu barbería y vuelve a intentarlo.');
  const {data,error}=await supabase.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});
  if(error)throw new Error(error.message||'No se pudo iniciar sesión.');
  const {data:member,error:memberError}=await supabase.from('barbershop_members').select('member_role').eq('barbershop_id',shop.id).eq('user_id',data.user.id).maybeSingle();
  if(memberError)throw new Error('La cuenta inició sesión, pero no se pudo comprobar el permiso de propietario: '+memberError.message);
  if(!member||member.member_role!=='owner'){await supabase.auth.signOut();throw new Error('El correo inició sesión, pero no está registrado como propietario de esta barbería.');}
  $('login').hidden=true;$('admin-panel').hidden=false;const {data:ownerSession}=await supabase.auth.getSession();window.__afyPushContext={barbershopId:shop.id,accessToken:ownerSession.session?.access_token||''};setMessage('login-message','');loadShopProfile();await Promise.all([loadAdminSlots(),loadAdminServices(),loadAdminServiceAreas()]);
 }catch(error){
  setMessage('login-message','No se pudo abrir el panel: '+(error?.message||'Error desconocido. Comprueba la conexión VPN e inténtalo de nuevo.'));
  $('login-message').scrollIntoView({behavior:'smooth',block:'center'});
 }finally{button.disabled=false;button.textContent='Entrar'}
});
let pendingLogoFile=null,pendingCoverFile=null;
function showProfileImage(kind,url,file=null){
 const image=$('profile-'+kind+'-preview'),trigger=$('profile-'+kind+'-trigger'),note=$('profile-'+kind+'-note');
 if(file){image.src=URL.createObjectURL(file);image.hidden=false;trigger.textContent='Cambiar imagen';note.textContent=file.name;return}
 const safe=safeImageUrl(url);
 image.hidden=!safe;
 if(safe)image.src=safe;else image.removeAttribute('src');
 trigger.textContent=safe?'Cambiar imagen':'Agregar imagen';
 note.textContent=safe?'Imagen guardada':'Ninguna imagen seleccionada';
}
function bindProfileImagePicker(kind){
 const input=$('profile-'+kind+'-file');
 input.addEventListener('change',()=>{
  const file=input.files?.[0];if(!file)return;
  const allowed=['image/jpeg','image/png','image/webp','image/gif'];
  if(!allowed.includes(file.type)){setMessage('profile-message','Selecciona una imagen JPG, PNG, WEBP o GIF.');input.value='';return}
  if(file.size>5*1024*1024){setMessage('profile-message','La imagen no puede superar los 5 MB.');input.value='';return}
  if(kind==='logo')pendingLogoFile=file;else pendingCoverFile=file;
  showProfileImage(kind,null,file);
  setMessage('profile-message','Imagen seleccionada. Pulsa «Guardar datos» para subirla.');
 });
}
bindProfileImagePicker('logo');bindProfileImagePicker('cover');
function loadShopProfile(){
 const p=profileOf(shop)||{};
 $('profile-name').value=p.display_name||shop.shop_name||'';
 $('profile-description').value=p.description||'';
 $('profile-address').value=p.address||'';
 $('profile-phone').value=p.contact_phone||'';
 pendingLogoFile=null;pendingCoverFile=null;
 $('profile-logo-file').value='';$('profile-cover-file').value='';
 showProfileImage('logo',p.business_logo_url);showProfileImage('cover',p.cover_url);
 $('profile-palette').value=paletteValues.includes(p.theme_palette)?p.theme_palette:'clasica';
}
async function optimizeShopImage(file,kind){
 if(!file||file.type==='image/gif'||!['image/jpeg','image/png','image/webp'].includes(file.type)||typeof createImageBitmap!=='function')return file;
 try{
  const bitmap=await createImageBitmap(file);
  const max=kind==='portada'?1600:900;
  const ratio=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  const context=canvas.getContext('2d');
  if(!context){bitmap.close?.();return file}
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close?.();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.78));
  if(!blob||blob.size>=file.size)return file;
  return new File([blob],kind+'-'+Date.now()+'.webp',{type:'image/webp',lastModified:Date.now()});
 }catch{return file}
}
async function uploadShopImage(file,kind){
 file=await optimizeShopImage(file,kind);
 const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
 const filename=kind+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+extensions[file.type];
 const path=shop.id+'/'+filename;
 const {error}=await supabase.storage.from('barbershop-media').upload(path,file,{cacheControl:'31536000',contentType:file.type,upsert:false});
 if(error)throw error;
 return supabase.storage.from('barbershop-media').getPublicUrl(path).data.publicUrl;
}
$('profile-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const display_name=$('profile-name').value.trim(),description=$('profile-description').value.trim(),address=$('profile-address').value.trim(),contact_phone=$('profile-phone').value.trim(),theme_palette=$('profile-palette').value;
 if(display_name.length<2||display_name.length>100){setMessage('profile-message','El nombre debe tener entre 2 y 100 caracteres.');return}
 const saveButton=$('profile-save');saveButton.disabled=true;
 try{
  let business_logo_url=profileOf(shop)?.business_logo_url||null;
  let cover_url=profileOf(shop)?.cover_url||null;
  setMessage('profile-message','Guardando datos e imágenes…');
  if(pendingLogoFile)business_logo_url=await uploadShopImage(pendingLogoFile,'logo');
  if(pendingCoverFile)cover_url=await uploadShopImage(pendingCoverFile,'portada');
  const {error}=await supabase.from('barbershop_profiles').update({display_name,description,address,contact_phone,business_logo_url,cover_url,theme_palette,updated_at:new Date().toISOString()}).eq('barbershop_id',shop.id);
  if(error)throw error;
  const shopSlug=shop.slug;pendingLogoFile=null;pendingCoverFile=null;
  $('profile-logo-file').value='';$('profile-cover-file').value='';
  await loadShopBySlug(shopSlug);updateShopWhatsApp();
  const p=profileOf(shop)||{};const logo=safeImageUrl(p.business_logo_url),cover=safeImageUrl(p.cover_url);
  $('shop-logo').hidden=!logo;if(logo)$('shop-logo').src=logo;$('shop-cover').hidden=!cover;if(cover)$('shop-cover').src=cover;
  showProfileImage('logo',p.business_logo_url);showProfileImage('cover',p.cover_url);
  $('shop-name').textContent=p.display_name||shop.shop_name;$('shop-info').textContent=[p.description,p.address,p.contact_phone].filter(Boolean).join(' · ')||'Elige el día y el horario que prefieras.';
  applyPalette(theme_palette);setMessage('profile-message','Datos e imágenes guardados correctamente.');
 }catch(error){setMessage('profile-message','No se pudo guardar. '+(error.message||'Comprueba la conexión y los permisos.'))}
 finally{saveButton.disabled=false}
});

async function loadServices(){
 const {data,error}=await supabase.from('barbershop_services').select('id,name,price_cup,is_active,sort_order').eq('barbershop_id',shop.id).eq('is_active',true).order('sort_order').order('name');
 if(error){$('customer-services').innerHTML='<p class="service-empty">No se pudieron cargar los servicios. Comprueba la conexión.</p>';return}
 services=data||[];
 const valid=new Set(services.map(s=>s.id));
 selectedServiceIds=new Set([...selectedServiceIds].filter(id=>valid.has(id)));
 renderCustomerServices();
}
function renderCustomerServices(){
 const host=$('customer-services');if(!host)return;
 if(!services.length){host.innerHTML='<p class="service-empty">Esta barbería todavía no ha publicado servicios.</p>';setMessage('services-total','No hay servicios disponibles.');return}
 host.innerHTML=services.map(s=>{const selected=selectedServiceIds.has(s.id);return '<button type="button" class="service-card '+(selected?'is-selected':'')+'" data-service="'+s.id+'" aria-pressed="'+selected+'"><span class="service-check" aria-hidden="true">'+(selected?'✓':'＋')+'</span><strong>'+escapeHTML(s.name)+'</strong><span class="service-price">'+Number(s.price_cup).toLocaleString('es-CU')+' CUP</span><small>'+(selected?'Seleccionado':'Toca para seleccionar')+'</small></button>'}).join('');
 host.querySelectorAll('[data-service]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.service;if(selectedServiceIds.has(id))selectedServiceIds.delete(id);else if(selectedServiceIds.size<10)selectedServiceIds.add(id);renderCustomerServices();renderBookingServiceSummary();setMessage('services-hint',selectedServiceIds.size?'Servicios seleccionados. Ahora elige un horario.':'Selecciona al menos un servicio.');}));
 const servicesTotal=services.filter(s=>selectedServiceIds.has(s.id)).reduce((sum,s)=>sum+Number(s.price_cup),0);const area=serviceAreas.find(a=>a.id===selectedServiceAreaId);const travel=serviceMode==='home'&&area?Number(area.travel_fee_cup):0;const total=servicesTotal+travel;
 setMessage('services-total',selectedServiceIds.size?'Total '+(serviceMode==='home'?'a domicilio':'en barbería')+': '+total.toLocaleString('es-CU')+' CUP'+(travel?' (incluye '+travel.toLocaleString('es-CU')+' CUP de desplazamiento)':''):'Selecciona uno o varios servicios.');
}
function renderBookingServiceSummary(){
 const selected=services.filter(s=>selectedServiceIds.has(s.id));
 const host=$('booking-services-summary');if(!host)return;
 const servicesTotal=selected.reduce((sum,s)=>sum+Number(s.price_cup),0);const area=serviceAreas.find(a=>a.id===selectedServiceAreaId);const travel=serviceMode==='home'&&area?Number(area.travel_fee_cup):0;const total=servicesTotal+travel;
 host.innerHTML='<strong>Modalidad:</strong> '+(serviceMode==='home'?'A domicilio':'En la barbería')+'<br><strong>Servicios:</strong> '+(selected.length?selected.map(s=>escapeHTML(s.name)+' ('+Number(s.price_cup).toLocaleString('es-CU')+' CUP)').join(' · '):'Ninguno')+(serviceMode==='home'&&area?'<br><strong>Localidad:</strong> '+escapeHTML(area.name)+'<br><strong>Desplazamiento:</strong> '+travel.toLocaleString('es-CU')+' CUP (una sola vez)':'')+'<br><strong>Total:</strong> '+total.toLocaleString('es-CU')+' CUP';
}
async function loadServiceAreas(){
 const {data,error}=await supabase.from('barbershop_service_areas').select('id,name,travel_fee_cup,is_active,sort_order').eq('barbershop_id',shop.id).eq('is_active',true).order('sort_order').order('name');
 if(error){serviceAreas=[];setMessage('services-hint','No se pudieron consultar los destinos a domicilio.');renderServiceAreaOptions();return}
 serviceAreas=data||[];if(!serviceAreas.some(a=>a.id===selectedServiceAreaId))selectedServiceAreaId='';renderServiceAreaOptions();renderCustomerServices();renderBookingServiceSummary();
}
function renderServiceAreaOptions(){
 const select=$('customer-service-area');if(!select)return;
 select.innerHTML='<option value="">Selecciona tu localidad</option>'+serviceAreas.map(a=>'<option value="'+a.id+'">'+escapeHTML(a.name)+' · '+Number(a.travel_fee_cup).toLocaleString('es-CU')+' CUP</option>').join('')+'<option value="other">Mi localidad no aparece</option>';
 select.value=selectedServiceAreaId||'';
}
function updateServiceModeUI(){
 const picker=$('service-area-picker'),select=$('customer-service-area'),contact=$('service-area-whatsapp'),addressFields=$('home-address-fields');
 if(picker)picker.hidden=serviceMode!=='home';
 if(addressFields)addressFields.hidden=serviceMode!=='home';
 if(contact)contact.hidden=!(serviceMode==='home'&&(select?.value==='other'||!serviceAreas.length)&&contact.hasAttribute('href'));
 if(serviceMode==='home'&&!serviceAreas.length)setMessage('service-area-message','Todavía no hay localidades configuradas. Contacta al barbero por WhatsApp para consultar disponibilidad y precio.');
 else if(serviceMode==='home')setMessage('service-area-message','El desplazamiento se suma una sola vez al total de la reserva.');
 else setMessage('service-area-message','');
 renderCustomerServices();renderBookingServiceSummary();
}
document.querySelectorAll('[name="service-mode"]').forEach(el=>el.addEventListener('change',()=>{
 if(!el.checked)return;serviceMode=el.value;chosenSlot=null;$('booking').hidden=true;updateServiceModeUI();setMessage('services-hint',serviceMode==='home'?'Selecciona una localidad para calcular el desplazamiento.':'Modalidad en barbería seleccionada.');
}));
$('customer-service-area')?.addEventListener('change',e=>{
 selectedServiceAreaId=e.target.value==='other'?'':e.target.value;updateServiceModeUI();
 if(e.target.value==='other')setMessage('service-area-message','Esa localidad debe acordarse directamente con el barbero. Escríbele por WhatsApp para consultar disponibilidad y tarifa.');
});
async function loadAdminServices(){
 const {data,error}=await supabase.from('barbershop_services').select('id,name,price_cup,is_active,sort_order').eq('barbershop_id',shop.id).order('sort_order').order('name');
 if(error){$('admin-services-list').textContent='No se pudieron cargar los servicios.';return}
 const rows=data||[];
 $('admin-services-list').innerHTML=rows.length?rows.map(s=>'<div class="service-admin-row"><label>Nombre<input data-service-name="'+s.id+'" maxlength="80" value="'+escapeHTML(s.name)+'"></label><label>Precio (CUP)<input data-service-price="'+s.id+'" type="number" min="0" max="100000000" step="1" value="'+s.price_cup+'"></label><span class="service-admin-state">'+(s.is_active?'Visible al cliente':'Oculto al cliente')+'</span><div class="service-admin-actions"><button type="button" class="btn ghost" data-service-save="'+s.id+'">Guardar</button><button type="button" class="btn ghost" data-service-toggle="'+s.id+'">'+(s.is_active?'Desactivar':'Activar')+'</button></div></div>').join(''):'<p class="muted">Todavía no hay servicios.</p>';
 $('admin-services-list').querySelectorAll('[data-service-save]').forEach(button=>button.addEventListener('click',async()=>{const id=button.dataset.serviceSave;const name=$('admin-services-list').querySelector('[data-service-name="'+id+'"]').value.trim();const price=Number($('admin-services-list').querySelector('[data-service-price="'+id+'"]').value);if(name.length<2||name.length>80||!Number.isSafeInteger(price)||price<0){setMessage('services-admin-message','Revisa el nombre y el precio. El precio debe ser un número entero igual o mayor que cero.');return}button.disabled=true;const {error}=await supabase.from('barbershop_services').update({name,price_cup:price,updated_at:new Date().toISOString()}).eq('id',id).eq('barbershop_id',shop.id);button.disabled=false;if(error){setMessage('services-admin-message','No se pudo guardar. Comprueba que no exista otro servicio con el mismo nombre.');return}setMessage('services-admin-message','Servicio actualizado.');await Promise.all([loadAdminServices(),loadServices()]);}));
 $('admin-services-list').querySelectorAll('[data-service-toggle]').forEach(button=>button.addEventListener('click',async()=>{const row=rows.find(s=>s.id===button.dataset.serviceToggle);if(!row)return;button.disabled=true;const {error}=await supabase.from('barbershop_services').update({is_active:!row.is_active,updated_at:new Date().toISOString()}).eq('id',row.id).eq('barbershop_id',shop.id);if(error){button.disabled=false;setMessage('services-admin-message','No se pudo cambiar la visibilidad del servicio.');return}setMessage('services-admin-message',row.is_active?'Servicio ocultado a los clientes.':'Servicio activado para los clientes.');await Promise.all([loadAdminServices(),loadServices()]);}));
}
$('service-create-form').addEventListener('submit',async e=>{e.preventDefault();const name=$('service-new-name').value.trim(),price=Number($('service-new-price').value);if(name.length<2||name.length>80||!Number.isSafeInteger(price)||price<0){setMessage('services-admin-message','Escribe un nombre válido y un precio entero igual o mayor que cero.');return}const button=$('service-create');button.disabled=true;const {error}=await supabase.from('barbershop_services').insert({barbershop_id:shop.id,name,price_cup:price,sort_order:services.length});button.disabled=false;if(error){setMessage('services-admin-message','No se pudo agregar. Comprueba que no exista un servicio con ese nombre.');return}$('service-new-name').value='';$('service-new-price').value='';setMessage('services-admin-message','Servicio agregado.');await Promise.all([loadAdminServices(),loadServices()]);});

async function loadAdminServiceAreas(){
 const {data,error}=await supabase.from('barbershop_service_areas').select('id,name,travel_fee_cup,is_active,sort_order').eq('barbershop_id',shop.id).order('sort_order').order('name');
 if(error){$('admin-areas-list').textContent='No se pudieron cargar las localidades.';return}
 const rows=data||[];
 $('admin-areas-list').innerHTML=rows.length?rows.map(a=>'<div class="service-admin-row"><label>Localidad<input data-area-name="'+a.id+'" maxlength="100" value="'+escapeHTML(a.name)+'"></label><label>Desplazamiento (CUP)<input data-area-fee="'+a.id+'" type="number" min="0" max="100000000" step="1" value="'+a.travel_fee_cup+'"></label><span class="service-admin-state">'+(a.is_active?'Disponible al cliente':'Oculta al cliente')+'</span><div class="service-admin-actions"><button type="button" class="btn ghost" data-area-save="'+a.id+'">Guardar</button><button type="button" class="btn ghost" data-area-toggle="'+a.id+'">'+(a.is_active?'Desactivar':'Activar')+'</button><button type="button" class="btn ghost" data-area-delete="'+a.id+'">Eliminar</button></div></div>').join(''):'<p class="muted">Todavía no hay localidades configuradas.</p>';
 $('admin-areas-list').querySelectorAll('[data-area-save]').forEach(button=>button.addEventListener('click',async()=>{const id=button.dataset.areaSave;const name=$('admin-areas-list').querySelector('[data-area-name="'+id+'"]').value.trim();const fee=Number($('admin-areas-list').querySelector('[data-area-fee="'+id+'"]').value);if(name.length<2||name.length>100||!Number.isSafeInteger(fee)||fee<0){setMessage('areas-admin-message','Revisa la localidad y el precio.');return}button.disabled=true;const {error}=await supabase.from('barbershop_service_areas').update({name,travel_fee_cup:fee,updated_at:new Date().toISOString()}).eq('id',id).eq('barbershop_id',shop.id);button.disabled=false;if(error){setMessage('areas-admin-message','No se pudo guardar. Comprueba que no exista otra localidad con ese nombre.');return}setMessage('areas-admin-message','Localidad y tarifa actualizadas.');await Promise.all([loadAdminServiceAreas(),loadServiceAreas()]);}));
 $('admin-areas-list').querySelectorAll('[data-area-toggle]').forEach(button=>button.addEventListener('click',async()=>{const row=rows.find(a=>a.id===button.dataset.areaToggle);if(!row)return;button.disabled=true;const {error}=await supabase.from('barbershop_service_areas').update({is_active:!row.is_active,updated_at:new Date().toISOString()}).eq('id',row.id).eq('barbershop_id',shop.id);button.disabled=false;if(error){setMessage('areas-admin-message','No se pudo cambiar la disponibilidad.');return}setMessage('areas-admin-message',row.is_active?'Localidad desactivada.':'Localidad activada.');await Promise.all([loadAdminServiceAreas(),loadServiceAreas()]);}));
 $('admin-areas-list').querySelectorAll('[data-area-delete]').forEach(button=>button.addEventListener('click',async()=>{if(!confirm('¿Eliminar esta localidad? Las reservas anteriores conservarán el nombre y el importe del desplazamiento.'))return;button.disabled=true;const {error}=await supabase.from('barbershop_service_areas').delete().eq('id',button.dataset.areaDelete).eq('barbershop_id',shop.id);if(error){button.disabled=false;setMessage('areas-admin-message','No se pudo eliminar la localidad.');return}setMessage('areas-admin-message','Localidad eliminada.');await Promise.all([loadAdminServiceAreas(),loadServiceAreas()]);}));
}
$('area-create-form').addEventListener('submit',async e=>{e.preventDefault();const name=$('area-new-name').value.trim(),fee=Number($('area-new-fee').value);if(name.length<2||name.length>100||!Number.isSafeInteger(fee)||fee<0){setMessage('areas-admin-message','Escribe una localidad válida y una tarifa entera igual o mayor que cero.');return}const button=$('area-create');button.disabled=true;const {error}=await supabase.from('barbershop_service_areas').insert({barbershop_id:shop.id,name,travel_fee_cup:fee,sort_order:serviceAreas.length});button.disabled=false;if(error){setMessage('areas-admin-message','No se pudo agregar. Comprueba que no exista otra localidad con ese nombre.');return}$('area-new-name').value='';$('area-new-fee').value='';setMessage('areas-admin-message','Destino agregado correctamente.');await Promise.all([loadAdminServiceAreas(),loadServiceAreas()]);});

async function loadAdminSlots(){
 const {data,error}=await supabase.from('booking_slots').select('id,slot_date,start_time,status,bookings(id,customer_name,customer_phone,status,service_items,total_price_cup,service_mode,service_area_name,travel_fee_cup,home_street_address,home_between_streets,home_address_details)').eq('barbershop_id',shop.id).gte('slot_date',localDate(new Date())).order('slot_date').order('start_time');
 if(error){$('admin-slots').textContent='No se pudo cargar la agenda.';return}
 $('admin-slots').innerHTML=data?.length?data.map(s=>{const booking=Array.isArray(s.bookings)?s.bookings.find(b=>b.status==='confirmed'):null;const serviceNames=Array.isArray(booking?.service_items)?booking.service_items.map(item=>item.name).filter(Boolean).join(' + '):'';const priceText=Number(booking?.total_price_cup)>0?' · Total: '+Number(booking.total_price_cup).toLocaleString('es-CU')+' CUP':'';const homeText=booking?.service_mode==='home'?' · A DOMICILIO: '+escapeHTML(booking.service_area_name||'Localidad')+' · Dirección: '+escapeHTML(booking.home_street_address||'No indicada')+(booking.home_between_streets?' · Entre calles: '+escapeHTML(booking.home_between_streets):'')+(booking.home_address_details?' · Referencia: '+escapeHTML(booking.home_address_details):'')+' · Desplazamiento '+Number(booking.travel_fee_cup||0).toLocaleString('es-CU')+' CUP':'';const detail=booking?'<small class="booking-detail">Reserva: '+escapeHTML(booking.customer_name)+' · '+escapeHTML(booking.customer_phone)+(serviceNames?' · Servicios: '+escapeHTML(serviceNames):'')+homeText+escapeHTML(priceText)+'</small>':'';return '<div class="admin-row"><span>'+dateLabel(s.slot_date)+' · '+time(s.start_time)+' · '+escapeHTML(s.status)+detail+'</span><span>'+(booking?'<button class="btn ghost" data-cancel="'+booking.id+'">Cancelar reserva</button>':'')+(s.status==='available'?'<button class="btn ghost" data-status="blocked" data-id="'+s.id+'">Bloquear</button><button class="btn ghost" data-delete="'+s.id+'">Eliminar</button>':'')+(s.status==='blocked'?'<button class="btn ghost" data-status="available" data-id="'+s.id+'">Habilitar</button><button class="btn ghost" data-delete="'+s.id+'">Eliminar</button>':'')+'</span></div>'}).join(''):'<p class="muted">No hay horarios futuros.</p>';
 $('admin-slots').querySelectorAll('[data-status]').forEach(b=>b.addEventListener('click',async()=>{const {error}=await supabase.from('booking_slots').update({status:b.dataset.status}).eq('id',b.dataset.id);if(error)alert('No se pudo actualizar el horario.');await loadAdminSlots()}));
 $('admin-slots').querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('¿Eliminar este horario?'))return;const {error}=await supabase.from('booking_slots').delete().eq('id',b.dataset.delete);if(error)alert('No se pudo eliminar el horario.');await loadAdminSlots()}));
 $('admin-slots').querySelectorAll('[data-cancel]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('¿Cancelar esta reserva y liberar el horario?'))return;b.disabled=true;const {error}=await supabase.rpc('cancel_booking',{p_booking_id:b.dataset.cancel});if(error){alert('No se pudo cancelar la reserva. Comprueba que tu cuenta tenga permisos de propietaria.');b.disabled=false;return}await loadAdminSlots();await loadSlots()}));
}
$('slot-date').min=localDate(new Date());
$('slot-form').addEventListener('submit',async e=>{e.preventDefault();const slotDate=$('slot-date').value,slotTime=$('slot-time').value;const {data:existing,error:checkError}=await supabase.from('booking_slots').select('id').eq('barbershop_id',shop.id).eq('slot_date',slotDate).eq('start_time',slotTime).maybeSingle();if(checkError){setMessage('slot-message','No se pudo comprobar si el horario ya existe.');return}if(existing){setMessage('slot-message','Ya existe un horario a esa hora.');return}const {error}=await supabase.from('booking_slots').insert({barbershop_id:shop.id,slot_date:slotDate,start_time:slotTime,status:'available'});if(error){setMessage('slot-message','No se pudo agregar el horario. Comprueba los datos.');return}setMessage('slot-message','Horario agregado.');await loadAdminSlots()});
$('logout').addEventListener('click',async()=>{await supabase.auth.signOut();window.__afyPushContext=null;$('admin-panel').hidden=true;$('login').hidden=false});
window.afyOpenOwnerPanel=async()=>{
 if(!shop){
  const slug=new URLSearchParams(location.search).get('barber');
  if(slug)await openShop(slug);
 }
 if(!shop)return false;
 if(!$('admin-view').hidden)return true;
 $('admin-open').click();
 return true;
};
const initialSlug=new URLSearchParams(location.search).get('barber')||(()=>{try{return localStorage.getItem('afy-last-barber-slug')||''}catch{return ''}})();
if(initialSlug)await openShop(initialSlug);else{setMessage('directory-message','Abre el enlace directo de tu barbería para consultar sus horarios y reservar.');show('directory');}
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}));
