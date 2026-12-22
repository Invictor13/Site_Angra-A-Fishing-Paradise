import { CanvasTexture, CircleGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Shape, SRGBColorSpace, Vector3 } from 'three';

export function createGps(scene) {
  const model = new Group();
  model.name = 'GPS de mão';
  const outline = new Shape();
  const w = .036, h = .063, r = .009;
  outline.moveTo(-w + r, -h);
  outline.lineTo(w - r, -h); outline.quadraticCurveTo(w,-h,w,-h+r);
  outline.lineTo(w,h-r); outline.quadraticCurveTo(w,h,w-r,h);
  outline.lineTo(-w+r,h); outline.quadraticCurveTo(-w,h,-w,h-r);
  outline.lineTo(-w,-h+r); outline.quadraticCurveTo(-w,-h,-w+r,-h);
  const shell = new Mesh(new ExtrudeGeometry(outline, {
    depth:.014, bevelEnabled:true, bevelSegments:3, bevelSize:.003, bevelThickness:.003, steps:1,
  }), new MeshStandardMaterial({color:0x304744, roughness:.78}));
  shell.position.z = -.010;
  model.add(shell);

  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 248;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const screen = new Mesh(new PlaneGeometry(.059,.068), new MeshBasicMaterial({map:texture, toneMapped:false}));
  screen.position.set(0,.018,.0075);
  model.add(screen);
  const button = new Mesh(new CircleGeometry(.0085,20), new MeshStandardMaterial({color:0xc6bb8c,roughness:.7}));
  button.position.set(.014,-.044,.0075);
  model.add(button);
  scene.add(model);
  const dir = new Vector3();
  let repaint = 0;

  function update(dt, camera, chart, drift, bob, lift, lookDown) {
    model.position.set(.103+drift,-.071+bob-lift+.058*lookDown,-.34).applyMatrix4(camera.matrixWorld);
    model.quaternion.copy(camera.quaternion);
    model.rotateX(-.24);
    model.rotateY(-.12);
    model.updateMatrixWorld(true);
    repaint -= dt;
    if (repaint > 0) return;
    repaint = .15;
    const guide = chart?.guidance(camera);
    camera.getWorldDirection(dir);
    const heading = Math.atan2(dir.x, -dir.z);
    ctx.fillStyle = '#d1e2be'; ctx.fillRect(0,0,192,248);
    ctx.fillStyle = '#224038'; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(guide ? guide.target.name : 'NORTE',96,33,182);
    ctx.save(); ctx.translate(96,114); ctx.rotate(guide?.turn ?? -heading);
    ctx.beginPath(); ctx.moveTo(0,-52); ctx.lineTo(28,30); ctx.lineTo(0,16);
    ctx.lineTo(-28,30); ctx.closePath(); ctx.fill(); ctx.restore();
    const degrees = (Math.round(heading * 180 / Math.PI) + 360) % 360;
    ctx.fillText(guide ? guide.arrived ? 'Chegou' : Math.round(guide.distance)+' m' : degrees+'°',96,196);
    ctx.font = '18px monospace';
    ctx.fillText(Math.round(camera.position.x)+' / '+Math.round(-camera.position.z)+' m',96,228);
    texture.needsUpdate = true;
  }
  return {model,update};
}

