const rooms = [
  {
    id: 'atrium', floor: 0, name: 'Atrium', x: -7.5, z: 0, width: 3, depth: 4,
    description: 'Hall du Palais. Les accès et les circulations ne sont pas représentés.'
  },
  {
    id: 'corbeille', floor: 0, name: 'Salle de la Corbeille', x: 0, z: 0, width: 10, depth: 4.5,
    description: 'En 2026, la Grande Librairie et ses libraires partenaires occupaient cette salle. Leur disposition et leur présence en 2027 restent à confirmer.'
  },
  {
    id: 'agents', floor: 0, name: 'Agents de Change', x: 7.5, z: 0, width: 3, depth: 4,
    description: 'Salle permanente du rez-de-chaussée. Son utilisation pour le festival en 2027 reste à confirmer.'
  },
  {
    id: 'ampere', floor: 1, name: 'Salle Ampère', x: -7.5, z: 0, width: 3, depth: 4,
    description: 'Salle du premier étage, utilisée pour des conférences du festival en 2026. Programmation 2027 à confirmer.'
  },
  {
    id: 'jacquard', floor: 1, name: 'Salle Jacquard', x: 7.5, z: 0, width: 3, depth: 4,
    description: 'Salle permanente du premier étage. Son utilisation pour le festival en 2027 reste à confirmer.'
  },
  {
    id: 'lumiere', floor: 1, name: 'Salle Lumière', x: 0, z: -4.5, width: 4, depth: 2,
    description: 'En 2026, le palier de cette salle accueillait une librairie jeunesse. Utilisation en 2027 à confirmer.'
  },
  {
    id: 'garnier', floor: 1, name: 'Salle Tony Garnier', x: 0, z: 4.5, width: 4, depth: 2,
    description: 'Salle du premier étage, utilisée pour des conférences du festival en 2026. Programmation 2027 à confirmer.'
  }
];

export async function initPalaisMap(addToItinerary) {
  const $ = id => document.getElementById(id);
  const list = $('palais-rooms'), container = $('palais-map');
  let floor = 0, selected = null, renderedFloor = null, updateScene = () => {};

  function render() {
    if (renderedFloor !== floor) {
      list.replaceChildren();
      for (const room of rooms.filter(item => item.floor === floor)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.roomId = room.id;
        button.className = 'stand-item';
        button.textContent = room.name;
        button.addEventListener('click', () => select(room));
        list.append(button);
      }
      renderedFloor = floor;
    }
    list.querySelectorAll('button').forEach(button => {
      const active = selected?.id === button.dataset.roomId;
      button.classList.toggle('selected', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $('palais-detail-title').textContent = selected?.name ?? 'Choisis une salle';
    $('palais-detail-text').textContent = selected?.description ?? 'Sélectionne un volume ou une salle dans la liste.';
    $('palais-add').disabled = !selected;
    document.querySelectorAll('[data-palais-floor]').forEach(button =>
      button.setAttribute('aria-pressed', String(Number(button.dataset.palaisFloor) === floor)));
    $('palais-floor-label').textContent = `${floor === 0 ? 'Rez-de-chaussée' : '1er étage'} · maquette indicative`;
    updateScene(floor, selected?.id);
  }

  function select(room) {
    selected = room;
    render();
  }

  document.querySelectorAll('[data-palais-floor]').forEach(button => button.addEventListener('click', () => {
    floor = Number(button.dataset.palaisFloor);
    selected = null;
    render();
  }));
  $('palais-add').addEventListener('click', () => {
    if (selected) {
      addToItinerary(`Palais de la Bourse — ${selected.name}`);
      $('lyon-itinerary-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  render();

  try {
    const THREE = await import('three');
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f1f2f2');
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.append(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.screenSpacePanning = false;
    controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = THREE.TOUCH.PAN;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.minDistance = 10;
    controls.maxDistance = 80;
    controls.maxPolarAngle = Math.PI / 2.3;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x829783, 2.4));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(-5, 15, 8);
    scene.add(light);

    const groups = [new THREE.Group(), new THREE.Group()];
    groups.forEach(group => {
      scene.add(group);
      const base = new THREE.Mesh(new THREE.BoxGeometry(19, .3, 12), new THREE.MeshStandardMaterial({ color: '#d8d8ca' }));
      base.position.y = -.15;
      group.add(base);
    });
    const court = new THREE.Mesh(new THREE.BoxGeometry(10, .03, 4.5), new THREE.MeshStandardMaterial({ color: '#aeb8ac' }));
    court.position.y = .02;
    groups[1].add(court);

    const meshes = [];
    for (const room of rooms) {
      const geometry = new THREE.BoxGeometry(room.width, .6, room.depth);
      const material = new THREE.MeshStandardMaterial({ color: room.id === 'corbeille' ? '#b76551' : '#688d78', roughness: .85 });
      const block = new THREE.Mesh(geometry, material);
      block.position.set(room.x, .3, room.z);
      block.userData.room = room;
      block.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: '#435b50' })));
      const canvas = document.createElement('canvas');
      canvas.width = 1024; canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Dessin des étiquettes indisponible.');
      context.font = '600 94px system-ui, sans-serif';
      context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = '#ffffff';
      context.fillText(room.name, 512, 128, 960);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const labelWidth = Math.min(room.width * .9, room.depth * 3);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(labelWidth, labelWidth / 4),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
      label.rotation.x = -Math.PI / 2;
      label.position.y = .305;
      block.add(label);
      groups[room.floor].add(block);
      meshes.push(block);
    }
    updateScene = (activeFloor, selectedId) => {
      groups.forEach((group, index) => { group.visible = index === activeFloor; });
      meshes.forEach(mesh => mesh.material.emissive.set(mesh.userData.room.id === selectedId ? '#344a35' : '#000000'));
    };
    const reset = () => {
      controls.enableDamping = false;
      controls.target.set(0, 0, 0);
      const distance = Math.min(70, Math.max(28, 30 / Math.max(camera.aspect, .45)));
      camera.position.set(0, distance * .82, distance * .57);
      controls.update();
      controls.enableDamping = true;
    };
    $('palais-reset').addEventListener('click', reset);
    $('palais-zoom').addEventListener('click', () => {
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(Math.max(controls.minDistance, offset.length() * .8));
      camera.position.copy(controls.target).add(offset);
      controls.update();
    });
    const raycaster = new THREE.Raycaster(), point = new THREE.Vector2();
    let down = null;
    renderer.domElement.addEventListener('pointerdown', event => {
      down = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
    });
    renderer.domElement.addEventListener('pointercancel', () => { down = null; });
    renderer.domElement.addEventListener('pointerup', event => {
      if (!down || down.id !== event.pointerId || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) { down = null; return; }
      down = null;
      const rect = renderer.domElement.getBoundingClientRect();
      point.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(point, camera);
      const hit = raycaster.intersectObjects(meshes.filter(mesh => mesh.parent.visible), false)[0];
      if (hit) select(hit.object.userData.room);
    });
    const resize = () => {
      const { width, height } = container.getBoundingClientRect();
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    new ResizeObserver(resize).observe(container);
    resize(); reset(); render();
    renderer.setAnimationLoop(() => {
      if (!$('salon-lyon-2027').hidden) { controls.update(); renderer.render(scene, camera); }
    });
  } catch (error) {
    console.error('Maquette du Palais indisponible :', error);
    $('palais-map-error').textContent = 'La maquette 3D est indisponible. Tu peux toujours utiliser la liste des salles.';
    $('palais-map-error').hidden = false;
    $('palais-reset').disabled = true;
    $('palais-zoom').disabled = true;
  }
}
