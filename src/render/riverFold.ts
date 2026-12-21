import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import './riverFold.css';

const smooth = (a:number,b:number,x:number) => {
  const u = T.MathUtils.clamp((x-a)/(b-a),0,1);
  return u*u*(3-2*u);
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let pending: Promise<GLTF | null> | undefined;
export function warmRiver() {
  if (!pending && !reduced()) pending = new GLTFLoader()
    .loadAsync(import.meta.env.BASE_URL + 'assets/models/river_fold.glb')
    .catch(() => null);
  return pending;
}

// The landing, twenty treads and dock share one continuous path around the quilt edge.
export function riverScene(model: GLTF, hero: GLTF, canvas: HTMLCanvasElement) {
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({canvas, antialias:true});
  const camera = new T.PerspectiveCamera(39,16/9,.1,60);
  const world = model.scene;
  const parcel = world.getObjectByName('parcel')!;
  const raft = world.getObjectByName('landing_raft')!;
  const water = world.getObjectByName('tide')!;
  const actor = new T.Group();
  const worker = hero.scene.clone();
  actor.add(worker);
  const mixer = new T.AnimationMixer(worker);
  const walk = hero.animations.find(a=>a.name==='walk');
  if (walk) mixer.clipAction(walk).play();
  const shadow = new T.Mesh(new T.CircleGeometry(.23,24),new T.MeshBasicMaterial({
    color:0x371b19,transparent:true,opacity:.32,depthWrite:false,
  }));
  shadow.rotation.x=-Math.PI/2;
  scene.add(world,actor,shadow);
  const key = new T.DirectionalLight(0xffe6c5,2.1);
  const sky = new T.HemisphereLight(0xfff0da,0x927996,1.68);
  const glow = new T.PointLight(0xffbf62,2.2,3);
  scene.add(key,sky,glow);
  const sunset = new T.Color(0x995340), night = new T.Color(0x132640);
  const color = new T.Color();
  scene.background=color;
  scene.fog = new T.Fog(color,7,15);
  const track = (u:number, r:number) => {
    const a = Math.PI*T.MathUtils.clamp(u,0,1);
    return new T.Vector3(r*Math.sin(a)+Math.min(u,1-u,0)*6.91,3.2*(1-T.MathUtils.clamp(u,0,1)),r*Math.cos(a));
  };
  const render = (t:number) => {
    const width=canvas.clientWidth, height=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,1600/width,1000/height);
    if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio)){
      renderer.setSize(width*ratio,height*ratio,false);
      camera.aspect=width/height; camera.updateProjectionMatrix();
    }
    const u = T.MathUtils.clamp((t-.72)/4.03,-.178,1.246);
    const a = Math.PI*T.MathUtils.clamp(u,0,1);
    const foot=track(u,2.2);
    const onSteps=u>0&&u<1;
    const step=u*20;
    const base=onSteps?3.2-.16*Math.ceil(step):foot.y;
    if(onSteps) foot.y=3.2-.16*(Math.floor(step)+smooth(.06,.76,step%1));
    actor.position.copy(foot);
    actor.rotation.y=Math.PI/2+a-.64*smooth(5.35,5.95,t);
    shadow.position.set(foot.x,base+.012,foot.z);
    mixer.setTime(Math.min(t,5.73)*1.32);
    const v=T.MathUtils.clamp(u+.132,0,1);
    parcel.position.copy(track(v,1.398));
    parcel.position.y+=.74-.64*smooth(4.36,5.53,t);
    parcel.rotation.y=v*Math.PI;
    parcel.rotation.z=.052*Math.sin(t*6);
    glow.position.copy(parcel.position); glow.position.y+=.5;
    raft.position.y=-.219+.037*Math.sin(t*3.3);
    raft.rotation.x=.038*Math.cos(t*2.5);
    water.position.y=.014*Math.sin(t*4);
    const look=track(u,1.91);
    look.y+=.49;
    const yaw=Math.PI*smooth(-.13,1.11,u);
    const dist=(4.3+1.15*Math.sin(Math.PI*t/6)+1.24*smooth(4.65,6,t))*Math.max(1,1.45/camera.aspect);
    camera.position.copy(look).add(new T.Vector3(Math.sin(yaw)*dist,1.56+1.08*smooth(4.4,6,t),Math.cos(yaw)*dist));
    camera.lookAt(look);
    key.position.set(3+Math.sin(yaw)*4,7,Math.cos(yaw)*4);
    color.copy(sunset).lerp(night,smooth(.8,4.6,t));
    scene.fog!.color.copy(color);
    key.intensity=2.1-.88*smooth(1,5,t);
    renderer.render(scene,camera);
  };
  return {render,dispose(){renderer.dispose();shadow.geometry.dispose();shadow.material.dispose()}};
}

export function riverTrip(hero: GLTF|null, short: boolean, go:()=>void) {
  if (!hero || reduced()) {go();return}
  let done=false, frame=0, timer=0;
  let film: ReturnType<typeof riverScene>|undefined;
  const root=document.createElement('div');
  root.className='river-trip';
  root.setAttribute('role','dialog');
  root.setAttribute('aria-label','跟著布籃走到回線渡口');
  const canvas=document.createElement('canvas');
  const label=document.createElement('p');
  const skip=document.createElement('button');
  skip.textContent='略過  Esc';
  label.textContent='沿著布邊，往回線渡口';
  root.append(canvas,label,skip);
  document.body.append(root);
  function finish(){
    if(done)return;
    done=true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown',key,true);
    root.remove();
    film?.dispose();
    go();
  }
  function key(e:KeyboardEvent){
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat && ['Escape','Enter',' '].includes(e.key))finish();
  }
  window.addEventListener('keydown',key,true);
  // A double click on 「跟著布籃走」 lands its second click here: clicks count as a skip only after
  // 0.4 s, so the film is never skipped by the click that started it (H01 §18.28). Keys skip at once.
  const opened=performance.now();
  root.addEventListener('click',()=>{if(performance.now()-opened>400)finish()});
  skip.focus();
  timer=window.setTimeout(finish,short?800:3500);
  if(short){root.classList.add('short');return}
  warmRiver()?.then(model=>{
    if(done)return;
    if(!model){finish();return}
    clearTimeout(timer);
    film=riverScene(model,hero,canvas);
    film.render(0);
    const start=performance.now();
    const tick=(now:number)=>{
      if(done)return;
      const t=(now-start)/1000;
      if(t>=6){finish();return}
      try{
        film!.render(t);
        canvas.style.opacity=String(smooth(0,.24,t)*(1-smooth(5.73,6,t)));
        label.textContent=t<1.5?'百衲布廣場　·　收件台':t<4.54?'沿著布邊，走到被單的另一面':'襯裡　·　回線渡口';
        frame=requestAnimationFrame(tick);
      }catch{finish()}
    };
    frame=requestAnimationFrame(tick);
  }).catch(finish);
}