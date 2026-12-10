import './plan-donnees.js';
import './offline.js';
import { createSynchronizer } from './sync.js';
import { createLyonItinerary } from './lyon-itinerary.js';
import { initPalaisMap } from './palais-map.js';
import { initAuth } from './auth.js';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

  const colors = {exposants0:'#54894a',exposants1:'#529b8b',programme:'#c84b3c',exposition:'#454363',services:'#e39a2e',edition:'#575e52'};
  const labelPositions = {'0:K14':[625,302], '0:M8':[373,122], '1:A':[510,177]};
  const stands = window.PLAN_DATA.spaces.map(([floor,id,name,type,polygon,venue]) => {
    const xs=polygon.map(point => point[0]), ys=polygon.map(point => point[1]);
    const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...ys), bottom=Math.max(...ys);
    return {floor,id,name,type,venue,left,top,right,bottom,color:colors[type],polygons:[polygon],labelAt:labelPositions[`${floor}:${id}`] || [(left+right)/2,(top+bottom)/2]};
  });
  const $ = id => document.getElementById(id);
  const list = $('stand-list'), search = $('search'), overlay = $('overlay');
  const salonMenu=$('salon-menu');
  salonMenu.querySelectorAll('a').forEach(link => link.addEventListener('click',() => { salonMenu.open=false; }));
  document.addEventListener('click',event => { if (!salonMenu.contains(event.target)) salonMenu.open=false; });
  document.addEventListener('keydown',event => {
    if (event.key==='Escape' && salonMenu.open) {
      salonMenu.open=false;
      salonMenu.querySelector('summary').focus();
    }
  });
  let floor = 0, selected = null, lastFocus = null, lastListStand = null, mapApi = null, selectedStand = null, selectedDay = '2026-11-28';
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const itineraryKey = 'anais-montreuil-2026-itinerary-v1';
  const itineraryDay = $('itinerary-day');
  let synchronizer = null, itineraryStorageHealthy = true;
  initAuth(() => synchronizer?.schedule());
  const lyonItinerary=createLyonItinerary(() => synchronizer?.schedule());
  let itinerary = [];
  let itineraryRecord = { value: [], revision: null, serverVersion: null, dirty: false };
  const validItinerary = value => Array.isArray(value) && value.every(item =>
    item && typeof item.key === 'string' && typeof item.date === 'string' &&
    typeof item.name === 'string' && Number.isInteger(item.floor) &&
    typeof item.standId === 'string' && (item.time === null || typeof item.time === 'string'));
  function readItineraryRecord() {
    const saved=localStorage.getItem(itineraryKey);
    if (!saved) return { value: [], revision: null, serverVersion: null, dirty: false };
    const parsed=JSON.parse(saved);
    if (validItinerary(parsed)) return { value: parsed, revision: 'legacy', serverVersion: null, dirty: true };
    if (!parsed || !validItinerary(parsed.value) || typeof parsed.dirty !== 'boolean' ||
        (parsed.revision !== null && typeof parsed.revision !== 'string') ||
        (parsed.serverVersion !== null && typeof parsed.serverVersion !== 'string')) {
      throw new Error('Données d’itinéraire invalides');
    }
    return parsed;
  }
  for (let day=25;day<=30;day++) {
    const option=document.createElement('option');
    option.value=`2026-11-${day}`; option.textContent=`${day} novembre 2026`;
    itineraryDay.append(option);
  }
  itineraryDay.value = '2026-11-28';
  try {
    itineraryRecord=readItineraryRecord();
    itinerary=itineraryRecord.value;
  } catch (error) {
    console.error('Lecture de l’itinéraire impossible :',error);
    itineraryStorageHealthy=false;
    $('itinerary-status').textContent='Impossible de lire l’itinéraire enregistré. Vérifie le stockage du navigateur.';
  }
  function saveItinerary() {
    try {
      if (!itineraryStorageHealthy) throw new Error('Itinéraire enregistré illisible.');
      const current=readItineraryRecord();
      const next={value:itinerary,revision:crypto.randomUUID(),serverVersion:current.serverVersion,dirty:true};
      localStorage.setItem(itineraryKey,JSON.stringify(next));
      itineraryRecord=next;
      $('itinerary-status').textContent='Itinéraire enregistré dans ce navigateur.';
      synchronizer?.schedule();
      return true;
    } catch (error) {
      console.error('Enregistrement de l’itinéraire impossible :',error);
      $('itinerary-status').textContent='Enregistrement impossible : les changements ne sont conservés que pendant cette session.';
      return false;
    }
  }
  function renderItinerary() {
    const target=$('itinerary-list'), items=itinerary.filter(item => item.date===itineraryDay.value);
    target.replaceChildren();
    const times=items.filter(item => item.time).map(item => item.time);
    $('itinerary-warning').hidden = times.every((time,index) => index===0 || times[index-1]<time);
    if (!items.length) {
      const empty=document.createElement('li'); empty.textContent='Aucune étape pour ce jour. Ajoute un espace depuis sa fiche.'; target.append(empty); return;
    }
    items.forEach((item,index) => {
      const row=document.createElement('li'), title=document.createElement('strong'), sub=document.createElement('small'), actions=document.createElement('div');
      title.textContent=`${index+1}. ${item.name}`;
      sub.textContent=`${item.time ? item.time.replace('H',' h ')+' · ' : ''}Repère ${item.standId} · Niveau ${item.floor}`;
      actions.className='itinerary-actions';
      function action(label,handler,disabled=false) {
        const button=document.createElement('button'); button.type='button'; button.textContent=label; button.disabled=disabled;
        button.setAttribute('aria-label',`${label} : ${item.name}`);
        button.addEventListener('click',handler); actions.append(button);
      }
      action('↑',() => moveItinerary(item,-1),index===0);
      action('↓',() => moveItinerary(item,1),index===items.length-1);
      action('Voir',() => {
        const stand=stands.find(s => s.floor===item.floor && s.id===item.standId);
        if (!stand) { $('itinerary-status').textContent='Cet espace n’existe plus sur le plan.'; return; }
        setFloor(stand.floor); openStand(stand);
      });
      action('Retirer',() => { itinerary=itinerary.filter(entry => entry.key!==item.key); saveItinerary(); renderItinerary(); });
      row.append(title,sub,actions); target.append(row);
    });
  }
  function moveItinerary(item,direction) {
    const dayItems=itinerary.filter(entry => entry.date===item.date), index=dayItems.findIndex(entry => entry.key===item.key);
    const other=dayItems[index+direction];
    if (!other) return;
    const a=itinerary.indexOf(item), b=itinerary.indexOf(other);
    [itinerary[a],itinerary[b]]=[itinerary[b],itinerary[a]];
    saveItinerary(); renderItinerary();
  }
  function addToItinerary(stand,event) {
    const date=selectedDay, key=JSON.stringify([date,stand.floor,stand.id,event?.time ?? null,event?.title ?? null]);
    let feedback;
    if (itinerary.some(item => item.key===key)) {
      $('itinerary-status').textContent='Cette étape figure déjà dans cette journée.';
      feedback='Cette étape figure déjà dans cette journée.';
    } else {
      itinerary.push({key,date,floor:stand.floor,standId:stand.id,name:event?.title ?? stand.name,time:event?.time ?? null});
      feedback=saveItinerary() ? 'Étape ajoutée.' : 'Étape ajoutée, mais impossible de l’enregistrer : elle ne sera conservée que pendant cette session.';
    }
    itineraryDay.value=date; renderItinerary();
    $('sheet-feedback').textContent=feedback+' '+itinerary.filter(item => item.date===date).length+' étape(s) dans ta journée du '+date.slice(-2)+' novembre. Consulte « Mon itinéraire » sous le plan.';
  }
  itineraryDay.addEventListener('change',renderItinerary);
  $('add-stand').addEventListener('click',() => addToItinerary(selectedStand,null));
  $('clear-itinerary').addEventListener('click',() => {
    if (!confirm('Effacer ton itinéraire du navigateur et de la base locale lors de la synchronisation ?')) return;
    const previous=itinerary;
    itinerary=[];
    if (saveItinerary()) {
      renderItinerary();
      $('itinerary-status').textContent='Itinéraire effacé de ce navigateur.';
    } else itinerary=previous;
  });
  renderItinerary();
  let draftPhoto=null, previewURL=null, formTouched=false, draftStorageHealthy=true;
  const itinerarySync = {
    async read() {
      if (!itineraryStorageHealthy) throw new Error('Itinéraire local illisible.');
      return readItineraryRecord();
    },
    async ack(revision, serverVersion) {
      const current=readItineraryRecord();
      if (!current.dirty || current.revision !== revision) return false;
      itineraryRecord={...current,dirty:false,serverVersion};
      localStorage.setItem(itineraryKey,JSON.stringify(itineraryRecord));
      return true;
    },
    async apply(revision, value, serverVersion) {
      if (!validItinerary(value)) throw new Error('Itinéraire reçu invalide.');
      const current=readItineraryRecord();
      if (current.dirty || current.revision !== revision) return false;
      itineraryRecord={value,revision:crypto.randomUUID(),serverVersion,dirty:false};
      localStorage.setItem(itineraryKey,JSON.stringify(itineraryRecord));
      itinerary=value;
      renderItinerary();
      return true;
    }
  };
  window.addEventListener('storage',event => {
    if (event.key !== itineraryKey) return;
    try {
      itineraryRecord=readItineraryRecord();
      itinerary=itineraryRecord.value;
      renderItinerary();
      synchronizer?.schedule();
    } catch (error) {
      console.error('Lecture de l’itinéraire synchronisé impossible :',error);
      $('itinerary-status').textContent='Impossible de lire l’itinéraire enregistré.';
    }
  });
  const isPdf=photo => photo?.type==='application/pdf' || (!photo?.type && /\.pdf$/i.test(photo?.name || ''));
  function showPreview(photo) {
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL=photo ? URL.createObjectURL(photo) : null;
    const pdf=isPdf(photo);
    $('salon-preview').hidden=!previewURL || pdf;
    $('salon-pdf-preview').hidden=!previewURL || !pdf;
    if (previewURL && !pdf) $('salon-preview').src=previewURL;
    else $('salon-preview').removeAttribute('src');
  }
  function openDraftDatabase() {
    return new Promise((resolve,reject) => {
      const request=indexedDB.open('anais-salons',1);
      request.onupgradeneeded=() => request.result.createObjectStore('drafts');
      request.onsuccess=() => resolve(request.result);
      request.onerror=() => reject(request.error);
      request.onblocked=() => reject(new Error('Stockage bloqué par un autre onglet.'));
    });
  }
  async function draftTransaction(mode,value,revision,serverVersion) {
    const db=await openDraftDatabase();
    try {
      return await new Promise((resolve,reject) => {
        const readonly=mode==='readonly' || mode==='sync-read';
        const tx=db.transaction('drafts',readonly ? 'readonly' : 'readwrite'), store=tx.objectStore('drafts');
        const draftRequest=store.get('preparation'), metaRequest=store.get('preparation-sync');
        let result, failure, remaining=2;
        const process=() => {
          if (--remaining) return;
          try {
            const draft=draftRequest.result ?? null;
            const meta=metaRequest.result ?? {revision:draft ? 'legacy' : null,serverVersion:null,dirty:!!draft};
            if (mode==='readonly') result=draft;
            else if (mode==='sync-read') result={value:draft,...meta};
            else if (mode==='readwrite' || mode==='delete') {
              if (mode==='delete') store.delete('preparation');
              else store.put(value,'preparation');
              store.put({revision:crypto.randomUUID(),serverVersion:meta.serverVersion,dirty:true},'preparation-sync');
            } else if (mode==='sync-ack') {
              result=meta.dirty && meta.revision===revision;
              if (result) store.put({...meta,dirty:false,serverVersion},'preparation-sync');
            } else if (mode==='sync-apply') {
              result=!formTouched && !meta.dirty && meta.revision===revision;
              if (result) {
                if (value) store.put(value,'preparation');
                else store.delete('preparation');
                store.put({revision:crypto.randomUUID(),serverVersion,dirty:false},'preparation-sync');
              }
            }
          } catch (error) {
            failure=error;
            tx.abort();
          }
        };
        draftRequest.onsuccess=process;
        metaRequest.onsuccess=process;
        tx.oncomplete=() => resolve(result);
        tx.onerror=() => reject(tx.error);
        tx.onabort=() => reject(failure || tx.error || new Error('Transaction annulée.'));
      });
    } finally { db.close(); }
  }
  function displayDraft(draft) {
    $('salon-form').reset();
    $('salon-date-hint').hidden=true;
    if (draft) {
      $('salon-place').value=draft.place; $('salon-url').value=draft.url;
      if (draft.startDate) $('salon-start-date').value=draft.startDate;
      else if (draft.year) {
        $('salon-date-hint').textContent=`Année précédemment enregistrée : ${draft.year}. Indique la date de début complète.`;
        $('salon-date-hint').hidden=false;
      }
    }
    draftPhoto=draft?.photo ?? null;
    showPreview(draftPhoto);
    resetImportSource();
  }
  const draftSync = {
    async read() {
      if (!draftStorageHealthy) throw new Error('Préparation locale illisible.');
      return draftTransaction('sync-read');
    },
    async ack(revision, serverVersion) {
      return draftTransaction('sync-ack',null,revision,serverVersion);
    },
    async apply(revision, value, serverVersion) {
      if (value && (typeof value.place!=='string' || typeof value.startDate!=='string' ||
          typeof value.url!=='string' || (value.photo !== null && !(value.photo instanceof Blob)))) {
        throw new Error('Préparation reçue invalide.');
      }
      const applied=await draftTransaction('sync-apply',value,revision,serverVersion);
      if (applied && !formTouched) {
        displayDraft(value);
        $('salon-status').textContent=value ? 'Préparation reçue de la base locale.' : 'Préparation effacée après synchronisation.';
      }
      return applied;
    }
  };
  ['salon-place','salon-start-date','salon-url','salon-photo'].forEach(id => {
    $(id).addEventListener('input',() => { formTouched=true; });
    $(id).addEventListener('change',() => { formTouched=true; });
  });
  $('salon-photo').addEventListener('change',() => {
    const photo=$('salon-photo').files[0];
    if (!photo) { showPreview(draftPhoto); return; }
    if ((!photo.type.startsWith('image/') && !isPdf(photo)) || photo.size>10*1024*1024) {
      $('salon-status').textContent='Choisis une image ou un PDF de 10 Mo maximum.';
      $('salon-photo').value=''; showPreview(draftPhoto); return;
    }
    $('salon-status').textContent='Plan prêt à être enregistré localement.';
    showPreview(photo);
  });
  $('salon-form').addEventListener('submit',async event => {
    event.preventDefault();
    let url;
    try { url=new URL($('salon-url').value); }
    catch (error) {
      $('salon-status').textContent='Indique une adresse valide pour le site officiel.'; return;
    }
    if (!['http:','https:'].includes(url.protocol)) {
      $('salon-status').textContent='Le site officiel doit utiliser une adresse http ou https.'; return;
    }
    const fields=$('salon-fields');
    const photo=$('salon-photo').files[0] || draftPhoto;
    const startDate=$('salon-start-date').value;
    const value={place:$('salon-place').value.trim(),startDate,year:Number(startDate.slice(0,4)),url:url.href,photo};
    if (!value.place) { $('salon-status').textContent='Indique un lieu pour le salon.'; return; }
    fields.disabled=true;
    try {
      await draftTransaction('readwrite',value);
      draftPhoto=photo; $('salon-photo').value=''; showPreview(draftPhoto);
      formTouched=false;
      $('salon-date-hint').hidden=true;
      $('salon-status').textContent='Préparation enregistrée sur cet appareil. L’aperçu 3D reste expérimental.';
      synchronizer?.schedule();
    } catch (error) {
      console.error('Enregistrement de la préparation impossible :',error);
      $('salon-status').textContent='Enregistrement impossible : vérifie les autorisations et l’espace de stockage du navigateur.';
    } finally { fields.disabled=false; }
  });
  $('clear-draft').addEventListener('click',async () => {
    if (!confirm('Effacer la préparation du navigateur et de la base locale lors de la synchronisation ?')) return;
    const fields=$('salon-fields');
    fields.disabled=true;
    try {
      await draftTransaction('delete');
      draftPhoto=null;
      $('salon-form').reset();
      showPreview(null);
      resetImportSource();
      formTouched=false;
      $('salon-date-hint').hidden=true;
      $('salon-status').textContent='Préparation effacée de ce navigateur.';
      synchronizer?.schedule();
    } catch (error) {
      console.error('Suppression de la préparation impossible :',error);
      $('salon-status').textContent='Impossible d’effacer la préparation enregistrée.';
    } finally { fields.disabled=false; }
  });
  draftTransaction('readonly').then(draft => {
    if (!draft) { $('salon-status').textContent=''; return; }
    displayDraft(draft);
    $('salon-status').textContent='Préparation locale retrouvée. Le plan affiché reste celui de Montreuil.';
  }).catch(error => {
    console.error('Lecture de la préparation impossible :',error);
    draftStorageHealthy=false;
    $('salon-status').textContent='Impossible de lire la préparation locale dans ce navigateur.';
  }).finally(() => {
    $('salon-fields').disabled=false;
    synchronizer=createSynchronizer({itinerary:itinerarySync,draft:draftSync,'lyon-itinerary':lyonItinerary},message => { $('sync-status').textContent=message; });
    synchronizer.start();
  });

  function visibleStands() {
    const query = normalize(search.value);
    return stands.filter(s => s.floor === floor && normalize(`${s.name} ${s.id}`).includes(query));
  }
  function renderList() {
    const filtered = visibleStands();
    $('count').textContent = `${filtered.length} espace${filtered.length === 1 ? '' : 's'}`;
    list.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('p'); empty.className = 'empty'; empty.textContent = 'Aucun espace interactif trouvé à ce niveau.'; list.append(empty);
    }
    for (const stand of filtered) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = `stand-item${selected === stand.id ? ' selected' : ''}`;
      button.dataset.standId=stand.id;
      const icon = document.createElement('span'); icon.className = 'stand-icon'; icon.style.backgroundColor = stand.color; icon.textContent = stand.id;
      const info = document.createElement('span'); info.className = 'stand-info';
      const name = document.createElement('strong'); name.textContent = stand.name;
      const sub = document.createElement('small'); sub.textContent = `Repère ${stand.id} · Niveau ${stand.floor}`;
      const arrow = document.createElement('span'); arrow.className = 'arrow'; arrow.setAttribute('aria-hidden','true'); arrow.textContent = '›';
      info.append(name,sub); button.append(icon,info,arrow); button.addEventListener('click',() => openStand(stand)); list.append(button);
    }
    mapApi?.update(filtered,selected);
  }
  function openStand(stand) {
    lastFocus = document.activeElement;
    lastListStand = list.contains(lastFocus) ? stand.id : null;
    selected = stand.id;
    selectedStand = stand;
    $('sheet-title').textContent = stand.name;
    $('sheet-sub').textContent = `Repère ${stand.id} · Niveau ${stand.floor}`;
    $('sheet-hours').textContent = 'Non renseignés sur le plan fourni.';
    selectedDay = itineraryDay.value;
    $('sheet-feedback').textContent = '';
    overlay.hidden = false;
    renderList();
    $('close').focus();
  }
  function closeStand() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    selected = null;
    selectedStand = null;
    renderList();
    const restoredListButton=lastListStand && [...list.querySelectorAll('.stand-item')].find(button => button.dataset.standId===lastListStand);
    if (restoredListButton) restoredListButton.focus();
    else if (lastFocus?.isConnected) lastFocus.focus();
    else search.focus();
  }
  $('close').addEventListener('click',closeStand);
  overlay.addEventListener('click',event => { if (event.target === overlay) closeStand(); });
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape') closeStand();
    if (event.key === 'Tab' && !overlay.hidden) {
      const focusable = [...overlay.querySelectorAll('button, a[href]')];
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  search.addEventListener('input',renderList);
  function setFloor(nextFloor) {
    floor = nextFloor; selected = null;
    document.querySelectorAll('#salon-plan .level').forEach(item => item.setAttribute('aria-pressed',String(Number(item.dataset.floor) === floor)));
    $('map-floor').textContent = `Niveau ${floor} · plan indicatif`;
    $('stairs-list').textContent=`Escaliers et escalators : niveau ${1-floor} ${floor===0?'↑':'↓'}`;
    $('stairs-list').setAttribute('aria-label',`Passer au niveau ${1-floor} par les escaliers ou escalators`);
    renderList();
  }
  document.querySelectorAll('#salon-plan .level').forEach(button => button.addEventListener('click',() => setFloor(Number(button.dataset.floor))));
  $('stairs-list').addEventListener('click',() => setFloor(1-floor));
  $('reset').addEventListener('click',() => mapApi?.reset());
  $('zoom-in').addEventListener('click',() => mapApi?.zoomIn());
  $('compass').addEventListener('click',() => mapApi?.orient());
  renderList();

  async function initMap() {
    try {
      const THREE = await import('three');
      const {OrbitControls} = await import('three/addons/controls/OrbitControls.js');
      const container = $('map');
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#f1f2f2');
      const camera = new THREE.PerspectiveCamera(38,1,0.1,160);
      const renderer = new THREE.WebGLRenderer({antialias:true,alpha:false});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.append(renderer.domElement);
      const controls = new OrbitControls(camera,renderer.domElement);
      controls.enableDamping = true; controls.enablePan = true;
      controls.screenSpacePanning = false;
      controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
      controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
      controls.touches.ONE = THREE.TOUCH.PAN;
      controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      controls.minDistance = 3; controls.maxDistance = 80; controls.maxPolarAngle = Math.PI / 2.3;
      controls.target.set(0,0,0);
      const updateCompass = () => {
        $('compass-arrow').style.transform = `rotate(${-controls.getAzimuthalAngle()}rad)`;
      };
      controls.addEventListener('change',updateCompass);
      const clearMotion = () => {
        controls.enableDamping = false;
        controls.update();
      };
      const orient = () => {
        clearMotion();
        const offset = camera.position.clone().sub(controls.target);
        const horizontal = Math.hypot(offset.x,offset.z);
        camera.position.set(controls.target.x,controls.target.y+offset.y,controls.target.z+horizontal);
        controls.update();
        controls.enableDamping = true;
      };
      const reset = () => {
        clearMotion();
        const distance = Math.min(70,Math.max(28,30 / Math.max(camera.aspect,.45)));
        camera.position.set(0,distance*.82,distance*.57); controls.target.set(0,0,0); controls.update();
        controls.enableDamping = true;
      };
      scene.add(new THREE.HemisphereLight(0xffffff,0x829783,2.4));
      const light = new THREE.DirectionalLight(0xffffff,2); light.position.set(-5,15,8); scene.add(light);
      const scale = 18 / 850;
      const plans = window.PLAN_DATA.plans;
      const groups = plans.map((plan,index) => {
        const group = new THREE.Group(); scene.add(group);
        const [left,top,width,height] = plan.crop;
        const xy = (x,y) => [(x-left-width/2)*scale, (top+height/2-y)*scale];
        const shape = new THREE.Shape();
        plan.outline.forEach(([x,y],i) => { const [sx,sy]=xy(x,y); if(i===0) shape.moveTo(sx,sy); else shape.lineTo(sx,sy); });
        shape.closePath();
        const base = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.28,bevelEnabled:false}),new THREE.MeshStandardMaterial({color:'#c6c6b7',roughness:1}));
        base.rotation.x = -Math.PI/2; base.position.y = -.28; group.add(base);
        const surface = new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshBasicMaterial({color:'#e4e6dc'}));
        surface.rotation.x=-Math.PI/2; surface.position.y=.005; group.add(surface);
        group.visible = index === floor;
        return {group,xy};
      });
      const raycaster = new THREE.Raycaster(), point = new THREE.Vector2();
      const meshes = [], stairMeshes = [];
      function makeLabel(text, width, depth, darkText) {
        const canvas = document.createElement('canvas');
        canvas.width = 1024; canvas.height = 256;
        const context = canvas.getContext('2d');
        context.font = '600 152px system-ui, sans-serif';
        context.textAlign = 'center'; context.textBaseline = 'middle';
        context.fillStyle = darkText ? '#26342a' : '#ffffff';
        context.fillText(text, 512, 132, 940);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const labelWidth = Math.min(width * .8, depth * 2.8, 1.15);
        const label = new THREE.Mesh(
          new THREE.PlaneGeometry(labelWidth, labelWidth / 4),
          new THREE.MeshBasicMaterial({map:texture, transparent:true, depthWrite:false})
        );
        label.rotation.x = -Math.PI / 2;
        return label;
      }
      for (const stand of stands) {
        const plan=groups[stand.floor];
        const [x,y]=plan.xy((stand.left+stand.right)/2,(stand.top+stand.bottom)/2);
        const width=(stand.right-stand.left)*scale, depth=(stand.bottom-stand.top)*scale;
        const height=.48;
        const shapes=stand.polygons.map(polygon => {
          const shape=new THREE.Shape();
          polygon.forEach(([px,py],index) => {
            const [sx,sy]=plan.xy(px,py);
            if(index===0) shape.moveTo(sx-x,sy-y); else shape.lineTo(sx-x,sy-y);
          });
          shape.closePath();
          return shape;
        });
        const geometry=new THREE.ExtrudeGeometry(shapes,{depth:height,bevelEnabled:false});
        geometry.rotateX(-Math.PI/2);
        const block=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:stand.color,roughness:.85}));
        block.position.set(x,.01,-y); block.userData.stand=stand;
        const edges=new THREE.LineSegments(new THREE.EdgesGeometry(geometry),new THREE.LineBasicMaterial({color:'#344b3b',transparent:true,opacity:.45}));
        block.add(edges);
        const label=makeLabel(stand.id,width,depth,stand.type==='services');
        const [labelX,labelY]=plan.xy(...stand.labelAt);
        label.position.set(labelX-x,height+.006,y-labelY);
        block.add(label);
        plan.group.add(block); meshes.push(block); stand.mesh=block;
      }
      const stairsCanvas=document.createElement('canvas'); stairsCanvas.width=256; stairsCanvas.height=256;
      const ctx=stairsCanvas.getContext('2d');
      ctx.fillStyle='#ffffff'; ctx.beginPath(); ctx.arc(128,128,112,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#b94235'; ctx.lineWidth=12; ctx.stroke();
      ctx.fillStyle='#b94235'; ctx.font='bold 142px system-ui, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('↕',128,130);
      const stairsTexture=new THREE.CanvasTexture(stairsCanvas); stairsTexture.colorSpace=THREE.SRGBColorSpace;
      for (const stair of window.PLAN_DATA.stairs) {
        const plan=groups[stair.floor], [x,y]=plan.xy(stair.x,stair.y);
        const marker=new THREE.Sprite(new THREE.SpriteMaterial({map:stairsTexture,transparent:true,depthTest:false}));
        marker.position.set(x,.65,-y); marker.scale.set(.65,.65,1);
        marker.renderOrder=2; marker.userData.stair=stair; plan.group.add(marker); stairMeshes.push(marker);
      }
      const touchPoints = new Map();
      let touchAngle = null;
      const angleBetweenTouches = () => {
        const [a,b]=touchPoints.values();
        return Math.atan2(b.y-a.y,b.x-a.x);
      };
      renderer.domElement.addEventListener('pointerdown',event => {
        if (event.pointerType!=='touch') return;
        touchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
        touchAngle=touchPoints.size===2 ? angleBetweenTouches() : null;
      });
      renderer.domElement.addEventListener('pointermove',event => {
        if (!touchPoints.has(event.pointerId)) return;
        touchPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if (touchPoints.size!==2) return;
        const angle=angleBetweenTouches();
        if (touchAngle!==null) {
          const delta=Math.atan2(Math.sin(angle-touchAngle),Math.cos(angle-touchAngle));
          camera.position.sub(controls.target).applyAxisAngle(camera.up,-delta).add(controls.target);
          controls.update();
        }
        touchAngle=angle;
      });
      const endTouch = event => {
        touchPoints.delete(event.pointerId);
        touchAngle=touchPoints.size===2 ? angleBetweenTouches() : null;
      };
      renderer.domElement.addEventListener('pointerup',endTouch);
      renderer.domElement.addEventListener('pointercancel',endTouch);
      let down = null;
      renderer.domElement.addEventListener('pointerdown',event => { if (event.isPrimary && event.button===0) down={x:event.clientX,y:event.clientY,id:event.pointerId,moved:false}; else down=null; });
      renderer.domElement.addEventListener('pointermove',event => {
        if (down && down.id===event.pointerId && Math.hypot(event.clientX-down.x,event.clientY-down.y)>8) down.moved=true;
      });
      renderer.domElement.addEventListener('pointercancel',() => { down=null; });
      renderer.domElement.addEventListener('pointerup',event => {
        if (!down || down.id !== event.pointerId || down.moved || Math.hypot(event.clientX-down.x,event.clientY-down.y)>8) { down=null; return; }
        down=null;
        const rect=renderer.domElement.getBoundingClientRect();
        point.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);
        raycaster.setFromCamera(point,camera);
        const stairHit=raycaster.intersectObjects(stairMeshes.filter(mesh => mesh.parent.visible),false)[0];
        if(stairHit) { setFloor(1-floor); return; }
        const hit=raycaster.intersectObjects(meshes.filter(mesh => mesh.visible && mesh.parent.visible),false)[0];
        if(hit) openStand(hit.object.userData.stand);
      });
      const resize=() => { const {width,height}=container.getBoundingClientRect(); if(!width || !height) return; camera.aspect=width/height; camera.updateProjectionMatrix(); renderer.setSize(width,height,false); };
      new ResizeObserver(resize).observe(container); resize(); reset();
      renderer.setAnimationLoop(() => { if (!$('salon-plan').hidden) { controls.update(); renderer.render(scene,camera); } });
      mapApi = {
        update(filtered,selectedId) {
          const ids=new Set(filtered.map(s => s.id));
          groups.forEach((plan,index) => { plan.group.visible = index === floor; });
          for(const stand of stands) {
            stand.mesh.visible=stand.floor === floor;
            const isMatch=normalize(search.value) && ids.has(stand.id);
            stand.mesh.material.emissive.set(stand.id === selectedId ? '#405040' : isMatch ? '#2b351a' : '#000000');
          }
        },
        reset,
        orient,
        zoomIn() {
          const offset=camera.position.clone().sub(controls.target);
          offset.setLength(Math.max(controls.minDistance,offset.length()*.8));
          camera.position.copy(controls.target).add(offset); controls.update();
        }
      };
      mapApi.update(visibleStands(),selected);
    } catch (error) {
      console.error('Impossible de charger le plan 3D :',error);
      $('map-error').textContent = 'Le plan 3D est indisponible. Vérifie la compatibilité WebGL de ton navigateur. Tu peux toujours utiliser la liste des espaces.';
      $('map-error').hidden = false;
      $('reset').disabled = true; $('zoom-in').disabled = true; $('compass').disabled = true;
    }
  }
  function makeRelief(THREE,source,renderer,{palette=null,clip=null}={}) {
    const scale=Math.min(1,1100/source.width,1100/source.height);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(source.width*scale));
    canvas.height=Math.max(1,Math.round(source.height*scale));
    const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(source,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h), data=pixels.data;
    let clipping=null;
    if(clip) {
      const maskCanvas=document.createElement('canvas'); maskCanvas.width=w; maskCanvas.height=h;
      const maskContext=maskCanvas.getContext('2d');
      maskContext.beginPath();
      clip.forEach(([x,y],i) => i ? maskContext.lineTo(x*w,y*h) : maskContext.moveTo(x*w,y*h));
      maskContext.closePath(); maskContext.fill();
      clipping=maskContext.getImageData(0,0,w,h).data;
    }
    const mask=new Uint8Array(w*h);
    for(let i=0;i<mask.length;i++) {
      const p=i*4,r=data[p],g=data[p+1],b=data[p+2];
      if(data[p+3]<128 || (clipping && !clipping[p+3])) continue;
      if(palette) {
        mask[i]=palette.some(([pr,pg,pb]) => (r-pr)**2+(g-pg)**2+(b-pb)**2<32**2) ? 1 : 0;
      } else {
        const max=Math.max(r,g,b),min=Math.min(r,g,b);
        mask[i]=max>100 && max-min>55 && (max-min)/max>.28 ? 1 : 0;
      }
    }
    for(let y=0;y<h;y++) {
      let previous=-1;
      for(let x=0;x<w;x++) if(mask[y*w+x]) {
        if(previous>=0 && x-previous<=4) for(let j=previous+1;j<x;j++) mask[y*w+j]=1;
        previous=x;
      }
    }
    const queue=new Int32Array(w*h),visited=new Uint8Array(w*h);
    let components=0;
    const minimum=Math.max(16,Math.round(w*h*.000025));
    for(let start=0;start<mask.length;start++) {
      if(!mask[start] || visited[start]) continue;
      let head=0,tail=0; queue[tail++]=start; visited[start]=1;
      while(head<tail) {
        const p=queue[head++],x=p%w,y=Math.floor(p/w);
        const add=n => { if(mask[n] && !visited[n]) { visited[n]=1; queue[tail++]=n; } };
        if(x>0) add(p-1); if(x+1<w) add(p+1);
        if(y>0) add(p-w); if(y+1<h) add(p+w);
      }
      if(tail<minimum || (!palette && tail>w*h*.25)) {
        for(let i=0;i<tail;i++) mask[queue[i]]=0;
      } else components++;
    }
    if(!components) throw new Error('Aucun aplat coloré exploitable détecté. Essaie un plan plus net et coloré ou une autre page.');
    const width=18,depth=width*h/w,height=.30;
    const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    const group=new THREE.Group();
    const base=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
    base.rotation.x=-Math.PI/2; group.add(base);
    const topCanvas=document.createElement('canvas'); topCanvas.width=w; topCanvas.height=h;
    const topContext=topCanvas.getContext('2d');
    for(let i=0;i<mask.length;i++) if(!mask[i]) data[i*4+3]=0;
    topContext.putImageData(pixels,0,0);
    const topTexture=new THREE.CanvasTexture(topCanvas); topTexture.colorSpace=THREE.SRGBColorSpace;
    topTexture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    const top=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshBasicMaterial({map:topTexture,transparent:true,alphaTest:.5,side:THREE.DoubleSide}));
    top.rotation.x=-Math.PI/2; top.position.y=height; group.add(top);
    const positions=[],colors=[];
    function wall(ax,az,bx,bz,p) {
      const x1=(ax/w-.5)*width,x2=(bx/w-.5)*width,z1=(az/h-.5)*depth,z2=(bz/h-.5)*depth;
      positions.push(x1,0,z1,x2,0,z2,x2,height,z2, x1,0,z1,x2,height,z2,x1,height,z1);
      const color=new THREE.Color().setRGB(data[p]/255,data[p+1]/255,data[p+2]/255,THREE.SRGBColorSpace);
      for(let i=0;i<6;i++) colors.push(color.r,color.g,color.b);
    }
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=y*w+x; if(!mask[i]) continue;
      const p=i*4;
      if(!y || !mask[i-w]) wall(x,y,x+1,y,p);
      if(y===h-1 || !mask[i+w]) wall(x+1,y+1,x,y+1,p);
      if(!x || !mask[i-1]) wall(x,y+1,x,y,p);
      if(x===w-1 || !mask[i+1]) wall(x+1,y,x+1,y+1,p);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide})));
    return {group,components};
  }
  async function importPageCanvas(file,pageNumber) {
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    if(isPdf(file)) {
      const pdfjs=await import('pdfjs-dist/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc=pdfWorkerUrl;
      const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});
      try {
        const pdf=await task.promise;
        if(pageNumber>pdf.numPages) throw new Error(`Ce PDF contient ${pdf.numPages} page(s). Choisis une page existante.`);
        const page=await pdf.getPage(pageNumber),original=page.getViewport({scale:1});
        const viewport=page.getViewport({scale:Math.min(3,1600/Math.max(original.width,original.height))});
        canvas.width=Math.max(1,Math.ceil(viewport.width)); canvas.height=Math.max(1,Math.ceil(viewport.height));
        await page.render({canvasContext:ctx,viewport}).promise;
        page.cleanup();
      } finally { await task.destroy(); }
    } else {
      const url=URL.createObjectURL(file);
      try {
        const image=new Image(); image.src=url; await image.decode();
        if(image.naturalWidth*image.naturalHeight>40000000) throw new Error('Image trop grande : utilise une image de 40 mégapixels maximum.');
        const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
        canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
        canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
      } finally { URL.revokeObjectURL(url); }
    }
    return canvas;
  }
  let importCleanup=null,importGeneration=0,importSource=null,dragStart=null;
  function clearImport() {
    importGeneration++;
    if(importCleanup) { importCleanup(); importCleanup=null; }
    $('import-map').hidden=true;
    $('import-status').textContent='';
  }
  function resetImportSource() {
    clearImport(); importSource=null; $('import-crop').hidden=true;
  }
  $('salon-photo').addEventListener('change',resetImportSource);
  $('import-page').addEventListener('input',resetImportSource);
  const cropIds=['crop-x','crop-y','crop-w','crop-h'];
  function cropValues() { return cropIds.map(id => Number($(id).value)); }
  function setCrop(values) {
    const rounded=values.map(value => Math.round(value*100)/100);
    rounded[2]=Math.min(rounded[2],100-rounded[0]);
    rounded[3]=Math.min(rounded[3],100-rounded[1]);
    cropIds.forEach((id,i) => { $(id).value=Math.round(rounded[i]*100)/100; });
  }
  function validCrop() {
    const [x,y,w,h]=cropValues();
    return [x,y,w,h].every(Number.isFinite) && x>=0 && y>=0 && w>0 && h>0 && x+w<=100.001 && y+h<=100.001;
  }
  function drawCrop() {
    if(!importSource) return;
    const canvas=$('import-crop-canvas'),ctx=canvas.getContext('2d');
    ctx.drawImage(importSource,0,0);
    if(!validCrop()) return;
    const [x,y,w,h]=cropValues(),left=x*canvas.width/100,top=y*canvas.height/100;
    ctx.strokeStyle='#188446'; ctx.lineWidth=Math.max(2,canvas.width/400);
    ctx.strokeRect(left,top,w*canvas.width/100,h*canvas.height/100);
  }
  function installCrop(source) {
    importSource=source;
    const canvas=$('import-crop-canvas'); canvas.width=source.width; canvas.height=source.height;
    setCrop([0,0,100,100]); $('import-crop').hidden=false; drawCrop();
  }
  cropIds.forEach(id => $(id).addEventListener('input',() => { clearImport(); drawCrop(); }));
  $('crop-reset').addEventListener('click',() => { clearImport(); setCrop([0,0,100,100]); drawCrop(); });
  const cropCanvas=$('import-crop-canvas');
  function cropPoint(event) {
    const rect=cropCanvas.getBoundingClientRect();
    return [Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100))];
  }
  cropCanvas.addEventListener('pointerdown',event => {
    if(event.button!==0) return;
    event.preventDefault(); clearImport(); dragStart=cropPoint(event);
    cropCanvas.setPointerCapture(event.pointerId);
  });
  cropCanvas.addEventListener('pointermove',event => {
    if(!dragStart) return;
    const [x,y]=cropPoint(event),[sx,sy]=dragStart;
    setCrop([Math.min(x,sx),Math.min(y,sy),Math.abs(x-sx),Math.abs(y-sy)]); drawCrop();
  });
  function finishCrop(event) {
    if(!dragStart) return;
    dragStart=null;
    if(!validCrop() || cropValues()[2]<1 || cropValues()[3]<1) {
      setCrop([0,0,100,100]); drawCrop();
      $('import-status').textContent='Cadrage trop petit : trace une zone plus grande.';
    }
    if(cropCanvas.hasPointerCapture(event.pointerId)) cropCanvas.releasePointerCapture(event.pointerId);
  }
  cropCanvas.addEventListener('pointerup',finishCrop);
  cropCanvas.addEventListener('pointercancel',finishCrop);
  $('import-load').addEventListener('click',async () => {
    resetImportSource();
    const generation=importGeneration,file=$('salon-photo').files[0] || draftPhoto;
    const pageNumber=Number($('import-page').value);
    if(!file) { $('import-status').textContent='Choisis d’abord une image ou un PDF.'; return; }
    if(isPdf(file) && (!Number.isInteger(pageNumber) || pageNumber<1)) {
      $('import-status').textContent='Indique un numéro de page valide.'; return;
    }
    const button=$('import-load'); button.disabled=true; $('import-generate').disabled=true;
    $('import-status').textContent='Chargement du plan…';
    try {
      const source=await importPageCanvas(file,pageNumber);
      if(generation!==importGeneration) return;
      installCrop(source); $('import-status').textContent='Cadre un niveau puis crée son aperçu 3D.';
    } catch(error) {
      if(generation!==importGeneration) return;
      console.error('Chargement du plan impossible :',error);
      $('import-status').textContent=error.message || 'Impossible de charger le plan. Vérifie le fichier et la connexion.';
    } finally { button.disabled=false; $('import-generate').disabled=false; }
  });
  $('import-generate').addEventListener('click',async () => {
    clearImport();
    const generation=importGeneration,file=$('salon-photo').files[0] || draftPhoto;
    const pageNumber=Number($('import-page').value);
    if(!file) { $('import-status').textContent='Choisis d’abord une image ou un PDF.'; return; }
    if(isPdf(file) && (!Number.isInteger(pageNumber) || pageNumber<1)) {
      $('import-status').textContent='Indique un numéro de page valide.'; return;
    }
    if(importSource && !validCrop()) {
      $('import-status').textContent='Le cadrage doit rester dans le plan et avoir une largeur et une hauteur positives.'; return;
    }
    const button=$('import-generate'); button.disabled=true; $('import-load').disabled=true;
    $('import-status').textContent='Analyse du plan en cours…';
    let renderer=null,controls=null,observer=null,scene=null;
    const dispose=() => {
      observer?.disconnect(); controls?.dispose();
      if(scene) scene.traverse(object => {
        object.geometry?.dispose();
        if(object.material) {
          const materials=Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => { material.map?.dispose(); material.dispose(); });
        }
      });
      if(renderer) { renderer.setAnimationLoop(null); renderer.dispose(); renderer.domElement.remove(); }
    };
    try {
      const [THREE,controlsModule,source]=await Promise.all([
        import('three'),import('three/addons/controls/OrbitControls.js'),importSource || importPageCanvas(file,pageNumber)
      ]);
      if(generation!==importGeneration) return;
      if(!importSource) installCrop(source);
      const [x,y,w,h]=cropValues(),canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(source.width*w/100)); canvas.height=Math.max(1,Math.round(source.height*h/100));
      canvas.getContext('2d').drawImage(source,source.width*x/100,source.height*y/100,source.width*w/100,source.height*h/100,0,0,canvas.width,canvas.height);
      const container=$('import-map'); container.hidden=false;
      scene=new THREE.Scene(); scene.background=new THREE.Color('#f1f2f2');
      const camera=new THREE.PerspectiveCamera(38,1,.1,160);
      renderer=new THREE.WebGLRenderer({antialias:true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2)); renderer.outputColorSpace=THREE.SRGBColorSpace;
      container.append(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xffffff,0x829783,2.4));
      const light=new THREE.DirectionalLight(0xffffff,2); light.position.set(-5,15,8); scene.add(light);
      const result=makeRelief(THREE,canvas,renderer);
      scene.add(result.group);
      controls=new controlsModule.OrbitControls(camera,renderer.domElement);
      controls.enableDamping=true; controls.screenSpacePanning=false;
      controls.mouseButtons.LEFT=THREE.MOUSE.PAN; controls.mouseButtons.RIGHT=THREE.MOUSE.ROTATE;
      controls.touches.ONE=THREE.TOUCH.PAN; controls.touches.TWO=THREE.TOUCH.DOLLY_ROTATE;
      controls.minDistance=2; controls.maxDistance=80; controls.maxPolarAngle=Math.PI/2.3;
      const resize=() => {
        const {width,height}=container.getBoundingClientRect(); if(!width || !height) return;
        camera.aspect=width/height; camera.updateProjectionMatrix(); renderer.setSize(width,height,false);
      };
      observer=new ResizeObserver(resize); observer.observe(container); resize();
      const distance=Math.min(70,Math.max(28,30/Math.max(camera.aspect,.45)));
      camera.position.set(0,distance*.82,distance*.57); controls.update();
      renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene,camera); });
      importCleanup=dispose;
      $('import-status').textContent=`${result.components} zone(s) colorée(s) détectée(s). Résultat approximatif : vérifie les contours et les zones manquantes.`;
    } catch(error) {
      dispose();
      if(generation!==importGeneration) return;
      $('import-map').hidden=true;
      console.error('Aperçu 3D du plan impossible :',error);
      $('import-status').textContent=error.message || 'Impossible de créer l’aperçu. Vérifie le fichier, le réseau et WebGL.';
    } finally { button.disabled=false; $('import-load').disabled=false; }
  });
  let palaisMapStarted=false, montreuilMapStarted=false;
  function showEdition(edition) {
    const choices={2026:['salon-plan','SLPJ - Montreuil 2026'],2025:['salon-2025','SLPJ - Montreuil 2025'],lyon:['salon-lyon-2027','Quais du Polar - Lyon 2027']};
    const [active,label]=choices[edition];
    for (const [id] of Object.values(choices)) {
      $(id).hidden=id!==active;
      const link=salonMenu.querySelector(`a[href="#${id}"]`);
      if (id===active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    $('itinerary-2026').hidden=edition!==2026;
    $('itinerary-lyon-2027').hidden=edition!=='lyon';
    $('notice-2026').hidden=edition!==2026;
    salonMenu.querySelector('.salon-menu-label').textContent=`Salons · ${label}`;
    if (edition==='lyon' && !palaisMapStarted) {
      palaisMapStarted=true;
      initPalaisMap(lyonItinerary.add);
    }
    if (edition===2026 && !montreuilMapStarted) {
      montreuilMapStarted=true;
      initMap();
    }
  }
  salonMenu.querySelector('a[href="#salon-plan"]').addEventListener('click',() => showEdition(2026));
  salonMenu.querySelector('a[href="#salon-2025"]').addEventListener('click',() => showEdition(2025));
  salonMenu.querySelector('a[href="#salon-lyon-2027"]').addEventListener('click',() => showEdition('lyon'));
  salonMenu.querySelector('a[href="#itinerary-title"]').addEventListener('click',() => showEdition(2026));
  window.addEventListener('hashchange',() => {
    if(location.hash==='#salon-2025') showEdition(2025);
    if(location.hash==='#salon-lyon-2027') showEdition('lyon');
    if(location.hash==='#salon-plan' || location.hash==='#itinerary-title') showEdition(2026);
  });
  showEdition(location.hash==='#salon-2025' ? 2025 : ['#salon-plan','#itinerary-title'].includes(location.hash) ? 2026 : 'lyon');
