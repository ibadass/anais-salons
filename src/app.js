import './plan-donnees.js';
import './offline.js';
import { createItineraryPanel } from './itinerary-panel.js';
import { createItineraryStorage, montreuilKey, lyonKey, montreuilSalonId, lyonSalonId, validMontreuil, validLyon } from './itinerary-storage.js';
import { createFavoritesStorage } from './carnet.js';
import { initPersonalSalons } from './personal-salons.js';
import { clearLocalData, currentSummary, exportBackup, inspectBackup, isEmptyData, markBackupDownloaded, readCurrentData, restoreBackup, summarize } from './backup.js';
import { onDataChange, onReminderChange, reminderDue, snoozeReminder } from './backup-reminder.js';
import { initAuth, serverMode } from './auth.js';
import { createCloudSync } from './cloud-sync.js';
import { initPalaisMap, palaisRef, palaisRoomByName, palaisRoomByRef, palaisRoomPrefix } from './palais-map.js';
import { isPdf, renderPlanPage } from './plan-render.js';
import { initDream } from './dream.js';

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
  const dream=initDream();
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
  const montreuilPanel = createItineraryPanel({
    container: $('itinerary-2026'), storage: createItineraryStorage(montreuilKey, validMontreuil, true),
    favoritesStorage: createFavoritesStorage(montreuilSalonId), idField: 'key', titleId: 'itinerary-title',
    salonName: 'SLPJ - Montreuil 2026', legacyCleanup: true, printTarget: $('print-sheet'), initialDay: '2026-11-28',
    intro: 'Organise ta journée à Montreuil. Aucun trajet n’est calculé.',
    days: () => Array.from({ length: 6 }, (_, index) => ({ value: `2026-11-${25 + index}`, label: `${25 + index} novembre 2026` })),
    refOf: step => step.standId ? `${step.floor}:${step.standId}` : null,
    reference: step => step.standId ? `Repère ${step.standId} · Niveau ${step.floor}` : null,
    canLocate: ref => stands.some(stand => `${stand.floor}:${stand.id}` === ref),
    showRef: ref => {
      const stand = stands.find(item => `${item.floor}:${item.id}` === ref);
      if (stand) { setFloor(stand.floor); openStand(stand); }
    },
    stepFromRef: (ref, date) => {
      const [floorText, ...id] = ref.split(':'), standId = id.join(':'), floorNumber = Number(floorText);
      return { stepId: JSON.stringify([date, floorNumber, standId, null, null]), floor: floorNumber, standId };
    },
    onMarksChange: () => { if (stands.length) renderList(); }
  });
  const standRef = stand => `${stand.floor}:${stand.id}`;
  async function addToItinerary(stand) {
    const date = selectedDay;
    montreuilPanel.setDay(date);
    const result = await montreuilPanel.add({
      date, name: stand.name, stepId: JSON.stringify([date, stand.floor, stand.id, null, null]), floor: stand.floor, standId: stand.id
    });
    const feedback = result === 'error' ? 'Impossible d’ajouter cette étape.' : result === 'saved' ? 'Étape ajoutée.' : 'Cette étape figure déjà dans cette journée.';
    $('sheet-feedback').textContent = `${feedback} Consulte « Mon itinéraire » sous le plan.`;
  }
  $('add-stand').addEventListener('click', () => addToItinerary(selectedStand));
  $('add-favorite').addEventListener('click', async () => {
    const { result, favorite } = await montreuilPanel.toggleFavorite({ ref: standRef(selectedStand), name: selectedStand.name });
    $('sheet-feedback').textContent = result === 'error' ? 'Impossible de modifier les favoris.' : favorite ? 'Ajouté aux favoris.' : 'Retiré des favoris.';
    updateFavoriteButton();
  });
  function updateFavoriteButton() {
    $('add-favorite').textContent = selectedStand && montreuilPanel.isFavorite(standRef(selectedStand)) ? '★ Retirer des favoris' : '☆ Ajouter aux favoris';
  }
  const importFile = () => $('import-file').files[0] || personal?.currentPlan() || null;

  $('backup-export').addEventListener('click',async () => {
    const button=$('backup-export');
    button.disabled=true;
    try {
      const text=await exportBackup();
      const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      const link=document.createElement('a');
      link.href=url; link.download='anais-salons-sauvegarde.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(url),60000);
      markBackupDownloaded();
      $('backup-status').textContent='Sauvegarde préparée. Conserve ce fichier en lieu sûr.';
    } catch (error) {
      console.error('Sauvegarde impossible :',error);
      $('backup-status').textContent=`Sauvegarde impossible : ${error.message}`;
    } finally { button.disabled=false; }
  });
  async function refreshViews() {
    const refreshed=await Promise.all([montreuilPanel.refreshAll(),lyonPanel.refreshAll(),personal ? personal.reload() : true]);
    return !refreshed.some(result => Array.isArray(result) ? result.some(item => !item) : !result);
  }
  $('backup-restore').addEventListener('click',async () => {
    const input=$('backup-file'), file=input.files[0];
    if (!file) { $('backup-status').textContent='Choisis un fichier de sauvegarde.'; return; }
    const button=$('backup-restore');
    button.disabled=true;
    let restored=false;
    try {
      const incoming=summarize(await inspectBackup(file)), existing=await currentSummary();
      const message=['Cette sauvegarde contient :',...incoming.map(line => `• ${line}`),'','Ce navigateur contient actuellement et sera remplacé :',...existing.map(line => `• ${line}`),'','Remplacer les données de ce navigateur ? Les modifications non enregistrées seront perdues. Ferme les autres onglets de l’application avant de continuer.'].join('\n');
      if (!confirm(message)) { $('backup-status').textContent='Restauration annulée : rien n’a été modifié.'; return; }
      await restoreBackup(file);
      restored=true;
      cloud?.markChanged();
      if (!await refreshViews()) throw new Error('Recharge la page pour afficher les données.');
      input.value='';
      $('backup-status').textContent='Sauvegarde restaurée dans ce navigateur.';
    } catch (error) {
      console.error('Restauration impossible :',error);
      $('backup-status').textContent=restored
        ? `Données restaurées, mais affichage non actualisé : ${error.message}`
        : `Restauration impossible : ${error.message}`;
    } finally { button.disabled=false; }
  });
  const reminder=$('backup-reminder');
  function updateReminder() { reminder.hidden=!reminderDue(); }
  $('backup-reminder-later').addEventListener('click',() => { snoozeReminder(); });
  onReminderChange(updateReminder);
  window.addEventListener('storage',updateReminder);
  updateReminder();

  function visibleStands() {
    const query = normalize(search.value);
    return stands.filter(s => s.floor === floor && normalize(`${s.name} ${s.id}`).includes(query));
  }
  function standMarks(stand) {
    const marks = montreuilPanel.marks(), ref = standRef(stand);
    return { favorite: marks.favorites.has(ref), planned: marks.planned.has(ref) };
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
      const {favorite,planned} = standMarks(stand);
      button.type = 'button'; button.className = `stand-item${selected === stand.id ? ' selected' : ''}${favorite ? ' is-favorite' : ''}${planned ? ' is-planned' : ''}`;
      button.dataset.standId=stand.id;
      button.setAttribute('aria-label',`${stand.name}, repère ${stand.id}, niveau ${stand.floor}${favorite ? ', favori' : ''}${planned ? ', dans ta journée' : ''}`);
      const icon = document.createElement('span'); icon.className = 'stand-icon'; icon.style.backgroundColor = stand.color; icon.textContent = stand.id;
      const info = document.createElement('span'); info.className = 'stand-info';
      const name = document.createElement('strong'); name.textContent = `${favorite ? '★ ' : ''}${stand.name}`;
      const sub = document.createElement('small'); sub.textContent = `Repère ${stand.id} · Niveau ${stand.floor}${planned ? ' · Dans ta journée' : ''}`;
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
    selectedDay = montreuilPanel.getDay() ?? selectedDay;
    $('sheet-feedback').textContent = '';
    updateFavoriteButton();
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
    $('map-floor').textContent = `Niveau ${floor}`;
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
            const marks=standMarks(stand);
            stand.mesh.material.emissive.set(stand.id === selectedId ? '#405040' : marks.planned ? '#1d4f6e' : marks.favorite ? '#6b5412' : isMatch ? '#2b351a' : '#000000');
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
    return (await renderPlanPage(file,pageNumber)).canvas;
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
  $('import-file').addEventListener('change',() => {
    const file=$('import-file').files[0];
    if (file && ((!file.type.startsWith('image/') && !isPdf(file)) || file.size>10*1024*1024)) {
      $('import-file').value=''; resetImportSource();
      $('import-status').textContent='Choisis une image ou un PDF de 10 Mo maximum.'; return;
    }
    resetImportSource();
  });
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
    const generation=importGeneration,file=importFile();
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
    const generation=importGeneration,file=importFile();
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
  let palaisMapStarted=false, montreuilMapStarted=false, palaisApi=null, personal=null;
  const palaisFloorLabel=room => room.floor===0 ? 'Rez-de-chaussée' : '1er étage';
  const lyonRefOf=step => step.ref ?? (palaisRoomByName(step.name) ? palaisRef(palaisRoomByName(step.name)) : null);
  const lyonPanel=createItineraryPanel({
    container:$('itinerary-lyon-2027'), storage:createItineraryStorage(lyonKey,validLyon), favoritesStorage:createFavoritesStorage(lyonSalonId),
    idField:'id', titleId:'lyon-itinerary-title', salonName:'Quais du Polar 2027', legacyCleanup:true, printTarget:$('print-sheet'),
    intro:'Organise ta journée. Trajets non calculés · Horaires à vérifier.',
    days:() => [['2027-04-02','2 avril 2027'],['2027-04-03','3 avril 2027'],['2027-04-04','4 avril 2027']].map(([value,label]) => ({value,label})),
    quickAdds:['Palais de la Bourse','Hôtel de Ville','Chapelle de la Trinité'].map(name => ({label:name,name})),
    refOf:lyonRefOf,
    reference:step => { const room=palaisRoomByRef(lyonRefOf(step)); return room ? `${palaisFloorLabel(room)} du Palais · maquette indicative` : null; },
    canLocate:ref => !!palaisRoomByRef(ref),
    showRef:ref => { showEdition('lyon'); palaisApi?.showRoom(palaisRoomByRef(ref).id); },
    stepFromRef:ref => { const room=palaisRoomByRef(ref); return room ? {name:`${palaisRoomPrefix}${room.name}`} : {}; },
    onMarksChange:() => palaisApi?.refreshMarks()
  });
  function showEdition(edition,personalName=null) {
    const choices={2026:['salon-plan','SLPJ - Montreuil 2026'],2025:['salon-2025','SLPJ - Montreuil 2025'],lyon:['salon-lyon-2027','Quais du Polar - Lyon 2027'],personal:['salon-personal',personalName]};
    const [active,label]=choices[edition] ?? [null,'Mes salons'];
    for (const [id] of Object.values(choices)) {
      $(id).hidden=id!==active;
      const link=salonMenu.querySelector(`a[href="#${id}"]`);
      if (!link) continue;
      if (id===active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    $('itinerary-2026').hidden=edition!==2026;
    $('itinerary-lyon-2027').hidden=edition!=='lyon';
    $('itinerary-personal').hidden=edition!=='personal';
    $('accueil').hidden=edition!=='home';
    $('notice-2026').hidden=edition!==2026;
    personal?.setActive(edition==='personal');
    salonMenu.querySelector('.salon-menu-label').textContent=edition==='home' ? label : `Salons · ${label}`;
    if (edition==='lyon' && !palaisMapStarted) {
      palaisMapStarted=true;
      initPalaisMap((name,options) => lyonPanel.add({name,...options}),{
        toggleFavorite:room => lyonPanel.toggleFavorite({ref:palaisRef(room),name:`${palaisRoomPrefix}${room.name}`}),
        marks:() => lyonPanel.marks(),
        onReady:api => { palaisApi=api; }
      });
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
  salonMenu.querySelector('a[href="#lyon-itinerary-title"]').addEventListener('click',() => showEdition('lyon'));
  document.querySelectorAll('.featured-salons a').forEach(link => link.addEventListener('click', () => {
    showEdition(link.hash === '#salon-plan' ? 2026 : link.hash === '#salon-2025' ? 2025 : 'lyon');
  }));
  document.querySelector('.home-link').addEventListener('click', () => showEdition('home'));
  const personalHashId=() => location.hash.startsWith('#personal-') && location.hash!=='#personal-itinerary-title' ? location.hash.slice('#personal-'.length) : null;
  window.addEventListener('hashchange',() => {
    if(['','#accueil','#new-salon-title'].includes(location.hash)) showEdition('home');
    if(location.hash==='#salon-2025') showEdition(2025);
    if(['#salon-lyon-2027','#lyon-itinerary-title'].includes(location.hash)) showEdition('lyon');
    if(location.hash==='#salon-plan' || location.hash==='#itinerary-title') showEdition(2026);
    const id=personalHashId();
    if(id && personal?.has(id)) personal.open(id);
  });
  showEdition(location.hash==='#salon-2025' ? 2025 : ['#salon-plan','#itinerary-title'].includes(location.hash) ? 2026 : ['#salon-lyon-2027','#lyon-itinerary-title'].includes(location.hash) ? 'lyon' : 'home');
  initPersonalSalons({
    menu:salonMenu,
    onChange:salons => dream.setPersonalSalons(salons),
    onOpen:salon => showEdition('personal',salon.name),
    onManage:() => { $('accueil').hidden=false; },
    onClose:() => { showEdition('home'); $('new-salon-title').scrollIntoView?.({block:'start'}); }
  }).then(api => {
    personal=api;
    personalReady=true;
    startCloud();
    const id=personalHashId();
    if(id && api.has(id)) api.open(id);
  }).catch(error => {
    console.error('Initialisation des salons personnels impossible :',error);
    $('salon-status').textContent='Impossible de lire les salons personnels dans ce navigateur.';
  });

  // Comptes et synchronisation : uniquement avec le serveur local (http://127.0.0.1:4177).
  let cloud=null, authenticated=false, personalReady=false;
  function startCloud() { if (cloud && authenticated && personalReady) cloud.start(); }
  if (serverMode()) {
    $('storage-notice').textContent='Tes données sont enregistrées sur cet appareil puis synchronisées avec le serveur local, partagé par les deux comptes autorisés. Elles ne sont pas chiffrées par l’application. Se déconnecter efface les données de cet appareil.';
    $('salons-intro').textContent='Choisis un salon pour préparer ta visite. Tes salons sont partagés avec l’autre compte.';
    $('plan-privacy').textContent='Le plan est enregistré dans ce navigateur et synchronisé avec le serveur local, donc visible des deux comptes. Tu es responsable de vérifier son édition et tes droits d’utilisation.';
    cloud=createCloudSync({
      data:{
        exportText:exportBackup,
        restoreText:text => restoreBackup(new Blob([text]),{fromSync:true}),
        readData:readCurrentData,
        isEmpty:isEmptyData
      },
      chooseWinner:async ({localData,remoteText,remoteMeta,hadLocalChanges}) => {
        const list=lines => lines.map(line => `• ${line}`).join('\n');
        const remote=summarize(await inspectBackup(new Blob([remoteText])));
        const details=`Cet appareil${hadLocalChanges ? ' (avec des modifications non synchronisées)' : ''} :\n${list(summarize(localData))}\n\nServeur${remoteMeta.updatedBy ? ` (dernière modification par ${remoteMeta.updatedBy})` : ''} :\n${list(remote)}`;
        if (confirm(`Les données de cet appareil et celles du serveur diffèrent.\n\n${details}\n\nGarder les données de CET APPAREIL ? Elles remplaceront celles du serveur, pour tout le monde.`)) return 'local';
        if (confirm('Utiliser les données du SERVEUR ? Elles remplaceront celles de cet appareil, qui seront perdues.\n\nAnnuler pour décider plus tard : rien ne sera modifié.')) return 'remote';
        return null;
      },
      onApplied:refreshViews,
      onStatus:({message}) => { $('sync-status').textContent=message; },
      onAuthRequired:() => window.dispatchEvent(new Event('anais-auth-required'))
    });
    onDataChange(() => cloud.markChanged());
    $('sync-retry').addEventListener('click',() => cloud.retry());
    const auth=initAuth({onAuthenticated:() => { authenticated=true; startCloud(); }});
    $('auth-logout').addEventListener('click',async () => {
      const button=$('auth-logout');
      button.disabled=true;
      try {
        await cloud.sync();
        if (cloud.isDirty() && !confirm('Certaines modifications de cet appareil ne sont pas encore synchronisées. Se déconnecter les effacera définitivement. Continuer ?')) return;
        cloud.stop();
        authenticated=false;
        await clearLocalData();
        cloud.reset();
        try { await auth.logout(); } catch (error) { console.error('Déconnexion du serveur impossible :',error); auth.forget(); }
        location.reload();
      } catch (error) {
        console.error('Déconnexion impossible :',error);
        $('sync-status').textContent=`Déconnexion impossible : ${error.message}`;
      } finally { button.disabled=false; }
    });
  }
