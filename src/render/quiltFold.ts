import * as T from 'three';

// A curved quilt passes the lens. Its middle hides the set change at 4.9 s.
export function makeQuiltFold(scene: T.Scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const colors = ['#286664','#963d42','#d29a51','#355466','#92484e','#426955'];
  const stitch = (x: number,y: number,w: number,h: number) => {
    c.setLineDash([12,9]); c.lineWidth = 3; c.strokeStyle = '#ffe2ae';
    c.strokeRect(x+10,y+10,w-20,h-20); c.setLineDash([]);
  };
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
    c.save(); c.translate(i*256,j*256);
    c.fillStyle = colors[(i+j*2)%6]; c.fillRect(0,0,256,256);
    c.strokeStyle = '#24162866'; c.lineWidth = 9; c.strokeRect(0,0,256,256);
    stitch(0,0,256,256);
    c.translate(128,128);
    c.fillStyle = '#f9dcab';
    for (let k = 0; k < 8; k++) {
      c.rotate(Math.PI/4);
      c.beginPath(); c.ellipse(0,-43,12,29,0,0,Math.PI*2); c.fill();
    }
    c.fillStyle = '#d58131'; c.beginPath(); c.arc(0,0,23,0,Math.PI*2); c.fill();
    c.restore();
  }
  c.save(); c.translate(768,512); c.rotate(-0.085);
  c.fillStyle='#22394b'; c.fillRect(-207,-194,414,388);
  stitch(-207,-194,414,388);
  c.fillStyle='#804026'; c.fillRect(-153,-147,306,294);
  for (const x of [-131,10]) for (const y of [-125,10]) {
    c.fillStyle = '#ffcb65'; c.fillRect(x,y,121,115);
    c.fillStyle = '#ffe59c'; c.fillRect(x+5,y+5,111,105);
  }
  c.restore();
  for(let y=0;y<1024;y+=4) {
    c.fillStyle='#160e2130'; c.fillRect(0,y,1536,1);
    c.fillStyle='#fffad025'; c.fillRect(0,y+1,1536,1);
  }
  for(let x=0;x<1536;x+=5) {
    c.fillStyle='#160e2126'; c.fillRect(x,0,1,1024);
    c.fillStyle='#fffad01c'; c.fillRect(x+1,0,1,1024);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const geo = new T.PlaneGeometry(1,1,64,72);
  const mat = new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:true});
  const sheet = new T.Mesh(geo,mat);
  sheet.frustumCulled = false; sheet.renderOrder = 9999; sheet.visible = false;
  scene.add(sheet);
  const {position,uv} = geo.attributes;
  const color = new T.BufferAttribute(new Float32Array(position.count*3),3);
  geo.setAttribute('color',color);
  return (camera: T.OrthographicCamera, seconds: number) => {
    sheet.visible = seconds > 3.82 && seconds < 5.98;
    if (!sheet.visible) return;
    const phase = (seconds - 4.9)/1.08;
    const width = (camera.right-camera.left)/camera.zoom;
    const height = (camera.top-camera.bottom)/camera.zoom;
    sheet.quaternion.copy(camera.quaternion);
    sheet.position.copy(camera.position);
    sheet.translateZ(-2);
    const h = Math.max(height*1.28,width*0.74);
    for (let i=0;i<position.count;i++) {
      const x=uv.getX(i)-0.5, y=uv.getY(i)-0.5;
      const edge = Math.max(0, (Math.abs(y)-0.37)/0.13);
      const wave = Math.sin(x*8+phase*3);
      const roll = Math.sin(edge*1.57);
      const bend = y - Math.sign(y)*0.06*edge*edge;
      position.setXYZ(i,x*h*1.5,h*(bend+phase*1.14+0.03*wave),0.3*roll+0.06*wave);
      const shade = 0.87 + 0.09*Math.cos(x*16+phase*4) + 0.04*Math.sin(y*23) - 0.48*roll + 0.15*Math.sin(6*edge);
      color.setXYZ(i,shade,shade,shade);
    }
    position.needsUpdate = color.needsUpdate = true;
  };
}
